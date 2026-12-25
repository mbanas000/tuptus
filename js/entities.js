'use strict';
// Obiekty interaktywne: gwiazdki, bloki „?”, trampoliny, ruchome platformy, chmurki i zagubieni przyjaciele.
G.ent = (() => {
  const list = { stars: [], blocks: [], tramps: [], movers: [], clouds: [], friends: [], enemies: [] };
  let scene;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const C = (hex) => new THREE.Color(hex);
  // Model z brył trafia do sceny i rzuca ruchomy cień.
  const addModel = (g, parent = scene) => { parent.add(g); for (const m of g.children) G.gfx.castDynamic(m); return g; };

  // ---------- Gwiazdka: pękata, z zaokrąglonymi ramionami ----------
  let starGeo = null;
  function getStarGeo() {
    if (starGeo) return starGeo;
    const N = 40, K = 5, pos = [], idx = [];
    const R = (a) => { const c = 0.5 + 0.5 * Math.cos(5 * (a - Math.PI / 2)); return 0.225 + 0.235 * Math.pow(c, 1.35); };
    for (const sg of [1, -1]) {
      const o = pos.length / 3;
      for (let j = 0; j <= K; j++) {
        const s = j / K;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2, r = R(a), ridge = 0.8 + 0.2 * Math.cos(5 * (a - Math.PI / 2));
          pos.push(Math.cos(a) * r * s, Math.sin(a) * r * s, sg * 0.17 * Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.62) * (1 - (1 - ridge) * Math.sin(s * Math.PI)));
        }
      }
      for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) {
        const a = o + j * N + i, b = o + j * N + ((i + 1) % N), c = a + N, d = b + N;
        if (sg > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = ADDONS.mergeVertices(g, 1e-4);
    g.computeVertexNormals();
    return (starGeo = g);
  }
  const starMat = () => G.mat(0xffb30f, { rough: 0.26, metal: 0.35, emissive: 0xff8a08, ei: 0.4 });
  const STAR_L = C(0xffb43c);
  // Wszystkie gwiazdki rysuje jedno polecenie (kopie tej samej bryły).
  let starInst = null;
  const starM = new THREE.Object3D();

  class Star {
    constructor(x, y, z, hidden = false) {
      this.home = V(x, y, z);
      this.mesh = new THREE.Object3D(); // tylko położenie i obrót; bryłę rysuje starInst
      this.mesh.position.copy(this.home);
      this.phase = Math.random() * 6;
      this.taken = false;
      this.popT = hidden ? -1 : 0;
      this.mesh.visible = !hidden;
      this.beacon = null;
      this.pull = 0;
    }
    // Gwiazdka z bloku „?” wyskakuje w górę i sama trafia do licznika.
    reveal(from) { this.popT = 0.001; this.auto = true; this.mesh.visible = true; this.mesh.position.copy(from); this.from = from.clone(); }
    setBeacon(on) { if (on && !this.beacon && !this.taken) { this.beacon = makeBeacon(this.home); scene.add(this.beacon); } }
    update(dt, t, player) {
      if (this.taken || this.popT < 0) return;
      const m = this.mesh;
      if (this.popT > 0 && this.popT < 1) {
        this.popT = Math.min(1, this.popT + dt * 2.2);
        const k = this.popT;
        m.position.lerpVectors(this.from, this.home, 1 - (1 - k) ** 3);
        m.position.y += Math.sin(k * Math.PI) * 0.8;
      } else if (this.pull > 0) {
        // Magnes: gwiazdka sama podlatuje do Tuptusia, gdy jest blisko.
        this.pull = Math.min(30, this.pull + dt * 40);
        const to = player.center.clone().sub(m.position);
        m.position.addScaledVector(to, Math.min(1, (this.pull * dt) / Math.max(0.2, to.length())));
      } else m.position.y = this.home.y + Math.sin(t * 2.2 + this.phase) * 0.12;
      m.rotation.y = t * 2.4 + this.phase + this.pull * 0.2;
      const d = player.center.distanceTo(m.position);
      if (d < 40) {
        const k = 1 + Math.sin(t * 3.1 + this.phase) * 0.2, nt = G.gfx.U.uFx.value.w;
        G.fx.glow(m.position, 0.95, STAR_L, (0.34 + 0.3 * nt) * k);
        G.fields.light(m.position.x, m.position.z, 2.1, STAR_L, (0.42 + 0.75 * nt) * k * Math.max(0.2, 1.2 - 0.25 * Math.abs(m.position.y - player.pos.y)));
        if (Math.random() < dt * 1.1) G.fx.twinkle(m.position.clone().add(V(G.u.rand(-0.4, 0.4), G.u.rand(-0.3, 0.3), 0.2)));
      }
      if (this.auto) { if (this.popT >= 1) this.collect(); return; }
      if (d < 0.85) this.collect();
      else if (d < 1.9 && this.pull === 0 && player.respawnT <= 0) this.pull = 4;
    }
    collect() {
      this.taken = true;
      this.mesh.visible = false;
      if (this.beacon) { scene.remove(this.beacon); this.beacon = null; }
      const p = this.mesh.position;
      G.fx.flash(p, 0xffe9a0, 2.6);
      G.fx.sparkle(p, 16, 0xffd36a, 3.4);
      G.fx.confetti(p, 12);
      G.sfx.play('star');
      G.emit('star', this);
    }
  }
  function drawStars(player) {
    if (!starInst) {
      starInst = new THREE.InstancedMesh(getStarGeo(), starMat(), Math.max(1, list.stars.length));
      starInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      starInst.frustumCulled = false;
      scene.add(starInst);
      G.gfx.castDynamic(starInst);
    }
    let n = 0;
    for (const s of list.stars) {
      if (s.taken || !s.mesh.visible || Math.abs(s.mesh.position.x - player.pos.x) > 42 && G._far !== true) continue;
      starM.position.copy(s.mesh.position); starM.rotation.copy(s.mesh.rotation);
      starM.updateMatrix();
      starM.matrix.toArray(starInst.instanceMatrix.array, n++ * 16);
    }
    starInst.count = n;
    starInst.visible = n > 0;
    starInst.instanceMatrix.needsUpdate = true;
  }
  // Świetlny słup nad ostatnimi gwiazdkami: miękkie krawędzie i smugi płynące w górę.
  let beaconMat = null;
  function makeBeacon(at) {
    beaconMat ||= G.gfx.blend(new THREE.ShaderMaterial({
      uniforms: { ...G.gfx.U }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vWp, vN; varying float vY; void main() { vY = position.y + 0.5; vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; vN = normalize(vec3(position.x, 0.0, position.z)); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${G.gfx.LIB} varying vec3 vWp, vN; varying float vY;
        void main() {
          vec3 V = cameraPosition - vWp; V.y = 0.0; float e = abs(dot(normalize(V), vN));
          float n = textureLod(uNoise, vec2(atan(vN.x, vN.z) * 0.32, vY * 0.7 - uTime * 0.05), 0.0).g;
          float a = e * e * e * (0.35 + 0.9 * n) * pow(1.0 - vY, 1.6) * (0.85 + 0.15 * sin(uTime * 3.0));
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.28) * a * 0.75, 1.0);
        }`,
    }), 'add1');
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 24, 1, true), beaconMat);
    m.position.set(at.x, at.y + 9, at.z);
    m.scale.set(1, 19, 1);
    m.renderOrder = 13; m.layers.set(2);
    return m;
  }

  // ---------- Blok „?”: ramka, wgłębione ścianki i wypukły znak zapytania ----------
  let qGeo = null;
  function blockGeo(q) {
    return G.mergeGeo((B) => {
      const body = q ? 0xe8920f : 0xa9794e, frame = q ? 0xffc536 : 0xc79a68, f = { tex: q ? 'clay' : 'wood', det: q ? 0.2 : 0.8, rough: q ? 0.34 : 0.75 };
      B.box(body, 0, 0, 0, 0.86, 0.86, 0.86, 0.08, 0, 0, 0, { ...f, det: q ? 0.3 : 0.9 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        B.box(frame, 0, a * 0.405, b * 0.405, 0.97, 0.15, 0.15, 0.04, 0, 0, 0, f);
        B.box(frame, a * 0.405, 0, b * 0.405, 0.15, 0.97, 0.15, 0.04, 0, 0, 0, f);
        B.box(frame, a * 0.405, b * 0.405, 0, 0.15, 0.15, 0.97, 0.04, 0, 0, 0, f);
      }
      for (let i = 0; i < 4; i++) {
        B.push(0, 0, 0, (i * Math.PI) / 2);
        if (q) {
          const w = { rough: 0.35, det: 0, emi: 0.2, detail: 'low' }, c = 0xfff4dc;
          B.torus(c, 0, 0.075, 0.44, 0.125, 0.044, 0, 0, -Math.PI / 2, { ...w, arc: Math.PI * 1.5, seg: 20, tseg: 8 });
          B.sphere(c, -0.125, 0.075, 0.44, 0.044, 0.044, 0.044, 0, 0, 0, w);
          B.taper(c, 0, -0.085, 0.44, 0.044, 0.044, 0.08, 0, 0, 0, { ...w, seg: 12 });
          B.sphere(c, 0, -0.125, 0.44, 0.044, 0.044, 0.044, 0, 0, 0, w);
          B.sphere(c, 0, -0.225, 0.44, 0.053, 0.053, 0.05, 0, 0, 0, w);
        } else for (const [x, y] of [[-0.27, -0.27], [0.27, -0.27], [-0.27, 0.27], [0.27, 0.27]]) B.sphere(0x7a6a5c, x, y, 0.435, 0.035, 0.035, 0.018, 0, 0, 0, { detail: 'low', rough: 0.4 });
        B.pop();
      }
    });
  }
  const Q_L = C(0xffb84a);
  class QBlock {
    constructor(x, y, z) {
      qGeo ||= [blockGeo(true), blockGeo(false)];
      this.mesh = new THREE.Mesh(qGeo[0], G.sharedMat('solidDyn'));
      this.mesh.position.set(x, y, z);
      this.base = y;
      scene.add(this.mesh);
      G.gfx.castDynamic(this.mesh, qGeo[1]);
      this.col = G.phys.addBox(x - 0.48, y - 0.48, z - 0.48, x + 0.48, y + 0.48, z + 0.48, 'qblock');
      this.col.ref = this;
      this.used = false; this.bumpT = 0;
      this.sq = 0; this.sqV = 0; this.t = Math.random() * 6;
      this.star = new Star(x, y + 1.25, z, true);
      list.stars.push(this.star);
    }
    hit() {
      if (this.bumpT > 0) return;
      this.bumpT = 0.001;
      this.sqV = 7;
      if (this.used) { G.sfx.play('land'); return; }
      this.used = true;
      this.mesh.geometry = qGeo[1];
      G.sfx.play('block');
      const top = this.mesh.position.clone().add(V(0, 0.6, 0));
      G.fx.flash(top, 0xfff3b0, 2.2);
      G.fx.sparkle(top, 12);
      G.fx.ring(this.mesh.position.clone().add(V(0, 0.45, 0)), 10, 0xfff3c8, 2);
      G.emit('juice', { shake: 0.12 });
      this.star.reveal(this.mesh.position.clone());
    }
    update(dt) {
      this.t += dt;
      [this.sq, this.sqV] = G.u.spring(this.sq, this.sqV, 0, 260, 10, dt);
      let y = this.base;
      if (this.bumpT > 0) {
        this.bumpT += dt * 5;
        y += Math.sin(Math.min(1, this.bumpT) * Math.PI) * 0.3;
        if (this.bumpT >= 1) this.bumpT = 0;
      }
      // Nieużyty blok delikatnie „oddycha”, żeby przyciągał wzrok.
      const breathe = this.used ? 0 : Math.sin(this.t * 3) * 0.025;
      this.mesh.position.y = y;
      this.mesh.scale.set(1 + this.sq * 0.5 + breathe, 1 - this.sq + breathe, 1 + this.sq * 0.5 + breathe);
      if (!this.used) G.fields.light(this.mesh.position.x, this.mesh.position.z, 1.8, Q_L, 0.2 + 0.5 * G.gfx.U.uFx.value.w);
    }
  }

  // ---------- Trampolina ----------
  let trampParts = null;
  function tramp3() {
    if (trampParts) return trampParts;
    const blue = 0x2f86dc, deep = 0x1f62ae, cream = 0xfbeed6, sat = { rough: 0.38, det: 0.12 };
    const base = G.mergeGeo((B) => {
      B.cyl(deep, 0, 0.07, 0, 0.72, 0.14, 0, 0, 0, { ...sat, ao: (x, y) => 0.6 + 2.5 * y });
      B.torus(blue, 0, 0.12, 0, 0.68, 0.07, Math.PI / 2, 0, 0, { ...sat, seg: 40, tseg: 12 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.sphere(0xd8dde6, Math.cos(a) * 0.68, 0.18, Math.sin(a) * 0.68, 0.045, 0.03, 0.045, 0, 0, 0, { metal: 0.8, rough: 0.3, detail: 'low' }); }
    });
    const top = G.mergeGeo((B) => {
      B.cyl(cream, 0, 0.055, 0, 0.66, 0.1, 0, 0, 0, { rough: 0.7, det: 0.4 });
      B.torus(blue, 0, 0.02, 0, 0.68, 0.1, Math.PI / 2, 0, 0, { ...sat, seg: 44, tseg: 14 });
      for (const r of [0.55, 0.5]) B.torus(0xf2786a, 0, 0.105, 0, r, 0.012, Math.PI / 2, 0, 0, { rough: 0.6, seg: 40, tseg: 6 });
      B.add(getStarGeo(), 0xffbe2e, 0, 0.105, 0, 0.95, 0.95, 0.2, -Math.PI / 2, 0, 0, { rough: 0.45, det: 0.1 });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; B.sphere(cream, Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7, 0.028, 0.02, 0.028, 0, 0, 0, { detail: 'low', rough: 0.5 }); }
      B.cyl(deep, 0, -0.06, 0, 0.5, 0.06, 0, 0, 0, sat);
    });
    class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2 * 3.5; return o.set(Math.cos(a) * 0.42, t, Math.sin(a) * 0.42); } }
    const tube = new THREE.TubeGeometry(new Helix(), 110, 0.05, 9);
    return (trampParts = { base, top, tube });
  }
  class Tramp {
    constructor(x, y, z) {
      const P = tramp3();
      this.g = new THREE.Group();
      this.g.position.set(x, y, z);
      const base = new THREE.Mesh(P.base, G.sharedMat('solidDyn'));
      this.coil = new THREE.Mesh(P.tube, G.mat(0xc3ccd8, { rough: 0.28, metal: 0.9 }));
      this.coil.position.y = 0.14;
      this.top = new THREE.Mesh(P.top, G.sharedMat('solidDyn'));
      this.g.add(base, this.coil, this.top);
      scene.add(this.g);
      for (const m of [base, this.coil, this.top]) G.gfx.castDynamic(m);
      G.terrain.contact(x, y, z, 0.8, 0.6, 0.3);
      this.col = G.phys.addCyl(x, z, 0.75, y, y + 0.72, 'tramp');
      this.col.ref = this;
      this.s = 0; this.v = 0;
      this.update(0);
    }
    bounce() { this.v = -9; G.sfx.play('boing'); G.fx.ring(this.g.position.clone().add(V(0, 0.7, 0)), 10, 0xffffff); }
    update(dt) {
      [this.s, this.v] = G.u.spring(this.s, this.v, 0, 320, 9, dt);
      this.top.position.y = 0.62 + this.s * 0.35;
      this.coil.scale.y = Math.max(0.1, this.top.position.y - 0.2);
    }
  }

  // ---------- Ruchoma platforma (blok z trawą) ----------
  class Mover {
    constructor(a, b, w, d, period = 5, phase = 0) {
      this.a = V(...a); this.b = V(...b); this.period = period; this.phase = phase;
      const B = new G.Batcher(Infinity), R = G.u.rand;
      G.props.block(B, 0, 0, w, d, 0, { bottom: -0.7, collider: false, seed: 5, dyn: true });
      for (let i = 0; i < 95; i++) G.plants.tuft(B, R(-0.5, 0.5) * (w - 0.1), 0, R(-0.5, 0.5) * (d - 0.1), R(0.12, 0.26), 5);
      for (let i = 0; i < 6; i++) G.plants.flower(B, R(-0.42, 0.42) * w, 0, R(-0.45, -0.1) * d, G.u.pick([G.PAL.flowerWhite, G.PAL.flowerPink, G.PAL.flowerYellow]), 0.9);
      this.g = addModel(B.build(null, { dynamic: true }));
      this.g.position.copy(this.a);
      this.col = G.phys.addBox(this.a.x - w / 2, this.a.y - 0.7, this.a.z - d / 2, this.a.x + w / 2, this.a.y, this.a.z + d / 2);
      this.h = 0.7;
    }
    update(dt, t) {
      const k = 0.5 - 0.5 * Math.cos(((t / this.period) + this.phase) * Math.PI * 2);
      this.g.position.lerpVectors(this.a, this.b, k);
      G.phys.moveTo(this.col, this.g.position.x, this.g.position.y - this.h / 2, this.g.position.z);
    }
  }

  // ---------- Chmurka: puchate kłęby o miękkich, rozwianych brzegach ----------
  let cloudMat = null, cloudGeo = null, cloudFluff = null, cloudShell = null;
  const SHELLS = 4;
  function cloudParts() {
    if (cloudGeo) return;
    const P = [[0, -0.05, 0, 0.92, 0.48], [-0.72, -0.1, 0.1, 0.6, 0.4], [0.74, -0.08, -0.05, 0.64, 0.42], [0.25, 0.08, -0.4, 0.58, 0.42], [-0.32, 0.04, 0.45, 0.55, 0.38], [0.36, 0.0, 0.42, 0.5, 0.36],
      [-0.42, 0.06, -0.38, 0.52, 0.4], [-1.02, -0.16, -0.12, 0.34, 0.26], [1.06, -0.14, 0.12, 0.34, 0.27], [0.02, -0.28, 0.1, 0.75, 0.34]];
    const gs = P.map(([x, y, z, s, sy], i) => { const g = G.plants.GEO.blobs[i % 3].clone(); g.deleteAttribute('color'); g.rotateY(i * 1.7); g.scale(s, sy, s * 0.92); g.translate(x, y - 0.13, z); return g; });
    cloudGeo = ADDONS.mergeGeometries(gs);
    cloudGeo.computeVertexNormals();
    // Zwarte wnętrze i kilka coraz szerszych, coraz rzadszych powłok: brzeg rozpływa się jak wata.
    cloudShell = new THREE.InstancedBufferGeometry();
    for (const k in cloudGeo.attributes) cloudShell.setAttribute(k, cloudGeo.attributes[k]);
    cloudShell.setIndex(cloudGeo.index); cloudShell.instanceCount = SHELLS;
    const make = (shell) => new THREE.ShaderMaterial({
      name: 'cloud', uniforms: { ...G.gfx.U }, defines: shell ? { SHELL: 1 } : {},
      vertexShader: `
        ${G.gfx.LIB}
        varying vec3 vWp, vN, vP; varying float vH;
        void main() {
          vP = position; vN = normalize(mat3(modelMatrix) * normal); vH = 0.0;
          #ifdef SHELL
            vH = float(gl_InstanceID + 1) * ${(1 / SHELLS).toFixed(3)};
          #endif
          vec4 q = textureLod(uNoise, position.xz * 0.35 + vec2(position.y * 0.3 + uTime * 0.01, modelMatrix[3].x), 0.0);
          vec3 p = position + normal * ((q.b - 0.4) * 0.2 + vH * (0.07 + 0.16 * q.g));
          vec4 w = modelMatrix * vec4(p, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        ${G.gfx.LIB}
        varying vec3 vWp, vN, vP; varying float vH;
        void main() {
          vec3 V = normalize(cameraPosition - vWp), n = normalize(vN);
          vec4 t = textureLod(uNoise, vP.xz * 0.5 + vP.y * 0.37 + uTime * 0.006, 0.0), t2 = textureLod(uNoise, vP.xy * 1.3 - uTime * 0.012, 0.0);
          float nv = max(dot(n, V), 0.0), nz = frameNoise(gl_FragCoord.xy), a = 0.5;
          // Tuż przed kamerą chmurka się rozwiewa, żeby nie zasłaniała widoku.
          float near = smoothstep(2.0, 6.5, distance(cameraPosition, vWp));
          #ifdef SHELL
            a = smoothstep(0.0, 0.8, nv + (t.b - 0.55) * 0.45 + (t2.g - 0.55) * 0.35 * vH) * (0.8 - 0.42 * vH) * near;
            if (a < 0.01) discard;
          #else
            if (near < 1.0 && nz > near) discard;
          #endif
          n = normalize(n + (vec3(t.r, t.g, t2.r) - 0.5) * 0.7);
          float sh = shadowStatic(vWp + n * 0.2, n, nz) * shadowDynamic(vWp + n * 0.05, n, nz);
          float d = clamp(dot(n, uSunDir) * 0.6 + 0.4, 0.0, 1.0), back = max(dot(-V, uSunDir), 0.0), e = 1.0 - nv;
          vec3 c = vec3(0.84, 0.86, 0.90) * (uSunCol * d * mix(0.35, 1.0, sh) * 0.62 + ambientLight(n) * (0.78 + 0.35 * t.b) + localLight(vWp, 0.8));
          c += uSunCol * (e * e * (0.08 + 0.7 * back * back));
          gl_FragColor = vec4(fogged(c, vWp), a);
        }`,
    });
    cloudMat = make(false);
    cloudFluff = G.gfx.blend(make(true));
    cloudFluff.blendSrcAlpha = THREE.ConstantAlphaFactor; cloudFluff.blendAlpha = 0.5; cloudFluff.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  }
  class Cloud {
    constructor(x, y, z, r = 1.2, drift = null) {
      cloudParts();
      this.home = V(x, y, z); this.r = r; this.drift = drift;
      this.g = new THREE.Mesh(cloudGeo, cloudMat);
      const fl = new THREE.Mesh(cloudShell, cloudFluff);
      fl.renderOrder = 11.4; fl.layers.set(2); this.g.add(fl);
      this.g.position.copy(this.home);
      scene.add(this.g);
      G.gfx.castDynamic(this.g);
      this.col = G.phys.addCyl(x, z, r * 1.05, y - 0.6, y + 0.1, 'cloud');
      this.col.oneWay = true;
      this.col.ref = this;
      this.s = 0; this.v = 0;
    }
    land() { this.v = -4; G.sfx.play('cloud'); G.fx.ring(this.g.position.clone().add(V(0, 0.1, 0)), 12, 0xffffff, 1.9); }
    update(dt, t) {
      [this.s, this.v] = G.u.spring(this.s, this.v, 0, 120, 6, dt);
      let x = this.home.x, z = this.home.z, y = this.home.y + Math.sin(t * 1.3 + this.home.x) * 0.06;
      if (this.drift) {
        const k = Math.sin((t / this.drift.period) * Math.PI * 2);
        x += this.drift.dx * k; y += (this.drift.dy || 0) * k; z += (this.drift.dz || 0) * k;
      }
      this.g.position.set(x, y + this.s * 0.25, z);
      this.g.scale.set(this.r * (1 - this.s * 0.15), this.r * (1 + this.s * 0.3), this.r * (1 - this.s * 0.15));
      G.phys.moveTo(this.col, x, y + 0.1, z);
    }
  }

  // ---------- Łódka przy pomoście (można do niej wskoczyć) ----------
  function hull(k, flip) {
    const pos = [], uv = [], idx = [], N = 32, M = 14;
    for (let i = 0; i <= N; i++) {
      // Przekroje gęstsze przy dziobie i rufie; na samych końcach burty schodzą się w jedną krawędź.
      const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / N), z = (t * 2 - 1) * 1.62 * (0.94 + 0.06 * k), w = 0.8 * k * Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.66), top = 0.44 + 0.2 * (2 * t - 1) ** 2, dp = (0.72 - 0.3 * (2 * t - 1) ** 2) * k;
      for (let j = 0; j <= M; j++) { const a = (j / M) * Math.PI; pos.push(Math.cos(a) * w, top - Math.pow(Math.sin(a), 0.75) * dp + (flip ? 0.05 : 0), z); uv.push(t * 2.2, j * 0.09); }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  class Boat {
    constructor(x, z, ry = 0) {
      this.ry = ry;
      const W = { tex: 'wood', det: 0.9, rough: 0.55, uv: 'own' }, P = G.PAL;
      this.g = addModel(G.model((B) => {
        B.add(hull(1, false), 0xc05a3c, 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...W, owned: true });
        B.add(hull(0.9, true), 0xb98350, 0, 0, 0, 1, 1, 1, 0, 0, 0, { ...W, owned: true, ao: (px, py) => 0.35 + 0.65 * G.terrain.smooth(-0.2, 0.5, py) });
        // Burta z jasnej listwy.
        for (const s of [-1, 1]) for (let i = 0; i < 30; i++) {
          const f = (q) => { const u = 0.5 - 0.5 * Math.cos((Math.PI * q) / 30); return V(s * 0.79 * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.66), 0.46 + 0.2 * (2 * u - 1) ** 2, (u * 2 - 1) * 1.62); };
          const a = f(i), b = f(i + 1), d = b.clone().sub(a), L = d.length();
          B.add(G.GEO.cylLow, 0xf0dcb8, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0.045, L + 0.03, 0.045, 0, 0, 0, { quat: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), tex: 'wood', det: 0.5, rough: 0.6 });
        }
        // Dziobnica i tylnica: grube belki zamykające kadłub.
        for (const s of [-1, 1]) {
          B.taper(0xe6cfa4, 0, 0.5, s * 1.61, 0.052, 0.045, 0.66, s * 0.12, 0, 0, { seg: 10, tex: 'wood', det: 0.5, rough: 0.6 });
          B.sphere(0xf0dcb8, 0, 0.84, s * 1.65, 0.07, 0.06, 0.07, 0, 0, 0, { rough: 0.5, det: 0.3 });
        }
        for (const zz of [-0.62, 0.1, 0.75]) G.props.plank(B, P.woodLight, 0, 0.36, zz, 1.3 - Math.abs(zz) * 0.32, 0.06, 0.28);
        // Podłoga tuż nad linią wody: deski przycięte do kształtu burt, więc woda nie prześwituje w środku.
        B.sphere(0x6f4a30, 0, 0.09, 0, 0.66, 0.03, 1.3, 0, 0, 0, { tex: 'wood', det: 0.6, ao: 0.5 });
        for (let i = -3; i <= 3; i++) {
          const L = (1 - (2 / Math.PI) * Math.asin(Math.min(1, Math.pow((Math.abs(i) * 0.18 + 0.08) / 0.64, 1.515)))) * 1.55;
          G.props.plank(B, i % 2 ? P.wood : 0xa9774a, i * 0.18, 0.12, 0, 0.176, 0.05, L * 2, 0, 0, 0, { ao: 0.72 });
        }
        // Wiosła i zwinięta lina.
        for (const s of [-1, 1]) { B.push(s * 0.28, 0.44, 0.1, s * 0.12, 1, 0.03); B.taper(P.woodLight, 0, 0, 0, 0.028, 0.03, 2.3, Math.PI / 2, 0, 0, { seg: 8, tex: 'wood', det: 0.5 }); B.box(0xf0dcb8, 0, 0, 1.25, 0.17, 0.03, 0.46, 0.014, 0, 0, 0, { tex: 'wood' }); B.pop(); }
        for (let i = 0; i < 3; i++) B.torus(0xd8bd8a, 0, 0.18 + i * 0.045, -1.0, 0.17 - i * 0.02, 0.028, Math.PI / 2, 0, 0, { tex: 'bark', det: 0.5, seg: 20 });
      }));
      this.g.position.set(x, 0, z);
      this.g.rotation.y = ry;
      // Dno łódki jako platforma (lekko poniżej krawędzi).
      this.col = G.phys.addBox(x - 0.62, -0.6, z - 1.3, x + 0.62, 0.4, z + 1.3);
      G.props.shoreBox(x, z, 0.8, 1.62, 0.78);
      this.t = Math.random() * 10;
    }
    update(dt) {
      this.t += dt;
      this.g.position.y = Math.sin(this.t * 1.3) * 0.04;
      this.g.rotation.set(Math.sin(this.t * 0.9) * 0.025, this.ry + Math.sin(this.t * 0.4) * 0.03, Math.sin(this.t * 1.1) * 0.04);
    }
  }

  // ---------- Zagubiony przyjaciel ----------
  // Nad jego głową unosi się pękaty, świecący wykrzyknik.
  let bangGeo = null;
  const bang = () => (bangGeo ||= G.mergeGeo((B) => {
    const w = { rough: 0.3, det: 0.08, emi: 0.5 }, c = 0xff3a3a;
    B.sphere(c, 0, 0.37, 0, 0.115, 0.105, 0.115, 0, 0, 0, w);
    B.taper(c, 0, 0.2, 0, 0.115, 0.062, 0.34, 0, 0, 0, { ...w, seg: 18 });
    B.sphere(c, 0, 0.03, 0, 0.062, 0.062, 0.062, 0, 0, 0, w);
    B.sphere(c, 0, -0.15, 0, 0.094, 0.094, 0.094, 0, 0, 0, w);
  }));
  const BANG_L = C(0xff7a5c);
  class Friend {
    constructor(name, x, y, z, look) {
      this.name = name;
      this.look = look;
      this.rabbit = new G.Rabbit({ scale: 0.72, ...look });
      this.rabbit.root.position.set(x, y, z);
      this.rabbit.root.rotation.y = 0.3;
      this.rabbit.setExpr('sad');
      scene.add(this.rabbit.root);
      this.found = false; this.index = 0; this.sobT = 2;
      this.line = look.line || 'Dziękuję!';
      this.called = false; this.hopT = 0;
      this.prev = V(x, y, z);
      this.fpos = V(x, y, z);
      this.mark = new THREE.Mesh(bang(), G.sharedMat('solidDyn'));
      scene.add(this.mark);
    }
    update(dt, t, player, followIndex) {
      const r = this.rabbit;
      if (!this.found) {
        const d = player.center.distanceTo(r.root.position);
        r.root.visible = d < 42;
        const mk = this.mark;
        if ((mk.visible = d < 18 && !this.called)) {
          // Wykrzyknik podskakuje sprężyście i kołysze się na boki.
          const b = Math.abs(Math.sin(t * 3.2)), sq = 1 - (1 - b) ** 6 * 0.22;
          mk.position.set(r.root.position.x, r.root.position.y + 1.68 + b * 0.18, r.root.position.z);
          mk.rotation.set(0, G.camYaw + Math.sin(t * 1.6) * 0.5, Math.sin(t * 3.2) * 0.1);
          mk.scale.set((2 - sq) * 1.25, sq * 1.25, (2 - sq) * 1.25);
          G.fx.glow(mk.position, 0.95, BANG_L, 0.22 + 0.35 * G.gfx.U.uFx.value.w);
        }
        this.sobT -= dt;
        if (this.sobT < 0) { this.sobT = G.u.rand(2, 4); r.squash(0.3); if (d < 10) G.sfx.play('sad'); }
        const face = Math.atan2(player.pos.x - r.root.position.x, player.pos.z - r.root.position.z);
        if (d < 6) r.root.rotation.y = G.u.angleDamp(r.root.rotation.y, face, 4, dt);
        // Gdy Tuptuś się zbliża, przyjaciel woła i podskakuje.
        if (d < 7.5 && !this.called) {
          this.called = true; this.hopT = 0.001;
          G.fx.bubble(r.root, 'Tutaj! Pomocy!', 2.4);
          G.sfx.play('pop');
          mk.visible = false;
        }
        if (this.called && this.hopT === 0 && Math.random() < dt * 0.6 && d < 9) this.hopT = 0.001;
        if (r.root.visible) r.update(dt, { mode: this._air() || 'sad', speed: 0, vy: this._vy(0.35), noIdle: true });
        r.root.position.y = this.fpos.y + this._hop(dt, 0.35);
        if (d < 1.1) this.rescue(followIndex);
        return;
      }
      // Finał: miejsce w półkolu wokół Tuptusia, pyszczkiem do kamery.
      if (this.spot) {
        const pos = this.fpos, dx = this.spot.x - pos.x, dz = this.spot.z - pos.z, d = Math.hypot(dx, dz);
        pos.lerp(this.spot, 1 - Math.exp(-4 * dt));
        r.root.rotation.y = G.u.angleDamp(r.root.rotation.y, d > 0.35 ? Math.atan2(dx, dz) : G.camYaw + this.turn, 8, dt);
        r.update(dt, { mode: this._air() || (d > 0.2 ? 'run' : 'idle'), speed: d * 4, vy: this._vy(0.5), noIdle: true });
        r.root.position.set(pos.x, pos.y + this._hop(dt, 0.5), pos.z);
        G.fields.press(pos.x, pos.z, 0.4, 0.8);
        return;
      }
      // Podążanie śladem Tuptusia.
      const tr = player.trail;
      const lag = 9 + this.index * 7;
      const p = tr[Math.max(0, tr.length - 1 - lag)];
      if (p) {
        const target = V(p.x, p.y, p.z);
        const pos = this.fpos;
        // Zachowujemy odstęp, żeby przyjaciele nie wchodzili Tuptusiowi na głowę.
        const dp = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z);
        if (dp > 1.1 + this.index * 0.75 || Math.abs(pos.y - target.y) > 0.4) pos.lerp(target, 1 - Math.exp(-10 * dt));
        const vx = pos.x - this.prev.x, vz = pos.z - this.prev.z;
        const spd = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
        if (spd > 0.3) r.root.rotation.y = G.u.angleDamp(r.root.rotation.y, Math.atan2(vx, vz), 10, dt);
        const vy = (pos.y - this.prev.y) / Math.max(dt, 1e-4);
        const mode = p.swim ? 'swim' : this._air() || (Math.abs(vy) > 2.5 ? (vy > 0 ? 'jump' : 'fall') : spd > 0.6 ? 'run' : 'idle');
        // Gdy Tuptuś odpoczywa, maluchy też się myją, węszą i drzemią.
        r.update(dt, { mode, speed: spd, vy: this._vy(0.5) || vy });
        this.prev.copy(pos);
        if (!p.swim) G.fields.press(pos.x, pos.z, 0.4, 0.8);
      } else r.update(dt, { mode: 'idle', speed: 0, vy: 0 });
      r.root.position.set(this.fpos.x, this.fpos.y + this._hop(dt, 0.5), this.fpos.z);
    }
    // Wysokość radosnego podskoku (0, gdy nie skacze).
    _hop(dt, h) {
      if (this.hopT <= 0) return 0;
      this.hopT += dt * 2.8;
      if (this.hopT >= 1) { this.hopT = 0; this.rabbit.squash(0.5); return 0; }
      return Math.sin(this.hopT * Math.PI) * h;
    }
    // Tryb i prędkość w pionie podczas podskoku: z nich wynika ułożenie łap.
    _air() { return this.hopT > 0 ? (this.hopT < 0.5 ? 'jump' : 'fall') : null; }
    _vy(h) { return this.hopT > 0 ? Math.cos(this.hopT * Math.PI) * h * 17 : 0; }
    cheer() { if (this.hopT === 0) { this.hopT = 0.001; this.rabbit.setExpr('joy', 1.3); if (Math.random() < 0.5) this.rabbit.binky(); } }
    rescue(index) {
      this.found = true;
      this.index = index;
      this.mark.visible = false;
      this.rabbit.setExpr('smile');
      this.rabbit.setExpr('joy', 3);
      this.rabbit.squash(-0.8);
      this.rabbit.binky();
      this.hopT = 0.001;
      const p = this.rabbit.root.position.clone().add(V(0, 0.7, 0));
      G.fx.hearts(p, 6);
      G.fx.confetti(p, 24);
      G.fx.flash(p, 0xffc0d4, 2.4);
      G.fx.bubble(this.rabbit.root, this.line, 2.8);
      G.sfx.play('friend');
      G.emit('juice', { stop: 0.08 });
      G.emit('friend', this);
    }
    // Miejsce na finałowym „zdjęciu”: po bokach i lekko z tyłu Tuptusia, jeśli jest tam grunt (inaczej zostaje w swoim śladzie).
    gather(p, yaw, i) {
      const a = yaw + [-1.25, 1.25, -1.9, 1.9][i % 4], r = i < 2 ? 1.25 : 2.25, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, y = G.phys.groundBelow(x, z, p.y + 0.6);
      if (Math.abs(y - p.y) < 1.2) { this.spot = V(x, y, z); this.turn = [0.35, -0.35, 0.2, -0.2][i % 4]; }
    }
    celebrate(t, i) {
      if (this.hopT === 0 && Math.random() < 0.02) { this.hopT = 0.001 + i * 0.01; this.rabbit.setExpr('joy', 0.9); if (Math.random() < 0.6) this.rabbit.binky(); }
    }
  }

  return {
    list, addModel, getStarGeo, starMat, blockGeo, hull,
    init(sc) { scene = sc; },
    star: (x, y, z) => { const s = new Star(x, y, z); list.stars.push(s); return s; },
    // Gwiazdka schowana (np. w dzbanku): pojawia się dopiero po reveal().
    hiddenStar: (x, y, z) => { const s = new Star(x, y, z, true); list.stars.push(s); return s; },
    // Łuk gwiazdek nad przeskokiem.
    arc(x0, y0, z0, x1, y1, z1, n, h = 1.2) {
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0.5 : i / (n - 1);
        this.star(G.u.lerp(x0, x1, k), G.u.lerp(y0, y1, k) + Math.sin(k * Math.PI) * h, G.u.lerp(z0, z1, k));
      }
    },
    qblock: (x, y, z) => { const b = new QBlock(x, y, z); list.blocks.push(b); return b; },
    tramp: (x, y, z) => { const t = new Tramp(x, y, z); list.tramps.push(t); return t; },
    mover: (...a) => { const m = new Mover(...a); list.movers.push(m); return m; },
    cloud: (...a) => { const c = new Cloud(...a); list.clouds.push(c); return c; },
    friend: (...a) => { const f = new Friend(...a); list.friends.push(f); return f; },
    boat: (...a) => { const b = new Boat(...a); (list.boats ||= []).push(b); return b; },
    updateMovers(dt, t) {
      for (const m of list.movers) m.update(dt, t);
      for (const c of list.clouds) c.update(dt, t);
    },
    update(dt, t, player) {
      for (const s of list.stars) s.update(dt, t, player);
      drawStars(player);
      for (const b of list.blocks) b.update(dt);
      for (const tr of list.tramps) tr.update(dt);
      for (const b of list.boats || []) b.update(dt);
      let found = 0;
      for (const f of list.friends) if (f.found) found++;
      for (const f of list.friends) f.update(dt, t, player, found);
      for (const e of list.enemies) e.update(dt, t, player);
    },
  };
})();
