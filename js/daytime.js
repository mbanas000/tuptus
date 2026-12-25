'use strict';
// Pora dnia: trzy pory (zachód → noc → świt → zachód) płynnie przechodzące jedna w drugą, albo stała, wybrana pora.
// Klatki kluczowe opisują światło, „kostkę” światła otoczenia, niebo, chmury, mgłę, wodę i nastrój kolorów.
// Kolory są w liniowej skali HDR (1 = biel przy normalnej ekspozycji), dlatego mogą przekraczać 1.
G.daytime = (() => {
  const DAY_LEN = 600; // pełna doba w sekundach (10 minut)

  // sun: kierunek światła, vis: tarcza na niebie; amb: kolory z sześciu stron [prawo, lewo, góra, dół, do kamery, w głąb].
  const K = {
    dusk: {
      sun: [-0.84, 0.47, -0.2], sunC: [4.5, 2.35, 1.02], vis: [-0.4, 0.09, -1], moon: 0,
      amb: [[0.36, 0.36, 0.62], [1.02, 0.62, 0.46], [0.46, 0.5, 0.86], [0.42, 0.29, 0.19], [0.56, 0.49, 0.62], [0.74, 0.52, 0.5]],
      top: [0.10, 0.19, 0.50], mid: [0.62, 0.43, 0.62], hor: [1.65, 0.80, 0.42], disc: [3.4, 1.75, 0.8], cl: [2.0, 1.02, 0.62], cs: [0.40, 0.29, 0.50], sky: [0.9, 0, 1.0],
      fog: [0.60, 0.43, 0.60], fogS: [1.75, 0.80, 0.42], fogP: [0.0062, 0.09, 0.92], cloud: 0.42, fill: [0.30, 0.19, 0.10],
      wAbs: [0.62, 0.17, 0.12], wScat: [0.030, 0.125, 0.165], glint: 1.1,
      expo: 0.80, bloom: 0.10, shaft: [0.77, 0.39, 0.18], sh: [0.012, -0.002, 0.030], hi: [0.022, 0.006, -0.022], sat: 1.12, con: 1.07, vig: 0.34, dof: 0.75, lamp: 0.35, dust: [1.5, 1.05, 0.78], night: 0.2,
    },
    dawn: {
      sun: [0.8, 0.52, 0.06], sunC: [3.7, 2.72, 1.85], vis: [0.42, 0.13, -1], moon: 0,
      amb: [[0.98, 0.8, 0.66], [0.45, 0.54, 0.80], [0.58, 0.74, 1.06], [0.34, 0.34, 0.25], [0.6, 0.62, 0.78], [0.68, 0.66, 0.74]],
      top: [0.15, 0.34, 0.80], mid: [0.52, 0.68, 0.98], hor: [1.30, 0.90, 0.86], disc: [3.2, 2.4, 1.6], cl: [1.65, 1.38, 1.18], cs: [0.52, 0.60, 0.82], sky: [1.0, 0, 1.15],
      fog: [0.60, 0.69, 0.96], fogS: [1.40, 0.98, 0.86], fogP: [0.0064, 0.08, 0.92], cloud: 0.4, fill: [0.20, 0.155, 0.115],
      wAbs: [0.55, 0.15, 0.11], wScat: [0.03, 0.14, 0.17], glint: 0.95,
      expo: 0.80, bloom: 0.09, shaft: [0.95, 0.68, 0.54], sh: [0.0, 0.006, 0.020], hi: [0.014, 0.008, -0.010], sat: 1.14, con: 1.09, vig: 0.26, dof: 0.75, lamp: 0.0, dust: [1.35, 1.2, 1.05], night: 0.08,
    },
    night: {
      sun: [0.5, 0.72, -0.34], sunC: [0.50, 0.78, 1.46], vis: [0.42, 0.24, -1], moon: 1,
      amb: [[0.10, 0.15, 0.31], [0.075, 0.115, 0.26], [0.13, 0.20, 0.42], [0.055, 0.065, 0.10], [0.10, 0.14, 0.28], [0.10, 0.155, 0.33]],
      top: [0.012, 0.026, 0.085], mid: [0.032, 0.062, 0.17], hor: [0.085, 0.14, 0.31], disc: [0.85, 1.0, 1.3], cl: [0.17, 0.24, 0.43], cs: [0.025, 0.04, 0.095], sky: [0.55, 1, 3.4],
      fog: [0.075, 0.125, 0.265], fogS: [0.30, 0.42, 0.72], fogP: [0.0084, 0.08, 0.92], cloud: 0.32, fill: [0.075, 0.075, 0.095],
      wAbs: [0.7, 0.28, 0.17], wScat: [0.004, 0.018, 0.034], glint: 1.5,
      expo: 1.22, bloom: 0.15, shaft: [0.24, 0.35, 0.60], sh: [-0.002, 0.004, 0.028], hi: [0.018, 0.008, -0.01], sat: 1.12, con: 1.05, vig: 0.42, dof: 0.6, lamp: 1, dust: [0.34, 0.42, 0.66], night: 1,
    },
  };
  // Oś doby (0..1): noc → świt → (słońce przechodzi po niebie) → zachód → noc.
  const TRACK = [[0.0, K.night], [0.08, K.night], [0.2, K.dawn], [0.36, K.dawn], [0.56, K.dusk], [0.72, K.dusk], [0.86, K.night], [1.0, K.night]];
  const PRESETS = [
    { id: 'dawn', name: 'Świt', t: 0.28 },
    { id: 'dusk', name: 'Zachód', t: 0.64 },
    { id: 'night', name: 'Noc', t: 0.97 },
  ];

  let t = 0.64, cycle = true, applied = -1;
  const cur = {};
  const dust = new THREE.Color(1, 1, 1);
  const mix = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : a.map((x, i) => mix(x, b[i], k)));

  function sample(tt) {
    let i = 0;
    while (i < TRACK.length - 2 && tt > TRACK[i + 1][0]) i++;
    const [ta, A] = TRACK[i], [tb, B] = TRACK[i + 1];
    let k = (tt - ta) / (tb - ta || 1);
    k = k * k * (3 - 2 * k);
    for (const key in A) cur[key] = mix(A[key], B[key], k);
    // Słońce ↔ księżyc: światło przygasa, zmienia kierunek w połowie drogi i wraca (chwila zmierzchu bez cieni).
    if (A.moon !== B.moon) {
      const s = k < 0.5 ? A : B, dim = Math.abs(1 - 2 * k) ** 0.8;
      cur.sun = s.sun; cur.vis = s.vis;
      cur.sunC = s.sunC.map((x) => x * dim); cur.disc = s.disc.map((x) => x * (0.25 + 0.75 * dim)); cur.shaft = s.shaft.map((x) => x * dim);
      cur.sky = [cur.sky[0], cur.sky[1], s.sky[2]];
      cur.glint *= dim;
    }
  }

  function save() { try { localStorage.setItem('tuptus-daytime', JSON.stringify({ t, cycle })); } catch (e) { /* bez zapisu */ } }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem('tuptus-daytime') || 'null');
      if (s && typeof s.t === 'number') { t = ((s.t % 1) + 1) % 1; cycle = !!s.cycle; }
    } catch (e) { /* domyślne */ }
  }

  function apply() {
    if (t === applied) return;
    applied = t;
    sample(t);
    const U = G.gfx.U, sk = G.world.skyU, F = G.gfx.final, c = cur;
    const col = (u, a) => u.value.setRGB(a[0], a[1], a[2]);
    U.uSunDir.value.set(...c.sun).normalize(); col(U.uSunCol, c.sunC);
    U.uVisSun.value.set(...c.vis).normalize();
    // Sześć kolorów otoczenia → wielomian normalnej (patrz ambientLight w gfx.js).
    const [px, nx, py, ny, pz, nz] = c.amb, a0 = [0, 1, 2].map((i) => (px[i] + nx[i] + pz[i] + nz[i]) / 4);
    U.uAmb0.value.setRGB(...a0);
    U.uAmbX.value.set(...[0, 1, 2].map((i) => (px[i] - nx[i]) / 2)); U.uAmbZ.value.set(...[0, 1, 2].map((i) => (pz[i] - nz[i]) / 2));
    U.uAmbY.value.set(...[0, 1, 2].map((i) => (py[i] - ny[i]) / 2)); U.uAmbYY.value.set(...[0, 1, 2].map((i) => (py[i] + ny[i]) / 2 - a0[i]));
    col(U.uFill, c.fill); col(U.uSkyTop, c.mid); col(U.uSkyHor, c.hor.map((x) => x * 0.8));
    col(U.uFogCol, c.fog); col(U.uFogSun, c.fogS); U.uFogP.value.set(c.fogP[0], c.fogP[1], c.fogP[2], 0);
    U.uCloud.value.w = c.cloud;
    U.uWaterAbs.value.set(...c.wAbs); col(U.uWaterScat, c.wScat);
    U.uFx.value.w = c.night;
    col(sk.uTop, c.top); col(sk.uMid, c.mid); col(sk.uHor, c.hor); col(sk.uDisc, c.disc); col(sk.uCloudLit, c.cl); col(sk.uCloudShade, c.cs);
    sk.uSkyP.value.set(c.sky[0], c.sky[1], c.sky[2], sk.uSkyP.value.w);
    G.water.uniforms.uGlint.value = c.glint;
    // Obraz końcowy.
    F.uExpo.value = c.expo; F.uBloom.value = c.bloom; col(F.uShaft, c.shaft);
    F.uShTint.value.set(...c.sh); F.uHiTint.value.set(...c.hi); F.uSat.value = c.sat; F.uCon.value = c.con; F.uVig.value = c.vig;
    F.uDof.value.z = c.dof;
    // Lampiony i okienka.
    G.world.lampK = c.lamp;
    G.sharedMat('solid').uniforms.uGlow.value = 0.18 + c.lamp * 1.5;
    dust.setRGB(...c.dust);
  }

  function nameOf(tt) {
    if (tt >= 0.79 || tt < 0.14) return 'Noc';
    if (tt < 0.46) return 'Świt';
    return 'Zachód';
  }

  return {
    PRESETS, K,
    init() { load(); apply(); },
    // advance = false podczas pauzy (pora stoi, ale wybór w panelu działa od razu).
    update(dt, camera, advance) {
      if (cycle && advance) t = (t + dt / DAY_LEN) % 1;
      apply();
    },
    refresh() { applied = -1; apply(); },
    setTime(tt) { t = ((tt % 1) + 1) % 1; apply(); save(); if (G.gfx) G.gfx.cut(); },
    setCycle(on) { cycle = !!on; save(); },
    // Następna pora z listy (klawisz T).
    next() {
      const i = PRESETS.findIndex((p) => p.name === nameOf(t));
      const p = PRESETS[(i + 1) % PRESETS.length];
      this.setTime(p.t);
      return p;
    },
    get t() { return t; },
    get cycle() { return cycle; },
    get night() { return cur.night || 0; },
    get dust() { return dust; },
    get name() { return nameOf(t); },
  };
})();
