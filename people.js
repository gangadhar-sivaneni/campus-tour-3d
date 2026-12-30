// Students. Every body part is one instanced mesh shared by all players, so fifty people cost the same few draw calls as one.
// A person faces -z (north) at heading 0, feet at y = 0, 1.74 m tall.
const People = (max = 64, pbr = (o) => new THREE.MeshStandardMaterial(o)) => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), c = new THREE.Color();
  // A limb or body as a stack of ovals: [y, half width, half depth, forward, sideways]
  function skin(rings, n = 14, tint = () => '#fff') {
    if (rings[0][0] > rings.at(-1)[0]) rings = [...rings].reverse(); const pos = [], col = [], idx = []; // always built upwards, so the outside faces out
    rings.forEach(([y, rx, rz, f = 0, s = 0], k) => { for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832; pos.push(s + Math.cos(a) * rx, y, -f + Math.sin(a) * rz); c.set(tint(y, a, k)); col.push(c.r, c.g, c.b); if (k && i < n) { const p = k * (n + 1) + i, q = p - n - 1; idx.push(q, p, q + 1, q + 1, p, p + 1); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const solid = (g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); c.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const join = (...l) => THREE.mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));
  const ball = (r, color, x, y, z, sx = 1, sy = 1, sz = 1, d = 12) => solid(new THREE.SphereGeometry(r, d, Math.ceil(d * 0.7)).scale(sx, sy, sz), color, x, y, z), box = (w, h, d, color, ...at) => solid(new THREE.BoxGeometry(w, h, d), color, ...at);

  const strap = (s) => { const path = new THREE.CatmullRomCurve3([[0.1, 0.1, 0.1], [0.135, 0.2, -0.07], [0.13, 0.3, -0.115], [0.118, 0.4, -0.112], [0.112, 0.468, -0.07], [0.11, 0.492, 0], [0.1, 0.45, 0.09], [0.09, 0.4, 0.12]].map(([x, y, z]) => V(x * s, y, z))); return solid(new THREE.TubeGeometry(path, 26, 0.0165, 6), '#8d8d8d'); };
  const HIP = 0.97, NECK = 0.522, ARM = 0.27, LEG = 0.43;
  // each part hangs from its joint; key = which of the person's colours paints it (null = its own colours)
  const PARTS = {
    torso: ['shirt', skin([[-0.06, 0.15, 0.1], [0, 0.168, 0.112], [0.12, 0.158, 0.108], [0.28, 0.178, 0.118, 0.008], [0.38, 0.196, 0.118, 0.006], [0.435, 0.203, 0.106, 0.002], [0.468, 0.19, 0.092], [0.492, 0.15, 0.08], [0.512, 0.1, 0.07], [0.528, 0.068, 0.062], [0.556, 0.06, 0.058], [0.557, 0.05, 0.05]], 20, (y) => (y > 0.52 ? '#e9e9e9' : y < -0.05 ? '#cfcfcf' : '#fff'))],
    trim: [null, join(box(0.012, 0.2, 0.004, '#1d4d8f', 0.036, 0.392, -0.123, 0.1, 0, -0.25), box(0.012, 0.2, 0.004, '#1d4d8f', -0.036, 0.392, -0.123, 0.1, 0, 0.25), box(0.062, 0.086, 0.006, '#f7f7f4', 0, 0.262, -0.129), box(0.062, 0.018, 0.008, '#1d4d8f', 0, 0.297, -0.129), box(0.022, 0.028, 0.008, '#b98b6c', -0.012, 0.262, -0.129), skin([[-0.075, 0.156, 0.106], [-0.04, 0.163, 0.112]], 16, () => '#2a2320'), box(0.04, 0.034, 0.01, '#c3b27a', 0, -0.057, -0.111))],
    bag: ['bag', join(skin([[0.03, 0.09, 0.03, -0.16], [0.05, 0.128, 0.065, -0.17], [0.2, 0.138, 0.085, -0.18], [0.36, 0.13, 0.075, -0.175], [0.44, 0.095, 0.045, -0.16], [0.455, 0.03, 0.015, -0.155]], 14), skin([[0.07, 0.07, 0.02, -0.25], [0.09, 0.1, 0.035, -0.25], [0.2, 0.1, 0.035, -0.255], [0.23, 0.07, 0.02, -0.25]], 10, () => '#c4c4c4'), ...[-1, 1].map((s) => strap(s)))],
    pelvis: ['pants', skin([[0.02, 0.15, 0.1], [-0.04, 0.168, 0.115], [-0.12, 0.172, 0.12, -0.008], [-0.17, 0.12, 0.09], [-0.18, 0.02, 0.02]], 14)],
    head: ['skin', join(skin([[0, 0.052, 0.055], [0.06, 0.05, 0.053, 0.006], [0.075, 0.056, 0.062, 0.018], [0.1, 0.068, 0.082, 0.014], [0.14, 0.076, 0.092, 0.008], [0.19, 0.08, 0.097, 0.002], [0.24, 0.078, 0.094, -0.002], [0.285, 0.06, 0.072, -0.004], [0.308, 0.028, 0.034, -0.004], [0.312, 0.001, 0.001, -0.004]], 18), ball(0.0125, '#f6f6f6', 0, 0.162, -0.097, 0.85, 1.55, 1, 10), ball(0.02, '#efefef', 0.08, 0.17, 0, 0.45, 1.1, 0.75, 8), ball(0.02, '#efefef', -0.08, 0.17, 0, 0.45, 1.1, 0.75, 8))],
    face: [null, join(...[-1, 1].flatMap((s) => [ball(0.0125, '#fbfaf6', s * 0.032, 0.187, -0.0845, 1.15, 0.72, 0.6, 8), ball(0.0065, '#22150e', s * 0.032, 0.187, -0.0905, 1, 1, 0.6, 8), box(0.033, 0.006, 0.008, '#1c1310', s * 0.033, 0.209, -0.0865, 0, s * -0.3, s * -0.1)]), ball(0.02, '#9a4f47', 0, 0.121, -0.0945, 1.05, 0.22, 0.3, 10))],
    hair0: ['hair', skin([[0.15, 0.081, 0.06, -0.044], [0.19, 0.086, 0.074, -0.034], [0.222, 0.088, 0.09, -0.017], [0.243, 0.09, 0.108, 0.001], [0.268, 0.087, 0.104, 0], [0.295, 0.074, 0.088, 0], [0.315, 0.05, 0.06, -0.001], [0.327, 0.024, 0.028, -0.002], [0.33, 0.001, 0.001]], 22)],
    hair1: ['hair', join(skin([[-0.06, 0.05, 0.022, -0.1], [0, 0.077, 0.036, -0.088], [0.1, 0.088, 0.052, -0.062], [0.19, 0.09, 0.077, -0.033], [0.225, 0.091, 0.09, -0.018], [0.247, 0.092, 0.107, 0], [0.271, 0.089, 0.104, 0], [0.298, 0.075, 0.088, 0], [0.318, 0.051, 0.06, -0.001], [0.33, 0.024, 0.028, -0.002], [0.333, 0.001, 0.001]], 22))],
    upper: ['shirt', skin([[0.056, 0.001, 0.001], [0.053, 0.022, 0.026], [0.04, 0.041, 0.046], [0.015, 0.053, 0.056], [-0.03, 0.056, 0.058], [-0.13, 0.05, 0.052], [-0.2, 0.049, 0.051], [-0.205, 0.036, 0.038], [-0.205, 0.001, 0.001]], 12)],
    fore: ['skin', join(skin([[0.075, 0.036, 0.038], [0, 0.036, 0.038], [-0.06, 0.036, 0.037], [-0.2, 0.025, 0.027], [-0.23, 0.026, 0.024], [-0.27, 0.021, 0.04, 0.004], [-0.31, 0.019, 0.038, 0.006], [-0.345, 0.014, 0.024, 0.006], [-0.352, 0.001, 0.001, 0.006]], 12), ball(0.013, '#f0f0f0', 0, -0.275, -0.043, 0.9, 2.3, 0.9, 8))],
    thigh: ['pants', skin([[0.05, 0.05, 0.06], [0, 0.088, 0.096], [-0.12, 0.085, 0.09], [-0.3, 0.066, 0.07], [-0.43, 0.057, 0.061], [-0.47, 0.04, 0.045]], 14)],
    shin: ['pants', skin([[0.05, 0.042, 0.046], [0, 0.057, 0.061], [-0.12, 0.06, 0.066, -0.01], [-0.3, 0.052, 0.056, -0.004], [-0.4, 0.056, 0.062], [-0.4, 0.001, 0.001]], 14)],
    shoe: [null, join(skin([[-0.38, 0.034, 0.04, 0], [-0.42, 0.042, 0.075, 0.03], [-0.45, 0.047, 0.125, 0.055], [-0.475, 0.05, 0.138, 0.06]], 14, () => '#2c3037'), skin([[-0.474, 0.053, 0.142, 0.06], [-0.5, 0.053, 0.142, 0.06], [-0.5, 0.001, 0.001, 0.06]], 14, () => '#eceae4'))],
  };
  const TWO = new Set(['upper', 'fore', 'thigh', 'shin', 'shoe']), group = new THREE.Group(), meshes = {}, ROUGH = { head: 0.52, fore: 0.52, hair0: 0.4, hair1: 0.4, shoe: 0.38, trim: 0.45, bag: 0.62 }, mats = {}, mat = (k) => (mats[ROUGH[k] || 0.88] ||= pbr({ vertexColors: true, roughness: ROUGH[k] || 0.88, envMapIntensity: 0.7 })); // skin, hair and shoes have a soft shine, cloth has none
  for (const [k, [key, g]] of Object.entries(PARTS)) { const m = (meshes[k] = new THREE.InstancedMesh(g, mat(k), max * (TWO.has(k) ? 2 : 1))); m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.castShadow = k !== 'face' && k !== 'trim'; if (key) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); group.add(m); }
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; { const g = cv.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(12,11,10,.4)'); f.addColorStop(0.5, 'rgba(12,11,10,.28)'); f.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }
  const blot = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), max); blot.frustumCulled = false; blot.renderOrder = 1; group.add(blot);

  // what the player may choose: six small numbers travel over the network
  const LOOK = {
    shirt: ['#f4f4f2', '#2b5fa8', '#b3262e', '#1f7a4d', '#e2a21b', '#5d3f8f', '#23282f', '#e8853a', '#58a7c9', '#d8d2c2'], pants: ['#23304a', '#2b2d31', '#6a6f76', '#8a7452', '#3f5a80', '#1d1e20'],
    skin: ['#8d5a3b', '#a9714c', '#c68c62', '#d9a57c', '#6f4329'], hair: ['#15110f', '#2a1c15', '#4a2f1e', '#6b3a1c'], style: [0, 1], bag: ['#1d4d8f', '#2b2d31', '#a3262c', '#2f6f4e', '#d07a22', ''], // '' = no bag
  }, KEYS = ['shirt', 'pants', 'skin', 'hair', 'style', 'bag'];
  const colours = (l) => Object.fromEntries(KEYS.map((k, i) => [k, LOOK[k][(l?.[i] || 0) % LOOK[k].length]]));

  // ---------- poses ---------- angles in radians; + swings a limb forward
  const mix = (a, b, k) => a + (b - a) * k, REST = { hl: 0, hr: 0, kl: 0, kr: 0, sl: 0, sr: 0, el: 0.12, er: 0.12, ol: 0.09, or: 0.09, lean: 0, twist: 0, drop: 0, nod: 0 };
  const A = { stand: 0, jump: 1, ride: 2, hidden: 3, bat: 4, swing: 5, bowl: 6, kick: 7, throw: 8, wave: 9, dance: 10, clap: 11, ready: 12, dive: 13 };
  function pose(p, t) { // p.a = action, p.at = seconds since it began, p.s = ground speed, p.ph = stride
    const s = Math.abs(p.s || 0), run = Math.min(1, Math.max(0, (s - 2.2) / 3)), go = Math.min(1, s / 1.4), w = Math.sin(p.ph), k = p.at, q = { ...REST };
    const amp = go * mix(0.5, 0.95, run); q.hl = w * amp; q.hr = -w * amp; q.kl = go * (0.12 + Math.max(0, Math.cos(p.ph)) * mix(0.75, 1.65, run)); q.kr = go * (0.12 + Math.max(0, -Math.cos(p.ph)) * mix(0.75, 1.65, run));
    q.sl = -w * amp * 0.85; q.sr = w * amp * 0.85; q.el = q.er = mix(0.14, mix(0.3, 1.5, run), go); q.lean = go * mix(0.03, 0.17, run); q.twist = w * go * 0.1; q.drop = go * (Math.abs(w) * mix(0.03, 0.055, run)); if (!go) { q.sl += Math.sin(t * 1.7 + p.ph) * 0.02; q.lean = Math.sin(t * 1.4) * 0.008; }
    if (p.a === A.jump) Object.assign(q, { hl: 0.75, hr: -0.15, kl: 1.15, kr: 0.55, sl: -0.5, sr: 0.9, ol: 0.5, or: 0.5, el: 0.7, er: 0.7, lean: 0.08, drop: 0 });
    else if (p.a === A.ride) Object.assign(q, { hl: 1.28, hr: 1.28, kl: 1.38, kr: 1.38, sl: p.back ? 0.5 : 1.02, sr: p.back ? 0.5 : 1.02, el: p.back ? 0.9 : 0.3, er: p.back ? 0.9 : 0.3, ol: 0.2, or: 0.2, lean: 0.22, twist: 0, drop: 0, spread: 0.24 });
    else if (p.a === A.bat || p.a === A.swing) { const r = p.a === A.swing ? Math.min(1, k / 0.2) : 0, u = p.a === A.swing ? Math.min(1, Math.max(0, (k - 0.5) / 0.4)) : 0; Object.assign(q, { hl: 0.28, hr: 0.12, kl: 0.42, kr: 0.38, lean: 0.3 - r * 0.15, drop: 0.05, twist: mix(0.6, -0.75, r), sl: mix(0.35, 1.75, r - u * 0.3), sr: mix(0.3, 1.6, r - u * 0.3), el: 0.55, er: 0.75, ol: -0.2, or: -0.25, spread: 0.2 }); }
    else if (p.a === A.bowl) { const r = Math.min(1, k / 0.55); Object.assign(q, { sr: mix(-1.2, 5.1, r), er: 0.05, sl: mix(2.6, -0.4, r), hl: mix(0.9, 0.5, r), hr: mix(-0.3, -0.5, r), kl: 0.2, kr: 0.6, lean: mix(-0.15, 0.4, r) }); }
    else if (p.a === A.kick) { const r = k < 0.12 ? k / 0.12 : 1; Object.assign(q, { hr: mix(-0.9, 1.2, r) * Math.max(0, 1 - Math.max(0, k - 0.3) * 4), kr: mix(1.4, 0.1, r), hl: -0.1, kl: 0.25, sl: 0.8, sr: -0.6, ol: 0.5, or: 0.4, lean: -0.08 }); }
    else if (p.a === A.throw) { const r = Math.min(1, k / 0.25); Object.assign(q, { sl: mix(1.4, 2.7, r), sr: mix(1.3, 2.8, r), el: mix(1.8, 0.2, r), er: mix(1.9, 0.15, r), ol: -0.1, or: -0.05, kl: 0.4 * (1 - r), kr: 0.4 * (1 - r), hl: 0.2 * (1 - r), hr: 0.2 * (1 - r), drop: 0.06 * (1 - r) }); }
    else if (p.a === A.wave) Object.assign(q, { sr: 2.75, er: 0.5 + Math.sin(k * 11) * 0.4, or: 0.35 });
    else if (p.a === A.clap) { const v = Math.sin(k * 14) * 0.12; Object.assign(q, { sl: 1.05, sr: 1.05, el: 0.95, er: 0.95, ol: -0.16 + v, or: -0.16 + v }); }
    else if (p.a === A.dance) { const b = Math.sin(k * 7); Object.assign(q, { hl: Math.max(0, b) * 0.7, hr: Math.max(0, -b) * 0.7, kl: Math.max(0, b) * 1.1 + 0.15, kr: Math.max(0, -b) * 1.1 + 0.15, sl: 2.4 + b * 0.4, sr: 2.4 - b * 0.4, el: 0.7, er: 0.7, ol: 0.35, or: 0.35, twist: b * 0.35, drop: 0.03 + Math.abs(Math.cos(k * 7)) * 0.05 }); }
    else if (p.a === A.ready) Object.assign(q, { hl: 0.55, hr: 0.55, kl: 1, kr: 1, sl: 0.75, sr: 0.75, el: 0.7, er: 0.7, lean: 0.42, drop: 0.16, spread: 0.2 });
    return q;
  }

  const M = {}, T = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), at = (out, parent, x, y, z, rx = 0, ry = 0, rz = 0) => { T.makeRotationFromEuler(E.set(rx, ry, rz)).setPosition(x, y, z); return (M[out] ||= new THREE.Matrix4()).multiplyMatrices(parent, T); };
  const SIZE = V(0.95, 0.95, 0.95), NONE = new THREE.Matrix4().makeScale(0, 0, 0), root = new THREE.Matrix4(), hands = new Map();
  // list: { x, y, z(north), h, a, at, s, ph, look, floor, roll }
  function draw(list, t) {
    const n = Math.min(max, list.length), put = (k, i, m, col) => { const o = meshes[k]; m.toArray(o.instanceMatrix.array, i * 16); if (col) c.set(col).toArray(o.instanceColor.array, i * 3); };
    hands.clear(); let long = 0, short = 0, i = 0;
    for (const p of list) {
      if (i >= n) break; if (p.a === A.hidden) continue; const q = pose(p, t), l = (p.col ||= colours(p.look)), sit = p.a === A.ride;
      T.makeRotationFromEuler(E.set(0, -p.h, p.roll || 0)); root.copy(T).scale(SIZE).setPosition(p.x, p.y, -p.z);
      const drop = sit ? HIP - 0.06 : q.drop, hip = at('hip', root, 0, HIP - drop, 0), body = at('body', hip, 0, 0, 0, -q.lean, q.twist), head = at('head', body, 0, NECK, 0, q.lean * 0.8 - q.nod, -q.twist * 0.8);
      put('pelvis', i, hip, l.pants); put('torso', i, body, l.shirt); put('trim', i, body); put('bag', i, l.bag ? body : NONE, l.bag || '#fff'); put('head', i, head, l.skin); put('face', i, head); if (l.style) put('hair1', long++, head, l.hair); else put('hair0', short++, head, l.hair);
      for (const [s, j, hp, kn, sh, el, ou] of [[-1, 0, q.hl, q.kl, q.sl, q.el, q.ol], [1, 1, q.hr, q.kr, q.sr, q.er, q.or]]) {
        const th = at('th', hip, s * 0.092, -0.04, 0, hp, 0, s * (q.spread || 0.02)), kn2 = at('kn', th, 0, -LEG, 0, -kn), up = at('up', body, s * 0.192, 0.432, 0, sh, 0, s * ou), lo = at('lo', up, 0, -ARM, 0, el), k = i * 2 + j;
        put('thigh', k, th, l.pants); put('shin', k, kn2, l.pants); put('shoe', k, kn2); put('upper', k, up, l.shirt); put('fore', k, lo, l.skin); if (s > 0) hands.set(p, lo.clone());
      }
      T.makeTranslation(p.x, (p.floor ?? p.y) + 0.03, -p.z).toArray(blot.instanceMatrix.array, i * 16); i++;
    }
    for (const [k, m] of Object.entries(meshes)) { m.count = k === 'hair1' ? long : k === 'hair0' ? short : i * (TWO.has(k) ? 2 : 1); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } blot.count = i; blot.instanceMatrix.needsUpdate = true;
  }
  return { group, draw, A, LOOK, KEYS, hands };
};
