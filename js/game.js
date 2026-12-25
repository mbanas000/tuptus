'use strict';
// Główna pętla: start gry, kamera dioramy, poziomy grafiki, „soczystość” (wstrząsy, hit-stop),
// stany gry (menu → gra → pauza → finał).
G.start = async () => {
  // Etap ładowania: postęp na ekranie ładowania, potem chwila oddechu, żeby przeglądarka go narysowała.
  const step = async (p, next) => {
    if (window.loader) window.loader.stage(p, next);
    await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 60); });
  };
  const canvas = document.getElementById('game');
  // Cały obraz liczy G.gfx (HDR, cienie, odbicia, wygładzanie, kolory); three.js tylko rysuje siatki.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  // Karta graficzna potrafi na chwilę „zniknąć” (uśpienie telefonu, aktualizacja sterownika). Zamiast pustego ekranu
  // krótka informacja i ponowne wczytanie gry; gdy zdarzy się to drugi raz z rzędu, czekamy na decyzję gracza.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    let again = false;
    try {
      again = Date.now() - Number(sessionStorage.getItem('tuptus-lost') || 0) < 60000;
      sessionStorage.setItem('tuptus-lost', String(Date.now()));
    } catch (err) { /* bez pamięci karty */ }
    G.ui.lost(again);
    if (!again) setTimeout(() => location.reload(), 1500);
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.25, 900);
  camera.layers.enable(2); // warstwa 2: drobne dekoracje i cząsteczki (bez odbić w wodzie)
  G.gfx.init(renderer, scene, camera);
  G.textures.init(renderer);
  G.fields.init(renderer);
  G.gfx.hooks.pre.push(() => G.grass.update(camera));
  // Na ekranie pionowym (telefon) poszerzamy kadr, żeby widać było więcej poziomu na boki,
  // a na małym ekranie kamera podjeżdża bliżej, żeby Tuptuś nie był malutki.
  let camZoom = 1;
  const fitCamera = () => {
    camZoom = Math.min(window.innerWidth, window.innerHeight) < 540 ? 0.82 : 1;
    camera.aspect = window.innerWidth / window.innerHeight;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) * Math.max(camera.aspect, 1.15));
    camera.fov = G.u.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)), 40, 66);
    camera.updateProjectionMatrix();
  };
  fitCamera();

  await step(0.6, 0.66); // efekty, obiekty, skarby, stworki
  G.fx.init(scene);
  G.ent.init(scene);
  G.treasure.init(scene);
  G.enemies.init(scene);
  await step(0.66, 0.72); // niebo, światło i woda
  G.world.init(scene, renderer);
  await step(0.72, 0.82); // poziom: wyspy, rośliny, gwiazdki
  G.level.build(scene);
  G.terrain.build();
  G.grass.build(scene);
  G.world.ready();
  await step(0.82, 0.86); // brzegi, motyle i rybki, pora dnia
  G.water.buildShore();
  G.ambient.init(scene);
  G.daytime.init();

  // ---------- Jakość grafiki ----------
  // Trzy stałe poziomy. Gra nie zmienia ich sama w trakcie: przy pierwszym uruchomieniu krótki test
  // (za ekranem ładowania) wybiera poziom, na którym dane urządzenie gra płynnie, a w menu można go zmienić.
  // out: rozdzielczość gotowego obrazu, scale: rozdzielczość rysowanej sceny (wygładzanie w czasie ją podnosi),
  // refl: rozdzielczość odbicia, jit: liczba przesunięć piksela, taa: waga nowej klatki, fur: warstwy futra.
  const GFX = {
    low: { name: 'Niska', out: 1, scale: 0.67, shadow: 1536, refl: 0.4, reflOn: true, jit: 8, ao: 0.85, shafts: false, taa: 0.1, sharp: 0.55, q: 0, grass: { near: 80, far: 40, dist: 18 }, fur: [9, 6] },
    medium: { name: 'Średnia', out: 1.25, scale: 0.8, shadow: 2048, refl: 0.5, reflOn: true, jit: 8, ao: 0.9, shafts: true, taa: 0.1, sharp: 0.45, q: 1, grass: { near: 128, far: 64, dist: 24 }, fur: [12, 8] },
    high: { name: 'Wysoka', out: 1.5, scale: 0.95, shadow: 2048, refl: 0.6, reflOn: true, jit: 16, ao: 0.95, shafts: true, taa: 0.08, sharp: 0.4, q: 2, grass: { near: 176, far: 96, dist: 32 }, fur: [15, 10] },
  };
  const gfx = { level: 'medium', rec: null };
  try {
    const s = JSON.parse(localStorage.getItem('tuptus-gfx') || 'null');
    if (s && s.v === 3 && GFX[s.level]) { gfx.level = s.level; gfx.rec = GFX[s.rec] ? s.rec : null; }
  } catch (e) { /* bez zapisu */ }
  const saveGfx = () => { try { localStorage.setItem('tuptus-gfx', JSON.stringify({ v: 3, ...gfx })); } catch (e) { /* bez zapisu */ } };
  function applyGfx(id) {
    const q = GFX[id];
    gfx.level = id;
    document.body.dataset.gfx = id; // CSS: na niskiej jakości szkło bez rozmywania tła
    // Mały ekran telefonu ma bardzo gęste piksele, więc obraz potrzebuje wyższego mnożnika, żeby był ostry.
    const phone = Math.min(window.innerWidth, window.innerHeight) < 540 && window.matchMedia('(pointer: coarse)').matches ? 1.6 : 1;
    G.gfx.apply({ ...q, out: q.out * phone, scale: q.scale * phone });
    G.grass.setQuality(q.grass);
    G.fur.Q.hero = q.fur[0]; G.fur.Q.npc = q.fur[1];
  }
  await step(0.86, 0.9); // Tuptuś i stan gry
  const player = new G.Player(scene);
  G.player = player;
  const sp = G.level.spawn;
  player.spawn(sp.x, sp.y, sp.z);
  G.gfx.setGhost(player.rabbit.fur, player.rabbit.shadowGeo);

  const L = G.ent.list;
  const S = { state: 'menu', time: 0, stars: 0, shownStars: 0, friends: 0, golds: 0, t: 0, finishT: 0, menuHop: 3, blend: 0, swamOnce: false,
    introT: 0, yawTarget: 0, rotHint: false };
  const J = { shake: 0, stop: 0, flash: 0 };
  const starsTotal = L.stars.length, friendsTotal = L.friends.length, goldsTotal = G.treasure.list.golds.length;
  G.camYaw = 0;
  // Podpowiedzi na czas; tekst to funkcja, bo plakietki zależą od sterowania (klawiatura / dotyk).
  let timedHint = null;
  const K = G.keys;

  // ---------- Liczniki, które chowają się same (jak w Astro Bocie) ----------
  // Widoczne przez chwilę po zebraniu czegoś, na starcie i gdy Tuptuś stoi; poza tym bledną, żeby nie zasłaniać świata.
  // Serduszka i czas zostają na ekranie cały czas.
  const hudEl = document.getElementById('hud');
  const calm = { t: 0, still: 0, on: false };
  const showCounters = (sec = 3.5) => { calm.t = Math.max(calm.t, sec); };
  function updateCalm(dt) {
    let hide = false;
    if (S.state === 'play') {
      const still = (player.grounded || player.swimming) && Math.hypot(player.vel.x, player.vel.z) < 0.4;
      calm.still = still ? calm.still + dt : 0;
      if (calm.still > 1.2) showCounters(1);
      calm.t = Math.max(0, calm.t - dt);
      hide = calm.t <= 0;
    }
    if (hide !== calm.on) { calm.on = hide; hudEl.classList.toggle('calm', hide); }
  }

  // ---------- Zdarzenia ----------
  G.on('juice', (e) => {
    if (e.shake) J.shake = Math.min(0.6, J.shake + e.shake);
    if (e.stop) J.stop = Math.max(J.stop, e.stop);
    if (e.flash) J.flash = Math.max(J.flash, e.flash);
  });
  G.on('star', (s) => {
    S.stars++;
    showCounters(); // gwiazdka leci do licznika, więc licznik musi być widoczny
    const v = s.mesh.position.clone().project(camera);
    G.ui.flyStar((v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight, () => {
      S.shownStars++;
      G.ui.setStars(S.shownStars, starsTotal, true);
      G.sfx.play('pop');
    });
    const left = starsTotal - S.stars;
    if (left > 0 && left <= 3) {
      L.stars.forEach((st) => !st.taken && st.setBeacon(true));
      if (left === 3) G.ui.toast('Zostały 3 gwiazdki. Wypatruj świetlnych słupów!', 3200);
    }
    player.rabbit.setExpr('joy', 0.7);
    L.friends.forEach((f) => f.found && f.cheer());
    if (S.stars >= starsTotal) finish();
  });
  G.on('friend', (f) => {
    S.friends++;
    showCounters();
    player.gladT = 6;
    G.ui.friendFound(f);
    G.ui.toast(`Odnaleziono: ${f.name}! (${S.friends}/${friendsTotal})`, 2800, true);
  });
  G.on('hearts', (e) => G.ui.setHearts(e.hearts, e.lost));
  G.on('gold', () => {
    S.golds++;
    showCounters();
    player.gladT = 6;
    G.ui.setGolds(S.golds, goldsTotal, true);
    G.ui.toast(`Złota marchewka! (${S.golds}/${goldsTotal})`, 2800);
    player.rabbit.setExpr('joy', 1.2);
    L.friends.forEach((f) => f.found && f.cheer());
  });

  // ---------- Przelot kamery nad poziomem ----------
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const INTRO_T = 9.5;
  const introCam = new THREE.CatmullRomCurve3([
    V3(127, 12, 18), V3(101, 10, 15), V3(75, 15, 14), V3(51, 11, 14), V3(30, 7.5, 13), V3(sp.x, sp.y + 6.3, sp.z + 14.1)]);
  const introLook = new THREE.CatmullRomCurve3([
    V3(117, 2, -3), V3(93, 2, -2), V3(68, 8, -3), V3(48, 3, -2), V3(27, 1.5, 0), V3(sp.x, sp.y + 1.7, sp.z - 3.5)]);
  function startIntro() {
    G.sfx.init();
    G.touch.enterFullscreen();
    G.input.clear();
    G.ui.menu(false);
    S.state = 'intro';
    S.introT = 0;
    G.ui.intro(true);
    G.sfx.play('whoosh');
  }
  function endIntro() {
    if (S.state !== 'intro') return;
    G.ui.intro(false);
    S.blend = 1;
    play();
  }

  // ---------- Stany ----------
  function play() {
    G.sfx.init();
    G.input.clear();
    G.ui.menu(false);
    G.ui.hud(true);
    S.state = 'play';
    player.frozen = false;
    if (player.grounded) { player.vel.y = 8; player.grounded = false; player.rabbit.jumpKick(); }
    player.rabbit.setExpr('joy', 1);
    G.ui.toast(`Zbierz ${starsTotal} gwiazdek i odnajdź ${friendsTotal} przyjaciół!`, 3400);
    timedHint = { text: () => `${K.move()}: kicanie  ·  ${K.jump()}: skok`, until: 8 };
    showCounters(6);
  }
  function pause(on) {
    if (on && S.state === 'play') { S.state = 'paused'; G.ui.pause(true); G.input.clear(); }
    else if (!on && S.state === 'paused') { S.state = 'play'; G.ui.pause(false); G.input.clear(); }
  }
  function restart() {
    try { sessionStorage.setItem('tuptus-skip-menu', '1'); } catch (e) { /* tryb prywatny */ }
    location.reload();
  }
  function finish() {
    S.state = 'finish';
    S.finishT = 0;
    player.frozen = true;
    player.rabbit.setExpr('joy', 2);
    G.ui.hint(null);
    L.friends.filter((f) => f.found).forEach((f, i) => f.gather(player.pos, G.camYaw, i));
    L.enemies.forEach((e) => e.g.position.distanceTo(player.pos) < 14 && e.leave());
    G.ui.toast('Wszystkie gwiazdki zebrane!', 2600);
    G.sfx.play('allstars');
    const p = player.center.clone();
    G.fx.flash(p, 0xfff0b0, 6, 0.6);
    G.fx.confetti(p.clone().add(new THREE.Vector3(0, 1, 0)), 60);
    G.fx.sparkle(p, 30, 0xfff2a8, 5);
    J.shake = 0.3;
  }

  G.ui.init({ play: startIntro, resume: () => pause(false), restart });
  G.ui.setupFriends(L.friends);
  G.tips.init();
  const refit = () => { fitCamera(); applyGfx(gfx.level); };
  refit(); // okno mogło zmienić rozmiar w trakcie wczytywania
  window.addEventListener('resize', refit);
  // Przeglądarki odblokowują dźwięk dopiero po geście użytkownika.
  window.addEventListener('pointerdown', () => G.sfx.init());
  window.addEventListener('keydown', () => G.sfx.init());
  // ---------- Pora dnia: panel w menu i w pauzie ----------
  const openDay = () => { G.sfx.init(); G.sfx.play('click'); G.ui.dayPanel(true); };
  document.getElementById('btn-day-menu').addEventListener('click', openDay);
  document.getElementById('btn-day-pause').addEventListener('click', openDay);
  document.getElementById('btn-day-close').addEventListener('click', () => { G.sfx.play('click'); G.ui.dayPanel(false); });
  document.getElementById('day-cycle').addEventListener('click', () => {
    G.daytime.setCycle(!G.daytime.cycle);
    G.sfx.play('click');
    G.ui.syncDay();
  });
  // ---------- Jakość grafiki: panel w menu i w pauzie ----------
  const syncGfx = () => G.ui.syncGfx(gfx.level, gfx.rec, GFX[gfx.rec || 'medium'].name);
  const openGfx = () => { G.sfx.init(); G.sfx.play('click'); syncGfx(); G.ui.gfxPanel(true); };
  document.getElementById('btn-gfx-menu').addEventListener('click', openGfx);
  document.getElementById('btn-gfx-pause').addEventListener('click', openGfx);
  document.getElementById('btn-gfx-close').addEventListener('click', () => { G.sfx.play('click'); G.ui.gfxPanel(false); });
  document.querySelectorAll('.gfx-tile').forEach((b) => b.addEventListener('click', () => {
    applyGfx(b.dataset.id);
    saveGfx();
    perf.acc = 0; perf.n = 0; perf.told = false;
    G.sfx.play('pop');
    syncGfx();
  }));
  document.querySelectorAll('.day-tile:not(.gfx-tile)').forEach((b) => b.addEventListener('click', () => {
    const p = G.daytime.PRESETS.find((x) => x.id === b.dataset.id);
    G.daytime.setTime(p.t);
    G.sfx.play('pop');
    G.ui.syncDay();
  }));

  window.addEventListener('keydown', (e) => {
    if (G.ui.isDayOpen() && (e.code === 'Escape' || e.code === 'Enter')) { G.ui.dayPanel(false); return; }
    if (G.ui.isGfxOpen() && (e.code === 'Escape' || e.code === 'Enter')) { G.ui.gfxPanel(false); return; }
    if (S.state === 'intro' && ['Space', 'Enter', 'Escape'].includes(e.code)) { endIntro(); G.input.clear(); return; }
    if (e.code === 'Escape') {
      if (G.ui.isHelpOpen()) { G.ui.help(false); return; }
      if (S.state === 'play') pause(true); else if (S.state === 'paused') pause(false);
    }
    if ((e.code === 'Enter' || e.code === 'Space') && S.state === 'menu' && !G.ui.isHelpOpen() && !G.ui.isDayOpen() && !G.ui.isGfxOpen()) startIntro();
    // T: następna pora dnia.
    if (e.code === 'KeyT' && !e.repeat && S.state !== 'intro') {
      const p = G.daytime.next();
      G.ui.toast(`Pora dnia: ${p.name}`, 1800);
      if (G.ui.isDayOpen()) G.ui.syncDay();
    }
    // Obrót kamery co 45°.
    if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) rotateCam(e.code === 'KeyQ' ? -1 : 1);
  });
  function rotateCam(dir) {
    if (S.state !== 'play') return;
    S.yawTarget += dir * (Math.PI / 4);
    S.rotHint = true;
    G.sfx.play('whoosh');
  }
  // Przyciski dotykowe: obrót kamery i pauza.
  G.on('camRotate', rotateCam);
  G.on('pauseToggle', () => { if (S.state === 'play') pause(true); else if (S.state === 'paused') pause(false); });
  window.addEventListener('pointerdown', () => { if (S.state === 'intro') endIntro(); });

  G.ui.setStars(0, starsTotal);
  G.ui.setGolds(0, goldsTotal);
  G.ui.setHearts(player.hearts);

  // ---------- Kamera ----------
  const look = new THREE.Vector3(sp.x, sp.y, sp.z);
  let focusY = sp.y;
  const camPlay = new THREE.Vector3(), lookPlay = new THREE.Vector3();
  const camMenu = new THREE.Vector3(), lookMenu = new THREE.Vector3();
  const lk = new THREE.Vector3(), shakeV = new THREE.Vector3();

  function updateCamera(dt) {
    const p = player.pos;
    const steady = player.grounded || player.swimming;
    // W powietrzu kamera nie podskakuje razem z Tuptusiem, dopóki nie oddali się za bardzo; na ziemi zawsze wraca do niego.
    let ty = steady ? p.y : focusY;
    if (!steady && p.y < focusY - 1.8) ty = p.y + 1.8;
    if (!steady && p.y > focusY + 2.6) ty = p.y - 2.6;
    focusY = G.u.damp(focusY, ty, steady ? 3 : 2, dt);
    look.x = G.u.damp(look.x, p.x + player.vel.x * 0.25, 3.5, dt);
    look.z = G.u.damp(look.z, p.z + player.vel.z * 0.18, 3, dt);
    look.y = focusY;
    // Obrót kamery wokół Tuptusia (co 45°, płynnie).
    G.camYaw = G.u.damp(G.camYaw, S.yawTarget, 7, dt);
    const sy = Math.sin(G.camYaw), cy = Math.cos(G.camYaw);
    const high = G.u.clamp((focusY - 3) / 6, 0, 1);
    // Łagodny kąt: Tuptuś jest w dolnej części kadru, a nad nim widać jezioro, osadę i góry.
    let dist = (14.1 + high * 2.6) * camZoom, height = (6.3 + high * 1.5) * camZoom, up = 1.7 * camZoom;
    // Finał: zbliżenie na całą gromadkę. Na szerokim ekranie stoi po lewej (wyniki po prawej), na pionowym u góry (wyniki pod spodem).
    let side = 0;
    if (S.state === 'finish') {
      let f = Math.min(1, S.finishT / 1.8); f = f * f * (3 - 2 * f);
      const wide = camera.aspect > 1.3;
      dist -= f * (wide ? 6.2 : 4.5) * camZoom; height -= f * 3.7 * camZoom; up -= f * (wide ? 1.0 : 5.4);
      if (wide) side = f * 0.3 * camera.aspect * dist * 0.36 * 2;
    }
    camPlay.set(look.x + sy * dist + cy * side, look.y + height, look.z + cy * dist - sy * side);
    lookPlay.set(look.x - sy * 3.5 * camZoom + cy * side, look.y + up, look.z - cy * 3.5 * camZoom - sy * side);

    const mt = S.t;
    // W menu Tuptuś siedzi blisko kamery, po prawej. Na ekranie pionowym menu zajmuje górę, więc staje pośrodku, w dolnej połowie kadru.
    const tall = G.u.clamp((1.25 - camera.aspect) / 0.6, 0, 1);
    camMenu.set(p.x - 2.0 + 1.6 * tall + Math.sin(mt * 0.12) * 0.7, p.y + 1.5 + 0.5 * tall + Math.sin(mt * 0.09) * 0.2, p.z + 4.9 + 0.7 * tall);
    lookMenu.set(p.x - 1.5 * (1 - tall), p.y + 0.98 + 1.12 * tall, p.z - 0.5);

    if (S.state === 'intro') {
      // Przelot nad poziomem: od norki z powrotem do Tuptusia, z łagodnym wejściem z kamery menu.
      const k = Math.min(1, S.introT / INTRO_T);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      introCam.getPoint(e, camPlay);
      introLook.getPoint(e, lookPlay);
      const w = Math.min(1, S.introT / 0.9);
      const bw = w * w * (3 - 2 * w);
      camera.position.lerpVectors(camMenu, camPlay, bw);
      lk.lerpVectors(lookMenu, lookPlay, bw);
    } else {
      S.blend = G.u.damp(S.blend, S.state === 'menu' ? 0 : 1, 1.8, dt);
      const b = S.blend * S.blend * (3 - 2 * S.blend);
      camera.position.lerpVectors(camMenu, camPlay, b);
      lk.lerpVectors(lookMenu, lookPlay, b);
    }
    // Wstrząs kamery (kwadrat „traumy” daje miękkie wygaszanie).
    const a = J.shake * J.shake * 0.55;
    shakeV.set((Math.sin(mt * 47) + Math.sin(mt * 31.7)) * 0.5 * a, (Math.sin(mt * 39.1) + Math.sin(mt * 23.3)) * 0.5 * a, 0);
    camera.position.add(shakeV);
    lk.add(shakeV);
    camera.lookAt(lk);
    // Podgląd do testów: kamera ustawiona ręcznie (nieużywane w grze).
    if (typeof G._camOverride === 'function') G._camOverride(camera);
    else if (G._camOverride) { camera.position.copy(G._camOverride.pos); camera.lookAt(G._camOverride.look); }
  }

  // Gdy blok, pień albo korona drzewa zasłania całego Tuptusia, prześwituje jego miękka sylwetka.
  const eyeA = new THREE.Vector3(), eyeB = new THREE.Vector3();
  function updateGhost(dt) {
    let hid = S.state === 'play';
    for (const h of [0.4, 1.0]) {
      if (!hid) break;
      eyeA.set(player.pos.x, player.pos.y + h, player.pos.z);
      eyeB.subVectors(camera.position, eyeA).normalize();
      eyeA.addScaledVector(eyeB, 0.6);
      hid = G.phys.blocked(eyeA, camera.position);
    }
    G.gfx.S.ghost = G.u.damp(G.gfx.S.ghost, hid ? 1 : 0, hid ? 6 : 9, dt);
  }

  // ---------- Pętla ----------
  let last = performance.now();
  // Gdy gra wyraźnie zwalnia, nie zmieniamy grafiki sami – raz podpowiadamy, gdzie ją obniżyć.
  const perf = { acc: 0, n: 0, told: false };
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const dt = Math.max(0, Math.min(0.05, raw));
    last = now;
    if (!perf.told && S.state === 'play' && gfx.level !== 'low' && raw > 0 && raw < 0.5 && !document.hidden) {
      perf.acc += raw; perf.n++;
      if (perf.n >= 300) {
        if (perf.acc / perf.n > 1 / 36) {
          perf.told = true;
          G.ui.toast('Gra trochę zwalnia. W pauzie możesz wybrać niższą jakość grafiki', 4500);
        }
        perf.acc = 0; perf.n = 0;
      }
    }
    tick(dt);
  }

  // Pierwsze uruchomienie: kilka klatek z widoku gry na każdym poziomie (od najwyższego) i wybór
  // najwyższego, który mieści się w budżecie czasu. Odczyt piksela czeka, aż karta graficzna skończy.
  function benchmark() {
    const gl = renderer.getContext(), px = new Uint8Array(4);
    // Czas na sam obraz w milisekundach, żeby z logiką gry zmieścić się w ~60 klatkach na sekundę. Telefon rozgrzany
    // dłuższą grą zwalnia, więc zostawiamy mu zapas: poziom ma być stabilny przez całą rozgrywkę.
    const BUDGET = G.input.touchMode ? 9 : 12.5;
    // Dwie klatki naraz, bo odbicie i zacienienie liczą się na przemian.
    const time = () => {
      const t0 = performance.now();
      G.gfx.render(1 / 60, player.pos); G.gfx.render(1 / 60, player.pos);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - t0) / 2;
    };
    S.blend = 1;
    tick(1 / 60); // kamera w pozycji z gry, shadery skompilowane
    let pick = 'low';
    const result = {};
    for (const id of ['high', 'medium', 'low']) {
      applyGfx(id);
      time(); time(); // rozgrzewka po zmianie ustawień
      const ts = [time(), time(), time(), time(), time()].sort((a, b) => a - b);
      result[id] = ts[2];
      if (ts[2] <= BUDGET) { pick = id; break; }
    }
    S.blend = 0;
    G._bench = result;
    return pick;
  }
  // Ręczny krok symulacji (przydatny do testów, gdy karta jest w tle).
  G._tick = (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) tick(dt); };

  let shownState = null;
  function tick(dt) {
    if (dt <= 0) return;
    // Stan gry na <body>: CSS pokazuje przyciski dotykowe tylko w trakcie rozgrywki.
    if (S.state !== shownState) {
      shownState = S.state;
      document.body.dataset.state = S.state;
      G.touch.reset();
    }
    // Hit-stop: na ułamek sekundy świat prawie staje (uderzenie „czuć”).
    let sdt = dt;
    if (J.stop > 0) { J.stop -= dt; sdt = dt * 0.08; }
    J.shake = Math.max(0, J.shake - dt * 1.8);
    J.flash = Math.max(0, J.flash - dt * 2.5);
    G.gfx.S.flash = J.flash;

    if (S.state !== 'paused') {
      S.t += sdt;
      G.ent.updateMovers(sdt, S.t);
      if (S.state === 'menu') {
        S.menuHop -= sdt;
        if (S.menuHop <= 0 && player.grounded) {
          S.menuHop = G.u.rand(9, 14);
          player.vel.y = 8.5; player.grounded = false;
          player.rabbit.jumpKick(); player.rabbit.binky();
          player.rabbit.setExpr('joy', 0.8);
        }
        player.yaw = G.u.angleDamp(player.yaw, -0.3, 3, sdt);
      }
      if (S.state === 'intro') {
        S.introT += dt;
        player.yaw = G.u.angleDamp(player.yaw, 0, 3, dt);
        if (S.introT >= INTRO_T) endIntro();
      }
      player.update(sdt, G.input);
      G.ent.update(sdt, S.t, player);
      G.treasure.update(sdt, player);
      if (S.state === 'play') {
        S.time += dt;
        G.ui.setTime(S.time);
        if (player.swimming && !S.swamOnce) {
          S.swamOnce = true;
          timedHint = { text: () => `Tuptuś świetnie pływa! ${K.jump()}: wyskok z wody`, until: S.time + 5 };
        }
        if (S.time > 9 && !S.rotHintShown && !S.rotHint) {
          S.rotHintShown = true;
          timedHint = { text: () => `${K.cam()}: obracaj kamerę, żeby lepiej widzieć`, until: S.time + 5 };
        }
        const zone = G.level.hintAt(player.pos);
        G.ui.hint(zone || (timedHint && S.time < timedHint.until ? timedHint.text() : null));
        // Karta z nowym ruchem w lewym dolnym rogu (każda raz na rozgrywkę).
        const card = G.level.cardAt(player.pos);
        if (card) G.tips.show(card);
      }
      if (S.state === 'play') { G.tips.update(dt); G.touch.update(dt); }
      else if (G.tips.active) G.tips.hide();
      if (S.state === 'finish') {
        S.finishT += dt;
        L.friends.forEach((f, i) => f.found && f.celebrate(S.t, i));
        if (Math.random() < dt * 3) G.fx.confetti(player.pos.clone().add(new THREE.Vector3(G.u.rand(-2, 2), 2.5, G.u.rand(-1, 1))), 12);
        if (player.grounded && Math.random() < dt * 1.2) { player.vel.y = 7.6; player.grounded = false; player.rabbit.jumpKick(); player.rabbit.setExpr('joy', 0.8); if (Math.random() < 0.6) player.rabbit.binky(); }
        player.yaw = G.u.angleDamp(player.yaw, G.camYaw, 4, dt);
        if (S.finishT > 2.8 && !S.resultsShown) {
          S.resultsShown = true;
          G.ui.results({ stars: S.stars, starsTotal, friends: S.friends, friendsTotal, time: S.time, target: G.level.timeTarget,
            golds: S.golds, goldsTotal });
        }
      }
      G.ambient.update(sdt, S.state === 'intro' ? lk : look, player);
      G.fx.update(sdt);
    }
    updateCamera(dt);
    player.rabbit.lod(camera.position.distanceTo(player.pos));
    updateGhost(dt);
    updateCalm(dt);
    // Pora dnia płynie, gdy gra nie jest zapauzowana (wybór w panelu działa od razu).
    G.daytime.update(dt, camera, S.state !== 'paused');
    if (G.ui.isDayOpen()) { S.daySync = (S.daySync || 0) - dt; if (S.daySync <= 0) { S.daySync = 0.5; G.ui.syncDay(); } }
    // Podczas przelotu cienie i życie świata podążają za kamerą, a nie za Tuptusiem.
    const focus = S.state === 'intro' ? lk : player.pos;
    G.fields.focus.copy(focus);
    G.fields.hold = S.state === 'paused';
    G.world.update(dt, focus);
    // Wygładzanie czasowe musi znać prawdziwy ruch zadka, klatki piersiowej i głowy, razem z każdym kicem i obejrzeniem się.
    const rb = player.rabbit, hm = G.gfx.hero;
    rb.headG.updateWorldMatrix(true, false); rb.hip.updateWorldMatrix(false, false);
    hm.rump.copy(rb.hip.matrixWorld); hm.chest.copy(rb.chest.matrixWorld); hm.head.copy(rb.headG.matrixWorld);
    G.gfx.render(dt, focus);
    G.ui.updateSay(S.state === 'paused' ? 0 : sdt, camera);
    G.input.endFrame();
  }

  let skip = false;
  try { skip = sessionStorage.getItem('tuptus-skip-menu') === '1'; sessionStorage.removeItem('tuptus-skip-menu'); } catch (e) { /* brak dostępu */ }
  player.frozen = true;
  // Shadery kompilują się w tle i równolegle, więc ekran ładowania nie zamiera, a w grze nic nie „chrupie”.
  await step(0.9, 0.97);
  const tc = performance.now();
  renderer.setRenderTarget(G.gfx.targets.rtScene);
  await renderer.compileAsync(scene, camera);
  await renderer.compileAsync(G.tips.scene, G.tips.camera);
  await G.gfx.compile();
  renderer.setRenderTarget(null);
  G._compileMs = Math.round(performance.now() - tc);
  if (!gfx.rec) {
    await step(0.97, 0.99); // pierwsze uruchomienie: krótki test wydajności
    try { gfx.rec = benchmark(); } catch (e) { console.error(e); gfx.rec = 'medium'; }
    applyGfx(gfx.rec);
    saveGfx();
  } else {
    // Pierwsza klatka jeszcze za ekranem ładowania, żeby start był płynny.
    await step(0.97, 0.99);
    tick(1 / 60);
  }
  // Wysepka kończy się budować: wyskakuje gwiazdka i Tuptuś skacze z radości;
  // po krótkiej chwili łąka wyostrza się spod matowego szkła.
  if (window.loader) {
    window.loader.done();
    const t0 = performance.now();
    while (!window.loader.finished && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 50));
    await new Promise((r) => setTimeout(r, 1000));
  }
  G.ui.loaded();
  if (skip) { S.blend = 1; play(); } else G.ui.menu(true);
  G._state = S;
  G._play = play;
  G._intro = startIntro;
  G._gfx = applyGfx;
  G._presets = GFX;
  G._cam = camera;
  G._scene = scene;
  G._benchmark = benchmark;
  requestAnimationFrame(frame);
};
