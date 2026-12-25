'use strict';
// „Rzeźbienie” królików: miękka suma elipsoid, jak wygładzone palcem łączenia plasteliny. Z tej samej funkcji
// odległości liczymy też, gdzie osadzić oczy i uszy. Wymiary w przestrzeni „pivota” królika.
// Kształt według zdjęć prawdziwego Tuptusia: szeroka głowa z puchatymi policzkami i krótkim pyszczkiem, zwarty tułów
// z wysokim grzbietem, krótkie uszy. Przyjaciele mają tę samą budowę, tylko inne umaszczenie i dziecięce proporcje.
G.bunnyGeo = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Przybliżona odległość od elipsoidy (Inigo Quilez) i miękkie minimum.
  function sdE(px, py, pz, cx, cy, cz, rx, ry, rz) {
    const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
    const k0 = Math.sqrt(x * x + y * y + z * z);
    const k1 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2);
    return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  }
  function smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }
  // Kształt z listy elipsoid [x, y, z, rx, ry, rz, k]; k = szerokość wygładzenia łączenia z poprzednimi.
  const field = (list) => (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < list.length; i++) {
      const e = list[i], s = sdE(x, y, z, e[0], e[1], e[2], e[3], e[4], e[5]);
      d = i ? smin(d, s, e[6]) : s;
    }
    return d;
  };

  // Wycięcia: rowki i dołki [ax, ay, az, bx, by, bz, ra, rb, k] między punktami a i b, o promieniu od ra do rb.
  function sdGroove(x, y, z, c) {
    const dx = c[3] - c[0], dy = c[4] - c[1], dz = c[5] - c[2], l = dx * dx + dy * dy + dz * dz;
    const t = l ? Math.min(1, Math.max(0, ((x - c[0]) * dx + (y - c[1]) * dy + (z - c[2]) * dz) / l)) : 0;
    return Math.hypot(x - c[0] - dx * t, y - c[1] - dy * t, z - c[2] - dz * t) - (c[6] + (c[7] - c[6]) * t);
  }
  const carve = (sdf, cuts) => (x, y, z) => { let d = sdf(x, y, z); if (d < 0.05) for (const c of cuts) d = -smin(-d, sdGroove(x, y, z, c), c[8]); return d; };

  // Punkt powierzchni na promieniu z wnętrza bryły (from) w kierunku dir; normal = gradient.
  const surfOf = (sdf) => (from, dir, outP = V(), outN = V()) => {
    const d = dir.clone().normalize(), p = V();
    let a = 0, b = 0.02;
    while (b < 2.5) {
      p.copy(from).addScaledVector(d, b);
      const s = sdf(p.x, p.y, p.z);
      if (s > 0) break;
      a = b; b += Math.max(0.012, -s * 0.6);
    }
    for (let i = 0; i < 16; i++) {
      const m = (a + b) / 2;
      p.copy(from).addScaledVector(d, m);
      if (sdf(p.x, p.y, p.z) > 0) b = m; else a = m;
    }
    outP.copy(from).addScaledVector(d, (a + b) / 2);
    const e = 0.002, q = outP;
    outN.set(
      sdf(q.x + e, q.y, q.z) - sdf(q.x - e, q.y, q.z),
      sdf(q.x, q.y + e, q.z) - sdf(q.x, q.y - e, q.z),
      sdf(q.x, q.y, q.z + e) - sdf(q.x, q.y, q.z - e)).normalize();
    return { p: outP, n: outN };
  };

  // Pierścienie siatki liczone kątem od bieguna: near z nich równo w kącie a (tam są szczegóły), reszta coraz rzadziej.
  function rings(n, near, a) {
    const r = [0], m = n - near, s0 = a / near;
    for (let i = 1; i <= near; i++) r.push(s0 * i);
    let lo = 1, hi = 3;
    const sum = (g) => { let t = 0, s = s0; for (let i = 0; i < m; i++) { s *= g; t += s; } return t; };
    for (let i = 0; i < 40; i++) { const g = (lo + hi) / 2; if (sum(g) > Math.PI - a) hi = g; else lo = g; }
    for (let i = 0, s = s0; i < m; i++) { s *= lo; r.push(r[r.length - 1] + s); }
    r[n] = Math.PI;
    return r;
  }
  const even = (n) => Array.from({ length: n + 1 }, (_, i) => (i / n) * Math.PI);
  // Siatka bryły: promienie z punktu C aż do powierzchni. pole: kierunek bieguna, wokół którego siatka jest najgęstsza.
  // Normalne prosto z funkcji kształtu: gładkie mimo rzadkiej siatki.
  function hull(sdf, C, nu, ring, pole = V(0, 0, 1)) {
    const nv = ring.length - 1, surf = surfOf(sdf), P = pole.clone().normalize(), X = V(0, 1, 0).cross(P).normalize(), Y = P.clone().cross(X);
    const pos = [], nrm = [], idx = [], dir = V(), out = V(), n = V();
    const add = (th, ph) => {
      const s = Math.sin(th);
      dir.copy(P).multiplyScalar(Math.cos(th)).addScaledVector(X, s * Math.cos(ph)).addScaledVector(Y, s * Math.sin(ph));
      surf(C, dir, out, n); pos.push(out.x, out.y, out.z); nrm.push(n.x, n.y, n.z);
    };
    add(0, 0);
    for (let i = 1; i < nv; i++) for (let j = 0; j < nu; j++) add(ring[i], (j / nu) * Math.PI * 2);
    add(Math.PI, 0);
    const at = (i, j) => 1 + (i - 1) * nu + (j % nu), last = 1 + (nv - 1) * nu;
    for (let j = 0; j < nu; j++) {
      idx.push(0, at(1, j), at(1, j + 1));
      for (let i = 1; i < nv - 1; i++) idx.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1));
      idx.push(last, at(nv - 1, j + 1), at(nv - 1, j));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    return g;
  }
  // Zagęszczanie siatki przy drobnych szczegółach: krawędzie dłuższe niż want(x, y, z) dzielimy na pół, a nowe punkty kładziemy
  // na powierzchni. Sąsiednie trójkąty dzielą się zgodnie, więc nie powstają szczeliny.
  function refine(g, sdf, want, passes) {
    const pos = Array.from(g.attributes.position.array), nrm = Array.from(g.attributes.normal.array), e = 0.0015, q = V(), n = V();
    const grad = () => n.set(sdf(q.x + e, q.y, q.z) - sdf(q.x - e, q.y, q.z), sdf(q.x, q.y + e, q.z) - sdf(q.x, q.y - e, q.z), sdf(q.x, q.y, q.z + e) - sdf(q.x, q.y, q.z - e)).normalize();
    let idx = Array.from(g.index.array);
    for (let k = 0; k < passes; k++) {
      const mids = new Map(), out = [];
      const mid = (a, b) => {
        const key = a < b ? a * 65536 + b : b * 65536 + a; let m = mids.get(key); if (m !== undefined) return m;
        const A = a * 3, B = b * 3; q.set((pos[A] + pos[B]) / 2, (pos[A + 1] + pos[B + 1]) / 2, (pos[A + 2] + pos[B + 2]) / 2); m = -1;
        if (Math.hypot(pos[A] - pos[B], pos[A + 1] - pos[B + 1], pos[A + 2] - pos[B + 2]) > want(q.x, q.y, q.z)) {
          for (let i = 0; i < 4; i++) { grad(); q.addScaledVector(n, -sdf(q.x, q.y, q.z)); }
          grad(); m = pos.length / 3; pos.push(q.x, q.y, q.z); nrm.push(n.x, n.y, n.z);
        }
        mids.set(key, m); return m;
      };
      for (let i = 0; i < idx.length; i += 3) {
        let a = idx[i], b = idx[i + 1], c = idx[i + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a);
        const cut = (x >= 0) + (y >= 0) + (z >= 0);
        if (cut === 0) out.push(a, b, c);
        else if (cut === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z);
        else if (cut === 1) { while (x < 0) [a, b, c, x, y, z] = [b, c, a, y, z, x]; out.push(a, x, c, x, b, c); }
        else { while (z >= 0) [a, b, c, x, y, z] = [b, c, a, y, z, x]; out.push(x, b, y, a, x, y, a, y, c); }
      }
      idx = out;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    return g;
  }
  // Wagi czterech kości w każdym punkcie. Na tułowiu: 0 = zadek, 1 = klatka piersiowa, 2 = głowa; tułów zgina się miękko jak kręgosłup.
  function weigh(g, fn) {
    const pos = g.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si.set([0, 1, 2, 3], i * 4); sw.set(fn(pos.getX(i), pos.getY(i), pos.getZ(i), i), i * 4); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return g;
  }
  // Kończyna od stawu w dół (−Y): zwężający się walec z okrągłymi końcami. r0, r1: promień u góry i na dole, L: długość.
  function limb(r0, r1, L, sz = 1, seg = 10) {
    const pts = [], N = 3, at = (x, y) => pts.push(new THREE.Vector2(x, y)), cos = (i) => (i === N ? 0 : Math.cos((i / N) * Math.PI / 2)), sin = (i) => Math.sin((i / N) * Math.PI / 2);
    for (let i = N; i >= 0; i--) at(cos(i) * r1, -L - sin(i) * r1);
    for (let i = 1; i < 3; i++) { const t = i / 3; at(r1 + (r0 - r1) * smooth(0, 1, t), -L * (1 - t)); }
    for (let i = 0; i <= N; i++) at(cos(i) * r0, sin(i) * r0);
    let g = new THREE.LatheGeometry(pts, seg);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = ADDONS.mergeVertices(g, 1e-4);
    g.scale(1, 1, sz); g.computeVertexNormals();
    return g;
  }

  // Ucho: spłaszczona elipsoida z wklęsłą „miseczką” z przodu i grubszym brzegiem; dwie kości: nasada i koniuszek.
  // inner: 1 we wnętrzu miseczki, edge: 1 na samym brzegu (tam rosną najdłuższe włosy).
  // W, L, T: połowa szerokości, długości i grubości; prof(t): szerokość wzdłuż ucha; b0, b1: gdzie zgina się koniuszek.
  function earGeo({ W, L, T, prof, cup, b0, b1, nu = 16, nv = 20 }) {
    let g = new THREE.SphereGeometry(1, nu, nv);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = ADDONS.mergeVertices(g, 1e-4);
    const pos = g.attributes.position, n = pos.count, inner = new Float32Array(n), edge = new Float32Array(n);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i), t = (uy + 1) / 2; // t: 0 nasada … 1 koniuszek
      const y = uy * L + L - 0.02;
      let z = uz * T;
      // Miseczka: przednia ścianka cofnięta w głąb (wnętrze), brzeg zostaje gruby.
      const inside = Math.max(0, 1 - ux * ux * cup) * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.06) / 0.86)));
      if (uz > 0) z -= uz * T * 1.55 * inside;
      pos.setXYZ(i, ux * W * prof(t), y, z);
      inner[i] = uz > 0 ? smooth(0.15, 0.55, inside) : 0;
      edge[i] = Math.max(smooth(0.6, 0.97, Math.abs(ux) / Math.max(0.05, Math.sqrt(1 - uy * uy))) * smooth(0.02, 0.2, t), smooth(0.8, 0.98, t)) * smooth(0.95, 0.5, Math.abs(uz));
      const w1 = smooth(b0, b1, y);
      si.set([0, 1, 0, 0], i * 4); sw.set([1 - w1, w1, 0, 0], i * 4);
    }
    g.computeVertexNormals();
    g.setAttribute('inner', new THREE.BufferAttribute(inner, 1));
    g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return g;
  }
  // Każdy kształt liczymy raz w dwóch wersjach: dokładnej (Tuptuś z bliska) i lżejszej (z daleka i u przyjaciół).
  const once = (fn) => { const v = {}; return (far) => (v[far ? 1 : 0] ||= fn(!!far)); };

  const HEAD = V(0, 0.262, 0.225), NECK = V(0, 0.14, 0.05), h = (x, y, z, ...r) => [HEAD.x + x, HEAD.y + y, HEAD.z + z, ...r];
  const both = (x, ...r) => [h(-x, ...r), h(x, ...r)];
  // Głowa: okrągła czaszka, łagodnie opadający grzbiet nosa, bufiaste policzki i krótki, miękki pyszczek.
  const skull = field([
    h(0, 0.04, -0.03, 0.264, 0.25, 0.255), h(0, -0.015, 0.078, 0.228, 0.202, 0.197, 0.12), ...both(0.155, -0.095, 0.063, 0.17, 0.157, 0.168, 0.1),
    h(0, -0.095, 0.162, 0.188, 0.13, 0.112, 0.08), h(0, -0.015, 0.17, 0.085, 0.085, 0.09, 0.08), h(0, -0.176, 0.135, 0.128, 0.064, 0.105, 0.06),
    // Poduszki, z których rosną wąsy, nosek i dwa płatki rozciętej górnej wargi.
    ...both(0.076, -0.128, 0.205, 0.095, 0.078, 0.085, 0.055), h(0, -0.07, 0.226, 0.068, 0.046, 0.05, 0.04), ...both(0.035, -0.162, 0.213, 0.052, 0.038, 0.05, 0.04)]);

  // ---------- Oko ----------
  // Oko królika nie wystaje z głowy: gałka siedzi w głębi, w łagodnym dołku, a od góry przykrywa ją daszek brwi. Skóra wokół niej
  // (oprawa) stoi w miejscu, a powieki to dwie cienkie czasze, które ślizgają się po gałce i chowają pod oprawą.
  // R: promień gałki, w, up, lo: połowa szerokości otworu i jego wysokość w górę i w dół od kącików (y0), na kuli o promieniu 1,
  // sag: o ile opada linia zamkniętego oka, deep: jak głęboko pod skórą jest przód gałki, dent: głębokość dołka, out: zasięg oprawy,
  // tilt: przekręcenie oka.
  const EYE = { R: 0.1, w: 0.575, up: 0.575, lo: 0.6, y0: -0.008, sag: 0.13, deep: 0.007, dent: 0.007, out: 0.135, tilt: 0.17 };
  const eyes = [-1, 1].map((s) => {
    const q = surfOf(skull)(HEAD, V(s * 0.76, 0.2, 0.54)), n = q.n.clone().lerp(V(s * 0.78, 0.08, 0.6).normalize(), 0.6).normalize();
    // Oko jest lekko przekręcone: kącik od strony noska wyżej, dzięki czemu przymknięte patrzy łagodnie, a nie gniewnie.
    const y = V(0, 1, 0).addScaledVector(n, -n.y).normalize(); const x = y.clone().cross(n), k = EYE.tilt * s; x.multiplyScalar(Math.cos(k)).addScaledVector(y, -Math.sin(k)); y.copy(n).cross(x);
    return { s, p: q.p.clone(), c: q.p.clone().addScaledVector(n, -EYE.R - EYE.deep - EYE.dent), n, x, y };
  });
  // Punkt przy oku: f do przodu (w stronę noska), u w górę, v na zewnątrz głowy.
  const by = (e, f, u, v) => { const p = e.p.clone().addScaledVector(e.x, -e.s * f).addScaledVector(e.y, u).addScaledVector(e.n, v); return [p.x, p.y, p.z]; };
  const face = carve(skull, eyes.map((e) => [...by(e, 0.024, 0.004, 0.17 - EYE.dent), ...by(e, 0.0, -0.014, 0.17 - EYE.dent), 0.17, 0.17, 0.05]));
  // Odległość punktu od osi najbliższego oka w zasięgach oprawy (0 = środek oka, 1 = koniec oprawy).
  const away = (x, y, z) => { const e = eyes[x < 0 ? 0 : 1], a = x - e.p.x, b = y - e.p.y, c = z - e.p.z; if (a * e.n.x + b * e.n.y + c * e.n.z < -0.09) return 9; return Math.hypot(a * e.x.x + b * e.x.y + c * e.x.z, a * e.y.x + b * e.y.y + c * e.y.z) / EYE.out; };
  // Wysokość skóry głowy nad środkiem gałki w miejscu (X, Y) układu oka.
  const skinAt = (e, X, Y) => {
    const w = (d) => { const p = V().copy(e.c).addScaledVector(e.x, X).addScaledVector(e.y, Y).addScaledVector(e.n, d); return face(p.x, p.y, p.z); };
    let a = -0.12, b = 0.16; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (w(m) > 0) b = m; else a = m; }
    return a;
  };
  const E2 = EYE.w * EYE.w, elev = (X, Y) => Math.atan2(Y, Math.sqrt(Math.max(1e-4, 1 - X * X - Y * Y)));
  // Brzeg otwartego oka dla kąta f (0 i π to kąciki; góra jest spłaszczona) i linia, na której powieki się spotykają.
  const rim = (f) => { const c = Math.cos(f), s = Math.sin(f); return [EYE.w * c, EYE.y0 + (s > 0 ? EYE.up * Math.pow(s, 0.92) : EYE.lo * s)]; };
  const slit = (X) => EYE.y0 - EYE.sag * (1 - (X * X) / E2);
  // Punkt brzegu na kuli (c) i kierunek na zewnątrz otworu, styczny do kuli (side).
  const rimAt = (() => {
    const a = V(), b = V(), P = (f, o) => { const [X, Y] = rim(f); return o.set(X, Y, Math.sqrt(1 - X * X - Y * Y)); };
    return (f, c, side) => { P(f, c); P(f + 0.03, a).sub(P(f - 0.03, b)).normalize(); side.copy(c).cross(a).normalize(); if (side.x * c.x + side.y * (c.y - EYE.y0) < 0) side.negate(); };
  })();
  // Kąty, o które obracają się powieki przy pełnym zamknięciu, i ułamek tego kąta w miejscu f (kąciki stoją w miejscu).
  EYE.shut = [Math.PI / 2, -Math.PI / 2].map((f) => { const [X, Y] = rim(f); return elev(X, Y) - elev(X, slit(X)); });
  const turn = (f, up) => { const [X, Y] = rim(f); return Math.max(0, (elev(X, Y) - elev(X, slit(X))) / EYE.shut[up ? 0 : 1]); };
  // Trzy kości na powiekę: nieruchoma, w połowie obrotu i w pełnym obrocie. Siatkę budujemy w pozie półprzymkniętej (HALF), więc
  // w obie strony obraca się tylko trochę i nie zapada się w gałkę.
  const HALF = 0.5, spin = (v, a) => { const c = Math.cos(a), s = Math.sin(a), y = v.y * c - v.z * s; v.z = v.y * s + v.z * c; v.y = y; return v; };
  const lidW = (w) => (w < 0.5 ? [1 - 2 * w, 2 * w, 0, 0] : [0, 2 - 2 * w, 2 * w - 1, 0]);
  function skinned(pos, nrm, w, idx, extra) {
    const g = new THREE.BufferGeometry(), n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si.set([0, 1, 2, 0], i * 4); sw.set(w[i], i * 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(extra[k], 1));
    return g;
  }
  // Oprawa: pierścień skóry od brzegu otworu do futra głowy. Leży dokładnie na powierzchni głowy, więc nie widać, gdzie się zaczyna.
  // Brew i skóra pod okiem odrobinę idą za powiekami. Atrybut edge: 0 przy oku … 1 na zewnątrz.
  function orbitGeo(e, nu, nv) {
    const pos = [], w = [], idx = [], edge = [], c = V(), side = V(), d = V(), q = V(), N = V(), R = EYE.R;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
      const f = (i / nu) * Math.PI * 2, s = j < nv ? 0.965 * Math.pow(Math.max(0, j - 1) / (nv - 2), 1.35) : 1, sf = Math.sin(f), up = Math.max(0, sf);
      rimAt(f, c, side); const tp = smooth(0.1, 0.7, sf), fr = smooth(-0.3, 0.7, -e.s * Math.cos(f)), o = lerp(0.095, lerp(-0.06, 0.05, fr), tp); // od strony noska brew odsłania oko, żeby nie patrzyło spode łba
      d.copy(c).multiplyScalar(Math.cos(o)).addScaledVector(side, Math.sin(o)).multiplyScalar((j ? lerp(1.082, 1.115, tp) : 0.97) * R); // pierwszy rząd to kołnierz: zamyka szczelinę nad powieką
      const x = lerp(d.x, Math.cos(f) * EYE.out, s), y = lerp(d.y, sf * EYE.out, s);
      d.set(x, y, lerp(d.z, skinAt(e, x, y), smooth(0, lerp(lerp(0.45, 0.3, up), 0.7, smooth(0.2, 1, -e.s * Math.cos(f))), s)) - (j < nv ? 0 : 0.02)).divideScalar(R);
      const k = 0.17 * (1 - smooth(0, 0.55, s)) * Math.abs(sf); spin(d, EYE.shut[sf > 0 ? 0 : 1] * k * HALF);
      pos.push(d.x, d.y, d.z); w.push(sf > 0 ? [1 - 2 * k, 2 * k, 0, 0] : [1 - 2 * k, 0, 2 * k, 0]); edge.push(j ? s : -1);
      if (j < nv) { const a = j * nu + i, b = a + nu, m = i + 1 < nu ? 1 : 1 - nu; idx.push(a, b, a + m, a + m, b, b + m); }
    }
    const g = skinned(pos, pos.map(() => 0), w, idx, { edge });
    // Normalne bierzemy z gładkiej głowy bez dołka: futro przy oku oświetla się tak samo jak obok, a niskie słońce nie zapala ścianek dołka.
    const nr = g.attributes.normal, h = 0.002;
    for (let i = 0; i < edge.length; i++) {
      d.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); q.copy(e.c).addScaledVector(e.x, d.x * R).addScaledVector(e.y, d.y * R).addScaledVector(e.n, d.z * R);
      N.set(skull(q.x + h, q.y, q.z) - skull(q.x - h, q.y, q.z), skull(q.x, q.y + h, q.z) - skull(q.x, q.y - h, q.z), skull(q.x, q.y, q.z + h) - skull(q.x, q.y, q.z - h)).normalize();
      d.normalize().lerp(q.set(N.dot(e.x), N.dot(e.y), N.dot(e.n)), 0.7 + 0.3 * smooth(0, 0.3, edge[i])).normalize(); nr.setXYZ(i, d.x, d.y, d.z);
    }
    return g;
  }
  // Powieka: czasza tuż nad gałką, od brzegu otworu w głąb oprawy. Atrybut lid: kąt od brzegu powieki.
  function lidGeo(up, nu, nv) {
    const pos = [], nrm = [], w = [], idx = [], lid = [], c = V(), side = V(), d = V(), f0 = up ? 0 : Math.PI, A = EYE.shut[up ? 0 : 1];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const f = f0 + (i / nu) * Math.PI, q = turn(f, up), b = 0.04 + (Math.abs(A) * q + 0.3) * (j / nv);
      const r = lerp(1.045, 1.1, smooth(0.04, 0.2, b)); // skóra pod włosem leży trochę niżej niż siatka, stąd zapas nad gałką
      rimAt(f, c, side); spin(d.copy(c).multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b)), A * q * HALF);
      pos.push(d.x * r, d.y * r, d.z * r); nrm.push(d.x, d.y, d.z); w.push(lidW(q)); lid.push(b);
      if (i < nu && j < nv) { const a = j * (nu + 1) + i, k = a + nu + 1; idx.push(a, k, a + 1, a + 1, k, k + 1); }
    }
    return skinned(pos, nrm, w, idx, { lid });
  }
  // Nagi, wilgotny brzeg powieki: spłaszczony wałek. Atrybuty wet: 1 od strony gałki, mid: 1 pośrodku powieki, 0 w kącikach.
  function rimGeo(up, nu, nv, tu = 0.042, tv = 0.03) {
    const pos = [], nrm = [], w = [], idx = [], wet = [], mid = [], c = V(), side = V(), o = V(), m = V(), n = V(), f0 = up ? 0 : Math.PI, A = EYE.shut[up ? 0 : 1];
    for (let i = 0; i <= nu; i++) {
      const f = f0 + (i / nu) * Math.PI, g = turn(f, up); rimAt(f, c, side); o.copy(c).multiplyScalar(up ? 1.05 : 1.026).addScaledVector(side, tu * 0.9);
      for (let j = 0; j < nv; j++) {
        const q = (j / nv) * Math.PI * 2, u = Math.cos(q), v = Math.sin(q);
        spin(m.copy(o).addScaledVector(c, v * tv).addScaledVector(side, u * tu), A * g * HALF); spin(n.copy(c).multiplyScalar(v / tv).addScaledVector(side, u / tu).normalize(), A * g * HALF);
        pos.push(m.x, m.y, m.z); nrm.push(n.x, n.y, n.z); w.push(lidW(g)); wet.push(smooth(-0.35, -0.9, u)); mid.push(smooth(0, 0.6, Math.abs(Math.sin(f))));
        if (i < nu) { const k = i * nv, m = (j + 1) % nv; idx.push(k + j, k + nv + j, k + m, k + m, k + nv + j, k + nv + m); }
      }
    }
    return skinned(pos, nrm, w, idx, { wet, mid });
  }
  // Trójkąty mają być zwrócone zgodnie z normalnymi (powieki i brzegi lustrzanie odwracają ich kolejność).
  function facing(g) {
    const p = g.attributes.position, n = g.attributes.normal, ix = Array.from(g.index.array), A = V(), B = V(), C = V(), N = V();
    for (let i = 0; i < ix.length; i += 3) {
      A.fromBufferAttribute(p, ix[i]); B.fromBufferAttribute(p, ix[i + 1]).sub(A); C.fromBufferAttribute(p, ix[i + 2]).sub(A); N.fromBufferAttribute(n, ix[i]).add(A.fromBufferAttribute(n, ix[i + 1])).add(A.fromBufferAttribute(n, ix[i + 2]));
      if (B.cross(C).dot(N) < 0) { const x = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = x; }
    }
    g.setIndex(ix); return g;
  }
  // Pod oprawą głowa ma otwór: wierzchołki przy jego brzegu chowają się w głąb, a trójkąty ze środka wypadają.
  function socket(g) {
    const p = g.attributes.position, r = new Float32Array(p.count).fill(9), keep = [], a = g.index.array;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), k = (r[i] = away(x, p.getY(i), p.getZ(i))); if (k > 1) continue;
      const e = eyes[x < 0 ? 0 : 1], d = -0.03 * smooth(1, 0.78, k); p.setXYZ(i, x + e.n.x * d, p.getY(i) + e.n.y * d, p.getZ(i) + e.n.z * d);
    }
    for (let i = 0; i < a.length; i += 3) if (r[a[i]] > 0.76 || r[a[i + 1]] > 0.76 || r[a[i + 2]] > 0.76) keep.push(a[i], a[i + 1], a[i + 2]);
    g.setIndex(keep); return g;
  }
  // Przednia część gałki z lekko wypukłą rogówką (promień 1).
  function ballGeo(nu, nv) {
    const pos = [0, 0, 1.02], idx = [];
    for (let i = 1; i <= nv; i++) for (let j = 0; j < nu; j++) {
      const th = (i / nv) * 1.25, q = (j / nu) * Math.PI * 2, r = 1 + 0.02 * Math.exp(-((th / 0.62) ** 2));
      pos.push(Math.sin(th) * Math.cos(q) * r, Math.sin(th) * Math.sin(q) * r, Math.cos(th) * r);
      const a = 1 + (i - 2) * nu, b = a + nu, m = (j + 1) % nu;
      if (i === 1) idx.push(0, 1 + j, 1 + m); else idx.push(a + j, b + j, a + m, a + m, b + j, b + m);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // ---------- Pyszczek ----------
  // Wszystko jest wyrzeźbione w tej samej bryle: dwie skośne szczeliny nozdrzy zbiegające się w „V”, pod nimi rowek i miękka linia
  // warg jak uśmiechnięte „ω”. Wzdłuż niej siatka z bliska jest naprawdę rozcięta, więc pyszczek się otwiera.
  // Punkt na przodzie pyszczka o danych x, y (względem środka głowy), d: jak głęboko pod skórą.
  const front = (x, y, d = 0) => { let a = 0, b = 0.6; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (face(HEAD.x + x, HEAD.y + y, HEAD.z + m) > 0) b = m; else a = m; } return [HEAD.x + x, HEAD.y + y, HEAD.z + a - d]; };
  const NOSTRIL = [], CLEFT = [[...front(0, -0.1), ...front(0, -0.167), 0.003, 0.006, 0.012]], LIPS = [];
  for (const s of [-1, 1]) {
    const a = front(s * 0.051, -0.058, 0.002), b = front(s * 0.037, -0.08, 0.001), c = front(s * 0.012, -0.1, 0);
    NOSTRIL.push([...a, ...b, 0.0085, 0.008, 0.008], [...b, ...c, 0.008, 0.004, 0.008]);
    LIPS.push([...front(0, -0.171), ...front(s * 0.028, -0.182), 0.0045, 0.0045, 0.012], [...front(s * 0.028, -0.182), ...front(s * 0.05, -0.174), 0.0045, 0.0035, 0.012], [...front(s * 0.05, -0.174), ...front(s * 0.066, -0.16), 0.0035, 0.0015, 0.012]);
  }
  const MAW = V(0, HEAD.y - 0.176, HEAD.z + 0.235), NOSE = V(0, HEAD.y - 0.072, front(0, -0.072)[2]), JAW = V(0, HEAD.y - 0.15, HEAD.z + 0.03);
  const head = carve(face, [...NOSTRIL, ...CLEFT, ...LIPS]);
  // Odległość od szczeliny nozdrza i od linii warg (do barw i długości włosów).
  const near = (list) => (x, y, z) => { let d = 1; for (const n of list) d = Math.min(d, sdGroove(x, y, z, n)); return d; };
  const nostril = near(NOSTRIL), lips = near(LIPS), crease = near([...CLEFT, ...LIPS]);
  // Linia ust dla odległości x od środka: nad nią jest górna warga, a pod nią bródka, która opada razem z żuchwą.
  const mouthY = (x) => (x < 0.028 ? lerp(-0.171, -0.182, x / 0.028) : x < 0.05 ? lerp(-0.182, -0.174, (x - 0.028) / 0.022) : lerp(-0.174, -0.16, Math.min(1.5, (x - 0.05) / 0.016))), LIP = 0.06;
  // Ile punkt idzie za żuchwą: x od środka, v pod linią ust. Kąciki stoją w miejscu, niżej rusza się coraz szersza bródka.
  const jawW = (x, v) => { const w = lerp(LIP, 0.11, smooth(0, 0.05, v)); return smooth(w, w * 0.4, x); };
  // Rozcięcie wzdłuż linii ust. Każda krawędź, która ją przecina, dostaje wierzchołek dokładnie na linii, a wierzchołki z linii
  // podwajamy: jeden zostaje przy górnej wardze, drugi idzie za żuchwą (low = 1). Zamknięte wargi stykają się więc bez szpary.
  function slice(g) {
    const pos = Array.from(g.attributes.position.array), nrm = Array.from(g.attributes.normal.array), a = Array.from(g.index.array), n = pos.length / 3, sd = [], twin = new Map(), low = new Array(n).fill(0);
    for (let i = 0; i < n; i++) { const x = Math.abs(pos[i * 3]); sd.push(x > LIP || pos[i * 3 + 2] < HEAD.z + 0.12 ? NaN : pos[i * 3 + 1] - HEAD.y - mouthY(x)); }
    for (let i = 0; i < a.length; i++) {
      const p = a[i], q = a[i % 3 === 2 ? i - 2 : i + 1]; if (!(sd[p] * sd[q] < 0)) continue;
      const t = sd[p] / (sd[p] - sd[q]), k = t < 0.5 ? p : q; for (let c = 0; c < 3; c++) pos[k * 3 + c] = lerp(pos[p * 3 + c], pos[q * 3 + c], t); sd[k] = 0;
    }
    const lower = (i) => { let m = twin.get(i); if (m === undefined) { m = pos.length / 3; twin.set(i, m); low.push(1); for (let c = 0; c < 3; c++) { pos.push(pos[i * 3 + c]); nrm.push(nrm[i * 3 + c]); } } return m; };
    for (let i = 0; i < a.length; i += 3) if (sd[a[i]] < 0 || sd[a[i + 1]] < 0 || sd[a[i + 2]] < 0) for (let c = i; c < i + 3; c++) if (sd[a[c]] === 0) a[c] = lower(a[c]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('low', new THREE.Float32BufferAttribute(low, 1)); g.setIndex(a);
    return g;
  }
  // Kieszeń pyszczka za rozcięciem: górny brzeg trzyma się głowy, dolny żuchwy, a środek cofa się przy otwieraniu.
  // Zamknięta wygląda po prostu jak ciemna linia ust. Atrybut deep: 1 w głębi.
  function bagGeo(nu, nv) {
    const pos = [], nrm = [], w = [], idx = [], deep = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const x = lerp(-LIP, LIP, i / nu), ax = Math.abs(x), v = j / nv, k = Math.sqrt(Math.max(0, 1 - (x / LIP) ** 2)), sv = Math.sin(Math.PI * v), q = front(x, mouthY(ax), 0.004);
      const maw = sv * k, jaw = (1 - maw) * v * jawW(ax, 0);
      pos.push(q[0], q[1] + lerp(0.006, -0.006, v), q[2] - 0.035 * k * Math.sqrt(sv)); const l = Math.hypot(Math.cos(Math.PI * v), 0.7); nrm.push(0, -Math.cos(Math.PI * v) / l, 0.7 / l);
      w.push([1 - maw - jaw, jaw, maw, 0]); deep.push(sv * k);
      if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    return skinned(pos, nrm, w, idx, { deep });
  }

  // Tułów: wysoki, zaokrąglony grzbiet, okrągły zadek i pierś, na której opiera się broda.
  const torso = field([
    [0, 0.02, -0.1, 0.385, 0.36, 0.37], [0, -0.01, -0.27, 0.392, 0.355, 0.3, 0.15], [0, 0.0, 0.12, 0.325, 0.3, 0.25, 0.16], [0, 0.2, -0.04, 0.24, 0.2, 0.2, 0.16]]);
  const trunk = once((s) => weigh(hull(torso, V(0, 0.0, -0.08), s ? 22 : 28, even(s ? 14 : 18)), (x, y, z) => { const n = 0.35 * smooth(0.4, 0.2, Math.hypot(x, y - HEAD.y, z - HEAD.z)), c = smooth(-0.32, 0.18, z); return [(1 - n) * (1 - c), (1 - n) * c, n, 0]; }));
  const pate = once((s) => {
    const C = V(0, HEAD.y - 0.03, HEAD.z + 0.02);
    // Najgęściej jest przy nozdrzach i wargach, trochę gęściej na całym pyszczku.
    const fine = s ? 0.0125 : 0.0042, want = (x, y, z) => { const d = Math.min(nostril(x, y, z), crease(x, y, z)); return fine * (1 + Math.max(0, d - 0.004) * (s ? 70 : 130)); };
    // Kości głowy: 0 = głowa, 1 = nosek, 2 = żuchwa (siatka z daleka nie ma rozcięcia, tylko się naciąga).
    const base = socket(refine(hull(head, C, s ? 30 : 64, s ? rings(18, 6, 0.5) : rings(44, 16, 0.6), NOSE.clone().sub(C)), head, want, s ? 2 : 3));
    if (!s) slice(base);
    // Tam, gdzie głowa styka się z tułowiem, jej normalne skręcają ku jego normalnym: futro na karku i pod brodą łapie to samo światło.
    const p = base.attributes.position, nr = base.attributes.normal, a = V(), b = V(), h = 0.003;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.65 * smooth(0.11, -0.02, torso(x, y, z)); if (k < 0.01) continue;
      b.set(torso(x + h, y, z) - torso(x - h, y, z), torso(x, y + h, z) - torso(x, y - h, z), torso(x, y, z + h) - torso(x, y, z - h)).normalize(); a.fromBufferAttribute(nr, i).lerp(b, k).normalize(); nr.setXYZ(i, a.x, a.y, a.z);
    }
    return weigh(base, (x, y, z, i) => {
      const ax = Math.abs(x), v = s ? mouthY(ax) - y + HEAD.y : Math.max(mouthY(ax) - y + HEAD.y - 1e-6, base.attributes.low.getX(i) * 1e-5), jaw = v > 0 ? jawW(ax, v) * smooth(-0.02, 0.1, z - HEAD.z) : 0;
      const n = (1 - jaw) * smooth(0.12, 0.04, Math.hypot(x, y - NOSE.y, z - NOSE.z)); return [1 - jaw - n, n, jaw, 0];
    });
  });
  const bag = once((s) => facing(bagGeo(s ? 6 : 20, s ? 3 : 8)));
  const orbits = once((s) => eyes.map((e) => orbitGeo(e, s ? 16 : 44, s ? 5 : 12))), lids = once((s) => [true, false].map((up) => facing(lidGeo(up, s ? 8 : 20, s ? 3 : 7))));
  const rims = once((s) => [true, false].map((up) => facing(rimGeo(up, s ? 10 : 22, s ? 5 : 8, up ? 0.056 : 0.04, up ? 0.04 : 0.03))));
  const ball = once((s) => ballGeo(s ? 12 : 26, s ? 4 : 9));
  // Uszy krótkie i szerokie jak listek, najszersze poniżej połowy, z lekko spiczastym czubkiem.
  const EAR = { len: 0.45, mid: 0.21 };
  const ear = once((s) => earGeo({ nu: s ? 12 : 16, nv: s ? 14 : 20, W: 0.12, L: 0.23, T: 0.07, prof: (t) => (0.66 + 0.34 * smooth(0, 0.4, t)) * (1 - 0.3 * smooth(0.5, 1, t)), cup: 1.2, b0: 0.13, b1: 0.3 }));
  // Części nóg: ramię, przedramię zwężające się do nadgarstka i podudzie zwężające się do pięty.
  const arm = once((s) => limb(0.094, 0.078, 0.15, 1, s ? 7 : 10)), fore = once((s) => limb(0.08, 0.06, 0.17, 1, s ? 7 : 10)), shin = once((s) => limb(0.086, 0.054, 0.215, 1.1, s ? 7 : 10));
  return { surf: surfOf(skull), surfT: surfOf(torso), head, torso, trunk, pate, bag, ear, EAR, HEAD, NECK, arm, fore, shin, EYE, HALF, eyes, away, orbits, lids, rims, ball, NOSE, MAW, JAW, nostril, crease, lips };
})();
