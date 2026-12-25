'use strict';
// Rzeczy do rozbijania i zbierania: dzbanki i skrzynki (z serduszkiem albo ukrytą gwiazdką w środku),
// serduszka leczące Tuptusia oraz złote marchewki schowane w trudno dostępnych miejscach.
G.treasure = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const list = { breakables: [], hearts: [], golds: [] };
  let scene;

  // ---------- Dzbanek: toczony na kole, szkliwiony, z malowanym wzorem ----------
  const POTS = [
    { body: 0xcf6a3a, glaze: 0xe08a52, band: 0xf7e3c4, dot: 0xa84524, shards: [0xcf6a3a, 0xb8552a, 0xe08a52] },
    { body: 0x3f86c4, glaze: 0x62a6dc, band: 0xfdf6e8, dot: 0x24598f, shards: [0x3f86c4, 0x2f6ca5, 0xfdf6e8] },
    { body: 0xeedbb8, glaze: 0xf6e8cc, band: 0xe8648c, dot: 0x5da04a, shards: [0xeedbb8, 0xdcc49a, 0xe8648c] },
  ];
  const PROFILE = [[0.001, 0], [0.2, 0.0], [0.245, 0.02], [0.27, 0.07], [0.345, 0.2], [0.392, 0.36], [0.385, 0.5], [0.32, 0.62], [0.225, 0.695], [0.19, 0.73], [0.19, 0.77], [0.235, 0.815], [0.262, 0.845], [0.258, 0.875], [0.222, 0.882], [0.185, 0.85], [0.165, 0.78], [0.17, 0.7], [0.001, 0.66]];
  const lathe = (() => { let g; return () => (g ||= (() => { const c = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => V(r, y, 0)), false, 'catmullrom', 0.35), pts = c.getPoints(34).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y)); const q = new THREE.LatheGeometry(pts, 24); q.computeVertexNormals(); return q; })()); })();
  function rAt(y) { for (let i = 3; i < 9; i++) { const [r0, y0] = PROFILE[i], [r1, y1] = PROFILE[i + 1]; if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return 0.38; }
  function potGeo(L) {
    return G.mergeGeo((B) => {
      const g = { rough: 0.3, det: 0.2 };
      B.add(lathe(), L.body, 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...g, ao: (x, y, z) => Math.min(1, 0.55 + y * 2) * (Math.hypot(x, z) < 0.18 && y > 0.6 ? 0.25 : 1) });
      for (const [y, w] of [[0.3, 0.018], [0.52, 0.018]]) B.torus(L.band, 0, y, 0, rAt(y) - 0.004, w, Math.PI / 2, 0, 0, { ...g, seg: 26, tseg: 5 });
      B.torus(L.glaze, 0, 0.862, 0, 0.24, 0.032, Math.PI / 2, 0, 0, { ...g, seg: 26, tseg: 7 });
      // Szlaczek: kwiatki i kropki między obręczami.
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, r = rAt(0.41);
        B.push(Math.sin(a) * r, 0.41, Math.cos(a) * r, a);
        if (i % 3 === 0) { for (let k = 0; k < 5; k++) { const b = (k / 5) * Math.PI * 2; B.sphere(L.band, Math.cos(b) * 0.034, Math.sin(b) * 0.034, 0, 0.022, 0.022, 0.01, 0, 0, 0, { ...g, detail: 'tiny' }); } B.sphere(L.dot, 0, 0, 0.004, 0.018, 0.018, 0.012, 0, 0, 0, { ...g, detail: 'tiny' }); }
        else B.sphere(L.dot, 0, 0, 0, 0.02, 0.02, 0.01, 0, 0, 0, { ...g, detail: 'tiny' });
        B.pop();
      }
    });
  }
  function crateGeo() {
    const P = G.PAL;
    return G.mergeGeo((B) => {
      const rnd = G.u.rng(3);
      B.box(0x6b4527, 0, 0.45, 0, 0.82, 0.82, 0.82, 0.02, 0, 0, 0, { tex: 'wood', det: 0.8, ao: 0.6 });
      for (let s = 0; s < 4; s++) {
        B.push(0, 0.45, 0, (s * Math.PI) / 2);
        for (let i = 0; i < 4; i++) G.props.plank(B, rnd.pick([P.wood, 0xc08e58, 0xad7a4a]), rnd.range(-0.004, 0.004), -0.33 + i * 0.22, 0.425, 0.84, 0.205, 0.05, 0, 0, rnd.range(-0.01, 0.01));
        for (const k of [1, -1]) G.props.plank(B, k > 0 ? 0x93623a : 0x8a5a34, 0, 0, 0.462, 1.02, 0.11, 0.03, 0, 0, (k * Math.PI) / 4);
        for (const k of [-1, 1]) {
          G.props.plank(B, 0x8f5f38, k * 0.405, 0, 0.45, 0.11, 0.92, 0.06);
          for (const y of [-0.38, 0.38]) { B.box(0x5d5a58, k * 0.4, y, 0.465, 0.17, 0.17, 0.045, 0.012, 0, 0, 0, { tex: 'metal', det: 0.5, metal: 0.6, rough: 0.45 }); B.sphere(0xb9b4ac, k * 0.4, y, 0.49, 0.025, 0.025, 0.014, 0, 0, 0, { detail: 'tiny', metal: 0.7, rough: 0.35 }); }
        }
        B.pop();
      }
      for (let i = 0; i < 4; i++) G.props.plank(B, rnd.pick([P.wood, 0xc08e58, 0xad7a4a]), -0.33 + i * 0.22, 0.88, 0, 0.205, 0.05, 0.86);
      for (const k of [-1, 1]) G.props.plank(B, 0x8f5f38, 0, 0.905, k * 0.4, 0.9, 0.05, 0.11);
    });
  }
  const shared = {};
  class Breakable {
    constructor(kind, x, y, z, content) {
      this.kind = kind;
      this.content = content;
      this.pos = V(x, y, z);
      this.g = new THREE.Group();
      this.g.position.copy(this.pos);
      let geo;
      if (kind === 'pot') {
        const i = Math.floor(Math.random() * POTS.length);
        this.look = POTS[i];
        geo = shared['p' + i] ||= potGeo(this.look);
        this.col = G.phys.addCyl(x, z, 0.4, y, y + 0.86, 'break');
      } else {
        geo = shared.crate ||= crateGeo();
        this.col = G.phys.addBox(x - 0.45, y, z - 0.45, x + 0.45, y + 0.9, z + 0.45, 'break');
      }
      this.inner = new THREE.Mesh(geo, G.sharedMat('solidDyn'));
      this.g.add(this.inner);
      this.col.ref = this;
      this.g.rotation.y = kind === 'pot' ? Math.random() * Math.PI * 2 : G.u.rand(-0.25, 0.25);
      scene.add(this.g);
      G.gfx.castDynamic(this.inner);
      G.terrain.contact(x, y, z, 0.5, 0.65, 0.4);
      this.wob = 0; this.wobV = 0; this.broken = false;
      if (content === 'star') this.star = G.ent.hiddenStar(x, y + 1.6, z);
    }
    nudge(k = 6) { if (Math.abs(this.wobV) < 2) this.wobV += k; }
    smash() {
      if (this.broken) return;
      this.broken = true;
      G.phys.remove(this.col);
      scene.remove(this.g);
      const c = this.pos.clone().add(V(0, 0.45, 0));
      if (this.kind === 'pot') { G.fx.debris(c, 'pot', this.look.shards); G.sfx.play('crack'); }
      else { G.fx.debris(c, 'crate', [G.PAL.wood, G.PAL.woodDark, G.PAL.woodLight]); G.sfx.play('wood'); }
      G.fx.poof(c, 8, 0xf0e2ca);
      G.fx.flash(c, 0xfff0c0, 1.6, 0.2);
      G.emit('juice', { shake: 0.14, stop: 0.05 });
      if (this.content === 'star' && this.star) this.star.reveal(c);
      else if (this.content === 'heart') addHeart(c.x, c.y + 0.3, c.z, true);
      else { G.fx.petals(c, 8); G.fx.sparkle(c, 8); }
    }
    update(dt, player) {
      [this.wob, this.wobV] = G.u.spring(this.wob, this.wobV, 0, 220, 7, dt);
      this.inner.rotation.z = this.wob * 0.06;
      this.inner.rotation.x = this.wob * 0.03;
      // Lekkie zderzenie (bez rozbijania) wprawia dzbanek w kołysanie.
      const d = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      const near = d < 0.95 && player.pos.y < this.pos.y + 0.8 && player.pos.y > this.pos.y - 0.5;
      if (near && !this.touching) this.nudge(Math.min(8, 2 + Math.hypot(player.vel.x, player.vel.z)));
      this.touching = near;
    }
  }

  // ---------- Serduszko: pękate, jak z żelka ----------
  let heartGeo = null;
  function getHeartGeo() {
    if (heartGeo) return heartGeo;
    const N = 44, K = 7, pos = [], idx = [], hx = (a) => 0.0215 * 16 * Math.sin(a) ** 3, hy = (a) => 0.0215 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.03;
    for (const sg of [1, -1]) {
      const o = pos.length / 3;
      for (let j = 0; j <= K; j++) for (let i = 0; i < N; i++) { const s = j / K, a = (i / N) * Math.PI * 2; pos.push(hx(a) * s, hy(a) * s, sg * 0.17 * Math.pow(Math.max(0, 1 - s ** 2.3), 0.6)); }
      for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = o + j * N + i, b = o + j * N + ((i + 1) % N), c = a + N, d = b + N; if (sg < 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g = ADDONS.mergeVertices(g, 1e-4); g.computeVertexNormals();
    return (heartGeo = g);
  }
  const HEART_L = new THREE.Color(0xff5a78);
  function addHeart(x, y, z, pop = false) {
    const m = new THREE.Mesh(getHeartGeo(), G.mat(0xe8304e, { rough: 0.2, emissive: 0xc01838, ei: 0.35 }));
    m.position.set(x, y, z);
    m.scale.setScalar(pop ? 0.2 : 1);
    scene.add(m);
    G.gfx.castDynamic(m);
    const h = { m, home: V(x, y + (pop ? 0.6 : 0), z), t: Math.random() * 6, taken: false, grow: pop ? 0 : 1 };
    list.hearts.push(h);
    return h;
  }
  function updateHearts(dt, player) {
    for (const h of list.hearts) {
      if (h.taken) continue;
      h.t += dt;
      h.grow = Math.min(1, h.grow + dt * 3);
      // Puls jak bicie serca.
      const beat = 1 + 0.07 * Math.max(0, Math.sin(h.t * 5)) ** 4;
      h.m.scale.setScalar((0.2 + 0.8 * (1 - (1 - h.grow) ** 3)) * beat);
      h.m.position.set(h.home.x, G.u.lerp(h.m.position.y, h.home.y + Math.sin(h.t * 2.5) * 0.1, Math.min(1, dt * 6)), h.home.z);
      h.m.rotation.y = h.t * 2;
      G.fx.glow(h.m.position, 0.8, HEART_L, 0.3);
      G.fields.light(h.m.position.x, h.m.position.z, 1.7, HEART_L, 0.45);
      if (h.grow > 0.6 && player.center.distanceTo(h.m.position) < 0.9) {
        h.taken = true;
        scene.remove(h.m);
        if (player.hearts < player.maxHearts) {
          player.hearts++;
          G.emit('hearts', { hearts: player.hearts });
        }
        G.sfx.play('heal');
        G.fx.hearts(h.m.position, 4);
        G.fx.sparkle(h.m.position, 10, 0xffb0c0);
      }
    }
  }

  // ---------- Złota marchewka ----------
  let goldGeo = null;
  const GOLD_L = new THREE.Color(0xffc24a);
  class Gold {
    constructor(x, y, z) {
      this.home = V(x, y, z);
      goldGeo ||= G.mergeGeo((B) => {
        B.add(G.props.carrotGeo, 0xffb524, 0, -0.42, 0, 0.19, 0.74, 0.19, 0, 0, 0, { metal: 0.92, rough: 0.2, det: 0.12 });
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          B.add(G.plants.GEO.frond, 0xcfe04a, Math.cos(a) * 0.03, 0.3, Math.sin(a) * 0.03, 0.42, 0.42, 0.42, i % 2 ? -1.25 : -0.95, Math.PI / 2 - a, 0, { order: 'YXZ', metal: 0.75, rough: 0.28, det: 0 });
          B.add(G.plants.GEO.frond, 0xb7cc3a, Math.cos(a) * 0.03, 0.296, Math.sin(a) * 0.03, -0.42, 0.42, 0.42, i % 2 ? -1.25 : -0.95, Math.PI / 2 - a, 0, { order: 'YXZ', metal: 0.75, rough: 0.28, det: 0 });
        }
      });
      this.g = new THREE.Mesh(goldGeo, G.sharedMat('solidDyn'));
      this.g.position.copy(this.home);
      this.g.rotation.z = 0.35;
      scene.add(this.g);
      G.gfx.castDynamic(this.g);
      this.t = Math.random() * 6;
      this.taken = false;
    }
    update(dt, player) {
      if (this.taken) return;
      this.t += dt;
      this.g.position.y = this.home.y + Math.sin(this.t * 2) * 0.14;
      this.g.rotation.y = this.t * 1.8;
      const far = Math.abs(this.home.x - player.pos.x) > 42;
      if (!far) {
        G.fx.glow(this.g.position, 1.5, GOLD_L, 0.5 + Math.sin(this.t * 3.3) * 0.12);
        G.fields.light(this.home.x, this.home.z, 2.6, GOLD_L, 0.5);
        if (Math.random() < dt * 5) G.fx.twinkle(this.g.position.clone().add(V(G.u.rand(-0.4, 0.4), G.u.rand(-0.4, 0.5), G.u.rand(-0.3, 0.3))), 0xffe27a);
      }
      if (player.center.distanceTo(this.g.position) < 1.15) this.collect();
    }
    collect() {
      this.taken = true;
      scene.remove(this.g);
      const p = this.g.position;
      G.fx.flash(p, 0xffd970, 4, 0.45);
      G.fx.sparkle(p, 28, 0xffe27a, 4.5);
      G.fx.confetti(p, 30);
      G.sfx.play('gold');
      G.emit('juice', { shake: 0.2, stop: 0.12 });
      G.emit('gold', this);
    }
  }

  return {
    list, potGeo, POTS,
    init(sc) { scene = sc; },
    pot: (x, y, z, content = null) => { const b = new Breakable('pot', x, y, z, content); list.breakables.push(b); return b; },
    crate: (x, y, z, content = null) => { const b = new Breakable('crate', x, y, z, content); list.breakables.push(b); return b; },
    heart: (x, y, z) => addHeart(x, y, z),
    gold: (x, y, z) => { const g = new Gold(x, y, z); list.golds.push(g); return g; },
    // Kulka rozbija wszystko, czego dotknie.
    breakNear(center, r) {
      let hit = false;
      for (const b of list.breakables) {
        if (b.broken) continue;
        const dy = center.y - (b.pos.y + 0.45);
        if (Math.abs(dy) > 0.9) continue;
        if (Math.hypot(center.x - b.pos.x, center.z - b.pos.z) < r + 0.45) { b.smash(); hit = true; }
      }
      return hit;
    },
    update(dt, player) {
      for (const b of list.breakables) if (!b.broken) b.update(dt, player);
      updateHearts(dt, player);
      for (const g of list.golds) g.update(dt, player);
    },
  };
})();
