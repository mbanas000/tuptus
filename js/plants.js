'use strict';
// Rośliny: drzewa i krzaki z setek liści, kwiaty z płatkami, paprocie, koniczyny, mech, grzyby, trzciny i lilie.
// Korony mają „kuliste” normalne, więc światło układa się na nich miękko jak na jednej bryle,
// a słońce prześwituje przez liście. Atrybut 'color' geometrii to mnożnik jasności (ciemna nasada, jasny czubek).
G.plants = (() => {
  const P = G.PAL, T = G.terrain;
  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const GRASS = [0x86ad3c, 0x95b542, 0x7aa33a, 0xa5bb48];
  const LEAVES = [0x3f8a3c, 0x4f9a40, 0x67ab45, 0x357a3a];
  const CLOVER = [0x6fae45, 0x86bd4e, 0x5a9c40];
  const BARK = { tex: 'bark', det: 1.15, rough: 0.92, uv: 'own' };

  // ---------- Geometrie ----------
  function geo(pos, idx, col) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  // Źdźbło: zwężający się pasek wygięty do przodu (+Z), wysokość 1.
  function blade(bend, width = 0.07, segs = 2) {
    const pos = [], idx = [], col = [];
    for (let j = 0; j <= segs; j++) {
      const t = j / segs, hw = j === segs ? 0.004 : width * (1 - t * 0.75), y = t * (1 - bend * 0.25 * t), k = 0.34 + 0.8 * t;
      pos.push(-hw, y, bend * t * t, hw, y, bend * t * t); col.push(k, k, k, k, k, k);
    }
    for (let j = 0; j < segs; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return geo(pos, idx, col);
  }
  // Liść wzdłuż +Z: spiczasta elipsa z uniesionymi brzegami.
  function leaf(width = 0.3, droop = 0.18, fold = 0.25) {
    const pos = [], idx = [], col = [], S = [[0, 0.04], [0.3, 0.92], [0.62, 0.86], [1, 0.02]];
    for (const [t, w] of S) { const hw = width * w, y = -droop * t * t, k = 0.72 + 0.4 * t; pos.push(-hw, y + fold * hw, t, 0, y, t, hw, y + fold * hw, t); col.push(k * 1.05, k * 1.05, k * 1.05, k * 0.86, k * 0.86, k * 0.86, k * 1.05, k * 1.05, k * 1.05); }
    for (let j = 0; j < S.length - 1; j++) { const a = j * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
    return geo(pos, idx, col);
  }
  // Główka kwiatu z n osobnych płatków (leży w płaszczyźnie XZ, promień 1).
  function petals(n, w, cup, notch = 0, inner = 0.16) {
    const pos = [], idx = [], col = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), b = i * 5, lift = (i % 2) * 0.03;
      const P2 = (r, o, y) => pos.push(c * r - s * o, y + lift, s * r + c * o);
      P2(inner, 0, 0.02); P2(0.62, -w, cup * 0.38); P2(0.62, w, cup * 0.38); P2(1, -w * 0.45, cup); P2(1 - notch, w * 0.45, cup);
      col.push(0.62, 0.6, 0.58, 0.92, 0.92, 0.92, 0.92, 0.92, 0.92, 1.12, 1.12, 1.12, 1.12, 1.12, 1.12);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 4, b + 1, b + 4, b + 3);
    }
    return geo(pos, idx, col);
  }
  // Środek kwiatu: niska kopułka.
  function dome(n = 7) {
    const pos = [0, 1, 0], idx = [], col = [1.15, 1.1, 1];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pos.push(Math.cos(a) * 0.72, 0.68, Math.sin(a) * 0.72); col.push(1, 1, 1); }
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pos.push(Math.cos(a), 0, Math.sin(a)); col.push(0.6, 0.55, 0.5); }
    for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + ((i + 1) % n), c = a + n, d = b + n; idx.push(0, b, a, a, b, c, b, d, c); }
    return geo(pos, idx, col);
  }
  // Pierzasty liść (paproć, nać marchewki): oś wygięta w łuk i pary listków.
  function frond(pairs, w, droop) {
    const pos = [], idx = [], col = [];
    const ax = (t) => [t * (1 - droop * 0.22 * t), -droop * t * t];
    const quad = (a, b, c, d, k0, k1) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (const k of [k0, k0, k1, k1]) col.push(k, k, k); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
    for (let i = 0; i < 4; i++) { const t0 = i / 4, t1 = (i + 1) / 4, [z0, y0] = ax(t0), [z1, y1] = ax(t1), h = 0.014; quad([-h, y0, z0], [h, y0, z0], [-h, y1, z1], [h, y1, z1], 0.55, 0.75); }
    for (let i = 0; i < pairs; i++) {
      const t = 0.16 + (0.84 * i) / pairs, [z, y] = ax(t), L = w * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18)), h = 0.036 + 0.02 * (1 - t);
      for (const s of [-1, 1]) quad([0, y, z - h], [0, y, z + h], [s * L, y - 0.05 * L, z + L * 0.45 - h * 0.4], [s * L, y - 0.05 * L, z + L * 0.45 + h * 0.4], 0.72 + t * 0.15, 1.02 + t * 0.15);
    }
    return geo(pos, idx, col);
  }
  // Liść lilii: tarcza z wcięciem i lekko podniesionym brzegiem.
  function pad() {
    const pos = [0, 0, 0], idx = [], col = [1.2, 1.25, 1], n = 18, cut = 0.32;
    for (const [r, y, k] of [[0.55, 0.004, 0.95], [0.94, 0.012, 0.8], [1, 0.06, 1.1]]) for (let i = 0; i <= n; i++) { const a = cut / 2 + (i / n) * (TAU - cut), kk = k * (0.94 + 0.1 * (i % 2)); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); col.push(kk, kk, kk); }
    for (let i = 0; i < n; i++) { idx.push(0, 2 + i, 1 + i); for (let q = 0; q < 2; q++) { const a = 1 + q * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    return geo(pos, idx, col);
  }
  function blob(seed, amp = 0.12, det = 3) {
    const g = new THREE.IcosahedronGeometry(1, det), pos = g.attributes.position, p = V(), q = G.terrain;
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); const s = 1 + (q.fbm(p.x * 1.9 + seed, p.y * 1.9, p.z * 1.9, 2) - 0.5) * amp * 2; pos.setXYZ(i, p.x * s, p.y * s, p.z * s); }
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const m = ADDONS.mergeVertices(g, 1e-4);
    m.computeVertexNormals();
    return m;
  }
  const capGeo = (() => { const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin((t * Math.PI) / 2)), Math.cos((t * Math.PI) / 2) * 0.72)); } pts.push(new THREE.Vector2(0.93, -0.08), new THREE.Vector2(0.4, 0.05), new THREE.Vector2(0.001, 0.06)); const g = new THREE.LatheGeometry(pts.reverse(), 11); g.computeVertexNormals(); return g; })();

  const GEO = {
    blades: [blade(0.15), blade(0.35), blade(0.55, 0.06)],
    leaf: leaf(), leafLong: leaf(0.13, 0.4, 0.3), clover: leaf(0.42, 0.02, 0.1),
    daisy: petals(12, 0.15, 0.14, 0.02), cosmos: petals(7, 0.29, 0.22, 0.08), tulip: petals(6, 0.36, 0.55, 0.05),
    dome: dome(), frond: frond(9, 0.3, 0.45), fern: frond(12, 0.24, 0.55), pad: pad(),
    blobs: [blob(1.3), blob(7.9), blob(4.2, 0.15)], cores: [blob(1.3, 0.12, 1), blob(7.9, 0.12, 1), blob(4.2, 0.15, 1)], cap: capGeo,
    coresFar: [blob(1.3, 0.12, 0), blob(7.9, 0.12, 0), blob(4.2, 0.15, 0)], bloomFar: petals(6, 0.34, 0.2), // daleki plan
  };

  // ---------- Listowie ----------
  // Pęki liści na elipsoidach (w układzie bieżącym Batchera). Liście schowane w sąsiednim pęku pomijamy.
  const LV = [[0, 0.0, 0], [-0.9, 0.22, 0.34], [0.9, 0.22, 0.34], [-0.72, 0.1, 0.7], [0.72, 0.1, 0.7], [0, -0.16, 1]], LI = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4];
  const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3();
  function foliage(B, puffs, o) {
    const m = _m.copy(B.top()), sc = Math.cbrt(Math.abs(m.determinant())), nm = _n3.getNormalMatrix(m);
    // Daleki plan: mniej, za to większych liści (z tej odległości wygląda tak samo).
    const size = o.size * (B.far ? 1.36 : 1), dens = o.density * (B.far ? 0.86 : 1);
    const pos = [], nor = [], col = [], mat = [], idx = [];
    const cen = V(0, 0, 0);
    puffs.forEach((p) => cen.add(V(p[0], p[1], p[2])));
    cen.divideScalar(puffs.length);
    let y0 = Infinity, y1 = -Infinity;
    puffs.forEach((p) => { y0 = Math.min(y0, p[1] - p[4]); y1 = Math.max(y1, p[1] + p[4]); });
    const d = V(), q = V(), n = V(), cn = V(), t = V(), y = V(), x = V(), c = new THREE.Color(), c2 = new THREE.Color(), w = V();
    const GA = Math.PI * (3 - Math.sqrt(5));
    puffs.forEach((p, pi) => {
      const area = 4 * Math.PI * ((p[3] * p[4] + p[4] * p[5] + p[5] * p[3]) / 3);
      const cnt = Math.round((area * dens) / (size * size * o.width * 1.5));
      const ph = Math.random() * TAU, tone = R(-0.5, 0.5);
      for (let i = 0; i < cnt; i++) {
        const v = 1 - (2 * (i + 0.5)) / cnt, a = ph + i * GA, s = Math.sqrt(1 - v * v);
        d.set(Math.cos(a) * s, v, Math.sin(a) * s).addScaledVector(q.set(R(-1, 1), R(-1, 1), R(-1, 1)), 0.12).normalize();
        if (d.y < (o.minY ?? -0.75)) continue;
        const k = R(0.88, 1.05);
        q.set(p[0] + d.x * p[3] * k, p[1] + d.y * p[4] * k, p[2] + d.z * p[5] * k);
        let edge = 1, skip = false;
        for (let j = 0; j < puffs.length; j++) {
          if (j === pi) continue;
          const u = puffs[j], e = Math.hypot((q.x - u[0]) / u[3], (q.y - u[1]) / u[4], (q.z - u[2]) / u[5]);
          if (e < 0.84) { skip = true; break; }
          edge = Math.min(edge, T.smooth(0.8, 1.35, e));
        }
        if (skip) continue;
        n.set(d.x / p[3], d.y / p[4], d.z / p[5]).normalize();
        cn.copy(q).sub(cen).normalize();
        // Liść zwisa jak dachówka: trochę w dół po powierzchni, trochę na zewnątrz.
        t.set(0, -1, 0).addScaledVector(n, n.y).multiplyScalar(0.75).add(w.set(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(0.6)).addScaledVector(n, o.lift ?? 0.5).normalize();
        y.copy(n).addScaledVector(t, -n.dot(t)).normalize();
        x.crossVectors(y, t);
        const L = size * R(0.75, 1.2), W = L * o.width;
        const hgt = (q.y - y0) / (y1 - y0);
        c.set(pick(o.colors)); c2.set(o.top);
        c.lerp(c2, Math.max(0, Math.min(1, hgt * 0.75 - 0.15 + tone * 0.25 + R(-0.15, 0.15))) * (o.topK ?? 0.8));
        const ao = Math.max(0.2, (0.34 + 0.66 * T.smooth(-0.75, 0.55, cn.y * 0.6 + n.y * 0.4)) * (0.45 + 0.55 * edge) * R(0.88, 1.05));
        // Normalna wygładzona do kształtu całej korony.
        n.multiplyScalar(0.62).addScaledVector(cn, 0.38).add(w.set(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(0.14)).normalize().applyMatrix3(nm).normalize();
        const base = pos.length / 3, phs = Math.random();
        for (const [lx, ly, lz] of LV) {
          w.copy(q).addScaledVector(x, lx * W).addScaledVector(y, ly * W).addScaledVector(t, (lz - 0.25) * L).applyMatrix4(m);
          pos.push(w.x, w.y, w.z); nor.push(n.x, n.y, n.z);
          const kk = 0.78 + 0.34 * lz;
          col.push(Math.sqrt(c.r * kk), Math.sqrt(c.g * kk), Math.sqrt(c.b * kk), ao);
          mat.push(o.sway ?? 0.22, (o.flutter ?? 0.32) * (0.35 + 0.65 * lz), phs, o.trans ?? 0.6);
        }
        for (const e of LI) idx.push(base + e);
      }
      // Ciemny środek pęku, żeby przez liście nie było widać nieba.
      const few = B.far && !o.big, k = few ? 0.93 : 0.86;
      B.add((few ? GEO.coresFar : GEO.cores)[pi % 3], o.core, p[0], p[1], p[2], p[3] * k, p[4] * k, p[5] * k, 0, R(0, TAU), 0, { tex: 'grass', det: 1.2, noGround: true, ao: 0.6, exact: true });
    });
    B.raw('leaf', m.elements[12], { position: pos, normal: nor, aCol: col, aMat: mat, index: idx });
    return sc;
  }

  // ---------- Trawa (kępki przy przedmiotach; łąkę robi grass.js) ----------
  function tuft(B, x, y, z, h = 0.3, n = 7) {
    B.push(x, y, z);
    const base = Math.random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * TAU + R(-0.3, 0.3), r = R(0, 0.05), hh = h * R(0.65, 1.15);
      B.add(GEO.blades[i % 3], pick(GRASS), Math.cos(a) * r, -0.02, Math.sin(a) * r, 0.36, hh, hh, R(0.1, 0.45), Math.PI / 2 - a, 0, { kind: 'deco', order: 'YXZ', trans: 0.6, flutter: 0.12, nrm: () => [0, 1, 0] });
    }
    B.pop();
  }

  // ---------- Kwiaty ----------
  function head(B, x, y, z, color, r, tilt, spin, sway) {
    const o = { kind: 'leaf', trans: 0.55, flutter: 0.1, ...(sway === undefined ? { sway: 0.08 } : { sway }) };
    if (B.far) { B.add(GEO.bloomFar, color, x, y, z, r * 1.1, r * 1.1, r * 1.1, tilt, spin, 0, o); return; }
    const white = color === P.flowerWhite, g = white ? GEO.daisy : pick([GEO.cosmos, GEO.cosmos, GEO.daisy]);
    B.add(g, color, x, y, z, r, r, r, tilt, spin, 0, o);
    if (white || Math.random() < 0.4) B.add(g, new THREE.Color(color).offsetHSL(0, 0.02, 0.02), x, y + r * 0.08, z, r * 0.72, r * 0.72, r * 0.72, tilt, spin + 0.27, 0, o);
    B.add(GEO.dome, P.flowerYellow, x, y + r * 0.05, z, r * 0.27, r * 0.2, r * 0.27, tilt, 0, 0, { ...o, trans: 0.1 });
  }
  function flower(B, x, y, z, color, s = 1) {
    const hs = R(0.24, 0.38) * s, a0 = R(0, TAU), lean = R(0.05, 0.22);
    B.push(x, y, z);
    B.add(GEO.blades[1], 0x4f8a34, 0, -0.02, 0, 0.26, hs * 1.08, hs * 0.5, lean, a0, 0, { kind: 'deco', order: 'YXZ', trans: 0.3, flutter: 0 });
    if (!B.far) for (let i = 0; i < 3; i++) B.add(GEO.leafLong, pick(LEAVES), 0, 0.01, 0, 0.2 * s, 0.2 * s, R(0.14, 0.22) * s, R(-0.8, -0.35), a0 + (i / 3) * TAU, 0, { kind: 'deco', order: 'YXZ', trans: 0.5 });
    const dx = Math.sin(a0) * hs * (lean + 0.17), dz = Math.cos(a0) * hs * (lean + 0.17);
    head(B, dx, hs, dz, color, R(0.1, 0.135) * s, R(0.15, 0.55), Math.random() * TAU, Math.min(1, hs * 1.6) * 0.5);
    B.pop();
  }
  // Sam kwiatek (na krzaku, na norce).
  function blossom(B, x, y, z, color, s = 1, tilt = 0, ry = 0) { head(B, x, y, z, color, 0.085 * s, tilt, ry); }

  function clover(B, x, y, z, s = 1) {
    const c = pick(CLOVER), n = 5 + Math.floor(R(0, 5));
    for (let j = 0; j < n; j++) {
      B.push(x + R(-0.32, 0.32) * s, y, z + R(-0.28, 0.28) * s, R(0, TAU), s * R(0.7, 1.1));
      const h = R(0.08, 0.15);
      for (let k = 0; k < 3; k++) B.add(GEO.clover, c, 0, h, 0, 0.1, 0.1, 0.1, -0.2, (k / 3) * TAU, 0, { kind: 'deco', order: 'YXZ', trans: 0.55, nrm: () => [0, 1, 0] });
      B.pop();
    }
    if (Math.random() < 0.35) B.add(GEO.dome, pick([0xf7eef4, 0xf0b9d2]), x, y + 0.17, z, 0.045, 0.06, 0.045, 0, 0, 0, { kind: 'deco' });
  }
  function fern(B, x, y, z, s = 1) {
    T.contact(x, y, z, 0.4 * s, 0.35);
    B.push(x, y, z, R(0, TAU), s);
    const n = 8 + Math.floor(R(0, 3)), c = pick([0x4c9a3e, 0x3f8b3c, 0x5fa845]);
    for (let i = 0; i < n; i++) { const L = R(0.55, 0.85); B.add(GEO.fern, c, 0, 0.0, 0, L, L, L, R(-1.05, -0.6), (i / n) * TAU + R(-0.2, 0.2), 0, { kind: 'deco', order: 'YXZ', trans: 0.6, flutter: 0.2 }); }
    B.pop();
  }
  function mushroom(B, x, y, z, s = 1, c = 0xd9543f) {
    B.push(x, y, z, R(0, TAU), s, R(-0.12, 0.12));
    B.taper(0xf3e6d0, 0, 0.09, 0, 0.032, 0.045, 0.2, 0, 0, 0, { seg: 7, rough: 0.7 });
    B.add(GEO.cap, c, 0, 0.17, 0, 0.12, 0.13, 0.12, 0, 0, 0, { rough: 0.42, det: 0.15, noGround: true });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3, v = i % 2 ? 0.55 : 0.85; B.sphere(0xfff3e0, Math.cos(a) * 0.115 * v, 0.17 + 0.095 * Math.sqrt(1 - v * v) + 0.002, Math.sin(a) * 0.115 * v, 0.018, 0.009, 0.018, 0, 0, 0, { detail: 'nub', noGround: true }); }
    B.pop();
  }
  // Mech: płaskie, aksamitne kępki na górze elipsoidy o promieniu r i wysokości h.
  function moss(B, x, y, z, r, h) {
    const n = 3 + Math.floor(R(0, 3));
    for (let i = 0; i < n; i++) {
      const a = R(Math.PI * 0.7, Math.PI * 1.9), d = R(0.15, 0.85), s = r * R(0.2, 0.42);
      B.add(GEO.cores[i % 3], pick([0x6b8f35, 0x7d9c3c, 0x5c8534]), x + Math.cos(a) * d * r, y + h * Math.sqrt(1 - d * d) * 0.82, z + Math.sin(a) * d * r * 0.8, s, s * 0.32 + 0.012, s * 0.8, -Math.sin(a) * d * -0.5, 0, -Math.cos(a) * d * 0.5, { tex: 'grass', det: 1.3, noGround: true, rough: 1 });
    }
  }
  // Trawiasty kopczyk (norka): źdźbła prostopadłe do powierzchni elipsoidy.
  function mound(B, x, y, z, rx, ry, rz, accept) {
    const n = V(), u = V(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    for (let i = 0; i < 1500; i++) {
      const a = R(0, TAU), v = R(0.02, 1), s = Math.sqrt(1 - v * v);
      n.set(Math.cos(a) * s, v, Math.sin(a) * s);
      if (!accept(n)) continue;
      const px = x + n.x * rx, py = y + n.y * ry, pz = z + n.z * rz;
      n.set(n.x / rx, n.y / ry, n.z / rz).normalize();
      const nn = [n.x, n.y, n.z];
      n.lerp(u, 0.45).normalize();
      q.setFromUnitVectors(u, n).multiply(q2.setFromAxisAngle(u, R(0, TAU)));
      const h = R(0.13, 0.24);
      B.add(GEO.blades[i % 3], pick(GRASS), px, py - 0.01, pz, 0.34, h, h, 0, 0, 0, { kind: 'leaf', quat: q, sway: 0.07, flutter: 0.1, trans: 0.6, nrm: () => nn });
    }
  }
  // Trzciny przy brzegu.
  function reed(B, x, z, n = 6, h = 0.9) {
    B.push(x, -0.15, z);
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU), d = R(0, 0.28), hh = h * R(0.6, 1.1), px = Math.cos(a) * d, pz = Math.sin(a) * d;
      B.add(GEO.blades[i % 2], pick([0x7f9f46, 0x93ad50, 0x6b8f40]), px, 0, pz, 0.42, hh, hh * 0.7, R(0, 0.14), R(0, TAU), 0, { kind: 'leaf', order: 'YXZ', sway: 0.35, flutter: 0.12, trans: 0.5 });
      if (i % 3 === 0) { B.taper(0x7c9148, px, hh * 0.55, pz, 0.008, 0.012, hh * 1.1, 0, 0, 0, { seg: 5, noGround: true }); B.add(G.GEO.sphereToe, 0x7a4c2c, px, hh * 1.08, pz, 0.032, 0.11, 0.032, 0, 0, 0, { noGround: true, tex: 'grass', det: 0.6 }); }
    }
    B.pop();
  }
  function lotus(B, x, y, z, s) {
    for (const [n, tilt, k, c] of [[9, 0.32, 1, 0xf59abb], [8, 0.75, 0.86, 0xf9b8d0], [6, 1.1, 0.68, 0xffdbe7]]) for (let i = 0; i < n; i++) B.add(GEO.leaf, c, x, y + 0.02, z, s * k * 0.95, s * k, s * k, -tilt, (i / n) * TAU + k * 3, 0, { kind: 'leaf', order: 'YXZ', sway: 0, flutter: 0.03, trans: 0.6 });
    B.add(GEO.dome, P.flowerYellow, x, y + 0.03, z, s * 0.2, s * 0.24, s * 0.2, 0, 0, 0, { kind: 'leaf', sway: 0, flutter: 0 });
  }

  // ---------- Krzak ----------
  function bush(B, x, y, z, s = 1, flowers = true) {
    T.contact(x, y, z, 0.85 * s, 0.6, 0.3);
    B.push(x, y, z, R(0, TAU), s);
    foliage(B, [[0, 0.4, 0, 0.56, 0.46, 0.52], [-0.46, 0.27, 0.1, 0.4, 0.33, 0.38], [0.46, 0.28, -0.06, 0.42, 0.35, 0.4], [0.1, 0.3, 0.38, 0.36, 0.29, 0.32], [0.06, 0.66, 0.02, 0.36, 0.27, 0.33]],
      { density: 1.25, size: 0.2, width: 0.42, colors: [0x2f7034, 0x3a7f3a, 0x46893c], top: 0x86b849, core: 0x1f4a26, sway: 0.1, flutter: 0.25, trans: 0.55, minY: -0.35 });
    B.pop();
    if (flowers) {
      const c = pick([P.flowerWhite, P.flowerWhite, P.flowerPink, 0xf6c1d5]);
      for (let i = 0; i < (B.far ? 6 : 9); i++) { const a = R(0, TAU), v = R(0.35, 0.95), k = Math.sqrt(1 - v * v); blossom(B, x + Math.cos(a) * k * 0.72 * s, y + (0.36 + v * 0.52) * s, z + Math.sin(a) * k * 0.62 * s, c, R(0.75, 1.1) * s, 0.35 + Math.sin(a) * 0.8 * k, R(0, 6)); }
    }
  }

  // ---------- Drzewo ----------
  // Rura wzdłuż krzywej: pts = [[x, y, z, promień]…]; lobes: rozszerzenie u podstawy jak korzenie.
  function tube(pts, seg = 10, lobes = 0) {
    const cur = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), m = (pts.length - 1) * 3, pos = [], uv = [], idx = [];
    const t = V(), a = V(), b = V(), p = V();
    let len = 0; const prev = V().copy(cur.getPoint(0)), rep = Math.max(1, Math.round(pts[0][3] * 6.28 * 0.6)), ph = R(0, 6);
    for (let j = 0; j <= m; j++) {
      const u = j / m, f = u * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(f)), r = pts[i0][3] + (pts[i0 + 1][3] - pts[i0][3]) * (f - i0);
      cur.getPoint(u, p); cur.getTangent(u, t);
      a.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); b.crossVectors(t, a);
      len += p.distanceTo(prev); prev.copy(p);
      for (let i = 0; i <= seg; i++) {
        const an = (i / seg) * TAU, fl = lobes ? lobes * Math.max(0, 1 - u * 5) ** 2 * (0.5 + 0.5 * Math.cos(an * 5 + ph)) : 0, rr = r * (1 + fl);
        pos.push(p.x + (a.x * Math.cos(an) + b.x * Math.sin(an)) * rr, p.y + (a.y * Math.cos(an) + b.y * Math.sin(an)) * rr, p.z + (a.z * Math.cos(an) + b.z * Math.sin(an)) * rr);
        uv.push((i / seg) * rep, len * 0.6);
      }
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < seg; i++) { const q = j * (seg + 1) + i, w = q + seg + 1; idx.push(q, q + 1, w, q + 1, w + 1, w); }
    const g = geo(pos, idx);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    // Szew: te same normalne na pierwszym i ostatnim pionie.
    const N = g.attributes.normal;
    for (let j = 0; j <= m; j++) { const q = j * (seg + 1), w = q + seg; p.set(N.getX(q) + N.getX(w), N.getY(q) + N.getY(w), N.getZ(q) + N.getZ(w)).normalize(); N.setXYZ(q, p.x, p.y, p.z); N.setXYZ(w, p.x, p.y, p.z); }
    return g;
  }
  const LOOKS = {
    green: { colors: [0x2c6a32, 0x357a36, 0x428838], top: 0x8dba48, core: 0x1b4224, size: 0.36, width: 0.4 },
    pink: { colors: [0xe88aa9, 0xf09cb8, 0xf6b0c8], top: 0xffe0e9, core: 0xa04d6d, size: 0.3, width: 0.46, trans: 0.75, topK: 0.95 },
    gold: { colors: [0xc98a2c, 0xd89c34, 0xb87828], top: 0xf6d15a, core: 0x6e4a1c, size: 0.34, width: 0.4 },
  };
  function tree(B, x, y, z, s = 1, o = {}) {
    const look = LOOKS[o.kind || 'green'], bark = o.kind === 'pink' ? 0x74544a : 0x80604a;
    if (y > 0.5) T.contact(x, y, z, 0.75 * s, 0.7, 0.35);
    B.push(x, y, z, R(0, TAU), s);
    const lean = R(-0.14, 0.14), lz = R(-0.1, 0.1), top = [lean * 0.4, 2.5, lz * 0.5];
    B.add(tube([[0, -0.15, 0, 0.42], [lean * 0.5, 0.5, lz * 0.4, 0.27], [lean, 1.3, lz, 0.225], [lean * 0.7, 2.0, lz * 0.8, 0.19], [...top, 0.12]], B.far ? 8 : 14, 0.75), bark, 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...BARK, owned: true });
    const puffs = [[top[0], 2.98, top[2], 1.12, 0.86, 1.08]], nb = 5, a0 = R(0, TAU);
    for (let k = 0; k < nb; k++) {
      const a = a0 + (k / nb) * TAU + R(-0.22, 0.22), h0 = R(1.35, 1.95), rr = R(0.8, 1.0), ey = R(2.45, 2.95), cx = Math.cos(a), sz = Math.sin(a);
      B.add(tube([[lean * 0.8, h0, lz * 0.8, 0.1], [cx * 0.4 + lean * 0.6, h0 + 0.42, sz * 0.4, 0.075], [cx * rr, ey, sz * rr, 0.045]], B.far ? 4 : 7), bark, 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...BARK, owned: true, noGround: true });
      const w = R(0.62, 0.78);
      puffs.push([cx * rr, ey + 0.12, sz * rr, w, w * 0.8, w]);
    }
    puffs.push([top[0] + R(-0.25, 0.25), 3.55, top[2] + R(-0.25, 0.25), 0.74, 0.52, 0.72]);
    foliage(B, puffs, { density: 1.2, sway: 0.24, flutter: 0.32, trans: 0.62, big: true, ...look });
    B.pop();
    if (y > 0.5 && !o.simple) {
      for (let i = 0; i < 7; i++) { const a = R(0, TAU), r = R(0.5, 0.75) * s; tuft(B, x + Math.cos(a) * r, y, z + Math.sin(a) * r, R(0.26, 0.4), 7); }
      const a = R(0, TAU);
      fern(B, x + Math.cos(a) * 0.8 * s, y, z + Math.sin(a) * 0.8 * s, 0.8);
      for (let i = 0; i < 3; i++) { const q = a + 2 + i * 0.35; mushroom(B, x + Math.cos(q) * R(0.6, 0.8) * s, y, z + Math.sin(q) * R(0.6, 0.8) * s, R(0.7, 1.15), i % 2 ? 0xc98a4c : 0xd9543f); }
    }
    G.props.treeSpots.push([x, y + 2.6 * s, z, s, o.kind || 'green']);
    if (o.simple) return; // drzewa w tle: nikt na nie nie wskoczy
    G.phys.addCyl(x, z, 0.36 * s, y, y + 1.9 * s);
    G.phys.addCyl(x, z, 1.25 * s, y + 2.2 * s, y + 3.95 * s);
  }

  return { GEO, foliage, tube, tuft, flower, blossom, clover, fern, bush, tree, moss, mound, reed, lotus, mushroom, GRASS, LOOKS };
})();
