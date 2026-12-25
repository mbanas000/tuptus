'use strict';
// Efekty cząsteczkowe: kurz spod łapek, płatki, konfetti, iskierki, plusk, serduszka i „zzz”.
// Cząsteczki są oświetlone tym samym światłem co świat, a iskry mają jasność HDR, więc łapią poświatę.
G.fx = (() => {
  const dummy = new THREE.Object3D();
  let drops, confetti, sparks, sprites, debris, soft, glows;

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = G.u.rand;
  const col = (hex) => new THREE.Color(hex);

  // ---------- Bryłki rysowane jednym poleceniem (konfetti, krople, odłamki) ----------
  class Instanced {
    constructor(scene, geo, mat, max) {
      this.mesh = new THREE.InstancedMesh(geo, mat, max);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.count = 0;
      this.mesh.layers.set(2);
      scene.add(this.mesh);
      this.max = max;
      this.ps = [];
    }
    spawn(p) {
      if (this.ps.length >= this.max) this.ps.shift();
      p.age = 0;
      p.rot ||= new THREE.Euler(Math.random() * 6, Math.random() * 6, 0);
      p.spin ||= new THREE.Vector3();
      p.sx ??= 1; p.sy ??= 1; p.sz ??= 1;
      this.ps.push(p);
    }
    update(dt) {
      if (!this.ps.length) { this.mesh.visible = false; this.mesh.count = 0; return; }
      let n = 0;
      this.ps = this.ps.filter((p) => (p.age += dt) < p.life);
      for (const p of this.ps) {
        p.vel.y += p.g * dt;
        p.vel.multiplyScalar(Math.exp(-p.drag * dt));
        p.pos.addScaledVector(p.vel, dt);
        if (p.floor !== undefined && p.pos.y < p.floor) { p.pos.y = p.floor; p.vel.set(p.vel.x * 0.6, -p.vel.y * 0.25, p.vel.z * 0.6); }
        if (p.flutter) p.pos.x += Math.sin(p.age * 6 + p.flutter) * dt * 0.6;
        p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
        const t = p.age / p.life;
        const s = p.size * (1 - t ** 3);
        dummy.position.copy(p.pos);
        dummy.rotation.copy(p.rot);
        dummy.scale.set(s * p.sx, s * p.sy, s * p.sz);
        dummy.updateMatrix();
        dummy.matrix.toArray(this.mesh.instanceMatrix.array, n * 16);
        p.color.toArray(this.mesh.instanceColor.array, n * 3);
        n++;
      }
      this.mesh.count = n;
      this.mesh.visible = n > 0;
      for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; }
    }
  }

  // Odłamki (skorupy dzbanków, deski skrzynek): podskakują na ziemi i znikają.
  class Debris extends Instanced {
    update(dt) {
      for (const p of this.ps) {
        p.ground = G.phys.groundBelow(p.pos.x, p.pos.z, p.pos.y + 0.3);
        if (p.ground < G.WATER_Y) continue; // nad wodą: odłamek po prostu wpada i tonie
        if (p.pos.y + p.vel.y * dt < p.ground + p.half && p.vel.y < 0) {
          p.vel.y = p.vel.y < -1.2 ? -p.vel.y * 0.35 : 0;
          p.vel.x *= 0.6; p.vel.z *= 0.6;
          p.spin.multiplyScalar(0.5);
          p.pos.y = p.ground + p.half;
          if (p.vel.y === 0) p.g = 0;
        }
      }
      super.update(dt);
    }
  }

  // ---------- Iskry i świetliki: punkty HDR z promykami ----------
  class Sparks {
    constructor(scene, max) {
      this.max = max;
      const g = (this.geo = new THREE.BufferGeometry());
      this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.col = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
      this.sz = new THREE.BufferAttribute(new Float32Array(max * 2), 2);
      g.setAttribute('position', this.pos); g.setAttribute('aC', this.col); g.setAttribute('aS', this.sz);
      for (const a of [this.pos, this.col, this.sz]) a.setUsage(THREE.DynamicDrawUsage);
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...G.gfx.U, uH: { value: 720 } },
        vertexShader: `
          ${G.gfx.LIB}
          uniform float uH; attribute vec3 aC; attribute vec2 aS; varying vec3 vC; varying float vK;
          void main() { vC = aC; vK = aS.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = max(aS.x * projectionMatrix[1][1] * uH * 0.5 / gl_Position.w, 1.5); }`,
        fragmentShader: `
          varying vec3 vC; varying float vK;
          void main() {
            vec2 q = gl_PointCoord * 2.0 - 1.0; float r2 = dot(q, q);
            float core = exp(-r2 * 16.0), halo = exp(-r2 * 4.0) * 0.16;
            vec2 a = abs(q); float ray = exp(-a.x * 20.0 - a.y * 3.2) + exp(-a.y * 20.0 - a.x * 3.2);
            float s = (core + halo + ray * 0.75 * vK) * smoothstep(1.0, 0.55, r2);
            gl_FragColor = vec4(vC * s, 1.0);
          }`,
      });
      G.gfx.blend(mat, 'add1');
      this.points = new THREE.Points(g, mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = 15;
      this.points.layers.set(2);
      scene.add(this.points);
      this.ps = [];
    }
    spawn(p) { if (this.ps.length >= this.max) this.ps.shift(); p.age = 0; this.ps.push(p); }
    update(dt) {
      this.ps = this.ps.filter((p) => (p.age += dt) < p.life);
      let n = 0;
      for (const p of this.ps) {
        p.vel.multiplyScalar(Math.exp(-3 * dt));
        p.vel.y += (p.g || 0) * dt;
        p.pos.addScaledVector(p.vel, dt);
        const t = p.age / p.life;
        const fade = p.soft ? Math.sin(t * Math.PI) * p.soft : (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
        const f = fade * (p.soft ? 0.7 + 0.3 * Math.sin(p.age * 3 + p.seed) : 2.6 * (0.6 + 0.4 * Math.sin(p.age * 30 + p.seed)));
        if (p.wander) { p.pos.x += Math.sin(p.age * 1.3 + p.seed) * dt * 0.25; p.pos.z += Math.cos(p.age * 1.1 + p.seed) * dt * 0.2; }
        this.pos.array[n * 3] = p.pos.x; this.pos.array[n * 3 + 1] = p.pos.y; this.pos.array[n * 3 + 2] = p.pos.z;
        this.col.array[n * 3] = p.color.r * f; this.col.array[n * 3 + 1] = p.color.g * f; this.col.array[n * 3 + 2] = p.color.b * f;
        this.sz.array[n * 2] = p.size ?? 0.42; this.sz.array[n * 2 + 1] = p.soft ? 0 : 1;
        n++;
      }
      this.geo.setDrawRange(0, n);
      this.points.visible = n > 0;
      this.points.material.uniforms.uH.value = G.gfx.S.h;
      for (const a of [this.pos, this.col, this.sz]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }

  // ---------- Poświaty: miękkie krążki zgłaszane co klatkę (gwiazdki, bloki, świetliki) ----------
  class Glows {
    constructor(scene, max) {
      this.max = max; this.n = 0;
      const g = (this.geo = new THREE.InstancedBufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
      g.setIndex([0, 1, 2, 1, 3, 2]);
      this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      g.setAttribute('iA', this.a); g.setAttribute('iC', this.c);
      const m = new THREE.ShaderMaterial({
        vertexShader: 'attribute vec4 iA; attribute vec3 iC; varying vec2 vQ; varying vec3 vC; void main() { vQ = position.xy; vC = iC; vec4 c = viewMatrix * vec4(iA.xyz, 1.0); c.xyz += normalize(-c.xyz) * iA.w * 0.4; c.xy += position.xy * iA.w; gl_Position = projectionMatrix * c; }',
        fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main() { float f = max(1.0 - length(vQ), 0.0); gl_FragColor = vec4(vC * (f * f * 0.35 + f * f * f * f * 0.9), 1.0); }',
      });
      this.mesh = new THREE.Mesh(g, G.gfx.blend(m, 'add1'));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; this.mesh.layers.set(2);
      scene.add(this.mesh);
    }
    push(p, size, c, k) {
      if (this.n >= this.max) return;
      const i = this.n++;
      this.a.array.set([p.x, p.y, p.z, size], i * 4); this.c.array.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    flush() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; this.a.needsUpdate = this.c.needsUpdate = true; this.n = 0; }
  }
  // ---------- Rysunki zwrócone do kamery (serce, „z”, dymek, rozbłysk) ----------
  class SpritePool {
    constructor(scene) { this.scene = scene; this.items = []; this.tex = {}; }
    texture(kind) {
      if (this.tex[kind]) return this.tex[kind];
      this.tex[kind] = G.tex.canvas(128, 128, (g, w) => {
        g.scale(2, 2);
        if (kind === 'heart') {
          const gr = g.createLinearGradient(0, 12, 0, 54);
          gr.addColorStop(0, '#ff8fa8'); gr.addColorStop(1, '#e8406a');
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(32, 54);
          g.bezierCurveTo(4, 34, 8, 8, 32, 20);
          g.bezierCurveTo(56, 8, 60, 34, 32, 54);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.7)';
          g.beginPath(); g.ellipse(21, 24, 6, 4, -0.6, 0, Math.PI * 2); g.fill();
        } else {
          g.font = '800 48px "Baloo 2", sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 8; g.strokeStyle = '#7d8fb0'; g.strokeText('z', w / 4, w / 4 + 2);
          g.fillStyle = '#ffffff'; g.fillText('z', w / 4, w / 4 + 2);
        }
      });
      return this.tex[kind];
    }
    spawn(kind, pos, vel, life, size, o = {}) {
      const c = new THREE.Color(o.color ?? 0xffffff).multiplyScalar(o.bright ?? 1.5);
      const mat = new THREE.SpriteMaterial({ map: o.tex || this.texture(kind), depthTest: o.depthTest ?? true, toneMapped: false });
      mat.color.copy(c);
      G.gfx.blend(mat, o.additive ? 'add' : 'normal');
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.renderOrder = o.renderOrder ?? 16;
      sp.layers.set(2);
      this.scene.add(sp);
      const it = { sp, vel, life, age: 0, size, aspect: o.aspect || 1, mode: o.mode || 'float', peak: o.peak ?? 1, light: o.light ? new THREE.Color(o.color) : null };
      this._apply(it);
      this.items.push(it);
      return it;
    }
    _apply(it) {
      const t = it.age / it.life;
      let s, a;
      if (it.mode === 'flash') { s = 0.25 + (1 - (1 - t) ** 3) * 0.75; a = (1 - t) ** 2; }
      else { s = 0.6 + Math.min(1, t * 4) * 0.4; a = t > 0.6 ? 1 - (t - 0.6) / 0.4 : Math.min(1, t * 6); }
      it.sp.material.opacity = a * it.peak;
      it.sp.scale.set(it.size * s * it.aspect, it.size * s, 1);
      // Rozbłysk na moment oświetla trawę dookoła.
      if (it.light) G.fields.light(it.sp.position.x, it.sp.position.z, it.size * 1.5, it.light, a * 2.4);
    }
    update(dt) {
      this.items = this.items.filter((it) => {
        it.age += dt;
        if (it.age >= it.life) { this.scene.remove(it.sp); it.sp.material.dispose(); return false; }
        it.sp.position.addScaledVector(it.vel, dt);
        if (it.mode === 'float') it.sp.position.x += Math.sin(it.age * 4) * dt * 0.3;
        this._apply(it);
        return true;
      });
    }
  }


  // ---------- Smuga powietrza: wstęga między koniuszkiem ucha a punktem niżej ----------
  class EarTrail {
    constructor(scene, life = 0.26, max = 14) {
      this.life = life; this.max = max; this.samples = [];
      this.geo = new THREE.BufferGeometry();
      this.pos = new Float32Array(max * 2 * 3);
      this.col = new Float32Array(max * 2 * 4);
      this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
      this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
      const idx = [];
      for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      this.geo.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        uniforms: { ...G.gfx.U }, side: THREE.DoubleSide,
        vertexShader: `${G.gfx.LIB} attribute vec4 color; varying vec4 vC; void main() { vC = vec4(ambientLight(vec3(0.0, 1.0, 0.0)) * 1.3 + uSunCol * 0.3, color.a); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: 'varying vec4 vC; void main() { gl_FragColor = vC; }',
      });
      this.mesh = new THREE.Mesh(this.geo, G.gfx.blend(m));
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 13;
      this.mesh.visible = false;
      this.mesh.layers.set(2);
      scene.add(this.mesh);
    }
    push(a, b, strength = 1) {
      this.samples.unshift({ a: a.clone(), b: b.clone(), age: 0, k: strength });
      if (this.samples.length > this.max) this.samples.pop();
    }
    update(dt) {
      for (const s of this.samples) s.age += dt;
      this.samples = this.samples.filter((s) => s.age < this.life);
      const n = this.samples.length;
      this.mesh.visible = n > 1;
      if (n < 2) return;
      for (let i = 0; i < this.max; i++) {
        const s = this.samples[Math.min(i, n - 1)], o = i * 6, c = i * 8;
        // Wstęga zwęża się ku końcowi (punkt b zbliża się do koniuszka).
        const w = 1 - i / n;
        this.pos[o] = s.a.x; this.pos[o + 1] = s.a.y; this.pos[o + 2] = s.a.z;
        this.pos[o + 3] = s.a.x + (s.b.x - s.a.x) * w; this.pos[o + 4] = s.a.y + (s.b.y - s.a.y) * w; this.pos[o + 5] = s.a.z + (s.b.z - s.a.z) * w;
        const al = i < n ? (1 - s.age / this.life) * w * 0.6 * s.k : 0;
        this.col[c + 3] = al; this.col[c + 7] = al * 0.15;
      }
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
  }

  // ---------- Półprzezroczyste obłoczki kurzu ----------
  // Poszarpane szumem chmurki zwrócone do kamery; rosną i rzedną, a światło i cień biorą ze świata.
  class SoftDust {
    constructor(scene, max) {
      this.max = max;
      this.ps = [];
      const g = (this.geo = new THREE.InstancedBufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
      g.setIndex([0, 1, 2, 1, 3, 2]);
      this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
      g.setAttribute('iA', this.a); g.setAttribute('iB', this.b); g.setAttribute('iC', this.c);
      for (const a of [this.a, this.b, this.c]) a.setUsage(THREE.DynamicDrawUsage);
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...G.gfx.U },
        vertexShader: `
          ${G.gfx.LIB}
          attribute vec4 iA, iB; attribute vec2 iC; varying vec2 vQ; varying vec4 vC; varying vec3 vWp, vUp; varying float vS;
          void main() {
            vQ = position.xy; vS = iC.y;
            float s = iA.w * 0.5, cr = cos(iC.x), sr = sin(iC.x);
            float sh = shadowStatic(iA.xyz + vec3(0.0, 0.25, 0.0), vec3(0.0, 1.0, 0.0), 0.5) * cloudShadow(iA.xz);
            vC = vec4(iB.rgb * (ambientLight(vec3(0.0, 0.7, 0.0)) * 0.95 + uSunCol * (0.05 + 0.24 * sh) + localLight(iA.xyz, 1.0) * 0.6), iB.a);
            vec4 c = viewMatrix * vec4(iA.xyz, 1.0);
            // Lekko przysuwamy obłoczek do kamery, żeby ziemia nie ucinała go ostrą krawędzią.
            c.xyz += normalize(-c.xyz) * s * 0.9;
            c.xy += vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr) * s * 1.35;
            vUp = vec3(sr, cr, 0.0);
            vWp = iA.xyz;
            gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: `
          ${G.gfx.LIB}
          varying vec2 vQ; varying vec4 vC; varying vec3 vWp, vUp; varying float vS;
          void main() {
            float r = length(vQ);
            vec4 n = textureLod(uNoise, vQ * 0.16 + vS, 0.0);
            float a = smoothstep(1.0, 0.1, r + (n.g - 0.45) * 1.1) * smoothstep(1.0, 0.8, r);
            a *= vC.a * (0.55 + 0.9 * n.b);
            if (a < 0.004) discard;
            float lit = 0.86 + 0.3 * dot(vQ, vUp.xy) + (n.r - 0.5) * 0.35;
            gl_FragColor = vec4(fogged(vC.rgb * lit, vWp), min(a, 1.0));
          }`,
      });
      this.mesh = new THREE.Mesh(g, G.gfx.blend(mat));
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 12;
      this.mesh.layers.set(2);
      scene.add(this.mesh);
    }
    spawn(p) {
      if (this.ps.length >= this.max) this.ps.shift();
      p.age = 0; p.rot = Math.random() * Math.PI * 2; p.spin = R(-0.9, 0.9); p.seed = Math.random();
      this.ps.push(p);
    }
    update(dt) {
      this.lastUpdate = performance.now();
      this.ps = this.ps.filter((p) => (p.age += dt) < p.life);
      let n = 0;
      const A = this.a.array, B = this.b.array, C = this.c.array;
      for (const p of this.ps) {
        p.vel.multiplyScalar(Math.exp(-p.drag * dt));
        p.vel.y += p.g * dt;
        p.pos.addScaledVector(p.vel, dt);
        const t = p.age / p.life;
        const size = p.size * (0.55 + 0.9 * (1 - (1 - t) ** 2));
        const alpha = p.alpha * (t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.6));
        A[n * 4] = p.pos.x; A[n * 4 + 1] = p.pos.y; A[n * 4 + 2] = p.pos.z; A[n * 4 + 3] = size;
        B[n * 4] = p.color.r; B[n * 4 + 1] = p.color.g; B[n * 4 + 2] = p.color.b; B[n * 4 + 3] = alpha;
        C[n * 2] = p.rot + p.spin * p.age; C[n * 2 + 1] = p.seed;
        n++;
      }
      this.geo.instanceCount = n;
      this.mesh.visible = n > 0;
      for (const a of [this.a, this.b, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }

  return {
    EarTrail,
    init(scene) {
      drops = new Instanced(scene, new THREE.IcosahedronGeometry(1, 1), G.mat(0xffffff, { rough: 0.12, emissive: 0x24404a, ei: 1 }), 160);
      const flake = new THREE.PlaneGeometry(1, 0.75, 2, 1);
      { const p = flake.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) ** 2 * 0.7); flake.computeVertexNormals(); flake.rotateX(-Math.PI / 2); }
      confetti = new Instanced(scene, flake, G.mat(0xffffff, { rough: 0.55, side: THREE.DoubleSide, tr: 0.3 }), 400);
      sparks = new Sparks(scene, 500);
      sprites = new SpritePool(scene);
      debris = new Debris(scene, new ADDONS.RoundedBoxGeometry(1, 1, 1, 1, 0.14), G.mat(0xffffff, { rough: 0.6 }), 120);
      debris.mesh.layers.set(0);
      G.gfx.castDynamic(debris.mesh);
      soft = new SoftDust(scene, 360);
      glows = new Glows(scene, 90);
    },
    update(dt) {
      drops.update(dt); confetti.update(dt); sparks.update(dt); sprites.update(dt); debris.update(dt); soft.update(dt); glows.flush();
    },
    // Poświata wokół świecącego przedmiotu; zgłaszana w każdej klatce.
    glow(p, size, color, k = 1) { glows.push(p, size, color, k); },
    // Rozprysk odłamków: kind 'pot' (skorupy) albo 'crate' (deski).
    debris(p, kind, colors) {
      const n = kind === 'crate' ? 11 : 13;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = R(1.2, 3.2);
        const size = kind === 'crate' ? R(0.16, 0.24) : R(0.12, 0.2);
        const shape = kind === 'crate' ? [R(1.6, 2.4), 0.3, 0.55] : [1, R(0.22, 0.34), R(0.7, 1)];
        debris.spawn({ pos: p.clone().add(V(R(-0.25, 0.25), R(0, 0.5), R(-0.25, 0.25))), vel: V(Math.cos(a) * s, R(3, 6.5), Math.sin(a) * s),
          g: -18, drag: 0.4, life: R(1.4, 2.0), size, spin: V(R(-10, 10), R(-10, 10), R(-10, 10)),
          sx: shape[0], sy: shape[1], sz: shape[2], half: size * shape[1] * 0.5, color: col(G.u.pick(colors)) });
      }
    },
    // Kurz spod łapek: półprzezroczyste obłoczki, które rosną i rzedną.
    // k: wielkość obłoczka; vx, vz: dokąd leci (przy odbiciu do tyłu).
    dust(p, n = 2, color = 0xe9dcc4, k = 1, vx = 0, vz = 0) {
      for (let i = 0; i < n; i++) {
        soft.spawn({ pos: V(p.x + R(-0.2, 0.2), p.y + 0.16 * k, p.z + R(-0.2, 0.2)), vel: V(vx + R(-0.6, 0.6), R(0.25, 0.7) * k, vz + R(-0.6, 0.6)),
          g: 0.15, drag: 2.6, life: R(0.6, 0.95) * (0.4 + 0.6 * k), size: R(0.38, 0.58) * k, alpha: R(0.45, 0.62) * (0.3 + 0.7 * k), color: col(color).offsetHSL(0, 0, R(-0.04, 0.02)) });
      }
    },
    // Pierścień kurzu przy lądowaniu (na wodzie – mgiełka bryzgów).
    ring(p, n = 12, color = 0xe9dcc4, speed = 2.4, k = 1) {
      const m = Math.max(5, Math.round(n * 0.7));
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + R(-0.2, 0.2);
        const s = speed * R(0.7, 1.1);
        soft.spawn({ pos: V(p.x + Math.cos(a) * 0.25, p.y + 0.14, p.z + Math.sin(a) * 0.25), vel: V(Math.cos(a) * s, R(0.15, 0.5), Math.sin(a) * s),
          g: 0.1, drag: 3.6, life: R(0.55, 0.85) * (0.4 + 0.6 * k), size: R(0.4, 0.62) * k, alpha: R(0.4, 0.58) * (0.3 + 0.7 * k), color: col(color) });
      }
    },
    poof(p, n = 14, color = 0xffffff) {
      for (let i = 0; i < n; i++) {
        const d = V(R(-1, 1), R(-0.3, 1), R(-1, 1)).normalize();
        soft.spawn({ pos: p.clone().addScaledVector(d, 0.2), vel: d.multiplyScalar(R(1.6, 3.2)), g: 0.5, drag: 4,
          life: R(0.55, 0.9), size: R(0.5, 0.85), alpha: R(0.6, 0.85), color: col(color).offsetHSL(0, 0, R(-0.04, 0)) });
      }
    },
    splash(p, big = true) {
      const n = big ? 30 : 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R(-0.2, 0.2), s = big ? R(0.9, 2.4) : R(0.5, 1.5);
        drops.spawn({ pos: V(p.x + Math.cos(a) * 0.2, 0.05, p.z + Math.sin(a) * 0.2), vel: V(Math.cos(a) * s, R(2.5, big ? 6.4 : 3.2), Math.sin(a) * s), g: -16, drag: 0.5,
          life: R(0.5, 0.85), size: R(0.025, big ? 0.075 : 0.05), color: col(i % 3 ? 0xcfeefc : 0xffffff) });
      }
      G.fields.drop(p.x, p.z, big ? 0.55 : 0.3, big ? -0.3 : -0.12);
      if (big) this.ring(V(p.x, 0, p.z), 14, 0xf4fbff, 2.8);
    },
    petals(p, n = 3) {
      const cs = [0xfffcf4, 0xf796b4, 0xffd0de, 0xfffcf4];
      for (let i = 0; i < n; i++) {
        confetti.spawn({ pos: V(p.x + R(-0.3, 0.3), p.y + R(0.1, 0.3), p.z + R(-0.3, 0.3)), vel: V(R(-0.8, 0.8), R(1.2, 2.2), R(-0.8, 0.8)),
          g: -2.2, drag: 2.2, life: R(0.9, 1.4), size: R(0.08, 0.12), spin: V(R(-6, 6), R(-6, 6), R(-6, 6)), flutter: R(0, 6), color: col(G.u.pick(cs)) });
      }
    },
    confetti(p, n = 30) {
      const cs = [0xffcd2e, 0xf796b4, 0x72b9f2, 0x86cf4f, 0xb48cf0, 0xffffff, 0xff9a5a];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = R(1, 3.2);
        confetti.spawn({ pos: p.clone(), vel: V(Math.cos(a) * s, R(3.5, 7), Math.sin(a) * s), g: -9, drag: 1.6,
          life: R(1.1, 1.7), size: R(0.09, 0.15), spin: V(R(-12, 12), R(-12, 12), R(-12, 12)), flutter: R(0, 6), color: col(G.u.pick(cs)) });
      }
    },
    sparkle(p, n = 10, color = 0xfff2a8, speed = 2.5) {
      for (let i = 0; i < n; i++) {
        const d = V(R(-1, 1), R(-0.5, 1), R(-1, 1)).normalize();
        sparks.spawn({ pos: p.clone(), vel: d.multiplyScalar(R(0.5, 1) * speed), life: R(0.4, 0.8), color: col(color), seed: Math.random() * 10, size: R(0.3, 0.6) });
      }
    },
    twinkle(p, color = 0xfff2a8) {
      sparks.spawn({ pos: p.clone(), vel: V(R(-0.2, 0.2), R(0.2, 0.6), R(-0.2, 0.2)), life: R(0.5, 0.9), color: col(color), seed: Math.random() * 10, size: R(0.35, 0.6) });
    },
    hearts(p, n = 5) {
      for (let i = 0; i < n; i++) {
        setTimeout(() => sprites.spawn('heart', V(p.x + R(-0.4, 0.4), p.y + R(0, 0.3), p.z + R(-0.2, 0.2)), V(R(-0.3, 0.3), R(1.0, 1.6), 0), 1.4, R(0.35, 0.5)), i * 110);
      }
    },
    zzz(p) { sprites.spawn('z', V(p.x + 0.2, p.y, p.z), V(0.25, 0.55, 0), 2.2, 0.32); },
    // Mgiełka u podstawy wodospadu.
    mist(p) {
      // Bez mgiełki podczas pauzy (nie rozpływałaby się) i z zapasem miejsca na kurz spod łapek.
      if (performance.now() - soft.lastUpdate > 250 || soft.ps.length > soft.max - 80) return;
      soft.spawn({ pos: p.clone(), vel: V(R(-0.8, 0.8), R(0.6, 1.4), R(0, 1.0)), g: 0.2, drag: 1.2,
        life: R(1.6, 2.6), size: R(1.8, 3.4), alpha: R(0.28, 0.42), color: col(0xffffff) });
    },
    // Krótki rozbłysk światła (zbieranie gwiazdki, trafienie w blok).
    flash(p, color = 0xfff0a0, size = 2.2, life = 0.32) {
      sprites.spawn('glow', p.clone(), V(0, 0, 0), life, size, { tex: G.tex.glow(), additive: true, color, mode: 'flash', peak: 0.9, bright: 2.2, light: true });
    },
    // Dymek z tekstem nad głową (obj: kto mówi, up: jak wysoko nad jego stopami).
    bubble(obj, text, life = 2.6, up = 1.5) { G.ui.say(obj, text, life, up); },
    // Unoszący się złoty pyłek w świetle złotej godziny.
    mote(p, color = null, glow = 0) {
      sparks.spawn({ pos: p.clone(), vel: V(R(-0.15, 0.15), R(0.05, 0.25), R(-0.1, 0.1)), life: R(2.5, 4.5),
        color: col(color ?? G.u.pick([0xffe7a8, 0xfff4d6, 0xffd9a0])),
        seed: Math.random() * 10, soft: glow || R(0.5, 1.1), wander: true, size: R(0.1, 0.2) });
    },
    // Płatek powoli opadający z drzewa.
    drift(p, color = null) {
      const c = color ?? G.u.pick([0xffffff, 0xffd0de, 0xf796b4, 0xfff6c8]);
      confetti.spawn({ pos: p.clone(), vel: V(R(0.2, 0.6), R(-0.2, 0), R(-0.2, 0.2)), g: -0.5, drag: 1.2, life: R(3.5, 5), size: R(0.08, 0.12),
        spin: V(R(-3, 3), R(-3, 3), R(-3, 3)), flutter: R(0, 6), color: col(c), floor: 0.02 });
    },
    // Smuga iskierek za kulką.
    trail(p, color = 0xffffff) {
      sparks.spawn({ pos: p.clone().add(V(R(-0.2, 0.2), R(0, 0.4), R(-0.2, 0.2))), vel: V(0, R(0.2, 0.6), 0), life: R(0.3, 0.5), color: col(color), seed: Math.random() * 10, size: 0.3 });
    },
  };
})();
