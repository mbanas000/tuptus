'use strict';
// Rekwizyty: wyspy (kształt bierze G.terrain), kamienie, płotki, pomost, znaki, marchewki, norka, lampiony…
// Każda funkcja dokłada bryły do Batchera; elementy, po których się chodzi, rejestrują też kolider.
G.props = (() => {
  const P = G.PAL, T = G.terrain;
  const TAU = Math.PI * 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = G.u.pick;
  const treeSpots = [];
  const lamps = []; // lampiony: { x, y, z, r } – świecą po zmroku
  const WOOD = { tex: 'wood', det: 0.9, rough: 0.78 };
  const BARK = { tex: 'bark', det: 1.1, rough: 0.92 };

  // Kształty przecinające taflę trafiają do mapy brzegu (piana, płycizna, dno).
  const inWater = (bottom, top, o) => o.foam !== false && bottom < G.WATER_Y && top > G.WATER_Y + 0.2;
  const shoreBox = (x, z, hw, hd, r = 0.3) => G.water.shapes.push({ t: 'b', x, z, hw, hd, r: Math.min(r, hw, hd) });
  const shoreCirc = (x, z, r) => G.water.shapes.push({ t: 'c', x, z, r });

  function block(B, x, z, w, d, top, o = {}) {
    const bottom = o.bottom ?? -2.2;
    const rc = Math.min(0.55, Math.min(w, d) * 0.24);
    if (!o.dyn && inWater(bottom, top, o)) shoreBox(x, z, w / 2, d / 2, rc);
    const pts = T.ringBox(x, z, w, d, rc, o.step ?? (o.dyn ? 0.32 : 0.42));
    T.land(B, pts, x, z, top, bottom, { ...o, minR: Math.min(w, d) / 2 });
    if (!o.dyn) {
      if (o.map !== false) T.box(x, z, w, d, top);
      T.edges.push({ pts, top, closed: true });
    }
    if (o.collider !== false) G.phys.addBox(x - w / 2, bottom, z - d / 2, x + w / 2, top, z + d / 2, o.tag);
  }

  function island(B, x, z, r, top, o = {}) {
    const bottom = o.bottom ?? -2.2;
    if (inWater(bottom, top, o)) shoreCirc(x, z, r * 0.98);
    const pts = T.ringCircle(x, z, r, 0.36);
    T.land(B, pts, x, z, top, bottom, o);
    T.circ(x, z, r, top);
    T.edges.push({ pts, top, closed: true });
    if (o.collider !== false) G.phys.addCyl(x, z, r, bottom, top, o.tag);
  }

  // Rośliny są w plants.js (więcej detali); tu tylko zachowujemy dotychczasowe nazwy.
  const blossom = (...a) => G.plants.blossom(...a);
  const flower = (...a) => G.plants.flower(...a);
  const grass = (B, x, y, z, s = 1) => G.plants.tuft(B, x, y, z, 0.3 * s, 7);
  const bush = (...a) => G.plants.bush(...a);
  const tree = (...a) => G.plants.tree(...a);

  function rock(B, x, y, z, s = 1, solid = false) {
    if (y > 0.5) T.contact(x, y, z, 0.55 * s, 0.6, 0.4);
    const rnd = G.u.rng(Math.floor(Math.abs(x * 53 + z * 19 + s * 7)));
    const c = rnd.pick([0xa59d92, 0x989088, 0xaea698]), v = Math.floor(rnd() * 6), ry = rnd() * TAU;
    const a = ry + 0.6;
    T.stone(B, x, y + 0.13 * s, z, 0.54 * s, { sy: 0.76, sz: 0.9, ry, variant: v, color: c });
    T.stone(B, x + Math.cos(a) * 0.42 * s, y + 0.05 * s, z + Math.sin(a) * 0.42 * s, 0.29 * s, { ry: ry + 2, variant: (v + 2) % 6, color: 0x968f87 });
    T.stone(B, x - Math.cos(a + 0.5) * 0.4 * s, y + 0.02 * s, z - Math.sin(a + 0.5) * 0.4 * s, 0.23 * s, { ry: ry + 4, variant: (v + 4) % 6, color: 0xb0a89c });
    if (y > 0.5) for (let i = 0; i < 4; i++) { const q = R(0, TAU); T.stone(B, x + Math.cos(q) * 0.7 * s, y + 0.01, z + Math.sin(q) * 0.7 * s, R(0.04, 0.09) * s); }
    // Mech na osłoniętej stronie.
    if (y > 0.5 || s > 1) G.plants.moss(B, x, y + 0.13 * s, z, 0.5 * s, 0.4 * s);
    if (y < 0.25 && y + 0.45 * s > 0) shoreCirc(x, z, 0.44 * s);
    if (solid) G.phys.addCyl(x, z, 0.42 * s, y - 0.5, y + 0.42 * s);
  }

  // Deska: lekko nierówna, z widocznym słojem.
  const plank = (B, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, o = {}) => B.box(c, x, y, z, w, h, d, Math.min(w, h, d) * 0.22, rx, ry, rz, { ...WOOD, ...o });

  // Drewniany pomost w głąb wody, wzdłuż osi Z.
  function pier(B, x, z1, z2, y, w = 1.8) {
    const n = Math.ceil((z2 - z1) / 0.36);
    for (let i = 0; i < n; i++) {
      const pz = z1 + 0.18 + i * ((z2 - z1 - 0.36) / Math.max(1, n - 1));
      plank(B, pick([P.wood, P.woodDark, 0xa97a50, 0x9c7048]), x + R(-0.05, 0.05), y - 0.07 + R(-0.012, 0.012), pz, w + R(-0.08, 0.08), 0.13, 0.33, R(-0.02, 0.02), R(-0.025, 0.025), R(-0.015, 0.015), { noGround: true });
      for (const s of [-1, 1]) B.sphere(0x4a4542, x + s * (w / 2 - 0.22), y + 0.0, pz, 0.022, 0.012, 0.022, 0, 0, 0, { detail: 'nub', noGround: true, rough: 0.5 });
    }
    for (const sx of [-1, 1]) {
      plank(B, P.woodDark, x + sx * (w / 2 - 0.2), y - 0.23, (z1 + z2) / 2, 0.15, 0.16, z2 - z1, 0, 0, 0, { noGround: true, ao: 0.6 });
      let prev = null;
      for (let pz = z1 + 0.6; pz <= z2 + 0.01; pz += 1.6) {
        const px = x + sx * (w / 2 - 0.02);
        B.taper(0x7d5637, px, (y + 0.42 - 2.8) / 2, pz, 0.1, 0.135, y + 0.42 + 2.8, R(-0.02, 0.02), R(0, 6), R(-0.02, 0.02), { ...BARK, seg: 10, uv: 'cyl', rad: 0.12, noGround: true });
        B.sphere(0x9a7350, px, y + 0.42, pz, 0.102, 0.035, 0.102, 0, 0, 0, { detail: 'low', noGround: true });
        // Lina między palami.
        if (prev !== null) for (let k = 0; k < 7; k++) {
          const t0 = k / 7, t1 = (k + 1) / 7, sag = (t) => y + 0.33 - Math.sin(t * Math.PI) * 0.2;
          const za = prev + (pz - prev) * t0, zb = prev + (pz - prev) * t1, ya = sag(t0), yb = sag(t1), L = Math.hypot(zb - za, yb - ya);
          B.taper(0xc9ad7f, px, (ya + yb) / 2, (za + zb) / 2, 0.022, 0.022, L * 1.05, Math.PI / 2 - Math.atan2(yb - ya, zb - za), 0, 0, { seg: 6, noGround: true, tex: 'bark', det: 0.5 });
        }
        prev = pz;
        shoreCirc(px, pz, 0.13);
      }
    }
    G.phys.addBox(x - w / 2, y - 0.3, z1, x + w / 2, y, z2);
  }

  // Płotek wzdłuż osi X albo Z.
  function fence(B, x1, z1, x2, z2, y, collider = true) {
    const len = Math.hypot(x2 - x1, z2 - z1), ang = -Math.atan2(z2 - z1, x2 - x1);
    const n = Math.max(1, Math.ceil(len / 1.1)), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = G.u.lerp(x1, x2, t), pz = G.u.lerp(z1, z2, t), h = R(0.92, 1.06), tz = R(-0.05, 0.05), tx = R(-0.04, 0.04);
      B.taper(pick([0x9a7049, 0x8c633f, 0xa57c55]), px, y + h / 2, pz, 0.085, 0.115, h, tx, R(0, 6), tz, { ...BARK, seg: 9, uv: 'cyl', rad: 0.1 });
      B.sphere(0xc7a077, px - tz * h * 0.5, y + h, pz + tx * h * 0.5, 0.09, 0.03, 0.09, 0, 0, 0, { detail: 'low', noGround: true, tex: 'wood', det: 0.6 });
      T.contact(px, y, pz, 0.24, 0.45, 0.45);
    }
    for (let i = 0; i < n; i++) for (const yy of [0.68, 0.36]) {
      const t = (i + 0.5) / n, L = len / n;
      plank(B, pick([P.wood, P.woodLight, 0xb48a5c]), G.u.lerp(x1, x2, t) - uz * 0.1, y + yy + R(-0.03, 0.03), G.u.lerp(z1, z2, t) + ux * 0.1, L + 0.24, 0.13, 0.05, R(-0.03, 0.03), ang + R(-0.02, 0.02), R(-0.045, 0.045), { noGround: true });
    }
    if (collider) G.phys.addBox(Math.min(x1, x2) - 0.14, y, Math.min(z1, z2) - 0.14, Math.max(x1, x2) + 0.14, y + 0.95, Math.max(z1, z2) + 0.14);
  }

  function sign(B, x, y, z, ry = 0) {
    T.contact(x, y, z, 0.32, 0.5, 0.5);
    B.push(x, y, z, ry);
    B.taper(0x8c633f, 0, 0.62, -0.03, 0.075, 0.1, 1.3, 0.03, 0.4, 0.02, { ...BARK, seg: 9, uv: 'cyl', rad: 0.09 });
    // Tablica z trzech desek i strzałka.
    for (let i = 0; i < 3; i++) plank(B, pick([P.wood, 0xc29259, 0xad7d4e]), R(-0.02, 0.02), 0.86 + i * 0.185, 0.06, 1.02 + R(-0.05, 0.05), 0.175, 0.06, 0, 0, R(-0.02, 0.02), { noGround: true });
    plank(B, 0xf2dfb8, -0.08, 1.045, 0.105, 0.46, 0.1, 0.03, 0, 0, 0, { noGround: true, det: 0.4 });
    B.add(G.GEO.coneLow, 0xf2dfb8, 0.23, 1.045, 0.105, 0.14, 0.22, 0.02, 0, 0, -Math.PI / 2, { noGround: true, det: 0.4 });
    for (const [a, b] of [[-0.42, 0.88], [0.42, 0.88], [-0.42, 1.22], [0.42, 1.22]]) B.sphere(0x55504c, a, b, 0.095, 0.022, 0.022, 0.012, 0, 0, 0, { detail: 'tiny', noGround: true, rough: 0.45 });
    B.pop();
    G.plants.moss(B, x, y + 1.32, z, 0.4, 0.05, ry);
  }

  // Lampion na słupku: świeci po zmroku i rzuca ciepłą plamę światła na trawę.
  function lantern(B, x, y, z, ry = 0, h = 1.45) {
    if (y > 0.5) T.contact(x, y, z, 0.26, 0.5, 0.5);
    B.push(x, y, z, ry);
    B.taper(0x7f5a3a, 0, h / 2, 0, 0.055, 0.085, h, 0, 0.3, 0.03, { ...BARK, seg: 8, uv: 'cyl', rad: 0.07 });
    B.taper(0x7f5a3a, 0.17, h - 0.06, 0, 0.032, 0.04, 0.42, 0, 0, -1.25, { ...BARK, seg: 7, uv: 'cyl', rad: 0.05, noGround: true });
    const lx = 0.34, ly = h - 0.3;
    B.taper(0x3c3632, lx, ly + 0.25, 0, 0.008, 0.008, 0.14, 0, 0, 0, { seg: 5, noGround: true });
    B.cone(0x5b4638, lx, ly + 0.17, 0, 0.17, 0.12, 0, 0.4, 0, { noGround: true, rough: 0.5, tex: 'metal', det: 0.4 });
    B.sphere(0xffc26a, lx, ly, 0, 0.115, 0.14, 0.115, 0, 0, 0, { noGround: true, emi: 0.9, exact: true, det: 0, rough: 0.5 });
    B.cyl(0x5b4638, lx, ly - 0.14, 0, 0.09, 0.03, 0, 0, 0, { noGround: true, low: true, rough: 0.5 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; B.taper(0x5b4638, lx + Math.cos(a) * 0.12, ly, Math.sin(a) * 0.12, 0.009, 0.009, 0.28, 0, 0, 0, { seg: 5, noGround: true, rough: 0.5 }); }
    B.pop();
    lamps.push({ x: x + Math.cos(ry) * lx, y: y + ly, z: z - Math.sin(ry) * lx, r: 4.2 });
  }

  function carrotTop(B, y, s, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R(-0.3, 0.3);
      B.add(G.plants.GEO.frond, pick([0x5da63c, 0x79bb45, 0x4b9438]), Math.cos(a) * 0.03 * s, y, Math.sin(a) * 0.03 * s, s, s, s, R(-1.35, -0.85), Math.PI / 2 - a, 0, { kind: 'leaf', order: 'YXZ', sway: 0.35, flutter: 0.3, trans: 0.7 });
    }
  }
  // Marchewka: gładki, lekko nierówny korpus i krótkie poprzeczne bruzdy rozrzucone dookoła.
  const carrotBody = (N, seg, grooves, depth, thick) => {
    const rnd = G.u.rng(N + grooves), W = seg + 1, pos = [], col = [], idx = [];
    const gr = Array.from({ length: grooves }, (_, i) => [rnd() * TAU, 0.05 + ((i + rnd() * 0.8) / grooves) * 0.86, rnd.range(0.35, 1.0), thick * rnd.range(0.8, 1.3)]);
    for (let i = 0; i <= N; i++) for (let j = 0; j <= seg; j++) {
      const t = i / N, a = ((j % seg) / seg) * TAU;
      let r = t > 0.9 ? 0.98 * Math.pow(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2), 0.42) : 0.78 + 0.2 * Math.sin((t / 0.9) * 1.57), k = 0;
      r *= 1 + 0.018 * Math.sin(a * 2 + t * 5) + 0.012 * Math.sin(a * 5 - t * 9) + 0.02 * Math.sin(t * 19);
      for (const [ga, gt, gw, gh] of gr) {
        const da = Math.abs(((a - ga + TAU * 1.5) % TAU) - Math.PI);
        if (da < gw) k = Math.max(k, Math.exp(-(((t - gt - 0.006 * Math.sin(a * 3 + gt * 20)) / gh) ** 2)) * Math.min(1, (1 - da / gw) * 2.5));
      }
      r = Math.max(0.001, r - k * depth);
      pos.push(Math.cos(a) * r, t, Math.sin(a) * r);
      const c = (1 - 0.5 * k) * (0.93 + 0.12 * Math.sin(t * 31 + Math.sin(a * 3)) * Math.sin(a * 2 + t * 13));
      col.push(c, c * (1 - 0.16 * k), c * (1 - 0.3 * k));
      if (i < N && j < seg) { const q = i * W + j; idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals();
    // Szew: pierwszy i ostatni pion mają tę samą normalną.
    const n = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i <= N; i++) { const p = i * W, q = p + seg; v.set(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }
    return g;
  };
  const carrotGeo = carrotBody(64, 36, 26, 0.04, 0.012), carrotSmall = carrotBody(18, 14, 7, 0.07, 0.032);
  function carrot(B, x, y, z, s = 1) {
    B.push(x, y, z, Math.random() * TAU, s);
    B.add(carrotSmall, P.carrot, 0, -0.12, 0, 0.145, 0.42, 0.145, R(-0.1, 0.1), 0, R(-0.1, 0.1), { rough: 0.55, det: 0.5 });
    for (let i = 0; i < 5; i++) { const a = R(0, TAU); B.sphere(P.soil, Math.cos(a) * 0.19, 0.0, Math.sin(a) * 0.19, R(0.06, 0.1), 0.05, R(0.06, 0.1), 0, 0, 0, { detail: 'tiny', tex: 'dirt', det: 1, noGround: true }); }
    carrotTop(B, 0.28, 0.42, 6);
    B.pop();
  }

  // Olbrzymia marchewka wystająca z ziemi: można na niej stanąć.
  function giantCarrot(B, x, y, z, h = 1.6, r = 0.9) {
    T.contact(x, y, z, r * 1.25, 0.7);
    B.push(x, y, z, Math.random() * TAU);
    B.add(carrotGeo, P.carrot, 0, -0.35, 0, r, h + 0.47, r, 0, 0, 0, { rough: 0.5, det: 0.55 });

    B.cyl(0x6f9a35, 0, h + 0.1, 0, 0.3, 0.1, 0, 0, 0, { noGround: true });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + R(-0.2, 0.2);
      B.add(G.plants.GEO.frond, pick([0x5da63c, 0x79bb45, 0x4b9438]), Math.cos(a) * 0.14, h + 0.1, Math.sin(a) * 0.14, 1.25, 1.25, 1.25, R(-1.4, -0.9), Math.PI / 2 - a, 0, { kind: 'leaf', order: 'YXZ', sway: 0.35, flutter: 0.35, trans: 0.7 });
    }
    // Spulchniona ziemia dookoła.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + R(-0.15, 0.15), d = r * R(0.98, 1.22);
      B.sphere(pick([P.soil, P.soilDark, 0x86583a]), Math.cos(a) * d, 0.0, Math.sin(a) * d, R(0.15, 0.3), R(0.09, 0.17), R(0.15, 0.3), R(-0.3, 0.3), a, 0, { detail: 'low', tex: 'dirt', det: 1.2, noGround: true });
    }
    B.pop();
    G.phys.addCyl(x, z, r, y - 0.5, y + h + 0.12);
  }

  // Grządka: usypany wał ziemi z grudkami.
  function soilRow(B, x, y, z, len) {
    T.soil(x, z, len + 0.5, 1.25, y);
    const sx = Math.round(len * 5), sz = 8, pos = [], nor = [], col = [], mat = [], uv = [], idx = [], c = new THREE.Color();
    const H = (u, v) => 0.24 * Math.pow(Math.max(0, 1 - Math.abs(v) ** 2.6), 0.8) * T.smooth(0, 0.35, (1 - Math.abs(u)) * len * 0.5) * (0.82 + 0.36 * T.noise(u * len * 1.7 + z, v * 2.2, 4)) - 0.03;
    for (let i = 0; i <= sx; i++) for (let j = 0; j <= sz; j++) {
      const u = (i / sx) * 2 - 1, v = (j / sz) * 2 - 1, e = 0.02;
      pos.push(x + (u * len) / 2, y + H(u, v), z + v * 0.56);
      const nx = -(H(u + e, v) - H(u - e, v)) / (e * len), nz = -(H(u, v + e) - H(u, v - e)) / (e * 1.12), l = Math.hypot(nx, 1, nz);
      nor.push(nx / l, 1 / l, nz / l);
      c.set(P.soil).multiplyScalar(0.85 + 0.35 * T.noise(u * 9, v * 3, 8));
      col.push(Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b), 0.72 + 0.28 * T.smooth(0.0, 0.2, H(u, v)));
      mat.push(G.textures.LAYER.dirt / 255, 0.65, 0.95, 0); uv.push(-1000, 0);
      if (i < sx && j < sz) { const a = i * (sz + 1) + j; idx.push(a, a + 1, a + sz + 1, a + 1, a + sz + 2, a + sz + 1); }
    }
    B.raw('solid', x, { position: new Float32Array(pos), normal: new Float32Array(nor), aCol: new Float32Array(col), aMat: new Float32Array(mat), aUv: new Float32Array(uv), index: idx });
    for (let i = 0; i < len * 4; i++) B.sphere(pick([P.soil, P.soilDark, 0x8a5c3c]), x + R(-0.5, 0.5) * (len - 0.2), y + R(0.0, 0.2), z + R(-0.55, 0.55), R(0.04, 0.09), R(0.03, 0.06), R(0.04, 0.09), 0, 0, 0, { detail: 'tiny', tex: 'dirt', det: 1, noGround: true });
  }

  function stump(B, x, y, z, r = 0.6, h = 1.2) {
    T.contact(x, y, z, r * 1.5, 0.65, 0.45);
    B.taper(0x8f6646, x, y + h / 2, z, r * 0.99, r * 1.1, h, 0, 0.5, 0, { ...BARK, det: 0.95, seg: 30, hseg: 6, uv: 'cyl', rad: r * 1.25, vs: 0.24 });
    // Ścięty wierzch ze słojami i obwódką kory.
    B.cyl(0xe0bb88, x, y + h - 0.01, z, r * 0.9, 0.06, 0, 0, 0, { tex: 'wood', det: 0.35, noGround: true });
    B.torus(0x8f6646, x, y + h - 0.02, z, r * 0.95, 0.055, Math.PI / 2, 0, 0, { ...BARK, seg: 30, noGround: true });
    for (const [k, w] of [[0.76, 0.012], [0.6, 0.018], [0.45, 0.012], [0.3, 0.018], [0.14, 0.014]]) B.torus(0xb98a58, x + 0.02, y + h + 0.018, z, r * k, w, Math.PI / 2, 0, 0, { seg: 26, tseg: 5, noGround: true });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + R(-0.2, 0.2), L = r * R(0.7, 1.0);
      B.taper(0x83593b, x + Math.cos(a) * (r * 0.98 + L * 0.28), y + 0.12, z + Math.sin(a) * (r * 0.98 + L * 0.28), 0.05, r * 0.24, L, Math.PI / 2 - 0.42, Math.PI / 2 - a, 0, { ...BARK, seg: 8, uv: 'cyl', rad: 0.15, ao: 0.85, });
    }
    // Hubki na korze i mech od północy.
    for (const [a, yy, s] of [[1.2, 0.55, 0.2], [1.5, 0.42, 0.15], [0.9, 0.3, 0.13], [2.4, 0.75, 0.14]]) if (yy < h) B.sphere(0xd8a673, x + Math.cos(a) * r * 1.02, y + yy * Math.min(1, h), z + Math.sin(a) * r * 1.02, s, s * 0.32, s, 0, 0, 0, { detail: 'low', noGround: true, rough: 0.8 });
    G.plants.moss(B, x, y + h, z, r * 0.95, 0.06);
    G.phys.addCyl(x, z, r, y - 0.5, y + h);
  }

  function crate(B, x, y, z, s = 1, collider = true) {
    B.box(P.wood, x, y + s / 2, z, s, s, s, 0.05, 0, 0, 0, WOOD);
    for (const fz of [1, -1]) for (const k of [1, -1]) plank(B, P.woodDark, x, y + s / 2, z + (fz * s) / 2, s * 1.12, 0.12, 0.05, 0, 0, (k * Math.PI) / 4);
    if (collider) G.phys.addBox(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2);
  }

  // Drewniany mostek z desek wzdłuż osi X.
  function planks(B, x1, x2, z, y, w = 1.6) {
    const n = Math.ceil((x2 - x1) / 0.4);
    for (let i = 0; i < n; i++) plank(B, pick([P.wood, P.woodLight, 0xa97a50]), x1 + 0.2 + i * ((x2 - x1 - 0.4) / Math.max(1, n - 1)), y - 0.09, z, 0.36, 0.14, w + R(-0.06, 0.06), 0, 0, R(-0.02, 0.02), { noGround: true });
    for (const s of [-1, 1]) plank(B, P.woodDark, (x1 + x2) / 2, y - 0.22, z + s * (w / 2 - 0.15), x2 - x1, 0.12, 0.12, 0, 0, 0, { noGround: true });
    G.phys.addBox(x1, y - 0.3, z - w / 2, x2, y, z + w / 2);
  }

  function lily(B, x, z, s = 1, withFlower = false) {
    const n = 1 + Math.floor(R(1, 3.4));
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU), d = i ? R(0.55, 0.85) * s : 0, k = (i ? R(0.4, 0.75) : 1) * s;
      B.add(G.plants.GEO.pad, pick([0x5fa744, 0x77b84d, 0x4c9641]), x + Math.cos(a) * d, 0.035, z + Math.sin(a) * d, 0.55 * k, 0.55 * k, 0.55 * k, 0, R(0, TAU), 0, { kind: 'leaf', sway: 0, flutter: 0.03, trans: 0.35 });
    }
    if (withFlower) G.plants.lotus(B, x + 0.12 * s, 0.05, z + 0.05, 0.3 * s);
  }

  // Norka Tuptusia: trawiasty kopczyk z okrągłymi drzwiami, oknem i kominkiem.
  function burrow(B, x, y, z) {
    T.contact(x, y, z, 2.3, 0.5, 0.3);
    // Kopczyk z darni (nierówna półkula), porośnięty tą samą trawą co łąka.
    const g = new THREE.SphereGeometry(1, 44, 26), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + (T.fbm(a * 1.6 + 4, b * 1.6, c * 1.6, 3) - 0.5) * 0.12;
      p.setXYZ(i, a * k, b * k, c * k);
      const t = 0.75 + 0.35 * T.noise(a * 3 + 8, b * 3, c * 3);
      col.set([t, t, t * 0.9], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    B.add(g, 0x6ea63a, x, y, z, 2.2, 1.7, 1.8, 0, 0, 0, { owned: true, tex: 'grass', det: 0.9, rough: 0.95 });
    G.plants.mound(B, x, y, z, 2.2, 1.7, 1.8, (n) => !(n.z > 0.72 && Math.abs(n.x) < 0.5));
    // Kamienny portal, drzwi z desek, klamka, okienko.
    const dz = z + 1.6, dy = y + 0.78;
    B.push(x, dy, dz, 0, 1, -0.1);
    B.cyl(0x3a2418, 0, 0, -0.03, 0.66, 0.12, Math.PI / 2, 0, 0, { noGround: true });
    for (let i = 0; i < 5; i++) { const px = (i - 2) * 0.225, hh = 2 * Math.sqrt(Math.max(0, 0.6 * 0.6 - px * px)); plank(B, pick([0xb5563c, 0xc0624a, 0xa84e38]), px, 0, 0.06, 0.205, hh, 0.07, 0, 0, 0, { noGround: true }); }
    for (const yy of [-0.24, 0.26]) B.box(0x4a4340, 0, yy, 0.105, 0.98, 0.07, 0.03, 0.012, 0, 0, 0, { noGround: true, rough: 0.5, tex: 'metal', det: 0.5 });
    B.sphere(0xf2c14e, 0.36, -0.02, 0.15, 0.055, 0.055, 0.055, 0, 0, 0, { noGround: true, metal: 0.8, rough: 0.3, detail: 'low' });
    B.sphere(0xffd890, 0, 0.3, 0.1, 0.15, 0.15, 0.03, 0, 0, 0, { noGround: true, emi: 0.75, exact: true, detail: 'low' });
    for (let i = 0; i < 15; i++) {
      const a = -0.45 + (i / 14) * (Math.PI + 0.9), s = R(0.13, 0.17);
      T.stone(B, Math.cos(a) * 0.79, Math.sin(a) * 0.79, 0.05, s, { sx: 1.05, sy: 0.85, ry: a, color: pick([0xa8a096, 0x989089, 0xb7ae9f]) });
    }
    B.pop();
    for (const [sx, sz, s] of [[-0.55, 0.45, 0.2], [0.5, 0.42, 0.22], [0.0, 0.55, 0.26], [0.12, 1.0, 0.24], [-0.1, 1.45, 0.22]]) T.stone(B, x + sx, y + 0.0, dz + sz, s, { sy: 0.24, sx: 1.3, sz: 1.05, color: 0xaaa297 });
    // Komin z kamyków.
    B.taper(0x9d948a, x + 1.05, y + 1.62, z - 0.35, 0.17, 0.21, 0.7, 0.05, 0, -0.08, { tex: 'rock', det: 1, noGround: true, seg: 12 });
    B.torus(0x857c74, x + 1.08, y + 1.97, z - 0.35, 0.165, 0.045, Math.PI / 2, 0, 0, { tex: 'rock', noGround: true });
    for (let i = 0; i < 6; i++) blossom(B, x - 1.5 + i * 0.6, y + 1.26 - Math.abs(i - 2.5) * 0.13, z + 1.13 + (i % 2) * 0.1, pick([P.flowerPink, P.flowerWhite, P.flowerYellow]), 1.25, 0.9);
    lantern(B, x - 1.45, y, z + 2.0, 0.2, 1.3);
    G.phys.addCyl(x, z, 1.9, y - 1, y + 1.45);
  }

  return { treeSpots, lamps, shoreBox, shoreCirc, pier, block, island, blossom, flower, grass, bush, tree, rock, fence, sign, lantern, carrot, giantCarrot,
    soilRow, stump, crate, planks, plank, lily, burrow, carrotGeo };
})();
