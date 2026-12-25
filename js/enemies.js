'use strict';
// Wrogowie z arkusza: żółw (można na niego skoczyć), czerwony kolczak i czarny sadzik (trzeba omijać).
G.enemies = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let scene;

  // Model z brył: jedna siatka, ruchomy cień.
  const model = (parent, fn, o = {}) => { const m = new THREE.Mesh(G.mergeGeo(fn), G.sharedMat('solidDyn')); parent.add(m); if (o.shadow !== false) G.gfx.castDynamic(m); return m; };
  // Oczy dokładane do modelu: białko (opcjonalnie), duża źrenica, dwa błyski i brwi.
  function eyes(B, y, z, spread, size, angry, white, tilt = 0.3) {
    const g = { rough: 0.16, det: 0, exact: true }, D = 0x17110f;
    for (const s of [-1, 1]) {
      B.push(s * spread, y, z, s * tilt);
      if (white) {
        B.sphere(0xfdfaf4, 0, 0, 0, size * 1.3, size * 1.45, size * 0.7, 0, 0, 0, { ...g, rough: 0.3 });
        B.sphere(D, -s * size * 0.2, -size * 0.1, size * 0.42, size * 0.72, size * 0.86, size * 0.42, 0, 0, 0, g);
        B.sphere(0xffffff, -s * size * 0.2 + size * 0.26, size * 0.28, size * 0.78, size * 0.22, size * 0.22, size * 0.1, 0, 0, 0, { ...g, detail: 'low', emi: 0.12 });
      } else {
        B.sphere(D, 0, 0, 0, size, size * 1.3, size * 0.65, 0, 0, 0, g);
        B.sphere(0xffffff, size * 0.3, size * 0.45, size * 0.48, size * 0.32, size * 0.32, size * 0.16, 0, 0, 0, { ...g, detail: 'low', emi: 0.12 });
        B.sphere(0xffffff, -size * 0.3, -size * 0.45, size * 0.5, size * 0.16, size * 0.16, size * 0.1, 0, 0, 0, { ...g, detail: 'low', emi: 0.08 });
      }
      if (angry) B.box(D, -s * size * 0.1, size * 1.65, size * 0.35, size * 2.3, size * 0.5, size * 0.5, size * 0.2, 0, 0, s * 0.42, { ...g, rough: 0.6 });
      B.pop();
    }
  }
  class Enemy {
    constructor(kind, path, y, o = {}) {
      this.kind = kind;
      this.path = path.map(([x, z]) => V(x, y, z));
      this.y = y;
      this.speed = o.speed ?? 1.1;
      this.seg = 0; this.k = 0;
      this.g = new THREE.Group();
      this.body = new THREE.Group();
      this.g.add(this.body);
      this.g.position.copy(this.path[0]);
      scene.add(this.g);
      this.center = V();
      this.dead = false; this.deadT = 0;
      this.t = Math.random() * 10;
      this.yaw = 0;
    }
    move(dt) {
      if (this.path.length < 2) { this.g.position.copy(this.path[0]); return; }
      const a = this.path[this.seg], b = this.path[(this.seg + 1) % this.path.length];
      const len = a.distanceTo(b) || 1;
      this.k += (this.speed * dt) / len;
      if (this.k >= 1) { this.k = 0; this.seg = (this.seg + 1) % this.path.length; }
      const p = this.g.position;
      p.lerpVectors(a, b, this.k);
      this.yaw = G.u.angleDamp(this.yaw, Math.atan2(b.x - a.x, b.z - a.z), 6, dt);
      this.g.rotation.y = this.yaw;
    }
    touch(player) {
      const d = player.center.distanceTo(this.center);
      if (d > this.r + player.R - 0.05) return;
      if (this.stompable && player.vel.y < 1 && player.center.y > this.center.y + 0.12) {
        this.defeat();
        player.bounce(10.5);
        G.sfx.play('stomp');
        G.emit('juice', { shake: 0.22, stop: 0.07 });
        G.fx.flash(this.center, 0xffffff, 1.8, 0.22);
      } else if (this.stompable && player.mode === 'roll') {
        this.defeat();
        G.sfx.play('stomp');
        G.emit('juice', { shake: 0.25, stop: 0.07 });
        G.fx.flash(this.center, 0xffffff, 1.8, 0.22);
      } else player.hurt(this.center);
    }
    defeat() {
      this.dead = true; this.deadT = 0;
      G.fx.ring(this.g.position, 12, 0xffffff);
    }
    // Finał: stworek znika w obłoczku, żeby nie wchodził na wspólne „zdjęcie”.
    leave() {
      if (this.dead) return;
      this.dead = true; this.deadT = 0.4;
    }
    update(dt, t, player) {
      if (this.dead) {
        this.deadT += dt;
        this.body.scale.set(1 + this.deadT * 0.8, Math.max(0.15, 1 - this.deadT * 3), 1 + this.deadT * 0.8);
        if (this.deadT > 0.45 && this.g.parent) {
          scene.remove(this.g);
          const p = this.g.position.clone().add(V(0, 0.4, 0));
          G.fx.poof(p, 12);
          G.fx.petals(p, 10);
          G.fx.sparkle(p, 8);
          G.sfx.play('poof');
        }
        return;
      }
      this.t += dt;
      this.animate(dt, t);
      this.center.set(this.g.position.x, this.g.position.y + this.cy, this.g.position.z);
      if (player.respawnT <= 0) this.touch(player);
    }
  }

  class Turtle extends Enemy {
    constructor(path, y, o) {
      super('turtle', path, y, o);
      this.r = 0.62; this.cy = 0.42; this.stompable = true;
      const b = this.body, skin = 0x86cf7a, skinD = 0x5fae62, sh = 0x2f8f6a, shL = 0x57b884, sk = { rough: 0.6, det: 0.3 };
      model(b, (B) => {
        // Skorupa: kopuła z wypukłymi tarczkami i jasnym rantem, pod spodem brzuszek.
        B.sphere(sh, 0, 0.32, -0.05, 0.57, 0.47, 0.63, 0, 0, 0, { rough: 0.42, det: 0.5, detail: 'big' });
        B.torus(0xe8d7a0, 0, 0.23, -0.05, 0.57, 0.075, Math.PI / 2, 0, 0, { rough: 0.55, seg: 40, tseg: 10 });
        for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; B.sphere(i % 2 ? 0xdcc78a : 0xf0e2b4, Math.cos(a) * 0.585, 0.235, -0.05 + Math.sin(a) * 0.6, 0.085, 0.062, 0.085, 0, 0, 0, { rough: 0.55, detail: 'low' }); }
        const plate = (v, a, r) => { const s2 = Math.sqrt(1 - v * v), n = V(Math.cos(a) * s2, v, Math.sin(a) * s2), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(n.x / 0.57, n.y / 0.47, n.z / 0.63).normalize());
          const g = new THREE.CylinderGeometry(r * 0.78, r, 0.05, 6, 1);
          B.add(g, shL, n.x * 0.56, 0.32 + n.y * 0.465, -0.05 + n.z * 0.62, 1, 1, 1, 0, 0, 0, { quat: q, owned: true, rough: 0.4, det: 0.4 });
          B.add(new THREE.CylinderGeometry(r * 0.4, r * 0.62, 0.05, 6, 1), 0x8fdcab, n.x * 0.585, 0.32 + n.y * 0.49, -0.05 + n.z * 0.645, 1, 1, 1, 0, 0, 0, { quat: q, owned: true, rough: 0.4, det: 0.3 }); };
        plate(0.995, 0, 0.17);
        for (let i = 0; i < 6; i++) plate(0.72, (i / 6) * Math.PI * 2 + 0.26, 0.155);
        for (let i = 0; i < 9; i++) plate(0.3, (i / 9) * Math.PI * 2, 0.115);
        B.sphere(0xf0dfae, 0, 0.2, -0.05, 0.5, 0.14, 0.56, 0, 0, 0, sk);
        B.cone(skinD, 0, 0.2, -0.72, 0.07, 0.2, -Math.PI / 2, 0, 0, sk);
      });
      this.head = new THREE.Group();
      this.head.position.set(0, 0.42, 0.6);
      b.add(this.head);
      model(this.head, (B) => {
        B.sphere(skin, 0, 0, 0, 0.27, 0.25, 0.26, 0, 0, 0, { ...sk, detail: 'big' });
        B.sphere(skin, 0, -0.06, 0.15, 0.19, 0.13, 0.15, 0, 0, 0, sk);
        B.taper(skinD, 0, -0.14, -0.16, 0.13, 0.17, 0.3, 1.1, 0, 0, sk);
        eyes(B, 0.06, 0.205, 0.115, 0.062, false, false, 0.45);
        B.torus(0x3f6a3c, 0, -0.045, 0.262, 0.06, 0.011, 0.25, 0, Math.PI, { arc: Math.PI, seg: 14, tseg: 6, det: 0 });
        for (const s of [-1, 1]) { B.sphere(0x3f6a3c, s * 0.028, -0.005, 0.298, 0.009, 0.009, 0.006, 0, 0, 0, { detail: 'tiny', det: 0 }); B.sphere(0xf2a08a, s * 0.17, -0.055, 0.19, 0.045, 0.03, 0.02, 0, s * 0.7, 0, { det: 0, rough: 0.9, detail: 'low' }); }
      });
      const leg = G.mergeGeo((B) => { B.sphere(skin, 0, 0, 0, 0.16, 0.14, 0.18, 0, 0, 0, sk); for (const k of [-1, 0, 1]) B.sphere(0xf0e6c8, k * 0.065, -0.065, 0.15 - Math.abs(k) * 0.02, 0.028, 0.025, 0.035, 0, 0, 0, { detail: 'low', det: 0 }); });
      this.legs = [[-0.38, 0.38], [0.38, 0.38], [-0.38, -0.42], [0.38, -0.42]].map(([x, z]) => { const m = G.part(b, leg, G.sharedMat('solidDyn'), x, 0.1, z); G.gfx.castDynamic(m); return m; });
    }
    animate(dt) {
      this.move(dt);
      const s = Math.sin(this.t * 7);
      this.body.position.y = Math.abs(s) * 0.04;
      this.legs.forEach((l, i) => { l.position.y = 0.1 + Math.max(0, Math.sin(this.t * 7 + (i % 3 ? 0 : Math.PI))) * 0.06; });
      this.head.rotation.y = Math.sin(this.t * 1.3) * 0.25;
    }
    defeat() {
      super.defeat();
      this.head.visible = false;
      this.legs.forEach((l) => (l.visible = false));
    }
  }

  class Spiky extends Enemy {
    constructor(path, y, o) {
      super('spiky', path, y, o);
      this.r = 0.58; this.cy = 0.5; this.stompable = false;
      model(this.body, (B) => {
        const g = { rough: 0.38, det: 0.3 }, cone = new THREE.ConeGeometry(1, 1, 8, 3), p = cone.attributes.position, col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; col.set([0.75 + 0.75 * t, 0.55 + 1.9 * t * t, 0.6 + 2.0 * t * t], i * 3); }
        cone.setAttribute('color', new THREE.BufferAttribute(col, 3));
        B.sphere(0xd2323e, 0, 0.5, 0, 0.52, 0.48, 0.52, 0, 0, 0, { ...g, detail: 'big' });
        B.sphere(0xf6a07c, 0, 0.42, 0.115, 0.41, 0.36, 0.43, 0, 0, 0, { ...g, detail: 'big' });
        // Kolce równo na całej kuli (spirala Fibonacciego), bez pyszczka; u góry dłuższe.
        for (let i = 0; i < 74; i++) {
          const v = -0.6 + ((i + 0.5) / 74) * 1.6, a = i * 2.39996, s2 = Math.sqrt(Math.max(0, 1 - v * v)), n = V(Math.cos(a) * s2, v, Math.sin(a) * s2);
          if (n.z > 0.5 && n.y < 0.66) continue;
          const L = 0.2 + 0.1 * Math.max(0, n.y);
          B.add(cone, 0xd2323e, n.x * (0.5 + L * 0.42), 0.5 + n.y * (0.46 + L * 0.42), n.z * (0.5 + L * 0.42), 0.078, L, 0.078, 0, 0, 0, { ...g, quat: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n) });
        }
        eyes(B, 0.56, 0.475, 0.165, 0.072, true, true, 0.3);
        B.torus(0x4a1016, 0, 0.35, 0.535, 0.07, 0.014, 0.25, 0, 0, { arc: Math.PI, seg: 16, tseg: 6, det: 0 });
        for (const s of [-1, 1]) { B.cone(0xfff6e6, s * 0.035, 0.385, 0.55, 0.018, 0.05, Math.PI, 0, 0, { low: true, det: 0 }); B.sphere(0x8f1f2a, s * 0.2, 0.04, 0.06, 0.13, 0.07, 0.18, 0, 0, 0, g); }
      });
    }
    animate(dt) {
      this.move(dt);
      const h = Math.abs(Math.sin(this.t * 5));
      this.body.position.y = h * 0.3;
      this.body.scale.set(1 + (1 - h) * 0.08, 1 - (1 - h) * 0.1, 1 + (1 - h) * 0.08);
    }
  }

  class Soot extends Enemy {
    constructor(path, y, o) {
      super('soot', path, y, o);
      this.r = 0.55; this.cy = 0.5; this.stompable = false;
      this.bob = o?.bob ?? 0.5;
      // Kłębek sadzy: długie, potargane futro i wielkie białe oczy.
      const F = G.fur.ball(G.GEO.sphereMid, 0x4a3c70, 0.058, { dens: 15, scale: 2.6, rim: 0.7, shells: 16 });
      F.mesh.position.y = 0.5; F.mesh.scale.setScalar(0.415);
      this.body.add(F.mesh);
      G.gfx.castDynamic(F.mesh, F.plain);
      model(this.body, (B) => {
        eyes(B, 0.56, 0.45, 0.15, 0.09, true, true, 0.28);
        B.torus(0xfff0e0, 0, 0.36, 0.47, 0.06, 0.013, 0.2, 0, 0, { arc: Math.PI, seg: 14, tseg: 6, det: 0 });
        for (const s of [-1, 1]) B.sphere(0x1d1830, s * 0.2, 0.07, 0.1, 0.1, 0.06, 0.15, 0, 0, 0, { rough: 0.7 });
      }, { shadow: false });
    }
    animate(dt) {
      this.move(dt);
      this.g.position.y += Math.sin(this.t * 2.2) * this.bob;
      this.body.rotation.z = Math.sin(this.t * 3) * 0.12;
    }
  }

  const add = (Cls) => (path, y, o) => { const e = new Cls(path, y, o); G.ent.list.enemies.push(e); return e; };
  return {
    init(sc) { scene = sc; },
    turtle: add(Turtle),
    spiky: add(Spiky),
    soot: add(Soot),
  };
})();
