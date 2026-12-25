'use strict';
// Trawa: tysiące krótkich źdźbeł rysowanych kaflami 1×1 (jeden kafel = kilkadziesiąt źdźbeł, wiele kopii).
// Długość, gęstość i kolor bierze z mapy podłoża, więc na ścieżkach rzednie, a przy kamieniach rośnie wyżej.
// Reaguje na wiatr i na Tuptusia (mapa ugniatania). Do tego materiał samego gruntu w tych samych kolorach
// i frędzle trawy zwisające z krawędzi wysp.
G.grass = (() => {
  const U = G.gfx.U, T = G.terrain;
  const uG = { value: new THREE.Vector4(0.25, 0.032, 1, 0) }; // wysokość, szerokość, poszerzenie dalekich źdźbeł

  // Wspólne kolory łąki: plamy świeżej, głębokiej i złotawej zieleni.
  const TINT = `
    void grassTint(vec2 xz, out vec3 lo, out vec3 hi) {
      float a = textureLod(uNoise, xz * 0.021, 0.0).r, b = textureLod(uNoise, xz * 0.085 + 0.3, 0.0).g;
      float k = clamp((a - 0.34) * 2.4, 0.0, 1.0), m = clamp((b - 0.36) * 2.2, 0.0, 1.0);
      hi = mix(vec3(0.150, 0.360, 0.062), vec3(0.285, 0.430, 0.070), k);
      hi = mix(hi, vec3(0.095, 0.295, 0.078), m * 0.55);
      lo = hi * vec3(0.27, 0.34, 0.36);
    }`;

  // ---------- Grunt ----------
  G.matMakers.ground = () => new THREE.ShaderMaterial({
    name: 'ground',
    uniforms: { ...U },
    vertexShader: `
      ${G.gfx.LIB}
      attribute vec4 aCol;
      varying vec3 vWp, vN; varying float vAo;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWp = wp.xyz; vN = normal; vAo = aCol.a; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      ${G.gfx.LIB} ${G.SHADE} ${TINT}
      varying vec3 vWp, vN; varying float vAo;
      void main() {
        vec3 V = normalize(cameraPosition - vWp), gn = normalize(vN);
        vec4 gm = textureLod(uGround, (vWp.xz - uGroundBox.xy) * uGroundBox.zw, 0.0);
        // Na zboczu darni teksturę kładziemy z boku.
        vec2 uv = gn.y > 0.6 ? vWp.xz : (abs(gn.x) > abs(gn.z) ? vWp.zy : vWp.xy);
        vec2 gx = dFdx(uv), gy = dFdy(uv);
        vec4 tg = textureGrad(uDetail, vec3(uv * 0.5, 6.0), gx * 0.35, gy * 0.35), td = vec4(0.5);
        if (gm.b > 0.12) td = textureGrad(uDetail, vec3(uv * 0.33, 1.0), gx * 0.23, gy * 0.23);
        float d = smoothstep(0.4, 0.62, gm.b + (td.a - 0.5) * 0.5) * step(0.6, gn.y);
        vec3 lo, hi; grassTint(vWp.xz, lo, hi);
        vec3 ga = mix(lo * 1.1, hi * 0.82, clamp(tg.a * 1.25 - 0.1, 0.0, 1.0)) * (0.7 + 0.6 * tg.r);
        float tone = hi.r * 3.4 - 0.5;
        vec3 da = mix(vec3(0.30, 0.175, 0.088), vec3(0.42, 0.275, 0.15), tone) * (0.35 + 1.3 * td.r);
        Surf s;
        s.alb = mix(ga, da, d);
        vec2 b = mix((tg.gb - 0.5) * 1.2, (td.gb - 0.5) * 1.9, d);
        s.gn = gn;
        s.n = normalize(gn + (gn.y > 0.6 ? vec3(b.x, 0.0, b.y) : vec3(0.0)));
        s.rough = 0.9; s.spec = 0.0; s.metal = 0.0; s.wrap = 0.15; s.dynSh = 1.0; s.emi = vec3(0.0);
        s.ao = vAo * gm.a * mix((0.5 + 0.5 * tg.a) * (1.0 - 0.3 * gm.g), 0.62 + 0.5 * td.a, d);
        gl_FragColor = vec4(fogged(shadeSurf(s, vWp, V), vWp), 1.0);
      }`,
  });

  // ---------- Źdźbła ----------
  const VS = (fringe) => `
    ${G.gfx.LIB} ${TINT}
    uniform vec4 uGrass;
    attribute vec4 aB, iT; ${fringe ? 'attribute vec4 iD;' : ''}
    varying vec3 vWp, vN; varying vec4 vC;
    float hash1(float p) { return fract(sin(p * 91.3458) * 47453.5453); }
    void main() {
      float side = position.x, t = position.y, rot = floor(iT.w), seed = fract(iT.w), isl = step(3.5, rot);
      rot -= 4.0 * isl;
      float r1 = fract(aB.z + seed * 3.7), r2 = fract(aB.w + seed * 5.3);
      vec3 lo, hi;
      ${fringe ? `
        // Frędzle: źdźbła wyrastają z krawędzi darni i miękko opadają w dół.
        vec3 tg = vec3(iD.x, 0.0, iD.y), nn = vec3(iD.z, 0.0, iD.w);
        vec3 root = iT.xyz + tg * (aB.x * 0.56 - 0.03) + nn * (0.045 - aB.y * 0.13);
        vec2 xz = root.xz;
        grassTint(xz, lo, hi);
        float h = uGrass.x * (0.75 + 1.05 * r1 * r1), g = smoothstep(0.38, 0.8, textureLod(uNoise, xz * 0.028 - uWind.xy * uWind.w, 0.0).g);
        float sw = (0.04 + 0.1 * g) * sin(uTime * (2.0 + r2) + xz.x * 1.3 + r1 * 6.28);
        vec3 p = root + vec3(0.0, -0.035, 0.0);
        p += nn * h * (0.42 * t - 0.18 * t * t + sw * t * t) + tg * h * ((r2 - 0.5) * 0.7 * t + sw * 0.7 * t * t);
        p.y += h * (0.16 * t - (0.75 + 0.35 * r2) * t * t);
        p += tg * side * uGrass.y * 1.25 * (1.0 - t * 0.8);
        vN = normalize(vec3(0.0, 0.75, 0.0) + nn * (0.35 + 0.5 * t) + tg * side * 0.25);
        float ao = 0.62 + 0.38 * t;
        vec3 col = mix(mix(lo, hi, 0.45), hi * (0.8 + 0.4 * r1), t);
      ` : `
        vec2 q = aB.xy;
        if (rot > 2.5) q = vec2(q.y, 1.0 - q.x); else if (rot > 1.5) q = 1.0 - q; else if (rot > 0.5) q = vec2(1.0 - q.y, q.x);
        vec2 xz = iT.xz + q;
        // Wysepki w oddali leżą poza mapą podłoża: ich obrys daje mapa brzegu.
        vec4 gm = isl > 0.5 ? vec4(iT.y / 12.0, 0.5 + 0.7 * (textureLod(uNoise, xz * 0.09, 0.0).r - 0.35), 0.0, 1.0) : textureLod(uGround, (xz - uGroundBox.xy) * uGroundBox.zw, 0.0);
        float len = gm.g, keep = step(abs(gm.r * 12.0 - iT.y), 0.1) * step(0.09, len) * step(r2, smoothstep(0.02, 0.42, len) + 0.05);
        if (isl > 0.5) keep *= step(textureLod(uShore, (xz - uShoreBox.xy) * uShoreBox.zw, 0.0).r, 0.03);
        if (keep < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        grassTint(xz, lo, hi);
        float h = uGrass.x * (0.3 + 0.8 * len) * (0.6 + 0.62 * r1), a = (r1 * 5.0 + r2 * 3.0) * 6.2832;
        vec2 dir = vec2(cos(a), sin(a));
        float g = smoothstep(0.38, 0.8, textureLod(uNoise, xz * 0.028 - uWind.xy * uWind.w, 0.0).g);
        vec2 wind = uWind.xy * (g * 0.75 + 0.16 * sin(uTime * 2.3 + xz.x * 0.8 + xz.y * 0.5 + r1 * 3.0)) * uWind.z;
        vec2 bend = dir * (0.2 + 0.4 * r2) + wind;
        // Ugniatanie: źdźbła kładą się na boki spod łapek i powoli wstają.
        vec2 tq = (xz - uTrampleBox.xy) * uTrampleBox.z;
        vec4 tr = textureLod(uTrample, tq, 0.0) * step(abs(tq.x - 0.5), 0.5) * step(abs(tq.y - 0.5), 0.5);
        float press = clamp(tr.b, 0.0, 1.0);
        bend = mix(bend, tr.rg * 1.5 + dir * 0.25, press);
        h *= 1.0 - 0.5 * press;
        vec3 p = vec3(xz.x, iT.y - 0.012, xz.y);
        p.xz += bend * h * t * t;
        p.y += h * t * (1.0 - 0.3 * min(length(bend), 1.4) * t);
        vec2 tc = cameraPosition.xz - xz; float dc = length(tc); tc /= dc;
        vec2 sd = normalize(mix(vec2(-dir.y, dir.x), vec2(-tc.y, tc.x), 0.6));
        float w = uGrass.y * (0.7 + 0.6 * r2) * (1.0 + uGrass.z * smoothstep(16.0, 40.0, dc));
        p.xz += sd * side * w * (1.0 - t * 0.72);
        vN = normalize(vec3(bend.x * 0.35 + sd.x * side * 0.45, 1.0, bend.y * 0.35 + sd.y * side * 0.45));
        float ao = mix(0.42, 1.0, t * t * 0.55 + t * 0.45) * mix(1.0, gm.a, 0.8);
        // Suche i jasne źdźbła, połysk fali wiatru.
        vec3 tip = hi * (0.86 + 0.42 * r1); tip = mix(tip, vec3(0.52, 0.47, 0.15), step(0.94, r2) * 0.55); tip *= 1.0 + 0.32 * g;
        vec3 col = mix(lo, tip, t * (1.35 - 0.35 * t));
      `}
      vWp = p; vC = vec4(col, ao);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`;
  const FS = `
    ${G.gfx.LIB}
    varying vec3 vWp, vN; varying vec4 vC;
    void main() {
      vec3 V = normalize(cameraPosition - vWp), n = normalize(vN);
      float nz = frameNoise(gl_FragCoord.xy);
      vec3 sp = vWp + vec3(0.0, 0.05, 0.0);
      float sh = shadowStatic(sp, vec3(0.0, 1.0, 0.0), nz) * cloudShadow(vWp.xz) * shadowDynamic(sp, vec3(0.0, 1.0, 0.0), nz);
      float d = clamp((dot(n, uSunDir) + 0.3) / 1.3, 0.0, 1.0), back = max(dot(-V, uSunDir), 0.0);
      float ao = vC.a * mix(1.0, screenAO(vWp), 0.75);
      vec3 c = vC.rgb * (uSunCol * d * warmEdge(sh) * mix(0.45, 1.0, vC.a) + ambientLight(n) * ao + localLight(vWp, 0.8));
      c += vC.rgb * vC.rgb * vec3(1.7, 1.75, 0.7) * uSunCol * sh * (0.22 + 1.5 * back * back) * vC.a * vC.a;
      gl_FragColor = vec4(fogged(c, vWp), 1.0);
    }`;
  const bladeMat = (fringe) => new THREE.ShaderMaterial({ name: fringe ? 'fringe' : 'grass', uniforms: { ...U, uGrass: uG }, vertexShader: VS(fringe), fragmentShader: FS, side: THREE.DoubleSide });

  // Kafel n źdźbeł (5 wierzchołków, 3 trójkąty każde), rozłożonych równomiernie.
  function tileGeo(n, simple = false) {
    const pos = [], b = [], idx = [], rnd = G.u.rng(5), g1 = 0.7548776662, g2 = 0.5698402910;
    for (let i = 0; i < n; i++) {
      const x = (0.5 + g1 * (i + 1) + rnd() * 0.06) % 1, z = (0.5 + g2 * (i + 1) + rnd() * 0.06) % 1, r1 = rnd(), r2 = rnd(), o = i * (simple ? 3 : 5);
      if (simple) { for (const [s, t] of [[-1, 0], [1, 0], [0, 1]]) { pos.push(s, t, 0); b.push(x, z, r1, r2); } idx.push(o, o + 1, o + 2); continue; }
      for (const [s, t] of [[-1, 0], [1, 0], [-0.8, 0.5], [0.8, 0.5], [0, 1]]) { pos.push(s, t, 0); b.push(x, z, r1, r2); }
      idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
    }
    return { pos: new THREE.Float32BufferAttribute(pos, 3), b: new THREE.Float32BufferAttribute(b, 4), idx: new THREE.BufferAttribute(new Uint16Array(idx), 1) };
  }
  function instanced(tile, count, inst, mat, layer) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', tile.pos); g.setAttribute('aB', tile.b); g.setIndex(tile.idx);
    for (const k in inst) g.setAttribute(k, inst[k]);
    g.setDrawRange(0, count);
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.matrixAutoUpdate = false;
    m.layers.set(layer);
    return m;
  }

  const MAX = 900, BL = 176, EMAX = 760, EB = 30;
  let near, far, fringe, tiles = [], segs = [], vis = [], q = { near: 128, far: 64, dist: 24 };
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere();
  // Ostatnie położenie kamery, dla którego wybrano kafle (d: kierunek patrzenia, p: rzutowanie).
  const seen = { c: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3(), p: 0 }, dir = new THREE.Vector3();

  return {
    TINT,
    // Kafle i odcinki krawędzi zbieramy po zbudowaniu poziomu (potrzebna mapa podłoża).
    build(scene) {
      const tile = tileGeo(BL), ftile = tileGeo(BL, true), etile = tileGeo(EB), mat = bladeMat(false);
      const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
      near = instanced(tile, BL * 9, { iT: mk(MAX) }, mat, 2);
      far = instanced(ftile, BL * 3, { iT: mk(MAX) }, mat, 2);
      fringe = instanced(etile, EB * 9, { iT: mk(EMAX), iD: mk(EMAX) }, bladeMat(true), 2);
      near.renderOrder = far.renderOrder = -2; fringe.renderOrder = -2;
      scene.add(near, far, fringe);
      const seen = new Set(), rnd = G.u.rng(77);
      for (const a of T.areas) {
        const hw = a.t === 'b' ? a.hw : a.r, hd = a.t === 'b' ? a.hd : a.r;
        for (let x = Math.floor(a.x - hw); x < a.x + hw; x++) for (let z = Math.floor(a.z - hd); z < a.z + hd; z++) {
          const key = `${x}|${z}|${a.top}`;
          if (seen.has(key)) continue;
          seen.add(key);
          // Pomijamy kafle bez źdźbeł (całe pod wyższą wyspą albo poza brzegiem).
          let any = false;
          for (let i = 0; i < 25 && !any; i++) { const m = T.at(x + 0.1 + (i % 5) * 0.2, z + 0.1 + Math.floor(i / 5) * 0.2); any = !!m && Math.abs(m.top - a.top) < 0.1 && m.len > 0.09; }
          if (any) tiles.push({ x, y: a.top, z, w: Math.floor(rnd() * 4) + rnd() * 0.99 });
        }
      }
      for (const s of T.islets) for (let x = Math.floor(s.x - s.r); x < s.x + s.r; x++) for (let z = Math.floor(s.z - s.r); z < s.z + s.r; z++) {
        const nx = Math.max(x, Math.min(s.x, x + 1)), nz = Math.max(z, Math.min(s.z, z + 1));
        if ((nx - s.x) ** 2 + (nz - s.z) ** 2 < (s.r - 0.1) ** 2) tiles.push({ x, y: s.top, z, w: 4 + Math.floor(rnd() * 4) + rnd() * 0.99 });
      }
      for (const e of T.edges) {
        const P = e.pts, n = P.length;
        let i = 0, acc = 0;
        // Odcinki co ~0,5 jednostki po obwodzie.
        while (i < n) {
          const a = P[i]; let j = i, L = 0;
          while (L < 0.42 && j < n) { const p = P[j % n], r = P[(j + 1) % n]; L += Math.hypot(r.x - p.x, r.z - p.z); j++; }
          const b = P[j % n], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, k = l / 0.5;
          const nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, nl = Math.hypot(nx, nz) || 1;
          segs.push({ x: a.x + nx * 0.02, y: e.top, z: a.z + nz * 0.02, w: rnd() * 0.99, tx: (dx / l) * k, tz: (dz / l) * k, nx: nx / nl, nz: nz / nl });
          i = j; acc += L;
        }
      }
    },
    setQuality(o) {
      q = o;
      if (!near) return;
      near.geometry.setDrawRange(0, Math.min(BL, q.near) * 9);
      far.geometry.setDrawRange(0, Math.min(BL, q.far) * 3);
      uG.value.y = 0.032 * Math.sqrt(150 / Math.max(80, q.near));
      uG.value.z = 0.35;
      seen.c.x = 1e9;
    },
    update(camera) {
      if (!near) return;
      // Kafle wybieramy z zapasem, więc wystarczy to zrobić, gdy kamera wyraźnie się przesunie albo obróci.
      camera.getWorldDirection(dir);
      if (seen.c.distanceToSquared(camera.position) < 0.03 && dir.dot(seen.d) > 0.99985 && seen.p === camera.projectionMatrix.elements[0]) return;
      seen.c.copy(camera.position); seen.d.copy(dir); seen.p = camera.projectionMatrix.elements[0];
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      fr.setFromProjectionMatrix(pm);
      const c = camera.position;
      vis.length = 0;
      sp.radius = 1.3;
      for (const t of tiles) {
        sp.center.set(t.x + 0.5, t.y + 0.1, t.z + 0.5);
        t.d = (t.x + 0.5 - c.x) ** 2 + (t.y - c.y) ** 2 + (t.z + 0.5 - c.z) ** 2;
        if (t.d < 4900 && fr.intersectsSphere(sp)) vis.push(t);
      }
      vis.sort((a, b) => a.d - b.d);
      const A = near.geometry.attributes.iT, B = far.geometry.attributes.iT, d2 = q.dist * q.dist;
      let i = 0, j = 0;
      for (const t of vis) {
        if (t.d < d2) { if (i < MAX) { A.array.set([t.x, t.y, t.z, t.w], i * 4); i++; } }
        else if (j < MAX) { B.array.set([t.x, t.y, t.z, t.w], j * 4); j++; }
      }
      near.geometry.instanceCount = i; far.geometry.instanceCount = j;
      near.visible = i > 0; far.visible = j > 0;
      A.clearUpdateRanges(); A.addUpdateRange(0, i * 4); A.needsUpdate = true;
      B.clearUpdateRanges(); B.addUpdateRange(0, j * 4); B.needsUpdate = true;
      const E = fringe.geometry.attributes.iT, D = fringe.geometry.attributes.iD;
      let k = 0;
      sp.radius = 0.95;
      for (const s of segs) {
        const dx = s.x - c.x, dy = s.y - c.y, dz = s.z - c.z;
        if (k >= EMAX || dx * dx + dy * dy + dz * dz > 3600) continue;
        // Krawędzie odwrócone tyłem do kamery i tak zasłania wierzch wyspy (zostawiamy bliskie obrzeże).
        if (s.nx * dx + s.nz * dz > 0.35 * Math.hypot(dx, dz) && dy < 0) { if (s.nx * dx + s.nz * dz > 0.92 * Math.hypot(dx, dz)) continue; }
        sp.center.set(s.x, s.y, s.z);
        if (!fr.intersectsSphere(sp)) continue;
        E.array.set([s.x, s.y, s.z, s.w], k * 4); D.array.set([s.tx, s.tz, s.nx, s.nz], k * 4); k++;
      }
      fringe.geometry.instanceCount = k; fringe.visible = k > 0;
      E.clearUpdateRanges(); E.addUpdateRange(0, k * 4); E.needsUpdate = true;
      D.clearUpdateRanges(); D.addUpdateRange(0, k * 4); D.needsUpdate = true;
    },
    get stats() { return { tiles: tiles.length, segs: segs.length, near: near.geometry.instanceCount, far: far.geometry.instanceCount, fringe: fringe.geometry.instanceCount }; },
    uGrass: uG,
  };
})();
