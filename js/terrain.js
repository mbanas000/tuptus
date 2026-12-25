'use strict';
// Teren: wyspy z przekrojem ziemi (darń, warstwy gleby, wystające kamienie i korzenie), ciosane skały
// oraz mapa podłoża widziana z góry: wysokość, długość trawy, wydeptane ścieżki i cienie kontaktowe.
G.terrain = (() => {
  const TAU = Math.PI * 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- Szum (procesor): wygładzone wartości losowe 3D ----------
  function hash3(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y = 0, z = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const L = (a, b, t) => a + (b - a) * t, c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  const fbm = (x, y = 0, z = 0, oct = 3) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; } return s / n; };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------- Obrys wyspy: zaokrąglony prostokąt albo koło (punkty przeciwnie do wskazówek zegara, z góry) ----------
  function ringBox(x, z, w, d, rc, step) {
    const pts = [], hw = w / 2, hd = d / 2, ix = hw - rc, iz = hd - rc;
    const push = (px, pz, nx, nz) => pts.push({ x: x + px, z: z + pz, nx, nz });
    const line = (ax, az, bx, bz, nx, nz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) push(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, nx, nz); };
    const arc = (cx, cz, a0) => { const n = Math.max(3, Math.round((rc * Math.PI) / 2 / (step * 0.6))); for (let i = 0; i < n; i++) { const a = a0 - ((i / n) * Math.PI) / 2; push(cx + Math.cos(a) * rc, cz + Math.sin(a) * rc, Math.cos(a), Math.sin(a)); } };
    line(-ix, hd, ix, hd, 0, 1); arc(ix, iz, Math.PI / 2);
    line(hw, iz, hw, -iz, 1, 0); arc(ix, -iz, 0);
    line(ix, -hd, -ix, -hd, 0, -1); arc(-ix, -iz, -Math.PI / 2);
    line(-hw, -iz, -hw, iz, -1, 0); arc(-ix, iz, Math.PI);
    return pts;
  }
  function ringCircle(x, z, r, step) {
    const n = Math.max(12, Math.round((TAU * r) / step)), pts = [];
    for (let i = 0; i < n; i++) { const a = -(i / n) * TAU; pts.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) }); }
    return pts;
  }

  // Skóra z pierścieni: levels[j] = { y, r (odsunięcie), c (kolor), ao, tex, rough, det, amp (nierówność), up }.
  const _c = new THREE.Color();
  function skin(pts, levels, seed, opt = {}) {
    const n = pts.length, m = levels.length, L = G.textures.LAYER;
    const pos = new Float32Array(n * m * 3), nor = new Float32Array(n * m * 3), col = new Float32Array(n * m * 4), mat = new Float32Array(n * m * 4), uv = new Float32Array(n * m * 2);
    const at = (i, j) => (((i % n) + n) % n) + j * n;
    for (let j = 0; j < m; j++) {
      const lv = levels[j];
      for (let i = 0; i < n; i++) {
        const p = pts[i], k = at(i, j);
        const nx3 = p.x * 0.9 + seed, nz3 = p.z * 0.9;
        const big = fbm(nx3, lv.y * 0.8, nz3, 2) - 0.5, fine = noise(p.x * 3.1 + seed, lv.y * 3.3, p.z * 3.1) - 0.5;
        const r = lv.r + (lv.amp || 0) * (big * 2 + fine * 0.7);
        pos[k * 3] = p.x + p.nx * r; pos[k * 3 + 2] = p.z + p.nz * r;
        pos[k * 3 + 1] = lv.y + (lv.ay || 0) * (noise(p.x * 1.3 + 40, 0, p.z * 1.3 + seed) - 0.5) * 2;
        _c.set(lv.c).multiplyScalar(1 + (noise(p.x * 0.8 + 9, lv.y * 5, p.z * 0.8) - 0.5) * 0.34);
        col[k * 4] = Math.sqrt(_c.r); col[k * 4 + 1] = Math.sqrt(_c.g); col[k * 4 + 2] = Math.sqrt(_c.b);
        col[k * 4 + 3] = lv.ao ?? 1;
        mat[k * 4] = L[lv.tex || 'dirt'] / 255; mat[k * 4 + 1] = (lv.det ?? 1) / 2; mat[k * 4 + 2] = lv.rough ?? 0.92; mat[k * 4 + 3] = 0;
        uv[k * 2] = -1000;
      }
    }
    const a = V(), b = V(), c = V();
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = at(i, j);
      a.fromArray(pos, at(i + 1, j) * 3).sub(c.fromArray(pos, at(i - 1, j) * 3));
      b.fromArray(pos, at(i, Math.min(m - 1, j + 1)) * 3).sub(c.fromArray(pos, at(i, Math.max(0, j - 1)) * 3));
      b.cross(a).normalize();
      if (levels[j].up) b.lerp(c.set(0, 1, 0), levels[j].up).normalize();
      b.toArray(nor, k * 3);
    }
    // Na granicy dwóch tekstur pierścień jest podwójny, żeby numer tekstury był stały w każdym trójkącie.
    const rings = [];
    for (let j = 0; j < m; j++) {
      if (j > 0 && levels[j].tex !== levels[j - 1].tex) rings.push({ j, m: j - 1 });
      rings.push({ j, m: j });
    }
    const R = rings.length, cap = opt.cap ? 1 : 0, N = n * R + cap;
    const out = { position: new Float32Array(N * 3), normal: new Float32Array(N * 3), aCol: new Float32Array(N * 4), aMat: new Float32Array(N * 4), aUv: new Float32Array(N * 2), index: [] };
    rings.forEach((r, q) => {
      const s = r.j * n, d = q * n;
      out.position.set(pos.subarray(s * 3, (s + n) * 3), d * 3); out.normal.set(nor.subarray(s * 3, (s + n) * 3), d * 3);
      out.aCol.set(col.subarray(s * 4, (s + n) * 4), d * 4); out.aMat.set(mat.subarray(r.m * n * 4, (r.m * n + n) * 4), d * 4);
      out.aUv.set(uv.subarray(s * 2, (s + n) * 2), d * 2);
      if (q === R - 1 || rings[q + 1].j === r.j) return;
      for (let i = 0; i < n; i++) { const i1 = (i + 1) % n, p0 = d + i, p1 = d + i1, q0 = d + n + i, q1 = d + n + i1; out.index.push(p0, q0, p1, p1, q0, q1); }
    });
    // Pokrywa: wachlarz od środka pierwszego pierścienia.
    if (cap) {
      const o = N - 1;
      out.position.set([opt.cap.x, levels[0].y, opt.cap.z], o * 3); out.normal.set([0, 1, 0], o * 3);
      out.aCol.set(col.subarray(0, 4), o * 4); out.aMat.set(mat.subarray(0, 4), o * 4); out.aUv.set([-1000, 0], o * 2);
      for (let i = 0; i < n; i++) out.index.push(i, (i + 1) % n, o);
    }
    return out;
  }

  // ---------- Ciosane kamienie: kula ścięta losowymi płaszczyznami ----------
  const rockCache = {};
  function rockGeo(variant, detail = 3) {
    const key = `${variant}|${detail}`;
    if (rockCache[key]) return rockCache[key];
    const rnd = G.u.rng(variant * 97 + 13);
    let g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = ADDONS.mergeVertices(g, 1e-4);
    const planes = [];
    for (let i = 0; i < 15; i++) {
      const y = rnd.range(-0.8, 1), a = rnd() * TAU, s = Math.sqrt(1 - Math.min(1, y * y));
      planes.push([V(Math.cos(a) * s, y, Math.sin(a) * s), rnd.range(0.58, 0.88)]);
    }
    planes.push([V(rnd.range(-0.2, 0.2), 1, rnd.range(-0.2, 0.2)).normalize(), 0.66]);
    const pos = g.attributes.position, p = V();
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      for (const [n, d] of planes) { const k = p.dot(n) - d; if (k > 0) p.addScaledVector(n, -k * 0.94); }
      p.multiplyScalar(1 + (fbm(p.x * 2.6 + variant, p.y * 2.6, p.z * 2.6, 2) - 0.5) * 0.1);
      pos.setXYZ(i, p.x, p.y, p.z);
      // Jaśniejszy wierzch (kurz, słońce), ciemniejszy spód.
      const v = 0.8 + 0.28 * smooth(-0.5, 0.7, p.y);
      col.set([v, v, v], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return (rockCache[key] = g);
  }
  function stone(B, x, y, z, s, o = {}) {
    const c = o.color ?? G.u.pick([0xa39c92, 0x938c85, 0xb0a89b, 0x8d8a88]);
    const big = s * (o.sx ?? 1);
    const lod = B.far ? (big > 0.95 ? 2 : big > 0.3 ? 1 : 0) : Math.max(1, (big > 0.8 ? 5 : big > 0.42 ? 3 : big > 0.2 ? 2 : 1) - (o.far ? 2 : 0));
    B.add(rockGeo(o.variant ?? Math.floor(Math.random() * 6), lod), c, x, y, z, s * (o.sx ?? 1), s * (o.sy ?? 0.8), s * (o.sz ?? 0.95),
      o.rx ?? (Math.random() - 0.5) * 0.5, o.ry ?? Math.random() * TAU, (Math.random() - 0.5) * 0.4, { tex: 'rock', det: o.det ?? 0.8, rough: 0.8, noGround: true, ao: o.ao ?? 1, exact: true });
  }

  // ---------- Kolory przekroju ----------
  const SOIL = { humus: 0x6b472d, dark: 0x6e4a2d, mid: 0x93683f, light: 0xb28655, clay: 0xa57a50, wet: 0x6f5a48, sand: 0xbfa67c };
  const GRASS_C = 0x6ea63a;

  // Poziomy ściany od darni po dno.
  function wallLevels(top, bottom, seed, o) {
    const lv = [], H = top + 0.05;
    const cliff = o.cliff;
    lv.push({ y: top - 0.3, r: 0.02, c: SOIL.humus, ao: 0.6, amp: 0.03, tex: 'dirt' });
    lv.push({ y: top - 0.37, r: -0.07, c: SOIL.humus, ao: 0.56, amp: 0.05, tex: 'dirt' });
    const steps = Math.max(2, Math.round((top - 0.45) / (o.lv ?? 0.36)));
    for (let i = 0; i <= steps; i++) {
      const y = top - 0.5 - ((top - 0.5 - 0.1) * i) / steps, k = i / steps;
      const band = noise(y * 2.3 + seed * 0.37, seed);
      const c = cliff ? (band > 0.55 ? 0xa39a8e : band > 0.35 ? 0x8f877e : 0x7c756f) : k < 0.12 ? SOIL.dark : band > 0.62 ? SOIL.light : band > 0.38 ? SOIL.mid : SOIL.clay;
      lv.push({ y, r: -0.05 + 0.09 * k + (band - 0.5) * 0.14, c, ao: 0.66 + 0.34 * smooth(0.45, 1.2, top - y), amp: cliff ? 0.16 : 0.085, ay: 0.035, tex: cliff ? 'rock' : k > 0.86 ? 'rock' : 'dirt', det: 1.1 });
    }
    lv.push({ y: -0.12, r: 0.07, c: SOIL.wet, ao: 0.9, amp: 0.07, tex: 'rock' });
    if (bottom < -0.5) {
      lv.push({ y: -0.5, r: 0.16, c: SOIL.wet, ao: 0.8, amp: 0.1, tex: 'rock' });
      lv.push({ y: -1.1, r: 0.55, c: SOIL.sand, ao: 0.8, amp: 0.16, tex: 'sand' });
      lv.push({ y: Math.min(bottom, -3.2), r: 2.8, c: SOIL.sand, ao: 0.8, amp: 0.3, tex: 'sand' });
    }
    return lv;
  }

  // Darń: płaski wierzch i miękko zaokrąglony brzeg.
  function turf(B, pts, cx, cz, top, seed, dyn) {
    const g = { c: GRASS_C, tex: 'grass', det: 0.8, rough: 0.95 };
    B.raw(dyn ? 'solid' : 'ground', cx, skin(pts, [
      { ...g, y: top, r: -0.5, up: 1 }, { ...g, y: top - 0.004, r: -0.16, up: 0.85 }, { ...g, y: top - 0.05, r: 0.0, up: 0.3 },
      { ...g, y: top - 0.14, r: 0.07, amp: 0.025 }, { ...g, y: top - 0.25, r: 0.07, amp: 0.04, ao: 0.75 }, { ...g, y: top - 0.33, r: 0.0, amp: 0.05, ao: 0.45 },
    ], seed, { cap: { x: cx, z: cz } }));
  }
  // Wyspa: pts = obrys, cap = środek. dyn: ruchoma platforma (spód widoczny, bez mapy podłoża).
  function land(B, pts, cx, cz, top, bottom, o = {}) {
    const seed = o.seed ?? Math.floor(Math.abs(cx * 31 + cz * 17 + top * 7)) % 997;
    const rnd = G.u.rng(seed + 5);
    turf(B, pts, cx, cz, top, seed, o.dyn);
    if (o.dyn) {
      const h = top - bottom;
      B.raw('solid', cx, skin(pts, [
        { y: top - 0.27, r: 0.01, c: SOIL.humus, ao: 0.45, amp: 0.02 }, { y: top - h * 0.55, r: -0.06, c: SOIL.dark, ao: 0.7, amp: 0.06 },
        { y: top - h * 0.8, r: -0.2, c: SOIL.mid, amp: 0.07 }, { y: bottom - 0.05, r: -0.55, c: SOIL.mid, amp: 0.08 }, { y: bottom - 0.14, r: -Math.min(1.05, o.minR ?? 1), c: SOIL.dark, amp: 0.05 }], seed));
      return;
    }
    B.raw('solid', cx, skin(pts, wallLevels(top, bottom, seed, o), seed));
    // Wystające kamienie w ścianie i przy linii wody.
    const n = pts.length;
    const per = o.stones ?? 0.11;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (top > 1.0 && rnd() < per * Math.min(2.2, top * 0.7)) {
        const s = rnd.range(0.09, 0.22), y = rnd.range(0.2, Math.max(0.25, top - 0.62));
        stone(B, p.x + p.nx * -0.03, y, p.z + p.nz * -0.03, s, { variant: Math.floor(rnd() * 6), ry: rnd() * TAU, ao: 0.85 });
      }
      if (rnd() < 0.3 && bottom < -0.5) {
        const s = rnd.range(0.1, 0.27);
        stone(B, p.x + p.nx * rnd.range(0, 0.13), rnd.range(-0.2, 0.05), p.z + p.nz * rnd.range(0, 0.13), s, { variant: Math.floor(rnd() * 6), ry: rnd() * TAU, color: rnd.pick([0x8b857e, 0x7a756f, 0x9a9288]), far: true });
      }
      // Korzonki zwisające spod darni.
      if (!o.cliff && rnd() < 0.16) {
        const len = rnd.range(0.16, 0.42), lean = rnd.range(-0.5, 0.5);
        B.taper(0x6b4a30, p.x + p.nx * 0.03 - p.nz * lean * len * 0.5, top - 0.36 - len * 0.45, p.z + p.nz * 0.03 + p.nx * lean * len * 0.5, 0.022, 0.006, len, p.nz * 0.15 + p.nx * lean, 0, -p.nx * 0.15 + p.nz * lean,
          { seg: 5, tex: 'bark', det: 0.4, noGround: true, ao: 0.7 });
      }
    }
  }

  // ---------- Mapa podłoża ----------
  const GM = { x0: -9, z0: -9.5, sx: 134, sz: 19, res: 8 };
  const areas = [], paths = [], soils = [], contacts = [], edges = [], islets = [];
  let data = null, GW = 0, GH = 0;
  const box = (x, z, w, d, top) => areas.push({ t: 'b', x, z, hw: w / 2, hd: d / 2, top });
  const circ = (x, z, r, top) => areas.push({ t: 'c', x, z, r, top });
  function build() {
    GW = GM.sx * GM.res; GH = GM.sz * GM.res;
    data = new Uint8Array(GW * GH * 4);
    const segs = [];
    for (const p of paths) for (let i = 0; i < p.pts.length - 1; i++) segs.push([p.pts[i][0], p.pts[i][1], p.pts[i + 1][0], p.pts[i + 1][1], p.w, p.y]);
    for (let j = 0; j < GH; j++) {
      const z = GM.z0 + (j + 0.5) / GM.res;
      for (let i = 0; i < GW; i++) {
        const x = GM.x0 + (i + 0.5) / GM.res, o = (j * GW + i) * 4;
        let top = 0;
        for (const a of areas) {
          if (a.top <= top) continue;
          if (a.t === 'b' ? Math.abs(x - a.x) <= a.hw && Math.abs(z - a.z) <= a.hd : (x - a.x) ** 2 + (z - a.z) ** 2 <= a.r * a.r) top = a.top;
        }
        if (top <= 0) { data[o + 3] = 255; continue; }
        const wob = fbm(x * 0.9 + 3, 0, z * 0.9, 3) - 0.5;
        let dirt = 0, ao = 1, grow = 0;
        for (const a of areas) {
          if (a.top <= top + 0.3) continue;
          const d = a.t === 'b' ? Math.max(Math.abs(x - a.x) - a.hw, Math.abs(z - a.z) - a.hd) : Math.hypot(x - a.x, z - a.z) - a.r;
          if (d > 1) continue;
          ao = Math.min(ao, 1 - 0.5 * (1 - smooth(0, 0.8, d))); grow = Math.max(grow, 0.35 * (1 - smooth(0.1, 0.6, d)));
        }
        for (const s of segs) {
          if (Math.abs(s[5] - top) > 0.3) continue;
          const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz)));
          const d = Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) + wob * 1.1;
          dirt = Math.max(dirt, 1 - smooth(s[4] * 0.45, s[4] * 1.15, d));
        }
        for (const s of soils) if (Math.abs(s.y - top) < 0.3) { const d = Math.max(Math.abs(x - s.x) - s.hw, Math.abs(z - s.z) - s.hd) + wob * 0.3; dirt = Math.max(dirt, 1 - smooth(-0.05, 0.3, d)); }
        for (const c of contacts) {
          if (Math.abs(c.y - top) > 0.3 || Math.abs(x - c.x) > c.r * 2.4 || Math.abs(z - c.z) > c.r * 2.4) continue;
          const d = Math.hypot(x - c.x, z - c.z) / c.r;
          ao = Math.min(ao, 1 - c.k * (1 - smooth(0.55, 1.9, d)));
          if (c.grow) grow = Math.max(grow, c.grow * (1 - smooth(0.9, 1.7, d)));
        }
        const len = (0.55 + 0.75 * (fbm(x * 0.35 + 20, 0, z * 0.35 + 5, 3) - 0.3) + grow) * (1 - smooth(0.12, 0.62, dirt));
        data[o] = Math.round((top / 12) * 255);
        data[o + 1] = Math.round(Math.max(0, Math.min(1, len)) * 255);
        data[o + 2] = Math.round(dirt * 255);
        data[o + 3] = Math.round(ao * 255);
      }
    }
    const tex = new THREE.DataTexture(data, GW, GH, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    G.gfx.U.uGround.value = tex;
    G.gfx.U.uGroundBox.value.set(GM.x0, GM.z0, 1 / GM.sx, 1 / GM.sz);
  }
  // Odczyt mapy (dla rozsiewania roślin): { top, len, dirt }.
  function at(x, z) {
    const i = Math.floor((x - GM.x0) * GM.res), j = Math.floor((z - GM.z0) * GM.res);
    if (!data || i < 0 || j < 0 || i >= GW || j >= GH) return null;
    const o = (j * GW + i) * 4;
    return { top: (data[o] / 255) * 12, len: data[o + 1] / 255, dirt: data[o + 2] / 255 };
  }

  return { noise, fbm, smooth, ringBox, ringCircle, skin, turf, land, stone, rockGeo, SOIL, areas, edges, islets, box, circ, build, at, GM,
    path: (pts, w, y) => paths.push({ pts, w, y }),
    soil: (x, z, w, d, y) => soils.push({ x, z, hw: w / 2, hd: d / 2, y }),
    // Cień kontaktowy pod rekwizytem; grow > 0: przy podstawie rośnie dłuższa trawa.
    contact: (x, y, z, r, k = 0.5, grow = 0) => contacts.push({ x, y, z, r, k, grow }) };
})();
