'use strict';
// Otoczenie: niebo z chmurami, dolina wokół jeziora (łąki, lasy, góry we mgle), osada z wiatrakami na drugim
// brzegu, żaglówki i mewy, wysepki w oddali, klify z wodospadami i blask lampionów.
G.world = (() => {
  const U = G.gfx.U, T = G.terrain, P = G.PAL;
  const TAU = Math.PI * 2;
  let scene, sky, glowMesh;

  // ---------- Niebo ----------
  const skyU = {
    ...U,
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uDisc: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() }, uSkyP: { value: new THREE.Vector4(0.5, 0, 1, 0) }, // x: ile chmur, y: gwiazdy, z: rozmiar tarczy, w: przesuw chmur
  };
  function makeSky() {
    const mat = new THREE.ShaderMaterial({
      name: 'sky', uniforms: skyU, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `
        ${G.gfx.LIB}
        uniform vec3 uTop, uMid, uHor, uDisc, uCloudLit, uCloudShade; uniform vec4 uSkyP;
        varying vec3 vD;
        float cum(vec2 q) { vec4 a = textureLod(uNoise, q, 0.0), b = textureLod(uNoise, q * vec2(3.0, 3.1) + 0.37, 0.0); return a.b * 0.62 + b.b * 0.3 + a.r * 0.26; }
        void main() {
          vec3 d = normalize(vD); float h = d.y, s = max(dot(d, uVisSun), 0.0);
          vec3 c = mix(uHor, uMid, smoothstep(-0.02, 0.2, h)); c = mix(c, uTop, smoothstep(0.12, 0.62, h));
          // Gwiazdy: punkty na siatce, każda migocze swoim rytmem.
          if (uSkyP.y > 0.01 && h > 0.0) {
            vec2 g = vec2(atan(d.x, -d.z) * 38.0, h * 62.0), i = floor(g), f = fract(g) - 0.5;
            float r = textureLod(uNoise, (i + 0.5) / 256.0, 0.0).a, r2 = textureLod(uNoise, (i.yx + 9.5) / 256.0, 0.0).a;
            float l = length(f - (vec2(r2, fract(r * 7.3)) - 0.5) * 0.7);
            c += vec3(0.85, 0.92, 1.1) * smoothstep(0.09, 0.0, l) * step(0.72, r) * (0.5 + 0.5 * sin(uTime * (1.0 + r2 * 3.0) + r * 60.0)) * 1.6 * uSkyP.y * smoothstep(0.02, 0.25, h);
            // Droga Mleczna: ukośny, ziarnisty pas.
            float mw = exp(-pow((d.x * 0.55 + h * 0.8 - 0.42) * 3.4, 2.0));
            c += vec3(0.05, 0.07, 0.13) * mw * (0.4 + textureLod(uNoise, d.xy * 0.9, 0.0).g * 1.2) * uSkyP.y;
          }
          float glow = pow(s, 5.0) * 0.22 + pow(s, 40.0) * 0.45;
          c += uDisc * glow;
          float disc = smoothstep(1.0 - 0.0011 * uSkyP.z, 1.0 - 0.0007 * uSkyP.z, s);
          c += uDisc * disc * 5.0;
          // Wysokie, pierzaste obłoki.
          float hi = smoothstep(0.05, 0.3, h);
          vec2 p = d.xz / (h + 0.16);
          float ci = smoothstep(0.5, 0.86, textureLod(uNoise, p * vec2(0.035, 0.1) + vec2(uSkyP.w * 0.6, 0.0), 0.0).g * 0.7 + textureLod(uNoise, p * vec2(0.12, 0.3) + uSkyP.w, 0.0).r * 0.42);
          c = mix(c, uCloudLit * (0.75 + 0.5 * pow(s, 4.0)), ci * hi * 0.42 * uSkyP.x);
          // Kłębiaste chmury nad horyzontem: jaśniejsze od strony słońca, chłodne od spodu.
          float az = atan(d.x, -d.z);
          vec2 q = vec2(az * 0.4774648 + uSkyP.w * 0.35, h * 1.12); // równo 3 powtórzenia szumu na pełne koło, więc bez szwu
          float base = smoothstep(0.02, 0.1, h) * smoothstep(0.44, 0.13, h), n = cum(q), dn = n + base * 0.42 - 0.98 + uSkyP.x * 0.12;
          float a = smoothstep(0.0, 0.16, dn);
          if (a > 0.002) {
            vec2 sd = normalize(vec2(uVisSun.x * 1.1 - d.x, max(uVisSun.y, 0.12) + 0.12 - d.y) + 1e-4) * 0.018;
            float lit = clamp((n - cum(q + sd)) * 5.5 + 0.5, 0.0, 1.0), top = smoothstep(0.03, 0.3, dn + h * 0.6);
            vec3 cc = mix(uCloudShade, uCloudLit, clamp(lit * 0.75 + top * 0.3, 0.0, 1.0));
            cc += uDisc * pow(s, 10.0) * (1.0 - a) * 1.1;
            c = mix(c, mix(cc, uHor, smoothstep(0.16, 0.0, h) * 0.55), a * 0.94);
          }
          // Mgiełka przy samym horyzoncie łączy niebo z doliną.
          c = mix(c, mix(uFogCol, uFogSun, pow(s, 4.0)), smoothstep(0.075, -0.02, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    sky.frustumCulled = false; sky.matrixAutoUpdate = false;
    sky.renderOrder = 5; // po bryłach: niebo rysuje się tylko tam, gdzie nic go nie zasłania
    scene.add(sky);
  }

  // ---------- Dolina ----------
  // Wysokość lądu w odległości r od brzegu jeziora.
  function landH(x, z, r) {
    if (r <= 0) return r > -1.2 ? r * 0.5 : -0.6 + (r + 1.2) * 1.5; // dalej brzeg nurkuje pod dno jeziora
    const back = T.smooth(30, -40, z); // z tyłu (przed kamerą) góry są wyższe
    const hills = 0.4 * T.smooth(0, 1.8, r) + 1.2 * T.smooth(1, 9, r) + T.fbm(x * 0.028 + 3, 0, z * 0.028 + 9, 3) * 9 * T.smooth(4, 60, r);
    const ridge = 1 - Math.abs(T.fbm(x * 0.0125 + 20, 0, z * 0.0125 + 4, 4) * 2 - 1);
    const mount = r < 58 ? 0 : Math.pow(ridge, 1.7) * (28 + 12 * back) * T.smooth(58, 150, r) * (0.7 + 0.55 * T.fbm(x * 0.05, 2, z * 0.05, 3));
    return hills + mount;
  }
  // Gdzie rośnie las (0–1): kępy drzew, między nimi polany.
  const woods = (x, z) => T.fbm(x * 0.045 + 8, 1, z * 0.045, 2);

  // Materiał doliny: piasek przy wodzie, łąka z kwiatami, ściółka, dalekie lasy, skała i śnieg mieszane dla każdego piksela.
  // aV: x = odległość od brzegu, y = las, z = zacienienie zagłębień.
  G.matMakers.valley = () => new THREE.ShaderMaterial({
    name: 'valley', uniforms: { ...U },
    vertexShader: `
      ${G.gfx.LIB}
      attribute vec3 aV; varying vec3 vWp, vN, vV;
      void main() { vWp = position; vN = normal; vV = aV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      ${G.gfx.LIB} ${G.grass.TINT}
      varying vec3 vWp, vN, vV;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), gn = normalize(vN), n = gn;
        vec3 w = gn * gn; w *= w; w *= w; w /= w.x + w.y + w.z;
        float r = fract(ign(floor(gl_FragCoord.xy * 0.5) * 2.0) + uFx.x);
        int ax = r < w.x ? 0 : r < w.x + w.y ? 1 : 2;
        vec2 uv = ax == 0 ? vWp.zy : ax == 1 ? vWp.xz : vWp.xy, gx = dFdx(uv), gy = dFdy(uv);
        float a = textureLod(uNoise, vWp.xz * 0.011, 0.0).r, b = textureLod(uNoise, vWp.xz * 0.052 + 0.3, 0.0).g;
        vec4 tr = vec4(0.5, 0.5, 0.5, 0.6);
        if (vWp.y > 1.6) tr = textureGrad(uDetail, vec3(uv * 0.05, 2.0), gx * 0.05, gy * 0.05); // skały są tylko wyżej
        float steep = 1.0 - gn.y, ao = vV.z;
        float rock = max(smoothstep(0.24, 0.40, steep + (tr.r - 0.5) * 0.25 + (b - 0.5) * 0.25) * smoothstep(6.0, 12.0, vWp.y), smoothstep(13.0, 23.0, vWp.y + (a - 0.5) * 16.0 + (tr.a - 0.6) * 8.0));
        vec3 lo, hi, alb = vec3(0.0); grassTint(vWp.xz, lo, hi);
        vec2 dn = vec2(0.0);
        if (rock < 0.99) {
          vec4 tg = textureGrad(uDetail, vec3(uv * 0.21, 6.0), gx * 0.21, gy * 0.21);
          alb = mix(lo * 1.25, hi * 0.9, clamp(tg.a * 1.3 - 0.15, 0.0, 1.0)) * (0.7 + 0.6 * tg.r);
          alb *= mix(vec3(1.0), vec3(0.5, 0.6, 0.62), vV.y * 0.75);
          // Polne kwiaty: jasne punkty zebrane w plamy.
          float fl = texture2D(uWaterTex, vWp.xz * 0.13).a * smoothstep(0.5, 0.66, textureLod(uNoise, vWp.xz * 0.034 + 0.7, 0.0).r) * (1.0 - vV.y) * smoothstep(1.5, 3.0, vV.x);
          alb = mix(alb, b > 0.5 ? vec3(0.85, 0.82, 0.74) : vec3(0.85, 0.42, 0.55), clamp(fl * 1.4, 0.0, 0.85));
          // Dalekie stoki porasta las: kłęby koron widziane z góry.
          float far = smoothstep(48.0, 78.0, vV.x) * smoothstep(0.32, 0.6, vV.y + (b - 0.5) * 0.5) * smoothstep(19.0, 11.0, vWp.y);
          if (far > 0.0) {
            vec4 cn = textureLod(uNoise, vWp.xz * 0.085, 0.0);
            alb = mix(alb, mix(vec3(0.018, 0.055, 0.03), vec3(0.075, 0.165, 0.06), smoothstep(0.35, 0.8, cn.b)), far * 0.92);
            ao *= mix(1.0, 0.55 + 0.6 * cn.b, far);
          }
          // Brzeg: mokry muł i piasek przy samej wodzie.
          float sand = smoothstep(1.7, 0.5, vV.x + (tg.a - 0.5) * 1.2 + (b - 0.5) * 1.6);
          if (sand > 0.0) { vec4 ts = textureGrad(uDetail, vec3(uv * 0.23, 5.0), gx * 0.23, gy * 0.23); alb = mix(alb, vec3(0.41, 0.315, 0.195) * (0.45 + 1.1 * ts.r), sand); tg = mix(tg, ts, sand); }
          alb *= 1.0 - 0.5 * smoothstep(0.22, 0.02, vWp.y);
          dn = (tg.gb - 0.5) * 1.0; ao *= 0.6 + 0.45 * tg.a;
        }
        if (rock > 0.01) {
          vec3 rk = mix(vec3(0.105, 0.10, 0.115), vec3(0.31, 0.285, 0.285), clamp(tr.r * 1.1 + (a - 0.5) * 0.5, 0.0, 1.0));
          float snow = smoothstep(17.0, 25.0, vWp.y + (b - 0.5) * 12.0 + (tr.a - 0.6) * 8.0) * smoothstep(0.62, 0.34, steep + (tr.r - 0.5) * 0.3);
          rk = mix(rk, vec3(0.80, 0.83, 0.90), snow);
          alb = mix(alb, rk, rock); dn = mix(dn, (tr.gb - 0.5) * mix(1.7, 0.5, snow), rock);
        }
        n = normalize(gn + (ax == 0 ? vec3(0.0, dn.y, dn.x) : ax == 1 ? vec3(dn.x, 0.0, dn.y) : vec3(dn, 0.0)));
        float sh = cloudShadow(vWp.xz), d = clamp((dot(n, uSunDir) + 0.1) / 1.1, 0.0, 1.0), f = 1.0 - max(dot(n, V), 0.0);
        vec3 c = alb * (uSunCol * (d * sh) + ambientLight(n) * (ao * (1.0 + 0.3 * f * f * f)) + localLight(vWp, 0.8));
        if (vWp.y < 0.0) c = underwater(c, vWp, sh, V);
        gl_FragColor = vec4(fogged(c, vWp), 1.0);
      }`,
  });
  function makeValley() {
    const L = G.water.LAKE, base = T.ringBox(L.cx, L.cz, L.hx * 2, L.hz * 2, L.r, 2.6), n0 = base.length;
    // Każdy punkt przesuwamy po normalnej aż do prawdziwej, falistej linii brzegu.
    for (const p of base) for (let k = 0; k < 14; k++) { const d = G.water.lakeIn(p.x, p.z); p.x += p.nx * d * 0.7; p.z += p.nz * d * 0.7; }
    // Góry mają dwa razy gęstszą siatkę (środki odcinków).
    const fine = [];
    for (let i = 0; i < n0; i++) { const p = base[i], q = base[(i + 1) % n0], l = Math.hypot(p.nx + q.nx, p.nz + q.nz); fine.push(p, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, nx: (p.nx + q.nx) / l, nz: (p.nz + q.nz) / l }); }
    const PARTS = [[base, [-4.5, -2.4, -1.2, 0, 0.7, 1.7, 3, 5, 7.5, 10.5, 14, 18, 23, 29, 36, 44, 52, 60]], [fine, [60, 66, 72, 78, 85, 92, 99, 107, 115, 123, 132, 141, 151, 162, 174, 188, 204]]];
    const S = 12, mat = G.sharedMat('valley'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); // sektory: odrzucamy te poza kadrem
    PARTS.forEach(([pts, rs], part) => {
      const n = pts.length, m = rs.length, P = new Float32Array(n * m * 3), N = new Float32Array(n * m * 3), A = new Float32Array(n * m * 3), at = (i, j) => ((i + n) % n) + j * n;
      const slope = (x, z, r, p) => { const e = 2; return c.set(landH(x - e, z, r - p.nx * e) - landH(x + e, z, r + p.nx * e), 2 * e, landH(x, z - e, r - p.nz * e) - landH(x, z + e, r + p.nz * e)).normalize(); };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const p = pts[i], jit = j > 5 && j < m - 1 && !(part && !j) ? (T.noise(i * 0.7, j * 3.1, 5 + part) - 0.5) * (rs[j] - rs[j - 1]) * 0.45 : 0, r = rs[j] + jit;
        const x = p.x + p.nx * r, z = p.z + p.nz * r, k = at(i, j) * 3;
        P[k] = x; P[k + 1] = landH(x, z, r); P[k + 2] = z;
        A[k] = r; A[k + 1] = T.smooth(0.42, 0.53, woods(x, z)) * T.smooth(2.5, 7, r);
      }
      // Szew między częściami: punkty pośrednie leżą dokładnie na odcinkach rzadszej siatki.
      if (part) for (let i = 1; i < n; i += 2) for (let k = 0; k < 3; k++) P[i * 3 + k] = (P[at(i - 1, 0) * 3 + k] + P[at(i + 1, 0) * 3 + k]) / 2;
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const k = at(i, j) * 3;
        if ((part && !j) || (!part && j === m - 1)) slope(P[k], P[k + 2], rs[j], pts[i]).toArray(N, k);
        else {
          a.fromArray(P, at(i + 1, j) * 3).sub(c.fromArray(P, at(i - 1, j) * 3)); b.fromArray(P, at(i, Math.min(m - 1, j + 1)) * 3).sub(c.fromArray(P, at(i, Math.max(0, j - 1)) * 3));
          a.cross(b).normalize(); if (a.y < 0) a.negate(); a.toArray(N, k);
        }
        // Zagłębienia terenu są ciemniejsze, grzbiety jaśniejsze.
        const y = P[k + 1], av = (P[at(i + 1, j) * 3 + 1] + P[at(i - 1, j) * 3 + 1] + P[at(i, Math.min(m - 1, j + 1)) * 3 + 1] + P[at(i, Math.max(0, j - 1)) * 3 + 1]) / 4;
        A[k + 2] = Math.max(0.6, Math.min(1.12, 1 - ((av - y) / (rs[Math.min(m - 1, j + 1)] - rs[Math.max(0, j - 1)])) * 3.2));
      }
      for (let s = 0; s < S; s++) {
        const i0 = Math.floor((s * n) / S), i1 = Math.floor(((s + 1) * n) / S), w = i1 - i0 + 1, pos = new Float32Array(w * m * 3), nor = new Float32Array(w * m * 3), av = new Float32Array(w * m * 3), idx = [];
        for (let j = 0; j < m; j++) for (let i = 0; i < w; i++) {
          const q = at(i0 + i, j) * 3, o = (j * w + i) * 3;
          for (let k = 0; k < 3; k++) { pos[o + k] = P[q + k]; nor[o + k] = N[q + k]; av[o + k] = A[q + k]; }
          if (j < m - 1 && i < w - 1) { const e = j * w + i, f = e + 1, g = e + w, h = g + 1; idx.push(e, g, f, f, g, h); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aV', new THREE.BufferAttribute(av, 3)); g.setIndex(idx);
        const mesh = new THREE.Mesh(g, mat);
        mesh.matrixAutoUpdate = false; mesh.renderOrder = 2;
        scene.add(mesh);
      }
    });
    return base;
  }

  // ---------- Daleka roślinność ----------
  // Prostszy materiał kopii: korony z teksturą liści i postrzępioną krawędzią, trzciny, głazy na brzegu.
  G.matMakers.far = () => new THREE.ShaderMaterial({
    name: 'far', uniforms: { ...U },
    vertexShader: `
      ${G.gfx.LIB}
      attribute vec4 aCol, aMat;
      varying vec3 vWp, vN, vP; varying vec4 vC, vK;
      void main() {
        mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
          M = modelMatrix * instanceMatrix;
        #endif
        vec4 w = M * vec4(position, 1.0);
        float layer = floor(aMat.x * 255.0 + 0.5), seed = fract(M[3].x * 0.317 + M[3].z * 0.731);
        vP = w.xyz;
        float g = smoothstep(0.36, 0.8, textureLod(uNoise, w.xz * 0.028 - uWind.xy * uWind.w, 0.0).g);
        w.xz += uWind.xy * (max(position.y, 0.0) * 0.024 * (g + 0.25 * sin(uTime * 1.6 + seed * 30.0)));
        vWp = w.xyz; vN = normalize(mat3(M) * normal); vC = aCol;
        vK = vec4(layer, layer == 6.0 || layer == 8.0 ? 1.0 : 0.0, seed, aMat.y * 2.0);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      ${G.gfx.LIB}
      varying vec3 vWp, vN, vP; varying vec4 vC, vK;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), gn = normalize(vN);
        vec3 w = gn * gn; w *= w; w *= w; w /= w.x + w.y + w.z;
        float r = fract(ign(floor(gl_FragCoord.xy * 0.5) * 2.0) + uFx.x);
        int ax = r < w.x ? 0 : r < w.x + w.y ? 1 : 2;
        vec4 t = texture(uDetail, vec3((ax == 0 ? vP.zy : ax == 1 ? vP.xz : vP.xy) * 0.36, floor(vK.x + 0.5)));
        float leaf = vK.y, nv = dot(gn, V);
        if (leaf > 0.5 && nv < (0.8 - t.a) * 0.9) discard;
        vec2 d2 = (t.gb - 0.5) * 2.0 * vK.w;
        vec3 n = normalize(gn + (ax == 0 ? vec3(0.0, d2.y, d2.x) : ax == 1 ? vec3(d2.x, 0.0, d2.y) : vec3(d2, 0.0)));
        vec3 alb = vC.rgb * vC.rgb * max(1.0 + (t.r - 0.5) * 1.5, 0.15);
        // Każde drzewo ma trochę inny odcień, niektóre już złocieją.
        alb *= mix(vec3(1.0), vK.z > 0.9 ? vec3(2.1, 1.15, 0.5) : mix(vec3(0.82, 0.94, 0.98), vec3(1.28, 1.08, 0.74), vK.z), leaf);
        float ao = vC.a * mix(1.0, 0.4 + 0.65 * t.a, 0.9), sh = cloudShadow(vWp.xz);
        float d = clamp((dot(n, uSunDir) + 0.2) / 1.2, 0.0, 1.0), back = max(dot(-V, uSunDir), 0.0), f = 1.0 - max(nv, 0.0);
        vec3 c = alb * (uSunCol * (d * sh * mix(0.5, 1.0, ao)) + ambientLight(n) * (ao * (1.0 + 0.5 * f * f)));
        c += alb * alb * vec3(1.8, 1.9, 0.7) * uSunCol * (leaf * sh * (0.2 + 1.3 * back * back) * ao);
        gl_FragColor = vec4(fogged(c, vWp), 1.0);
      }`,
  });
  // Miękki cień pod drzewem na trawie (razem z mgłą, więc znika w oddali).
  G.matMakers.blobShadow = () => G.gfx.blend(new THREE.ShaderMaterial({
    name: 'blobShadow', uniforms: { ...U },
    vertexShader: `${G.gfx.LIB} varying vec3 vWp; varying vec2 vQ; void main() { vQ = position.xz; vec4 w = instanceMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${G.gfx.LIB} varying vec3 vWp; varying vec2 vQ; void main() { float f = max(1.0 - dot(vQ, vQ), 0.0); gl_FragColor = vec4(fogged(ambientLight(vec3(0.0, 1.0, 0.0)) * vec3(0.02, 0.045, 0.02), vWp), f * f * 0.62); }`,
  }));

  // Kopie jednej bryły w sektorach (każdy sektor to jedno polecenie rysowania).
  function scatter(geo, list, S = 10, mat = 'far', order = 1) {
    const L = G.water.LAKE, sec = Array.from({ length: S }, () => []);
    for (const t of list) sec[Math.floor(((Math.atan2(t.z - L.cz, t.x - L.cx) / TAU + 1) % 1) * S)].push(t);
    const d = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    for (const s of sec) {
      if (!s.length) continue;
      // Każdy sektor ma własną „skorupkę” bryły (bufory są wspólne): sterownik zapamiętuje układ danych osobno dla każdej,
      // więc nie musi składać go od nowa przy każdym rysowaniu.
      const g = new THREE.BufferGeometry();
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(geo.index);
      const m = new THREE.InstancedMesh(g, G.sharedMat(mat), s.length);
      s.forEach((t, i) => { d.position.set(t.x, t.y, t.z); d.quaternion.setFromAxisAngle(up, t.ry || 0); if (t.n) d.quaternion.premultiply(q.setFromUnitVectors(up, t.n)); d.scale.set(t.s, t.s * (t.k || 1), t.s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
      m.computeBoundingSphere();
      m.matrixAutoUpdate = false; m.renderOrder = order;
      scene.add(m);
    }
  }
  // Piętro świerka: stożek o wklęsłym profilu i postrzępionym dolnym brzegu.
  function firTier(n, seed) {
    const rnd = G.u.rng(seed), pos = [0, 0.5, 0], nor = [0, 1, 0], col = [1.2, 1.2, 1.05], idx = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU, tip = i % 2, k = j ? (tip ? 1 : 0.72) * rnd.range(0.9, 1.1) : 0.4, y = j ? -0.5 - (tip ? 0.08 : -0.1) : 0.06, v = j ? (tip ? 1.2 : 0.62) : 0.6;
      pos.push(Math.cos(an) * k, y, Math.sin(an) * k); nor.push(Math.cos(an) * 0.84, 0.54, Math.sin(an) * 0.84); col.push(v, v, v * 0.92);
    }
    for (let i = 0; i < n; i++) { const e = 1 + i, f = 1 + ((i + 1) % n), g = e + n, h = f + n; idx.push(0, f, e, e, f, g, f, h, g); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    return geo;
  }
  function makeForests(pts) {
    const rnd = G.u.rng(41), n = pts.length, C = G.plants.GEO.cores, puff = { tex: 'leaves', det: 0.8, exact: true };
    const fir = (tiers, seg) => G.mergeGeo((B) => {
      B.taper(0x5b4030, 0, 0.6, 0, 0.12, 0.18, 1.4, 0, 0, 0, { seg: 5, tex: 'bark' });
      for (let i = 0; i < tiers; i++) { const k = i / (tiers - 1); B.add(firTier(seg, i + 3), [0x24503a, 0x2a5c3c, 0x316a40, 0x3b7845, 0x4a8a4c][Math.round(k * 4)], 0, 1.35 + k * 3.35, 0, 1.55 - k * 0.98, 1.75 - k * 0.45, 1.55 - k * 0.98, 0, i * 1.3, 0, { tex: 'grass', det: 0.7, exact: true, ao: (wx, wy, wz) => Math.min(1, 0.55 + 0.4 * Math.hypot(wx, wz)) }); }
    });
    const crown = (list) => G.mergeGeo((B) => {
      B.taper(0x6b4c38, 0, 0.8, 0, 0.13, 0.22, 1.9, 0, 0, 0, { seg: 6, tex: 'bark' });
      list.forEach(([x, y, z, s, c], i) => B.add(C[i % 3], c, x, y, z, s, s * 0.86, s, 0, x * 3 + i, 0, { ...puff, ao: (wx, wy) => 0.4 + 0.6 * T.smooth(1.3, 3.4, wy) }));
    });
    const NEAR = [[0.1, 2.35, 0.05, 1.2, 0x44803a], [0.95, 2.15, 0.35, 0.82, 0x3d7836], [-0.9, 2.1, -0.25, 0.9, 0x3b7335], [-0.15, 2.2, 0.95, 0.76, 0x4a883c], [0.15, 3.25, -0.1, 0.92, 0x6aa044]];
    const lists = { fir: [], firFar: [], round: [], roundFar: [] }, blobs = [], nrm = (x, z, r, p) => { const e = 1.2; return new THREE.Vector3(landH(x - e, z, r - p.nx * e) - landH(x + e, z, r + p.nx * e), 2 * e, landH(x, z - e, r - p.nz * e) - landH(x, z + e, r + p.nz * e)).normalize(); };
    const falls = (x, z, r, m = 1) => (Math.abs(x - 76) < 10 && z < -36 && r < 12) || (Math.abs(x - 20) < 9 && z < -36 && r < 12) || SITES.some((s) => Math.abs(x - s.x) < (s.k === 'mill' ? 5.4 : 3.7) * m && z > s.z - 3.6 * m && z < s.z + 30);
    for (let i = 0; i < 1500; i++) {
      const p = pts[Math.floor(rnd() * n)], r = 3.2 + Math.pow(rnd(), 1.5) * 96, a = (rnd() - 0.5) * 4;
      const x = p.x + p.nx * r - p.nz * a, z = p.z + p.nz * r + p.nx * a;
      // Las rośnie kępami, na łąkach zostają polany; wysoko tylko świerki.
      if ((woods(x, z) < 0.46 && rnd() < 0.86) || falls(x, z, r)) continue;
      const y = landH(x, z, r);
      if (y > 17) continue;
      const t = { x, y: y - 0.2, z, s: rnd.range(0.85, 1.6) * (1 + r * 0.007), k: rnd.range(0.9, 1.25), ry: rnd() * TAU }, isFir = y > 7 || T.fbm(x * 0.02, 7, z * 0.02, 2) > 0.5;
      lists[(isFir ? 'fir' : 'round') + (r > 16 ? 'Far' : '')].push(t);
      if (r < 26) blobs.push({ x, y: y + 0.07, z, s: t.s * 2.1, n: nrm(x, z, r, p) });
    }
    scatter(fir(5, 18), lists.fir); scatter(fir(4, 12), lists.firFar);
    scatter(crown(NEAR), lists.round); scatter(crown([NEAR[0], NEAR[2], NEAR[4]].map((q) => [q[0], q[1], q[2], q[3] * 1.12, q[4]])), lists.roundFar);
    // Brzeg: krzewy, trzciny i głazy zebrane w kępy (gęściej po stronie widocznej z kamery).
    const shrubs = [], reeds = [], stones = [];
    for (let i = 0; i < 1500; i++) {
      const p = pts[Math.floor(rnd() * n)], q = rnd(), k = rnd();
      if (p.z > 20 && k < 0.5) continue;
      const r = q < 0.36 ? rnd.range(1.3, 9) : q < 0.7 ? rnd.range(-0.9, 0.5) : rnd.range(-0.7, 2.2), a = (rnd() - 0.5) * 3, x = p.x + p.nx * r - p.nz * a, z = p.z + p.nz * r + p.nx * a;
      if (falls(x, z, r, 0.72) || T.fbm(x * 0.16, 3, z * 0.16, 2) < (q < 0.36 ? 0.42 : 0.5)) continue;
      const y = landH(x, z, r);
      if (q < 0.36) { const s = rnd.range(0.5, 1.15); shrubs.push({ x, y: y - 0.1, z, s, k: rnd.range(0.8, 1.15), ry: rnd() * TAU }); blobs.push({ x, y: y + 0.06, z, s: s * 1.5, n: nrm(x, z, r, p) }); }
      else if (q < 0.7) reeds.push({ x, y: y - 0.1, z, s: rnd.range(0.9, 1.5), ry: rnd() * TAU });
      else stones.push({ x, y: y + 0.05, z, s: rnd.range(0.25, 0.85) * (rnd() < 0.12 ? 1.8 : 1), k: rnd.range(0.7, 1), ry: rnd() * TAU });
    }
    scatter(G.mergeGeo((B) => { [[0, 0.42, 0, 0.62, 0x3c7434], [0.52, 0.3, 0.12, 0.44, 0x35692f], [-0.45, 0.32, -0.14, 0.48, 0x457f39], [0.05, 0.68, -0.05, 0.4, 0x5f9540]].forEach(([x, y, z, s, c], i) => B.add(G.plants.GEO.coresFar[i % 3], c, x, y, z, s * 1.12, s * 0.92, s * 1.12, 0, i * 2, 0, { ...puff, ao: (wx, wy) => 0.42 + 0.58 * T.smooth(0.05, 0.75, wy) })); }), shrubs);
    scatter(G.mergeGeo((B) => {
      const up = () => [0, 1, 0], F = G.plants.GEO.blades;
      for (let i = 0; i < 11; i++) for (const s of [1, -1]) { const g = F[i % 2].clone(), ix = g.index.array; if (s < 0) for (let q = 0; q < ix.length; q += 3) { const v = ix[q]; ix[q] = ix[q + 1]; ix[q + 1] = v; } const an = i * 2.4, d = 0.12 + 0.05 * i; B.add(g, [0x7f9f46, 0x93ad50, 0x6b8f40][i % 3], Math.cos(an) * d, 0, Math.sin(an) * d, 0.8, 0.75 + (i % 4) * 0.16, 0.5, 0.08, an, 0, { order: 'YXZ', tex: 'clay', det: 0.1, exact: true, nrm: up, owned: true }); }
      for (const [x, z, h] of [[0.18, 0.1, 1.15], [-0.22, 0.2, 0.98]]) { B.taper(0x7c9148, x, h / 2, z, 0.01, 0.014, h, 0, 0, 0, { seg: 4 }); B.sphere(0x7a4c2c, x, h, z, 0.045, 0.13, 0.045, 0, 0, 0, { detail: 'tiny' }); }
    }), reeds);
    for (let v = 0; v < 2; v++) scatter(G.mergeGeo((B) => { B.add(T.rockGeo(v * 2, 1), 0x9a938a, 0, 0, 0, 1, 0.8, 0.95, 0, 0, 0, { tex: 'rock', det: 0.8, exact: true }); }), stones.filter((s, i) => i % 2 === v));
    for (const s of SITES) blobs.push({ x: s.x + 0.4, y: s.y + 0.09, z: s.z + 0.3, s: s.k === 'mill' ? 3.4 : 3.6 });
    const disc = new THREE.CircleGeometry(1, 12); disc.rotateX(-Math.PI / 2);
    scatter(disc, blobs, 10, 'blobShadow', 6);
  }
  // Skalna ściana: warstwy różnej twardości tworzą półki, a żebra i szczeliny dzielą ją na bloki. Na półkach rośnie mech.
  const STRATA = [0x9a8f84, 0x857b73, 0xaa9b87, 0x766e69, 0xb3a28c, 0x8e8278, 0xa08e7c];
  function cliff(B, x, z, w, d, top, seed, fall = 0) {
    const pts = T.ringBox(x, z, w, d, 1.7, 0.56), n = pts.length, LR = G.textures.LAYER.rock / 255, c = new THREE.Color(), mossC = new THREE.Color(0x5f7c34), rnd = G.u.rng(seed);
    G.props.shoreBox(x, z, w / 2, d / 2, 1.7);
    T.edges.push({ pts, top, closed: true });
    T.turf(B, pts, x, z, top, seed);
    // Tylnej ściany nigdy nie widać, więc siatka obejmuje przód i boki.
    const i0 = pts.findIndex((p, i) => p.nz > -0.5 && pts[(i + n - 1) % n].nz <= -0.5), cols = [];
    for (let i = 0; i < n; i++) { const p = pts[(i0 + i) % n]; if (p.nz <= -0.5) break; cols.push(p); }
    const W = cols.length, H = Math.round((top + 1.3) / 0.4) + 1, N = W * H;
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), col = new Float32Array(N * 4), mat = new Float32Array(N * 4), uv = new Float32Array(N * 2), idx = [], inf = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = cols[i], y = top - 0.28 - ((top + 1.0) * j) / (H - 1), k = (j * W + i) * 3;
      const q = (y + (T.noise(p.x * 0.24 + seed, 0, p.z * 0.24) - 0.5) * 1.7) / 1.5, lv = Math.floor(q), f = q - lv;
      const hard = T.noise(lv * 5.3 + seed, p.x * 0.17, p.z * 0.17), rib = T.fbm(p.x * 0.42 + seed, y * 0.05, p.z * 0.42, 2) - 0.5;
      const crack = 1 - T.smooth(0, 0.1, Math.abs(T.noise(p.x * 0.75 + seed * 2, y * 0.12 + lv * 0.4, p.z * 0.75) - 0.5));
      const prof = T.smooth(0, 0.14, f) * (1 - 0.55 * T.smooth(0.62, 1, f));
      let r = (top - y) * 0.11 + rib * 2.5 + (0.12 + hard * 1.15) * prof - crack * 0.38 + (T.fbm(p.x * 1.8, y * 1.8, p.z * 1.8 + seed, 2) - 0.5) * 0.42;
      if (fall && p.nz > 0.5) r += (-0.55 - r) * (1 - T.smooth(fall * 0.5, fall * 1.05, Math.abs(p.x - x))); // koryto za wodą
      r *= T.smooth(0, 1.1, top - 0.28 - y);
      pos[k] = p.x + p.nx * r; pos[k + 1] = y; pos[k + 2] = p.z + p.nz * r;
      inf.push([lv, crack, prof]);
      if (j < H - 1 && i < W - 1) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Vector3(), ledges = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const o = j * W + i, k = o * 3, [lv, crack, prof] = inf[o], x0 = pos[k], y = pos[k + 1], z0 = pos[k + 2];
      a.fromArray(pos, (j * W + Math.min(W - 1, i + 1)) * 3).sub(e.fromArray(pos, (j * W + Math.max(0, i - 1)) * 3));
      b.fromArray(pos, (Math.min(H - 1, j + 1) * W + i) * 3).sub(e.fromArray(pos, (Math.max(0, j - 1) * W + i) * 3));
      b.cross(a).normalize().toArray(nor, k);
      const moss = T.smooth(0.28, 0.62, b.y + (T.noise(x0 * 0.9, y, z0 * 0.9 + seed) - 0.5) * 0.35) * T.smooth(0.3, 1.2, y);
      c.set(STRATA[((lv * 3 + seed) % 7 + 7) % 7]).multiplyScalar(0.78 + 0.44 * T.noise(x0 * 1.1, y * 0.14, z0 * 1.1 + seed)).lerp(mossC, moss * 0.85);
      col[o * 4] = Math.sqrt(c.r); col[o * 4 + 1] = Math.sqrt(c.g); col[o * 4 + 2] = Math.sqrt(c.b);
      col[o * 4 + 3] = (1 - 0.6 * crack) * (0.42 + 0.58 * T.smooth(0, 1.5, top - y)) * (0.66 + 0.34 * prof);
      mat[o * 4] = LR; mat[o * 4 + 1] = 0.6; mat[o * 4 + 2] = 0.88; uv[o * 2] = -1000;
      if (moss > 0.75 && y > 1.2 && y < top - 1.3 && (!fall || Math.abs(x0 - x) > fall * 0.9)) ledges.push([x0, y, z0]);
    }
    B.raw('solid', x, { position: pos, normal: nor, aCol: col, aMat: mat, aUv: uv, index: idx });
    // Krzaczki na półkach skalnych.
    const used = [];
    for (let i = 0; i < 40 && used.length < w * 0.5 && ledges.length; i++) {
      const q = rnd.pick(ledges);
      if (used.some((u) => Math.hypot(u[0] - q[0], u[1] - q[1], u[2] - q[2]) < 2.1)) continue;
      used.push(q); G.plants.bush(B, q[0], q[1] - 0.12, q[2] - 0.1, rnd.range(0.55, 0.95), false);
    }
  }
  // Klif z wodospadem w tle (z głazami u podnóża).
  function makeWaterfall(B, x, z, top, width, wide = 14) {
    cliff(B, x, z - 1.5, wide, 10, top, 11 + Math.floor(x), width);
    cliff(B, x - wide * 0.66, z - 0.4, 7, 8, top - 2.6, 31);
    cliff(B, x + wide * 0.62, z - 0.8, 6, 8.5, top - 1.6, 57);
    const rnd = G.u.rng(Math.floor(x));
    for (let i = 0; i < 26; i++) {
      const bx = x + rnd.range(-wide * 1.0, wide * 0.95), s = rnd.range(0.5, 1.5) * (i % 4 ? 0.8 : 1.25);
      if (Math.abs(bx - x) < width * 0.75 + s * 0.6) continue;
      T.stone(B, bx, rnd.range(-0.35, 0.15), z + 4.3 + rnd.range(-0.4, 1.7), s, { far: true, variant: Math.floor(rnd() * 6), ry: rnd() * TAU, color: rnd.pick([0x8d867d, 0x9c958a, 0x7b7570]), sy: rnd.range(0.7, 1.1) });
    }
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) T.stone(B, x + k * (width * 0.62 + i * 0.75), -0.2 + i * 0.1, z + 4.6 - i * 0.3, 0.8 + rnd() * 0.5, { far: true, variant: i, color: 0x857f78 });
    for (let i = 0; i < Math.floor(wide / 2); i++) { const bx = x - wide / 2 + 1 + i * 2; if (Math.abs(bx - x) > width * 0.75) G.plants.bush(B, bx, top, z + rnd.range(0.3, 2), rnd.range(1.1, 1.6), false); }
    G.plants.tree(B, x + wide * 0.34, top, z - 0.8, 1.35, { simple: true });
    G.plants.tree(B, x - wide * 0.3, top, z - 2, 1.5, { simple: true, kind: 'gold' });
    G.water.makeFall(x, z + 3.5, top, width);
  }

  // ---------- Osada na drugim brzegu ----------
  // r = odległość od wody; dokładne położenie liczy placeSites z linii brzegu.
  const SITES = [{ k: 'mill', x: 2.5, r: 9.5, s: 1.18, ry: 0.14 }, { k: 'house', x: -13.4, r: 9.5, ry: 0.3 }, { k: 'house', x: -6, r: 6.5, ry: 0.7 },
    { k: 'house', x: 41.5, r: 5.5, ry: 0.5 }, { k: 'house', x: 47.2, r: 8.6, ry: -0.2 }, { k: 'house', x: 53, r: 5, ry: -0.65 }, { k: 'house', x: 59, r: 8.2, ry: 0.35 }, { k: 'chapel', x: 50.4, r: 15, ry: 0.1 },
    { k: 'mill', x: 105, r: 9, s: 1.05, ry: -0.16 }, { k: 'house', x: 97.6, r: 5.5, ry: 0.55 }, { k: 'house', x: 112, r: 5.2, ry: -0.5 }];
  const chimneys = [], sails = [], boats = [];
  function placeSites(pts) {
    const far = pts.filter((p) => p.nz < -0.92).sort((a, b) => a.x - b.x);
    for (const s of SITES) {
      const i = far.findIndex((p) => p.x > s.x), a = far[i - 1], b = far[i], k = (s.x - a.x) / (b.x - a.x);
      s.shore = a.z + (b.z - a.z) * k; s.z = s.shore - s.r; s.y = landH(s.x, s.z, s.r);
    }
  }
  // Szczyt domu: trójkątny graniastosłup o płaskich ściankach (kalenica wzdłuż X).
  const flat = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
  const prismGeo = () => {
    const A = [-0.5, 0, 0.5], C = [0.5, 0, 0.5], D = [0.5, 0, -0.5], E = [-0.5, 0, -0.5], F = [-0.5, 1, 0], H = [0.5, 1, 0], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([A, C, H, A, H, F, D, E, F, D, F, H, C, D, H, E, A, F].flat(), 3));
    return flat(g);
  };
  const BEAM = 0x6b4933, NG = { noGround: true };
  // Świecące okno z ramą i okiennicami.
  function pane(B, x, y, z, ry, w, h, shutter) {
    B.push(x, y, z, ry);
    B.box(0xffc670, 0, 0, 0, w, h, 0.05, 0.01, 0, 0, 0, { ...NG, emi: 0.85, exact: true, det: 0 });
    B.box(BEAM, 0, h / 2 + 0.04, 0.02, w + 0.14, 0.08, 0.09, 0.02, 0, 0, 0, NG); B.box(BEAM, 0, -h / 2 - 0.04, 0.03, w + 0.2, 0.08, 0.14, 0.02, 0, 0, 0, NG);
    B.box(BEAM, 0, 0, 0.03, 0.05, h, 0.05, 0.01, 0, 0, 0, NG); B.box(BEAM, 0, 0, 0.03, w, 0.05, 0.05, 0.01, 0, 0, 0, NG);
    if (shutter) for (const q of [-1, 1]) B.box(shutter, q * (w / 2 + 0.15), 0, 0.02, 0.22, h + 0.08, 0.05, 0.02, 0, 0, 0, { ...NG, tex: 'wood', det: 0.6 });
    B.pop();
  }
  // Dach z zachodzących na siebie rzędów (kalenica wzdłuż X).
  function roofing(B, color, W, D, y, RH, ov) {
    const th = Math.atan(RH / (D / 2)), run = D / 2 + ov, n = 5, o = { ...NG, tex: 'wood', det: 0.8, rough: 0.9 };
    for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const zz = (run * (i + 0.5)) / n; B.box(color, 0, y + RH + 0.09 - Math.tan(th) * zz, q * zz, W + (i % 2) * 0.06, 0.12, (run / Math.cos(th) / n) * 1.25, 0.03, q * (th - 0.08), 0, 0, o); }
    B.cyl(color, 0, y + RH + 0.13, 0, 0.1, W + 0.1, 0, 0, Math.PI / 2, { ...o, low: true });
  }
  const local = (s, k) => (x, y, z) => { const c = Math.cos(s.ry), q = Math.sin(s.ry); return new THREE.Vector3(s.x + (x * c + z * q) * k, s.y + y * k, s.z + (z * c - x * q) * k); };
  const glowAt = (v) => G.props.lamps.push({ x: v.x, y: v.y, z: v.z, r: 0 });
  function house(B, s, prism) {
    const rnd = G.u.rng(Math.floor(s.x * 7 + 900)), W = rnd.range(3.2, 4.0), D = 2.7, H = 1.75, RH = rnd.range(1.5, 1.85), e = 0.35 + H, K = 1.15, at = local(s, K);
    const wall = rnd.pick([0xf6ead2, 0xf3dcc0, 0xefe6d8, 0xf6deb8]), roof = rnd.pick([0xb8543a, 0xa5473a, 0xa0603c, 0x5f7688]), shut = rnd.pick([0x3f7a6a, 0x4a6f9a, 0x9a4a3c, 0x6f8a45]), side = rnd() < 0.5 ? -1 : 1;
    B.push(s.x, s.y, s.z, s.ry, K);
    B.box(0x8f867d, 0, -0.1, 0, W + 0.18, 1.0, D + 0.18, 0.08, 0, 0, 0, { ...NG, tex: 'rock', det: 1 });
    B.box(wall, 0, 0.35 + H / 2, 0, W, H, D, 0.04, 0, 0, 0, { ...NG, det: 0.6 });
    B.add(prism, wall, 0, e - 0.02, 0, W - 0.04, RH, D, 0, 0, 0, { ...NG, det: 0.6 });
    roofing(B, roof, W + 0.66, D, e, RH, 0.4);
    // Szachulec: belki narożne, oczep i zastrzały.
    for (const q of [-1, 1]) { B.box(BEAM, q * (W / 2 - 0.05), 0.35 + H / 2, D / 2 - 0.03, 0.15, H, 0.12, 0.02, 0, 0, 0, NG); B.box(BEAM, q * W * 0.42, 0.95, D / 2 + 0.005, 0.1, 1.15, 0.06, 0.02, 0, 0, q * 0.5, NG); for (const zz of [-1, 1]) B.box(BEAM, q * (W / 2 + 0.005), e + RH * 0.42, zz * D * 0.23, 0.07, RH * 1.05, 0.1, 0.02, zz * -Math.atan(D / 2 / RH), 0, 0, NG); }
    B.box(BEAM, 0, e - 0.07, D / 2 + 0.005, W, 0.14, 0.1, 0.02, 0, 0, 0, NG);
    B.box(0x7e4330, side * W * 0.02, 0.95, D / 2 + 0.02, 0.66, 1.25, 0.07, 0.03, 0, 0, 0, { ...NG, tex: 'wood', det: 0.8 });
    for (const q of [-1, 1]) { pane(B, q * W * 0.29, 1.3, D / 2 + 0.01, 0, 0.5, 0.58, shut); pane(B, q * (W / 2 + 0.01), 1.3, 0.15, (q * Math.PI) / 2, 0.5, 0.58, shut); pane(B, q * (W / 2 + 0.01), e + RH * 0.3, 0, (q * Math.PI) / 2, 0.36, 0.42, 0); glowAt(at(q * W * 0.29, 1.3, D / 2 + 0.1)); }
    B.box(0x9a8f86, side * W * 0.27, e + RH, -0.42, 0.44, 1.35, 0.44, 0.04, 0, 0, 0, { ...NG, tex: 'rock', det: 1 });
    B.box(0x7d736c, side * W * 0.27, e + RH + 0.7, -0.42, 0.54, 0.12, 0.54, 0.03, 0, 0, 0, { ...NG, tex: 'rock' });
    B.pop();
    chimneys.push(at(side * W * 0.27, e + RH + 0.8, -0.42));
  }
  function chapel(B, s, prism) {
    const K = 1.15, at = local(s, K), wall = 0xf7f0e3, roof = 0x5f7688, spire = flat(new THREE.ConeGeometry(1, 1, 4, 1));
    B.push(s.x, s.y, s.z, s.ry, K);
    B.box(0x8f867d, 0, -0.1, -0.4, 2.8, 1.0, 4.4, 0.08, 0, 0, 0, { ...NG, tex: 'rock', det: 1 });
    B.push(0, 0, -0.9, Math.PI / 2);
    B.box(wall, 0, 1.4, 0, 3.4, 2.1, 2.5, 0.04, 0, 0, 0, { ...NG, det: 0.5 }); B.add(prism, wall, 0, 2.43, 0, 3.36, 1.7, 2.5, 0, 0, 0, NG); roofing(B, roof, 3.8, 2.5, 2.45, 1.7, 0.32);
    B.pop();
    B.box(wall, 0, 2.7, 1.1, 1.6, 4.9, 1.6, 0.05, 0, 0, 0, { ...NG, det: 0.5 });
    for (const y of [3.3, 5.12]) B.box(0xd8c8ac, 0, y, 1.1, 1.78, 0.14, 1.78, 0.03, 0, 0, 0, NG);
    B.add(spire, roof, 0, 6.55, 1.1, 1.3, 2.8, 1.3, 0, Math.PI / 4, 0, { ...NG, tex: 'wood', det: 0.6, owned: true });
    B.sphere(0xffcf5a, 0, 8.02, 1.1, 0.12, 0.12, 0.12, 0, 0, 0, { ...NG, metal: 0.8, rough: 0.3, detail: 'low' });
    B.cyl(0xfff0cf, 0, 4.25, 1.9, 0.42, 0.05, Math.PI / 2, 0, 0, { ...NG, emi: 0.35, exact: true, low: true }); B.box(0x3c342e, 0, 4.36, 1.94, 0.05, 0.26, 0.03, 0.01, 0, 0, 0, NG); B.box(0x3c342e, 0.09, 4.25, 1.94, 0.2, 0.05, 0.03, 0.01, 0, 0, 0, NG);
    pane(B, 0, 2.4, 1.91, 0, 0.42, 0.9, 0); B.box(0x7e4330, 0, 0.95, 1.92, 0.7, 1.3, 0.07, 0.03, 0, 0, 0, { ...NG, tex: 'wood' });
    for (const q of [-1, 1]) for (const zz of [-1.9, -0.6]) pane(B, q * 1.26, 1.6, zz, (q * Math.PI) / 2, 0.36, 0.95, 0);
    B.pop();
    glowAt(at(0, 2.4, 2.0));
  }
  function windmill(B, s) {
    const at = local(s, s.s), wall = 0xf5ead6, red = 0xa9483a, o = { ...NG, tex: 'wood', det: 0.7 };
    B.push(s.x, s.y, s.z, s.ry, s.s);
    B.taper(0x8f867d, 0, 0.35, 0, 1.72, 1.86, 1.9, 0, 0, 0, { ...NG, tex: 'rock', det: 1.1, seg: 20 });
    B.taper(wall, 0, 3.55, 0, 1.08, 1.66, 4.6, 0, 0, 0, { ...NG, seg: 24, hseg: 3, det: 0.7 });
    // Galeryjka z balustradą.
    B.cyl(0x8a5f40, 0, 2.3, 0, 2.15, 0.12, 0, 0, 0, o); B.torus(0x8a5f40, 0, 2.95, 0, 2.08, 0.045, Math.PI / 2, 0, 0, { ...o, seg: 28, tseg: 6 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; B.box(0x8a5f40, Math.cos(a) * 2.08, 2.62, Math.sin(a) * 2.08, 0.07, 0.62, 0.07, 0.015, 0, -a, 0, o); if (i % 2) B.box(0x704b33, Math.cos(a) * 1.75, 1.95, Math.sin(a) * 1.75, 0.8, 0.09, 0.09, 0.02, 0, -a, 0.75, o); }
    // Czapa.
    B.torus(0x8a5f40, 0, 5.85, 0, 1.12, 0.09, Math.PI / 2, 0, 0, { ...o, seg: 28, tseg: 6 });
    const cap = new THREE.LatheGeometry([[1.28, 0], [1.2, 0.35], [0.98, 0.8], [0.62, 1.25], [0.26, 1.6], [0.001, 1.95]].map(([a, b]) => new THREE.Vector2(a, b)), 24);
    B.add(cap, red, 0, 5.86, 0, 1, 1, 1, 0, 0, 0, { ...o, det: 1, owned: true });
    B.sphere(0xffcf5a, 0, 7.86, 0, 0.12, 0.12, 0.12, 0, 0, 0, { ...NG, metal: 0.8, rough: 0.3, detail: 'low' });
    B.cyl(0x5c4030, 0, 6.25, 1.2, 0.15, 1.3, Math.PI / 2, 0, 0, o);
    pane(B, 0, 4.7, 1.3, 0, 0.42, 0.55, 0); pane(B, 0.55, 3.55, 1.3, 0.4, 0.42, 0.55, 0); pane(B, -0.62, 1.55, 1.55, -0.4, 0.4, 0.5, 0);
    B.box(0x7e4330, 0.1, 1.0, 1.74, 0.72, 1.35, 0.1, 0.03, -0.05, 0, 0, o);
    B.pop();
    for (const v of [[0, 4.7, 1.4], [0.55, 3.55, 1.4], [-0.62, 1.55, 1.7]]) glowAt(at(...v));
    // Śmigi: cztery kratownice z płótnem.
    const g = G.mergeGeo((M) => {
      M.cyl(0x5c4030, 0, 0, 0, 0.26, 0.34, Math.PI / 2, 0, 0, o);
      for (let i = 0; i < 4; i++) {
        M.push(0, 0, 0, 0, 1, 0, (i * Math.PI) / 2 + 0.35);
        M.box(0x6b4933, 0, 2.05, 0, 0.13, 4.1, 0.11, 0.02, 0, 0, 0, o); M.box(0x7b563c, 0.82, 2.35, 0.09, 0.06, 3.3, 0.05, 0.015, 0, 0, 0, o);
        for (let q = 0; q < 8; q++) M.box(0x7b563c, 0.38, 0.75 + q * 0.457, 0.045, 0.92, 0.055, 0.05, 0.015, 0, -0.1, 0, o);
        M.box(0xfaf1de, 0.43, 2.35, 0.02, 0.74, 3.22, 0.03, 0.01, 0, -0.1, 0, { det: 0.7 });
        M.pop();
      }
    });
    const pivot = new THREE.Group(), m = new THREE.Mesh(g, G.sharedMat('solidDyn'));
    pivot.position.copy(at(0, 6.25, 1.9)); pivot.rotation.y = s.ry; pivot.scale.setScalar(s.s); pivot.add(m); scene.add(pivot);
    sails.push(m);
  }
  function makeVillage(B) {
    const prism = prismGeo(), rnd = G.u.rng(8);
    for (const s of SITES) (s.k === 'mill' ? windmill : s.k === 'chapel' ? chapel : house)(B, s, prism);
    // Pomosty przy domach stojących blisko wody.
    for (const s of SITES) if (s.k === 'house' && s.r < 6) {
      const x = s.x + 2.2, z0 = s.shore - 1.2, L = 6;
      B.box(0xa97a50, x, 0.42, z0 + L / 2, 1.1, 0.12, L, 0.03, 0, 0, 0, { ...NG, tex: 'wood' });
      for (let i = 0; i < 4; i++) for (const q of [-1, 1]) B.taper(0x7d5637, x + q * 0.5, -0.4, z0 + 1 + i * 1.6, 0.07, 0.09, 2.2, 0, 0, 0, { ...NG, tex: 'bark', seg: 6 });
      if (rnd() < 0.7) {
        B.push(x + 1.6, 0.14, z0 + L - 1.8, 0.25);
        B.add(G.ent.hull(1, false), rnd.pick([0xc05a3c, 0x3f7a9a, 0xd9a441]), 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...NG, tex: 'wood', det: 0.8, owned: true });
        B.sphere(0x9c7048, 0, 0.28, 0, 0.7, 0.05, 1.42, 0, 0, 0, { ...NG, tex: 'wood', det: 0.8 });
        for (const q of [-0.5, 0.5]) B.box(0xd3a26a, 0, 0.42, q, 1.35, 0.06, 0.28, 0.02, 0, 0, 0, { ...NG, tex: 'wood' });
        B.pop();
      }
    }
    makeSmoke(); makeBirds();
    for (let i = 0; i < 2; i++) boats.push(sailboat(i));
  }
  // Żaglówka: kadłub, maszt i wydęte żagle, przez które prześwituje słońce.
  function sailboat(i) {
    const cloth = (a, b, c, belly) => {
      const n = 7, pos = [], idx = [], at = (u, v) => (u * (2 * n + 3 - u)) / 2 + v;
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
        const s = u / n, t = v / n, r = 1 - s - t, k = belly * 7 * (r * s + s * t + t * r) * 0.5;
        pos.push(a[0] * r + b[0] * s + c[0] * t + k, a[1] * r + b[1] * s + c[1] * t, a[2] * r + b[2] * s + c[2] * t);
        if (u + v < n) { idx.push(at(u, v), at(u + 1, v), at(u, v + 1)); if (u + v < n - 1) idx.push(at(u + 1, v), at(u + 1, v + 1), at(u, v + 1)); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const W = { ...NG, tex: 'wood', det: 0.7 }, S = { kind: 'leaf', sway: 0, flutter: 0.03, trans: 0.85, owned: true, exact: true };
    const g = G.model((B) => {
      B.add(G.ent.hull(1, false), i ? 0x2f6f96 : 0xf2e8d8, 0, 0, 0, 1.15, 1, 1.45, 0, 0, 0, { ...W, owned: true });
      B.box(0xb98350, 0, 0.36, 0, 1.3, 0.06, 3.0, 0.02, 0, 0, 0, W);
      B.taper(0x8a5f40, 0, 2.7, 0.35, 0.035, 0.06, 4.9, 0, 0, 0, { ...W, seg: 8 }); B.cyl(0x8a5f40, 0, 0.98, -0.6, 0.035, 2.0, Math.PI / 2, 0, 0, { ...W, low: true });
      B.add(cloth([0, 1.05, 0.28], [0, 1.02, -1.55], [0, 4.95, 0.3], 0.34), 0xfff3df, 0, 0, 0, 1, 1, 1, 0, 0, 0, S);
      B.add(cloth([0, 0.85, 2.15], [0, 1.0, 0.5], [0, 4.3, 0.42], 0.3), i ? 0xffd9a6 : 0xf49a72, 0, 0, 0, 1, 1, 1, 0, 0, 0, S);
      B.box(i ? 0xf49a72 : 0x3f8aa8, 0, 5.25, 0.12, 0.02, 0.22, 0.42, 0.005, 0, 0, 0, NG);
    });
    g.scale.setScalar(1.12);
    scene.add(g);
    return { g, a: i * Math.PI + 1.9, t: i * 3 };
  }
  // Dym z kominów: kłębki płynące z wiatrem, liczone w całości na karcie graficznej.
  const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); return g; };
  function makeSmoke() {
    const N = 9, g = QUAD(), a = new Float32Array(chimneys.length * N * 4);
    chimneys.forEach((c, i) => { for (let q = 0; q < N; q++) a.set([c.x, c.y, c.z, q / N + i * 3.17], (i * N + q) * 4); });
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = chimneys.length * N;
    const m = new THREE.Mesh(g, G.gfx.blend(new THREE.ShaderMaterial({
      name: 'smoke', uniforms: { ...U },
      vertexShader: `${G.gfx.LIB} attribute vec4 iP; varying vec2 vQ; varying vec3 vWp; varying vec2 vA;
        void main() {
          float age = fract(iP.w + uTime * 0.04), s = 0.2 + age * 1.25, w = 0.5 + 0.8 * textureLod(uNoise, iP.xz * 0.028 - uWind.xy * uWind.w, 0.0).g;
          vWp = iP.xyz + vec3(age * age * 3.4 * w + 0.25 * sin(uTime * 0.6 + iP.w * 19.0) * age, age * 3.8, age * 0.6);
          vQ = position.xy; vA = vec2(smoothstep(0.0, 0.1, age) * (1.0 - age) * (1.0 - age) * 0.6, iP.w);
          vec4 v = viewMatrix * vec4(vWp, 1.0); v.xy += position.xy * s; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `${G.gfx.LIB} varying vec2 vQ; varying vec3 vWp; varying vec2 vA;
        void main() {
          float r = length(vQ); vec4 n = textureLod(uNoise, vQ * 0.17 + vA.y * 0.71, 0.0);
          float a = smoothstep(1.0, 0.1, r + (n.g - 0.45) * 1.1) * vA.x;
          gl_FragColor = vec4(fogged(vec3(0.72, 0.70, 0.72) * (ambientLight(vec3(0.0, 1.0, 0.0)) + uSunCol * (0.16 + 0.12 * vQ.y)), vWp), a);
        }`,
    })));
    m.frustumCulled = false; m.renderOrder = 12; m.layers.set(2); m.matrixAutoUpdate = false;
    scene.add(m);
  }
  // Mewy: dwa klucze krążące nad jeziorem; skrzydła poruszają się w shaderze.
  function makeBirds() {
    const g = new THREE.InstancedBufferGeometry(), P = [[0, 0.46], [0, -0.3], [-0.42, 0.2], [-0.42, -0.1], [-1, -0.16], [0.42, 0.2], [0.42, -0.1], [1, -0.16], [-0.13, -0.56], [0.13, -0.56]], a = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(([x, z]) => [x, 0, z]), 3));
    g.setIndex([0, 2, 3, 0, 3, 1, 2, 4, 3, 0, 6, 5, 0, 1, 6, 5, 6, 7, 1, 8, 9]);
    const rnd = G.u.rng(3);
    for (let f = 0; f < 2; f++) for (let i = 0; i < 6 - f; i++) { const k = Math.ceil(i / 2), q = i % 2 ? 1 : -1; a.push(-k * 1.9 + rnd() * 0.5, q * k * 1.6, rnd.range(-0.5, 0.5), rnd() * 0.95 + f); }
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = a.length / 4;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'bird', uniforms: { ...U }, side: THREE.DoubleSide,
      vertexShader: `${G.gfx.LIB} attribute vec4 iP; varying vec3 vWp; varying float vX;
        void main() {
          float f = floor(iP.w), ph = fract(iP.w), t = uTime, an = (f > 0.5 ? -0.024 : 0.02) * t + 1.1 + f * 2.6, dir = f > 0.5 ? -1.0 : 1.0;
          vec3 c = vec3(58.0 + 74.0 * cos(an), 19.0 + 5.0 * f + 2.0 * sin(an * 3.0), -58.0 + 24.0 * sin(an)), fw = normalize(vec3(-74.0 * sin(an), 0.0, 24.0 * cos(an))) * dir, sd = vec3(-fw.z, 0.0, fw.x);
          // Kilka machnięć, potem szybowanie.
          float beat = smoothstep(-0.1, 0.5, sin(t * 0.5 + ph * 5.0)), w = abs(position.x), y = (sin(t * 7.0 + ph * 6.28) * mix(0.05, 0.5, beat) + 0.16) * w * (0.7 + 0.5 * w);
          vec3 o = fw * (iP.x + sin(t * 0.4 + ph * 9.0) * 0.4 + position.z * 0.95) + sd * (iP.y + position.x * 0.95) + vec3(0.0, iP.z + sin(t * 0.5 + ph * 7.0) * 0.4 + y, 0.0);
          vWp = c + o; vX = w; gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
        }`,
      fragmentShader: `${G.gfx.LIB} varying vec3 vWp; varying float vX;
        void main() { vec3 a = mix(vec3(0.82, 0.82, 0.84), vec3(0.16, 0.16, 0.19), smoothstep(0.72, 0.9, vX)); gl_FragColor = vec4(fogged(a * (ambientLight(vec3(0.0, 0.6, 0.6)) + uSunCol * 0.34), vWp), 0.5); }`,
    }));
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.layers.set(2);
    scene.add(m);
  }

  // Wysepki i skały między łąką a dalekim brzegiem: dodają głębi w górnej części kadru.
  function makeIslets(B) {
    const rnd = G.u.rng(19), o = { collider: false, step: 0.62, lv: 0.75, stones: 0.04 };
    const list = [[-4, -19, 3.4, 1.5, 'green'], [11, -27, 4.6, 2.2, 'pink'], [31, -18, 2.6, 1.1, null], [40, -30, 5, 2.6, 'green'], [57, -19, 2.8, 1.2, 'gold'], [66, -31, 3.6, 1.6, null], [92, -21, 3.6, 1.6, 'green'], [106, -30, 5, 2.4, 'gold'], [120, -19, 3, 1.3, 'pink'],
      [-20, -4, 4, 1.7, 'green'], [-17, 14, 3, 1.2, null], [14, 27, 4, 1.4, 'green'], [48, 25, 3.4, 1.2, null], [80, 28, 4.4, 1.6, 'pink'], [112, 25, 3.6, 1.3, null], [137, -6, 4.2, 1.8, 'green'], [139, 12, 3, 1.2, null]];
    for (const [x, z, r, top, kind] of list) {
      const pts = T.ringCircle(x, z, r, 0.68);
      G.props.shoreCirc(x, z, r);
      T.land(B, pts, x, z, top, -2.2, o);
      T.islets.push({ x, z, r, top }); T.edges.push({ pts, top, closed: true });
      if (kind) G.plants.tree(B, x + rnd.range(-0.8, 0.8), top, z - r * 0.15, rnd.range(1.15, 1.5), { simple: true, kind });
      for (let i = 0; i < 3; i++) { const a = rnd() * TAU, d = r * rnd.range(0.35, 0.75); G.plants.bush(B, x + Math.cos(a) * d, top, z + Math.sin(a) * d, rnd.range(0.7, 1.15), rnd() < 0.5); }
      for (let i = 0; i < 5; i++) { const a = rnd() * TAU, d = r * rnd.range(0.95, 1.2); T.stone(B, x + Math.cos(a) * d, -0.05, z + Math.sin(a) * d, rnd.range(0.35, 0.95), { far: true, variant: i, color: 0x918a81 }); }
      const fc = rnd.pick([P.flowerWhite, P.flowerPink, P.flowerYellow, P.flowerPurple]);
      for (let i = 0; i < Math.round(r * 2.6); i++) { const a = rnd() * TAU, d = r * Math.sqrt(rnd.range(0.05, 0.88)); G.plants.flower(B, x + Math.cos(a) * d, top, z + Math.sin(a) * d, i % 3 ? fc : P.flowerWhite, rnd.range(1.1, 1.6)); }
      for (let i = 0; i < 2; i++) { const a = rnd() * TAU; G.plants.reed(B, x + Math.cos(a) * r * 1.12, z + Math.sin(a) * r * 1.12, 8, 1.3); }
    }
  }

  // Poświata lampionów: miękkie krążki zwrócone do kamery, jedno polecenie rysowania.
  function makeLampGlow() {
    const L = G.props.lamps, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
    const a = new Float32Array(L.length * 4);
    L.forEach((l, i) => a.set([l.x, l.y, l.z, i * 1.7], i * 4));
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = L.length;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uK: { value: 0 } },
      vertexShader: 'attribute vec4 iP; uniform float uTime, uK; varying vec2 vQ; varying float vK; void main() { vQ = position.xy; vK = uK * (0.9 + 0.1 * sin(uTime * 7.0 + iP.w * 9.0) * sin(uTime * 3.1 + iP.w)); vec4 c = viewMatrix * vec4(iP.xyz, 1.0); c.xyz += normalize(-c.xyz) * 0.3; c.xy += position.xy * 1.15; gl_Position = projectionMatrix * c; }',
      fragmentShader: 'varying vec2 vQ; varying float vK; void main() { float r = length(vQ), f = max(1.0 - r, 0.0); gl_FragColor = vec4(vec3(1.0, 0.52, 0.17) * (f * f * f * 0.75 + pow(f, 9.0) * 1.6) * vK, 1.0); }',
    });
    G.gfx.blend(m, 'add1');
    glowMesh = new THREE.Mesh(g, m);
    glowMesh.frustumCulled = false; glowMesh.renderOrder = 14; glowMesh.layers.set(2);
    scene.add(glowMesh);
  }

  const lampCol = new THREE.Color(1.0, 0.5, 0.17);
  return {
    skyU,
    get sky() { return sky; },
    init(sc, renderer) {
      scene = sc;
      makeSky();
      G.water.init(scene, renderer);
      const shore = makeValley();
      placeSites(shore);
      makeForests(shore);
      const B = new G.Batcher(28, { far: true, bands: [-36, 5] });
      makeWaterfall(B, 76, -44, 11, 3.4);
      makeWaterfall(B, 20, -45, 8.5, 2.4, 11);
      makeIslets(B);
      makeVillage(B);
      B.build(scene, { shadow: false });
    },
    // Po zbudowaniu poziomu (lampiony już stoją).
    ready() { makeLampGlow(); },
    lampK: 0,
    update(dt, focus) {
      U.uTime.value += dt;
      const w = U.uWind.value;
      w.w += dt * 0.055;
      U.uCloud.value.x += dt * 0.0035; U.uCloud.value.y += dt * 0.0012;
      skyU.uSkyP.value.w += dt * 0.0016;
      // Lampiony świecą po zmroku i rzucają ciepłe plamy na trawę.
      const k = this.lampK;
      if (glowMesh) { glowMesh.visible = k > 0.01; glowMesh.material.uniforms.uK.value = k; }
      if (k > 0.01) for (const l of G.props.lamps) if (l.r) G.fields.light(l.x, l.z, l.r, lampCol, k * 1.9 * (0.94 + 0.06 * Math.sin(U.uTime.value * 7 + l.x)));
      // Wiatraki i żaglówki na drugim brzegu.
      sails.forEach((m, i) => { m.rotation.z -= dt * (0.42 + 0.06 * i); });
      for (const b of boats) {
        b.a += dt * 0.0085; b.t += dt;
        const s = Math.sin(b.a), c = Math.cos(b.a);
        b.g.position.set(56 + 64 * c, Math.sin(b.t * 0.9) * 0.05 - 0.04, -38.4 + 1.5 * s);
        b.g.rotation.set(Math.sin(b.t * 0.7) * 0.02, Math.atan2(-64 * s, 1.5 * c), Math.sin(b.t * 0.55) * 0.035 + 0.05);
      }
      G.water.update(dt, focus);
    },
  };
})();
