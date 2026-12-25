'use strict';
// Królik (Tuptuś i przyjaciele): szkielet z giętkim kręgosłupem (zadek, klatka piersiowa, głowa), trzyczęściowe łapy,
// uszy z dwóch segmentów, powieki, ruchomy nosek i żuchwa. Kształt jest w bunnymesh.js, umaszczenie w tuptus.js,
// a cały ruch (kicanie, skoki, mruganie, mycie, sen) w hop.js.
// Model patrzy wzdłuż +Z; root = pozycja i obrót, pivot = środek ciała: pochylenie, przechył i zgniatanie.
G.Rabbit = class {
  // o: { hero, coat, scale, acc, accColor, shadow }; coat = umaszczenie z G.COATS (domyślnie Tuptuś).
  // Bohater ma dwie wersje siatek: bardzo dokładną na zbliżenia i lżejszą na zwykłą rozgrywkę (przełącza je lod).
  constructor(o = {}) {
    const BG = G.bunnyGeo, V = (x, y, z) => new THREE.Vector3(x, y, z), J = G.hop.JOINT;
    const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Object3D(); g.position.set(x, y, z); parent.add(g); return g; };
    this.root = new THREE.Group();
    this.pivot = grp(this.root, 0, 0.42, 0);
    const K = (this.kit = new G.fur.Kit());

    // ---------- Kręgosłup: zadek i klatka piersiowa zginają się osobno, głowa wyrasta z klatki ----------
    this.bodyG = grp(this.pivot);
    this.hip = grp(this.bodyG, J.HIP.x, J.HIP.y, J.HIP.z);
    this.chest = grp(this.bodyG, J.CHEST.x, J.CHEST.y, J.CHEST.z);
    const bHead = grp(this.chest, BG.NECK.x - J.CHEST.x, BG.NECK.y - J.CHEST.y, BG.NECK.z - J.CHEST.z);
    this.headBone = bHead; this.neck = bHead.position.clone();
    // Układ „środka głowy” (akcesoria i łapki przy myciu pyszczka).
    this.headG = grp(bHead, BG.HEAD.x - BG.NECK.x, BG.HEAD.y - BG.NECK.y, BG.HEAD.z - BG.NECK.z);
    // Łapy: węzły od razu w pozie spoczynkowej, bo z niej powstaje siatka.
    this.legs = G.hop.makeLegs(this, grp);

    // Punkt na powierzchni głowy w danym kierunku (pozycja + normalna z funkcji kształtu).
    const onSurf = (dir, from = BG.HEAD) => { const s = BG.surf(from, dir); return { p: s.p.clone().sub(BG.NECK), n: s.n.clone() }; };

    // ---------- Rzeźba i futro (this.eyes, nose, pads, jaw, tongue, ears, tail, fit) ----------
    const look = G.sculptBunny(this, { K, V, grp, bHead, onSurf, BG, scarf: o.acc === 'scarf' ? G.Rabbit.SCARF : null }, G.COATS[o.coat || 'tuptus']);
    if (o.acc) this._accessory(o.acc, o.accColor);

    // ---------- Dwie siatki na wspólnym szkielecie ----------
    this.root.updateMatrixWorld(true);
    const id = o.hero ? 0 : 0.5, scale = o.scale ?? 1.14; // zwarta sylwetka Tuptusia: trochę większa, żeby nie ginęła w zieleni
    const near = o.hero ? { fur: K.merge('fur'), face: K.merge('face').plain } : null, far = { fur: K.merge('fur', true), face: K.merge('face', true).plain }, skel = new THREE.Skeleton(K.bones);
    this.furM = G.fur.furMats({ id, scale, ...look.fur });
    this.faceM = G.fur.faceMat({ id, iris: look.iris, iris2: look.iris2, eyeN: look.eyeN });
    const pr = G.fur.pair((near || far).fur, this.furM, () => (o.hero ? G.fur.Q.hero : G.fur.Q.npc), THREE.SkinnedMesh);
    this.fur = pr.skin; this.hair = pr.hair;
    this.face = new THREE.SkinnedMesh((near || far).face, this.faceM);
    for (const m of [this.fur, this.hair, pr.hull, this.face]) { this.root.add(m); m.boundingSphere = new THREE.Sphere(V(0, 0.6, 0), 1.7); m.updateMatrixWorld(true); m.bind(skel, m.matrixWorld); }
    // Odległość od kamery wybiera siatki (z małym zapasem, żeby nie migały na granicy).
    this.isNear = !!near;
    this.lod = (d) => {
      if (!near || this.isNear === d < (this.isNear ? 11 : 10)) return;
      this.isNear = !this.isNear;
      const g = this.isNear ? near : far;
      this.fur.geometry = pr.hull.geometry = g.fur.plain; this.hair.geometry = g.fur.shells; this.face.geometry = g.face;
    };
    this.face.renderOrder = -4; this.fur.renderOrder = -3; // bohater najpierw: zasłania trawę i oszczędza jej rysowanie
    if (!o.hero) this.face.layers.set(2); // w falującym odbiciu nie widać oczu przyjaciół
    this.shadowGeo = far.fur.plain;
    if (o.shadow !== false) G.gfx.castDynamic(this.fur, far.fur.plain);
    delete this.kit;
    this.root.scale.setScalar(scale);
    bHead.scale.setScalar(this.fit.head); // dopiero po związaniu siatki z kośćmi

    // ---------- Miny ----------
    this.base = 'smile'; this.expr = ''; this.exprT = 0;
    this.eyeLook = new THREE.Vector2();
    // Wywołania zwrotne: onStep(rodzaj) przy każdym kicu, onZzz we śnie, onFlap przy machnięciu uszami, onShake przy otrzepywaniu.
    this.onStep = this.onZzz = this.onFlap = this.onShake = null;
    this.initMotion();
    this.setExpr('smile');
  }

  // Koniuszek ucha i punkt niżej na uchu w świecie (do smug powietrza za uszami).
  earTip(i, outTip, outMid) {
    const b1 = this.ears[i].b1;
    outTip.set(0, this.fit.tipA, 0); b1.localToWorld(outTip);
    outMid.set(0, this.fit.tipB, 0); b1.localToWorld(outMid);
  }

  // Dodatki przyjaciół: części twarzy przypięte do głowy albo klatki piersiowej.
  _accessory(kind, color) {
    const S = G.GEO, K = this.kit, F = G.plants.GEO;
    const node = (parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.Object3D(); g.position.set(x, y, z); g.rotation.set(rx, ry, rz); parent.add(g); return g; };
    const P = (n, geo, col, rough, ...a) => K.part('face', n, geo, { col, rough }, ...a);
    const col = (hex, l) => new THREE.Color(hex).offsetHSL(0, 0, l).getHex();
    if (kind === 'bow') {
      const c = color ?? 0xe8527f, g = node(this.headG, 0.15, 0.285, 0.02, 0.1, 0.3, -0.5);
      for (const s of [-1, 1]) {
        P(g, S.sphereMid, c, 0.55, s * 0.105, 0.01, 0, 0.1, 0.075, 0.045, 0, 0, s * 0.28);
        P(g, S.sphereMid, col(c, -0.1), 0.6, s * 0.1, 0.01, 0.032, 0.062, 0.042, 0.02, 0, 0, s * 0.28);
        P(g, S.sphereMid, col(c, -0.03), 0.55, s * 0.06, -0.09, 0.0, 0.036, 0.085, 0.016, 0, 0, s * 0.5);
      }
      P(g, S.sphereMid, col(c, 0.04), 0.5, 0, 0, 0.014, 0.042, 0.05, 0.045);
    } else if (kind === 'scarf') {
      // Szalik leży w zgięciu między głową a tułowiem: nisko pod brodą, wysoko na karku.
      const c = color ?? 0x3f93d8, w = 0xf4ead8, r = G.Rabbit.SCARF, n = node(this.chest, 0, r.y - this.chest.position.y, r.z - this.chest.position.z, r.tilt);
      // Dzianina: płaska pętla w prążki, z jasnym brzegiem.
      const ring = new THREE.TorusGeometry(r.R, 0.05, 9, 132), rp = ring.attributes.position, blue = new THREE.Color(c), pale = new THREE.Color(w), mix = new THREE.Color(), edge = new Float32Array(rp.count);
      for (let i = 0; i < rp.count; i++) {
        const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), a = Math.atan2(y, x), q = Math.hypot(x, y) - r.R, k = 1 + 0.16 * Math.cos(a * 33);
        edge[i] = Math.abs(z) / 0.05;
        rp.setXYZ(i, Math.cos(a) * (r.R + q * k) * r.wide, Math.sin(a) * (r.R + q * k), z * 1.75 * (1 + 0.1 * Math.sin(a * 3 + 1)));
      }
      ring.computeVertexNormals();
      K.part('face', n, ring, { col: (i) => mix.copy(blue).multiplyScalar(0.9 + 0.12 * Math.cos(Math.atan2(rp.getY(i), rp.getX(i) / r.wide) * 33)).lerp(pale, edge[i] > 0.6 && edge[i] < 0.8 ? 1 : 0), rough: 0.9 });
      const g = node(this.chest, 0.17, -0.1, 0.33, -0.05, 0.3, 0.3);
      P(g, new ADDONS.RoundedBoxGeometry(0.13, 0.26, 0.05, 2, 0.022), c, 0.85, 0, 0, 0);
      for (const y of [-0.04, -0.09]) P(g, new ADDONS.RoundedBoxGeometry(0.134, 0.024, 0.056, 1, 0.01), w, 0.85, 0, y, 0);
      for (let i = 0; i < 5; i++) P(g, S.cylLow, w, 0.9, -0.05 + i * 0.025, -0.15, 0, 0.008, 0.05, 0.008);
      P(g, S.sphereMid, col(c, 0.04), 0.8, 0, 0.13, 0.0, 0.07, 0.055, 0.05);
    } else if (kind === 'flower') {
      const g = node(this.headG, -0.14, 0.262, 0.1, 0.85, 0, 0.45), c = color ?? 0x9a72ea;
      P(g, F.cosmos, c, 0.6, 0, 0.0, 0, 0.13, 0.13, 0.13);
      P(g, F.cosmos, col(c, 0.07), 0.6, 0, 0.014, 0, 0.1, 0.1, 0.1, 0, 0.45, 0);
      P(g, F.dome, G.PAL.flowerYellow, 0.6, 0, 0.012, 0, 0.036, 0.034, 0.036);
      for (const a of [2.4, 3.6]) P(g, F.leaf, 0x5da04a, 0.6, 0, -0.012, 0, 0.17, 0.17, 0.17, 0, a, 0);
    } else if (kind === 'leaf') {
      const g = node(this.headG, 0.02, 0.3, 0.07, 0.75, 0.25, -0.12), c = color ?? 0x6cb84a;
      for (const [a, s] of [[0, 0.32], [1.0, 0.23], [-1.0, 0.23]]) P(g, F.leaf, col(c, a * 0.02), 0.55, 0, 0, 0, s, s, s, 0.12, a, 0);
      P(g, S.cylLow, 0x4f8038, 0.7, 0, 0.03, -0.03, 0.01, 0.09, 0.01, -0.5, 0, 0);
    }
  }

  // Wyraz twarzy: base = trwały, inny z dur > 0 wraca po czasie do bazowego.
  setExpr(name, dur = 0) {
    if (dur > 0) { this.expr = name; this.exprT = dur; } else { this.base = name; }
    this._applyExpr(dur > 0 ? name : (this.exprT > 0 ? this.expr : name));
  }
  _applyExpr(name) { this._shown = name; }
};
// Miny to położenie powiek (up: górna, lo: dolna; 0 = otwarte, 1 = zamknięte, poniżej zera = szeroko rozwarte) i żuchwy (jaw).
G.Rabbit.EXPR = {
  smile: { up: 0.05, lo: 0, jaw: 0 }, joy: { up: 0.4, lo: 0.42, jaw: 0.32 }, wow: { up: -0.14, lo: -0.1, jaw: 0.22 }, hurt: { up: 0.95, lo: 0.8, jaw: 0.3 }, sad: { up: 0.3, lo: 0.04, jaw: 0 },
  sleep: { up: 1, lo: 1, jaw: 0 }, wash: { up: 1, lo: 1, jaw: 0 }, yawn: { up: 0.94, lo: 0.85, jaw: 1 },
};
// Pętla szalika w przestrzeni ciała: środek (y, z), promień, poszerzenie na boki i pochylenie. Futro pod nią jest przygniecione.
G.Rabbit.SCARF = { y: 0.185, z: 0.175, R: 0.3, wide: 1.2, tilt: -0.86 };
