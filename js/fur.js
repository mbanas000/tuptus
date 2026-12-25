'use strict';
// Futro i pyszczki. Futro to nieprzezroczysta „skóra” i kilkanaście półprzezroczystych warstw nad nią: ta sama siatka
// powtórzona coraz dalej od ciała, a na każdej warstwie tylko przekroje włosków, coraz cieńsze ku górze.
// Krawędzie włosków są miękkie, więc sylwetka jest puszysta także w ruchu. Włosy leżą „pod włos”, kładą się w pędzie
// i świecą pod światło. Cały królik to trzy siatki ze wspólnym szkieletem: skóra, włosy i twarz (oczy, nosek, usta, dodatki).
G.fur = (() => {
  const U = G.gfx.U, MAXL = 0.08;
  const Q = { hero: 12, npc: 8 };
  const HASH = `
    vec3 hash33(vec3 p) {
      uvec3 q = uvec3(ivec3(p) + 4096); q = q * 1664525u + 1013904223u;
      q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> 16u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
      return vec3(q & 0xffffu) / 65535.0;
    }`;

  // uShell: x = liczba warstw, y = 1/liczba, z = gęstość włosków, w = skala postaci.
  // uInf: „napuchnięcie” skóry (w odbiciu wody zastępuje warstwy włosów). aX: x = cienkie miejsca (uszy), przez które prześwituje słońce, y = zacienienie zagłębień.
  const VS = `
    ${G.gfx.LIB}
    #include <skinning_pars_vertex>
    attribute vec4 aCol, aX; uniform vec4 uShell; uniform vec3 uBend; uniform float uInf;
    varying vec3 vWp, vN, vR, vRn, vLoc; varying vec4 vC, vT, vD;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      #ifdef SHELL
        float h = float(gl_InstanceID + 1) * uShell.y;
      #elif defined(HULL)
        float h = 0.55;
      #else
        float h = uInf;
      #endif
      vec3 comb = vec3(0.0, -0.35, -0.9); comb -= normal * dot(comb, normal);
      #ifdef USE_SKINNING
        comb = mat3(skinMatrix) * comb;
      #endif
      vec3 wn = normalize(mat3(modelMatrix) * objectNormal), cw = mat3(modelMatrix) * comb / uShell.w;
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      vec2 tf = textureLod(uNoise, position.xz * 0.8 + position.y * 0.55, 0.0).rg;
      float L = aCol.a * ${MAXL.toFixed(3)} * uShell.w * (0.72 + 0.6 * tf.g);
      float g = smoothstep(0.4, 0.8, textureLod(uNoise, wp.xz * 0.03 - uWind.xy * uWind.w, 0.0).g);
      vec3 lean = cw * 0.75 + uBend + vec3(uWind.x, 0.0, uWind.y) * (g * 0.45) + vec3(0.0, -0.18, 0.0);
      wp.xyz += (wn * (h - 0.3) + lean * (h * h * 0.8)) * L;
      vT = vec4(wn + lean * h * 1.6, aX.x);
      vWp = wp.xyz; vN = wn; vR = position; vRn = normal; vC = aCol;
      // Wolno zmienne światło liczymy w wierzchołkach: cień chmur, zacienienie, kolorowe światełka.
      vD = vec4(h, cloudShadow(wp.xz), mix(1.0, screenAO(wp.xyz), 0.7) * aX.y, tf.r);
      vLoc = localLight(wp.xyz, 0.7);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
  const FS = `
    ${G.gfx.LIB} ${HASH}
    uniform vec4 uShell; uniform float uId, uRim;
    varying vec3 vWp, vN, vR, vRn, vLoc; varying vec4 vC, vT, vD;
    void main() {
      vec3 q = vR * uShell.z, c = floor(q), r = hash33(c), gn = normalize(vN);
      float h = vD.x, a = 1.0, fuzz = smoothstep(0.06, 0.42, vC.a);
      // Z daleka pojedynczy włosek jest mniejszy niż piksel: wzór przechodzi wtedy w równą, aksamitną warstwę.
      float fw = max(length(dFdx(q)), length(dFdy(q))), far = smoothstep(0.4, 1.25, fw);
      #ifdef SHELL
        vec3 rn = normalize(vRn), d = q - c - 0.5 - (r - 0.5) * 0.5; d -= rn * dot(d, rn);
        float k = h / (0.55 + 0.45 * r.x), w = 0.78 * (1.0 - 0.72 * k * k);
        a = smoothstep(w, w * 0.35, length(d)) * smoothstep(1.02, 0.72, k);
        a = mix(a, 0.78 * pow(1.0 - h, 0.85), far);
        if (a < 0.03) discard;
      #endif
      r = mix(r, vec3(0.5), far);
      vec3 V = normalize(cameraPosition - vWp), n = normalize(gn + (r - 0.5) * ((0.1 + 0.32 * h) * fuzz));
      // Każda warstwa bierze jedną próbkę cienia w innym miejscu, a razem dają miękki półcień.
      float nz = fract(frameNoise(gl_FragCoord.xy) + h * 5.236);
      float st = shadowOne(vWp + gn * 0.035, nz) * vD.y, sh = st * shadowDynOne(vWp + gn * 0.05 + uSunDir * 0.07, nz);
      float df = clamp((dot(n, uSunDir) + 0.38) / 1.38, 0.0, 1.0); df *= mix(df, 1.0, 0.4);
      float nv = max(dot(gn, V), 0.0), fr = 1.0 - nv, fr2 = fr * fr, back = max(dot(-V, uSunDir), 0.0);
      float occ = mix(1.0, 0.42 + 0.58 * sqrt(h), fuzz);
      vec3 alb = vC.rgb * vC.rgb * (0.95 + 0.1 * r.y) * (0.92 + 0.16 * vD.w), amb = ambientLight(n) * vec3(1.05, 1.0, 0.9);
      vec3 col = alb * (uSunCol * df * warmEdge(sh) * (0.45 + 0.55 * occ) + (amb + fillLight(n, V)) * (vD.z * occ) + vLoc * occ);
      // Futro pod światło: jasna, puszysta obwódka.
      col += alb * uSunCol * st * (h * fr2 * (0.2 + 1.8 * back * back)) * uRim;
      col += alb * amb * (fr2 * 0.7 * h) * uRim;
      // Świetlista krawędź od strony słońca albo księżyca: odcina postać od tła.
      col += sqrt(alb) * uSunCol * (st * fr2 * fr * smoothstep(-0.15, 0.6, dot(gn, uSunDir)) * h * 0.55 * uRim);
      // Słońce prześwitujące przez uszy.
      col += alb * vec3(1.0, 0.4, 0.26) * uSunCol * (st * vT.w * (0.3 + 0.9 * back) * clamp(0.35 - dot(gn, uSunDir) * 0.75, 0.0, 1.0));
      // Jedwabisty połysk wzdłuż włosków.
      float th = dot(normalize(vT.xyz), normalize(V + uSunDir));
      col += sqrt(alb) * uSunCol * (pow(max(1.0 - th * th, 0.0), 24.0) * 0.045 * sh * h);
      if (vWp.y < 0.0) col = underwater(col, vWp, sh, V);
      #ifdef SHELL
        gl_FragColor = vec4(fogged(col, vWp), a);
      #else
        gl_FragColor = vec4(fogged(col, vWp), uId);
      #endif
    }`;
  // Dwa materiały (skóra i włosy) ze wspólnymi uniformami.
  function furMats(o = {}) {
    const uniforms = { ...U, uShell: { value: new THREE.Vector4(8, 1 / 8, o.dens ?? 84, o.scale ?? 1) }, uBend: { value: new THREE.Vector3() }, uId: { value: o.id ?? 0.5 }, uRim: { value: o.rim ?? 1 }, uInf: { value: 0 } };
    const make = (shell) => new THREE.ShaderMaterial({ name: shell ? 'fur' : 'skin', uniforms, defines: shell ? { SHELL: 1 } : {}, vertexShader: VS, fragmentShader: FS });
    const skin = make(false), hair = G.gfx.blend(make(true));
    // Kanał alfa (numer obiektu dla wygładzania czasowego) przechodzi na futro stopniowo, razem z kryciem włosków.
    hair.blendSrcAlpha = THREE.ConstantAlphaFactor; hair.blendAlpha = o.id ?? 0.5; hair.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    // Otoczka głębi: niewidoczna, rysowana na samym końcu. Włosy są półprzezroczyste i nie zapisują głębi, a dzięki niej
    // głębia ostrości, smugi światła i wygładzanie w ruchu traktują futro jak postać, a nie jak dalekie tło za nią.
    const hull = G.gfx.blend(new THREE.ShaderMaterial({ name: 'hull', uniforms, defines: { HULL: 1 }, vertexShader: VS, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }));
    hull.colorWrite = false; hull.depthWrite = true;
    return { skin, hair, hull, uniforms };
  }
  // Twarz i dodatki. aK: xy = położenie na oku, z = 1 dla oka, w = chropowatość.
  const EYE = `
    uniform vec3 uIris, uIris2;
    vec3 eyeColor(vec2 p, vec2 par, vec3 V, vec3 n, vec3 wp, out float gloss) {
      vec2 q = (p - par * 0.2 + vec2(0.0, 0.05)) / 0.84;
      float r = length(q), a = atan(q.y, q.x) * 0.1591549;
      float fib = textureLod(uNoise, vec2(a * 5.0, r * 0.1), 0.0).g * 0.55 + textureLod(uNoise, vec2(a * 14.0, 0.3 + r * 0.16), 0.0).r * 0.6;
      vec3 ir = uIris * (0.34 + 0.95 * fib);
      // Światło zbiera się w dolnej części tęczówki, jak w szklanej kulce.
      ir = mix(ir, uIris2 * (0.75 + 0.6 * fib), smoothstep(0.35, -0.85, q.y) * 0.85);
      ir += uIris2 * exp(-pow((r - 0.58) * 6.5, 2.0)) * 0.22;
      ir *= (1.0 - 0.88 * smoothstep(0.6, 0.95, r)) * mix(0.45, 1.0, smoothstep(0.85, -0.1, q.y));
      vec3 c = mix(ir, vec3(0.010, 0.006, 0.006), smoothstep(0.55, 0.47, r));
      c = mix(c, vec3(0.014, 0.008, 0.007), smoothstep(0.93, 1.03, r));
      vec3 amb = ambientLight(n);
      c *= amb * 1.25 + uSunCol * 0.16 + uFill + 0.1;
      // Dwa błyski (duży i mały) oraz odbicie nieba na szklistej powierzchni.
      float g1 = smoothstep(0.27, 0.2, length((p - vec2(0.33, 0.4)) * vec2(1.0, 0.92))), g2 = smoothstep(0.14, 0.09, length(p - vec2(-0.3, -0.36)));
      vec3 glint = (amb + uSunCol * 0.18 + uFill * 0.5 + 0.28) * 1.25;
      c = mix(c, glint, g1); c = mix(c, glint * 0.8, g2 * 0.85);
      float f = 1.0 - max(dot(n, V), 0.0); f *= f;
      c += skyReflect(reflect(-V, n)) * (0.03 + 0.35 * f * f);
      gloss = 1.0;
      return c;
    }`;
  const faceMat = (o = {}) => new THREE.ShaderMaterial({
    name: 'face',
    uniforms: { ...U, uId: { value: o.id ?? 0.5 }, uIris: { value: new THREE.Color(o.iris ?? 0x8a5a2a) }, uIris2: { value: new THREE.Color(o.iris2 ?? 0xe0a860) }, uEyeN: { value: (o.eyeN || new THREE.Vector3(0.3, 0.1, 0.95)).clone() }, uLook: { value: new THREE.Vector2() } },
    vertexShader: `
      ${G.gfx.LIB}
      #include <skinning_pars_vertex>
      attribute vec4 aCol, aK; uniform vec3 uEyeN; uniform vec2 uLook;
      varying vec3 vWp, vN, vC; varying vec4 vK; varying vec2 vP;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vC = aCol.rgb * aCol.rgb; vK = aK; vP = vec2(0.0);
        if (aK.z > 0.5) {
          // Kierunek patrzenia w układzie oka: tęczówka leży głębiej niż szklista powierzchnia.
          vec3 Vl = (cameraPosition - wp.xyz) * mat3(modelMatrix);
          #ifdef USE_SKINNING
            Vl = Vl * mat3(skinMatrix);
          #endif
          Vl = normalize(Vl);
          vec3 en = uEyeN * vec3(sign(position.x), 1.0, 1.0), er = normalize(vec3(en.z, 0.0, -en.x)), eu = cross(en, er);
          vP = vec2(dot(Vl, er), dot(Vl, eu)) / max(dot(Vl, en), 0.4) - uLook;
        }
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      ${G.gfx.LIB} ${G.SHADE} ${EYE}
      uniform float uId; varying vec3 vWp, vN, vC; varying vec4 vK; varying vec2 vP;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), n = normalize(vN), c;
        if (vK.z > 0.5) {
          float gl; c = eyeColor(vK.xy, vP, V, n, vWp, gl);
          float nz = frameNoise(gl_FragCoord.xy), sh = shadowStatic(vWp, n, nz);
          c += uSunCol * (min(ggx(max(dot(n, normalize(V + uSunDir)), 0.0), 0.14) * 0.02, 3.0) * sh * max(dot(n, uSunDir), 0.0));
        } else {
          Surf s; s.alb = vC; s.n = n; s.gn = n; s.rough = vK.w; s.spec = smoothstep(0.8, 0.2, vK.w); s.metal = 0.0; s.ao = 1.0; s.wrap = 0.3; s.dynSh = 0.0; s.emi = vec3(0.0);
          c = shadeSurf(s, vWp, V) + vC * fillLight(n, V);
        }
        if (vWp.y < 0.0) c = underwater(c, vWp, 1.0, V);
        gl_FragColor = vec4(fogged(c, vWp), uId);
      }`,
  });

  // ---------- Składanie części w jedną siatkę ze szkieletem ----------
  const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3();
  class Kit {
    constructor() { this.bones = []; this.fur = []; this.face = []; }
    bone(n) { let i = this.bones.indexOf(n); if (i < 0) { i = this.bones.length; this.bones.push(n); } return i; }
    // node: węzeł, z którym część się porusza; o: { col, len, thin, ao } (futro) albo { col, rough, eye } (twarz).
    part(list, node, geo, o, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
      this[list].push({ node, geo, m, ...o });
    }
    merge(kind) {
      const list = this[kind], face = kind === 'face';
      let nv = 0, ni = 0;
      for (const p of list) { nv += p.geo.attributes.position.count; ni += (p.geo.index || p.geo.attributes.position).count; }
      const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = new Uint16Array(ni);
      const K = face ? new Float32Array(nv * 4) : null, X = face ? null : new Uint8Array(nv * 4), v = new THREE.Vector3(), n = new THREE.Vector3(), one = new THREE.Color();
      const b8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
      let o = 0, q = 0;
      for (const p of list) {
        _m.multiplyMatrices(p.node.matrixWorld, p.m); _nm.getNormalMatrix(_m);
        const g = p.geo, A = g.attributes, bi = (p.bones || [p.node]).map((x) => this.bone(x)), ix = g.index;
        for (let i = 0, n = (ix || A.position).count; i < n; i++) idx[q++] = o + (ix ? ix.getX(i) : i);
        for (let i = 0; i < A.position.count; i++, o++) {
          v.fromBufferAttribute(A.position, i);
          if (K) K.set([p.eye ? v.x : 0, p.eye ? v.y : 0, p.eye ? 1 : 0, p.rough ?? 0.7], o * 4);
          v.applyMatrix4(_m); n.fromBufferAttribute(A.normal, i).applyMatrix3(_nm).normalize();
          v.toArray(pos, o * 3);
          nor[o * 4] = Math.round(n.x * 127); nor[o * 4 + 1] = Math.round(n.y * 127); nor[o * 4 + 2] = Math.round(n.z * 127);
          const c = typeof p.col === 'function' ? p.col(i, v, n) : one.set(p.col);
          col[o * 4] = b8(Math.sqrt(c.r)); col[o * 4 + 1] = b8(Math.sqrt(c.g)); col[o * 4 + 2] = b8(Math.sqrt(c.b));
          col[o * 4 + 3] = face ? 255 : b8((typeof p.len === 'function' ? p.len(i, v, n) : p.len) / MAXL);
          if (X) { if (p.thin) X[o * 4] = b8(typeof p.thin === 'function' ? p.thin(i, v, n) : p.thin); X[o * 4 + 1] = p.ao ? b8(p.ao(i, v, n)) : 255; }
          if (p.bones) {
            const w = b8(A.skinWeight.getX(i));
            si[o * 4] = bi[0]; si[o * 4 + 1] = bi[1]; sw[o * 4] = w; sw[o * 4 + 1] = 255 - w;
          } else { si[o * 4] = bi[0]; sw[o * 4] = 255; }
        }
      }
      const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), aCol: new THREE.BufferAttribute(col, 4, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
      if (K) at.aK = new THREE.BufferAttribute(K, 4); else at.aX = new THREE.BufferAttribute(X, 4, true);
      const index = new THREE.BufferAttribute(idx, 1);
      const make = (g) => { for (const k in at) g.setAttribute(k, at[k]); g.setIndex(index); return g; };
      return { shells: face ? null : make(new THREE.InstancedBufferGeometry()), plain: make(new THREE.BufferGeometry()) };
    }
  }

  // Para siatek: skóra i włosy. Włosy rysują się po wodzie (kolejność 11,5) od najniższej warstwy do najwyższej,
  // a im dalej od kamery, tym jest ich mniej.
  const _p = new THREE.Vector3();
  function pair(g, mats, max, Cls = THREE.Mesh) {
    const skin = new Cls(g.plain, mats.skin), hair = new Cls(g.shells, mats.hair), u = mats.uniforms;
    const hull = new Cls(g.plain, mats.hull);
    hair.layers.set(2); hair.renderOrder = 11.5;
    hull.layers.set(2); hull.renderOrder = 30;
    skin.onBeforeRender = (r, sc, cam) => { u.uInf.value = cam.layers.mask === 1 ? 0.55 : 0; mats.skin.uniformsNeedUpdate = true; };
    hair.onBeforeRender = (r, sc, cam) => {
      _p.setFromMatrixPosition(hair.matrixWorld);
      const e = cam.matrixWorld.elements, d = Math.hypot(e[12] - _p.x, e[13] - _p.y, e[14] - _p.z), m = max();
      const n = Math.max(4, Math.round(d < 17 ? m : m * Math.max(0.4, 1 - (d - 17) * 0.05)));
      g.shells.instanceCount = n;
      u.uShell.value.x = n; u.uShell.value.y = 1 / n;
      mats.hair.uniformsNeedUpdate = true;
    };
    return { skin, hair, hull };
  }
  // Futrzana kulka bez szkieletu (np. sadzik): zwykła siatka z kolorem i długością włosa.
  function ball(geo, color, len, o = {}) {
    const kit = new Kit(), nd = new THREE.Object3D();
    nd.updateMatrixWorld(true);
    kit.part('fur', nd, geo, { col: color, len });
    const g = kit.merge('fur'), mats = furMats(o);
    for (const x of [g.shells, g.plain]) { x.deleteAttribute('skinIndex'); x.deleteAttribute('skinWeight'); x.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.6); }
    const p = pair(g, mats, () => o.shells ?? Q.npc + 2);
    p.skin.add(p.hair, p.hull);
    return { mesh: p.skin, plain: g.plain, mats };
  }
  return { Q, MAXL, furMats, faceMat, Kit, pair, ball, EYE };
})();
