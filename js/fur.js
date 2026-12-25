'use strict';
// Futro i pyszczki. Futro to nieprzezroczysta „skóra” i kilkanaście półprzezroczystych warstw nad nią: ta sama siatka
// powtórzona coraz dalej od ciała, a na każdej warstwie tylko przekroje włosków, coraz cieńsze ku górze.
// Krawędzie włosków są miękkie, więc sylwetka jest puszysta także w ruchu. Włosy leżą „pod włos”, kładą się w pędzie
// i świecą pod światło. Cały królik to trzy siatki ze wspólnym szkieletem: skóra, włosy i twarz (oczy, brzegi powiek, wnętrze pyszczka, wąsy, dodatki).
G.fur = (() => {
  const U = G.gfx.U, MAXL = 0.17;
  const Q = { hero: 12, npc: 8 };
  const HASH = `
    vec3 hash33(vec3 p) {
      uvec3 q = uvec3(ivec3(p) + 4096); q = q * 1664525u + 1013904223u;
      q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> 16u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
      return vec3(q & 0xffffu) / 65535.0;
    }`;

  // uShell: x = liczba warstw, y = 1/liczba, z = gęstość włosków, w = skala postaci.
  // uInf: „napuchnięcie” skóry (w odbiciu wody zastępuje warstwy włosów). aX: x = futro głowy (od 0,5: włosy rozchodzą się
  // promieniście od noska, a im bliżej 1, tym dłuższe pasma i bardziej leżą na skórze), y = zacienienie zagłębień,
  // zw = kierunek, w którym układa się włos (wektor zapisany na ośmiościanie).
  const VS = `
    ${G.gfx.LIB}
    #include <skinning_pars_vertex>
    attribute vec4 aCol, aX; uniform vec4 uShell; uniform vec3 uBend; uniform float uInf;
    varying vec3 vWp, vN, vR, vRn, vLoc; varying vec4 vC, vT, vD;
    vec3 octDir(vec2 e) { e = e * 2.0 - 1.0; vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); float t = max(-v.z, 0.0); v.x += v.x >= 0.0 ? -t : t; v.y += v.y >= 0.0 ? -t : t; return normalize(v); }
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
      vec3 comb = octDir(aX.zw) * 0.96; comb -= normal * dot(comb, normal);
      #ifdef USE_SKINNING
        comb = mat3(skinMatrix) * comb;
      #endif
      vec3 wn = normalize(mat3(modelMatrix) * objectNormal), cw = mat3(modelMatrix) * comb / uShell.w;
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      vec2 tf = textureLod(uNoise, position.xz * 0.8 + position.y * 0.55, 0.0).rg;
      float L = aCol.a * ${MAXL.toFixed(3)} * uShell.w * (0.72 + 0.6 * tf.g);
      float g = smoothstep(0.4, 0.8, textureLod(uNoise, wp.xz * 0.03 - uWind.xy * uWind.w, 0.0).g);
      float lay = max(aX.x - 0.5, 0.0) * 2.0;
      vec3 lean = cw * mix(0.75, 1.75, lay) + (uBend + vec3(uWind.x, 0.0, uWind.y) * (g * 0.45)) * (1.0 - 0.45 * lay) + vec3(0.0, -0.18, 0.0);
      wp.xyz += (wn * ((h - 0.3) * (1.0 - 0.42 * lay)) + lean * (h * mix(h, 1.0, lay * 0.7) * 0.8)) * L;
      vT = vec4(wn + lean * h * 1.6, aX.x);
      vWp = wp.xyz; vN = wn; vR = position; vRn = normal; vC = aCol;
      // Wolno zmienne światło liczymy w wierzchołkach: cień chmur, zacienienie, kolorowe światełka.
      vD = vec4(h, cloudShadow(wp.xz), mix(1.0, screenAO(wp.xyz), 0.7) * aX.y, tf.r);
      vLoc = localLight(wp.xyz, 0.7);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
  const FS = `
    ${G.gfx.LIB} ${HASH}
    uniform vec4 uShell; uniform float uId, uRim; uniform vec3 uNose, uEye;
    varying vec3 vWp, vN, vR, vRn, vLoc; varying vec4 vC, vT, vD;
    void main() {
      vec3 m = vR, rn = normalize(vRn), gn = normalize(vN), r = vec3(0.5);
      float lay = max(vT.w - 0.5, 0.0) * 2.0;
      // Na głowie włosy tworzą pasma rozchodzące się od noska: tuż przy nim i przy oczach są drobniutkie, a dalej coraz dłuższe.
      float fine = 1.0, sheen = 1.0;
      if (vT.w > 0.25) {
        vec3 v = vR - uNose, w = vR - vec3(sign(vR.x) * uEye.x, uEye.yz); float d = length(v) + 1e-4, e = length(w) + 1e-4;
        m = uNose + v * ((0.55 * d + 0.027 * log(1.0 + exp((d - 0.3) / 0.06)) + 0.08) / d) + w * (0.07 * (1.0 - exp(-e / 0.07)) / e);
        fine = 1.3; sheen = smoothstep(0.05, 0.24, min(d, e));
      }
      vec3 q = m * uShell.z;
      float h = vD.x, a = 1.0, fuzz = smoothstep(0.04, 0.28, vC.a), tuft = 1.0;
      // Z daleka pojedynczy włosek jest mniejszy niż piksel: wzór przechodzi wtedy w równą, aksamitną warstwę.
      float fw = max(length(dFdx(q)), length(dFdy(q))), far = smoothstep(0.4, 1.25, fw);
      #ifdef TUFT
        // Kosmyki: włosy zbiegają się ku środkom większych komórek, a między kosmykami futro jest krótsze i ciemniejsze.
        vec3 t1 = m * (TUFT * fine) + (textureLod(uNoise, vR.xz * 0.9 + vR.y * 0.6, 0.0).rgb - 0.5) * 1.3, tc = floor(t1);
        vec3 td = t1 - tc - 0.5 - (hash33(tc + 57.0) - 0.5) * 0.6; td -= rn * dot(td, rn);
        tuft = mix(1.0, smoothstep(0.74, 0.1, length(td)), fuzz * (1.0 - 0.5 * lay));
        q += td * (uShell.z / (TUFT * fine) * h * h * 0.6 * fuzz);
      #endif
      #ifdef SHELL
        float tl = 0.48 + 0.52 * tuft;
        if (h > tl) discard;
        a = 0.78 * pow(max(1.0 - h / tl, 0.0), 0.85); // bez max() zaokrąglenie dawało czasem czarny punkcik
        if (far < 1.0) {
          vec3 c = floor(q); r = hash33(c);
          vec3 d = q - c - 0.5 - (r - 0.5) * 0.5; d -= rn * dot(d, rn);
          float k = h / ((0.55 + 0.45 * r.x) * tl), w = 0.78 * (1.0 - 0.72 * k * k);
          a = mix(smoothstep(w, w * 0.35, length(d)) * smoothstep(1.02, 0.72, k), a, far);
        }
        if (a < 0.03) discard;
      #else
        if (far < 1.0) r = hash33(floor(q));
      #endif
      r = mix(r, vec3(0.5), far);
      vec3 V = normalize(cameraPosition - vWp), n = normalize(gn + (r - 0.5) * ((0.1 + 0.32 * h) * fuzz));
      // Każda warstwa bierze jedną próbkę cienia w innym miejscu, a razem dają miękki półcień.
      float nz = fract(frameNoise(gl_FragCoord.xy) + h * 5.236);
      float st = shadowOne(vWp + gn * 0.035, nz) * vD.y, sh = st * shadowDynOne(vWp + gn * 0.05 + uSunDir * 0.07, nz);
      float df = clamp((dot(n, uSunDir) + 0.38) / 1.38, 0.0, 1.0); df *= mix(df, 1.0, 0.4);
      float nv = max(dot(gn, V), 0.0), fr = 1.0 - nv, fr2 = fr * fr, back = max(dot(-V, uSunDir), 0.0);
      float occ = mix(vT.w > 0.25 ? 0.76 : 1.0, (0.42 + 0.58 * sqrt(h)) * (0.8 + 0.2 * tuft), fuzz);
      float mos = smoothstep(0.02, 0.16, vC.a); // na krótkim włosie nie widać pojedynczych kosmyków
      vec3 alb = vC.rgb * vC.rgb * (1.0 + 0.1 * (r.y - 0.5) * mos + lay * fuzz * ((r.y - 0.45) * 0.55 + 0.3 * h * h)) * (0.92 + 0.16 * vD.w), amb = ambientLight(n) * vec3(1.05, 1.0, 0.9);
      #ifdef TUFT
        // Popielate futro (uszy, maska) jest przetykane jasnymi i ciemnymi włosami, a jego końcówki srebrzą się.
        float mx = max(vC.r, max(vC.g, vC.b)), ash = smoothstep(0.13, 0.05, mx - min(vC.r, min(vC.g, vC.b))) * smoothstep(0.69, 0.58, mx) * fuzz;
        alb *= 1.0 + (r.y - 0.5) * (0.12 * mos + 0.62 * ash);
        alb += alb * (h * r.z * ash * 1.1) + ash * h * h * r.z * 0.035;
      #endif
      vec3 col = alb * (uSunCol * df * warmEdge(sh) * (0.45 + 0.55 * occ) + (amb + fillLight(n, V)) * (vD.z * occ) + vLoc * occ);
      // Futro pod światło: jasna, puszysta obwódka.
      col += alb * uSunCol * st * (h * fr2 * (0.2 + 1.8 * back * back)) * (uRim * vD.z);
      col += alb * amb * (fr2 * 0.7 * h) * uRim;
      // Świetlista krawędź od strony słońca albo księżyca: odcina postać od tła.
      col += sqrt(alb) * uSunCol * (st * fr2 * fr * smoothstep(-0.15, 0.6, dot(gn, uSunDir)) * h * 0.55 * uRim * vD.z);
      // Połysk mokrej, nagiej skóry (brzegi nozdrzy, wargi).
      col += uSunCol * (st * vD.z * vD.z * smoothstep(0.03, 0.0, vC.a) * 0.007 * min(ggx(max(dot(gn, normalize(V + uSunDir)), 0.0), 0.35), 6.0));
      // Jedwabisty połysk wzdłuż włosków.
      float th = dot(normalize(vT.xyz), normalize(V + uSunDir));
      col += sqrt(alb) * uSunCol * (pow(max(1.0 - th * th, 0.0), 24.0) * 0.045 * sh * h * sheen);
      if (vWp.y < 0.0) col = underwater(col, vWp, sh, V);
      #ifdef SHELL
        gl_FragColor = vec4(fogged(col, vWp), a);
      #else
        gl_FragColor = vec4(fogged(col, vWp), uId);
      #endif
    }`;
  // Dwa materiały (skóra i włosy) ze wspólnymi uniformami.
  function furMats(o = {}) {
    const uniforms = { ...U, uShell: { value: new THREE.Vector4(8, 1 / 8, o.dens ?? 84, o.scale ?? 1) }, uBend: { value: new THREE.Vector3() }, uId: { value: o.id ?? 0.5 }, uRim: { value: o.rim ?? 1 }, uInf: { value: 0 }, uNose: { value: o.nose ?? new THREE.Vector3() }, uEye: { value: o.eye ?? new THREE.Vector3() } };
    const tuft = o.tuft ? { TUFT: o.tuft.toFixed(2) } : {}; // gęstość kosmyków (długie, rozczochrane futro)
    const make = (shell) => new THREE.ShaderMaterial({ name: shell ? 'fur' : 'skin', uniforms, defines: shell ? { SHELL: 1, ...tuft } : { ...tuft }, vertexShader: VS, fragmentShader: FS });
    const skin = make(false), hair = G.gfx.blend(make(true));
    // Kanał alfa (numer obiektu dla wygładzania czasowego) przechodzi na futro stopniowo, razem z kryciem włosków.
    hair.blendSrcAlpha = THREE.ConstantAlphaFactor; hair.blendAlpha = o.id ?? 0.5; hair.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    // Otoczka głębi: niewidoczna, rysowana na samym końcu. Włosy są półprzezroczyste i nie zapisują głębi, a dzięki niej
    // głębia ostrości, smugi światła i wygładzanie w ruchu traktują futro jak postać, a nie jak dalekie tło za nią.
    const hull = G.gfx.blend(new THREE.ShaderMaterial({ name: 'hull', uniforms, defines: { HULL: 1 }, vertexShader: VS, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }));
    hull.colorWrite = false; hull.depthWrite = true;
    return { skin, hair, hull, uniforms, dens: o.dens ?? 84 };
  }
  // Twarz i dodatki. aK: xy = położenie na gałce oka (kula o promieniu 1), z = 1 dla oka, w = chropowatość.
  const EYE = `
    uniform vec3 uIris, uIris2;
    // Oko w połowie drogi między prawdziwym a bajkowym: prawie czarne i szkliste, z ciepłą poświatą na dole tęczówki, dwoma czystymi
    // błyskami i samym miękkim gradientem nieba zamiast dokładnego odbicia świata.
    // p: miejsce na gałce, par: skos patrzenia, hi: gdzie leży błysk, lid: domknięcie powiek (górnej i dolnej), sh: czy oko jest w słońcu.
    vec3 eyeColor(vec2 p, vec2 par, vec2 hi, vec2 lid, vec3 V, vec3 n, float sh) {
      vec2 q = (p - par * 0.16) / 0.84;
      float r = length(q), a = atan(q.y, q.x) * 0.1591549;
      float fib = textureLod(uNoise, vec2(a * 5.0, r * 0.1), 0.0).g * 0.6 + textureLod(uNoise, vec2(a * 14.0, 0.3 + r * 0.16), 0.0).r * 0.4;
      vec3 ir = uIris * (0.5 + 0.7 * fib), am = ambientLight(vec3(0.0, 1.0, 0.0));
      ir = mix(ir, uIris2 * (0.65 + 0.6 * fib), smoothstep(0.25, -0.8, q.y) * smoothstep(0.35, 0.72, r) * 0.9);
      ir *= 1.0 - 0.8 * smoothstep(0.72, 1.0, r);
      float pr = mix(0.52, 0.64, uFx.w);
      vec3 c = mix(ir, vec3(0.008, 0.006, 0.007), smoothstep(pr + 0.06, pr - 0.06, r));
      vec3 li = ambientLight(n) * 1.2 + uSunCol * (0.1 + 0.14 * sh) + uFill;
      c *= mix(vec3(dot(li, vec3(0.3, 0.5, 0.2))), li, 0.4); // o zachodzie oko nie może poczerwienieć
      // Górna powieka rzuca na gałkę miękki cień, a niebo odbija się tylko jako łagodne rozjaśnienie u góry.
      float w = sqrt(max(1.0 - p.x * p.x / 0.52, 0.0)), up = mix(0.71, -0.18, lid.x) * w - p.y, open = smoothstep(0.0, 0.14, up);
      float occ = 0.3 + 0.7 * smoothstep(0.0, 0.4, up), f = 1.0 - max(dot(n, V), 0.0);
      c = c * occ + am * vec3(0.75, 0.88, 1.12) * ((0.035 * smoothstep(-0.2, 0.7, p.y) + 0.3 * f * f * f) * occ);
      vec3 glint = (am + uSunCol * 0.18 + uFill * 0.5 + 0.3) * 1.2;
      c = mix(c, glint, smoothstep(0.175, 0.125, length((p - hi) * vec2(1.0, 0.9))) * open);
      return mix(c, glint * 0.75, smoothstep(0.085, 0.05, length(p + hi * vec2(0.9, 0.95))) * 0.8 * smoothstep(0.75, 0.45, max(lid.x, lid.y)));
    }`;
  const faceMat = (o = {}) => new THREE.ShaderMaterial({
    name: 'face',
    uniforms: { ...U, uId: { value: o.id ?? 0.5 }, uIris: { value: new THREE.Color(o.iris ?? 0x8a5a2a) }, uIris2: { value: new THREE.Color(o.iris2 ?? 0xe0a860) }, uEyeN: { value: (o.eyeN || new THREE.Vector3(0.3, 0.1, 0.95)).clone() }, uLook: { value: new THREE.Vector2() }, uLids: { value: new THREE.Vector4() } },
    vertexShader: `
      ${G.gfx.LIB}
      #include <skinning_pars_vertex>
      attribute vec4 aCol, aK; uniform vec3 uEyeN; uniform vec2 uLook; uniform vec4 uLids;
      varying vec3 vWp, vN, vC; varying vec4 vK, vE; varying vec2 vLid;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWp = wp.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vC = aCol.rgb * aCol.rgb; vK = aK; vE = vec4(0.0); vLid = vec2(0.0);
        if (aK.z > 0.5) {
          // Kierunek patrzenia w układzie oka (ex, ey, en).
          vec3 Vl = (cameraPosition - wp.xyz) * mat3(modelMatrix);
          #ifdef USE_SKINNING
            Vl = Vl * mat3(skinMatrix);
          #endif
          Vl = normalize(Vl);
          float sd = sign(position.x);
          vec3 en = uEyeN * vec3(sd, 1.0, 1.0), ey = normalize(vec3(0.0, 1.0, 0.0) - en * en.y), ex = cross(ey, en);
          vec2 v = vec2(dot(Vl, ex), dot(Vl, ey)), hi = v * 0.4; hi *= min(1.0, 0.24 / (length(hi) + 1e-4));
          vE = vec4(v / max(dot(Vl, en), 0.4) - uLook, hi + vec2(sd * -0.16, 0.3));
          vLid = sd < 0.0 ? uLids.xy : uLids.zw;
        }
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      ${G.gfx.LIB} ${G.SHADE} ${EYE}
      uniform float uId; varying vec3 vWp, vN, vC; varying vec4 vK, vE; varying vec2 vLid;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), n = normalize(vN), c;
        if (vK.z > 0.5) {
          float sh = shadowStatic(vWp, n, frameNoise(gl_FragCoord.xy));
          c = eyeColor(vK.xy, vE.xy, vE.zw, vLid, V, n, sh);
        } else {
          Surf s; s.alb = vC; s.n = n; s.gn = n; s.rough = vK.w; s.spec = smoothstep(0.8, 0.2, vK.w); s.metal = 0.0; s.ao = 1.0; s.wrap = 0.3; s.dynSh = 0.0; s.emi = vec3(0.0);
          c = shadeSurf(s, vWp, V) + vC * fillLight(n, V);
        }
        if (vWp.y < 0.0) c = underwater(c, vWp, 1.0, V);
        gl_FragColor = vec4(fogged(c, vWp), uId);
      }`,
  });
  // ---------- Składanie części w jedną siatkę ze szkieletem ----------
  const _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), COMB = new THREE.Vector3(0, -0.35, -0.9);
  // Kierunek w dwóch bajtach (rzut na ośmiościan); odczytuje go octDir w shaderze.
  function octPack(v, out, at) {
    const s = 1 / (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) || 1);
    let x = v.x * s, y = v.y * s;
    if (v.z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; }
    out[at] = Math.round((x * 0.5 + 0.5) * 255); out[at + 1] = Math.round((y * 0.5 + 0.5) * 255);
  }
  class Kit {
    constructor() { this.bones = []; this.fur = []; this.face = []; }
    bone(n) { let i = this.bones.indexOf(n); if (i < 0) { i = this.bones.length; this.bones.push(n); } return i; }
    // node: węzeł, z którym część się porusza; geo: siatka albo funkcja (czy z daleka) → siatka; o: { col, len, head, ao, comb }
    // (futro) albo { col, rough, eye } (twarz), only: 'near' = część rysowana tylko z bliska. Funkcje dostają (numer, punkt, normalna, atrybuty).
    part(list, node, geo, o, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
      this[list].push({ node, geo, m, ...o });
    }
    merge(kind, far = false) {
      const list = this[kind].filter((p) => !(far && p.only === 'near')).map((p) => (typeof p.geo === 'function' ? { ...p, geo: p.geo(far) } : p)), face = kind === 'face';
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
          if (K) K.set([p.eye ? v.x * p.eye : 0, p.eye ? v.y * p.eye : 0, p.eye ? 1 : 0, p.rough ?? 0.7], o * 4);
          v.applyMatrix4(_m); n.fromBufferAttribute(A.normal, i).applyMatrix3(_nm).normalize();
          v.toArray(pos, o * 3);
          nor[o * 4] = Math.round(n.x * 127); nor[o * 4 + 1] = Math.round(n.y * 127); nor[o * 4 + 2] = Math.round(n.z * 127);
          const c = typeof p.col === 'function' ? p.col(i, v, n, A) : one.set(p.col);
          col[o * 4] = b8(Math.sqrt(c.r)); col[o * 4 + 1] = b8(Math.sqrt(c.g)); col[o * 4 + 2] = b8(Math.sqrt(c.b));
          col[o * 4 + 3] = face ? 255 : b8((typeof p.len === 'function' ? p.len(i, v, n, A) : p.len) / MAXL);
          if (X) { if (p.head) X[o * 4] = b8(p.head(i, v, n, A)); X[o * 4 + 1] = p.ao ? b8(p.ao(i, v, n, A)) : 255; octPack(p.comb ? p.comb(i, v, n, A) : COMB, X, o * 4 + 2); }
          if (p.bones) {
            // Do czterech kości; resztę z zaokrągleń dostaje pierwsza, żeby suma wag zawsze była pełna.
            let left = 255;
            for (let j = bi.length - 1; j >= 0; j--) { const w = j ? Math.min(left, b8(A.skinWeight.array[i * 4 + j])) : left; si[o * 4 + j] = bi[j]; sw[o * 4 + j] = w; left -= w; }
          } else { si[o * 4] = bi[0]; sw[o * 4] = 255; }
        }
      }
      const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), aCol: new THREE.BufferAttribute(col, 4, true), skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) };
      if (K) at.aK = new THREE.BufferAttribute(K, 4); else at.aX = new THREE.BufferAttribute(X, 4, true);
      const make = (g, ix) => { for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; };
      const plain = make(new THREE.BufferGeometry(), idx);
      if (face) return { plain };
      // Warstwy włosów: najpierw trójkąty z długim futrem, potem z krótkim (palce, wnętrze uszu), a całkiem łyse pomijamy.
      // Z daleka i na niskiej jakości rysujemy tylko te pierwsze.
      const long = [], short = [];
      for (let i = 0; i < ni; i += 3) { const l = Math.max(col[idx[i] * 4 + 3], col[idx[i + 1] * 4 + 3], col[idx[i + 2] * 4 + 3]) / 255 * MAXL; if (l > 0.006) (l > 0.021 ? long : short).push(idx[i], idx[i + 1], idx[i + 2]); }
      const shells = make(new THREE.InstancedBufferGeometry(), Uint16Array.from([...long, ...short]));
      shells.userData.long = long.length; shells.userData.near = !far;
      return { shells, plain };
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
    skin.onBeforeRender = (r, sc, cam) => { u.uInf.value = cam.layers.mask === 1 ? 0.55 : 0; u.uShell.value.z = (g.shells.userData.near && hair.geometry.userData.near ? 1.3 : 1) * mats.dens; mats.skin.uniformsNeedUpdate = true; };
    hair.onBeforeRender = (r, sc, cam) => {
      _p.setFromMatrixPosition(hair.matrixWorld);
      const e = cam.matrixWorld.elements, d = Math.hypot(e[12] - _p.x, e[13] - _p.y, e[14] - _p.z), m = max();
      const n = Math.max(4, Math.round(d < 9 ? m : d < 17 ? m * 0.85 : m * Math.max(0.4, 0.85 - (d - 17) * 0.05))), sg = hair.geometry;
      u.uShell.value.z = (sg.userData.near ? 1.3 : 1) * mats.dens; // z bliska włosy są cieńsze
      sg.instanceCount = n;
      sg.setDrawRange(0, d < 7 || sg.userData.near ? Infinity : sg.userData.long);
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
