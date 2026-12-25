'use strict';
// Karty z podpowiedziami ruchów: mała scena 3D w lewym dolnym rogu, w której Tuptuś pokazuje ruch w pętli.
// Każda karta pojawia się raz na rozgrywkę, w miejscu, gdzie ruch jest potrzebny, i znika po kilku sekundach.
// Scenkę rysuje ta sama karta graficzna i te same materiały co grę: najpierw do osobnego bufora,
// potem na chwilę w róg głównego obrazu, skąd kopiujemy ją na kartę (gra i tak zaraz zarysuje cały ekran).
G.tips = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const P = G.PAL;
  const SHOW_TIME = 8;
  // Opisy to funkcje: plakietki zależą od sterowania (klawiatura albo przyciski dotykowe).
  const J = () => G.keys.jump(), A = () => G.keys.act();
  const touch = () => G.input.touchMode;

  const CARDS = {
    highjump: { title: 'Wysoki skok', keys: () => (touch() ? `Stój, przytrzymaj ${A()} i przesuń kciuk na ${J()}` : `${A()} w miejscu, potem ${J()}`), dur: 2.8 },
    glide: { title: 'Szybowanie na uszach', keys: () => `W powietrzu naciśnij i trzymaj ${J()}`, dur: 3.2 },
    roll: { title: 'Turlanie się w kulkę', keys: () => `${A()} podczas kicania`, dur: 2.7 },
    longjump: { title: 'Daleki skok', keys: () => (touch() ? `W rozpędzie ${A()}, potem przesuń kciuk na ${J()}` : `Turlaj się (${A()}) i skocz ${J()}`), dur: 3.0 },
    smash: { title: 'Rozbijanie dzbanków', keys: () => `Skocz na dzbanek ${J()} albo wtocz się w niego`, dur: 2.6 },
    qblock: { title: 'Bloki „?”', keys: () => `Uderz głową od spodu ${J()}`, dur: 2.5 },
  };

  let scene, stage, camera, rabbit, shadow, el, canvas, ctx, rt, mBg, mOut;
  let current = null, t = 0, showT = 0, hiding = false;
  const shown = new Set();
  const props = {};
  const W = 344, H = 210;
  const AT = V(3000, 500, 0); // z dala od map świata (cienie, światełka, trawa)

  // Stałe, miękkie światło studyjne, żeby karta była czytelna także nocą.
  const LIGHT = {
    uSunDir: V(-0.5, 0.66, 0.56).normalize(), uSunCol: new THREE.Color(3.5, 2.55, 1.6),
    uAmb0: new THREE.Color(0.52, 0.52, 0.66), uAmbX: V(-0.06, -0.02, 0.05), uAmbY: V(0.1, 0.13, 0.2), uAmbYY: V(0, 0, 0), uAmbZ: V(0, 0, 0),
    uSkyTop: new THREE.Color(0.5, 0.62, 0.95), uSkyHor: new THREE.Color(1.2, 0.85, 0.65),
    uFogP: new THREE.Vector4(0, 0.1, 0, 0), uCloud: new THREE.Vector4(0, 0, 0.011, 0), uFx: new THREE.Vector4(0, 0, 1, 0),
  };

  // ---------- Małe rekwizyty ----------
  const add = (o) => { stage.add(o); return o; };
  const solid = (geo) => add(new THREE.Mesh(geo, G.sharedMat('solidDyn')));
  function ledge(x0, x1, top) {
    const w = x1 - x0, cx = (x0 + x1) / 2, R = G.u.rand;
    const g = add(G.model((B) => {
      G.props.block(B, 0, 0, w, 1.7, 0, { bottom: -3.4, collider: false, dyn: true, seed: 3 + Math.round(w * 3) });
      for (let i = 0; i < w * 9; i++) G.plants.tuft(B, R(-0.48, 0.48) * w, 0, R(-0.8, -0.1), R(0.13, 0.3), 5);
      for (let i = 0; i < w * 5; i++) G.plants.tuft(B, R(-0.48, 0.48) * w, 0, R(0.35, 0.82), R(0.08, 0.16), 5);
      for (let i = 0; i < w * 0.9; i++) G.plants.flower(B, R(-0.45, 0.45) * w, 0, R(-0.8, -0.45), G.u.pick([P.flowerWhite, P.flowerPink, P.flowerYellow, P.flowerBlue]), R(0.8, 1.05));
    }));
    g.position.set(cx, top, 0);
    return g;
  }
  function shards(colors) {
    const list = [];
    for (let i = 0; i < 9; i++) {
      const m = G.part(stage, new ADDONS.RoundedBoxGeometry(0.17, 0.05, 0.13, 1, 0.02), G.mat(colors[i % colors.length], { rough: 0.35 }));
      m.visible = false;
      list.push({ m, v: V(), spin: V() });
    }
    return list;
  }
  function burst(list, at) {
    for (const s of list) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2;
      s.m.position.copy(at);
      s.v.set(Math.cos(a) * sp, 3 + Math.random() * 3, Math.sin(a) * sp * 0.4);
      s.spin.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
      s.m.visible = true;
    }
  }
  function updateShards(list, dt) {
    for (const s of list) {
      if (!s.m.visible) continue;
      s.v.y -= 16 * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.spin.x * dt; s.m.rotation.y += s.spin.y * dt;
      if (s.m.position.y < 0.03) { s.m.position.y = 0.03; s.v.set(s.v.x * 0.5, 0, s.v.z * 0.5); s.spin.multiplyScalar(0.5); }
    }
  }
  const starMesh = () => add(new THREE.Mesh(G.ent.getStarGeo(), G.ent.starMat()));

  // Każda karta buduje swoją małą dioramę. Geometrie wspólne z grą (gwiazdka, dzbanek, blok) zostają.
  let own = [];
  function build(id) {
    for (const key of Object.keys(props)) delete props[key];
    for (const o of [...stage.children]) if (!o.userData.keep) stage.remove(o);
    for (const g of own) g.dispose();
    own = [];
    const L = (...a) => ledge(...a).children.forEach((m) => own.push(m.geometry));
    if (id === 'glide') { L(-4.8, -1.1, 1.3); L(1.5, 4.8, 0.5); }
    else if (id === 'longjump') { L(-4.8, -0.5, 0.6); L(1.4, 4.8, 0.6); }
    else L(-4.8, 4.8, 0);
    if (id === 'highjump') { props.star = starMesh(); props.star.position.set(0.2, 2.45, 0); }
    if (id === 'roll' || id === 'smash') {
      const look = G.treasure.POTS[1];
      const geo = G.treasure.potGeo(look);
      own.push(geo);
      props.pot = solid(geo); props.pot.position.set(id === 'roll' ? 1.2 : 0.4, 0, 0);
      props.shards = shards(look.shards);
      props.shards.forEach((s) => own.push(s.m.geometry));
    }
    if (id === 'qblock') {
      const geo = G.ent.blockGeo(true);
      own.push(geo);
      props.block = solid(geo); props.block.position.set(0.2, 2.15, 0);
      props.star = starMesh(); props.star.visible = false;
    }
  }
  // Początek każdej pętli: dzbanek wraca na miejsce, odłamki znikają.
  function reset() {
    if (props.pot) props.pot.visible = true;
    if (props.shards) props.shards.forEach((s) => (s.m.visible = false));
  }

  // ---------- Choreografie: położenie i tryb animacji królika w czasie pętli ----------
  const arc = (a, b, h, k01) => a + (b - a) * k01 + Math.sin(Math.PI * k01) * h;
  function pose(id, tt, dt) {
    const r = { x: 0, y: 0, yaw: 1.22, mode: 'idle', speed: 0, vy: 0, flip: 0, charged: false };
    if (id === 'highjump') {
      r.x = 0.2; r.yaw = 0.35;
      if (tt < 0.25) r.mode = 'idle';
      else if (tt < 1.0) { r.mode = 'crouch'; r.charged = tt > 0.5; }
      else if (tt < 2.0) {
        const j = (tt - 1.0) / 1.0;
        r.y = Math.sin(Math.PI * j) * 2.0;
        r.mode = j < 0.5 ? 'jump' : 'fall'; r.vy = j < 0.5 ? 8 : -8;
        r.flip = j < 0.62 ? Math.min(0.999, j / 0.62) : 0;
      }
      props.star.rotation.y += dt * 2.4;
      props.star.visible = !(tt > 1.45 && tt < 2.6);
      if (tt > 1.45 && tt - dt <= 1.45) G.sfx.play('star');
    } else if (id === 'glide') {
      r.yaw = 0.95; // lekko do widza, żeby było widać uszy rozłożone jak skrzydła
      if (tt < 0.4) { r.x = -3.0 + tt * 4.2; r.y = 1.3; r.mode = 'run'; r.speed = 4.2; }
      else {
        // Wybicie, szybowanie nad przepaścią i lądowanie na drugim brzegu (x ≈ 1.78).
        const a = Math.min(tt - 0.4, 2.0);
        r.x = -1.32 + a * 1.55;
        if (a < 0.4) { r.y = 1.3 + Math.sin((a / 0.4) * Math.PI * 0.5) * 0.9; r.mode = 'jump'; r.vy = 5; }
        else { r.y = Math.max(0.5, 2.2 - (a - 0.4) * 1.06); r.mode = a < 2.0 ? 'glide' : 'idle'; }
      }
    } else if (id === 'roll') {
      if (tt < 0.5) { r.x = -3.0 + tt * 3.6; r.mode = 'run'; r.speed = 3.6; }
      else if (tt < 1.15) { r.x = -1.2 + (tt - 0.5) * 5.85; r.mode = 'roll'; r.speed = 9; }
      else { r.x = 2.6; r.mode = 'idle'; }
      if (tt >= 0.91 && tt - dt < 0.91) { props.pot.visible = false; burst(props.shards, V(1.2, 0.5, 0)); G.sfx.play('crack'); }
    } else if (id === 'longjump') {
      if (tt < 0.35) { r.x = -3.1 + tt * 3.8; r.y = 0.6; r.mode = 'run'; r.speed = 4; }
      else if (tt < 0.8) { r.x = -1.77 + (tt - 0.35) * 2.6; r.y = 0.6; r.mode = 'roll'; r.speed = 9; }
      else if (tt < 1.45) { const j = (tt - 0.8) / 0.65; r.x = -0.6 + j * 2.9; r.y = arc(0.6, 0.6, 1.0, j); r.mode = 'roll'; r.speed = 9; }
      else { r.x = 2.3; r.y = 0.6; r.mode = 'idle'; }
    } else if (id === 'smash') {
      if (tt < 0.4) { r.x = -1.4; r.mode = 'idle'; }
      else if (tt < 1.0) { const j = (tt - 0.4) / 0.6; r.x = -1.4 + j * 1.8; r.y = arc(0, 0.86, 1.5, j); r.mode = j < 0.5 ? 'jump' : 'fall'; r.vy = j < 0.5 ? 6 : -6; }
      else if (tt < 1.55) { const j = (tt - 1.0) / 0.55; r.x = 0.4 + j * 0.6; r.y = arc(0.86, 0, 0.9, j); r.mode = j < 0.4 ? 'jump' : 'fall'; }
      else { r.x = 1.0; r.mode = 'idle'; }
      if (tt >= 1.0 && tt - dt < 1.0) { props.pot.visible = false; burst(props.shards, V(0.4, 0.5, 0)); G.sfx.play('crack'); }
    } else if (id === 'qblock') {
      r.x = 0.2; r.yaw = 0.35;
      if (tt >= 0.4 && tt < 1.2) { const j = (tt - 0.4) / 0.8; r.y = Math.sin(Math.PI * j) * 0.8; r.mode = j < 0.5 ? 'jump' : 'fall'; r.vy = j < 0.5 ? 7 : -7; }
      const hit = tt - 0.8;
      props.block.position.y = 2.15 + (hit > 0 && hit < 0.2 ? Math.sin((hit / 0.2) * Math.PI) * 0.25 : 0);
      if (hit > 0 && hit < 1.0) {
        props.star.visible = true;
        props.star.position.set(0.2, 2.7 + Math.min(1, hit * 3) * 0.55, 0);
        props.star.rotation.y += dt * 8;
        props.star.scale.setScalar(1 - Math.max(0, hit - 0.6) * 2.5);
      } else props.star.visible = false;
      if (hit > 0 && hit - dt <= 0) G.sfx.play('block');
    }
    return r;
  }

  // ---------- Rysowanie scenki ----------
  function draw() {
    const R = G.gfx.renderer, U = G.gfx.U, game = R.domElement, pr = R.getPixelRatio();
    const keep = {};
    LIGHT.uFx.x = U.uFx.value.x;
    for (const k in LIGHT) { keep[k] = U[k].value; U[k].value = LIGHT[k]; }
    G.gfx.pass(mBg, rt);
    R.clear(false, true, false);
    R.render(scene, camera);
    for (const k in LIGHT) U[k].value = keep[k];
    // Na małym ekranie główny obraz może być niższy niż scenka – wtedy kopiujemy ją pomniejszoną.
    const k = Math.min(1, game.width / W, game.height / H), w = Math.floor(W * k), h = Math.floor(H * k);
    R.setRenderTarget(null);
    R.setViewport(0, 0, w / pr, h / pr);
    G.gfx.pass(mOut, null);
    ctx.drawImage(game, 0, game.height - h, w, h, 0, 0, W, H);
    R.setViewport(0, 0, window.innerWidth, window.innerHeight);
  }

  return {
    init() {
      el = document.getElementById('tipcard');
      canvas = document.getElementById('tip-canvas');
      canvas.width = W; canvas.height = H;
      ctx = canvas.getContext('2d', { alpha: false });
      scene = new THREE.Scene();
      stage = new THREE.Group();
      stage.position.copy(AT);
      scene.add(stage);
      camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
      camera.layers.enable(2);
      camera.position.set(AT.x, AT.y + 2.2, AT.z + 8.2);
      camera.lookAt(AT.x, AT.y + 1.5, AT.z);
      rabbit = new G.Rabbit({ shadow: false });
      rabbit.root.userData.keep = true;
      stage.add(rabbit.root);
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), G.gfx.blend(new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vQ; void main() { float f = max(1.0 - dot(vQ, vQ), 0.0); gl_FragColor = vec4(0.012, 0.014, 0.03, f * sqrt(f) * 0.62); }',
      })));
      shadow.rotation.x = -Math.PI / 2;
      shadow.userData.keep = true;
      stage.add(shadow);
      rt = G.gfx.RT(W, H, { depthBuffer: true, samples: 4 });
      // Tło: miękkie niebo z pagórkami.
      mBg = G.gfx.fsMat({}, `varying vec2 vUv;
        void main() {
          vec2 p = vUv; vec3 c = mix(vec3(1.35, 0.92, 0.66), vec3(0.42, 0.62, 1.05), smoothstep(0.25, 0.95, p.y));
          c += vec3(0.55, 0.32, 0.16) * exp(-dot((p - vec2(0.16, 0.6)) * vec2(1.6, 1.0), (p - vec2(0.16, 0.6)) * vec2(1.6, 1.0)) * 9.0);
          float a = 0.36 + 0.05 * sin(p.x * 5.0 + 0.6) + 0.02 * sin(p.x * 13.0), b = 0.27 + 0.045 * sin(p.x * 7.0 + 2.4) + 0.015 * sin(p.x * 17.0);
          c = mix(c, vec3(0.52, 0.62, 0.60), smoothstep(0.012, -0.012, p.y - a)); c = mix(c, vec3(0.34, 0.50, 0.30), smoothstep(0.012, -0.012, p.y - b));
          gl_FragColor = vec4(c * 0.95, 1.0);
        }`);
      mOut = G.gfx.fsMat({ t: { value: rt.texture } }, `uniform sampler2D t; varying vec2 vUv;
        void main() {
          vec3 x = texture2D(t, vUv).rgb * 0.82, c = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
          c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.12);
          vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.35;
          gl_FragColor = vec4(mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
        }`);
    },
    // Zwraca true, jeśli karta się pojawiła.
    show(id) {
      if (!CARDS[id] || shown.has(id) || current) return false;
      shown.add(id);
      current = id; t = 0; showT = 0; hiding = false;
      build(id);
      document.getElementById('tip-title').textContent = CARDS[id].title;
      document.getElementById('tip-keys').innerHTML = CARDS[id].keys();
      el.classList.remove('hidden', 'out');
      G.sfx.play('pop');
      // Na telefonie oba skoki robi się przesunięciem kciuka z Kulki na Skok: pokazujemy ten gest na przyciskach.
      if (id === 'highjump' || id === 'longjump') G.touch.slideHint(true);
      return true;
    },
    hide() {
      if (!current || hiding) return;
      hiding = true;
      G.touch.slideHint(false);
      el.classList.add('out');
      setTimeout(() => { el.classList.add('hidden'); current = null; hiding = false; }, 450);
    },
    update(dt) {
      if (!current) return;
      showT += dt;
      if (showT > SHOW_TIME) this.hide();
      const card = CARDS[current];
      const prevT = t;
      t = (t + dt) % card.dur;
      if (t < prevT) reset();
      const r = pose(current, t, dt);
      rabbit.root.position.set(r.x, r.y, 0);
      rabbit.root.rotation.y = r.yaw;
      rabbit.update(dt, { mode: r.mode, speed: r.speed, vy: r.vy, flip: r.flip, charged: r.charged, noIdle: true });
      const ground = current === 'glide' ? (r.x < -1.1 ? 1.3 : r.x > 1.5 ? 0.5 : -5) : current === 'longjump' ? (r.x < -0.5 || r.x > 1.4 ? 0.6 : -5) : 0;
      shadow.visible = ground > -1;
      shadow.position.set(r.x, ground + 0.03, 0);
      shadow.scale.setScalar(Math.max(0.4, 1 - (r.y - ground) * 0.2));
      if (props.shards) updateShards(props.shards, dt);
      draw();
    },
    // Materiały scenki można skompilować zawczasu, za ekranem ładowania.
    get scene() { return scene; },
    get camera() { return camera; },
    get active() { return current; },
  };
})();
