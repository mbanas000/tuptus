'use strict';
// Życie w tle: motyle, rybki, świetliki, złoty pyłek w powietrzu i płatki opadające z drzew.
G.ambient = (() => {
  const flies = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = G.u.rand;
  let moteT = 0;

  // ---------- Motyle: wszystkie w jednym poleceniu rysowania, skrzydła machają w shaderze ----------
  const UPPER = [[0, 0.03], [0.07, 0.12], [0.17, 0.2], [0.27, 0.225], [0.315, 0.17], [0.29, 0.08], [0.23, 0.01], [0.12, -0.015], [0, -0.01]];
  const LOWER = [[0, 0.0], [0.1, -0.005], [0.2, -0.03], [0.245, -0.1], [0.21, -0.18], [0.14, -0.215], [0.07, -0.17], [0, -0.05]];
  let bug = null;
  function butterflies(scene, max) {
    const pos = [], nor = [], par = [], idx = [];
    const wing = (pts, part, s) => {
      const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), o = pos.length / 3, n = pts.length;
      const put = (x, z, e) => { pos.push(x * s, part ? -0.004 : 0, z); nor.push(0, 1, 0); par.push(s, e, part); };
      put(c[0], c[1], 0);
      for (const k of [0.7, 1]) for (const p of pts) put(c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k, k);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = o + 1 + i, b = o + 1 + j; idx.push(o, a, b, a, a + n, b, b, a + n, b + n); }
    };
    for (const s of [-1, 1]) { wing(LOWER, 1, s); wing(UPPER, 0, s); }
    // Tułów, główka i czułki.
    const blob = (x, y, z, sx, sy, sz) => { const g = G.GEO.sphereTiny, P = g.attributes.position, N = g.attributes.normal, o = pos.length / 3; for (let i = 0; i < P.count; i++) { pos.push(x + P.getX(i) * sx, y + P.getY(i) * sy, z + P.getZ(i) * sz); nor.push(N.getX(i), N.getY(i), N.getZ(i)); par.push(0, 0, 2); } for (let i = 0; i < g.index.count; i++) idx.push(o + g.index.getX(i)); };
    blob(0, 0, -0.02, 0.018, 0.018, 0.1); blob(0, 0.006, 0.09, 0.022, 0.022, 0.024);
    for (const s of [-1, 1]) blob(s * 0.028, 0.03, 0.135, 0.004, 0.03, 0.004);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(par, 3)); g.setIndex(idx);
    const iT = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), iC = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    iT.setUsage(THREE.DynamicDrawUsage); iC.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iT', iT); g.setAttribute('iC', iC);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'butterfly', uniforms: { ...G.gfx.U }, side: THREE.DoubleSide,
      vertexShader: `
        ${G.gfx.LIB}
        attribute vec3 aP; attribute vec4 iT, iC; varying vec3 vWp, vN, vC, vP; varying float vSh;
        void main() {
          vec3 p = position, n = normal; float x = abs(p.x), a = iC.w * (aP.z > 0.5 ? 0.86 : 1.0);
          if (aP.x != 0.0) { p = vec3(aP.x * x * cos(a), p.y + x * sin(a), p.z); n = vec3(-aP.x * sin(a), cos(a), 0.0); }
          p.yz = mat2(0.94, -0.34, 0.34, 0.94) * p.yz * 1.12; p.x *= 1.12;
          float c = cos(iT.w), s = sin(iT.w); mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
          vWp = iT.xyz + r * p; vN = r * n; vC = iC.rgb; vP = aP;
          vSh = shadowStatic(vWp, vec3(0.0, 1.0, 0.0), 0.5) * cloudShadow(vWp.xz);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.0);
        }`,
      fragmentShader: `
        ${G.gfx.LIB}
        varying vec3 vWp, vN, vC, vP; varying float vSh;
        void main() {
          vec3 n = normalize(vN), V = normalize(cameraPosition - vWp), alb = vec3(0.05, 0.035, 0.03);
          if (dot(n, V) < 0.0) n = -n;
          float w = step(vP.z, 1.5), e = vP.y;
          if (w > 0.5) {
            // Jasny środek skrzydła, nasycone pole i ciemny rant z kropkami.
            alb = mix(min(vC * 1.25 + 0.12, vec3(1.0)), vC, smoothstep(0.1, 0.6, e));
            alb = mix(alb, vC * 0.12, smoothstep(0.78, 0.92, e));
          }
          float d = dot(n, uSunDir);
          vec3 c = alb * (uSunCol * (max(d, 0.0) * 0.8 + 0.18) * vSh + ambientLight(n) + localLight(vWp, 0.8));
          c += alb * alb * uSunCol * (max(-d, 0.0) * 0.9 * vSh * w) + vC * (0.42 * uFx.w * w * (1.0 - smoothstep(0.6, 0.95, e)));
          gl_FragColor = vec4(fogged(c, vWp), 0.5);
        }`,
    }));
    m.frustumCulled = false; m.layers.set(2);
    scene.add(m);
    return { m, iT, iC };
  }

  // ---------- Świetliki: nocą krążą nad trawą i kładą na niej ciepłe plamy światła ----------
  const fire = [], FIRE = new THREE.Color(0.95, 0.9, 0.28), tmp = V();
  function updateFireflies(dt, focus, night) {
    if (night < 0.25) return;
    const k = G.u.clamp((night - 0.25) / 0.6, 0, 1);
    while (fire.length < 11) fire.push({ x: 1e9, z: 0, y: 0, t: R(0, 50), a: R(0.25, 0.5), b: R(0.3, 0.6), r: R(0.7, 1.7), age: 0, life: 0 });
    for (const f of fire) {
      f.t += dt; f.age += dt;
      if (f.age > f.life || Math.abs(f.x - focus.x) > 15) {
        // Nowe miejsce: gdzieś nad łąką w pobliżu, na właściwej wysokości.
        f.x = focus.x + R(-11, 11); f.z = R(-6, 3.8); f.age = 0; f.life = R(7, 13);
        const top = G.terrain.at(f.x, f.z);
        f.y = top && top.top > 0.3 ? top.top : 0.25;
      }
      const fade = Math.min(1, f.age * 0.8, (f.life - f.age) * 0.8), p = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(f.t * 1.9 + f.r * 9), 1.5);
      tmp.set(f.x + Math.sin(f.t * f.a) * f.r + Math.sin(f.t * 1.3) * 0.2, f.y + 0.75 + Math.sin(f.t * f.b * 1.7) * 0.35, f.z + Math.cos(f.t * f.b) * f.r * 0.8);
      const s = fade * p * k;
      G.fx.glow(tmp, 0.34, FIRE, 2.3 * s);
      G.fx.glow(tmp, 0.075, FIRE, 9 * s);
      G.fields.light(tmp.x, tmp.z, 1.7, FIRE, 0.62 * s);
    }
  }

  // ---------- Rybki: pływają pod taflą i co jakiś czas wyskakują łukiem nad wodę ----------
  const fishes = [], fishGeo = {};
  const FISH = [[0xf07a24, 0xfff2e2], [0x3f98e0, 0xdff2ff], [0xf5b52a, 0xf0702a], [0xee6a88, 0xfff0f2]];
  function fishModel(k) {
    const [body, accent] = FISH[k], W = { rough: 0.22, det: 0.15 };
    const geo = (fishGeo[k] ||= [
      G.mergeGeo((B) => {
        B.sphere(body, 0, 0.005, 0, 0.14, 0.145, 0.3, 0, 0, 0, { ...W, detail: 'mid' });
        B.sphere(accent, 0, -0.04, 0.02, 0.122, 0.105, 0.262, 0, 0, 0, W);
        // Pasy na bokach.
        for (const z of [0.09, -0.07]) B.sphere(accent, 0, 0.012, z, 0.142 - Math.abs(z) * 0.12, 0.146 - Math.abs(z) * 0.12, 0.026, 0, 0, 0, W);
        B.sphere(accent, 0, 0.15, -0.04, 0.02, 0.085, 0.13, 0.35, 0, 0, W);
        B.sphere(accent, 0, -0.13, -0.09, 0.016, 0.05, 0.07, -0.4, 0, 0, W);
        for (const s of [-1, 1]) {
          B.sphere(0xffffff, s * 0.098, 0.045, 0.18, 0.042, 0.046, 0.042, 0, 0, 0, { ...W, det: 0, detail: 'low' });
          B.sphere(0x14100f, s * 0.122, 0.047, 0.194, 0.027, 0.031, 0.027, 0, 0, 0, { ...W, det: 0, detail: 'low' });
          B.sphere(0xffffff, s * 0.139, 0.062, 0.207, 0.009, 0.009, 0.009, 0, 0, 0, { det: 0, detail: 'tiny', emi: 0.1 });
          B.sphere(accent, s * 0.15, -0.045, 0.03, 0.012, 0.05, 0.085, 0.2, s * 0.6, s * 0.7, W);
        }
      }),
      G.mergeGeo((B) => { for (const s of [-1, 1]) B.sphere(body, 0, s * 0.075, -0.1, 0.018, 0.12, 0.075, -s * 0.65, 0, 0, W); B.sphere(accent, 0, 0, -0.06, 0.02, 0.07, 0.05, 0, 0, 0, W); }),
    ]);
    const g = new THREE.Group(), mat = G.sharedMat('solidDyn'), b = new THREE.Mesh(geo[0], mat), tail = new THREE.Mesh(geo[1], mat);
    tail.position.z = -0.26;
    g.add(b, tail);
    g.scale.setScalar(1.35);
    return { g, tail, parts: [b, tail] };
  }
  // Pod wodą rybki nie trafiają do odbicia; w locie już tak.
  const setLayer = (f, n) => f.parts.forEach((m) => m.layers.set(n));
  function addFish(scene, x, z, i) {
    const f = fishModel(i % FISH.length);
    f.home = V(x, -0.5, z);
    f.ang = Math.random() * Math.PI * 2;
    f.r = R(0.8, 1.6);
    f.spd = R(0.5, 0.9) * (Math.random() < 0.5 ? 1 : -1);
    f.pos = V(x, -0.5, z);
    f.vel = V();
    f.state = 'swim';
    f.timer = R(2, 7);
    f.t = Math.random() * 10;
    f.g.position.copy(f.pos);
    setLayer(f, 2);
    scene.add(f.g);
    fishes.push(f);
  }
  function updateFish(dt, focus, player) {
    for (const f of fishes) {
      const far = Math.abs(f.home.x - focus.x) > 34;
      f.g.visible = !far;
      if (far) continue;
      f.t += dt;
      f.tail.rotation.y = Math.sin(f.t * (f.state === 'jump' ? 22 : 9)) * 0.45;
      const dp = Math.hypot(player.pos.x - f.pos.x, player.pos.z - f.pos.z);
      if (f.state === 'swim') {
        // Spłoszona rybka przyspiesza (i czasem wyskakuje), gdy Tuptuś podpływa.
        const scared = player.swimming && dp < 2.2;
        f.ang += f.spd * dt * (scared ? 3.5 : 1) / f.r;
        const tx = f.home.x + Math.cos(f.ang) * f.r, tz = f.home.z + Math.sin(f.ang) * f.r;
        const dx = tx - f.pos.x, dz = tz - f.pos.z;
        f.pos.set(tx, -0.5 + Math.sin(f.t * 1.3) * 0.08, tz);
        if (dx * dx + dz * dz > 1e-7) f.g.rotation.set(0, Math.atan2(dx, dz), 0);
        f.timer -= dt * (scared ? 4 : 1);
        if (f.timer <= 0) {
          f.timer = R(3, 8);
          const h = f.g.rotation.y, hs = R(1.8, 2.8), vy = R(6, 7.5);
          const land = V(f.pos.x + Math.sin(h) * hs * (2 * vy / 14), 0, f.pos.z + Math.cos(h) * hs * (2 * vy / 14));
          if (G.water.shoreAt(f.pos.x, f.pos.z) > 0.6 && G.water.shoreAt(land.x, land.z) > 0.8) {
            f.state = 'jump';
            setLayer(f, 0);
            f.vel.set(Math.sin(h) * hs, vy, Math.cos(h) * hs);
            f.pos.y = -0.1;
            f.flip = Math.random() < 0.35;
            G.fx.splash(f.pos, false);
            G.fx.ring(V(f.pos.x, 0, f.pos.z), 8, 0xf4fbff, 1.4);
          }
        }
      } else {
        f.vel.y -= 14 * dt;
        f.pos.addScaledVector(f.vel, dt);
        const pitch = Math.atan2(-f.vel.y, Math.hypot(f.vel.x, f.vel.z));
        f.g.rotation.set(pitch, Math.atan2(f.vel.x, f.vel.z), f.flip ? f.t * 9 : 0, 'YXZ');
        if (Math.random() < dt * 10) G.fx.twinkle(f.pos.clone(), 0xffffff);
        if (f.pos.y < -0.1 && f.vel.y < 0) {
          f.state = 'swim';
          setLayer(f, 2);
          G.fx.splash(f.pos, false);
          G.fx.ring(V(f.pos.x, 0, f.pos.z), 10, 0xf4fbff, 1.8);
          f.home.set(f.pos.x - Math.cos(f.ang) * f.r, -0.5, f.pos.z - Math.sin(f.ang) * f.r);
        }
      }
      f.g.position.copy(f.pos);
    }
  }

  const LEAF_C = { green: [0xffffff, 0xffd0de, 0xa8cf62, 0xfff6c8], pink: [0xffd0de, 0xf796b4, 0xfff0f4, 0xf4a8c0], gold: [0xf0b23a, 0xe08a2c, 0xf8d670, 0xd9702a] };

  return {
    init(scene) {
      const fishSpots = [[21.4, 3.2], [30.2, 3.6], [25.6, -4.6], [35.6, -3.4], [40.2, 6.8], [58.5, 0.6], [63.5, 3.2], [72, 2], [80.4, 3.6],
        [106.2, 2.4], [124, -1.5], [-8.4, 2.2], [-8.3, -4.8], [111.5, 9.2], [12, 7.5], [47, 7]];
      fishSpots.forEach(([x, z], i) => addFish(scene, x, z, i));
      const colors = [0xf08ab4, 0xffc93a, 0x4fa4f0, 0xfff4e4, 0xa67cf0, 0xff9148];
      const spots = [[3, 1.9, -1], [10, 2.1, 2.5], [-3, 2, -2.5], [27, 2.2, 3.5], [46, 2.4, 0], [53, 6.2, -3.5],
        [90, 2.3, -0.5], [98, 2.4, 1.8], [113, 2.4, 0], [119, 2.3, -1.5], [16, 2.2, 1], [85, 2.2, 2.5]];
      bug = butterflies(scene, spots.length);
      spots.forEach(([x, y, z], i) => {
        const b = { c: new THREE.Color(colors[i % colors.length]), pos: V(x, y, z), yaw: 0 };
        b.home = V(x, y, z);
        b.a = R(0.35, 0.6); b.b = R(0.9, 1.4); b.cz = R(0.3, 0.55);
        b.rx = R(1.5, 3); b.rz = R(1, 2.2);
        b.t = Math.random() * 20; b.flee = 0; b.prev = b.home.clone();
        flies.push(b);
      });
    },
    update(dt, focus, player) {
      const night = G.daytime ? G.daytime.night : 0;
      updateFish(dt, focus, player);
      updateFireflies(dt, focus, night);
      let n = 0;
      for (const b of flies) {
        if (Math.abs(b.home.x - focus.x) > 32) continue;
        b.t += dt;
        const d = player.pos.distanceTo(b.pos);
        b.flee = d < 2 ? Math.min(2.2, b.flee + dt * 5) : Math.max(0, b.flee - dt * 0.4);
        const t = b.t;
        b.pos.set(
          b.home.x + Math.sin(t * b.a) * b.rx + Math.sin(t * 1.7) * 0.15,
          b.home.y + Math.sin(t * b.b) * 0.3 + b.flee,
          b.home.z + Math.cos(t * b.cz) * b.rz);
        const dx = b.pos.x - b.prev.x, dz = b.pos.z - b.prev.z;
        if (dx * dx + dz * dz > 1e-6) b.yaw = G.u.angleDamp(b.yaw, Math.atan2(dx, dz), 6, dt);
        b.prev.copy(b.pos);
        const flap = 0.12 + Math.abs(Math.sin(t * (b.flee > 0.1 ? 26 : 15))) * 1.15;
        bug.iT.array.set([b.pos.x, b.pos.y + flap * 0.03, b.pos.z, b.yaw], n * 4);
        bug.iC.array.set([b.c.r, b.c.g, b.c.b, flap], n * 4);
        n++;
      }
      bug.m.geometry.instanceCount = n;
      bug.m.visible = n > 0;
      bug.iT.needsUpdate = bug.iC.needsUpdate = true;

      // Złoty pyłek wokół kamery.
      moteT -= dt;
      // Nocą robi się więcej świetlików (i rzadziej zwykłego pyłku).
      if (moteT <= 0) {
        moteT = 0.16 - night * 0.08;
        const p = V(focus.x + R(-13, 13), focus.y + R(0.3, 4.5), focus.z + R(-7, 5));
        // Część pyłków to świetliki: jaśniejsze, żółte, nisko nad trawą (łapią poświatę).
        if (Math.random() < 0.25 + night * 0.6) G.fx.mote(V(p.x, focus.y + R(0.6, 2.2), p.z), 0xfff07a, 1.5 + night * 0.8);
        else G.fx.mote(p);
      }
      // Płatki (a z jesiennych drzew złote listki) z pobliskich koron.
      for (const [x, y, z, s, kind] of G.props.treeSpots) {
        if (Math.abs(x - focus.x) > 22 || Math.abs(z - focus.z) > 14 || Math.random() > dt * (kind === 'pink' ? 1.5 : 0.7)) continue;
        G.fx.drift(V(x + R(-1.2, 1.2) * s, y + R(-0.3, 0.6), z + R(-0.6, 1.4) * s), G.u.pick(LEAF_C[kind] || LEAF_C.green));
      }
    },
  };
})();
