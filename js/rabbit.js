'use strict';
// Królik (Tuptuś i przyjaciele): jedna gładka bryła ciała z kośćmi tułowia i głowy, pyszczek z rozdwojoną
// wargą, uszy-miseczki z dwóch segmentów, królicze łapy. Animacje oparte na sprężynach (z lekkim
// „dobiciem”), do tego naturalne zachowania: ruszanie noskiem, nasłuchiwanie uszami, mycie pyszczka,
// drapanie się za uchem, „słupek” na widok czegoś ciekawego i leżenie na boku z nudów.
// Model patrzy wzdłuż +Z; root = pozycja i obrót, pivot = zgniatanie, przechyły i podskoki.

// Interpolacja po klatkach kluczowych [faza, wartość] z łagodnym przejściem.
function rabbitKeys(ph, kf) {
  for (let i = 0; i < kf.length - 1; i++) {
    const [a, va] = kf[i], [b, vb] = kf[i + 1];
    if (ph >= a && ph <= b) {
      let t = (ph - a) / (b - a || 1);
      t = t * t * (3 - 2 * t);
      return va + (vb - va) * t;
    }
  }
  return kf[kf.length - 1][1];
}
// Jeden „kic” (faza 0..1). rotation.x: biodro + = noga do tyłu, pięta + = palce w dół, przednia łapa − = do przodu.
const HOP = {
  hip: [[0, -0.32], [0.08, -0.42], [0.3, 1.0], [0.62, 0.72], [0.88, -0.62], [1, -0.32]],
  heel: [[0, 0.32], [0.08, 0.42], [0.3, 0.78], [0.62, 0.3], [0.88, 0.56], [1, 0.32]],
  front: [[0, 0.35], [0.14, -0.78], [0.48, -0.55], [0.62, -0.12], [0.9, 0.45], [1, 0.35]],
  pitch: [[0, 0.04], [0.14, -0.15], [0.45, 0.0], [0.62, 0.16], [0.86, 0.05], [1, 0.04]],
};

G.Rabbit = class {
  constructor(o = {}) {
    const P = G.PAL, S = G.GEO, BG = G.bunnyGeo;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Object3D(); g.position.set(x, y, z); parent.add(g); return g; };
    this.root = new THREE.Group();
    this.pivot = grp(this.root, 0, 0.42, 0);
    const K = (this.kit = new G.fur.Kit());

    // ---------- Kolory futra ----------
    const WARM = new THREE.Color(0.85, 0.78, 0.67), bodyC = new THREE.Color(o.body ?? P.bunny).multiply(WARM), accC = new THREE.Color(o.accent ?? P.bunnyGray).multiplyScalar(0.92);
    const pinkC = new THREE.Color(o.pink ?? P.bunnyPink), padC = new THREE.Color(P.bunnyPad).multiplyScalar(0.9);
    const back = bodyC.clone().multiplyScalar(0.8).lerp(accC, 0.1), belly = bodyC.clone().lerp(new THREE.Color(0xffffff), 0.38).multiplyScalar(0.98);
    const DARK = 0x3a2418, sm = G.terrain.smooth, _c = new THREE.Color(), tmp = V();

    // ---------- Szkielet: tułów i głowa ----------
    this.bodyG = grp(this.pivot);
    const bRoot = grp(this.bodyG);
    const bHead = grp(bRoot, BG.NECK.x, BG.NECK.y, BG.NECK.z);
    this.headBone = bHead;
    // Układ „środka głowy” (na akcesoria przyjaciół).
    this.headG = grp(bHead, BG.HEAD.x - BG.NECK.x, BG.HEAD.y - BG.NECK.y, BG.HEAD.z - BG.NECK.z);

    // Przyklejanie elementów do powierzchni głowy (pozycja + normalna z funkcji kształtu).
    const Z = V(0, 0, 1);
    const onSurf = (dir, from = BG.HEAD) => { const s = BG.surf(from, dir); return { p: s.p.clone().sub(BG.NECK), n: s.n.clone() }; };
    const place = (s, inset = 0) => { const g = grp(bHead); g.position.copy(s.p).addScaledVector(s.n, -inset); g.quaternion.setFromUnitVectors(Z, s.n); return g; };

    // Oczy: szklista kopułka (tęczówkę, źrenicę i błyski maluje shader); łuki radości ∩ i zamknięte ∪.
    const arcGeo = new THREE.TorusGeometry(0.065, 0.015, 8, 18, Math.PI);
    const eyeS = onSurf(V(0.44, 0.2, 0.88));
    this.eyes = [-1, 1].map((s) => {
      const g = place(onSurf(V(s * 0.44, 0.2, 0.88)), 0.03);
      const open = grp(g), happy = grp(g, 0, -0.01, 0.036), closed = grp(g, 0, 0.02, 0.036);
      K.part('face', open, S.sphereMid, { col: 0x000000, eye: true }, 0, 0, 0, 0.09, 0.112, 0.056);
      K.part('face', happy, arcGeo, { col: DARK, rough: 0.4 });
      K.part('face', closed, arcGeo, { col: DARK, rough: 0.4 }, 0, 0, 0, 1, 1, 1, 0, 0, Math.PI);
      return { g, open, happy, closed, on: true, big: 1 };
    });
    const eyeP = this.eyes.map((e) => e.g.position.clone().add(BG.NECK));

    // Różowy nosek nad rowkiem pyszczka (osobny węzeł, żeby mógł się ruszać).
    const nS = onSurf(V(0, 0.55, 0.85), BG.MUZZLE);
    this.nose = place(nS, 0.006);
    K.part('face', this.nose, S.sphereMid, { col: P.bunnyNose, rough: 0.28 }, 0, 0.003, 0, 0.038, 0.024, 0.022);
    K.part('face', this.nose, S.sphereLow, { col: P.bunnyNose, rough: 0.28 }, 0, -0.012, 0, 0.018, 0.018, 0.018);
    K.part('face', this.nose, S.sphereLow, { col: 0xffffff, rough: 0.2 }, 0.012, 0.011, 0.016, 0.0085, 0.006, 0.006);

    // Usta: kreska spod noska i dwa łuki – królicza warga w kształcie „Y”.
    const mS = onSurf(V(0, -0.12, 1), BG.MUZZLE);
    this.mouthG = place(mS, -0.006);
    const lipGeo = new THREE.TorusGeometry(0.026, 0.0068, 6, 16, Math.PI), line = { col: DARK, rough: 0.45 };
    const lip = (x) => { const g = grp(this.mouthG, x, -0.004, 0.002); K.part('face', g, lipGeo, line); return g; };
    this.mouth = { lipL: lip(-0.025), lipR: lip(0.025), o: grp(this.mouthG, 0, -0.03, 0.004) };
    K.part('face', this.mouthG, S.cylLow, line, 0, 0.018, 0.003, 0.006, 0.042, 0.006);
    K.part('face', this.mouth.o, S.sphereMid, { col: 0x5a2230, rough: 0.5 });
    // Wąsiki.
    const wh = new THREE.CylinderGeometry(0.0006, 0.0022, 0.27, 4, 1);
    wh.translate(0, 0.135, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) K.part('face', this.mouthG, wh, { col: 0xfff6ea, rough: 0.6 }, s * 0.085, 0.012 - i * 0.016, -0.03, 1, 1, 1, 0.35 - i * 0.02, 0, -s * (1.28 + i * 0.2));
    if (o.blush) for (const s of [-1, 1]) K.part('face', place(onSurf(V(s * 0.8, -0.25, 0.6)), -0.012), S.sphereLow, { col: 0xf7a0b0, rough: 0.9 }, 0, 0, 0, 0.05, 0.03, 0.012);

    // ---------- Futro: ciało ----------
    const noseP = nS.p.clone().add(BG.NECK), mouthP = mS.p.clone().add(BG.NECK), body = BG.body(), shade = body.attributes.shade, off = V(0, 0.42, 0);
    K.part('fur', this.bodyG, body, {
      bones: [bRoot, bHead],
      col: (i, p) => {
        tmp.copy(p).sub(off);
        _c.copy(back).lerp(belly, shade.getX(i));
        // Karmelowy grzbiet i zadek, czubek głowy przechodzący w uszy, jaśniejsze obwódki oczu.
        _c.lerp(accC, 0.66 * sm(-0.26, 0.2, tmp.y) * sm(0.06, -0.42, tmp.z) + 0.42 * sm(0.34, 0.5, tmp.y) * sm(0.5, 0.2, tmp.z));
        const e = Math.min(tmp.distanceTo(eyeP[0]), tmp.distanceTo(eyeP[1]));
        return _c.lerp(belly, 0.75 * sm(0.22, 0.12, e));
      },
      // Cień pod brzuszkiem i w fałdzie między głową a tułowiem.
      ao: (i, p, n) => {
        tmp.copy(p).sub(off);
        const f = (tmp.z - 0.1 + 0.36 * tmp.y) / 0.095;
        return (1 - 0.45 * sm(0.1, -0.95, n.y)) * (1 - 0.42 * Math.exp(-f * f));
      },
      len: (i, p) => {
        tmp.copy(p).sub(off);
        const e = Math.min(tmp.distanceTo(eyeP[0]), tmp.distanceTo(eyeP[1])), m = Math.min(tmp.distanceTo(noseP), tmp.distanceTo(mouthP) * 0.9);
        const chest = sm(-0.02, 0.2, tmp.z) * sm(0.05, -0.12, tmp.y);
        const cheek = sm(0.2, 0.32, Math.abs(tmp.x)) * sm(0.05, 0.25, tmp.z);
        return (0.046 + 0.02 * chest + 0.012 * cheek - 0.014 * sm(0.3, 0.45, tmp.y)) * (0.05 + 0.95 * sm(0.1, 0.215, e)) * (0.1 + 0.9 * sm(0.04, 0.25, m));
      },
    });

    // Uszy: miseczki z grubszym brzegiem, dwa segmenty (nasada + koniuszek na osobnej kości).
    const earG = BG.ear(0xffffff, 0xffffff), pinkA = earG.attributes.pink, inner = pinkC.clone().multiplyScalar(0.92);
    this.ears = [-1, 1].map((s) => {
      const es = onSurf(V(s * 0.42, 1, -0.22));
      const pv = grp(bHead);
      pv.position.copy(es.p).addScaledVector(es.n, -0.05);
      const b0 = grp(pv), b1 = grp(b0, 0, 0.3, 0);
      const base = pv.position.y + BG.NECK.y + 0.42;
      K.part('fur', b0, earG, { bones: [b0, b1], len: (i) => 0.026 - 0.02 * pinkA.getX(i), ao: (i, p) => 1 - 0.5 * pinkA.getX(i) * sm(0.34, 0.02, p.y - base), thin: (i, p) => sm(0.04, 0.24, p.y - base) * (0.55 + 0.45 * pinkA.getX(i)),
        col: (i, p) => _c.copy(bodyC).lerp(accC, sm(0.0, 0.3, p.y - base)).multiplyScalar(1 - 0.22 * sm(0.45, 0.68, p.y - base)).lerp(inner, pinkA.getX(i)) });
      K.part('fur', pv, S.sphereFur, { col: bodyC, len: 0.045 }, 0, 0.02, 0, 0.085, 0.065, 0.065);
      return { s, pv, b0, b1, x: -0.25, z: 0.22, vx: 0, vz: 0, tx: 0, tz: 0, tvx: 0, tvz: 0, yaw: 0, yawV: 0, yawT: 0, yawTimer: Math.random() * 2 };
    });

    // Puszysty ogonek na okrągłym zadku.
    const ts = BG.surf(V(0, 0.05, -0.4), V(0, 0.35, -1));
    this.tail = grp(this.bodyG);
    this.tail.position.copy(ts.p).addScaledVector(ts.n, 0.03);
    K.part('fur', this.tail, S.sphereFur, { col: (i, p, n) => _c.copy(accC).lerp(belly, sm(-0.2, 0.7, -n.z * 0.6 - n.y * 0.5 + 0.2)), len: 0.08 }, 0, 0.01, -0.02, 0.125);

    // ---------- Łapy ----------
    // Od spodu łapki futro jest krótkie, żeby nie zasłaniało różowych poduszeczek.
    const sock = (y0, y1) => (i, p) => _c.copy(bodyC).lerp(accC, sm(y0, y1, p.y)), sole = (l) => (i, p, n) => l * (0.08 + 0.92 * sm(-0.92, -0.4, n.y));
    const legAo = (i, p) => 0.55 + 0.45 * sm(0.24, 0.07, p.y);
    this.front = [-1, 1].map((s) => {
      const rest = V(s * 0.16, -0.27, 0.3);
      const g = grp(this.pivot, rest.x, rest.y, rest.z);
      K.part('fur', g, S.sphereFur, { col: sock(0.19, 0.08), len: sole(0.026), ao: legAo }, 0, -0.1, 0.02, 0.08, 0.068, 0.105);
      K.part('fur', g, S.sphereFur, { col: bodyC, len: 0.04, ao: legAo }, 0, 0.0, -0.03, 0.085, 0.11, 0.09);
      for (const k of [-1, 0, 1]) K.part('fur', g, S.sphereToe, { col: accC, len: sole(0.014) }, k * 0.038, -0.112, 0.102 - Math.abs(k) * 0.014, 0.028, 0.03, 0.03);
      K.part('face', g, S.sphereMid, { col: padC, rough: 0.6 }, 0, -0.163, 0.035, 0.046, 0.016, 0.06);
      return { g, s, a: 0.35, rest };
    });
    this.hind = [-1, 1].map((s) => {
      const hip = grp(this.pivot, s * 0.23, -0.1, -0.3), heel = grp(hip, s * 0.02, -0.2, -0.05);
      K.part('fur', hip, S.sphereFur, { col: (i, p) => _c.copy(back).lerp(accC, 0.45 * sm(0.24, 0.46, p.y)).lerp(belly, sm(0.38, 0.16, p.y) * 0.5), len: 0.048 }, s * 0.01, -0.06, 0.02, 0.135, 0.175, 0.195);
      K.part('fur', heel, S.sphereFur, { col: (i, p) => _c.copy(accC).lerp(bodyC, sm(0.1, 0.2, p.y) * 0.7), len: sole(0.024) }, 0, -0.07, 0.12, 0.09, 0.062, 0.235);
      for (const k of [-1, 0, 1]) K.part('fur', heel, S.sphereToe, { col: accC, len: sole(0.012) }, k * 0.044, -0.082, 0.325 - Math.abs(k) * 0.022, 0.032, 0.034, 0.036);
      K.part('face', heel, S.sphereMid, { col: padC, rough: 0.6 }, 0, -0.127, 0.11, 0.055, 0.017, 0.1);
      for (const k of [-1, 0, 1]) K.part('face', heel, S.sphereLow, { col: padC, rough: 0.6 }, k * 0.042, -0.115, 0.325 - Math.abs(k) * 0.02, 0.02, 0.01, 0.022);
      return { hip, heel, s, h: -0.32, e: 0.32 };
    });
    if (o.acc) this._accessory(o.acc, o.accColor);

    // ---------- Dwie siatki na wspólnym szkielecie ----------
    this.root.updateMatrixWorld(true);
    const id = o.hero ? 0 : 0.5, irisC = new THREE.Color(o.iris ?? P.bunnyIris);
    const fg = K.merge('fur'), cg = K.merge('face'), skel = new THREE.Skeleton(K.bones);
    this.furM = G.fur.furMats({ id, scale: o.scale ?? 1 });
    this.faceM = G.fur.faceMat({ id, iris: irisC, iris2: irisC.clone().lerp(new THREE.Color(0xffdf9e), 0.5), eyeN: eyeS.n });
    const pr = G.fur.pair(fg, this.furM, () => (o.hero ? G.fur.Q.hero : G.fur.Q.npc), THREE.SkinnedMesh);
    this.fur = pr.skin; this.hair = pr.hair;
    this.face = new THREE.SkinnedMesh(cg.plain, this.faceM);
    for (const m of [this.fur, this.hair, pr.hull, this.face]) { this.root.add(m); m.boundingSphere = new THREE.Sphere(V(0, 0.6, 0), 1.6); m.updateMatrixWorld(true); m.bind(skel, m.matrixWorld); }
    this.face.renderOrder = -4; this.fur.renderOrder = -3; // bohater najpierw: zasłania trawę i oszczędza jej rysowanie
    if (!o.hero) this.face.layers.set(2); // w falującym odbiciu nie widać oczu przyjaciół
    this.shadowGeo = fg.plain;
    if (o.shadow !== false) G.gfx.castDynamic(this.fur, fg.plain);
    delete this.kit;
    if (o.scale) this.root.scale.setScalar(o.scale);
    this.lag = V(); this.lagV = V(); this.prevP = null; this.eyeLook = new THREE.Vector2();
    // ---------- Stan animacji ----------
    this.t = Math.random() * 10;
    this.sq = 0; this.sqV = 0;
    this.ph = 0; this.ball = 0; this.rollAng = 0;
    this.blinkT = 1 + Math.random() * 3; this.blinkLeft = 0;
    this.base = 'smile'; this.expr = ''; this.exprT = 0;
    this.idleT = 0; this.look = 0; this.lookT = 0; this.lookTarget = 0;
    this.prevVy = 0; this.prevYaw = 0; this.prevSpeed = 0;
    this.hy = 0; this.hyV = 0; this.hp = 0; this.hpV = 0; this.hr = 0; this.hrV = 0;
    this.bank = 0; this.bankV = 0; this.sway = 0; this.swayV = 0;
    this.up = 0; this.upV = 0; this.wash = 0; this.washV = 0; this.scr = 0; this.scrV = 0; this.flop = 0; this.flopV = 0;
    this.act = null; this.actT = 0; this.actDur = 0; this.actTimer = 2; this.scrSide = 1; this.flopSide = 1;
    this.noseTimer = 1; this.noseBurst = 0;
    this.onStep = null;
    this.onZzz = null;
    this.onFlap = null; // wywoływane na początku każdego machnięcia uszami w dół
    this.gph = 0; this.glideLift = 0; this.earS = 1; this.earSV = 0; this.prevMode = '';
    this.setExpr('smile');
  }

  // Koniuszek ucha i punkt niżej na uchu w świecie (do smug powietrza za uszami).
  earTip(i, outTip, outMid) {
    const b1 = this.ears[i].b1;
    outTip.set(0, 0.36, 0); b1.localToWorld(outTip);
    outMid.set(0, 0.16, 0); b1.localToWorld(outMid);
  }

  // Dodatki przyjaciół: części twarzy przypięte do głowy albo tułowia.
  _accessory(kind, color) {
    const S = G.GEO, K = this.kit, F = G.plants.GEO;
    const node = (parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.Object3D(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); parent.add(g); return g; };
    const P = (n, geo, col, rough, ...a) => K.part('face', n, geo, { col, rough }, ...a);
    const col = (hex, l) => new THREE.Color(hex).offsetHSL(0, 0, l).getHex();
    if (kind === 'bow') {
      const c = color ?? 0xe8527f, g = node(this.headG, 0.2, 0.335, 0.0, 0.1, 0.3, -0.45);
      for (const s of [-1, 1]) {
        P(g, S.sphereMid, c, 0.55, s * 0.105, 0.01, 0, 0.1, 0.075, 0.045, 0, 0, s * 0.28);
        P(g, S.sphereMid, col(c, -0.1), 0.6, s * 0.1, 0.01, 0.032, 0.062, 0.042, 0.02, 0, 0, s * 0.28);
        P(g, S.sphereMid, col(c, -0.03), 0.55, s * 0.06, -0.09, 0.0, 0.036, 0.085, 0.016, 0, 0, s * 0.5);
      }
      P(g, S.sphereMid, col(c, 0.04), 0.5, 0, 0, 0.014, 0.042, 0.05, 0.045);
    } else if (kind === 'scarf') {
      const c = color ?? 0x3f93d8, w = 0xf4ead8;
      P(this.bodyG, new THREE.TorusGeometry(0.325, 0.075, 12, 30), c, 0.85, 0, 0.0, 0.1, 1, 1, 1, Math.PI / 2 - 0.5, 0, 0);
      const g = node(this.bodyG, 0.2, -0.14, 0.31, 0.25, 0.2, 0.35);
      P(g, new ADDONS.RoundedBoxGeometry(0.13, 0.26, 0.05, 2, 0.022), c, 0.85, 0, 0, 0);
      for (const y of [-0.04, -0.09]) P(g, new ADDONS.RoundedBoxGeometry(0.134, 0.024, 0.056, 1, 0.01), w, 0.85, 0, y, 0);
      for (let i = 0; i < 5; i++) P(g, S.cylLow, w, 0.9, -0.05 + i * 0.025, -0.15, 0, 0.008, 0.05, 0.008);
      P(g, S.sphereMid, col(c, 0.04), 0.8, 0, 0.13, 0.0, 0.07, 0.055, 0.05);
    } else if (kind === 'flower') {
      const g = node(this.headG, -0.17, 0.335, 0.05, 0.45, 0, 0.4), c = color ?? 0x9a72ea;
      P(g, F.cosmos, c, 0.6, 0, 0.0, 0, 0.13, 0.13, 0.13);
      P(g, F.cosmos, col(c, 0.07), 0.6, 0, 0.014, 0, 0.1, 0.1, 0.1, 0, 0.45, 0);
      P(g, F.dome, G.PAL.flowerYellow, 0.6, 0, 0.012, 0, 0.036, 0.034, 0.036);
      for (const a of [2.4, 3.6]) P(g, F.leaf, 0x5da04a, 0.6, 0, -0.012, 0, 0.17, 0.17, 0.17, 0, a, 0);
    } else if (kind === 'leaf') {
      const g = node(this.headG, 0.02, 0.385, -0.1, -0.22, 0.25, -0.12), c = color ?? 0x6cb84a;
      for (const [a, s] of [[0, 0.34], [1.0, 0.24], [-1.0, 0.24]]) P(g, F.leaf, col(c, a * 0.02), 0.55, 0, 0, 0, s, s, s, 0.12, a, 0);
      P(g, S.cylLow, 0x4f8038, 0.7, 0, 0.03, -0.03, 0.01, 0.09, 0.01, -0.5, 0, 0);
    }
  }

  // Wyraz twarzy: base = trwały, inny z dur > 0 wraca po czasie do bazowego.
  setExpr(name, dur = 0) {
    if (dur > 0) { this.expr = name; this.exprT = dur; } else { this.base = name; }
    this._applyExpr(dur > 0 ? name : (this.exprT > 0 ? this.expr : name));
  }
  _applyExpr(name) {
    this._shown = name;
    const eyesOpen = !['joy', 'sleep', 'yawn', 'hurt'].includes(name);
    // Części twarzy są w jednej siatce, więc chowamy je, zmniejszając ich „kość” do zera.
    const show = (n, on, x = 1, y = x, z = 1) => (on ? n.scale.set(x, y, z) : n.scale.setScalar(1e-4));
    for (const e of this.eyes) {
      e.on = eyesOpen;
      e.big = name === 'wow' ? 1.12 : name === 'sad' ? 0.92 : 1;
      show(e.open, eyesOpen, e.big);
      show(e.happy, name === 'joy');
      show(e.closed, name === 'sleep' || name === 'yawn' || name === 'hurt');
    }
    const M = this.mouth, openMouth = name === 'wow' || name === 'yawn' || name === 'hurt';
    const lipS = name === 'joy' ? 1.3 : name === 'sleep' ? 0.8 : 1;
    for (const l of [M.lipL, M.lipR]) { show(l, !openMouth, lipS, lipS, lipS); l.rotation.z = name === 'sad' ? 0 : Math.PI; }
    show(M.o, openMouth, name === 'yawn' ? 0.034 : 0.022, name === 'yawn' ? 0.042 : 0.028, 0.012);
  }
  // Natychmiastowe ściśnięcie (lądowanie, odbicie).
  squash(amount) { this.sqV -= amount * 18; }
  // Wybicie do skoku: błyskawiczne przykucnięcie, które sprężyna od razu zamienia w rozciągnięcie.
  jumpKick() { this.sq = Math.min(this.sq, -0.17); this.sqV = 11; }

  // st: { mode, speed, vy, charged, flip, look, noIdle }
  update(dt, st) {
    const u = G.u;
    const mode = st.mode;
    this.t += dt;
    const rnd = (a, b) => a + Math.random() * (b - a);

    // Czasowe miny.
    if (this.exprT > 0) {
      this.exprT -= dt;
      if (this.exprT <= 0) this._applyExpr(this.base);
    }

    // Ruch ciała jako całości (do bezwładności głowy, przechyłów i bujania).
    const yawNow = this.root.rotation.y;
    let dYaw = yawNow - this.prevYaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    this.prevYaw = yawNow;
    const yawRate = dt > 0 ? dYaw / dt : 0;
    const spd = st.speed || 0;
    const acc = dt > 0 ? u.clamp((spd - this.prevSpeed) / dt, -40, 40) : 0;
    this.prevSpeed = spd;
    const dvy = (st.vy || 0) - this.prevVy;
    this.prevVy = st.vy || 0;

    // ---------- Zachowania w bezczynności ----------
    const canIdle = mode === 'idle' && !st.noIdle;
    if (mode === 'idle') this.idleT += dt;
    else {
      if (this.idleT > 0 && ['sleep', 'yawn'].includes(this._shown)) this._applyExpr(this.base);
      this.idleT = 0;
      this.act = null;
    }
    const sleeping = canIdle && this.idleT > 18;
    const interest = canIdle && !sleeping && st.look != null && this.idleT > 0.5;
    if (canIdle && !interest && !sleeping) {
      if (!this.act && this.idleT > 2.5) {
        this.actTimer -= dt;
        if (this.actTimer <= 0) {
          this.act = Math.random() < 0.55 ? 'wash' : 'scratch';
          this.actT = 0;
          this.actDur = this.act === 'wash' ? 2.6 : 1.9;
          this.scrSide = Math.random() < 0.5 ? -1 : 1;
          this.actTimer = rnd(3, 6);
        }
      }
      if (this.act) { this.actT += dt; if (this.actT > this.actDur) this.act = null; }
    } else this.act = null;
    // Miny: mycie z przymkniętymi oczkami, ziewanie, sen.
    if (this.act === 'wash' && this._shown !== 'joy') this._applyExpr('joy');
    if (this.act !== 'wash' && this._shown === 'joy' && this.exprT <= 0 && this.base !== 'joy') this._applyExpr(this.base);
    if (canIdle && this.idleT > 13 && this.idleT < 14.6 && this._shown !== 'yawn') this._applyExpr('yawn');
    if (canIdle && this.idleT >= 14.6 && this.idleT < 18 && this._shown === 'yawn') this._applyExpr(this.base);
    if (sleeping) {
      if (this._shown !== 'sleep') { this._applyExpr('sleep'); this.flopSide = Math.random() < 0.5 ? -1 : 1; }
      if (this.onZzz && Math.floor(this.t * 0.7) !== Math.floor((this.t - dt) * 0.7)) this.onZzz();
    }
    // Wagi póz (sprężyny): słupek, mycie, drapanie, leżenie na boku (z „plaśnięciem”).
    [this.up, this.upV] = u.spring(this.up, this.upV, interest ? 1 : 0, 150, 13, dt);
    [this.wash, this.washV] = u.spring(this.wash, this.washV, this.act === 'wash' ? 1 : 0, 170, 16, dt);
    [this.scr, this.scrV] = u.spring(this.scr, this.scrV, this.act === 'scratch' ? 1 : 0, 170, 16, dt);
    [this.flop, this.flopV] = u.spring(this.flop, this.flopV, sleeping ? 1 : 0, sleeping ? 60 : 220, sleeping ? 5.5 : 18, dt);
    const up = Math.max(0, this.up), wash = Math.max(0, this.wash), scr = Math.max(0, this.scr), flop = this.flop;

    // ---------- Głowa z bezwładnością ----------
    if (canIdle && this.idleT > 3 && !this.act && !interest && !sleeping) {
      this.lookT -= dt;
      if (this.lookT <= 0) { this.lookTarget = this.lookTarget === 0 ? rnd(-0.5, 0.5) : 0; this.lookT = rnd(1.2, 2.6); }
    } else this.lookTarget = 0;
    const lookT = st.look != null && !sleeping ? st.look : this.lookTarget;
    this.hyV -= dYaw * 9;                 // głowa nie nadąża za skrętem ciała
    this.hpV += dvy * 0.045 - acc * 0.006; // przy lądowaniu kiwa się w dół, przy ruszaniu odchyla
    [this.hy, this.hyV] = u.spring(this.hy, this.hyV, lookT, 150, 11, dt);
    [this.hp, this.hpV] = u.spring(this.hp, this.hpV, up * 0.6 + wash * 0.3 + (mode === 'sad' ? 0.15 : 0), 150, 11, dt);
    [this.hr, this.hrV] = u.spring(this.hr, this.hrV, -lookT * 0.25 + scr * 0.35 * this.scrSide, 150, 11, dt);
    this.headBone.rotation.set(this.hp, this.hy, this.hr, 'YXZ');

    // Mruganie.
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkLeft = 0.13; this.blinkT = rnd(1.8, 4.5); }
    if (this.blinkLeft > 0) this.blinkLeft -= dt;
    const blinkS = this.blinkLeft > 0 ? 0.12 : 1;
    for (const e of this.eyes) if (e.on) e.open.scale.y = e.big * blinkS;
    // Spojrzenie: źrenice wyprzedzają ruch głowy, a w spoczynku czasem zerkają na boki.
    if (this.eyeLook) {
      this.glanceT = (this.glanceT ?? 1) - dt;
      if (this.glanceT <= 0) { this.glanceT = rnd(0.8, 3); this.glance = Math.random() < 0.5 ? 0 : rnd(-0.35, 0.35); }
      this.eyeLook.x = u.damp(this.eyeLook.x, u.clamp((lookT - this.hy) * 0.9 + (this.glance || 0), -0.7, 0.7), 16, dt);
      this.faceM.uniforms.uLook.value.copy(this.eyeLook);
      // Futro kładzie się przeciwnie do ruchu i sprężyście wraca.
      const rp = this.root.position;
      if (!this.prevP) this.prevP = rp.clone();
      const L = this.lag, W = this.lagV;
      for (const k of ['x', 'y', 'z']) {
        const v = u.clamp(dt > 0 ? (rp[k] - this.prevP[k]) / dt : 0, -14, 14);
        [L[k], W[k]] = u.spring(L[k], W[k], -v * 0.085, 210, 13, Math.min(dt, 0.03));
      }
      this.prevP.copy(rp);
      this.furM.uniforms.uBend.value.copy(L).clampLength(0, 1.1);
    }

    // Ruszanie noskiem: krótkie serie drgnięć (częściej, gdy coś ciekawego).
    if (mode === 'idle' || mode === 'sad' || up > 0.3) {
      this.noseTimer -= dt * (interest ? 2.5 : 1);
      if (this.noseTimer <= 0) { this.noseBurst = rnd(0.35, 0.7); this.noseTimer = rnd(0.7, 2.4); }
    }
    if (this.noseBurst > 0 && !sleeping) {
      this.noseBurst -= dt;
      const tw = Math.abs(Math.sin(this.t * 34));
      this.nose.scale.set(1 + tw * 0.1, 1 - tw * 0.25, 1);
      this.mouthG.scale.set(1, 1 - tw * 0.12, 1);
    } else { this.nose.scale.set(1, 1, 1); this.mouthG.scale.set(1, 1, 1); }

    // ---------- Szybowanie: zamaszyste machnięcia jak u ptaka ----------
    const gliding = mode === 'glide';
    let gSpread = 0, gPitch = 0;
    if (gliding) {
      if (this.prevMode !== 'glide') { this.gph = 0; if (this.onFlap) this.onFlap(); }
      this.gph += dt * 2.6;
      if (this.gph >= 1) { this.gph -= 1; if (this.onFlap) this.onFlap(); }
      const D = 0.36, gp = this.gph;
      const down = gp < D;
      const k = down ? gp / D : (gp - D) / (1 - D);
      const e = k * k * (3 - 2 * k);
      gSpread = down ? 0.45 + 1.6 * e : 2.05 - 1.6 * e;
      gPitch = down ? -0.05 + 0.3 * e : 0.25 - 0.3 * e;
      this.glideLift = down ? e : 1 - e;
    } else this.glideLift = u.damp(this.glideLift, 0, 8, dt);
    this.prevMode = mode;

    // ---------- Zgniatanie i rozciąganie (sprężyna z wyraźnym dobiciem) ----------
    let target = 0;
    if (mode === 'crouch') target = st.charged ? -0.3 + Math.sin(this.t * 40) * 0.015 : -0.22;
    else if (mode === 'jump') target = Math.min(0.2, Math.max(0, st.vy) * 0.016);
    else if (mode === 'fall') target = 0.05;
    else if (gliding) target = -0.06 + this.glideLift * 0.1;
    else if (this._shown === 'yawn') target = 0.07;
    [this.sq, this.sqV] = u.spring(this.sq, this.sqV, target, 320, 9, dt);
    const breathe = (mode === 'idle' || mode === 'sit' || mode === 'sad')
      ? Math.sin(this.t * (sleeping ? 1.7 : 2.8)) * (sleeping ? 0.03 : 0.016) : 0;
    const sy = 1 + this.sq + breathe;
    const sxz = 1 - this.sq * 0.55 - breathe * 0.4;

    // ---------- Kicanie ----------
    let hopY = 0, pitch = 0;
    const running = mode === 'run';
    let hipT = -0.32, heelT = 0.32, frontT = 0.1, legRate = 16;
    if (running) {
      const prev = this.ph;
      this.ph = (this.ph + dt * (2.2 + spd * 0.3)) % 1;
      const ph = this.ph;
      const air = u.clamp((ph - 0.06) / 0.6, 0, 1);
      hopY = Math.sin(air * Math.PI) * (0.05 + spd * 0.013);
      const k = Math.min(1, spd / 4);
      pitch = rabbitKeys(ph, HOP.pitch) * k;
      hipT = rabbitKeys(ph, HOP.hip) * (0.5 + 0.5 * k);
      heelT = rabbitKeys(ph, HOP.heel);
      frontT = rabbitKeys(ph, HOP.front) * (0.5 + 0.5 * k);
      legRate = 40;
      if (this.onStep && prev < 0.9 && (ph >= 0.9 || ph < prev)) this.onStep();
    } else {
      this.ph = 0;
      if (mode === 'jump') { hipT = 1.0; heelT = 0.75; frontT = -0.7; }
      else if (mode === 'fall') { hipT = -0.15; heelT = 0.1; frontT = -0.35; }
      else if (gliding) { hipT = 0.25 + (1 - this.glideLift) * 0.3; heelT = 0.55; frontT = -0.45 + this.glideLift * 0.2; }
      else if (mode === 'crouch') { hipT = -0.55; heelT = 0.55; frontT = 0.25; }
      else if (mode === 'roll') { hipT = -0.9; heelT = 0.9; frontT = -0.9; }
    }
    // Słupek: tylne łapy płasko na ziemi, przednie przy piersi. Leżenie: łapy wyciągnięte.
    hipT = u.lerp(hipT, 0.2, up); heelT = u.lerp(heelT, 0.68, up); frontT = u.lerp(frontT, -1.35, up);
    hipT = u.lerp(hipT, 0.95, flop); heelT = u.lerp(heelT, 0.15, flop); frontT = u.lerp(frontT, -0.9, flop);

    // ---------- Kulka przy turlaniu ----------
    this.ball = u.damp(this.ball, mode === 'roll' ? 1 : 0, 16, dt);
    if (mode === 'roll') this.rollAng += (spd * dt) / 0.42;
    else {
      const tgt = Math.round(this.rollAng / (Math.PI * 2)) * Math.PI * 2;
      this.rollAng = u.damp(this.rollAng, tgt, 12, dt);
    }
    if (mode === 'swim') hopY = Math.sin(this.t * 4) * 0.03;
    if (gliding) hopY = (this.glideLift - 0.4) * 0.13;

    // ---------- Przechył w zakrętach i bujnięcie przy zatrzymaniu ----------
    const ground = running || mode === 'idle';
    const bankT = u.clamp(-yawRate * 0.05 * Math.min(1, spd / 3), -0.32, 0.32) + scr * 0.2 * this.scrSide;
    [this.bank, this.bankV] = u.spring(this.bank, this.bankV, bankT, 120, 9, dt);
    if (ground) this.swayV -= acc * 0.01;
    [this.sway, this.swayV] = u.spring(this.sway, this.swayV, 0, 110, 7, dt);

    this.bodyG.scale.set(1, 1 + this.ball * 0.04, 1 - this.ball * 0.32);
    const flip = st.flip ? -(1 - (1 - st.flip) ** 2) * Math.PI * 2 : 0;
    const pitchAll = this.rollAng + pitch + (gliding ? 0.1 - (this.glideLift - 0.5) * 0.1 : 0) + flip + this.sway - up * 0.85 - wash * 0.32;
    this.pivot.rotation.set(pitchAll, 0, this.bank + flop * 1.28 * this.flopSide);
    this.pivot.position.y = 0.42 * sy + hopY + this.ball * 0.02 + up * 0.2 + wash * 0.06;
    this.pivot.scale.set(sxz, sy, sxz);

    // ---------- Tylne łapy ----------
    for (const L of this.hind) {
      let h = hipT, e = heelT;
      if (mode === 'swim') {
        const w = this.t * 11 + L.s * 1.3;
        h = 0.3 + Math.sin(w) * 0.7; e = 0.45 + Math.sin(w + 1) * 0.35;
      }
      // Drapanie za uchem: łapa po stronie ucha unosi się i szybko drapie.
      if (scr > 0.01 && L.s === this.scrSide) {
        h = u.lerp(h, -1.5 + Math.sin(this.t * 24) * 0.28, scr);
        e = u.lerp(e, -0.4, scr);
      }
      L.h = u.damp(L.h, h, legRate, dt);
      L.e = u.damp(L.e, e, legRate, dt);
      L.hip.rotation.x = L.h;
      L.heel.rotation.x = L.e;
      L.hip.scale.setScalar(1 - this.ball * 0.7);
    }
    // ---------- Przednie łapki (przy myciu wędrują do pyszczka i kreślą kółka) ----------
    for (const F of this.front) {
      let a = frontT + (running ? F.s * 0.08 : 0);
      if (mode === 'swim') a = Math.sin(this.t * 11 + (F.s > 0 ? Math.PI : 0)) * 0.6;
      F.a = u.damp(F.a, a, legRate, dt);
      const ph = this.t * 9 + (F.s > 0 ? 0 : 1.2);
      F.g.position.set(
        u.lerp(F.rest.x, F.s * 0.08, wash),
        u.lerp(F.rest.y, 0.02 + Math.sin(ph) * 0.035, wash),
        u.lerp(F.rest.z, 0.5 + Math.cos(ph) * 0.03, wash));
      F.g.rotation.x = u.lerp(F.a, -1.7 + Math.sin(ph) * 0.3, wash);
      F.g.scale.setScalar(1 - this.ball * 0.7);
    }
    // Ogonek podskakuje razem z kicaniem, a w spoczynku czasem drgnie.
    this.tail.rotation.x = running ? Math.sin(this.ph * Math.PI * 2) * 0.25 : Math.sin(this.t * 2) * 0.05 + (Math.sin(this.t * 0.7) > 0.97 ? Math.sin(this.t * 30) * 0.2 : 0);
    this.tail.scale.setScalar(1 - this.ball * 0.5);

    // ---------- Uszy: nasada na sprężynach, koniuszek z opóźnieniem, nasłuchiwanie ----------
    let ex = -0.25, ez = 0.22, tipX = 0.08, tipZ = 0;
    if (running) { ex = -0.5 - spd * 0.05; ez = 0.18; tipX = -0.25; }
    else if (mode === 'jump') { ex = -0.75; ez = 0.15; tipX = -0.3; }
    else if (mode === 'fall') { ex = 0.2; ez = 0.4; tipX = 0.35; }
    else if (gliding) { ex = gPitch; ez = gSpread; tipX = 0.12; }
    else if (mode === 'crouch') { ex = -1.1; ez = 0.55; tipX = 0.2; }
    else if (mode === 'roll') { ex = -1.45; ez = 0.06; tipX = 0; }
    else if (mode === 'swim') { ex = -0.1; ez = 0.42; }
    else if (mode === 'sad') { ex = -0.75; ez = 0.95; tipX = 0.25; tipZ = 0.3; }
    ex = u.lerp(ex, 0.02, up); ez = u.lerp(ez, 0.12, up);
    ex = u.lerp(ex, -0.95, wash); ez = u.lerp(ez, 0.4, wash);
    ex = u.lerp(ex, -1.0, flop); ez = u.lerp(ez, 0.85, flop); tipX = u.lerp(tipX, 0.5, flop); tipZ = u.lerp(tipZ, 0.3, flop);
    [this.earS, this.earSV] = u.spring(this.earS, this.earSV, gliding ? 1.35 : 1, 260, 11, dt);
    const ek = gliding ? 900 : 170, ed = gliding ? 26 : 8;
    const listening = (canIdle || mode === 'sad') && !sleeping && !this.act;
    for (const e of this.ears) {
      if (!gliding) e.vx -= dvy * 0.35;
      if (running && this.ph > 0.6 && this.ph < 0.66) e.vx += 1.2;
      // Nasłuchiwanie: każde ucho obraca się osobno; przy czymś ciekawym oba w jego stronę.
      if (interest) e.yawT = u.clamp(st.look * 0.9, -0.8, 0.8);
      else if (listening) {
        e.yawTimer -= dt;
        if (e.yawTimer <= 0) { e.yawT = Math.random() < 0.35 ? 0 : rnd(-0.75, 0.75); e.yawTimer = rnd(1.2, 3.5); if (Math.random() < 0.5) e.vx += rnd(-5, 5); }
      } else e.yawT = 0;
      [e.yaw, e.yawV] = u.spring(e.yaw, e.yawV, e.yawT, 90, 8, dt);
      let ezE = ez;
      if (scr > 0.01 && e.s === this.scrSide) ezE = u.lerp(ez, 0.9, scr);
      [e.x, e.vx] = u.spring(e.x, e.vx, ex, ek, ed, dt);
      [e.z, e.vz] = u.spring(e.z, e.vz, ezE, ek, gliding ? ed : 9, dt);
      e.pv.rotation.set(e.x, e.yaw, -e.s * e.z, 'XZY');
      e.pv.scale.set(1 + (this.earS - 1) * 0.9, this.earS, 1 + (this.earS - 1) * 0.35);
      // Koniuszek: goni nasadę z opóźnieniem i lekko ją „przestrzeliwuje”.
      [e.tx, e.tvx] = u.spring(e.tx, e.tvx, tipX - e.vx * 0.06, 260, 10, dt);
      [e.tz, e.tvz] = u.spring(e.tz, e.tvz, tipZ - e.vz * 0.06, 260, 10, dt);
      e.b1.rotation.set(e.tx, 0, -e.s * e.tz);
    }
  }
};
