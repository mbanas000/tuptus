'use strict';
// Ruch królików. Nie ma tu gotowych klatek: liczymy to, co robi ciało żywego królika. Łapy stoją na ziemi dokładnie tam,
// gdzie stanęły (bez ślizgania), tułów przetacza się nad nimi na giętkim kręgosłupie, a kolana i łokcie wylicza odwrotna
// kinematyka. Jeden „kic”: odbicie obu tylnych łap → lot w wyciągnięciu → lądowanie na przednich → podwinięcie tylnych
// pod siebie. Uszy, ogon, głowa i futro reagują na prawdziwe przyspieszenia ciała.
// Układ królika: y = 0 to ziemia, +Z to przód; pivot (środek ciała) stoi w spoczynku na wysokości 0,42.
G.hop = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), quat = () => new THREE.Quaternion(), mat = () => new THREE.Matrix4();
  const { clamp, lerp, damp } = G.u, PI = Math.PI, TAU = PI * 2;
  const sat = (x) => clamp(x, 0, 1), ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
  const UP = V(0, 1, 0), RIGHT = V(1, 0, 0), REST_Y = 0.42;

  // ---------- Budowa: stawy (w przestrzeni pivota), długości kości i miejsca łap w spoczynku ----------
  const JOINT = { HIP: V(0, -0.02, -0.2), CHEST: V(0, 0, 0.1) };
  const HIND = { joint: V(0.2, -0.03, -0.2).sub(JOINT.HIP), l1: 0.21, l2: 0.24, foot: 0.3, rest: V(0.245, 0.045, 0.045), stretch: 1.1, slide: 0.03 };
  const FRONT = { joint: V(0.135, -0.08, 0.15).sub(JOINT.CHEST), l1: 0.165, l2: 0.19, foot: 0, rest: V(0.145, 0.055, 0.2), stretch: 1.2, slide: 0.07 };

  // Sprężyna liczona dokładnym wzorem: działa tak samo przy 30 i przy 120 klatkach na sekundę. w: jak szybka, z: tłumienie.
  class Spring {
    constructor(w, z = 1, x = 0) { this.w = w; this.z = z; this.x = x; this.v = 0; }
    to(target, dt, w = this.w, z = this.z) {
      const d = this.x - target, v = this.v;
      if (z < 0.995) {
        const q = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(q * dt), s = Math.sin(q * dt), b = (v + z * w * d) / q;
        this.x = target + e * (d * c + b * s); this.v = e * (v * c - (d * q + z * w * b) * s);
      } else { const b = v + w * d, e = Math.exp(-w * dt); this.x = target + (d + b * dt) * e; this.v = (v - b * w * dt) * e; }
      return this.x;
    }
  }
  // Kanał pozy: idzie dokładnie za swoim ruchem, a gdy ruch się zmienia, różnica wygasa miękko i bez szarpnięcia.
  class Chan {
    constructor() { this.x = this.v = this.o = this.ov = 0; }
    set(t, dt, cut, w, mom = 0, kick = 0) {
      if (cut) { this.o = this.x - t; this.ov = clamp(this.v, -9, 9) * mom; }
      this.ov += kick;
      const b = this.ov + w * this.o, e = Math.exp(-w * dt);
      this.o = (this.o + b * dt) * e; this.ov = (this.ov - b * w * dt) * e;
      const x = t + this.o; this.v = (x - this.x) / dt; this.x = x;
      return x;
    }
    reset(x = 0) { this.x = x; this.v = this.o = this.ov = 0; }
  }

  // ---------- Krzywe jednego kicu ----------
  // Punkty [faza wolno, faza szybko, wartość wolno, wartość szybko]; faza 0 = tylne łapy dotykają ziemi. Przez punkty
  // przechodzi gładka, zapętlona krzywa, więc ciało nigdzie nie przystaje. y: wysokość, z: wyprzedzanie, p: pochylenie
  // (+ = nos w dół), f: zgięcie kręgosłupa (+ = koci grzbiet), x: wyciągnięcie ciała, n: kiwnięcie głową.
  const CUR = {
    y: [[0, 0, 0.005, 0.0], [0.15, 0.1, -0.02, -0.03], [0.42, 0.31, 0.065, 0.18], [0.57, 0.5, 0.105, 0.31], [0.72, 0.68, 0.065, 0.15], [0.87, 0.84, 0.025, 0.05]],
    z: [[0, 0, -0.02, -0.045], [0.15, 0.12, -0.03, -0.07], [0.42, 0.3, 0.01, 0.01], [0.6, 0.5, 0.03, 0.08], [0.75, 0.7, 0.02, 0.055], [0.88, 0.86, 0, 0]],
    p: [[0, 0, 0.04, 0.08], [0.15, 0.1, -0.05, -0.12], [0.4, 0.28, -0.16, -0.34], [0.57, 0.49, 0, -0.06], [0.72, 0.69, 0.13, 0.28], [0.87, 0.84, 0.14, 0.31]],
    f: [[0, 0, 0.55, 0.95], [0.16, 0.11, 0.35, 0.5], [0.42, 0.28, -0.3, -0.8], [0.57, 0.46, -0.25, -0.9], [0.72, 0.66, 0.05, -0.3], [0.87, 0.84, 0.42, 0.6]],
    x: [[0, 0, -0.3, -0.6], [0.16, 0.11, -0.2, -0.35], [0.42, 0.28, 0.45, 0.85], [0.57, 0.46, 0.4, 1.05], [0.72, 0.66, 0.1, 0.55], [0.87, 0.84, -0.15, -0.2]],
    n: [[0, 0, 0.03, 0.06], [0.15, 0.1, 0.05, 0.1], [0.42, 0.28, -0.05, -0.1], [0.57, 0.48, 0, -0.02], [0.72, 0.68, 0.05, 0.1], [0.87, 0.84, 0.05, 0.08]],
  };
  // Kiedy tylne stopy się odrywają, kiedy lądują i kiedy odrywają się przednie łapki (wolno, szybko).
  const HOFF = [0.45, 0.34], FON = [0.52, 0.67], FOFF = [1.12, 0.97];
  const at = (a, k) => a[0] + (a[1] - a[0]) * k;

  function curve(K, ph, k) {
    const n = K.length, P = (i) => { const c = K[(i + n) % n]; return c[0] + (c[1] - c[0]) * k + (i < 0 ? -1 : i >= n ? 1 : 0); }, W = (i) => { const c = K[(i + n) % n]; return c[2] + (c[3] - c[2]) * k; };
    let i = n - 1; while (i > 0 && P(i) > ph) i--;
    const pa = P(i - 1), pb = P(i), pc = P(i + 1), pd = P(i + 2), a = W(i - 1), b = W(i), c = W(i + 1), d = W(i + 2);
    const h0 = pb - pa, h1 = pc - pb, h2 = pd - pc, s1 = (c - b) / h1;
    const m0 = (((b - a) / h0) * h1 + s1 * h0) / (h0 + h1), m1 = (s1 * h2 + ((d - c) / h2) * h1) / (h1 + h2);
    const t = (ph - pb) / h1, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * h1 * m0 + (3 * t2 - 2 * t3) * c + (t3 - t2) * h1 * m1;
  }

  // Droga łapy w powietrzu: gładka krzywa przez punkty [u, x, y, z, pochylenie]. m0: prędkość z na starcie, dzięki której łapa
  // odrywa się od ziemi bez poślizgu.
  const KN = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
  const knot = (i, u, x, y, z, a) => { const k = KN[i]; k[0] = u; k[1] = x; k[2] = y; k[3] = z; k[4] = a; };
  function fly(u, m0, out) {
    let i = 3; while (i > 0 && KN[i][0] > u) i--;
    const A = KN[Math.max(0, i - 1)], B = KN[i], C = KN[i + 1], D = KN[Math.min(4, i + 2)], h = C[0] - B[0], t = sat((u - B[0]) / h), t2 = t * t, t3 = t2 * t;
    for (let j = 1; j < 5; j++) {
      const s = (C[j] - B[j]) / h;
      const mb = i === 0 ? (j === 3 ? m0 : s) : (((B[j] - A[j]) / (B[0] - A[0])) * h + s * (B[0] - A[0])) / (C[0] - A[0]);
      const mc = i === 3 ? s * 0.6 : (s * (D[0] - C[0]) + ((D[j] - C[j]) / (D[0] - C[0])) * h) / (D[0] - B[0]);
      out[j] = (2 * t3 - 3 * t2 + 1) * B[j] + (t3 - 2 * t2 + t) * h * mb + (3 * t2 - 2 * t3) * C[j] + (t3 - t2) * h * mc;
    }
  }

  // ---------- Łapa: trzy kości (udo, podudzie, stopa albo ramię, przedramię, łapka) i punkt podparcia ----------
  class Leg {
    constructor(rb, grp, s, hind) {
      this.s = s; this.hind = hind; this.D = hind ? HIND : FRONT;
      this.a = grp(rb.root); this.b = grp(rb.root); this.c = grp(rb.root);
      const r = this.D.rest;
      this.rest = V(r.x * s, r.y, r.z);
      this.p = this.rest.clone(); // punkt podparcia (palce tylnej stopy, nadgarstek przedniej łapki)
      this.al = 0;                // pochylenie stopy: 0 = płasko, rośnie, gdy unosi się pięta
      this.yaw = 0; this.g = 0;   // skręt względem ciała; g: 0 = stopa trzyma poziom ziemi, 1 = obraca się razem z ciałem
      this.on = true; this.w = V(); this.wy = 0; // stoi na ziemi w tym miejscu świata
      this.landed = 0; this.next = 0; this.ph0 = 0; this.l0 = V(); this.a0 = 0; this.st = 0; this.sd = 0.15;
      this.tag = 'lock'; this.ch = [new Chan(), new Chan(), new Chan(), new Chan()];
    }
  }

  const _A = V(), _B = V(), _K = V(), _d = V(), _x = V(), _y = V(), _z = V(), _e = V(), _pole = V(), _q = quat(), _q2 = quat(), _m = mat();
  // Kość od A do B: jej oś −Y wskazuje następny staw, a oś X trzyma się boku ciała. sy: rozciągnięcie, k: skala (kulka).
  function aim(node, A, B, X, sy, k) {
    _y.subVectors(A, B).normalize();
    _x.copy(X).addScaledVector(_y, -X.dot(_y)).normalize();
    _z.crossVectors(_x, _y);
    node.position.copy(A); node.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); node.scale.set(k, k * sy, k);
  }
  // Odwrotna kinematyka jednej łapy: od punktu podparcia do biodra (barku).
  function solve(rb, L, k = 1) {
    const D = L.D, hind = L.hind;
    _A.set(L.s * D.joint.x, D.joint.y, D.joint.z).applyMatrix4(hind ? rb.MH : rb.MC);
    _q.setFromAxisAngle(UP, L.yaw);
    if (L.g > 0.001) _q.slerp(rb.qP, L.g);
    let al = L.al;
    if (hind) {
      // Gdy ciało odjeżdża do przodu, noga najpierw się prostuje, a potem sama unosi piętę: dokładnie jak przy odbiciu.
      if (L.on) {
        const R = (D.l1 + D.l2) * 0.985;
        _e.subVectors(_A, L.p).applyQuaternion(_q2.copy(_q).conjugate());
        const C = (_e.lengthSq() + D.foot * D.foot - R * R) / (2 * D.foot), r = Math.hypot(_e.y, _e.z);
        al = Math.max(al, Math.atan2(_e.z, _e.y) + Math.asin(clamp(C / r, -1, 1)));
      }
      _q.multiply(_q2.setFromAxisAngle(RIGHT, al));
      _B.set(0, 0, -D.foot).applyQuaternion(_q).add(L.p);
      _pole.set(L.s * (L.tag === 'scr' ? 1.6 : 0.32), 0.1, 1).applyQuaternion(rb.qP);
    } else {
      _q.multiply(_q2.setFromAxisAngle(RIGHT, al));
      _B.copy(L.p);
      _pole.set(L.s * 0.3, -0.1, -1).applyQuaternion(rb.qP);
    }
    L.alS = al;
    let l1 = D.l1 * k, l2 = D.l2 * k;
    _d.subVectors(_B, _A);
    let len = _d.length() || 1e-4; _d.divideScalar(len);
    // Bark i biodro trochę „podążają” za łapą, potem noga się wydłuża, a dopiero na końcu łapa daje się pociągnąć.
    const slip = clamp(len - (l1 + l2), 0, D.slide); _A.addScaledVector(_d, slip); len -= slip;
    const sy = clamp(len / ((l1 + l2) * 0.998), 1, D.stretch); l1 *= sy; l2 *= sy;
    const E = Math.min(len, (l1 + l2) * 0.9995), u = clamp((l1 * l1 - l2 * l2 + E * E) / (2 * E), -l1, l1), hgt = Math.sqrt(Math.max(0, l1 * l1 - u * u));
    if (len > E) _B.copy(_A).addScaledVector(_d, E);
    _pole.addScaledVector(_d, -_pole.dot(_d)).normalize();
    _K.copy(_A).addScaledVector(_d, u).addScaledVector(_pole, hgt);
    _e.set(1, 0, 0).applyQuaternion(_q);
    aim(L.a, _A, _K, _e, sy, k); aim(L.b, _K, _B, _e, sy, k);
    L.c.position.copy(_B); L.c.quaternion.copy(_q); L.c.scale.setScalar(k);
  }

  // Węzły łap tworzone razem z królikiem: od razu w pozie spoczynkowej, bo w niej powstaje siatka.
  function makeLegs(rb, grp) {
    rb.MH = mat(); rb.MC = mat(); rb.MB = mat(); rb.MX = mat(); rb.qP = quat();
    rb.MH.makeTranslation(JOINT.HIP.x, REST_Y + JOINT.HIP.y, JOINT.HIP.z); rb.MC.makeTranslation(JOINT.CHEST.x, REST_Y + JOINT.CHEST.y, JOINT.CHEST.z);
    const legs = [];
    for (const hind of [false, true]) for (const s of [-1, 1]) { const L = new Leg(rb, grp, s, hind); L.on = false; solve(rb, L); L.on = true; legs.push(L); }
    return legs;
  }

  // ---------- Położenie w świecie ⇄ układ królika ----------
  const F = { x: 0, y: 0, z: 0, c: 1, s: 0, S: 1, yaw: 0 };
  const frame = (R) => { const p = R.position; F.x = p.x; F.y = p.y; F.z = p.z; F.S = R.scale.x; F.yaw = R.rotation.y; F.c = Math.cos(F.yaw); F.s = Math.sin(F.yaw); };
  const toLocal = (w, o) => { const x = (w.x - F.x) / F.S, y = (w.y - F.y) / F.S, z = (w.z - F.z) / F.S; return o.set(x * F.c - z * F.s, y, x * F.s + z * F.c); };
  const toWorld = (p, o) => o.set(F.x + (p.x * F.c + p.z * F.s) * F.S, F.y + p.y * F.S, F.z + (p.z * F.c - p.x * F.s) * F.S);

  // ========== Ruch królika ==========
  const R = G.Rabbit.prototype;
  const BODY = ['y', 'z', 'p', 'r', 'w', 'f', 'x', 't', 's', 'hp', 'ny', 'nz'];
  const SPEED = { hop: 26, air: 24, glide: 13, roll: 22, crouch: 17, swim: 11, sit: 13 };
  const _t = V(), _v = V(), _o = [0, 0, 0, 0, 0], _eu = new THREE.Euler();

  R.initMotion = function () {
    this.t = rnd(0, 10);
    this.key = 'sit';
    this.kin = { p: V(), yaw: 0, spd: 0, vy: 0, n: 0, hp: V(), hv: V(), hn: 0, bp: V(), bv: V() };
    this.h = { on: false, end: false, P: 0, endP: 0, v: 0, k: 0, rate: 2, rv: 0, rt: 0, lead: 1 };
    this.ch = {}; this.Q = {};
    for (const n of BODY) { this.ch[n] = new Chan(); this.Q[n] = 0; }
    this.sp = {
      dip: new Spring(19, 0.45), jig: new Spring(27, 0.2), bank: new Spring(12, 0.5), sway: new Spring(11, 0.4),
      hy: new Spring(14, 0.78), hp: new Spring(15, 0.6), hr: new Spring(13, 0.6), ear: new Spring(16, 0.34, 1), tail: new Spring(17, 0.3),
      up: new Spring(10.5, 0.62), wash: new Spring(12, 0.75), scr: new Spring(13, 0.7), flop: new Spring(9, 0.42), sniff: new Spring(9, 0.85), str: new Spring(7.5, 0.9), loaf: new Spring(5, 0.95),
      lidU: new Spring(15, 0.9), lidL: new Spring(15, 0.9), jaw: new Spring(12, 0.8), tongue: new Spring(26, 0.8),
      lx: new Spring(14.5, 0.45), ly: new Spring(14.5, 0.45), lz: new Spring(14.5, 0.45),
    };
    for (const e of this.ears) Object.assign(e, { X: new Spring(13, 0.33, this.fit.earX), Z: new Spring(13, 0.36, this.fit.earZ), TX: new Spring(16.5, 0.3, 0.08), TZ: new Spring(16.5, 0.3), Y: new Spring(9.5, 0.45), yawT: 0, yawTimer: rnd(0, 2) });
    this.idleT = 0; this.act = null; this.actT = 0; this.actDur = 0; this.actTimer = 1.5; this.lastAct = ''; this.scrSide = 1; this.flopSide = 1;
    this.lookT = 0; this.lookTarget = 0; this.glanceT = 1; this.glance = 0; this.noseTimer = 1; this.noseBurst = 0; this.nose0 = this.nose.position.clone(); this.maw0 = this.maw.position.clone(); this.tongue0 = this.tongue.position.z; this.blinkT = rnd(1, 4); this.blinkP = 0;
    this.ball = 0; this.rollAng = 0; this.gph = 0; this.glideLift = 0;
    this.push = 0; this.shakeT = 0; this.wet = false; this.bk = 0; this.bkDir = 1;
    this.effort = 0; this.br = rnd(0, 6);
    this.lift = 0; // wysokość podskoku w bieżącym kicu (w jednostkach świata): dla cienia, trawy i kurzu
  };
  // Nagłe przeniesienie w inne miejsce: łapy od razu stają pod ciałem.
  R._settle = function () {
    this.h.on = false; this.key = 'sit'; this.push = 0;
    for (const L of this.legs) { L.on = true; L.st = 0; L.tag = 'lock'; L.yaw = 0; toWorld(L.rest, L.w); L.wy = F.yaw; L.ch[0].reset(L.rest.x); L.ch[1].reset(L.rest.y); L.ch[2].reset(L.rest.z); L.ch[3].reset(0); }
    for (const n of BODY) this.ch[n].reset(this.ch[n].x);
    this.kin.hn = 0;
  };
  // Ruchoma platforma niesie królika razem ze śladami jego łap.
  R.carry = function (d) { this.kin.p.add(d); this.kin.hp.add(d); this.kin.bp.add(d); for (const L of this.legs) L.w.add(d); };

  // Ściśnięcie (a > 0: lądowanie) albo wyciągnięcie (a < 0: podbicie w górę).
  R.squash = function (a) { this.sp.dip.v -= a * 2.3; if (a < -0.5) this.push = 0.12; };
  // Wybicie do skoku: obie tylne stopy zostają na ziemi, dopóki noga się nie wyprostuje.
  R.jumpKick = function () { this.sp.dip.x = Math.min(this.sp.dip.x, -0.05); this.sp.dip.v = 2.6; this.push = 0.13; };
  // Radosny „binky”: skręt w locie z wierzgnięciem tylnymi łapami.
  R.binky = function (dir = Math.random() < 0.5 ? -1 : 1) { if (this.bk <= 0) { this.bk = 1e-4; this.bkDir = dir; } };

  // Takt kicania. P rośnie o 1 na każdy kic: część całkowita to numer kicu, ułamkowa to faza (0 = lądują tylne łapy).
  // go = false: gracz puścił sterowanie, więc bieżący kic jest ostatni, choć ciało jeszcze chwilę się toczy.
  R._gait = function (dt, want, was, spd, go) {
    const h = this.h, v = spd / F.S, run = want === 'hop' && go, rest = want === 'sit' || (want === 'hop' && !go);
    h.v = damp(h.v, v, v > h.v ? 24 : h.end ? 4.5 : 7.5, dt);
    h.k = ss(0.6, 5.2, h.v);
    if (!run && !rest) { h.on = false; return want; }
    if (was === 'air' || was === 'glide' || was === 'swim' || was === 'roll') {
      // Lądowanie: najpierw przednie łapki, a tylne dopiero wędrują pod ciało.
      const n = Math.floor(h.P) + 1;
      h.on = true; h.end = rest; h.endP = n + 1; h.P = n + at(FON, h.k) + 0.005;
      for (const L of this.legs) {
        if (L.hind) { L.on = false; L.l0.copy(L.p); L.a0 = L.al; L.ph0 = h.P - 0.28; L.next = n + 1; L.tag = ''; }
        else { L.landed = h.P; this._plant(L); L.tag = ''; }
      }
    } else if (run && !h.on) {
      const n = Math.floor(h.P) + 1;
      h.on = true; h.P = n + 0.05; h.lead = -h.lead;
      for (const L of this.legs) { L.landed = L.hind ? n : n - 1 + at(FON, 0); if (!L.on) { L.l0.copy(L.p); L.a0 = L.al; L.ph0 = h.P; this._next(L); } }
    }
    if (!h.on) return 'sit';
    if (run) h.end = false;
    else if (!h.end) { h.end = true; h.endP = Math.floor(h.P) + 1; }
    h.rate = 1.85 + 0.1 * h.v + Math.max(0, h.v - 6.2) * 0.2;
    if (h.end) h.rate = clamp((h.endP - h.P) / 0.2, 2.9, 3.8);
    const a = h.P, off = Math.floor(a) + at(HOFF, h.k);
    h.P += h.rate * dt;
    if (a < off && h.P >= off && this.onStep) this.onStep('push', h.k);
    if (Math.floor(h.P) > Math.floor(a)) {
      // Tylne łapy na ziemi: miękkie zakołysanie zadka, a następny kic będzie odrobinę inny.
      this.sp.jig.v -= 0.5 + 0.5 * h.k; h.rt = Math.random() < 0.1 ? 2.4 * (Math.random() < 0.5 ? -1 : 1) : rnd(-1, 1); if (Math.random() < 0.3) h.lead = -h.lead;
      if (this.onStep) this.onStep('land', h.k);
    }
    h.rv = damp(h.rv, h.rt, 9, dt);
    if (h.end && h.P >= h.endP) {
      h.P = h.endP; h.on = false;
      for (const L of this.legs) if (!L.on) this._plant(L);
      return 'sit';
    }
    return 'hop';
  };
  // Gdzie łapa stanie: im szybciej, tym dalej przed ciałem, żeby w połowie podparcia była dokładnie pod nim.
  R._landZ = function (L) {
    const h = this.h, d = ((h.end ? 0.3 : 1) * h.v * (L.hind ? at(HOFF, h.k) : at(FOFF, h.k) - at(FON, h.k))) / h.rate, m = sat(d / 0.45);
    return Math.min(0.5, lerp(L.rest.z, L.hind ? -0.46 : 0.13, m) + d / 2);
  };
  R._landX = function (L) { return L.rest.x * lerp(1, L.hind ? 1.03 : 0.76, this.h.k); };
  R._plant = function (L) { L.on = true; L.st = 0; _t.set(this._landX(L), L.rest.y, this._landZ(L)); toWorld(_t, L.w); L.wy = F.yaw; };
  R._next = function (L) {
    const P = this.h.P, on = L.hind ? (L.s === this.h.lead ? 0 : 0.012) : at(FON, this.h.k) + (L.s === this.h.lead ? 0 : 0.055);
    let n = Math.floor(P) + on; while (n < P + 0.2) n += 1;
    L.next = n;
  };

  // st: { mode, speed, go, vy, charged, flip, look, lookP, turn, height, noIdle }
  R.update = function (dt, st) {
    if (!(dt > 1e-5)) return;
    const mode = st.mode, root = this.root, S = root.scale.x, K = this.kin, h = this.h, sp = this.sp, Q = this.Q, ch = this.ch, fit = this.fit;
    this.t += dt;
    const t = this.t, spd = st.speed || 0, vy = st.vy || 0;
    frame(root);

    // ---------- Jak porusza się całe ciało ----------
    const cut = !K.n || K.p.distanceToSquared(root.position) > 2.6;
    const dYaw = cut ? 0 : wrap(F.yaw - K.yaw), yawRate = clamp(dYaw / dt, -14, 14);
    const acc = cut ? 0 : clamp((spd - K.spd) / dt, -45, 45), dvy = cut ? 0 : vy - K.vy;
    K.p.copy(root.position); K.yaw = F.yaw; K.spd = spd; K.vy = vy; K.n = 1;
    if (cut) this._settle();
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this._applyExpr(this.base); }

    const want = mode === 'run' ? 'hop' : mode === 'jump' || mode === 'fall' ? 'air' : mode === 'glide' || mode === 'roll' || mode === 'swim' || mode === 'crouch' ? mode : 'sit';
    const was = this.key, key = (this.key = this._gait(dt, want, was, spd, st.go !== false)), changed = key !== was;
    if (changed && key === 'air' && vy > 1.5 && (was === 'hop' || was === 'sit' || was === 'crouch')) this.push = Math.max(this.push, 0.12);
    const A = this._idle(dt, st, key);

    // ---------- Poza ciała: co robi teraz tułów ----------
    for (const n of BODY) Q[n] = 0;
    const a = clamp(vy / 11, -1, 1), rise = Math.max(0, a), fall = Math.max(0, -a);
    if (key === 'hop') {
      const ph = h.P - Math.floor(h.P), k = h.k, m = 1 + clamp(h.rv, -1, 1.5) * 0.07, air = ss(at(HOFF, k) - 0.1, at(HOFF, k) + 0.08, ph) * ss(at(FON, k) + 0.1, at(FON, k) - 0.08, ph);
      Q.y = curve(CUR.y, ph, k) * m; Q.z = curve(CUR.z, ph, k); Q.p = curve(CUR.p, ph, k); Q.f = curve(CUR.f, ph, k); Q.x = curve(CUR.x, ph, k); Q.hp = curve(CUR.n, ph, k);
      Q.r = h.rv * 0.05 * air; Q.t = -h.rv * 0.12 * air; Q.nz = 0.035 * k + 0.03 * Q.x * k; Q.ny = -0.03 * k - 0.02 * Q.x * k;
      this.lift = Math.max(0, Q.y) * S * air;
    } else this.lift = 0;
    if (key === 'air') {
      const lean = 0.82 + 0.18 * sat(spd / 3);
      Q.p = (-0.56 * rise + 0.36 * fall) * lean; Q.f = lerp(0.4, rise > 0 ? -0.65 : -0.15, Math.max(rise, fall)); Q.x = 0.95 * rise + 0.3 * fall; Q.hp = -0.12 * rise + 0.2 * fall;
    } else if (key === 'crouch') {
      const c = st.charged ? 1 : 0;
      Q.y = -0.06 - 0.035 * c; Q.p = 0.03 + 0.03 * c; Q.f = 0.3 + 0.15 * c; Q.z = -0.02; Q.hp = -0.06; Q.s = c * Math.sin(t * 17) * 0.16; Q.r = c * Math.sin(t * 17 + 1) * 0.02;
    } else if (key === 'roll') { Q.f = 1.25; Q.x = -0.8; }
    else if (key === 'swim') { Q.p = -0.17 + Math.sin(t * 4 + 1) * 0.03; Q.y = Math.sin(t * 4) * 0.03; Q.f = -0.25 + Math.sin(t * 8) * 0.12; Q.x = 0.35; Q.hp = -0.08; }
    else if (key === 'sit') this._sitPose(Q, A, mode);

    // ---------- Szybowanie: zamaszyste machnięcia uszami jak u ptaka ----------
    let gSpread = 0, gPitch = 0;
    if (key === 'glide') {
      if (was !== 'glide') { this.gph = 0; if (this.onFlap) this.onFlap(); }
      this.gph += dt * 2.6;
      if (this.gph >= 1) { this.gph -= 1; if (this.onFlap) this.onFlap(); }
      const D = 0.36, down = this.gph < D, k = down ? this.gph / D : (this.gph - D) / (1 - D), e = k * k * (3 - 2 * k);
      gSpread = down ? 0.45 + 1.6 * e : 2.05 - 1.6 * e; gPitch = down ? -0.05 + 0.3 * e : 0.25 - 0.3 * e;
      this.glideLift = down ? e : 1 - e;
      const g = this.glideLift - 0.5;
      Q.p = -0.06 - g * 0.16; Q.y = g * 0.14; Q.f = -0.5 + g * 0.3; Q.x = 0.75; Q.hp = -0.04;
    } else this.glideLift = damp(this.glideLift, 0, 8, dt);

    // Binky: skręt klatki piersiowej w jedną, a zadka w drugą stronę.
    let bk = 0;
    if (this.bk > 0) {
      this.bk += dt / 0.6;
      if (this.bk >= 1 || (this.bk > 0.3 && (key === 'sit' || key === 'hop'))) this.bk = 0;
      else { bk = Math.sin(this.bk * PI) * this.bkDir; Q.t += bk * 1.15; Q.r += bk * 0.3; Q.w += Math.sin(this.bk * TAU) * 0.35 * this.bkDir; Q.f -= Math.abs(bk) * 0.3; }
    }
    // Otrzepywanie: szybkie kołysanie od nosa po ogon.
    let shake = 0;
    if (this.shakeT > 0) { this.shakeT -= dt; const e = Math.sin(sat(this.shakeT / 0.62) * PI); shake = Math.sin(this.shakeT * TAU * 8.5) * e; Q.t += shake * 0.4; Q.r += shake * 0.07; }

    // Przy wybiciu ciało zostaje przez moment z tyłu (nogi się prostują), przy lądowaniu nogi je łagodnie przyjmują.
    const w = SPEED[key], land = key === 'hop' || key === 'sit' || key === 'crouch', kick = Math.abs(dvy) > 3 ? clamp((-dvy / S) * (land ? 0.22 : 0.65), land ? -2.6 : -7, 5) : 0;
    for (const n of BODY) if (n !== 'y') ch[n].set(Q[n], dt, changed, w, 0.5);
    ch.y.set(Q.y, dt, changed, kick || Math.abs(ch.y.ov) > 1 ? 22 : w, kick ? 0 : 0.5, kick);
    const dip = sp.dip.to(0, dt), jig = sp.jig.to(0, dt);
    if (key === 'hop' || key === 'sit') sp.sway.v -= acc * 0.012;
    const sway = clamp(sp.sway.to(0, dt), -0.22, 0.22);
    const bank = sp.bank.to(clamp(-yawRate * 0.045 * Math.min(1, spd / 3), -0.3, 0.3), dt);
    const side = clamp(yawRate * 0.05, -0.45, 0.45) * (key === 'hop' || key === 'sit' ? 1 : 0.4);

    // ---------- Kulka, salto i ustawienie kręgosłupa ----------
    this.ball = damp(this.ball, key === 'roll' ? 1 : 0, 16, dt);
    if (key === 'roll') this.rollAng += (spd * dt) / 0.42;
    else this.rollAng = damp(this.rollAng, Math.round(this.rollAng / TAU) * TAU, 12, dt);
    const flip = st.flip ? -(1 - (1 - st.flip) ** 2) * TAU : 0, ball = this.ball;
    // Oddech: po wysiłku szybszy i głębszy, we śnie powolny.
    this.effort = damp(this.effort, key === 'hop' || key === 'roll' || key === 'swim' ? 1 : 0, key === 'hop' ? 0.35 : 0.16, dt);
    this.br += dt * TAU * (A.asleep ? 0.45 : 1.05 + 1.9 * this.effort);
    const bre = Math.sin(this.br) * (A.asleep ? 0.032 : 0.013 + 0.017 * this.effort) * (key === 'sit' || key === 'crouch' ? 1 : 0.3);
    const pitch = ch.p.x + sway - dip * 0.25, f = ch.f.x - dip * 1.6, ext = ch.x.x, tw = ch.t.x, sd = ch.s.x + side;
    const sq = clamp(dip, -0.2, 0.16), sy = 1 + sq, sxz = (1 - sq * 0.55) * (1 - Math.max(0, ext) * 0.08);
    this.pivot.position.set(0, REST_Y * sy + ch.y.x + ball * 0.02 + dip * 0.35, ch.z.x);
    this.pivot.rotation.set(this.rollAng + pitch + flip, ch.w.x, ch.r.x + bank);
    this.pivot.scale.set(sxz, sy, 1 - sq * 0.4);
    this.bodyG.scale.set(1, 1 + ball * 0.04, 1 - ball * fit.ballZ);
    this.hip.rotation.set(-f * 0.36, -sd * 0.5, -tw * 0.62); this.hip.position.set(0, JOINT.HIP.y, JOINT.HIP.z - ext * 0.085);
    this.hip.scale.set(1 + bre - jig, 1 + bre * 0.6 + jig * 0.8, 1 + bre * 0.3);
    this.chest.rotation.set(f * 0.27, sd * 0.55, tw * 0.42); this.chest.position.set(0, JOINT.CHEST.y, JOINT.CHEST.z + ext * 0.07);
    this.chest.scale.set(1 + bre * 0.6, 1 + bre * 0.4, 1);

    // ---------- Głowa: trzyma poziom, choć ciało się kołysze, i pierwsza patrzy tam, dokąd idziemy ----------
    if (A.free && this.idleT > 2 && !this.act && !A.interest) {
      this.lookT -= dt;
      if (this.lookT <= 0) { this.lookTarget = Math.random() < 0.45 ? 0 : rnd(-0.6, 0.6); this.lookT = rnd(0.9, 2.8); }
    } else this.lookTarget = 0;
    const turn = clamp((st.turn || 0) * 0.55, -0.6, 0.6);
    const lookY = (st.look != null && !A.asleep ? st.look : this.lookTarget) + turn, lookP = st.look != null && !A.asleep ? -(st.lookP || 0) * 0.7 : 0;
    if (Math.abs(dvy) > 3) sp.hp.v += clamp(dvy, -14, 14) * 0.16; // kiwnięcie przy lądowaniu
    const HY = sp.hy.to(lookY + A.hy - bk * 0.5, dt) + shake * 0.12, HP = sp.hp.to(ch.hp.x + lookP + A.hp, dt), HR = sp.hr.to(-lookY * 0.22 + A.hr - bk * 0.25, dt) + shake * 0.42;
    const stab = (1 - ball) * (flip ? 0.25 : 1);
    this.headBone.quaternion.setFromAxisAngle(RIGHT, -stab * (pitch + f * 0.27)).multiply(_q.setFromEuler(_eu.set(HP + ball * fit.tuckR, HY, HR, 'YXZ')));
    this.headBone.position.set(this.neck.x, this.neck.y + ch.ny.x - ball * fit.tuckY, this.neck.z + ch.nz.x - ball * fit.tuckZ);

    // Macierze potrzebne łapom (te same policzy potem three.js przy rysowaniu).
    this.pivot.updateMatrix(); this.bodyG.updateMatrix(); this.hip.updateMatrix(); this.chest.updateMatrix(); this.headBone.updateMatrix(); this.headG.updateMatrix();
    this.MB.multiplyMatrices(this.pivot.matrix, this.bodyG.matrix); this.MH.multiplyMatrices(this.MB, this.hip.matrix); this.MC.multiplyMatrices(this.MB, this.chest.matrix);
    this.MX.multiplyMatrices(this.MC, this.headBone.matrix).multiply(this.headG.matrix);
    this.qP.copy(this.pivot.quaternion);

    // ---------- Łapy ----------
    this.push = Math.max(0, this.push - dt);
    for (const L of this.legs) this._leg(L, dt, key, st, A, a, bk);

    this._face(dt, st, key, A, lookY - HY);
    this._loose(dt, key, mode, A, h, a, gSpread, gPitch, shake, cut);
  };

  // ---------- Co królik robi z nudów ----------
  // Zwraca opis chwili: czy śpi, czy coś go ciekawi i jak trzyma głowę (hp, hy, hr).
  const ACT = { wash: 3.7, scratch: 2.1, sniff: 2.6, stretch: 2.0 };
  R._idle = function (dt, st, key) {
    const A = (this.A ||= {}), sp = this.sp, t = this.t, still = key === 'sit' && st.mode === 'idle';
    if (still) this.idleT += dt;
    else { if (['sleep', 'yawn', 'wash'].includes(this._shown)) this._applyExpr(this.base); this.idleT = 0; this.act = null; }
    A.free = still && !st.noIdle;
    A.asleep = A.free && this.idleT > 18;
    A.interest = A.free && !A.asleep && st.look != null && this.idleT > 0.4;
    // Po wyjściu z wody albo po drapaniu: porządne otrzepanie się.
    if (key === 'swim') this.wet = true;
    if (this.wet && still && this.idleT > 0.25) { this.wet = false; this.shakeT = 0.62; if (this.onShake) this.onShake(); }
    if (A.free && !A.interest && !A.asleep) {
      if (!this.act && this.idleT > 2.2) {
        this.actTimer -= dt;
        if (this.idleT > 13 && this.idleT < 14) this._act('stretch');
        else if (this.actTimer <= 0) { let n; do n = G.u.pick(['wash', 'sniff', 'scratch', 'wash', 'sniff']); while (n === this.lastAct); this._act(n); }
      }
    } else this.act = null;
    if (this.act) {
      this.actT += dt;
      if (this.actT > this.actDur) { if (this.act === 'scratch') this.shakeT = 0.62; this.act = null; }
    }
    const act = this.act;
    // Miny: mycie z zamkniętymi oczami, ziewnięcie przy przeciąganiu, sen.
    const mina = A.asleep ? 'sleep' : act === 'wash' && this.actT > 0.9 ? 'wash' : act === 'stretch' && this.actT > 0.7 && this.actT < 1.75 ? 'yawn' : null;
    if (mina && this._shown !== mina && this.exprT <= 0) { if (mina === 'sleep') this.flopSide = Math.random() < 0.5 ? -1 : 1; this._applyExpr(mina); }
    else if (!mina && ['sleep', 'yawn', 'wash'].includes(this._shown)) this._applyExpr(this.base);
    if (A.asleep && this.onZzz && Math.floor(t * 0.7) !== Math.floor((t - dt) * 0.7)) this.onZzz();
    // Wagi póz (sprężyny): słupek, mycie, drapanie, węszenie, przeciąganie, „chlebek”, leżenie na boku.
    const up = A.interest && this.idleT > 1 && this.idleT % 9 < 6;
    A.up = sat(sp.up.to(up ? 1 : 0, dt)); A.wash = sat(sp.wash.to(act === 'wash' ? 1 : 0, dt)); A.scr = sat(sp.scr.to(act === 'scratch' ? 1 : 0, dt));
    A.sniff = sat(sp.sniff.to(act === 'sniff' ? 1 : 0, dt)); A.str = sat(sp.str.to(act === 'stretch' && this.actT < 1.7 ? 1 : 0, dt));
    A.loaf = sat(sp.loaf.to(A.free && !act && !A.interest && !A.asleep && this.idleT > 8 ? 1 : 0, dt, key === 'sit' ? 5 : 14));
    A.flop = clamp(sp.flop.to(A.asleep ? 1 : 0, dt, A.asleep ? 7.5 : 15, A.asleep ? 0.42 : 0.8), 0, 1.15);
    // Głowa w tych pozach.
    A.hy = 0; A.hr = 0; A.hp = 0;
    if (st.mode === 'sad') A.hp += 0.24;
    if (A.wash > 0.01) {
      const q = this.actT, wipe = q > 1 ? ((q - 1) / 0.66) % 1 : -1;
      A.hp += A.wash * (wipe < 0 ? 0.3 + Math.sin(t * 21) * 0.05 : 0.16 + 0.42 * Math.sin(sat((wipe - 0.3) / 0.6) * PI)); A.hy += A.wash * Math.sin(q * 2.1) * 0.12;
    }
    if (A.scr > 0.01) { A.hr += A.scr * 0.42 * this.scrSide; A.hy += A.scr * 0.3 * this.scrSide; A.hp += A.scr * (0.12 + Math.sin(t * 52) * 0.02); }
    if (A.sniff > 0.01) { A.hp += A.sniff * (0.6 + Math.sin(t * 5.2) * 0.07); A.hy += A.sniff * Math.sin(this.actT * 2.6) * 0.32; }
    if (A.str > 0.01) A.hp -= A.str * 0.3;
    if (A.loaf > 0.01) A.hp += A.loaf * 0.05;
    if (A.flop > 0.01) A.hp += A.flop * 0.12;
    return A;
  };
  R._act = function (n) { this.act = this.lastAct = n; this.actT = 0; this.actDur = ACT[n]; this.actTimer = rnd(1.6, 4.5); this.scrSide = Math.random() < 0.5 ? -1 : 1; };
  R._sitPose = function (Q, A, mode) {
    Q.f = 0.08; Q.p = 0;
    if (mode === 'sad') { Q.f = 0.42; Q.y = -0.02; Q.p = 0.05; }
    const { up, wash, scr, sniff, str, loaf, flop } = A;
    Q.p += -0.95 * up - 0.44 * wash - 0.14 * scr + 0.17 * sniff + 0.2 * str;
    Q.y += 0.15 * up + 0.06 * wash + 0.01 * scr - 0.025 * sniff - 0.01 * str - 0.045 * loaf - 0.05 * flop;
    Q.z += -0.05 * up - 0.03 * wash + 0.05 * sniff - 0.03 * str;
    Q.f += -0.3 * up + 0.2 * wash + 0.1 * scr - 0.1 * sniff - 0.75 * str + 0.12 * loaf - 0.45 * flop;
    Q.x += 0.35 * up + 0.35 * sniff + 1.0 * str - 0.15 * loaf + 0.5 * flop;
    Q.nz += 0.16 * up + 0.05 * wash + 0.05 * sniff + 0.04 * str; Q.ny += -0.05 * up - 0.07 * sniff - 0.02 * loaf;
    Q.r += 0.16 * scr * -this.scrSide + 1.3 * flop * this.flopSide;
    Q.t += 0.1 * scr * this.scrSide;
  };

  // ---------- Jedna łapa: dokąd sięga w tej chwili ----------
  R._leg = function (L, dt, key, st, A, a, bk) {
    const h = this.h, hind = L.hind, s = L.s, T = _t, t = this.t, rise = Math.max(0, a), fall = Math.max(0, -a);
    let tag = 'lock', al = 0, g = 0, w = 34, mom = 0, body = false; // body: cel podany w układzie ciała

    if (key === 'hop') {
      const dur = hind ? at(HOFF, h.k) : at(FOFF, h.k) - at(FON, h.k);
      if (L.on) {
        const over = h.P >= L.landed + dur && !(h.end && h.endP - h.P < 0.42), twist = Math.abs(wrap(L.wy - F.yaw)) > 0.95;
        if (over || twist) { L.on = false; L.l0.copy(L.p); L.a0 = L.alS || 0; L.ph0 = h.P; this._next(L); }
      } else if (h.P >= L.next) { this._plant(L); L.landed = L.next; }
      if (L.on) { toLocal(L.w, T); const q = (h.P - L.landed) / dur; al = hind ? ss(0.45, 1.05, q) * lerp(0.5, 1.0, h.k) : ss(0.6, 1.05, q) * 0.7; }
      else { this._fly(L); tag = 'fly'; T.set(_o[1], _o[2], _o[3]); al = _o[4]; }
    } else if (key === 'sit' || key === 'crouch') {
      const busy = A.flop > 0.25 || (hind ? s === this.scrSide && A.scr > 0.3 : A.wash > 0.3 || A.up > 0.4);
      if (busy) { tag = this._pose(L, T, A); al = _o[4]; g = _o[0]; w = tag === 'scr' ? 26 : 15; mom = 0.4; L.on = false; L.st = 0; body = tag !== 'head' && tag !== 'scr'; }
      else {
        // Łapy stoją. Gdy ciało się obróci albo odsunie, przestępują: przednie na zmianę, tylne razem, małym podskokiem.
        const x = L.rest.x, z = L.rest.z + (hind ? 0 : A.str * 0.2 - A.loaf * 0.09 + (key === 'crouch' ? 0.03 : 0));
        if (L.on) {
          toLocal(L.w, T);
          const off = Math.hypot(T.x - x, T.z - z), other = this.legs[(hind ? 2 : 0) + (s < 0 ? 1 : 0)];
          if (!L.st && (hind || !other.st) && (off > (hind ? 0.1 : 0.07) || Math.abs(wrap(L.wy - F.yaw)) > 0.45)) { L.st = 1e-4; L.sd = hind ? 0.17 : 0.13; L.l0.copy(L.p); L.a0 = L.al; if (hind) this.sp.dip.v += 0.35; }
        } else if (!L.st) { L.st = 1e-4; L.sd = 0.15; L.l0.copy(L.p); L.a0 = L.al; }
        if (L.st > 0) {
          L.on = false; tag = 'step'; L.st += dt / L.sd;
          const u = sat(L.st), e = u * u * (3 - 2 * u);
          T.set(lerp(L.l0.x, x, e), lerp(L.l0.y, L.rest.y, e) + Math.sin(u * PI) * 0.05, lerp(L.l0.z, z, e)); al = lerp(L.a0, 0, e) + Math.sin(u * PI) * 0.35;
          if (u >= 1) { L.on = true; L.st = 0; T.set(x, L.rest.y, z); toWorld(T, L.w); L.wy = F.yaw; tag = 'lock'; al = 0; }
        }
      }
    } else {
      // W powietrzu, w wodzie i w kulce łapy trzymają się ciała.
      L.st = 0; body = true; g = 1; mom = 0.4; w = 17; tag = key;
      if (key === 'air') {
        if (hind && this.push > 0 && a > 0 && L.tag !== 'air') {
          // Wybicie: stopa zostaje na ziemi, aż noga całkiem się wyprostuje.
          if (!L.on) { L.on = true; T.set(L.rest.x, L.rest.y, -0.2); toWorld(T, L.w); L.w.y -= Math.max(0, st.vy || 0) * dt; L.wy = F.yaw; }
          toLocal(L.w, T);
          _v.set(s * HIND.joint.x, HIND.joint.y, HIND.joint.z).applyMatrix4(this.MH);
          if (_v.distanceTo(T) < 0.8) { tag = 'push'; body = false; g = 0; al = 0.5; w = 40; mom = 0; }
        }
        if (tag === 'air') {
          L.on = false;
          // W górę: tylne nogi wyprostowane w linii ciała, przednie przy piersi; u szczytu podkulone; w dół: przednie sięgają ziemi.
          const q = Math.max(rise, fall), up = rise > 0, far = sat((st.speed || 0) / 5);
          if (hind) { T.set(s * (0.2 + 0.02 * fall), lerp(-0.37, up ? lerp(-0.64, -0.45, far) : -0.44, q), lerp(-0.2, up ? lerp(-0.74, -0.9, far) : -0.14, q)); al = lerp(0.9, up ? lerp(2.25, 2.6, far) : 0.35, q); w = 21; }
          else { T.set(s * 0.125, lerp(-0.27, up ? -0.24 : -0.47, q), lerp(0.38, up ? 0.3 : 0.36, q)); al = lerp(0.9, up ? 1.7 : 0.2, q); }
          if (Math.abs(bk) > 0.01) { if (hind) { T.x += bk * 0.16; T.y += Math.abs(bk) * 0.16; T.z -= Math.abs(bk) * 0.22; al += Math.abs(bk) * 0.7; } else T.x += bk * 0.05; }
          if (fall > 0.95) T.z += Math.sin(t * 16 + s * 1.5) * 0.05; // długi lot w dół: przebieranie łapkami
        }
      } else if (key === 'glide') {
        const sw = Math.sin(this.gph * TAU - 1.1);
        if (hind) { T.set(s * 0.19, -0.36 + sw * 0.05, -0.62 - sw * 0.03 + Math.sin(t * 3 + s) * 0.02); al = 2.15 + sw * 0.2; } else { T.set(s * 0.15, -0.27 + sw * 0.04, 0.4); al = 1.0 + sw * 0.2; }
      } else if (key === 'swim') {
        const q = t * (6 + Math.min(4, (st.speed || 0) * 1.4)) + (s > 0 ? PI : 0) + (hind ? 1.2 : 0);
        if (hind) { T.set(s * 0.22, -0.42 + Math.sin(q) * 0.08, -0.36 + Math.cos(q) * 0.17); al = 1.6 + Math.sin(q + 0.8) * 0.6; } else { T.set(s * 0.15, -0.3 + Math.sin(q) * 0.1, 0.3 + Math.cos(q) * 0.13); al = 0.9 + Math.sin(q + 0.8) * 0.6; }
      } else { if (hind) { T.set(s * 0.17, -0.2, 0.08); al = 0.1; } else { T.set(s * 0.1, -0.16, 0.2); al = 1.4; } }
      if (tag !== 'push') L.on = false;
    }
    if (body) T.applyMatrix4(this.MB);
    // Nic nie wchodzi pod ziemię (także tuż przed lądowaniem).
    const floor = L.rest.y - (st.height || (key === 'air' || key === 'glide' ? 9 : 0)) / F.S;
    if (key !== 'swim' && key !== 'roll' && tag !== 'push') T.y = Math.max(T.y, floor);
    const cut = tag !== L.tag; L.tag = tag;
    L.p.set(L.ch[0].set(T.x, dt, cut, w, mom), L.ch[1].set(T.y, dt, cut, w, mom), L.ch[2].set(T.z, dt, cut, w, mom));
    L.al = L.ch[3].set(al, dt, cut, w, mom);
    L.g = damp(L.g, g, 22, dt);
    L.yaw = L.on ? wrap(L.wy - F.yaw) : damp(L.yaw, 0, 20, dt);
    solve(this, L, 1 - this.ball * 0.4);
    if (L.on) L.ch[3].x = L.alS; // pięta uniesiona przy odbiciu: stąd zaczyna się lot stopy
  };
  // Lot łapy podczas kicania: tylne wyciągają się za ciałem i podwijają pod brzuch, przednie chowają się i sięgają do przodu.
  R._fly = function (L) {
    const h = this.h, k = h.k, s = L.s, l = L.l0, py = this.pivot.position.y, u = sat((h.P - L.ph0) / Math.max(0.05, L.next - L.ph0)), T = (L.next - L.ph0) / h.rate, zl = this._landZ(L), xl = this._landX(L);
    knot(0, 0, l.x, l.y, l.z, L.a0);
    if (L.hind) {
      knot(1, 0.3, s * 0.2, Math.max(0.1, py - lerp(0.33, 0.4, k)), lerp(-0.42, -0.9, k), lerp(1.3, 2.5, k));
      knot(2, 0.66, s * 0.225, Math.max(0.1, py - lerp(0.33, 0.29, k)), lerp(-0.2, -0.26, k), lerp(0.8, 1.15, k));
      knot(3, 0.9, xl, 0.085, zl + 0.05, 0.08);
      knot(4, 1, xl, L.rest.y, zl, 0);
    } else {
      knot(1, 0.24, s * 0.12, Math.max(0.1, py - lerp(0.32, 0.26, k)), lerp(0.1, -0.02, k), lerp(1.0, 1.5, k));
      knot(2, 0.56, s * 0.12, Math.max(0.12, py - lerp(0.3, 0.22, k)), lerp(0.24, 0.34, k), lerp(0.7, 0.95, k));
      knot(3, 0.84, xl, Math.max(0.1, py - lerp(0.36, 0.37, k)), zl + 0.05, 0.25);
      knot(4, 1, xl, L.rest.y, zl, 0);
    }
    fly(u, (-h.v * T) * 0.9, _o);
  };
  // Łapy zajęte czymś innym niż stanie: mycie, drapanie, słupek, sen. Zwraca nazwę pozy; _o[4] = pochylenie, _o[0] = czy obraca się z ciałem.
  R._pose = function (L, T, A) {
    const s = L.s, t = this.t; _o[0] = 1;
    if (A.flop > 0.25) {
      // Na boku: łapy wyciągnięte, we śnie czasem drgnie któraś z nich.
      const tw = Math.sin(t * 0.9 + s * 2 + (L.hind ? 1 : 0)) > 0.93 ? Math.sin(t * 34) * 0.02 : 0;
      if (L.hind) { T.set(s * 0.19, -0.42 + tw, -0.5); _o[4] = 1.7; } else { T.set(s * 0.14, -0.37 + tw, 0.38); _o[4] = 1.1; }
      return 'flop';
    }
    if (L.hind) {
      // Drapanie za uchem: stopa pracuje tuż przy policzku.
      T.set(s * 0.36, 0.0 + Math.sin(t * 52) * 0.055, -0.03 + Math.cos(t * 52) * 0.03).applyMatrix4(this.MX); _o[4] = -0.95; return 'scr';
    }
    if (A.wash > 0.3) {
      // Najpierw lizanie łapek przy pyszczku, potem pociągnięcia od skroni po nosek.
      const q = this.actT, c = q > 1 ? ((q - 1) / 0.66) % 1 : -1, ph = t * 21 + (s > 0 ? PI : 0);
      if (c < 0) T.set(s * 0.055, -0.215 + Math.sin(ph) * 0.018, 0.315);
      else if (c < 0.3) { const e = ss(0, 0.3, c); T.set(s * lerp(0.055, 0.25, e), lerp(-0.215, 0.1, e), lerp(0.315, 0.2, e)); }
      else { const e = ss(0.3, 0.92, c); T.set(s * lerp(0.25, 0.055, e), lerp(0.1, -0.215, e), lerp(0.2, 0.315, e) + Math.sin(e * PI) * 0.085); }
      T.applyMatrix4(this.MX); _o[4] = -1.2; return 'head';
    }
    // Słupek: łapki zwisają przy piersi.
    T.set(s * 0.115, -0.2 + Math.sin(t * 2.3 + s) * 0.006, 0.36); _o[4] = 1.75; return 'up';
  };

  // ---------- Pyszczek: powieki, spojrzenie, nosek, żuchwa i język ----------
  R._face = function (dt, st, key, A, eye) {
    const E = G.Rabbit.EXPR[this._shown] || G.Rabbit.EXPR.smile, sp = this.sp, Y = G.bunnyGeo.EYE.shut, t = this.t;
    // Mrugnięcie: powieka opada szybko, a podnosi się wolniej; co jakiś czas dwa razy z rzędu.
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blinkP = 1e-4; this.blinkT = Math.random() < 0.15 ? 0.32 : rnd(2.6, 6.5); }
    let b = 0;
    if (this.blinkP > 0) { this.blinkP += dt; const q = this.blinkP; b = q < 0.075 ? ss(0, 0.075, q) : q < 0.105 ? 1 : 1 - ss(0.105, 0.3, q); if (q > 0.3) this.blinkP = 0; }
    // Rozluźniony królik przymyka oczy, a przy drapaniu mruży je z przyjemności.
    const w = this._shown === 'sleep' ? 5 : 15, up = sp.lidU.to(Math.max(E.up, 0.62 * A.loaf + 0.5 * A.scr), dt, w), lo = sp.lidL.to(Math.max(E.lo, 0.16 * A.loaf + 0.3 * A.scr), dt, w);
    const cu = clamp(lerp(up, 1, b), -0.2, 1), cl = clamp(lerp(lo, 1, b), -0.15, 1);
    const Yu = Y[0] * (1 + 0.15 * Math.max(0, cu) ** 3); // zamknięta górna powieka zachodzi odrobinę na dolną
    for (const e of this.eyes) { e.u1.rotation.x = Yu * cu * 0.5; e.u2.rotation.x = Yu * cu; e.l1.rotation.x = Y[1] * cl * 0.5; e.l2.rotation.x = Y[1] * cl; }
    this.faceM.uniforms.uLids.value.set(cu, cl, cu, cl);
    // Oczy wyprzedzają ruch głowy, a w spoczynku czasem zerkają na boki.
    this.glanceT -= dt;
    if (this.glanceT <= 0) { this.glanceT = rnd(0.8, 3); this.glance = Math.random() < 0.5 ? 0 : rnd(-0.35, 0.35); }
    this.eyeLook.x = damp(this.eyeLook.x, clamp(eye * 0.9 + (key === 'sit' ? this.glance : 0), -0.6, 0.6), 18, dt);
    this.faceM.uniforms.uLook.value.copy(this.eyeLook);
    // Królik prawie zawsze porusza noskiem: spokojnie seriami, przy czymś ciekawym szybko i bez przerwy. Razem z noskiem drgają wąsy.
    const busy = A.interest || A.sniff > 0.4;
    this.noseTimer -= dt;
    if (this.noseTimer <= 0) { this.noseBurst = busy ? 1 : rnd(0.5, 1.4); this.noseTimer = this.noseBurst + (busy ? 0 : rnd(0.3, 1.6)); }
    this.noseBurst = Math.max(0, this.noseBurst - dt);
    this.noseA = damp(this.noseA || 0, this.noseBurst > 0 && !A.asleep ? 1 : 0, 9, dt);
    const tw = (0.5 - 0.5 * Math.cos(t * TAU * (busy ? 6 : 4.2))) * this.noseA, n0 = this.nose0;
    this.nose.position.set(n0.x, n0.y + 0.0075 * tw, n0.z - 0.002 * tw); this.nose.scale.set(1 + 0.09 * tw, 1 - 0.05 * tw, 1); this.nose.rotation.x = -0.1 * tw;
    for (let i = 0; i < 2; i++) this.pads[i].rotation.set(-0.05 * tw, 0, (i ? 1 : -1) * 0.07 * tw);
    // Żuchwa: ziewnięcie, zdziwienie, lizanie łapek. Język wysuwa się tylko wtedy, gdy jest potrzebny.
    const lick = A.wash > 0.6 && this.actT < 0.95 ? 0.5 + 0.5 * Math.sin(t * 21) : 0, jaw = sp.jaw.to(Math.max(E.jaw, lick ? 0.12 + 0.12 * lick : 0), dt);
    // Żuchwa opada razem z bródką, a dno ust cofa się w głąb.
    const op = Math.max(0, jaw), m0 = this.maw0; this.jaw.rotation.x = 0.42 * op; this.maw.position.set(m0.x, m0.y - 0.04 * op, m0.z - 0.075 * Math.min(1, op * 1.6));
    const tg = sp.tongue.to(lick ? 0.55 + 0.45 * lick : E.jaw > 0.6 ? 0.7 : E.jaw > 0.25 ? 0.5 : 0, dt);
    this.tongue.scale.set(1, 1, 1).multiplyScalar(tg > 0.03 ? 1 : 1e-3); this.tongue.position.z = this.tongue0 + 0.12 * (tg - 0.55); this.tongue.rotation.x = -0.25 * tg;
  };
  // ---------- To, co zwisa i powiewa: uszy, ogon, futro ----------
  R._loose = function (dt, key, mode, A, h, a, gSpread, gPitch, shake, cut) {
    const K = this.kin, sp = this.sp, fit = this.fit, S = F.S, glide = key === 'glide', t = this.t;
    // Przyspieszenie głowy w układzie królika: to ono odchyla uszy.
    toWorld(_v.setFromMatrixPosition(this.MX), _v); _v.divideScalar(S);
    let ax = 0, ay = 0, az = 0;
    if (K.hn > 0 && !cut) {
      const vx = clamp((_v.x - K.hp.x / S) / dt, -30, 30), vy = clamp((_v.y - K.hp.y / S) / dt, -30, 30), vz = clamp((_v.z - K.hp.z / S) / dt, -30, 30);
      if (K.hn > 1) { const x = (vx - K.hv.x) / dt, z = (vz - K.hv.z) / dt; ay = clamp((vy - K.hv.y) / dt, -700, 700); ax = clamp(x * F.c - z * F.s, -400, 400); az = clamp(x * F.s + z * F.c, -400, 400); }
      K.hv.set(vx, vy, vz);
    }
    K.hp.copy(_v).multiplyScalar(S); K.hn++;
    // Futro kładzie się przeciwnie do ruchu (także przy każdym kicu) i sprężyście wraca.
    toWorld(_v.setFromMatrixPosition(this.MB), _v);
    const fl = (n, k) => { const v = K.hn > 1 && !cut ? clamp((_v[k] - K.bp[k]) / dt, -14, 14) : 0; return sp[n].to(-v * 0.075, dt); };
    this.furM.uniforms.uBend.value.set(fl('lx', 'x'), fl('ly', 'y'), fl('lz', 'z')).clampLength(0, 1.1);
    K.bp.copy(_v);

    // Uszy: poza zależna od ruchu, reszta to bezwładność.
    let ex = fit.earX, ez = fit.earZ, tx = 0.08, tz = 0;
    const rise = Math.max(0, a), fall = Math.max(0, -a);
    if (key === 'hop') { ex = lerp(-0.18, -0.52, h.k); ez = 0.22; tx = -0.1; }
    else if (key === 'air') { ex = -0.35 - 0.4 * rise + 0.35 * fall; ez = 0.2 + 0.22 * fall; tx = -0.25 * rise + 0.3 * fall; }
    else if (glide) { ex = gPitch; ez = gSpread; tx = 0.12; }
    else if (key === 'crouch') { ex = -1.0; ez = 0.5; tx = 0.15; }
    else if (key === 'roll') { ex = -1.4; ez = 0.06; tx = 0; }
    else if (key === 'swim') { ex = -0.3; ez = 0.42; }
    else {
      if (mode === 'sad') { ex = -0.75; ez = 0.95; tx = 0.25; tz = 0.3; }
      if (A.interest) ex = 0.02;
      ex = lerp(ex, 0.04, A.up); ez = lerp(ez, 0.14, A.up);
      ex = lerp(ex, -0.85, A.wash); ez = lerp(ez, 0.45, A.wash);
      ex = lerp(ex, -0.55, Math.max(A.loaf, A.str)); ez = lerp(ez, 0.2, A.loaf);
      ex = lerp(ex, -0.95, A.flop); ez = lerp(ez, 0.75, A.flop); tx = lerp(tx, 0.4, A.flop); tz = lerp(tz, 0.25, A.flop);
    }
    const earS = sp.ear.to(glide ? fit.earGlide : 1, dt), listen = (A.free || mode === 'sad') && !A.asleep && !this.act, c = glide ? 0 : 0.8;
    for (const e of this.ears) {
      // Nasłuchiwanie: każde ucho obraca się osobno, a coś ciekawego ściąga oba w swoją stronę.
      if (A.interest) e.yawT = clamp(sp.hy.x * 0.4, -0.5, 0.5);
      else if (listen) {
        e.yawTimer -= dt;
        if (e.yawTimer <= 0) { e.yawT = Math.random() < 0.35 ? 0 : rnd(-0.75, 0.75); e.yawTimer = rnd(1.1, 3.6); if (Math.random() < 0.5) e.X.v += rnd(-4, 4); }
      } else e.yawT = 0;
      const X = e.X.x, Z = e.Z.x;
      e.X.v += c * dt * (-az * Math.cos(X) + ay * Math.sin(X));
      e.Z.v += c * dt * (-ax * e.s * Math.cos(Z) + ay * Math.sin(Z) * 0.7) + shake * e.s * dt * 260;
      const zz = A.scr > 0.01 && e.s === this.scrSide ? lerp(ez, 0.95, A.scr) : ez;
      e.X.to(ex, dt, glide ? 30 : 13, glide ? 0.45 : 0.33); e.Z.to(zz, dt, glide ? 30 : 13, glide ? 0.45 : 0.36); e.Y.to(e.yawT, dt);
      e.pv.rotation.set(clamp(e.X.x, -1.7, 1.2), e.Y.x, -e.s * clamp(e.Z.x, -0.25, 2.3), 'XZY');
      e.pv.scale.set(1 + (earS - 1) * 0.9, earS, 1 + (earS - 1) * 0.35).multiplyScalar(fit.earK);
      // Koniuszek goni nasadę z opóźnieniem i lekko ją „przestrzeliwuje”.
      e.TX.to(tx - e.X.v * 0.06, dt); e.TZ.to(tz - e.Z.v * 0.06, dt);
      e.b1.rotation.set(clamp(e.TX.x, -1, 1), 0, -e.s * clamp(e.TZ.x, -0.9, 0.9));
    }
    // Ogonek: przy odbiciu podnosi się i błyska bielą, w spoczynku czasem drgnie.
    const ph = h.P - Math.floor(h.P), flick = Math.sin(t * 0.7) > 0.97 ? Math.sin(t * 30) * 0.2 : 0;
    sp.tail.v += clamp(ay, -160, 160) * dt * 0.1;
    this.tail.rotation.x = sp.tail.to(key === 'hop' ? (ph > 0.12 && ph < 0.6 ? 0.45 : 0) : key === 'air' ? 0.35 : 0, dt) + (key === 'sit' && !A.asleep ? flick : 0);
    this.tail.scale.setScalar(1 - this.ball * 0.5);
  };

  return { JOINT, makeLegs };
})();
