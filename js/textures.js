'use strict';
// Tekstury tworzone przez kartę graficzną przy starcie (bez plików graficznych): bezszwowe kafle
// ziemi, skały, drewna, kory, piasku i trawnika, szum do wiatru i chmur, fale oraz siatka świateł na dnie.
G.textures = (() => {
  const U = G.gfx.U;
  const LAYER = { clay: 0, dirt: 1, rock: 2, wood: 3, bark: 4, sand: 5, grass: 6, metal: 7, leaves: 8 };

  const NOISE = `
    varying vec2 vUv;
    uvec2 pcg(uvec2 v) {
      v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
      v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v;
    }
    vec2 h2(vec2 p) { return vec2(pcg(uvec2(ivec2(p) + 4096))) / 4294967295.0; }
    // Szum gradientowy powtarzający się co „per” komórek.
    float gn(vec2 p, vec2 per, float seed) {
      vec2 i = floor(p), f = fract(p), w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      vec4 d;
      for (int k = 0; k < 4; k++) {
        vec2 o = vec2(k & 1, k >> 1);
        float a = h2(mod(i + o, per) + seed * 31.0).x * 6.2832;
        d[k] = dot(vec2(cos(a), sin(a)), f - o);
      }
      return mix(mix(d.x, d.y, w.x), mix(d.z, d.w, w.x), w.y) * 1.5;
    }
    float fbm(vec2 uv, vec2 per, int oct, float seed) {
      float s = 0.0, a = 0.5;
      for (int i = 0; i < oct; i++) { s += a * gn(uv * per, per, seed + float(i)); per *= 2.0; a *= 0.5; }
      return s;
    }
    // Komórki: x = odległość do najbliższego punktu, y = do drugiego, zw = losowe liczby komórki.
    vec4 cells(vec2 uv, vec2 per, float seed, float jit) {
      vec2 p = uv * per, i = floor(p), f = fract(p), id = vec2(0.0);
      float a = 9.0, b = 9.0;
      for (int k = 0; k < 9; k++) {
        vec2 g = vec2(k % 3, k / 3) - 1.0, h = h2(mod(i + g, per) + seed * 17.0);
        vec2 r = g + mix(vec2(0.5), h, jit) - f;
        float d = dot(r, r);
        if (d < a) { b = a; a = d; id = h; } else if (d < b) b = d;
      }
      return vec4(sqrt(a), sqrt(b), id);
    }
    vec2 warp(vec2 uv, float per, float k, float seed) { return uv + k * vec2(fbm(uv, vec2(per), 2, seed), fbm(uv, vec2(per), 2, seed + 9.0)); }
  `;

  // Każdy przepis zwraca: x = wysokość (do normalnych i zagłębień), y = zmiana jasności koloru.
  const RECIPES = {
    clay: `
      float a = fbm(uv, vec2(4.0), 3, 1.0), b = fbm(uv, vec2(22.0), 3, 5.0);
      vec4 c = cells(warp(uv, 4.0, 0.03, 3.0), vec2(6.0), 2.0, 0.9);
      float dent = smoothstep(0.55, 0.1, c.x) * step(0.45, c.z);
      return vec2(a * 0.5 + b * 0.16 - dent * 0.16, a * 0.22 + b * 0.18 - dent * 0.06);`,
    dirt: `
      vec2 q = warp(uv, 5.0, 0.03, 4.0);
      float a = fbm(uv, vec2(5.0), 5, 1.0), fine = fbm(uv, vec2(28.0), 3, 8.0);
      vec4 s = cells(q, vec2(8.0), 3.0, 0.8), t = cells(q, vec2(19.0), 6.0, 0.9);
      float rs = mix(0.18, 0.46, s.z), rt = mix(0.12, 0.42, t.z);
      float big = sqrt(max(1.0 - (s.x * s.x) / (rs * rs), 0.0)) * step(0.52, s.w);
      float sm = sqrt(max(1.0 - (t.x * t.x) / (rt * rt), 0.0)) * step(0.45, t.w);
      float rim = smoothstep(rs * 1.35, rs, s.x) * step(0.52, s.w) * (1.0 - step(0.01, big));
      float h = a * 0.42 + fine * 0.18 + big * 0.42 + sm * 0.17 - rim * 0.12;
      float al = a * 0.34 + fine * 0.28 + big * (0.16 + 0.34 * (s.z - 0.35)) + sm * (0.1 + 0.4 * (t.z - 0.4)) - rim * 0.2;
      return vec2(h, al);`,
    rock: `
      vec2 q = warp(uv, 4.0, 0.07, 2.0);
      vec4 c = cells(q, vec2(3.0, 4.0), 1.0, 0.95), d = cells(warp(uv, 6.0, 0.04, 7.0), vec2(8.0, 10.0), 5.0, 0.95);
      float crack = smoothstep(0.07, 0.0, c.y - c.x), crack2 = smoothstep(0.06, 0.0, d.y - d.x) * 0.5;
      float plate = c.z * 0.34 + d.z * 0.13;
      float a = fbm(uv, vec2(5.0), 5, 3.0), fine = fbm(uv, vec2(30.0), 3, 6.0);
      float strata = sin((uv.y * 7.0 + 0.35 * fbm(uv, vec2(3.0, 3.0), 3, 12.0) * 2.0) * 6.2832) * 0.05;
      float edge = smoothstep(0.2, 0.05, c.y - c.x) * (1.0 - crack);
      return vec2(plate + a * 0.36 + fine * 0.09 + strata - crack * 0.36 - crack2 * 0.16, a * 0.36 + fine * 0.22 + (c.z - 0.5) * 0.2 + (d.z - 0.5) * 0.12 + edge * 0.16 - crack * 0.42 - crack2 * 0.22 + strata);`,
    wood: `
      float w = fbm(uv, vec2(2.0, 5.0), 3, 2.0) * 0.12;
      float ring = sin((uv.y * 9.0 + w * 9.0 + fbm(uv, vec2(1.0, 3.0), 2, 7.0) * 1.6) * 6.2832);
      float grain = fbm(vec2(uv.x, uv.y + w * 0.4), vec2(4.0, 56.0), 3, 4.0), pores = fbm(uv, vec2(10.0, 96.0), 2, 9.0);
      return vec2(ring * 0.07 + grain * 0.28 + pores * 0.12, ring * 0.12 + grain * 0.42 + pores * 0.22);`,
    bark: `
      // Długie, pionowe listwy: bruzdy biegną tam, gdzie rozciągnięty szum przechodzi przez zero.
      vec2 q = uv + vec2(0.045, 0.02) * fbm(uv, vec2(3.0, 2.0), 3, 5.0);
      float n1 = abs(gn(q * vec2(11.0, 2.0), vec2(11.0, 2.0), 3.0)), n2 = abs(gn(q * vec2(24.0, 5.0), vec2(24.0, 5.0), 7.0)), n3 = abs(gn(q * vec2(7.0, 10.0), vec2(7.0, 10.0), 9.0));
      float g1 = smoothstep(0.2, 0.0, n1), g2 = smoothstep(0.14, 0.0, n2) * 0.6, g3 = smoothstep(0.045, 0.0, n3) * smoothstep(0.1, 0.3, n1);
      float a = fbm(uv, vec2(7.0, 3.0), 3, 2.0), f = fbm(uv, vec2(52.0, 9.0), 3, 8.0);
      return vec2(0.12 + min(n1, 0.45) * 0.55 - g1 * 0.4 - g2 * 0.2 - g3 * 0.16 + a * 0.18 + f * 0.17, a * 0.26 + f * 0.34 + min(n1, 0.4) * 0.3 - g1 * 0.4 - g2 * 0.2 - g3 * 0.14);`,
    sand: `
      vec2 q = warp(uv, 3.0, 0.06, 1.0);
      float rip = sin((q.y * 11.0 + fbm(uv, vec2(3.0), 3, 5.0) * 1.7) * 6.2832);
      vec4 s = cells(uv, vec2(14.0), 3.0, 0.9);
      float rs = mix(0.1, 0.36, s.z), st = sqrt(max(1.0 - (s.x * s.x) / (rs * rs), 0.0)) * step(0.8, s.w);
      float fine = fbm(uv, vec2(48.0), 2, 4.0);
      return vec2(rip * 0.1 + fbm(uv, vec2(5.0), 3, 2.0) * 0.4 + fine * 0.1 + st * 0.3, rip * 0.07 + fine * 0.3 + st * (s.z - 0.45) * 0.9);`,
    // Trawnik widziany z góry: warstwy krótkich źdźbeł w różnych kierunkach.
    grass: `
      float h = 0.0, al = 0.0;
      for (int L = 0; L < 3; L++) {
        vec2 per = vec2(26.0 + float(L) * 9.0), p = uv * per, i = floor(p), f = fract(p);
        for (int k = 0; k < 9; k++) {
          vec2 g = vec2(k % 3, k / 3) - 1.0, r = h2(mod(i + g, per) + float(L) * 71.0);
          float an = r.x * 6.2832; vec2 d = f - g - r.yx * 0.8, ax = vec2(cos(an), sin(an));
          float al2 = dot(d, ax), ac = dot(d, vec2(-ax.y, ax.x)) + al2 * al2 * 0.3;
          float m = smoothstep(0.17, 0.04, abs(ac)) * smoothstep(0.95, 0.35, abs(al2));
          float v = m * (0.3 + 0.35 * float(L) + 0.3 * r.y);
          if (v > h) { h = v; al = (r.y - 0.5) * 0.55 + al2 * 0.32; }
        }
      }
      return vec2(h * 0.8, al * 0.6 + (h - 0.62) * 0.75 + fbm(uv, vec2(5.0), 3, 2.0) * 0.18);`,
    metal: `
      vec4 c = cells(warp(uv, 5.0, 0.03, 2.0), vec2(8.0), 4.0, 0.85);
      return vec2(c.x * c.x * 0.75 + fbm(uv, vec2(24.0), 2, 6.0) * 0.04, (c.x - 0.4) * 0.12);`,
    // Listowie: trzy warstwy spiczastych liści z nerwem, ułożonych jak dachówki (korony w oddali, krzaki, mech).
    leaves: `
      float h = 0.0, al = -0.35;
      for (int L = 0; L < 3; L++) {
        vec2 per = vec2(8.0 + float(L) * 3.0), p = uv * per, i = floor(p), f = fract(p);
        for (int k = 0; k < 9; k++) {
          vec2 g = vec2(k % 3, k / 3) - 1.0, r = h2(mod(i + g, per) + float(L) * 71.0), r2 = h2(mod(i + g, per) + float(L) * 37.0 + 211.0);
          float an = r.x * 6.2832; vec2 d = f - g - r2, ax = vec2(cos(an), sin(an));
          float u = dot(d, ax) / 0.62, v = dot(d, vec2(-ax.y, ax.x)) / 0.36, e = abs(v) / max(1.0 - u * u, 0.02);
          float m = smoothstep(1.0, 0.86, e) * step(abs(u), 1.0);
          float z = m * (0.24 + 0.24 * float(L) + 0.2 * r.y + 0.12 * (1.0 - v * v) - 0.1 * u);
          if (z > h) { h = z; al = (r.y - 0.5) * 0.42 + smoothstep(0.12, 0.0, abs(v)) * 0.1 - u * 0.08; }
        }
      }
      return vec2(h * 0.95, al * 0.8 + (h - 0.6) * 0.6);`,
  };

  const NOISE_FS = `${NOISE}
    void main() {
      vec2 uv = vUv;
      float r = fbm(uv, vec2(4.0), 5, 1.0) * 0.82 + 0.5, g = fbm(uv, vec2(7.0), 5, 21.0) * 0.82 + 0.5;
      float b = 1.0 - (cells(uv, vec2(5.0), 1.0, 1.0).x * 0.55 + cells(uv, vec2(11.0), 2.0, 1.0).x * 0.3 + cells(uv, vec2(23.0), 3.0, 1.0).x * 0.2);
      gl_FragColor = vec4(r, g, b, h2(floor(gl_FragCoord.xy)).x);
    }`;
  // Fale: suma sinusoid o całkowitych częstotliwościach (bezszwowe), rg = duże, ba = drobne.
  const WAVES_FS = `${NOISE}
    vec2 band(vec2 uv, float k0, float k1, float seed, int n) {
      vec2 d = vec2(0.0);
      for (int i = 0; i < n; i++) {
        vec2 r = h2(vec2(float(i), seed)), r2 = h2(vec2(float(i) + 50.0, seed));
        float a = (r.x - 0.5) * 4.4 + 0.5, k = mix(k0, k1, pow(float(i) / float(n), 1.2));
        vec2 kv = floor(vec2(cos(a), sin(a)) * k + 0.5);
        float kl = max(length(kv), 1.0), ph = dot(kv, uv) * 6.2832 + r2.x * 6.2832, s = sin(ph) * 0.5 + 0.5;
        d += kv / kl * cos(ph) * pow(s, 0.8) * pow(k0 / kl, 0.55);
      }
      return d;
    }
    void main() {
      vec2 w = vUv + 0.012 * vec2(fbm(vUv, vec2(4.0), 2, 3.0), fbm(vUv, vec2(4.0), 2, 8.0));
      vec2 a = band(w, 2.0, 9.0, 1.0, 18) * 0.16, b = band(w, 9.0, 30.0, 2.0, 26) * 0.13;
      gl_FragColor = vec4(clamp(vec4(a, b) * 0.5 + 0.5, 0.0, 1.0));
    }`;
  // r = świetlna siatka na dnie, g = koronka piany, b = bąbelki, a = punkty iskier.
  const WATER_FS = `${NOISE}
    void main() {
      vec2 uv = vUv, q = warp(uv, 4.0, 0.06, 2.0);
      vec4 c = cells(q, vec2(5.0), 3.0, 0.95), f1 = cells(warp(uv, 6.0, 0.05, 6.0), vec2(7.0), 5.0, 0.95), f2 = cells(warp(uv, 9.0, 0.035, 8.0), vec2(17.0), 7.0, 0.95);
      float web = pow(1.0 - smoothstep(0.0, 0.42, c.y - c.x), 2.2) * (0.75 + 0.5 * fbm(uv, vec2(6.0), 2, 4.0));
      // Piana: zaokrąglone oczka dwóch wielkości, grubsze węzły, nitki rwące się tam, gdzie oczka są blisko siebie, i drobne bąbelki.
      float d = fbm(uv, vec2(4.0), 3, 11.0);
      float l1 = smoothstep(0.34, 0.0, f1.y - f1.x) * smoothstep(0.30, 0.62, f1.x + d * 0.3), l2 = smoothstep(0.36, 0.0, f2.y - f2.x) * smoothstep(0.32, 0.62, f2.x + d * 0.3);
      float lace = clamp((l1 + l2 * 0.75) * (0.7 + 0.45 * smoothstep(0.25, 0.55, cells(uv, vec2(40.0), 9.0, 0.95).x)), 0.0, 1.0);
      vec4 s = cells(uv, vec2(24.0), 9.0, 0.9);
      gl_FragColor = vec4(web, lace, 1.0 - smoothstep(0.0, 0.5, f2.x), smoothstep(0.3, 0.0, s.x) * step(0.55, s.z));
    }`;

  function texRT(size, o = {}) {
    return new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      generateMipmaps: true, anisotropy: 4, ...o });
  }

  function init(renderer) {
    const { pass, fsMat, RT, u } = G.gfx;
    const SIZE = 512, names = Object.keys(LAYER);
    const tmp = RT(SIZE, SIZE, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const arr = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, names.length, { depthBuffer: false });
    // Tablica tekstur gubi opcje z konstruktora, więc zawijanie i filtry ustawiamy ręcznie.
    Object.assign(arr.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 2 });
    // Normalne liczymy z gotowej mapy wysokości (jedno proste przejście wspólne dla wszystkich przepisów).
    const pack = fsMat({ t: u(tmp.texture), k: u(1) }, `
      uniform sampler2D t; uniform float k; varying vec2 vUv;
      float H(ivec2 p) { return texelFetch(t, (p + ${SIZE}) % ${SIZE}, 0).r; }
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec2 c = texelFetch(t, p, 0).rg;
        vec2 d = vec2(H(p - ivec2(1, 0)) - H(p + ivec2(1, 0)), H(p - ivec2(0, 1)) - H(p + ivec2(0, 1))) * k * 14.0;
        vec3 n = normalize(vec3(d, 1.0));
        gl_FragColor = clamp(vec4(c.g + 0.5, n.xy * 0.5 + 0.5, c.r * 0.6 + 0.42), 0.0, 1.0);
      }`);
    const K = { clay: 0.8, dirt: 1.0, rock: 1.2, wood: 0.9, bark: 1.2, sand: 0.9, grass: 0.7, metal: 0.9, leaves: 0.6 };
    names.forEach((n, i) => {
      const m = fsMat({}, `${NOISE} vec2 recipe(vec2 uv) { ${RECIPES[n]} } void main() { gl_FragColor = vec4(recipe(vUv), 0.0, 1.0); }`);
      pass(m, tmp);
      pack.uniforms.k.value = K[n];
      arr.texture.generateMipmaps = i === names.length - 1; // mipmapy raz, po ostatniej warstwie
      pass(pack, arr, i);
      m.dispose();
    });
    pack.dispose();
    tmp.dispose();
    const one = (fs, size, o) => { const t = texRT(size, o), m = fsMat({}, fs); pass(m, t); m.dispose(); return t.texture; };
    U.uDetail.value = arr.texture;
    U.uNoise.value = one(NOISE_FS, 256);
    U.uWaves.value = one(WAVES_FS, 512);
    U.uWaterTex.value = one(WATER_FS, 512);
    renderer.setRenderTarget(null);
  }

  return { LAYER, init };
})();
