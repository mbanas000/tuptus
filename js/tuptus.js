'use strict';
// Umaszczenie królików. Tuptuś: złoty środek między prawdziwym królikiem ze zdjęć a bohaterem filmu animowanego. Piaskowozłote
// czoło i grzbiet, kremowobiałe boki i pierś, dymna maska wokół aksamitnego noska z nozdrzami w kształt „V”, mały uśmiech,
// duże, ciepłe oczy schowane w futrze i prawdziwe powieki, krótkie popielate uszy z długim, rozczochranym włosem i grafitowym
// wnętrzem, beżowe łapki z białymi palcami. Bez poduszeczek: króliki mają spód łap porośnięty futrem.
// Przyjaciele to jego mali kuzyni: ta sama budowa i takie samo futro, ale każdy ma własne barwy i dziecięce proporcje.

// Barwy [kolor, mnożnik]; mnożnik przyciemnia jasne futro, żeby w pełnym słońcu nie wypalało się na biel i zachowało rysunek włosów.
// chest: pierś i palce, base: boki, light: policzki i podbrzusze, mid: bok głowy, warm: czoło i łaty, back: grzbiet, leg: łapy,
// ear/edge/in1/in2: ucho, jego brzeg i wnętrze, smoke/mask: maska na pyszczku, pad: nosek, lip: włoski na wargach i bródce,
// rim: nagi brzeg powiek, iris/iris2: tęczówka i jej prześwit pod światło; ui: barwy ikonki w liczniku.
G.COATS = {
  tuptus: {
    chest: [0xf5f1ec, 0.78], base: [0xede5d9, 0.74], light: [0xdcd2c5, 0.72], mid: [0xbdae9b, 0.74], warm: [0xc0aa8d, 0.74], back: [0xc0a380, 0.76], leg: [0xa48663, 0.86],
    ear: [0x8b8791, 0.86], edge: [0xb9b5bd, 0.84], in1: [0x4f4648, 0.8], in2: [0x25232a], smoke: [0x6b625c, 0.8], mask: [0x413a3a, 0.95], pad: [0x4e4145, 0.88], lip: [0xb3a79c, 0.8],
    rim: 0xc9aa9d, iris: [0x1a1311], iris2: [0x543a2a],
  },
  // Pusia: biała jak puch, z liliowopopielatymi uszkami i leciutką maską.
  pusia: {
    kid: true, chest: [0xf7f4f2, 0.8], base: [0xf1edec, 0.78], light: [0xefeaea, 0.78], mid: [0xeae4e6, 0.77], warm: [0xe6e0e4, 0.77], back: [0xdcd6de, 0.77], leg: [0xcfc8d3, 0.8],
    ear: [0x9f9bb0, 0.84], edge: [0xd5d1de, 0.84], in1: [0x8d7580, 0.84], in2: [0x5d5165, 0.9], smoke: [0xc6bdca, 0.82], mask: [0xa195a6, 0.84], pad: [0xd59aa2, 0.86], lip: [0xefe9ec, 0.8],
    rim: 0xe9bfbf, iris: [0x1d3a63], iris2: [0x7fb2ea], ui: ['#f6f3f3', '#aca7bc', '#7d6a78', '#c9c1cd'],
  },
  // Bąbel: niebieskoszary jak burzowa chmurka, z białą piersią.
  babel: {
    kid: true, chest: [0xf1eff3, 0.8], base: [0xb4b3c4, 0.76], light: [0xd9d7e2, 0.76], mid: [0xa09fb4, 0.78], warm: [0x908fa8, 0.8], back: [0x807f9a, 0.82], leg: [0x8f8ea6, 0.84],
    ear: [0x6d6c86, 0.86], edge: [0xa8a7bd, 0.84], in1: [0x4a4558, 0.86], in2: [0x24222f], smoke: [0x68677f, 0.84], mask: [0x3a394a], pad: [0x4c4555, 0.9], lip: [0xc3c1cf, 0.8],
    rim: 0xcdb9c2, iris: [0x1a2224], iris2: [0x5d7f88], ui: ['#a5a4b8', '#6d6c86', '#35313f', '#4c4a5e'],
  },
  // Fasolka: morelowokremowa, z rudawymi uszkami i jaśniutkim brzuszkiem.
  fasolka: {
    kid: true, chest: [0xfaf3ec, 0.8], base: [0xf3e2d2, 0.76], light: [0xf5e8db, 0.76], mid: [0xecccb0, 0.77], warm: [0xe2b896, 0.79], back: [0xd9ab85, 0.8], leg: [0xe2bd9e, 0.8],
    ear: [0xc98f6c, 0.84], edge: [0xefd2ba, 0.82], in1: [0xa9696a, 0.84], in2: [0x74434a, 0.92], smoke: [0xcba284, 0.82], mask: [0xa67a62, 0.86], pad: [0xc07f78, 0.88], lip: [0xf3dfce, 0.8],
    rim: 0xe6b8a8, iris: [0x2b1a10], iris2: [0x9a6a3e], ui: ['#ecc7a6', '#cd9672', '#8c5256', '#a96f58'],
  },
  // Ciapek: biały w kasztanowe łaty, z białą strzałką na nosie.
  ciapek: {
    kid: true, chest: [0xf8f4ec, 0.8], base: [0xf3ede2, 0.77], light: [0xf5efe5, 0.77], mid: [0xf0e8dc, 0.77], warm: [0xefe6d9, 0.77], back: [0xf0e8dc, 0.77], leg: [0xf1e9de, 0.78],
    ear: [0x7d5941, 0.86], edge: [0xb18c70, 0.84], in1: [0x5f4238, 0.86], in2: [0x32221e], smoke: [0xefe6dc, 0.78], mask: [0xdcc9ba, 0.78], pad: [0xb47d74, 0.88], lip: [0xf6f0e8, 0.8],
    rim: 0xdfb3a2, iris: [0x2a1a0e], iris2: [0xa87a3a], ui: ['#f4eee4', '#7d5941', '#3f2b25', '#e7dacb'],
    // Łaty: [x, y, z, promień] w przestrzeni ciała; na głowie wokół oczu i pod uszami.
    spots: [[0x84593c, 0.84], [0.27, 0.36, 0.22, 0.2], [-0.27, 0.36, 0.22, 0.2], [0.17, 0.5, 0.08, 0.13], [-0.17, 0.5, 0.08, 0.13], [0.3, 0.12, -0.36, 0.23], [-0.05, 0.36, -0.3, 0.19], [-0.36, 0.05, -0.12, 0.17], [-0.24, -0.02, -0.5, 0.15], [0.36, -0.08, 0.02, 0.1]],
  },
};

// Kształt bryły jest w bunnymesh.js, a ruch w hop.js. Tu: oczy, pyszczek, uszy, ogonek, łapy i kolor każdego włosa.
G.sculptBunny = (rb, { K, V, grp, bHead, onSurf, BG, scarf }, coat) => {
  const S = G.GEO, kid = !!coat.kid, BALL = (far) => (far ? S.sphereLow : S.sphereFur), sm = G.terrain.smooth, lerp = G.u.lerp, H = BG.HEAD, OFF = V(0, 0.42, 0);
  const c = new THREE.Color(), c2 = new THREE.Color(), p = V(), q = V(), t = V();
  const C = ([hex, k = 1]) => new THREE.Color(hex).multiplyScalar(k), P = {};
  for (const n of ['chest', 'base', 'light', 'mid', 'warm', 'back', 'leg', 'ear', 'edge', 'in1', 'in2', 'smoke', 'mask', 'pad', 'lip']) P[n] = C(coat[n]);
  const spots = coat.spots && coat.spots.slice(1), spotC = spots && C(coat.spots[0]), HOLE = C([0x0b0707]), GUM = C([0x2a1113]);
  const spotted = () => { if (spots) { let k = 0; const w = Math.sin(p.x * 23 + p.z * 11) * 0.012 + Math.sin(p.y * 29 - p.z * 17) * 0.012; for (const o of spots) k = Math.max(k, sm(o[3] + 0.012, o[3] - 0.022, Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]) + w)); c.lerp(spotC, k); } return c; };
  const N = BG.NOSE, O = N.clone().add(V(0, 0.014, -0.03)), EY = BG.EYE, at = (w, node) => node.position.copy(w).sub(BG.NECK);

  // ---------- Miejsca na głowie ----------
  const dHead = BG.head, dTorso = BG.torso; // odległości od powierzchni głowy i tułowia
  // Miejsce względem bliższego oka: X do przodu (w stronę noska), Y w górę, r: odległość od osi oka.
  const E = { e: null, X: 9, Y: 9, r: 9 }, eyeAt = () => { const e = (E.e = BG.eyes[p.x < 0 ? 0 : 1]); t.copy(p).sub(e.p); E.X = -e.s * t.dot(e.x); E.Y = t.dot(e.y); E.r = Math.hypot(E.X, E.Y); if (t.dot(e.n) < -0.09) E.X = E.Y = E.r = 9; return E; };
  // Zacienienie zagłębień (pod brwią, przy nosku, w rozciętej wardze) prosto z kształtu głowy.
  const cave = (n) => { let o = 0; for (const h of [0.02, 0.045, 0.08]) o += Math.max(0, 1 - dHead(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h) / h); return 1 - 0.17 * o; };
  // Pod szalikiem futro jest przygniecione: 0 pod samą pętlą, 1 z dala od niej.
  const flat = () => {
    if (!scarf) return 1;
    const y = p.y - scarf.y, z = p.z - scarf.z, c = Math.cos(scarf.tilt), s = Math.sin(scarf.tilt);
    return sm(0.055, 0.12, Math.hypot(Math.hypot(p.x / scarf.wide, y * c + z * s) - scarf.R, z * c - y * s));
  };

  // ---------- Futro głowy ----------
  // Miękkie, malarskie plamy barw według zdjęć: złote czoło, beżowe boki, dymna maska wokół noska i jasne poduszki warg.
  const eyeW = EY.w * EY.R, eyeT = (EY.up + EY.y0) * EY.R; // połowa szerokości oka i jego górny brzeg
  // Nosek: zaokrąglony trójkąt między nozdrzami; wynik ujemny w środku.
  const nosePad = (x, dy) => Math.max(x - 0.012 - 0.042 * sm(-0.036, 0.01, dy), dy - 0.024 + x * x * 7, -0.036 - dy);
  const headCol = () => {
    const x = Math.abs(p.x), y = p.y - H.y, z = p.z - H.z, dy = p.y - N.y, front = sm(0.13, 0.18, z);
    c.copy(P.warm).lerp(P.back, sm(0.1, 0.24, y)).lerp(P.mid, sm(0.07, -0.07, y));
    c.lerp(P.light, 0.75 * sm(-0.06, -0.17, y) * sm(0.05, 0.13, x));  // jasne bokobrody
    c.lerp(P.base, 0.95 * sm(0.0, -0.17, z) * sm(0.2, 0.08, y) + 0.8 * sm(-0.14, -0.26, z) * sm(0.08, 0.2, y)); // kark i tył policzków
    c.lerp(P.base, 0.55 * sm(0.1, -0.02, dTorso(p.x, p.y, p.z)) * sm(0.16, 0.02, y));
    spotted();
    // Maska wspina się po grzbiecie nosa wyżej, niż schodzi na boki.
    const md = Math.hypot(p.x * 0.95, dy * (dy > 0 ? 0.62 : 1.1), (p.z - N.z) * 0.7);
    c.lerp(P.smoke, 0.94 * sm(0.225, 0.085, md)).lerp(P.mask, 0.85 * sm(0.125, 0.04, md));
    // Pod futerkiem brwi kryje się cień, który od tylnego kącika oka biegnie krótką kreską w stronę ucha.
    const { X, Y } = eyeAt(), k = Math.min(1, Math.max(0, (-X - eyeW) / 0.055)), line = Math.hypot(Y - eyeT * 0.55 - k * 0.012, Math.max(0, -X - eyeW - 0.05, X + eyeW - 0.006));
    c.lerp(spots ? spotC : P.mask, 0.6 * sm(0.024, 0.004, line) * (1 - 0.8 * k));
    const rear = sm(EY.out, eyeW + 0.01, Math.hypot(X, Y)) * sm(0.0, -0.045, X); c.lerp(P.mid, 0.5 * rear).multiplyScalar((1 - 0.1 * rear) * (1 - 0.06 * sm(EY.out, eyeW, Math.hypot(X, Y)))); // skóra przy oku ma krótki włos i łapie dużo słońca
    // Wargi, linia uśmiechu, nosek i wnętrze nozdrzy.
    const ns = BG.nostril(p.x, p.y, p.z), lip = sm(-0.034, -0.058, dy) * sm(0.13, 0.06, x) * sm(-0.14, -0.115, dy) * front;
    c.lerp(P.lip, 0.55 * lip).lerp(P.mask, 0.85 * sm(0.013, 0.002, BG.crease(p.x, p.y, p.z)) * front).lerp(P.lip, 0.5 * sm(-0.105, -0.13, dy) * sm(0.09, 0.04, x) * front);
    return c.lerp(P.pad, sm(0.009, -0.003, nosePad(x, dy)) * front).lerp(P.mask, 0.8 * sm(0.018, 0.006, ns) * front).lerp(HOLE, sm(0.005, -0.002, ns)).lerp(HOLE, 0.8 * sm(0.0035, 0.0005, BG.lips(p.x, p.y, p.z)));
  };
  // Długość włosów: aksamit na nosie i czole, puch na policzkach i karku.
  const headLen = () => {
    const x = Math.abs(p.x), y = p.y - H.y, z = p.z - H.z, dy = p.y - N.y, r = p.distanceTo(O), front = sm(0.13, 0.18, z);
    const fluff = 0.036 + 0.036 * sm(0.05, -0.1, y) * sm(0.08, 0.19, x) + 0.034 * sm(-0.09, -0.19, y) + 0.055 * sm(0.06, -0.08, z) * sm(0.14, 0.0, y) + 0.016 * sm(-0.06, -0.2, z);
    let l = lerp(0.012 + 0.02 * sm(0.04, 0.17, r) + 0.026 * sm(0.09, 0.2, r) * sm(0.04, -0.08, y), fluff, sm(0.15, 0.31, r));
    // Przy samym oku włosy są króciutkie, tylko brew jest trochę dłuższa.
    const { X, Y, r: er } = eyeAt();
    l = lerp(lerp(0.0135, 0.024, sm(0.2 * eyeT, 0.7 * eyeT, Y) * sm(0.035, -0.015, X)), l, sm(eyeW + 0.006, EY.out, er));
    // Wargi mają krótkie włoski, a nosek, nozdrza i linia ust prawie żadnych.
    l = lerp(l, 0.008 + 0.016 * sm(0.01, 0.07, x), sm(-0.03, -0.055, dy) * sm(0.11, 0.06, x) * front);
    l = lerp(l, 0.0035, sm(0.01, 0.0, nosePad(x, dy)) * front) * (0.25 + 0.75 * sm(0.003, 0.014, BG.crease(p.x, p.y, p.z)));
    return Math.min(0.13, l) * sm(0.0, 0.007, BG.nostril(p.x, p.y, p.z)) * sm(0.0, 0.004, BG.lips(p.x, p.y, p.z));
  };
  // Jak bardzo włosy leżą na skórze (0,5 = zwykłe futro głowy, 1 = długie, gładkie pasma).
  const headLay = () => { const r = p.distanceTo(O); return 0.5 + 0.5 * Math.max(0.3 * sm(0.34, 0.1, r), 0.5 * sm(0.07, 0.16, r) * sm(0.33, 0.19, r) * sm(0.05, -0.06, p.y - H.y)); };
  // Włosy rozchodzą się promieniście od noska; na wargach opadają na boki, pod okiem odchodzą od niego, a brew kładzie się do tyłu i zachodzi na powiekę.
  const headComb = () => {
    const { e, X, Y, r } = eyeAt(), near = sm(EY.out * 0.95, eyeW + 0.008, r), brow = sm(0.1 * eyeT, 0.7 * eyeT, Y) * sm(0.05, 0.0, X);
    const part = sm(-0.03, -0.06, p.y - N.y) * sm(0.12, 0.05, Math.abs(p.x)) * sm(0.12, 0.17, p.z - H.z);
    t.copy(p).sub(O).add(q.set(0, 0.012, 0)).normalize().add(q.set(Math.sign(p.x) * 0.5 * part, -0.12, -0.12)).normalize();
    if (near > 0) t.lerp(q.copy(e.x).multiplyScalar(-e.s * lerp(X / r, -0.75, brow)).addScaledVector(e.y, lerp(Y / r, -0.38, brow)).addScaledVector(e.n, 0.3).normalize(), 0.85 * near);
    return t;
  };

  // ---------- Oczy: gałka w głębi, nieruchoma oprawa, dwie powieki i ich miękki brzeg ----------
  const headAo = (w, n) => (1 - 0.3 * sm(0.0, -0.95, n.y)) * (0.78 + 0.22 * sm(-0.02, 0.13, dTorso(p.x, p.y, p.z))) * (0.76 + 0.24 * sm(0.04, 0.2, w.y)) * cave(n);
  rb.eyes = BG.eyes.map((e) => {
    const g = grp(bHead); at(e.c, g); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(e.x, e.y, e.n));
    const u1 = grp(g), u2 = grp(g), l1 = grp(g), l2 = grp(g), RIM = new THREE.Color(coat.rim), IN = C([0x291816]);
    // Siatka powiek powstaje w pozie półprzymkniętej, więc i kości muszą w niej stać.
    for (const [q, a, b] of [[EY.shut[0], u1, u2], [EY.shut[1], l1, l2]]) { a.rotation.x = q * BG.HALF * 0.5; b.rotation.x = q * BG.HALF; }
    K.part('face', g, BG.ball, { col: 0x000000, eye: 0.72 / EY.w }, 0, 0, 0, EY.R);
    // Oprawa ma dokładnie ten sam kolor, długość i kierunek włosów co głowa obok niej.
    K.part('fur', g, (far) => BG.orbits(far)[e.s < 0 ? 0 : 1], {
      bones: [g, u1, l1], head: (i, w) => { p.copy(w).sub(OFF); return headLay(); },
      col: (i, w) => { p.copy(w).sub(OFF); return headCol(); },
      len: (i, w, n, A) => { p.copy(w).sub(OFF); const s = A.edge.getX(i); return s > 0.99 || s < 0 ? 0 : headLen() * lerp(lerp(0.4, 1, sm(0.0, 0.035, eyeAt().Y)), 1, sm(0, 0.2, s)); },
      ao: (i, w, n, A) => { p.copy(w).sub(OFF); return headAo(w, n) * (0.88 + 0.12 * sm(0, 0.3, A.edge.getX(i))); },
      comb: (i, w) => { p.copy(w).sub(OFF); return headComb(); },
    }, 0, 0, 0, EY.R);
    for (const [k, a, b] of [[0, u1, u2], [1, l1, l2]]) {
      // Powieki mają włos tej samej długości i koloru co futro za fałdką, więc zamknięte oko w nim ginie. Górną przykrywa brew,
      // a włosy dolnej spływają na policzek.
      K.part('fur', g, (far) => BG.lids(far)[k], {
        bones: [g, a, b], head: () => 0.5,
        col: (i, w, n, A) => { p.copy(w).sub(OFF); const { X, Y, r } = eyeAt(), d = Math.max(0, EY.out - r) / Math.max(r, 0.01); p.addScaledVector(e.x, -e.s * X * d).addScaledVector(e.y, Y * d); return headCol().lerp(RIM, 0.4 * sm(0.14, 0.04, A.lid.getX(i))); },
        len: (i, w, n, A) => 0.002 + 0.017 * sm(0.08, 0.25, A.lid.getX(i)), ao: () => (k ? 1 : 0.95),
        comb: (i, w) => {
          if (!k) return t.copy(e.y).multiplyScalar(-0.6).addScaledVector(e.x, e.s * 0.6).addScaledVector(e.n, 0.35);
          p.copy(w).sub(OFF); const { X, Y } = eyeAt(), r = Math.max(E.r, 0.02);
          return t.copy(e.x).multiplyScalar(-e.s * X / r * 0.7).addScaledVector(e.y, Math.min(-0.5, Y / r)).addScaledVector(e.n, 0.2);
        },
      }, 0, 0, 0, EY.R);
      K.part('face', g, (far) => BG.rims(far)[k], { bones: [g, a, b], rough: 0.45, col: (i, w, n, A) => c.copy(RIM).lerp(IN, Math.max(0.85 * A.wet.getX(i), lerp(0.6, k ? 0.1 : 0.95, A.mid.getX(i)))) }, 0, 0, 0, EY.R);
    }
    return { g, s: e.s, u1, u2, l1, l2 };
  });

  // ---------- Pyszczek: kość noska, żuchwa z językiem, zęby i wąsy ----------
  rb.nose = grp(bHead); at(N, rb.nose);
  rb.jaw = grp(bHead); at(BG.JAW, rb.jaw);
  // Kieszeń pyszczka za linią warg: jej dno (maw) cofa się, gdy żuchwa opada.
  rb.maw = grp(bHead); at(BG.MAW, rb.maw);
  const J = BG.JAW;
  K.part('face', rb.bodyG, BG.bag, { bones: [bHead, rb.jaw, rb.maw], rough: 0.5, only: 'near', col: (i, w, n, A) => c.copy(GUM).lerp(HOLE, sm(0.1, 0.8, A.deep.getX(i))) });
  rb.tongue = grp(rb.jaw, 0, H.y - 0.187 - J.y, H.z + 0.14 - J.z);
  K.part('face', rb.tongue, S.sphereMid, { col: 0x9c5458, rough: 0.45, only: 'near' }, 0, 0, 0.03, 0.026, 0.008, 0.055);
  for (const s of [-1, 1]) K.part('face', bHead, new ADDONS.RoundedBoxGeometry(0.0115, 0.034, 0.007, 2, 0.003), { col: 0xf1e8d2, rough: 0.3, only: 'near' }, s * 0.0064, H.y - 0.186 - BG.NECK.y, H.z + 0.208 - BG.NECK.z, 1, 1, 1, 0.12, 0, 0);
  // Wąsy wyrastają rzędami z poduszek po bokach noska; razem z nimi drgają. Kilka długich włosów jest też nad oczami.
  rb.pads = [-1, 1].map((s) => { const g = grp(bHead); at(V(s * 0.1, H.y - 0.112, H.z + 0.258), g); return g; });
  const hair = (L, bend, r) => { const g = new THREE.CylinderGeometry(0.00025, r, L, 4, 7), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i) + L / 2; a.setXYZ(i, a.getX(i), y, a.getZ(i) - y * y * bend); } g.computeVertexNormals(); return g; };
  const long = [hair(0.36, 0.9, 0.0017), hair(0.27, 1.1, 0.0015), hair(0.19, 1.3, 0.0013)];
  for (const [i, s] of [[0, -1], [1, 1]]) {
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const k = (a * 5 + b * 3) % 7;
      K.part('face', rb.pads[i], long[(a + b) % 3], { col: k === 2 ? 0x6b6063 : 0xf6f1ea, rough: 0.55, only: 'near' }, s * (0.012 + b * 0.017), 0.012 - a * 0.021 - b * 0.004, -0.004 - b * 0.02, 1, 0.8 + k * 0.05, 1, 0.42 - b * 0.16 - a * 0.05, s * 0.15, -s * (1.7 + a * 0.15 + (k - 3) * 0.035));
    }
    for (let b = 0; b < 3; b++) K.part('face', rb.eyes[i].g, long[1], { col: 0xf6f1ea, rough: 0.55, only: 'near' }, s * (b * 0.026 - 0.02), eyeT + 0.032 - b * 0.004, EY.R + 0.004, 0.7, 0.5 + (b % 2) * 0.16, 0.7, 0.7, 0, -s * (0.2 + b * 0.32));
  }

  // ---------- Futro tułowia ----------
  const torsoCol = () => {
    const x = Math.abs(p.x), y = p.y, z = p.z;
    c.copy(P.base).lerp(P.chest, sm(0.0, 0.2, z) * sm(0.24, -0.02, y));  // biała pierś
    // Barwny grzbiet wzdłuż kręgosłupa i łaty na łopatkach i zadku.
    const wob = Math.sin(z * 13 + 1.7) * 0.03 + Math.sin(x * 17 - z * 9) * 0.03;
    c.lerp(P.back, 0.95 * sm(0.06 + wob, 0.28 + wob, y) * sm(0.4, 0.14, x));
    const patch = Math.exp(-(((x - 0.3) / 0.13) ** 2 + ((y - 0.13) / 0.12) ** 2 + ((z + 0.4) / 0.14) ** 2)) + 0.8 * Math.exp(-(((x - 0.3) / 0.1) ** 2 + ((y - 0.12) / 0.1) ** 2 + ((z + 0.02) / 0.1) ** 2));
    c.lerp(P.warm, 0.65 * Math.min(1, patch));
    c.lerp(P.light, 0.35 * sm(-0.12, -0.3, y));
    spotted();
    // Przy głowie barwa płynnie przechodzi w kolor policzków i karku (tak samo głowa jaśnieje przy tułowiu).
    return c.lerp(P.mid, 0.45 * sm(0.13, -0.02, dHead(p.x, p.y, p.z)) * sm(-0.12, 0.06, y) * sm(0.32, 0.16, z));
  };
  const torsoLen = () => 0.062 + 0.036 * sm(0.02, 0.24, p.z) * sm(0.24, 0.02, p.y) + 0.012 * sm(-0.1, -0.35, p.z) - 0.03 * sm(-0.12, -0.28, p.y);

  // Włosy schowane wewnątrz sąsiedniej bryły skracamy do zera; tam, gdzie głowa opiera się na piersi i karku, jest cień.
  K.part('fur', rb.bodyG, BG.trunk, {
    bones: [rb.hip, rb.chest, bHead],
    col: (i, w) => { p.copy(w).sub(OFF); return torsoCol(); },
    len: (i, w) => { p.copy(w).sub(OFF); return flat() * torsoLen() * sm(-0.14, -0.06, dHead(p.x, p.y, p.z)); },
    ao: (i, w, n) => { p.copy(w).sub(OFF); return (1 - 0.3 * sm(0.0, -0.95, n.y)) * (0.78 + 0.22 * sm(-0.02, 0.13, dHead(p.x, p.y, p.z))) * (0.76 + 0.24 * sm(0.04, 0.2, w.y)); },
    // Na piersi włos zwisa, na grzbiecie leży do tyłu.
    comb: (i, w) => { p.copy(w).sub(OFF); return t.set(0, lerp(-0.35, -1, sm(0.0, 0.22, p.z)), lerp(-0.9, 0.05, sm(0.0, 0.22, p.z))); },
  });
  K.part('fur', rb.bodyG, BG.pate, {
    bones: [bHead, rb.nose, rb.jaw],
    head: (i, w) => { p.copy(w).sub(OFF); return headLay(); },
    col: (i, w) => { p.copy(w).sub(OFF); return headCol(); },
    len: (i, w) => { p.copy(w).sub(OFF); return flat() * headLen() * sm(0.62, 0.76, BG.away(p.x, p.y, p.z)) * sm(-0.14, -0.06, dTorso(p.x, p.y, p.z)); },
    ao: (i, w, n) => { p.copy(w).sub(OFF); return headAo(w, n) * (0.2 + 0.8 * sm(0.0, 0.016, BG.nostril(p.x, p.y, p.z))) * (0.35 + 0.65 * sm(-0.002, 0.012, BG.crease(p.x, p.y, p.z))); },
    comb: (i, w) => { p.copy(w).sub(OFF); return headComb(); },
  });

  // ---------- Uszy: krótkie, szerokie, z długim włosem na brzegach ----------
  rb.ears = [-1, 1].map((s) => {
    const es = onSurf(V(s * 0.37, 1, -0.18)), pv = grp(bHead);
    pv.position.copy(es.p).addScaledVector(es.n, -0.045);
    const b0 = grp(pv), b1 = grp(b0, 0, BG.EAR.mid, 0), by = pv.position.y + BG.NECK.y + 0.42, bx = pv.position.x;
    const up = (w) => (w.y - by) / BG.EAR.len; // 0 nasada … 1 czubek
    K.part('fur', b0, BG.ear, {
      bones: [b0, b1],
      len: (i, w, n, A) => lerp(0.046 + 0.052 * A.edge.getX(i), 0.012, A.inner.getX(i)),
      ao: (i, w, n, A) => 1 - 0.5 * A.inner.getX(i) * sm(0.75, 0.05, up(w)),
      comb: (i, w, n, A) => t.set(Math.sign(w.x - bx) * (0.15 + 0.5 * A.edge.getX(i)), 1, -0.15),
      col: (i, w, n, A) => {
        const h = up(w), k = Math.abs(w.x - bx) / 0.1;
        c.copy(P.ear).lerp(P.edge, 0.7 * A.edge.getX(i)).lerp(spots ? spotC : P.warm, 0.75 * sm(0.24, 0.02, h));
        c2.copy(P.in1).lerp(P.in2, Math.max(sm(0.45, 0.85, h), sm(0.35, 0.8, k)));
        return c.lerp(c2, A.inner.getX(i));
      },
    });
    // Puchata nasada.
    K.part('fur', pv, BALL, { col: (i, w) => c.copy(spots ? spotC : P.back).lerp(P.ear, 0.45 * sm(0.0, 0.08, w.y - by)), len: (i, w) => 0.042 * sm(0.02, 0.055, w.y - by), comb: () => t.set(s * 0.2, 1, -0.2) }, 0, 0.02, 0, 0.084, 0.058, 0.062);
    return { s, pv, b0, b1 };
  });

  // ---------- Ogonek: puszek z ciemniejszym wierzchem ----------
  const ts = BG.surfT(V(0, 0, -0.1), V(0, 0.2, -1));
  rb.tail = grp(rb.hip);
  rb.tail.position.copy(ts.p).addScaledVector(ts.n, 0.02).sub(rb.hip.position);
  // Dwie zachodzące na siebie kulki: nasada i zadarty do góry koniuszek.
  const tailCol = (i, w, n) => c.copy(P.chest).lerp(spots ? spotC : P.ear, 0.6 * sm(0.3, 1, n.y + Math.sin(w.x * 90) * 0.12));
  K.part('fur', rb.tail, BALL, { col: tailCol, len: 0.1, comb: () => t.set(0, 0.45, -0.75) }, 0, 0.0, -0.005, 0.092, 0.095, 0.085);
  K.part('fur', rb.tail, BALL, { col: tailCol, len: 0.11, comb: () => t.set(0, 0.9, -0.4) }, 0, 0.065, -0.045, 0.062, 0.075, 0.06);

  // ---------- Łapy: grube, z białymi palcami; części wiszą na kościach z hop.js ----------
  const legAo = (i, w) => 0.6 + 0.4 * sm(0.3, 0.1, w.y), down = () => t.set(0, -1, 0.05), fwd = () => t.set(0, -0.25, 1);
  const soft = (l) => (i, w, n) => l * (0.1 + 0.9 * sm(-0.95, -0.35, n.y));
  for (const L of rb.legs) {
    const s = L.s, toe = (z, y, n) => { for (const k of [-1.5, -0.5, 0.5, 1.5]) K.part('fur', L.c, S.sphereToe, { col: P.chest, len: soft(0.017), comb: fwd }, k * n, y, z - Math.abs(k) * 0.013, 0.023, 0.028, 0.031); };
    if (L.hind) {
      // Udo: okrągły bok zadka; podudzie; długa stopa, którą królik się odbija.
      K.part('fur', L.a, BALL, { col: (i, w) => { p.copy(w).sub(OFF); c.copy(P.base).lerp(P.warm, 0.6 * sm(0.26, 0.44, w.y)).lerp(P.leg, 0.55 * sm(0.24, 0.12, w.y)); return spotted(); }, len: 0.056, ao: (i, w) => 0.84 + 0.16 * sm(0.3, 0.1, w.y), comb: () => t.set(0, -0.8, -0.6) }, s * 0.012, -0.1, -0.055, 0.136, 0.186, 0.172);
      K.part('fur', L.b, BG.shin, { col: (i, w) => c.copy(P.leg).lerp(P.base, 0.75 * sm(0.13, 0.24, w.y)), len: 0.034, comb: () => t.set(0, -1, -0.2) }, 0, -0.005, 0);
      K.part('fur', L.c, BALL, { col: (i, w, n, A) => c.copy(P.leg).lerp(P.chest, sm(-0.3, 0.5, A.position.getZ(i))), len: soft(0.026), comb: fwd }, 0, -0.002, 0.13, 0.084, 0.05, 0.205);
      toe(0.323, -0.011, 0.034);
    } else {
      K.part('fur', L.a, BG.arm, { col: () => c.copy(P.light), len: (i, w) => 0.05 * sm(0.36, 0.28, w.y), ao: legAo, comb: down }); // góra ramienia tonie w futrze piersi
      K.part('fur', L.b, BG.fore, { col: (i, w) => c.copy(P.leg).lerp(P.light, sm(0.17, 0.3, w.y)), len: 0.042, ao: legAo, comb: down });
      K.part('fur', L.c, BALL, { col: (i, w, n, A) => c.copy(P.leg).lerp(P.chest, sm(0.05, 0.6, A.position.getZ(i))), len: soft(0.026), ao: legAo, comb: fwd }, 0, 0.004, 0.025, 0.084, 0.058, 0.11);
      toe(0.12, -0.01, 0.032);
    }
  }

  // Miary, z których korzysta ruch: jak stoją uszy i jak bardzo rosną w skrzydła, ile zwija się ciało w kulce.
  // Maluchy mają większą główkę (head) i trochę krótsze uszy (earK).
  rb.fit = { earGlide: 1.9, earX: -0.14, earZ: 0.3, earK: kid ? 0.92 : 1, head: kid ? 1.1 : 1, tipA: 0.24, tipB: 0.08, ballZ: 0.06, tuckY: 0.1, tuckZ: 0.1, tuckR: 0.5 };
  return { eyeN: BG.eyes[1].n, iris: C(coat.iris), iris2: C(coat.iris2), fur: { tuft: 12.5, dens: 104, nose: O.clone().add(OFF), eye: BG.eyes[1].c.clone().add(OFF) } };
};
