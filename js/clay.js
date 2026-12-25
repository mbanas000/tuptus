'use strict';
// Paleta, materiały (własny model światła zamiast standardowego), wspólne geometrie i Batcher, który
// scala bryły w kilka dużych siatek. Kolor, tekstura, chropowatość i zacienienie są zapisane w wierzchołkach,
// więc cała dekoracja poziomu rysuje się kilkoma poleceniami.

G.PAL = {
  bunny: 0xfdf0dc, bunnyGray: 0xb98a62, bunnyPink: 0xf5b3c1, eye: 0x1c1a22,
  bunnyFluff: 0xfff8ee, bunnyNose: 0xf0899f, bunnyPad: 0xf3a5b5, bunnyIris: 0xa8682f,
  grass: 0x7cb83f, grassLight: 0xa3cf55, grassDark: 0x4a8a34,
  leaf: 0x4c9a45, leafLight: 0x7cbb50, leafDark: 0x2f7040, canopy: 0x4f9c45, canopyLight: 0x86c052,
  dirt: 0xa8713f, dirtLight: 0xc79261, dirtDark: 0x74492c, soil: 0x7a4c2f, soilDark: 0x5c3822,
  wood: 0xb98351, woodDark: 0x85562f, woodLight: 0xd3a26a, bark: 0x7d5a40,
  stone: 0x9b958f, stoneDark: 0x77716f, stoneLight: 0xbdb6ac,
  star: 0xffc21e, carrot: 0xf07c1c, carrotDark: 0xd2640f,
  flowerWhite: 0xfffaf0, flowerPink: 0xf58aac, flowerBlue: 0x6fb2f0, flowerPurple: 0xa982ec, flowerYellow: 0xffd23c,
  cloud: 0xffffff, water: 0x5cc8ec, foam: 0xf4fbff, hill: 0x7cc46a, hillFar: 0x9fcf98,
};

// ---------- Wspólne geometrie (jednostkowe, skalowane przy użyciu) ----------
G.GEO = {
  sphereHi: new THREE.SphereGeometry(1, 40, 30),
  sphereBig: new THREE.SphereGeometry(1, 28, 19),
  sphereMid: new THREE.SphereGeometry(1, 18, 13),
  sphereLow: new THREE.SphereGeometry(1, 11, 8),
  sphereTiny: new THREE.SphereGeometry(1, 6, 4),
  sphereFur: new THREE.SphereGeometry(1, 15, 11), // części futra (rysowane kilkanaście razy)
  sphereToe: new THREE.SphereGeometry(1, 8, 6),
  nub: new THREE.SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2), // kropki, główki gwoździ
  cyl: new THREE.CylinderGeometry(1, 1, 1, 20, 1),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 12, 1),
  cone: new THREE.ConeGeometry(1, 1, 18, 1),
  coneLow: new THREE.ConeGeometry(1, 1, 8, 1),
};

// Kostka ze ściętymi krawędziami. Normalne ścianek przechodzą płynnie przez ścięcie, więc wygląda
// jak zaokrąglona, a ma tylko 44 trójkąty (RoundedBox miał 300).
G.bevelBox = (w, h, d, r) => {
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [];
  const id = (s, a) => ((s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0)) * 3 + a;
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    for (let a = 0; a < 3; a++) for (let i = 0; i < 3; i++) { pos.push(s[i] * (i === a ? H[i] : H[i] - r)); nor.push(i === a ? s[a] : 0); }
  }
  // Kierunek nawijania bierzemy z normalnych wierzchołków.
  const tri = (a, b, c) => {
    const P = (i, k) => pos[i * 3 + k], u = [0, 1, 2].map((k) => P(b, k) - P(a, k)), v = [0, 1, 2].map((k) => P(c, k) - P(a, k));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let f = 0; for (let k = 0; k < 3; k++) f += n[k] * (nor[a * 3 + k] + nor[b * 3 + k] + nor[c * 3 + k]);
    if (f > 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (a, b, c, e) => { tri(a, b, c); tri(b, e, c); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3, S = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[c] = z; return s; };
    for (const x of [-1, 1]) {
      quad(id(S(x, -1, -1), a), id(S(x, 1, -1), a), id(S(x, -1, 1), a), id(S(x, 1, 1), a));
      for (const y of [-1, 1]) quad(id(S(x, y, -1), a), id(S(x, y, 1), a), id(S(x, y, -1), b), id(S(x, y, 1), b));
    }
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
};

// Wspólny zegar dla animacji w shaderach.
G.timeU = G.gfx.U.uTime;

// ---------- GLSL: wspólne cieniowanie powierzchni ----------
G.SHADE = `
  struct Surf { vec3 alb; vec3 n; vec3 gn; float rough; float spec; float metal; float ao; float wrap; float dynSh; vec3 emi; };
  vec3 shadeSurf(Surf s, vec3 wp, vec3 V) {
    float nz = frameNoise(gl_FragCoord.xy);
    float nl = dot(s.n, uSunDir), sh = 0.0;
    if (dot(s.gn, uSunDir) > -s.wrap - 0.25) {
      sh = shadowStatic(wp, s.gn, nz) * cloudShadow(wp.xz);
      if (s.dynSh > 0.5) sh *= shadowDynamic(wp, s.gn, nz);
    }
    float d = clamp((nl + s.wrap) / (1.0 + s.wrap), 0.0, 1.0);
    float ao = s.ao * screenAO(wp);
    vec3 amb = ambientLight(s.n);
    vec3 loc = localLight(wp, s.n.y);
    float nv = clamp(dot(s.n, V), 0.0, 1.0), f1 = 1.0 - nv, f5 = f1 * f1; f5 = f5 * f5 * f1;
    // Zagłębienia dostają trochę koloru z odbić między ściankami, więc nie szarzeją.
    vec3 aoc = mix(vec3(ao), vec3(1.0), s.alb * (1.0 - ao) * 0.55);
    vec3 c = s.alb * (1.0 - s.metal) * (uSunCol * d * warmEdge(sh) + amb * aoc + loc * (0.4 + 0.6 * ao));
    // Aksamitna obwódka: miękkie, matowe powierzchnie jaśnieją pod światło nieba.
    c += s.alb * amb * (f1 * f1 * f1 * 0.35 * ao);
    if (s.spec > 0.0) {
      vec3 H = normalize(V + uSunDir), F0 = mix(vec3(0.05 * s.spec), s.alb, s.metal);
      float nh = max(dot(s.n, H), 0.0), lh = max(dot(uSunDir, H), 0.0), a = s.rough * s.rough;
      float D = min(ggx(nh, s.rough) / (4.0 * max(0.1, lh * lh) * (a + 0.5)), 24.0);
      vec3 F = F0 + (1.0 - F0) * f5 * (1.0 - s.rough) * s.spec;
      c += uSunCol * F0 * (D * max(nl, 0.0) * sh);
      c += (skyReflect(reflect(-V, s.n)) + loc * 0.6) * F * mix(ao, 1.0, 0.3);
    }
    return c + s.emi;
  }
`;

// Wiatr: wolne podmuchy z tekstury szumu + drobne drżenie. sway = siła wygięcia, flutter = drżenie.
G.WIND = `
  float gustAt(vec2 xz) { return textureLod(uNoise, xz * 0.028 - uWind.xy * uWind.w, 0.0).g; }
  vec3 windAt(vec3 p, float sway, float flutter, float ph) {
    float g = gustAt(p.xz); g = smoothstep(0.38, 0.8, g);
    float a = uTime * 1.7 + p.x * 0.4 + p.z * 0.3 + ph * 6.28;
    vec3 o = vec3(uWind.x, -0.12, uWind.y) * (sway * uWind.z * (g * 0.5 + 0.1 * sin(a) + 0.05 * sin(a * 2.7)));
    float b = uTime * (4.0 + 3.0 * g) + ph * 40.0 + dot(p, vec3(2.1, 1.3, 1.7));
    return o + vec3(sin(b), sin(b * 1.31 + 1.0) * 0.6, cos(b * 0.87)) * (flutter * (0.35 + g));
  }
`;

const _VS_WORLD = `
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = modelMatrix * instanceMatrix;
  #endif
  vec4 wp4 = M * vec4(transformed, 1.0);
  mat3 m3 = mat3(M);
  vec3 wn = normalize(m3 * (objectNormal / vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2]))));
`;

// ---------- Bryły scalone (attributes: aCol = √kolor + AO, aMat = tekstura, siła, chropowatość, specjalne) ----------
G.makeSolidMat = (o = {}) => new THREE.ShaderMaterial({
  name: 'solid',
  defines: o.dynamic ? { OBJ: 1 } : {},
  uniforms: { ...G.gfx.U, uId: { value: o.id ?? (o.dynamic ? 0.5 : 1) }, uDynSh: { value: o.dynSh ?? 1 }, uGlow: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `
    ${G.gfx.LIB}
    attribute vec4 aCol, aMat; attribute vec2 aUv;
    varying vec3 vWp, vN, vTuv; varying vec4 vCol, vMat;
    #ifdef OBJ
      varying vec3 vTp, vTn;
    #endif
    const float TS[9] = float[9](0.45, 0.36, 0.3, 0.5, 0.5, 0.24, 0.4, 0.9, 0.5);
    void main() {
      vec3 objectNormal = normal, transformed = position;
      ${_VS_WORLD}
      vWp = wp4.xyz; vN = wn; vCol = aCol; vMat = aMat; vTuv = vec3(aUv, TS[int(aMat.x * 255.0 + 0.5)]);
      #ifdef OBJ
        vTp = position; vTn = normal;
      #endif
      gl_Position = projectionMatrix * viewMatrix * wp4;
    }`,
  fragmentShader: `
    ${G.gfx.LIB} ${G.SHADE}
    uniform mat4 modelMatrix; uniform float uId, uDynSh, uGlow; uniform vec3 uTint;
    varying vec3 vWp, vN, vTuv; varying vec4 vCol, vMat;
    #ifdef OBJ
      varying vec3 vTp, vTn;
    #else
      #define vTp vWp
      #define vTn gn
    #endif
    void main() {
      vec3 V = normalize(cameraPosition - vWp), gn = normalize(vN), n = gn;
      vec3 alb = vCol.rgb * vCol.rgb * uTint;
      float det = vMat.y * 2.0, rough = vMat.z, sp = vMat.w;
      // Tekstura: własne współrzędne (deski, kora) albo rzut z osi wylosowanej wagą nachylenia – TAA wygładza przejścia.
      vec3 p = vTp, tn = vTn, w = tn * tn; w *= w; w *= w; w /= w.x + w.y + w.z;
      float r = fract(ign(floor(gl_FragCoord.xy * 0.5) * 2.0) + uFx.x);
      int ax = vTuv.x > -500.0 ? 3 : r < w.x ? 0 : r < w.x + w.y ? 1 : 2;
      vec2 uv = ax == 3 ? vTuv.xy : (ax == 0 ? p.zy : ax == 1 ? p.xz : p.xy) * vTuv.z;
      vec4 t = texture(uDetail, vec3(uv, floor(vMat.x * 255.0 + 0.5)), -0.6);
      vec2 d2 = (t.gb - 0.5) * 2.0 * det;
      vec3 dn = ax == 0 ? vec3(0.0, d2.y, d2.x) : ax == 1 ? vec3(d2.x, 0.0, d2.y) : ax == 2 ? vec3(d2, 0.0) : vec3(0.0);
      #ifdef OBJ
        dn = mat3(modelMatrix) * dn;
      #endif
      n = normalize(gn + dn);
      alb *= max(1.0 + (t.r - 0.5) * 1.9 * det, 0.12);
      float ao = vCol.a * mix(1.0, 0.45 + 0.75 * t.a, min(det, 1.0));
      // Przy linii wody ziemia i kamienie są ciemne i mokre.
      #ifndef OBJ
        float wet = smoothstep(0.3, 0.02, vWp.y + (t.a - 0.5) * 0.2);
        alb *= 1.0 - wet * 0.45; rough = mix(rough, 0.35, wet);
      #endif
      Surf s;
      s.alb = alb; s.n = n; s.gn = gn; s.rough = rough; s.ao = ao; s.wrap = 0.12; s.dynSh = uDynSh;
      s.metal = sp > 0.5 ? (sp - 0.5) * 2.0 : 0.0;
      s.spec = max(smoothstep(0.75, 0.2, rough), s.metal);
      s.emi = sp > 0.002 && sp <= 0.5 ? alb * sp * 6.0 * uGlow : vec3(0.0);
      vec3 c = shadeSurf(s, vWp, V);
      #ifdef OBJ
        c += alb * fillLight(n, V) * (0.75 * ao);
      #else
        // Światło odbite od fal tańczy na ścianach tuż nad wodą.
        if (vWp.y < 1.5 && vWp.y > 0.0 && abs(gn.y) < 0.6) {
          vec2 q = vec2(abs(gn.x) > abs(gn.z) ? vWp.z : vWp.x, vWp.y * 0.55) * 0.17;
          float k = min(textureLod(uWaterTex, q + uTime * vec2(0.013, 0.006), 0.0).r, textureLod(uWaterTex, q * 1.23 - uTime * vec2(0.011, 0.008) + 0.4, 0.0).r);
          c += alb * (uSunCol * 0.32 + ambientLight(vec3(0.0, 1.0, 0.0)) * 0.7) * (k * 2.2 * smoothstep(1.5, 0.05, vWp.y) * ao);
        }
      #endif
      if (vWp.y < 0.0) c = underwater(c, vWp, shadowStatic(vWp, gn, 0.3), V);
      gl_FragColor = vec4(fogged(c, vWp), uId);
    }`,
});

// ---------- Liście, płatki, źdźbła: dwustronne, prześwitujące pod słońce, poruszane wiatrem ----------
G.makeLeafMat = (o = {}) => new THREE.ShaderMaterial({
  name: 'leaf',
  uniforms: { ...G.gfx.U, uId: { value: o.id ?? 1 } },
  side: THREE.DoubleSide,
  vertexShader: `
    ${G.gfx.LIB} ${G.WIND}
    attribute vec4 aCol, aWind;
    varying vec3 vWp, vN, vF; varying vec4 vCol; varying float vTr;
    void main() {
      vec3 objectNormal = normal, transformed = position;
      ${_VS_WORLD}
      wp4.xyz += windAt(wp4.xyz, aWind.x * 0.5, aWind.y * 0.09, aWind.z);
      vWp = wp4.xyz; vN = wn; vCol = aCol; vTr = aWind.w;
      gl_Position = projectionMatrix * viewMatrix * wp4;
    }`,
  fragmentShader: `
    ${G.gfx.LIB}
    uniform float uId;
    varying vec3 vWp, vN; varying vec4 vCol; varying float vTr;
    void main() {
      vec3 V = normalize(cameraPosition - vWp), n = normalize(vN), alb = vCol.rgb * vCol.rgb;
      float nz = frameNoise(gl_FragCoord.xy);
      float sh = shadowStatic(vWp + uSunDir * 0.06, n, nz) * cloudShadow(vWp.xz) * shadowDynamic(vWp, n, nz);
      float nl = dot(n, uSunDir), d = clamp((nl + 0.35) / 1.35, 0.0, 1.0);
      float back = max(dot(-V, uSunDir), 0.0), ao = vCol.a * mix(1.0, screenAO(vWp), 0.6);
      // Światło przechodzące przez liść: cieplejsze i bardziej nasycone niż odbite.
      vec3 tr = alb * alb * vec3(1.9, 2.0, 0.8) * vTr * (0.35 + 1.6 * back * back) * (0.4 + 0.6 * ao);
      vec3 c = alb * (uSunCol * d * d * warmEdge(sh) * mix(0.55, 1.0, ao) + ambientLight(n) * ao + localLight(vWp, 0.6));
      c += tr * uSunCol * sh;
      vec3 H = normalize(V + uSunDir);
      c += uSunCol * (pow(max(dot(n, H), 0.0), 24.0) * 0.05 * sh * ao);
      gl_FragColor = vec4(fogged(c, vWp), uId);
    }`,
});

// ---------- Materiał z jednym kolorem (drobne części ruchomych przedmiotów) ----------
const _matCache = new Map();
G.mat = (color, o = {}) => {
  const key = `${color}|${o.rough ?? ''}|${o.emissive ?? ''}|${o.ei ?? ''}|${o.map ? o.map.uuid : ''}|${o.metal ?? ''}|${o.id ?? ''}|${o.side ?? ''}|${o.tr ?? ''}`;
  if (_matCache.has(key)) return _matCache.get(key);
  const emi = new THREE.Color(o.emissive ?? 0).multiplyScalar(o.ei ?? 1);
  const m = new THREE.ShaderMaterial({
    name: 'part',
    uniforms: { ...G.gfx.U, uCol: { value: new THREE.Color(color) }, uEmi: { value: emi }, uSurf: { value: new THREE.Vector4(o.rough ?? 0.82, o.metal ?? 0, o.tr ?? 0, 0) },
      uId: { value: o.id ?? 0.5 }, uMap: { value: o.map || null } },
    defines: o.map ? { USE_TEX: 1 } : {},
    side: o.side ?? THREE.FrontSide,
    vertexShader: `
      ${G.gfx.LIB}
      #include <skinning_pars_vertex>
      varying vec3 vWp, vN, vC; varying vec2 vUv;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        ${_VS_WORLD}
        vWp = wp4.xyz; vN = wn; vUv = uv; vC = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #endif
        gl_Position = projectionMatrix * viewMatrix * wp4;
      }`,
    fragmentShader: `
      ${G.gfx.LIB} ${G.SHADE}
      uniform vec3 uCol, uEmi; uniform vec4 uSurf; uniform float uId; uniform sampler2D uMap;
      varying vec3 vWp, vN, vC; varying vec2 vUv;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), n = normalize(vN);
        #ifdef DOUBLE_SIDED
          if (!gl_FrontFacing) n = -n;
        #endif
        Surf s;
        s.alb = uCol * vC;
        #ifdef USE_TEX
          s.alb *= texture2D(uMap, vUv).rgb;
        #endif
        s.n = n; s.gn = n; s.rough = uSurf.x; s.metal = uSurf.y; s.spec = max(smoothstep(0.8, 0.2, uSurf.x), uSurf.y);
        s.ao = 1.0; s.wrap = 0.2 + uSurf.z; s.dynSh = 0.0; s.emi = uEmi;
        vec3 c = shadeSurf(s, vWp, V);
        if (vWp.y < 0.0) c = underwater(c, vWp, 1.0, V);
        gl_FragColor = vec4(fogged(c, vWp), uId);
      }`,
  });
  _matCache.set(key, m);
  return m;
};
G.charMat = (color, rough = 0.7) => G.mat(color, { rough });

// Pojedyncza część dynamicznego obiektu.
G.part = (parent, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
};

// ---------- Tekstury rysowane w canvasie ----------
G.tex = {
  _c: {},
  canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  },
  glow() {
    return (this._c.glow ||= this.canvas(128, 128, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    }));
  },
  sparkle() {
    return (this._c.sparkle ||= this.canvas(64, 64, (g, w) => {
      g.translate(w / 2, w / 2);
      g.fillStyle = '#fff';
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? w * 0.48 : w * 0.1;
        const a = (i / 8) * Math.PI * 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
    }));
  },
};

// ---------- Batcher ----------
// kind: 'solid' (bryły) albo 'leaf' (liście i płatki). Opcje bryły: tex (warstwa tekstury), det (siła), rough,
// emi (świecenie 0–1), metal, ao (stałe zacienienie), uv: 'box' | 'cyl' | 'own' (układ słojów), vs (gęstość słojów w pionie).
G.Batcher = class {
  // o.bands: progi osi Z (osobne siatki dla planów w głębi, więc te poza kadrem odpadają w całości).
  // o.far: daleki plan – uproszczone bryły i rośliny, różnicy z tej odległości nie widać.
  constructor(chunk = 34, o = {}) {
    this.chunk = chunk;
    this.bands = o.bands || [];
    this.far = !!o.far;
    this.buckets = new Map();
    this.stack = [new THREE.Matrix4()];
    this.jitter = 0.03;
    this.ground = true; // przyciemnianie przy podstawie rekwizytu
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }
  top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(s, s, s));
    this.stack.push(this.top().clone().multiply(m));
    return this;
  }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }

  add(geo, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, o = {}) {
    if (o.quat) this._q.copy(o.quat);
    else { this._e.set(rx, ry, rz, o.order || 'XYZ'); this._q.setFromEuler(this._e); }
    this._m.compose(this._p.set(x, y, z), this._q, this._s.set(sx, sy, sz));
    const m = this.top().clone().multiply(this._m);
    const c = new THREE.Color(color);
    if (!o.exact && this.jitter) c.offsetHSL(0, 0, (Math.random() - 0.5) * this.jitter);
    const kind = o.kind === 'leaf' || o.kind === 'deco' ? 'leaf' : 'solid';
    const baseY = (this.stack[1] || this.top()).elements[13];
    this._bucket(kind, m.elements[12], m.elements[14]).push({ geo, c, m, o, baseY, owned: !!o.owned, sc: [sx, sy, sz] });
  }
  // Gotowa siatka z własnymi atrybutami (teren): position, normal, aCol, aMat, aUv i index.
  raw(kind, x, data) { this._bucket(kind, x, data.position[2]).push({ raw: data }); }
  _bucket(kind, x, z) {
    let band = 0;
    for (const v of this.bands) if (z > v) band++;
    const key = `${kind}|${Math.floor(x / this.chunk)}|${band}`;
    if (!this.buckets.has(key)) this.buckets.set(key, []);
    return this.buckets.get(key);
  }
  sphere(color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, o = {}) {
    const d = this.far ? (o.detail === 'low' ? 'tiny' : o.detail || 'low') : o.detail;
    const geo = { hi: G.GEO.sphereHi, big: G.GEO.sphereBig, low: G.GEO.sphereLow, tiny: G.GEO.sphereTiny, nub: G.GEO.nub }[d] || G.GEO.sphereMid;
    this.add(geo, color, x, y, z, sx, sy, sz, rx, ry, rz, o);
  }
  box(color, x, y, z, w, h, d, r = 0.12, rx = 0, ry = 0, rz = 0, o = {}) {
    const rr = Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
    const geo = this.far ? new THREE.BoxGeometry(w, h, d) : o.seg ? new ADDONS.RoundedBoxGeometry(w, h, d, o.seg, rr) : G.bevelBox(w, h, d, rr);
    this.add(geo, color, x, y, z, 1, 1, 1, rx, ry, rz, { ...o, owned: true });
  }
  cyl(color, x, y, z, r, h, rx = 0, ry = 0, rz = 0, o = {}) {
    this.add(o.low ? G.GEO.cylLow : G.GEO.cyl, color, x, y, z, r, h, o.rz2 ?? r, rx, ry, rz, o);
  }
  taper(color, x, y, z, rTop, rBot, h, rx = 0, ry = 0, rz = 0, o = {}) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, this.far ? Math.max(4, Math.round((o.seg || 12) * 0.65)) : o.seg || 12, o.hseg || 1);
    this.add(geo, color, x, y, z, 1, 1, 1, rx, ry, rz, { ...o, owned: true });
  }
  cone(color, x, y, z, r, h, rx = 0, ry = 0, rz = 0, o = {}) {
    this.add(o.low ? G.GEO.coneLow : G.GEO.cone, color, x, y, z, r, h, r, rx, ry, rz, o);
  }
  torus(color, x, y, z, R, tube, rx = 0, ry = 0, rz = 0, o = {}) {
    const geo = new THREE.TorusGeometry(R, tube, o.tseg || 8, o.seg || 24, o.arc || Math.PI * 2);
    this.add(geo, color, x, y, z, 1, 1, 1, rx, ry, rz, { ...o, owned: true });
  }

  // Składa jeden kubełek w siatkę o zwartych atrybutach.
  _merge(kind, items) {
    let nv = 0, ni = 0;
    for (const it of items) {
      const p = it.raw ? it.raw.position : it.geo.attributes.position.array;
      it.n = p.length / 3;
      it.idx = it.raw ? it.raw.index : it.geo.index ? it.geo.index.array : null;
      nv += it.n; ni += it.idx ? it.idx.length : it.n;
    }
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), idx = new Uint32Array(ni);
    const leaf = kind === 'leaf';
    const mat = new Uint8Array(nv * 4), uvs = leaf ? null : new Float32Array(nv * 2);
    const nm = new THREE.Matrix3(), L = G.textures.LAYER;
    const b = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
    let v = 0, q = 0;
    for (const it of items) {
      for (let i = 0; i < (it.idx ? it.idx.length : it.n); i++) idx[q++] = v + (it.idx ? it.idx[i] : i);
      if (it.raw) {
        const R = it.raw;
        pos.set(R.position, v * 3);
        for (let i = 0; i < it.n; i++) { for (let k = 0; k < 3; k++) nor[(v + i) * 4 + k] = Math.round(R.normal[i * 3 + k] * 127); }
        for (let i = 0; i < it.n * 4; i++) { col[v * 4 + i] = b(R.aCol[i]); mat[v * 4 + i] = b(R.aMat[i]); }
        if (uvs) uvs.set(R.aUv, v * 2);
        v += it.n;
        continue;
      }
      const g = it.geo, P = g.attributes.position.array, N = g.attributes.normal.array, T = g.attributes.color ? g.attributes.color.array : null;
      const guv = g.attributes.uv ? g.attributes.uv.array : null;
      const e = it.m.elements, o = it.o;
      nm.getNormalMatrix(it.m);
      const w = nm.elements;
      const tex = o.tex || 'clay', layer = L[tex] / 255, det = (o.det ?? (tex === 'clay' ? 0.35 : 0.9)) / 2, rough = o.rough ?? 0.85;
      const spec = o.metal ? 0.5 + o.metal / 2 : (o.emi || 0) / 2;
      const uvMode = uvs ? o.uv || (tex === 'wood' ? 'box' : null) : null;
      let ext = null, off = 0;
      if (uvMode) {
        off = Math.random() * 7;
        if (uvMode === 'box') { g.computeBoundingBox(); const bb = g.boundingBox; ext = [(bb.max.x - bb.min.x) * it.sc[0], (bb.max.y - bb.min.y) * it.sc[1], (bb.max.z - bb.min.z) * it.sc[2]]; }
      }
      const wrap = uvMode === 'cyl' ? Math.max(1, Math.round((o.rad ?? it.sc[0]) * 6.2832 * 0.55)) : 0;
      for (let i = 0; i < it.n; i++, v++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
        pos[v * 3] = wx; pos[v * 3 + 1] = wy; pos[v * 3 + 2] = wz;
        const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
        let ax = w[0] * nx + w[3] * ny + w[6] * nz, ay = w[1] * nx + w[4] * ny + w[7] * nz, az = w[2] * nx + w[5] * ny + w[8] * nz;
        const l = Math.hypot(ax, ay, az) || 1;
        ax /= l; ay /= l; az /= l;
        if (o.nrm) { const r = o.nrm(wx, wy, wz, ax, ay, az); ax = r[0]; ay = r[1]; az = r[2]; }
        nor[v * 4] = Math.round(ax * 127); nor[v * 4 + 1] = Math.round(ay * 127); nor[v * 4 + 2] = Math.round(az * 127);
        const kr = T ? T[i * 3] : 1, kg = T ? T[i * 3 + 1] : 1, kb = T ? T[i * 3 + 2] : 1;
        col[v * 4] = b(Math.sqrt(it.c.r * kr)); col[v * 4 + 1] = b(Math.sqrt(it.c.g * kg)); col[v * 4 + 2] = b(Math.sqrt(it.c.b * kb));
        let ao = o.ao ?? 1;
        if (typeof ao === 'function') ao = ao(wx, wy, wz, ax, ay, az);
        else if (this.ground && !o.noGround && this.stack0Ground !== false) { const h = wy - it.baseY; if (h < 0.4 && h > -0.3) ao *= 0.58 + 0.42 * Math.max(0, Math.min(1, h / 0.4)); }
        col[v * 4 + 3] = b(ao);
        if (leaf) {
          const h = Math.max(0, wy - it.baseY);
          mat[v * 4] = b(o.sway !== undefined ? o.sway : o.kind === 'deco' ? Math.min(1, h * 1.6) * 0.5 : 0.1);
          mat[v * 4 + 1] = b(o.flutter ?? 0.16);
          mat[v * 4 + 2] = b((it.phase ??= Math.random()));
          mat[v * 4 + 3] = b(o.trans ?? 0.5);
        } else {
          mat[v * 4] = b(layer); mat[v * 4 + 1] = b(det); mat[v * 4 + 2] = b(rough); mat[v * 4 + 3] = b(spec);
          let tu = -1000, tv = 0;
          if (uvMode === 'box') {
            const n0 = Math.abs(nx), n1 = Math.abs(ny), n2 = Math.abs(nz), k = n0 > n1 && n0 > n2 ? 0 : n1 > n2 ? 1 : 2;
            const A = (k + 1) % 3, Bx = (k + 2) % 3, loc = [x * it.sc[0], y * it.sc[1], z * it.sc[2]];
            const long = ext[A] >= ext[Bx] ? A : Bx, sh = long === A ? Bx : A;
            tu = loc[long] * 0.42 + off; tv = loc[sh] * 0.42 + off * 1.7 + k * 0.31;
          } else if (uvMode === 'cyl' && guv) { tu = guv[i * 2] * wrap; tv = (y * it.sc[1]) * (o.vs ?? 0.55) + off; }
          else if (uvMode === 'own' && guv) { tu = guv[i * 2]; tv = guv[i * 2 + 1] + off; }
          uvs[v * 2] = tu; uvs[v * 2 + 1] = tv;
        }
      }
      if (it.owned) g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
    geo.setAttribute(leaf ? 'aWind' : 'aMat', new THREE.BufferAttribute(mat, 4, true));
    if (uvs) geo.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(idx) : idx, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  // o.dynamic: przedmiot ruchomy (tekstura „jedzie” z nim, cień liczony co klatkę).
  build(parent, o = {}) {
    const group = new THREE.Group();
    for (const [key, items] of this.buckets) {
      const kind = key.split('|')[0];
      const mesh = new THREE.Mesh(this._merge(kind, items), kind !== 'solid' ? G.sharedMat(kind === 'leaf' && o.dynamic ? 'leafDyn' : kind) : o.mat || G.sharedMat(o.dynamic ? 'solidDyn' : 'solid'));
      if (kind === 'leaf' && !o.dynamic) mesh.renderOrder = -1;
      group.add(mesh);
      if (!o.dynamic) { mesh.matrixAutoUpdate = false; mesh.updateMatrix(); }
    }
    this.buckets.clear();
    if (parent) parent.add(group);
    if (o.shadow !== false && parent) for (const m of group.children) (o.dynamic ? G.gfx.castDynamic : G.gfx.castStatic)(m);
    return group;
  }
};

// Wspólne egzemplarze materiałów (kolejne moduły dopisują swoje, np. grunt i trawę).
G.matMakers = {
  solid: () => G.makeSolidMat(), solidDyn: () => G.makeSolidMat({ dynamic: true }), leaf: () => G.makeLeafMat(), leafDyn: () => G.makeLeafMat({ id: 0.5 }),
};
const _shared = {};
G.sharedMat = (name) => (_shared[name] ||= G.matMakers[name]());
// Skrót: mały model złożony z brył, scalony w jedną siatkę. Zwraca grupę (jeszcze nie w scenie).
G.model = (fn, o = {}) => {
  const B = new G.Batcher(Infinity);
  B.ground = !!o.ground;
  fn(B);
  return B.build(null, { dynamic: true, ...o });
};
// Sama geometria „solid” (np. dla wielu kopii rysowanych jednym poleceniem).
G.mergeGeo = (fn) => {
  const B = new G.Batcher(Infinity);
  B.ground = false;
  fn(B);
  return B._merge('solid', [...B.buckets.values()][0]);
};