'use strict';
// Jezioro: prawdziwe dno (piasek, na nim siatka światła), woda pochłaniająca barwy z głębokością,
// odbicie świata i nieba zależne od kąta patrzenia, fale z tekstury, zmarszczki od Tuptusia,
// migotanie słońca i koronkowa piana przy brzegach. Do tego wodospady.
G.water = (() => {
  const U = G.gfx.U;
  // Mapa odległości od brzegu (0–8 jednostek) dla całego jeziora; liczy ją karta graficzna.
  const SH = { x0: -46, z0: -54, sx: 208, sz: 104, w: 1248, h: 624, max: 8 };
  // Zarys jeziora w dolinie: zaokrąglony prostokąt z falistą linią brzegu (ten sam wzór w JS i GLSL).
  const LAKE = { cx: 58, cz: -3, hx: 98, hz: 45, r: 30 };
  const lakeGLSL = `
    float lakeIn(vec2 p) {
      vec2 q = abs(p - vec2(${LAKE.cx.toFixed(1)}, ${LAKE.cz.toFixed(1)})) - vec2(${(LAKE.hx - LAKE.r).toFixed(1)}, ${(LAKE.hz - LAKE.r).toFixed(1)});
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${LAKE.r.toFixed(1)};
      return -d + 2.4 * sin(p.x * 0.09 + 1.3) * cos(p.y * 0.11 + 0.4) + 1.3 * sin(p.x * 0.23 + p.y * 0.19);
    }`;
  function lakeIn(x, z) {
    const qx = Math.abs(x - LAKE.cx) - (LAKE.hx - LAKE.r), qz = Math.abs(z - LAKE.cz) - (LAKE.hz - LAKE.r);
    const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - LAKE.r;
    return -d + 2.4 * Math.sin(x * 0.09 + 1.3) * Math.cos(z * 0.11 + 0.4) + 1.3 * Math.sin(x * 0.23 + z * 0.19);
  }
  const falls = [], shapes = [];
  let scene, renderer, water, bed, rtShore, wu;

  // ---------- Dno ----------
  function makeBed() {
    const g = new THREE.PlaneGeometry(SH.sx, SH.sz, 96, 48);
    g.rotateX(-Math.PI / 2);
    g.translate(SH.x0 + SH.sx / 2, 0, SH.z0 + SH.sz / 2);
    const m = new THREE.ShaderMaterial({
      name: 'bed', uniforms: { ...U },
      vertexShader: `
        ${G.gfx.LIB}
        varying vec3 vWp, vN;
        float H(vec2 p) {
          float sd = textureLod(uShore, (p - uShoreBox.xy) * uShoreBox.zw, 0.0).r;
          return -0.32 - 2.9 * (1.0 - exp(-sd * 0.42)) + (textureLod(uNoise, p * 0.05, 0.0).r - 0.5) * 0.9 * smoothstep(0.0, 2.0, sd);
        }
        void main() {
          vec3 p = position; p.y = H(p.xz);
          vN = normalize(vec3(H(p.xz - vec2(0.7, 0.0)) - H(p.xz + vec2(0.7, 0.0)), 1.4, H(p.xz - vec2(0.0, 0.7)) - H(p.xz + vec2(0.0, 0.7))));
          vWp = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        ${G.gfx.LIB}
        varying vec3 vWp, vN;
        void main() {
          vec3 V = normalize(cameraPosition - vWp);
          float depth = -vWp.y, path = depth * (1.0 + 1.0 / max(V.y, 0.25)), far = smoothstep(5.5, 9.5, path);
          vec2 q = vWp.xz * 0.22, gx = dFdx(q), gy = dFdy(q);
          vec3 alb = vec3(0.33, 0.30, 0.18), n = vec3(0.0, 1.0, 0.0), loc = vec3(0.0);
          float sh = 1.0, ta = 0.6;
          // Przez grubą warstwę wody dno ledwie prześwituje, więc daleko liczymy tylko jego średnią barwę.
          if (far < 1.0) {
            float k = textureLod(uNoise, vWp.xz * 0.045, 0.0).g;
            vec4 t = textureGrad(uDetail, vec3(q, 5.0), gx, gy);
            alb = mix(mix(vec3(0.50, 0.41, 0.25), vec3(0.13, 0.19, 0.10), smoothstep(0.46, 0.74, k)) * (0.45 + 1.1 * t.r), alb, far);
            n = normalize(mix(vN + vec3(t.g - 0.5, 0.0, t.b - 0.5) * 1.2, n, far));
            sh = cloudShadow(vWp.xz);
            if (depth < 1.8) sh *= mix(shadowOne(vWp, frameNoise(gl_FragCoord.xy)), 1.0, smoothstep(0.9, 1.8, depth));
            sh = mix(sh, 1.0, far); ta = mix(t.a, ta, far);
            loc = localLight(vWp, 0.5) * (0.5 - 0.5 * far);
          }
          vec3 c = alb * (uSunCol * (max(dot(n, uSunDir), 0.0) * 0.8 * sh) + ambientLight(n) * (0.55 + 0.45 * ta) + loc);
          if (far < 1.0) c = underwater(c, vWp, sh * (1.0 - far), V);
          else { vec3 tr = exp(-uWaterAbs * path); c = c * tr + uWaterScat * (1.0 - tr); }
          gl_FragColor = vec4(fogged(c, vWp), 1.0);
        }`,
    });
    bed = new THREE.Mesh(g, m);
    bed.frustumCulled = false; bed.matrixAutoUpdate = false;
    bed.layers.set(2); // w odbiciu i tak go nie widać
    bed.renderOrder = 3;
    scene.add(bed);
  }

  // ---------- Tafla ----------
  function makeSurface() {
    const g = new THREE.PlaneGeometry(SH.sx + 60, SH.sz + 60, 1, 1);
    g.rotateX(-Math.PI / 2);
    g.translate(SH.x0 + SH.sx / 2, G.WATER_Y, SH.z0 + SH.sz / 2);
    wu = { ...U, tRefl: { value: null }, uReflM: { value: G.gfx.reflMat }, uReflK: { value: 1 }, uGlint: { value: 1 }, uFoam: { value: 1 }, uFall: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] } };
    const m = new THREE.ShaderMaterial({
      name: 'water', uniforms: wu,
      vertexShader: `
        uniform mat4 uReflM; varying vec3 vWp; varying vec4 vRc;
        void main() { vWp = position; vRc = uReflM * vec4(position.x, 0.0, position.z, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        ${G.gfx.LIB}
        uniform sampler2D tRefl; uniform float uReflK, uGlint, uFoam; uniform vec4 uFall[2];
        varying vec3 vWp; varying vec4 vRc;
        void main() {
          vec3 toC = cameraPosition - vWp; float dist = length(toC); vec3 V = toC / dist;
          vec2 p = vWp.xz, gx = dFdx(p), gy = dFdy(p); float t = uTime, nz = frameNoise(gl_FragCoord.xy);
          float sd = textureLod(uShore, clamp((p - uShoreBox.xy) * uShoreBox.zw, 0.0, 1.0), 0.0).r;
          // Trzy warstwy fal; plamy spokojniejszej i pomarszczonej wody.
          vec4 a = texture2D(uWaves, p * 0.043 + vec2(t * 0.0095, t * 0.0065)) - 0.5, b = texture2D(uWaves, vec2(p.y, -p.x) * 0.081 + vec2(-t * 0.012, t * 0.011)) - 0.5, c = texture2D(uWaves, p * 0.19 + vec2(t * 0.019, -t * 0.022)) - 0.5;
          float gust = smoothstep(0.34, 0.7, textureLod(uNoise, p * 0.017 - uWind.xy * uWind.w * 0.6, 0.0).g);
          vec2 s = (a.rg * 1.15 + a.ba * 0.75 + vec2(-b.g, b.r) * 0.9 + vec2(-b.a, b.b) * 0.7) * mix(0.55, 1.0, gust) + c.ba * mix(0.35, 0.9, gust);
          vec2 rq = (p - uRippleBox.xy) * uRippleBox.z;
          vec4 rp = vec4(0.0);
          if (abs(rq.x - 0.5) < 0.5 && abs(rq.y - 0.5) < 0.5) rp = textureLod(uRipple, rq, 0.0);
          s *= smoothstep(-0.2, 0.9, sd) * 0.6 + 0.4;
          vec3 n = normalize(vec3(-s.x * 0.23 - rp.b * 2.6, 1.0, -s.y * 0.23 - rp.a * 2.6));
          // Pomarszczona tafla odbija w oddali słabiej niż lustro, więc zostaje w niej własna, turkusowa barwa.
          float f = 1.0 - max(dot(n, V), 0.0), F = 0.024 + 0.86 * f * f * f * mix(f, 1.0, 0.35);
          // Odbicie: obraz świata spod tafli, rozciągnięty przez fale (jedna próbka na klatkę, smugę składa wygładzanie czasowe).
          vec2 uv = vRc.xy / vRc.w * 0.5 + 0.5, o = vec2(n.x, -n.z * 2.1) * 0.42 * mix(0.75, 1.75, nz) / (1.0 + dist * 0.045);
          vec3 refl = textureLod(tRefl, clamp(uv + o, 0.003, 0.997), 0.0).rgb;
          vec3 R = reflect(-V, n);
          // Grzbiety fal pokazują wyższe, chłodniejsze niebo.
          vec3 sky = skyReflect(normalize(vec3(R.x, abs(R.y) + 0.22, R.z))) * vec3(0.70, 0.90, 1.0);
          refl = mix(sky, refl, uReflK * mix(0.86, 0.74, smoothstep(14.0, 70.0, dist)));
          float sh = shadowOne(vWp, nz);
          // Ścieżka słońca z rozsypanych iskier: dwie warstwy punktów przesuwają się po sobie, więc błyski zapalają się i gasną.
          vec3 n2 = normalize(n + vec3(c.b, 0.0, c.a) * 0.3 + vec3(b.b, 0.0, b.a) * 0.1), H = normalize(V + uVisSun);
          float nh = max(dot(n2, H), 0.0), nw = max(dot(n, H), 0.0);
          // Iskry trzymają się ścieżki światła: drobne, wydłużone w poziomie, gęstsze ku jej środkowi.
          float gl = pow(nh, 220.0) * 4.0 + pow(nw, 40.0) * 0.06;
          if (nw > 0.93) {
            vec2 k1 = vec2(0.19, 0.31);
            float w1 = textureGrad(uWaterTex, p * k1 + s * 0.05 + vec2(t * 0.011, t * 0.004), gx * k1, gy * k1).a, w2 = textureGrad(uWaterTex, vec2(p.y * 0.27, p.x * 0.16) - vec2(t * 0.009, t * 0.013), vec2(gx.y * 0.27, gx.x * 0.16), vec2(gy.y * 0.27, gy.x * 0.16)).a;
            float tw = w1 * w2; tw *= tw;
            gl += pow(nw, 84.0) * 46.0 * tw;
          }
          vec3 H2 = normalize(V + uSunDir);
          gl += pow(max(dot(n2, H2), 0.0), 380.0) * 5.0 * sh;
          vec3 loc = localLight(vWp, 1.0);
          // Piana: cienka koronka przy brzegu i wokół zmarszczek, zwarta tylko pod wodospadem.
          vec2 f0 = (p - uFall[0].xy) / uFall[0].z, f1 = (p - uFall[1].xy) / uFall[1].z;
          float fall = min(dot(f0 * f0, vec2(1.0, 0.38)) + (1.0 - uFall[0].w) * 99.0, dot(f1 * f1, vec2(1.0, 0.38)) + (1.0 - uFall[1].w) * 99.0);
          float foam = 0.0, rip = smoothstep(0.02, 0.09, abs(rp.r));
          float relief = 1.0;
          if (sd < 1.9 || fall < 3.4 || rip > 0.0) {
            float wob = textureLod(uNoise, p * 0.13 + t * 0.006, 0.0).r - 0.5, e = sd + wob * 0.45;
            vec2 q1 = p * 0.31 + s * 0.05 + vec2(t * 0.006, 0.0), q2 = p * 0.17 - vec2(t * 0.008, t * 0.005);
            float lace = max(textureGrad(uWaterTex, q1, gx * 0.31, gy * 0.31).g, textureGrad(uWaterTex, q2, gx * 0.17, gy * 0.17).g * 0.9);
            float w = sin(e * 5.4 + t * 0.8 + wob * 7.0) * 0.5 + 0.5;
            float roll = smoothstep(0.6, 1.0, w) * smoothstep(1.5, 0.3, e) * smoothstep(0.08, 0.3, e);
            foam = smoothstep(0.24, 0.03, e) * (0.22 + 0.62 * lace) + roll * lace * lace * 0.75;
            // Pod wodospadem: koronka rozbiega się od miejsca, w które bije woda, i rwie się na nitki (dwie fazy na zmianę).
            if (fall < 3.4) {
              vec2 dr = normalize(p - (dot(f0, f0) < dot(f1, f1) ? uFall[0].xy : uFall[1].xy) + 1e-3);
              float ph = fract(t * 0.3), k = abs(ph * 2.0 - 1.0);
              float l1 = textureGrad(uWaterTex, p * 0.34 - dr * ph * 0.5, gx * 0.34, gy * 0.34).g, l2 = textureGrad(uWaterTex, p * 0.34 + 0.5 - dr * fract(ph + 0.5) * 0.5, gx * 0.34, gy * 0.34).g;
              float fl = mix(l1, l2, k), den = 1.3 - sqrt(fall) + wob * 1.1;
              foam = max(foam, smoothstep(0.0, 0.6, den - (1.0 - fl) * 0.85));
              relief = mix(0.66, 1.06, clamp(fl + max(den - 0.7, 0.0), 0.0, 1.0));
            }
            foam = clamp(max(foam, rip * lace * 0.5), 0.0, 0.92) * uFoam;
          }
          vec3 foamC = vec3(0.84, 0.9, 0.92) * (uSunCol * 0.36 * mix(0.06, 1.0, sh) + ambientLight(vec3(0.0, 1.0, 0.0)) * 0.72 + loc) * relief;
          float alpha = clamp(F + foam * (1.0 - F), 0.0, 1.0);
          vec3 col = refl * F * (1.0 - foam) + foamC * foam + loc * (0.05 + F * 0.5);
          col = fogged(col / max(alpha, 0.02), vWp) * alpha + uFogSun * (gl * uGlint * (1.0 - foam * 0.7) * mix(0.55, 1.0, sh));
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    G.gfx.blend(m, 'pre');
    m.depthWrite = true;
    water = new THREE.Mesh(g, m);
    water.frustumCulled = false; water.matrixAutoUpdate = false;
    water.layers.set(2);
    water.renderOrder = 10;
    scene.add(water);
  }

  // ---------- Mapa odległości od brzegu ----------
  function buildShore() {
    const { RT, fsMat, pass } = G.gfx;
    rtShore = RT(SH.w, SH.h, { format: THREE.RedFormat });
    const m0 = fsMat({}, `${lakeGLSL} varying vec2 vUv; void main() { gl_FragColor = vec4(clamp(lakeIn(vec2(${SH.x0.toFixed(1)}, ${SH.z0.toFixed(1)}) + vUv * vec2(${SH.sx.toFixed(1)}, ${SH.sz.toFixed(1)})), 0.0, ${SH.max.toFixed(1)}), 0.0, 0.0, 1.0); }`);
    pass(m0, rtShore);
    m0.dispose();
    // Każdy kształt to prostokąt z funkcją odległości, a karta bierze minimum.
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    const A = new Float32Array(shapes.length * 4), R = new Float32Array(shapes.length);
    shapes.forEach((s, i) => { if (s.t === 'c') { A.set([s.x, s.z, s.r, s.r], i * 4); R[i] = s.r; } else { A.set([s.x, s.z, s.hw, s.hd], i * 4); R[i] = s.r; } });
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iR', new THREE.InstancedBufferAttribute(R, 1));
    g.instanceCount = shapes.length;
    const m = new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 iS; attribute float iR; varying vec2 vP; varying vec4 vS; varying float vR;
        void main() { vec2 e = iS.zw + ${SH.max.toFixed(1)}; vP = position.xy * e; vS = iS; vR = iR; vec2 w = iS.xy + vP;
          gl_Position = vec4((w - vec2(${SH.x0.toFixed(1)}, ${SH.z0.toFixed(1)})) / vec2(${SH.sx.toFixed(1)}, ${SH.sz.toFixed(1)}) * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vS; varying float vR;
        void main() { vec2 q = abs(vP) - (vS.zw - vR); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vR; gl_FragColor = vec4(max(d, 0.0), 0.0, 0.0, 1.0); }`,
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    });
    const q = new THREE.Mesh(g, m), sc = new THREE.Scene();
    q.frustumCulled = false; sc.add(q);
    renderer.setRenderTarget(rtShore);
    renderer.render(sc, new THREE.Camera());
    renderer.setRenderTarget(null);
    g.dispose(); m.dispose();
    U.uShore.value = rtShore.texture;
    U.uShoreBox.value.set(SH.x0, SH.z0, 1 / SH.sx, 1 / SH.sz);
  }

  // ---------- Wodospad ----------
  function makeFall(x, z, top, width) {
    const h = top + 0.7, geo = new THREE.PlaneGeometry(1, 1, 14, 34), pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i) + 0.5, y = v * h - 0.3;
      const k = G.terrain.smooth(top - 0.9, top + 0.4, y), low = Math.max(0, 1 - y / (top * 0.8));
      const bulge = Math.cos(u * 3.1) * 0.35;
      pos.setXYZ(i, u * width * (1 + low * 0.28), y, 0.5 - k * 1.3 + low * 0.75 + bulge + Math.sin(u * 23 + y * 0.7) * 0.05);
    }
    geo.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      name: 'fall', uniforms: { ...U, uH: { value: top } }, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vWp, vN; varying vec2 vUv; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        ${G.gfx.LIB}
        uniform float uH; varying vec3 vWp, vN; varying vec2 vUv;
        void main() {
          // Woda przyspiesza, spadając: tekstura rozciąga się ku dołowi.
          float fall = sqrt(max(uH + 0.8 - vWp.y, 0.05)), t = uTime;
          vec2 q = vec2(vWp.x * 0.32, fall * 0.72 - t * 0.62);
          float a = texture2D(uNoise, q * vec2(1.6, 0.42)).r, b = texture2D(uNoise, q * vec2(3.7, 0.55) + vec2(0.3, -t * 0.12)).g, l = texture2D(uWaterTex, q * vec2(1.1, 0.5) + a * 0.06).g;
          float str = a * 0.55 + b * 0.45, low = smoothstep(2.6, 0.0, vWp.y), lip = smoothstep(uH - 0.6, uH + 0.2, vWp.y);
          float white = clamp(smoothstep(0.42, 0.66, str) * 0.85 + l * 0.3 + low * 0.7 - lip * 0.5, 0.0, 1.0);
          vec3 n = normalize(vN + vec3((a - 0.5) * 1.4, 0.0, (b - 0.5)));
          vec3 amb = ambientLight(n), body = mix(vec3(0.05, 0.22, 0.27), vec3(0.2, 0.45, 0.5), str);
          vec3 c = mix(body, vec3(0.88, 0.93, 0.95), white) * (amb * 1.05 + uSunCol * (0.16 + 0.3 * max(dot(n, uSunDir), 0.0)));
          float edge = abs(vUv.x - 0.5) * 2.0 + (a - 0.5) * 0.55;
          float al = smoothstep(1.02, 0.7, edge) * mix(0.93, 0.72, low) * smoothstep(-0.35, 0.5, vWp.y + (b - 0.5));
          gl_FragColor = vec4(fogged(c, vWp), al);
        }`,
    });
    G.gfx.blend(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z); mesh.renderOrder = 11; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    scene.add(mesh);
    wu.uFall.value[falls.length % 2].set(x, z + 2.2, width * 1.15, 1);
    falls.push({ x, z, width, t: 0 });
    return mesh;
  }

  return {
    shapes, lakeIn, LAKE, SH,
    init(sc, rend) { scene = sc; renderer = rend; makeBed(); makeSurface(); },
    makeFall, buildShore,
    get uniforms() { return wu; },
    // Odległość od najbliższego brzegu (0–8 jednostek) w danym punkcie wody.
    shoreAt(x, z) {
      let d = Math.min(SH.max, lakeIn(x, z));
      for (const s of shapes) {
        let v;
        if (s.t === 'c') v = Math.hypot(x - s.x, z - s.z) - s.r;
        else { const qx = Math.abs(x - s.x) - (s.hw - s.r), qz = Math.abs(z - s.z) - (s.hd - s.r); v = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - s.r; }
        if (v < d) d = v;
      }
      return Math.max(0, d);
    },
    update(dt, focus) {
      const g = G.gfx;
      wu.tRefl.value = g.reflTex;
      wu.uReflK.value = g.S.preset && g.S.preset.reflOn ? 1 : 0;
      for (const f of falls) {
        f.t += dt;
        if (Math.abs(focus.x - f.x) < 55 && Math.random() < dt * 10) G.fx.mist(new THREE.Vector3(f.x + (Math.random() - 0.5) * f.width * 1.3, 0.3, f.z + 1.8));
      }
    },
  };
})();
