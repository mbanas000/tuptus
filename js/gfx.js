'use strict';
// Rdzeń grafiki. Trzyma jedno wspólne „źródło prawdy” o świetle (uniformy używane przez wszystkie materiały)
// i cały potok obrazu:
//   cienie (nieruchome z pamięci + ruchome co klatkę) → odbicie w wodzie → scena w HDR →
//   zacienienie zakamarków (AO) → smugi światła → wygładzanie czasowe (TAA) → poświata → kolory.
// Zamiast drogiego MSAA obraz wygładza się w czasie: każda klatka jest przesunięta o ułamek piksela,
// a historia łączy je w gładki, ostry kadr (także w wyższej rozdzielczości niż sama scena).
G.gfx = (() => {
  const { Vector2: V2, Vector3: V3, Vector4: V4, Color, Matrix4: M4 } = THREE;
  const u = (value) => ({ value });
  const HALF = THREE.HalfFloatType, UBYTE = THREE.UnsignedByteType;

  // ---------- Wspólne uniformy (materiały trzymają referencje, więc zmiana działa od razu wszędzie) ----------
  const U = {
    uTime: u(0),
    uSunDir: u(new V3(-0.7, 0.5, -0.1).normalize()), uSunCol: u(new Color(3, 2.2, 1.4)),
    // Światło otoczenia jako „kostka” kolorów zapisana wielomianem normalnej (tanie w shaderze).
    uAmb0: u(new Color(0.5, 0.5, 0.6)), uAmbX: u(new V3()), uAmbY: u(new V3()), uAmbYY: u(new V3()), uAmbZ: u(new V3()),
    uFill: u(new Color(0.2, 0.14, 0.08)), // ciepłe światło od strony kamery: tylko postacie i przedmioty
    // Niebo (do odbić na połysku) i mgła.
    uSkyTop: u(new Color(0.2, 0.4, 0.8)), uSkyHor: u(new Color(1, 0.7, 0.5)), uVisSun: u(new V3(-0.5, 0.1, -1).normalize()),
    uFogCol: u(new Color(0.8, 0.6, 0.6)), uFogSun: u(new Color(1, 0.7, 0.4)), uFogP: u(new V4(0.01, 0.1, 0.9, 0)),
    // Cienie: S = nieruchome, D = ruchome, B = najbliższy zasłaniacz (do miękkości półcienia).
    uShS: u(null), uShD: u(null), uShB: u(null), uShSM: u(new M4()), uShDM: u(new M4()),
    uShP: u(new V4(0.0006, 0.0016, 0.006, 90)), uShK: u(new V2(0.45, 0.35)),
    uCloud: u(new V4(0, 0, 0.011, 0.45)),
    // Mapy świata widziane z góry: światełka, ugniatanie trawy, zmarszczki wody, podłoże (ścieżki, zacienienie).
    uLight: u(null), uLightBox: u(new V4(0, 0, 1 / 36, 0)),
    uTrample: u(null), uTrampleBox: u(new V4(0, 0, 1 / 32, 0)),
    uRipple: u(null), uRippleBox: u(new V4(0, 0, 1 / 28, 0)),
    uGround: u(null), uGroundBox: u(new V4(0, 0, 1, 1)), uShore: u(null), uShoreBox: u(new V4(0, 0, 1, 1)),
    // Tekstury wspólne.
    uNoise: u(null), uDetail: u(null), uWaves: u(null), uWaterTex: u(null),
    // Zacienienie z poprzedniej klatki i macierz, którą ją odczytujemy.
    uAO: u(null), uPVP: u(new M4()),
    // x: szum klatki, y: siła AO, z: jakość (0–3), w: noc (0–1).
    uFx: u(new V4(0, 0, 1, 0)),
    uWind: u(new V4(1, 0.35, 0.5, 0)), // kierunek xz, siła, czas podmuchów
    uWaterAbs: u(new V3(0.55, 0.2, 0.12)), uWaterScat: u(new Color(0.02, 0.12, 0.16)),
  };

  // Direct3D (przeglądarki na Windows) przyjmuje tylko jedną postać odczytu mapy cieni, a telefony inną. Pytamy o to samą
  // kartę graficzną, bo przeglądarka może przedstawiać się inaczej (np. podgląd telefonu na komputerze).
  const D3D = (() => {
    let name = '';
    try {
      const g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info'), l = g && g.getExtension('WEBGL_lose_context');
      if (g) name = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER));
      if (l) l.loseContext();
    } catch (err) { /* zostaje to, co mówi przeglądarka */ }
    return /Direct3D|D3D/i.test(name) || /Windows/.test(navigator.userAgent);
  })();

  // ---------- Biblioteka GLSL ----------
  const LIB = `
    uniform float uTime;
    uniform vec3 uSunDir, uSunCol, uAmb0, uAmbX, uAmbY, uAmbYY, uAmbZ, uFill, uSkyTop, uSkyHor, uVisSun, uFogCol, uFogSun, uWaterAbs, uWaterScat;
    uniform vec4 uFogP, uShP, uCloud, uLightBox, uTrampleBox, uRippleBox, uGroundBox, uShoreBox, uFx, uWind;
    uniform vec2 uShK;
    uniform mat4 uShSM, uShDM, uPVP;
    uniform sampler2DShadow uShS, uShD;
    uniform sampler2D uShB, uLight, uTrample, uRipple, uGround, uShore, uNoise, uWaves, uWaterTex, uAO;
    uniform sampler2DArray uDetail;

    // Odczyt mapy cieni bez pochodnych: w Direct3D tylko ta postać działa w każdym shaderze i pozwala na prawdziwe pomijanie gałęzi.
    ${D3D ? '#define shTex(s, c) textureGrad(s, c, vec2(0.0), vec2(0.0))' : '#define shTex(s, c) textureLod(s, c, 0.0)'}
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    float frameNoise(vec2 p) { return fract(ign(p) + uFx.x); }
    vec3 ambientLight(vec3 n) { return max(uAmb0 + uAmbX * n.x + uAmbZ * n.z + (uAmbY + uAmbYY * n.y) * n.y, vec3(0.0)); }
    // Miękkie światło wypełniające zza kamery: pada z góry i lekko z lewej, więc modeluje bryłę zamiast ją spłaszczać.
    vec3 fillLight(vec3 n, vec3 V) {
      float k = dot(n, normalize(vec3(V.x * 0.8 - V.z * 0.5, V.y * 0.8 + 0.8, V.z * 0.8 + V.x * 0.5))) * 0.5 + 0.5;
      return uFill * (k * k * k * 1.45);
    }

    // Cień chmur płynących nad łąką.
    float cloudShadow(vec2 xz) {
      float c = textureLod(uNoise, xz * uCloud.z + uCloud.xy, 0.0).r;
      return 1.0 - uCloud.w * smoothstep(0.5, 0.72, c);
    }

    const vec2 DISC[8] = vec2[8](vec2(0.25, 0.0), vec2(-0.319, 0.292), vec2(0.049, -0.557), vec2(0.402, 0.524),
      vec2(-0.739, -0.131), vec2(0.7, -0.445), vec2(-0.234, 0.871), vec2(-0.446, -0.859));

    // Cień nieruchomego świata: miękkość rośnie z odległością od przedmiotu, który go rzuca.
    float shadowStatic(vec3 wp, vec3 n, float nz) {
      vec3 c = (uShSM * vec4(wp + n * 0.035, 1.0)).xyz;
      vec2 e = abs(c.xy - 0.5);
      float fade = smoothstep(0.5, 0.44, max(e.x, e.y));
      if (fade <= 0.0) return 1.0;
      // Nachylenie odbiornika w układzie światła: próbki z boku porównujemy z właściwą głębokością.
      vec3 ln = mat3(uShSM) * n;
      vec2 slope = clamp(ln.xy / min(ln.z, -1e-4) * uShK.x, vec2(-2.5), vec2(2.5));
      float gap = max(c.z - textureLod(uShB, c.xy, 0.0).r - (abs(slope.x) + abs(slope.y)) * 0.0075, 0.0) * uShP.w;
      float r = clamp(uShP.x + gap * uShP.y, uShP.x, uShP.z);
      float a = nz * 6.2832;
      mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) * r;
      float s = 0.0;
      #ifdef SH_SOFT
        for (int i = 0; i < 8; i++) { vec2 d = m * DISC[i]; s += shTex(uShS, vec3(c.xy + d, c.z + dot(slope, d) - 0.0004)); }
        s *= 0.125;
      #else
        for (int i = 0; i < 5; i++) { vec2 d = m * DISC[i + 1]; s += shTex(uShS, vec3(c.xy + d, c.z + dot(slope, d) - 0.0004)); }
        s *= 0.2;
      #endif
      return mix(1.0, s, fade);
    }
    // Jedna próbka cienia w losowym miejscu półcienia (woda, dno): szum znika w wygładzaniu czasowym.
    float shadowOne(vec3 wp, float nz) {
      vec3 c = (uShSM * vec4(wp, 1.0)).xyz;
      vec2 e = abs(c.xy - 0.5);
      if (max(e.x, e.y) > 0.49) return 1.0;
      return shTex(uShS, vec3(c.xy + vec2(cos(nz * 6.2832), sin(nz * 6.2832)) * uShP.x * 2.2, c.z - 0.001));
    }
    // Cień ruchomych postaci i przedmiotów (tylko wokół Tuptusia).
    float shadowDynamic(vec3 wp, vec3 n, float nz) {
      vec3 c = (uShDM * vec4(wp + n * 0.03, 1.0)).xyz;
      vec2 e = abs(c.xy - 0.5);
      if (max(e.x, e.y) > 0.49) return 1.0;
      vec2 o = vec2(cos(nz * 6.2832), sin(nz * 6.2832)) * uShK.y;
      float z = c.z - 0.0006;
      return 0.25 * (shTex(uShD, vec3(c.xy + o, z)) + shTex(uShD, vec3(c.xy - o, z))
        + shTex(uShD, vec3(c.xy + vec2(-o.y, o.x), z)) + shTex(uShD, vec3(c.xy + vec2(o.y, -o.x), z)));
    }
    // Pojedyncza próbka ruchomego cienia (futro: kilkanaście warstw daje kilkanaście próbek).
    float shadowDynOne(vec3 wp, float nz) {
      vec3 c = (uShDM * vec4(wp, 1.0)).xyz;
      vec2 e = abs(c.xy - 0.5);
      if (max(e.x, e.y) > 0.49) return 1.0;
      return shTex(uShD, vec3(c.xy + vec2(cos(nz * 6.2832), sin(nz * 6.2832)) * uShK.y * 1.3, c.z - 0.0006));
    }
    // Kolorowe plamy światła od gwiazdek, świetlików i lampionów.
    vec3 localLight(vec3 wp, float ny) {
      vec2 q = (wp.xz - uLightBox.xy) * uLightBox.z;
      if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) return vec3(0.0);
      return textureLod(uLight, q, 0.0).rgb * (0.62 + 0.38 * ny);
    }
    float screenAO(vec3 wp) {
      if (uFx.y <= 0.0) return 1.0;
      vec4 p = uPVP * vec4(wp, 1.0);
      return mix(1.0, textureLod(uAO, p.xy / p.w * 0.5 + 0.5, 0.0).r, uFx.y);
    }
    // Uproszczone niebo do odbić na połyskliwych powierzchniach.
    vec3 skyReflect(vec3 r) {
      float h = r.y;
      vec3 c = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.65, h));
      c = mix(uAmb0 * 0.55, c, smoothstep(-0.25, 0.06, h));
      float s = max(dot(r, uSunDir), 0.0);
      return c + uSunCol * (pow(s, 48.0) * 0.7 + pow(s, 6.0) * 0.06);
    }
    float ggx(float nh, float rough) {
      float a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
      return a2 / (3.1416 * d * d);
    }
    // Mgiełka: gęstsza nad wodą, w stronę słońca świeci jego barwą.
    vec3 fogged(vec3 c, vec3 wp) {
      vec3 d = wp - cameraPosition;
      float L = length(d);
      float low = exp(-max(wp.y, 0.0) * uFogP.y);
      float x = L * uFogP.x;
      float f = min(1.0 - exp(-x * x * (0.35 + 0.65 * low)), uFogP.z);
      float s = max(dot(d / L, uVisSun), 0.0);
      s *= s; s *= s;
      return mix(c, mix(uFogCol, uFogSun, s), f);
    }
    // Ciepła obwódka cienia (światło rozprasza się w powierzchni) – półcień robi się lekko miodowy.
    vec3 warmEdge(float s) { return vec3(sqrt(s), s, s * (0.4 + 0.6 * s)); }
    // Zanurzone powierzchnie: woda pochłania czerwień, a fale rzucają na dno świetlną siatkę.
    vec3 underwater(vec3 c, vec3 wp, float sh, vec3 V) {
      float depth = -wp.y;
      if (depth <= 0.0) return c;
      if (depth < 2.6) {
        vec2 q = wp.xz * 0.16;
        float k = min(textureLod(uWaterTex, q + uTime * vec2(0.012, 0.009), 0.0).r, textureLod(uWaterTex, q * 1.17 - uTime * vec2(0.011, 0.014) + 0.4, 0.0).r);
        c *= 1.0 + (k * 3.6 - 0.35) * sh * smoothstep(0.0, 0.35, depth) * exp(-depth * 0.7) * smoothstep(2.6, 1.8, depth);
      }
      float path = depth * (1.0 + 1.0 / max(V.y, 0.25));
      vec3 tr = exp(-uWaterAbs * path);
      return c * tr + uWaterScat * (1.0 - tr);
    }
  `;

  let renderer, scene, camera, gl;
  const S = { frame: 0, w: 1, h: 1, ow: 1, oh: 1, reset: true, flash: 0, quality: 1, ghost: 0 };
  const DBG = { view: '' };

  // ---------- Przebiegi pełnoekranowe ----------
  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  fsGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const fsMesh = new THREE.Mesh(fsGeo);
  fsMesh.frustumCulled = false;
  const fsScene = new THREE.Scene();
  fsScene.matrixWorldAutoUpdate = false;
  fsScene.add(fsMesh);
  const fsCam = new THREE.Camera();
  const FSV = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function fsMat(uniforms, fragmentShader, o = {}) {
    return new THREE.ShaderMaterial({ uniforms, vertexShader: FSV, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o });
  }
  function pass(mat, target, layer = 0) {
    fsMesh.material = mat;
    renderer.setRenderTarget(target, layer);
    renderer.render(fsScene, fsCam);
  }
  const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, {
    type: HALF, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, ...o });
  const setTex = (mat, name, v) => { mat.uniforms[name].value = v; };

  // Mieszanie, które nie rusza kanału alfa (w nim scena zapisuje, co jest ruchome – potrzebne do TAA).
  function blend(m, mode = 'normal') {
    m.transparent = true;
    m.depthWrite = false;
    m.blending = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = mode === 'pre' || mode === 'add1' ? THREE.OneFactor : THREE.SrcAlphaFactor;
    m.blendDst = mode === 'add' || mode === 'add1' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
    return m;
  }

  // ---------- Cienie ----------
  // Obiekty rzucające cień mają w osobnych scenach swoje „zastępstwa” z prostym materiałem głębi.
  const SH = { statR: 21, dynR: 13, dist: 55, range: 110, center: new V3(1e9, 0, 0), dir: new V3(), t: 0, dirty: true };
  const shStatic = new THREE.Scene(), shDynamic = new THREE.Scene();
  shStatic.matrixWorldAutoUpdate = shDynamic.matrixWorldAutoUpdate = false;
  const camS = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 111), camD = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 111);
  camS.matrixWorldAutoUpdate = camD.matrixWorldAutoUpdate = false;
  let rtShS, rtShD, rtShB, matMinB;
  const dynCasters = [];
  function depthMat(o = {}) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: `
        #include <common>
        #include <skinning_pars_vertex>
        varying float vD;
        void main() {
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          vec4 p = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
          vD = gl_Position.z * 0.5 + 0.5;
        }`,
      fragmentShader: 'varying float vD; void main() { gl_FragColor = vec4(vD, 0.0, 0.0, 1.0); }',
      side: o.side ?? THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending,
    });
  }
  const DEPTH = { plain: depthMat(), skin: depthMat(), inst: depthMat() };
  function proxyFor(m, geo) {
    const g = geo || m.geometry;
    let p;
    if (m.isSkinnedMesh) { p = new THREE.SkinnedMesh(g, DEPTH.skin); p.bind(m.skeleton, m.bindMatrix); p.bindMatrixInverse = m.bindMatrixInverse; p.frustumCulled = false; }
    else if (m.isInstancedMesh) { p = new THREE.InstancedMesh(g, DEPTH.inst, m.instanceMatrix.count); p.instanceMatrix = m.instanceMatrix; p.frustumCulled = false; }
    else p = new THREE.Mesh(g, DEPTH.plain);
    p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false;
    p.matrixWorld = m.matrixWorld; // ta sama macierz co oryginał
    p.userData.src = m;
    return p;
  }
  const visibleDeep = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; };
  function castStatic(m, geo) { m.updateMatrixWorld(true); const p = proxyFor(m, geo); shStatic.add(p); SH.dirty = true; return p; }
  function castDynamic(m, geo) { const p = proxyFor(m, geo); shDynamic.add(p); dynCasters.push(p); return p; }

  // Sylwetka Tuptusia schowanego za przeszkodą: osobna scena z samą maską postaci (rysowana tylko wtedy, gdy trzeba).
  const shGhost = new THREE.Scene();
  shGhost.matrixWorldAutoUpdate = false;
  function setGhost(m, geo) {
    const p = proxyFor(m, geo);
    p.material = new THREE.ShaderMaterial({ vertexShader: DEPTH.skin.vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    shGhost.add(p);
  }

  const _lx = new V3(), _ly = new V3(), _c = new V3(), _z = new V3();
  const BIAS = new M4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  // Kamera światła nad punktem focus; środek „przyklejony” do siatki tekseli, żeby krawędzie cieni nie pływały.
  function aimLight(cam, dir, focus, R, texels, out) {
    _z.copy(dir);
    _lx.set(0, 1, 0).cross(_z).normalize();
    _ly.copy(_z).cross(_lx);
    const st = (2 * R) / texels;
    const a = Math.round(focus.dot(_lx) / st) * st, b = Math.round(focus.dot(_ly) / st) * st, c = focus.dot(_z);
    _c.set(0, 0, 0).addScaledVector(_lx, a).addScaledVector(_ly, b).addScaledVector(_z, c);
    cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.near = 1; cam.far = 1 + SH.range;
    cam.updateProjectionMatrix();
    cam.matrixWorld.makeBasis(_lx, _ly, _z).setPosition(_c.x + _z.x * (SH.dist + 1), _c.y + _z.y * (SH.dist + 1), _c.z + _z.z * (SH.dist + 1));
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    out.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }
  function initShadows() {
    const shadowRT = (size, color) => {
      const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(size, size, { type: color ? HALF : UBYTE, format: color ? THREE.RedFormat : THREE.RedFormat, depthTexture: d,
        minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    };
    if (rtShS) { rtShS.depthTexture.dispose(); rtShS.dispose(); }
    rtShS = shadowRT(S.shadow, true);
    if (!rtShD) {
      rtShD = shadowRT(1024, false);
      rtShB = RT(256, 256, { format: THREE.RedFormat });
      matMinB = fsMat({ t: u(null), px: u(1) }, `
        uniform sampler2D t; uniform float px; varying vec2 vUv;
        void main() {
          float d = 1.0;
          for (int y = -6; y <= 6; y++) for (int x = -6; x <= 6; x++) d = min(d, textureLod(t, vUv + vec2(x, y) * px, 0.0).r);
          gl_FragColor = vec4(d, 0.0, 0.0, 1.0);
        }`);
      U.uShD.value = rtShD.depthTexture;
      U.uShB.value = rtShB.texture;
    }
    U.uShS.value = rtShS.depthTexture;
    SH.dirty = true;
  }
  function renderShadows(focus, dt) {
    const dir = U.uSunDir.value;
    SH.t += dt;
    const moved = Math.max(Math.abs(focus.x - SH.center.x), Math.abs(focus.z - SH.center.z), Math.abs(focus.y - SH.center.y) * 0.7);
    // Mapę nieruchomego świata odświeżamy rzadko: gdy Tuptuś odbiegł, słońce się przesunęło albo coś pękło.
    if (SH.dirty || moved > 5.5 || (SH.t > 0.3 && dir.dot(SH.dir) < 0.999985)) {
      SH.dirty = false; SH.t = 0;
      SH.center.copy(focus);
      SH.dir.copy(dir);
      aimLight(camS, dir, focus, SH.statR, S.shadow, U.uShSM.value);
      for (const p of shStatic.children) p.visible = !p.userData.src || visibleDeep(p.userData.src);
      renderer.setRenderTarget(rtShS);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.render(shStatic, camS);
      setTex(matMinB, 't', rtShS.texture);
      matMinB.uniforms.px.value = 2.5 / S.shadow;
      pass(matMinB, rtShB);
      const tw = 1 / (2 * SH.statR);
      // Promień rozmycia w UV: minimum, przyrost na jednostkę odległości od zasłaniacza, maksimum; zakres głębi.
      U.uShP.value.set(0.03 * tw, 0.055 * tw, 0.3 * tw, SH.range);
      U.uShK.value.x = -(((2 * SH.statR) / SH.range) ** 2);
    }
    aimLight(camD, dir, focus, SH.dynR, 1024, U.uShDM.value);
    U.uShK.value.y = 1.3 / 1024;
    for (const p of dynCasters) { const o = p.userData.src; p.visible = visibleDeep(o); if (o.isInstancedMesh) p.count = o.count; }
    renderer.setRenderTarget(rtShD);
    renderer.clear();
    renderer.render(shDynamic, camD);
  }

  // ---------- Bufory obrazu ----------
  let rtScene, rtHist = [], rtAO, rtShaft, rtBloom = [], rtRefl, rtGhost;
  let mTAA, mAO, mShaft, mDown, mUp, mFinal, mLut, rtLut, lutKey = '';
  const jitter = new V2();
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

  function sizes() {
    const w = window.innerWidth, h = window.innerHeight, dpr = window.devicePixelRatio || 1, P = S.preset;
    const out = Math.min(dpr, P.out), rs = Math.min(dpr, P.scale);
    S.outPR = out;
    S.ow = Math.max(2, Math.floor(w * out)); S.oh = Math.max(2, Math.floor(h * out));
    S.w = Math.max(2, Math.round(w * rs)); S.h = Math.max(2, Math.round(h * rs));
  }
  function allocate() {
    sizes();
    renderer.setPixelRatio(S.outPR);
    renderer.setSize(window.innerWidth, window.innerHeight);
    for (const t of [rtScene, rtAO, rtShaft, rtRefl, rtGhost, ...rtHist, ...rtBloom]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    const d = new THREE.DepthTexture(S.w, S.h, THREE.UnsignedIntType);
    d.minFilter = d.magFilter = THREE.NearestFilter;
    rtScene = RT(S.w, S.h, { depthBuffer: true, depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const h10 = { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' }, f11 = S.f11 ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : {};
    rtHist = [RT(S.ow, S.oh, h10), RT(S.ow, S.oh, h10)];
    rtAO = RT(Math.max(1, S.w >> 1), Math.max(1, S.h >> 1), { type: UBYTE, format: THREE.RedFormat });
    rtShaft = RT(Math.max(1, S.w >> 2), Math.max(1, S.h >> 2), { format: THREE.RedFormat });
    rtGhost = RT(Math.max(1, S.ow >> 1), Math.max(1, S.oh >> 1), { type: UBYTE, format: THREE.RedFormat });
    rtBloom = [];
    let bw = S.ow, bh = S.oh;
    for (let i = 0; i < 6; i++) {
      bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1);
      rtBloom.push(RT(bw, bh, f11));
      if (Math.min(bw, bh) < 14) break;
    }
    const rs = S.preset.refl;
    rtRefl = RT(Math.max(16, Math.round(S.w * rs)), Math.max(16, Math.round(S.h * rs)), { depthBuffer: true, ...f11 });
    U.uAO.value = rtAO.texture;
    renderer.setRenderTarget(rtAO); renderer.setClearColor(0xffffff, 1); renderer.clear();
    S.reset = true;
    api.reflTex = rtRefl.texture;
  }

  function buildPasses() {
    // ----- Wygładzanie czasowe z podnoszeniem rozdzielczości -----
    mTAA = fsMat({
      tCur: u(null), tDepth: u(null), tHist: u(null), uR: u(new V4()), uO: u(new V4()), uJ: u(jitter),
      uRP: u(new M4()), uRPr: u(new M4()), uRPc: u(new M4()), uRPh: u(new M4()), uIVP: u(new M4()), uHead: u(new V4()), uMid: u(new V4()), uEars: u(new V3()), uB: u(new V4()), uK: u(new V4(0.1, 1, 0, 0)),
    }, `
      uniform sampler2D tCur, tDepth, tHist;
      uniform vec4 uR, uO, uK, uB, uHead, uMid; uniform vec3 uEars; uniform vec2 uJ; uniform mat4 uRPr, uRPc, uRPh, uIVP;
      varying vec2 vUv; varying vec4 vA;
      vec3 tm(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
      vec3 enc(vec3 c) { return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * (c.r - c.b), 0.5 * c.g - 0.25 * (c.r + c.b)); }
      vec3 dec(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
      // Historia trzyma pierwiastek ze ściśniętej jasności (10 bitów na kanał), próbkowana filtrem Catmulla–Roma: nie rozmywa się w ruchu.
      vec3 history(vec2 uv) {
        vec2 p = uv * uO.xy, c = floor(p - 0.5) + 0.5, f = p - c;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
        vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
        vec2 w12 = w1 + w2, t0 = (c - 1.0) * uO.zw, t3 = (c + 2.0) * uO.zw, t12 = (c + w2 / w12) * uO.zw;
        vec4 s = vec4(texture2D(tHist, vec2(t12.x, t0.y)).rgb, 1.0) * (w12.x * w0.y)
          + vec4(texture2D(tHist, vec2(t0.x, t12.y)).rgb, 1.0) * (w0.x * w12.y)
          + vec4(texture2D(tHist, t12).rgb, 1.0) * (w12.x * w12.y)
          + vec4(texture2D(tHist, vec2(t3.x, t12.y)).rgb, 1.0) * (w3.x * w12.y)
          + vec4(texture2D(tHist, vec2(t12.x, t3.y)).rgb, 1.0) * (w12.x * w3.y);
        vec3 r = clamp(s.rgb / s.a, 0.0, 1.0);
        return r * r;
      }
      void main() {
        vec2 q = vUv * uR.xy + uJ, i0 = floor(q), t0 = (i0 + 0.5) * uR.zw;
        // Sąsiedztwo w kształcie krzyża (5 odczytów) wystarcza do ograniczenia historii i do złożenia próbki.
        vec4 s0 = textureLod(tCur, t0, 0.0), s1 = textureLodOffset(tCur, t0, 0.0, ivec2(1, 0)), s2 = textureLodOffset(tCur, t0, 0.0, ivec2(-1, 0)),
          s3 = textureLodOffset(tCur, t0, 0.0, ivec2(0, 1)), s4 = textureLodOffset(tCur, t0, 0.0, ivec2(0, -1));
        vec3 c0 = enc(tm(s0.rgb)), c1 = enc(tm(s1.rgb)), c2 = enc(tm(s2.rgb)), c3 = enc(tm(s3.rgb)), c4 = enc(tm(s4.rgb));
        vec2 d = i0 + 0.5 - q;
        // Wagi próbek: dzwon (1 − K·r²)⁴, prawie jak Gauss, ale bez funkcji wykładniczej.
        float d2 = dot(d, d), e0 = max(1.0 - d2 * uK.y, 0.0); e0 *= e0; e0 *= e0;
        vec4 w = max(1.0 - uK.y * (d2 + 1.0 + 2.0 * vec4(d.x, -d.x, d.y, -d.y)), 0.0); w *= w; w *= w;
        float ws = e0 + dot(w, vec4(1.0)), wm = e0;
        vec3 acc = (c0 * e0 + c1 * w.x + c2 * w.y + c3 * w.z + c4 * w.w) / ws;
        vec3 lo = min(c0, min(min(c1, c2), min(c3, c4))), hi = max(c0, max(max(c1, c2), max(c3, c4)));

        float id = min(s0.a, min(min(s1.a, s2.a), min(s3.a, s4.a)));
        // Ruch: najbliższa głębia w sąsiedztwie (krawędzie idą z przedmiotem, nie z tłem); przekątne na zmianę co klatkę.
        vec2 o = vec2(uR.z, uJ.x > 0.0 ? uR.w : -uR.w);
        float bz = min(textureLod(tDepth, t0, 0.0).r, min(textureLod(tDepth, t0 + o, 0.0).r, textureLod(tDepth, t0 - o, 0.0).r));
        // Położenie w poprzedniej klatce: część zależna od piksela liczy się w wierzchołkach, tu dochodzi tylko głębia.
        vec4 pp = vA + uB * bz;
        vec2 h = pp.xy / pp.w;
        if (id < 0.35) {
          // Tuptuś: znamy dokładny ruch zadka, klatki piersiowej i głowy z uszami, więc futro i pyszczek zostają ostre
          // także wtedy, gdy ciało wygina się w kicu albo królik się rozgląda.
          vec4 p = vec4(vUv * 2.0 - 1.0, bz * 2.0 - 1.0, 1.0), wp = uIVP * p, pr = uRPr * p, pc = uRPc * p, ph = uRPh * p; wp /= wp.w;
          vec3 v = wp.xyz - uHead.xyz; v -= uEars * clamp(dot(v, uEars) / dot(uEars, uEars), 0.0, 1.0);
          h = mix(pr.xy / pr.w, pc.xy / pc.w, smoothstep(-0.27, 0.23, dot(wp, uMid)));
          h = mix(h, ph.xy / ph.w, smoothstep(1.0, 0.72, length(v) * uHead.w));
        }
        float a = uK.x * mix(0.35, 1.0, wm);
        // Ruchome przedmioty (poza Tuptusiem, którego ruch znamy) krócej pamiętają historię.
        if (id > 0.35 && id < 0.75) a = max(a, 0.3);
        if (id < 0.35) a = max(a, uK.w); // Tuptuś w ruchu: świeższy obraz, żeby futro i oczy się nie rozmazywały
        if (max(abs(h.x - 0.5), abs(h.y - 0.5)) > 0.5) a = 1.0;
        a = max(a, uK.z);
        vec3 res = acc;
        if (a < 1.0) {
          vec3 hc = enc(history(h));
          // Im bardziej historia odstaje od otoczenia, tym szybciej ustępuje nowej klatce (bez smug za ruchem i cieniami).
          vec3 pad = (hi - lo) * 0.08, cl = clamp(hc, lo - pad, hi + pad), df = abs(hc - cl);
          a = max(a, min((df.x + df.y + df.z) / (hi.x - lo.x + 0.05) * 0.5, 0.9));
          // Gdzie brakuje historii (szybki ruch, odsłonięte tło), zostaje jedna klatka w niższej rozdzielczości: zamiast
          // kanciastych pikseli bierzemy płynne przejście między sąsiadami.
          vec2 f = -d, af = abs(f);
          vec3 bl = c0 * (1.0 - af.x - af.y) + (f.x > 0.0 ? c1 : c2) * af.x + (f.y > 0.0 ? c3 : c4) * af.y;
          acc = mix(acc, mix(bl, (c1 + c2 + c3 + c4) * 0.25, 0.22), max(smoothstep(0.2, 0.75, a), id < 0.35 ? uK.w * 3.0 : 0.0));
          res = mix(cl, acc, a);
        }
        float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJ * 97.0, vec2(0.06711056, 0.00583715)))) - 0.5;
        // Alfa: 0 tam, gdzie widać Tuptusia (przyda się przy rysowaniu jego sylwetki za przeszkodą).
        gl_FragColor = vec4(sqrt(clamp(dec(res), 0.0, 1.0)) + dn / 1023.0, step(0.35, id));
      }`, { vertexShader: `
        uniform mat4 uRP; varying vec2 vUv; varying vec4 vA;
        void main() { vUv = uv; vA = uRP * vec4(position.xy, -1.0, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }` });

    // ----- Zacienienie zakamarków (używane w następnej klatce jako ambient occlusion w materiałach) -----
    mAO = fsMat({ tDepth: u(null), uP: u(new V4()), uK: u(new V4()), uN: u(0) }, `
      uniform sampler2D tDepth; uniform vec4 uP, uK; uniform float uN; varying vec2 vUv;
      float lin(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).r; return uP.x / (uP.y - d * uP.z); }
      vec3 pos(vec2 uv) { float z = lin(uv); return vec3((uv * 2.0 - 1.0) * uK.xy * z, z); }
      void main() {
        vec3 p = pos(vUv);
        if (p.z > 70.0) { gl_FragColor = vec4(1.0); return; }
        vec2 px = uK.zw;
        vec3 r = pos(vUv + vec2(px.x, 0.0)) - p, l = p - pos(vUv - vec2(px.x, 0.0));
        vec3 t = pos(vUv + vec2(0.0, px.y)) - p, b = p - pos(vUv - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        n = n.z > 0.0 ? -n : n;
        float nz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uN);
        float R = 0.95, rr = R / (p.z * uK.y) * 0.5, occ = 0.0;
        for (int i = 0; i < 9; i++) {
          float a = (float(i) + nz) * 2.39996, d = sqrt((float(i) + 0.35 + nz * 0.5) / 9.0) * rr;
          vec3 v = pos(vUv + vec2(cos(a) * uK.y / uK.x, sin(a)) * d) - p;
          float L2 = dot(v, v), L = sqrt(L2);
          occ += max(dot(n, v) / (L + 0.02) - 0.12, 0.0) * smoothstep(R * 1.5, R * 0.25, L);
        }
        gl_FragColor = vec4(clamp(1.0 - occ / 9.0 * 2.7, 0.0, 1.0));
      }`);

    // ----- Smugi światła: marsz przez mapę cieni -----
    mShaft = fsMat({ ...U, tDepth: u(null), uP: u(new V4()), uA: u(new V3()), uB: u(new V3()), uC: u(new V3()), uN: u(0) }, `
      ${LIB}
      uniform sampler2D tDepth; uniform vec4 uP; uniform vec3 uA, uB, uC; uniform float uN; varying vec2 vUv;
      void main() {
        float d = textureLod(tDepth, vUv, 0.0).r, z = uP.x / (uP.y - d * uP.z);
        vec3 ray = uC + uA * (vUv.x * 2.0 - 1.0) + uB * (vUv.y * 2.0 - 1.0);
        float t0 = 4.0, t1 = min(z, 40.0), nz = fract(ign(gl_FragCoord.xy) + uN), s = 0.0;
        const int N = 10;
        for (int i = 0; i < N; i++) {
          vec3 p = cameraPosition + ray * mix(t0, t1, (float(i) + nz) / float(N));
          vec3 c = (uShSM * vec4(p, 1.0)).xyz;
          vec2 e = abs(c.xy - 0.5);
          float l = max(e.x, e.y) > 0.495 ? 0.8 : shTex(uShS, vec3(c.xy, c.z));
          s += l * exp(-max(p.y, 0.0) * 0.14);
        }
        vec3 v = normalize(ray);
        float ph = 0.22 + 0.9 * pow(max(dot(v, uSunDir), 0.0), 2.0) + 0.7 * pow(max(dot(v, uVisSun), 0.0), 5.0);
        gl_FragColor = vec4(s / float(N) * max(t1 - t0, 0.0) * ph * 0.02, 0.0, 0.0, 1.0);
      }`);

    // ----- Poświata: schodkowe pomniejszanie i miękkie powiększanie, bez progu jasności -----
    mDown = fsMat({ t: u(null), px: u(new V2()), first: u(0) }, `
      uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 vUv;
      vec3 g(vec2 o) {
        vec3 c = texture2D(t, vUv + o * px).rgb;
        if (first > 0.5) { c *= c; float m = max(c.r, max(c.g, c.b)); c /= max(1.0 - m * 0.88, 0.02); }
        return c;
      }
      void main() {
        vec3 c = g(vec2(0.0)) * 4.0 + g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0));
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`);
    mUp = fsMat({ t: u(null), px: u(new V2()), k: u(0.6) }, `
      uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 vUv;
      vec3 g(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main() {
        vec3 c = g(-1.0, 0.0) + g(1.0, 0.0) + g(0.0, -1.0) + g(0.0, 1.0) + (g(-0.5, 0.5) + g(0.5, 0.5) + g(0.5, -0.5) + g(-0.5, -0.5)) * 2.0;
        gl_FragColor = vec4(c / 12.0, k);
      }`, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true });

    // ----- Obraz końcowy: ostrość, głębia ostrości, poświata, smugi, kolory z tablicy, ziarno -----
    mFinal = fsMat({
      t: u(null), tBloom: u(null), tBlur: u(null), tShaft: u(null), tDepth: u(null), tDbg: u(null), tLut: u(null), tGhost: u(null), uGhost: u(0), px: u(new V2()), spx: u(new V2()),
      uExpo: u(1), uBloom: u(0.08), uShaft: u(new Color(1, 0.7, 0.4)), uSharp: u(0.4), uFlash: u(0), uVig: u(0.35),
      uShTint: u(new V3(0, 0, 0)), uHiTint: u(new V3(0, 0, 0)), uSat: u(1.08), uCon: u(1.04), uP: u(new V4()), uDof: u(new V4(60, 140, 0, 0)), uSeed: u(0), uDbg: u(0), uShK: u(new V2()),
    }, `
      uniform sampler2D t, tBloom, tBlur, tShaft, tDepth, tDbg, tLut, tGhost; uniform vec2 px, spx, uShK;
      uniform float uGhost, uExpo, uBloom, uSharp, uFlash, uVig, uSeed, uDbg; uniform vec3 uShaft; uniform vec4 uP, uDof;
      varying vec2 vUv;
      void main() {
        if (uDbg > 0.5) { gl_FragColor = vec4(texture2D(tDbg, vUv).rrr, 1.0); return; }
        vec3 c = texture2D(t, vUv).rgb;
        vec3 n = texture2D(t, vUv + vec2(0.0, px.y)).rgb, s = texture2D(t, vUv - vec2(0.0, px.y)).rgb;
        vec3 e = texture2D(t, vUv + vec2(px.x, 0.0)).rgb, w = texture2D(t, vUv - vec2(px.x, 0.0)).rgb;
        // Wyostrzanie zależne od kontrastu (mierzonego w zieleni, najbliższej jasności).
        float lo = min(c.g, min(min(n.g, s.g), min(e.g, w.g))), hi = max(c.g, max(max(n.g, s.g), max(e.g, w.g)));
        float amt = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)) * uSharp * -0.2;
        c = clamp((c + (n + s + e + w) * amt) / (1.0 + 4.0 * amt), 0.0, 1.0);
        c *= c; c /= max(1.0 - max(c.r, max(c.g, c.b)), 0.004);
        // Daleki plan lekko nieostry (jak w fotografii dioramy).
        if (uDof.z > 0.0) {
          float d = textureLod(tDepth, vUv, 0.0).r, z = uP.x / (uP.y - d * uP.z);
          c = mix(c, texture2D(tBlur, vUv).rgb, smoothstep(uDof.x, uDof.y, z) * uDof.z);
        }
        c = mix(c, texture2D(tBloom, vUv).rgb, uBloom);
        if (uShK.x > 0.0) { float sf = 0.25 * (texture2D(tShaft, vUv + spx).r + texture2D(tShaft, vUv - spx).r + texture2D(tShaft, vUv + vec2(spx.x, -spx.y)).r + texture2D(tShaft, vUv + vec2(-spx.x, spx.y)).r);
        c += uShaft * sf; }
        vec2 q = (vUv - 0.5) * vec2(1.12, 1.0);
        float v = smoothstep(0.85, 0.25, length(q));
        c *= uExpo * mix(1.0, v, uVig);
        // Tuptuś schowany za przeszkodą: miękka, ciepła sylwetka z jaśniejszą krawędzią.
        if (uGhost > 0.0) {
          vec2 r = vec2(px.x / px.y, 1.0) * 0.0042;
          float m = textureLod(tGhost, vUv, 0.0).r, b = 0.25 * (textureLod(tGhost, vUv + r, 0.0).r + textureLod(tGhost, vUv - r, 0.0).r + textureLod(tGhost, vUv + vec2(r.x, -r.y), 0.0).r + textureLod(tGhost, vUv + vec2(-r.x, r.y), 0.0).r);
          c = mix(c, vec3(1.0, 0.82, 0.62), uGhost * m * textureLod(t, vUv, 0.0).a * clamp(0.27 + 1.1 * (1.0 - b), 0.0, 0.9));
        }
        // Krzywa filmowa i cała kolorystyka są policzone wcześniej w tablicy 32×32×32 (warstwy błękitu obok siebie).
        c = sqrt(c / (1.0 + c)) * 31.0;
        float b0 = min(floor(c.b), 30.0); vec2 lu = vec2((c.r + 0.5) / 1024.0 + b0 / 32.0, (c.g + 0.5) / 32.0);
        c = mix(textureLod(tLut, lu, 0.0).rgb, textureLod(tLut, lu + vec2(1.0 / 32.0, 0.0), 0.0).rgb, c.b - b0);
        c = mix(c, vec3(1.0, 0.537, 0.637), uFlash * (1.0 - v) * 0.6);
        float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(c + (g - 0.5) * 0.012, 1.0);
      }`);
    // ----- Tablica kolorów: krzywa filmowa, nasycenie, odcienie cieni i świateł, kontrast, zapis sRGB -----
    const F = mFinal.uniforms;
    mLut = fsMat({ uShTint: F.uShTint, uHiTint: F.uHiTint, uSat: F.uSat, uCon: F.uCon }, `
      uniform vec3 uShTint, uHiTint; uniform float uSat, uCon; varying vec2 vUv;
      // Miękkie światła, czyste cienie, bez utraty nasycenia w środku skali.
      vec3 film(vec3 x) {
        vec3 a = x * (2.51 * x + 0.03), b = x * (2.43 * x + 0.59) + 0.14;
        vec3 perCh = a / b;
        float l = dot(x, vec3(0.2126, 0.7152, 0.0722));
        float lm = l * (2.51 * l + 0.03) / (l * (2.43 * l + 0.59) + 0.14);
        vec3 keep = x * (lm / max(l, 1e-4));
        return mix(perCh, min(keep, vec3(1.0)), 0.35);
      }
      void main() {
        vec2 p = floor(vUv * vec2(1024.0, 32.0)); float b = floor(p.x / 32.0);
        vec3 c = vec3(p.x - b * 32.0, p.y, b) / 31.0;
        c *= c; c /= max(1.0 - c, 0.004);
        c = film(c);
        // Zimniejsze cienie, cieplejsze światła, nasycenie i kontrast.
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        c += uShTint * (1.0 - l) * (1.0 - l) + uHiTint * l * l;
        c = clamp((c - 0.18) * uCon + 0.18, 0.0, 1.0);
        gl_FragColor = vec4(mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
      }`);
    rtLut = RT(1024, 32, { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2' });
    F.tLut.value = rtLut.texture;
  }
  // Tablicę odświeżamy tylko wtedy, gdy zmieniły się kolory pory dnia.
  function updateLut() {
    const F = mFinal.uniforms, a = F.uShTint.value, b = F.uHiTint.value;
    const key = [a.x, a.y, a.z, b.x, b.y, b.z, F.uSat.value, F.uCon.value].map((v) => v.toFixed(4)).join();
    if (key === lutKey) return;
    lutKey = key;
    pass(mLut, rtLut);
  }

  // ---------- Odbicie w wodzie: scena widziana spod tafli ----------
  const camR = new THREE.PerspectiveCamera();
  camR.matrixWorldAutoUpdate = false;
  camR.layers.set(0);
  const _plane = new THREE.Plane(), _clip = new V4(), _q = new V4(), _view = new M4();
  const FLIP = new M4().makeScale(1, -1, 1);
  const reflMat = new M4();
  function renderReflection() {
    camR.projectionMatrix.copy(camera.projectionMatrix);
    // Kamera odbita względem y = 0 (odwrócone Y w widoku zachowuje kierunek nawijania trójkątów).
    camR.matrixWorld.copy(FLIP).multiply(camera.matrixWorld).multiply(FLIP);
    camR.matrixWorldInverse.copy(camR.matrixWorld).invert();
    reflMat.copy(camR.projectionMatrix).multiply(camR.matrixWorldInverse);
    // Ukośna płaszczyzna bliska: nic spod wody nie trafia do odbicia.
    _plane.setComponents(0, 1, 0, -0.02);
    _plane.applyMatrix4(camR.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const p = camR.projectionMatrix, e = p.elements;
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1; e[14] = _clip.w;
    camR.projectionMatrixInverse.copy(p).invert();
    const ao = U.uFx.value.y;
    U.uFx.value.y = 0;
    renderer.setRenderTarget(rtRefl);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camR);
    U.uFx.value.y = ao;
  }

  // ---------- Klatka ----------
  const VP = new M4(), pVP = new M4(), iVP = new M4(), aoVP = new M4(), mvT = new M4(), mvA = new V3(), mvB = new V3();
  // Tuptuś: ustawienie zadka, klatki piersiowej i głowy w tej i w poprzedniej klatce (podaje je gra).
  const hero = { rump: new M4(), chest: new M4(), head: new M4() }, hero0 = { rump: new M4(), chest: new M4(), head: new M4() };
  const TOUV = new M4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1);
  const hooks = { pre: [] }; // moduły dokładają własne małe przebiegi (światełka, zmarszczki, ugniatanie trawy)
  function render(dt, focus) {
    S.frame++;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    const noise = (S.frame * 0.61803398875) % 1;
    U.uFx.value.x = noise;
    U.uFx.value.z = S.preset.q;
    fsCam.position.setFromMatrixPosition(camera.matrixWorld); // przebiegi pełnoekranowe też znają położenie kamery
    renderer.info.reset();
    for (const h of hooks.pre) h(dt, renderer);
    renderShadows(focus, dt);
    // Odbicie i zacienienie zakamarków liczymy na przemian, co drugą klatkę (oba i tak czyta się przez rzutowanie wstecz).
    const every = S.preset.every || S.reset, odd = S.frame & 1;
    if (S.preset.reflOn && (every || odd)) renderReflection();

    // Scena: projekcja przesunięta o ułamek piksela (co klatkę inny).
    const n = S.preset.jit, k = (S.frame % n) + 1;
    jitter.set(halton(k, 2) - 0.5, halton(k, 3) - 0.5);
    VP.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    U.uPVP.value.copy(aoVP);
    const e = camera.projectionMatrix.elements, e8 = e[8], e9 = e[9];
    e[8] -= (jitter.x * 2) / S.w; e[9] -= (jitter.y * 2) / S.h;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    U.uFx.value.y = S.reset ? 0 : S.preset.ao;
    renderer.setRenderTarget(rtScene);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(scene, camera);
    S.calls = renderer.info.render.calls; S.tris = renderer.info.render.triangles;
    e[8] = e8; e[9] = e9;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const near = camera.near, far = camera.far, ky = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), kx = ky * camera.aspect;
    const depth = rtScene.depthTexture;
    const P4 = [near * far, far, far - near, 0];
    if (S.preset.ao > 0 && (every || !odd)) {
      aoVP.copy(VP);
      setTex(mAO, 'tDepth', depth);
      mAO.uniforms.uP.value.set(...P4);
      mAO.uniforms.uK.value.set(kx, ky, 1.5 / S.w, 1.5 / S.h);
      mAO.uniforms.uN.value = noise;
      pass(mAO, rtAO);
    }
    if (S.preset.shafts) {
      const me = camera.matrixWorld.elements, m = mShaft.uniforms;
      m.tDepth.value = depth; m.uP.value.set(...P4); m.uN.value = noise;
      m.uA.value.set(me[0], me[1], me[2]).multiplyScalar(kx);
      m.uB.value.set(me[4], me[5], me[6]).multiplyScalar(ky);
      m.uC.value.set(-me[8], -me[9], -me[10]);
      pass(mShaft, rtShaft);
    }

    // Wygładzanie czasowe.
    const cur = rtHist[S.frame & 1], prev = rtHist[(S.frame + 1) & 1];
    const T = mTAA.uniforms;
    T.tCur.value = rtScene.texture; T.tDepth.value = depth; T.tHist.value = prev.texture;
    T.uR.value.set(S.w, S.h, 1 / S.w, 1 / S.h); T.uO.value.set(S.ow, S.oh, 1 / S.ow, 1 / S.oh);
    // Macierze „piksel teraz → miejsce w poprzedniej klatce”: osobno dla świata i dla Tuptusia (jego ruch znamy).
    let move = mvA.setFromMatrixPosition(hero.chest).distanceTo(mvB.setFromMatrixPosition(hero0.chest));
    if (move > 2) { move = 0; for (const k in hero) hero0[k].copy(hero[k]); } // przeniesienie w inne miejsce
    iVP.copy(VP).invert();
    T.uIVP.value.copy(iVP);
    T.uRP.value.copy(TOUV).multiply(pVP).multiply(iVP);
    for (const [k, m] of [['rump', T.uRPr], ['chest', T.uRPc], ['head', T.uRPh]]) { m.value.copy(TOUV).multiply(pVP).multiply(hero0[k]).multiply(mvT.copy(hero[k]).invert()).multiply(iVP); hero0[k].copy(hero[k]); }
    const he = hero.head.elements, hs = Math.hypot(he[4], he[5], he[6]) || 1;
    T.uHead.value.set(he[12], he[13], he[14], 1 / (0.42 * hs)); T.uEars.value.set(he[4], he[5], he[6]).multiplyScalar(0.55);
    // Płaszczyzna w połowie kręgosłupa: po jednej stronie piksele idą za zadkiem, po drugiej za klatką piersiową.
    mvB.setFromMatrixPosition(hero.rump); const ax = mvA.clone().sub(mvB), al = ax.length() || 1; ax.divideScalar(al * hs); mvB.add(mvA).multiplyScalar(0.5);
    T.uMid.value.set(ax.x, ax.y, ax.z, -ax.dot(mvB));
    { const e = T.uRP.value.elements; T.uB.value.set(e[8], e[9], e[10], e[11]).multiplyScalar(2); }
    const up = S.ow / S.w;
    T.uK.value.set(S.preset.taa, up > 1.05 ? 0.478 : 0.394, S.reset ? 1 : 0, Math.min(0.14, move * 2));
    pass(mTAA, cur);
    pVP.copy(VP);
    S.reset = false;

    // Poświata.
    let src = cur;
    for (let i = 0; i < rtBloom.length; i++) {
      setTex(mDown, 't', src.texture);
      mDown.uniforms.px.value.set(0.5 / rtBloom[i].width, 0.5 / rtBloom[i].height);
      mDown.uniforms.first.value = i === 0 ? 1 : 0;
      pass(mDown, rtBloom[i]);
      src = rtBloom[i];
    }
    for (let i = rtBloom.length - 1; i > 1; i--) {
      setTex(mUp, 't', rtBloom[i].texture);
      mUp.uniforms.px.value.set(1 / rtBloom[i].width, 1 / rtBloom[i].height);
      mUp.uniforms.k.value = 0.62;
      pass(mUp, rtBloom[i - 1]);
    }

    updateLut();
    const F = mFinal.uniforms;
    F.uGhost.value = S.ghost > 0.02 ? S.ghost : 0;
    if (F.uGhost.value) {
      renderer.setRenderTarget(rtGhost); renderer.setClearColor(0x000000, 1); renderer.clear();
      renderer.render(shGhost, camera);
      F.tGhost.value = rtGhost.texture;
    }
    F.t.value = cur.texture; F.tBloom.value = rtBloom[1].texture; F.tBlur.value = rtBloom[0].texture; F.tShaft.value = rtShaft.texture; F.tDepth.value = depth;
    F.px.value.set(1 / S.ow, 1 / S.oh); F.spx.value.set(1 / rtShaft.width, 1 / rtShaft.height);
    F.uP.value.set(...P4); F.uFlash.value = S.flash; F.uSharp.value = S.preset.sharp; F.uSeed.value = (S.frame * 7) % 64;
    F.uShK.value.x = S.preset.shafts ? 1 : 0;
    F.uDbg.value = DBG.view ? 1 : 0;
    if (DBG.view) F.tDbg.value = { ao: rtAO.texture, shaft: rtShaft.texture, light: U.uLight.value, block: rtShB.texture }[DBG.view];
    pass(mFinal, null);
  }

  const api = {
    U, LIB, S, SH, DBG, D3D, hooks, RT, fsMat, pass, blend, u, reflMat, reflTex: null, hero,
    castStatic, castDynamic, setGhost,
    // Coś zmieniło się w nieruchomym świecie (np. pękła skrzynka): odśwież zapamiętane cienie.
    dirtyShadows() { SH.dirty = true; },
    // Cięcie kamery albo skok o wiele jednostek: nie mieszaj ze starą klatką.
    cut() { S.reset = true; },
    get final() { return mFinal && mFinal.uniforms; },
    get renderer() { return renderer; },
    get targets() { return { rtScene, rtHist, rtAO, rtShaft, rtBloom, rtRefl, rtShS, rtShD, rtShB }; },
    init(r, sc, cam) {
      renderer = r; scene = sc; camera = cam; gl = r.getContext();
      S.f11 = !!gl.getExtension('EXT_color_buffer_float') && !!THREE.RGBFormat; gl.getExtension('EXT_color_buffer_half_float');
      renderer.autoClear = false;
      renderer.info.autoReset = false;
      renderer.shadowMap.enabled = false;
      scene.matrixWorldAutoUpdate = false;
      buildPasses();
    },
    // Ustawienia poziomu grafiki (patrz GFX w game.js).
    apply(preset) {
      const first = !S.preset;
      S.preset = preset;
      if (first || S.shadow !== preset.shadow) { S.shadow = preset.shadow; initShadows(); }
      allocate();
    },
    resize() { if (S.preset) allocate(); },
    // Kompilacja z wyprzedzeniem: cienie i przebiegi pełnoekranowe.
    async compile() {
      const sc = new THREE.Scene(), g = fsGeo;
      for (const m of [mTAA, mAO, mShaft, mDown, mUp, mLut, matMinB]) sc.add(new THREE.Mesh(g, m));
      await renderer.compileAsync(sc, fsCam);
      await renderer.compileAsync(shStatic, camS);
      await renderer.compileAsync(shDynamic, camD);
      renderer.setRenderTarget(rtGhost);
      await renderer.compileAsync(shGhost, camera);
      renderer.setRenderTarget(null);
      const s2 = new THREE.Scene();
      s2.add(new THREE.Mesh(g, mFinal));
      await renderer.compileAsync(s2, fsCam);
    },
    render,
  };
  return api;
})();
