'use strict';
// Małe mapy świata „widziane z góry”, które jadą razem z Tuptusiem:
//   światełka – gwiazdki, lampiony i świetliki kładą kolorowe plamy światła na trawie i wodzie,
//   ugniatanie – trawa kładzie się pod łapkami i powoli wstaje,
//   zmarszczki – prawdziwe fale na wodzie po plusku i podczas pływania.
G.fields = (() => {
  const { U, RT, fsMat, pass, hooks, u } = G.gfx;
  const NL = 28, NS = 10, NR = 8;
  const V4 = () => new THREE.Vector4();
  const lights = [], stamps = [], drops = [];
  const focus = new THREE.Vector3();
  let ready = false;

  // Okno mapy przyklejone do siatki tekseli; zwraca przesunięcie względem poprzedniej klatki.
  class Field {
    constructor(size, res, o) {
      this.size = size; this.res = res; this.st = size / res;
      this.a = RT(res, res, o); this.b = RT(res, res, o);
      this.ox = 0; this.oz = 0; this.off = new THREE.Vector2(); this.first = true;
    }
    move(box) {
      const x = Math.floor((focus.x - this.size / 2) / this.st) * this.st, z = Math.floor((focus.z - this.size / 2) / this.st) * this.st;
      this.off.set((x - this.ox) / this.size, (z - this.oz) / this.size);
      this.ox = x; this.oz = z;
      box.value.set(x, z, 1 / this.size, this.st);
    }
    swap() { const t = this.a; this.a = this.b; this.b = t; }
  }
  let light, tramp, rip, mLight, mTramp, mRip;

  function init(renderer) {
    light = new Field(36, 128, {});
    tramp = new Field(32, 224, {});
    rip = new Field(26, 192, {});
    for (const f of [light, tramp, rip]) for (const t of [f.a, f.b]) { renderer.setRenderTarget(t); renderer.setClearColor(0x000000, 0); renderer.clear(); }
    renderer.setRenderTarget(null);
    U.uLight.value = light.a.texture; U.uTrample.value = tramp.a.texture; U.uRipple.value = rip.a.texture;
    mLight = fsMat({ b: u(V4()), n: u(0), p: u(Array.from({ length: NL }, V4)), c: u(Array.from({ length: NL }, V4)) }, `
      uniform vec4 b, p[${NL}], c[${NL}]; uniform int n; varying vec2 vUv;
      void main() {
        vec2 w = b.xy + vUv / b.z; vec3 s = vec3(0.0);
        for (int i = 0; i < n; i++) {
          vec2 d = w - p[i].xy; float k = dot(d, d) * p[i].z;
          if (k < 1.0) { float f = 1.0 - k; s += c[i].rgb * f * f * f; }
        }
        gl_FragColor = vec4(s, 1.0);
      }`);
    mTramp = fsMat({ t: u(null), b: u(V4()), off: u(tramp.off), k: u(1), n: u(0), p: u(Array.from({ length: NS }, V4)), d: u(Array.from({ length: NS }, V4)) }, `
      uniform sampler2D t; uniform vec4 b, p[${NS}], d[${NS}]; uniform vec2 off; uniform float k; uniform int n; varying vec2 vUv;
      void main() {
        vec2 q = vUv + off; vec4 c = textureLod(t, q, 0.0);
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) c = vec4(0.0);
        c.b *= k; c.b = c.b < 0.004 ? 0.0 : c.b;
        vec2 w = b.xy + vUv / b.z;
        for (int i = 0; i < n; i++) {
          vec2 e = (w - p[i].xy) / p[i].z; float r = length(e), f = p[i].w * smoothstep(1.0, 0.45, r);
          if (f > c.b) { c.rg = mix(c.rg, e / max(r, 0.05) * 0.75 + d[i].xy, 0.85); c.b = f; }
        }
        gl_FragColor = c;
      }`);
    mRip = fsMat({ t: u(null), b: u(V4()), off: u(rip.off), n: u(0), p: u(Array.from({ length: NR }, V4)) }, `
      uniform sampler2D t; uniform vec4 b, p[${NR}]; uniform vec2 off; uniform int n; varying vec2 vUv;
      void main() {
        const vec2 e = vec2(1.0 / ${192}.0, 0.0);
        vec2 q = vUv + off; vec4 c = textureLod(t, q, 0.0);
        float l = textureLod(t, q - e.xy, 0.0).r, r = textureLod(t, q + e.xy, 0.0).r, d = textureLod(t, q - e.yx, 0.0).r, o = textureLod(t, q + e.yx, 0.0).r;
        float h = c.r, v = (c.g + ((l + r + d + o) * 0.25 - h) * 0.9) * 0.982;
        h = (h + v) * 0.996;
        vec2 w = b.xy + vUv / b.z;
        for (int i = 0; i < n; i++) { vec2 g = (w - p[i].xy) / p[i].z; h += p[i].w * exp(-dot(g, g) * 3.0); }
        // Fale gasną przy brzegu mapy.
        vec2 m = abs(vUv - 0.5); float k = smoothstep(0.5, 0.42, max(m.x, m.y));
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) k = 0.0;
        gl_FragColor = vec4(h * k, v * k, (r - l) * k, (o - d) * k);
      }`);
    hooks.pre.push(update);
    ready = true;
  }

  let acc = 0, idle = 0;
  function update(dt) {
    if (!ready) return;
    // W pauzie świat stoi: światełka zostają takie, jakie były.
    if (api.hold) { lights.length = stamps.length = 0; return; }
    // Światełka: najbliższe środka kadru mają pierwszeństwo.
    light.move(U.uLightBox);
    if (lights.length > NL) { for (const l of lights) l.d = (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2; lights.sort((a, b) => a.d - b.d); lights.length = NL; }
    const L = mLight.uniforms;
    L.b.value.copy(U.uLightBox.value); L.n.value = lights.length;
    lights.forEach((l, i) => { L.p.value[i].set(l.x, l.z, 1 / (l.r * l.r), 0); L.c.value[i].set(l.cr, l.cg, l.cb, 0); });
    pass(mLight, light.a);
    lights.length = 0;
    // Ugniatanie trawy.
    tramp.move(U.uTrampleBox);
    const S = mTramp.uniforms;
    S.t.value = tramp.a.texture; S.b.value.copy(U.uTrampleBox.value); S.k.value = Math.exp(-dt * 0.95); S.n.value = Math.min(NS, stamps.length);
    for (let i = 0; i < S.n.value; i++) { const s = stamps[i]; S.p.value[i].set(s.x, s.z, s.r, s.k); S.d.value[i].set(s.vx, s.vz, 0, 0); }
    pass(mTramp, tramp.b);
    tramp.swap(); U.uTrample.value = tramp.a.texture;
    stamps.length = 0;
    // Zmarszczki: stały krok 1/60 s, żeby fale biegły tak samo przy każdej liczbie klatek.
    idle = drops.length ? 0 : idle + dt;
    if (idle > 7) { rip.move(U.uRippleBox); return; }
    acc = Math.min(acc + dt, 3 / 60);
    let first = true;
    while (acc >= 1 / 60 - 1e-4) {
      acc -= 1 / 60;
      if (first) rip.move(U.uRippleBox); else rip.off.set(0, 0);
      const W = mRip.uniforms;
      W.t.value = rip.a.texture; W.b.value.copy(U.uRippleBox.value); W.n.value = first ? Math.min(NR, drops.length) : 0;
      if (first) for (let i = 0; i < W.n.value; i++) { const p = drops[i]; W.p.value[i].set(p.x, p.z, p.r, p.k); }
      pass(mRip, rip.b);
      rip.swap(); U.uRipple.value = rip.a.texture;
      if (first) drops.length = 0;
      first = false;
    }
  }

  const near = (x, z, r) => Math.abs(x - focus.x) < r && Math.abs(z - focus.z) < r;
  const api = {
    init, focus, hold: false,
    // Plama światła o promieniu r; color = THREE.Color, k = siła. Trzeba zgłaszać co klatkę.
    light(x, z, r, color, k) { if (near(x, z, 18 + r)) lights.push({ x, z, r, cr: color.r * k, cg: color.g * k, cb: color.b * k }); },
    press(x, z, r, k = 1, vx = 0, vz = 0) { if (near(x, z, 16)) stamps.push({ x, z, r, k, vx, vz }); },
    drop(x, z, r, k) { if (near(x, z, 13) && drops.length < NR) drops.push({ x, z, r, k }); },
  };
  return api;
})();
