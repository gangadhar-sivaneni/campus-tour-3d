// Turns CAMPUS (metres, east/north) into a three.js scene. East = +x, north = -z, up = +y.
async function buildScene(renderer, lite, step = async () => {}) { // step(what comes next) lets the page draw between the parts, so it never looks stuck
  const scene = new THREE.Scene(), look = Look(renderer, lite);
  await step('Looking at the sky');
  const { inside, closestOnSegment, dist } = Route, { canvas, texture, rnd, surface, clamp } = look;
  const matt = (o) => surface(o);
  const edgesOf = (poly) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const centre = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

  // ---------- sky and light ----------
  scene.fog = new THREE.Fog('#e2e9ea', 220, 1500);
  const probe = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((p) => { const l = new THREE.HemisphereLight(); l.position.set(...p); scene.add(l); return l; }); // the soft light of the photographed sky, one light per axis; weather.js fills them in
  const sun = new THREE.DirectionalLight('#ffefd6', 2.9);
  sun.position.set(210, 285, -200); // from the north-east, so the hospital and college fronts are lit
  sun.target.position.set(-30, 0, 40);
  sun.castShadow = true;
  const size = Math.min(renderer.capabilities.maxTextureSize, lite ? 3072 : 4096);
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -310, right: 310, top: 300, bottom: -300, near: 10, far: 900 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.35; sun.shadow.radius = 1.6;
  scene.add(sun, sun.target);
  const horizon = look.treeline(scene); await step('Getting the weather'); const weather = Weather({ renderer, scene, sun, probe, horizon, look, lite }); weather.set('sun', true);

  // ---------- one instanced box for almost everything with straight edges ----------
  const boxes = { matt: [], glass: [], detail: [], gloss: [], satin: [], glow: [] }; // detail = thin bars, skipped when too far away to see; gloss = polished tops, satin = polished sides, glow = lamps
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  // centre (east, height, north), size (along heading, up, across), heading in radians counter-clockwise from east
  function box(e, y, n, l, h, d, rot, color, kind = 'matt') {
    if (kind === 'matt' && [l, h, d].sort((a, b) => a - b)[1] <= 0.16) kind = 'detail';
    boxes[kind].push([new THREE.Matrix4().compose(P.set(e, y, -n), Q.setFromAxisAngle(UP, rot), S.set(l, h, d)), color]);
  }
  const glassMat = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0.55, envMapIntensity: 1.35 });
  const details = [], lods = [];
  function flushBoxes() { // one mesh per 70 m square, so anything behind you costs nothing
    const geo = new THREE.BoxGeometry(1, 1, 1), c = new THREE.Color(), mats = { matt: matt({}), detail: look.pbr({ roughness: 0.55, envMapIntensity: 0.6 }), glass: glassMat, gloss: new THREE.MeshStandardMaterial({ roughness: 0.16, envMapIntensity: 0.26 }), satin: new THREE.MeshStandardMaterial({ roughness: 0.28, envMapIntensity: 0.42 }), glow: new THREE.MeshBasicMaterial() };
    for (const [kind, all] of Object.entries(boxes)) {
      const cells = {};
      for (const b of all) (cells[`${Math.round(b[0].elements[12] / 70)},${Math.round(b[0].elements[14] / 70)}`] ||= []).push(b);
      for (const list of Object.values(cells)) {
        const mesh = new THREE.InstancedMesh(geo, mats[kind], list.length);
        list.forEach(([m, col], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(col)); });
        mesh.castShadow = !/glass|glow|detail/.test(kind); mesh.receiveShadow = kind !== 'glass' && kind !== 'glow'; mesh.computeBoundingSphere();
        if (kind === 'detail') details.push(mesh);
        scene.add(mesh);
      }
    }
  }
  function sign(text, e, y, n, w, h, rot, { bg = null, fg = '#fff', weight = 700, font = '"Segoe UI", Arial, sans-serif', to = scene } = {}) {
    const H = 128, W = Math.round((H * w) / h), parts = Array.isArray(text) ? text : [[text, fg]], whole = parts.map((p) => p[0]).join('');
    const t = texture(canvas(W, H, (g) => {
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
      g.textBaseline = 'middle';
      let px = 104; do g.font = `${weight} ${px}px ${font}`; while (g.measureText(whole).width > W * 0.94 && --px > 10);
      let x = (W - g.measureText(whole).width) / 2; for (const [p, col] of parts) { g.fillStyle = col; g.fillText(p, x, H / 2 + 4); x += g.measureText(p).width; }
    }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), look.pbr({ map: t, transparent: !bg, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(e, y, -n); m.rotation.y = rot; to.add(m);
  }
  function board(e, y, n, w, h, rot, px, draw) { // a painted board: draw(g, W, H) on a canvas of px pixels per metre
    const W = Math.round(w * px), H = Math.round(h * px), f = (g, s, x, yy, size, max, weight = 700) => { do g.font = `${weight} ${size}px "Segoe UI", Arial, sans-serif`; while (g.measureText(s).width > max && --size > 6); g.fillText(s, x, yy); };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), look.pbr({ map: texture(canvas(W, H, (g) => { g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, W, H, f); })), polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(e, y, -n); m.rotation.y = rot; scene.add(m);
  }
  const tri = {}; // colour -> positions, for walls, roofs and gables
  const quad = (color, a, b, c, d) => (tri[color] ||= []).push(...a, ...b, ...c, ...a, ...c, ...d);
  function flushTriangles() {
    for (const [color, pos] of Object.entries(tri)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, matt({ color, side: THREE.DoubleSide }));
      m.castShadow = m.receiveShadow = true; scene.add(m);
    }
  }
  const pipes = {}; // colour -> round bars from a to b, each point [east, up, north]
  const bars = [], shapes = []; // everything that is not a box, kept so that it can be made solid below
  function rod(a, b, r, color, r2 = r) {
    bars.push([a, b, Math.max(r, r2)]);
    const p = new THREE.Vector3(a[0], a[1], -a[2]), q = new THREE.Vector3(b[0], b[1], -b[2]), g = new THREE.CylinderGeometry(r2, r, p.distanceTo(q), r > 0.08 ? 12 : 6, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize())); g.translate(...p.lerp(q, 0.5).toArray()); (pipes[color] ||= []).push(g);
  }
  const cards = new Map(); // see-through panels (gate leaves, razor wire): material -> upright quads from p to q
  function card(mat, p, q, y0, y1, repeat = 1) { const l = cards.get(mat) || cards.set(mat, { pos: [], uv: [] }).get(mat), v = [[p, y0, 0, 0], [q, y0, repeat, 0], [q, y1, repeat, 1], [p, y1, 0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { const [e, y, u, w] = v[i]; l.pos.push(e[0], y, -e[1]); l.uv.push(u, w); } }
  const cutMat = (w, h, draw, repeat) => look.pbr({ map: texture(canvas(w, h, draw), repeat), alphaTest: 0.35, side: THREE.DoubleSide });
  const discs = { matt: [], glow: [] }; // flat circles: soil round trunks, lily pads (matt) and ceiling lamps (glow, facing down)
  const disc = (e, y, n, r, color, kind = 'matt') => discs[kind].push([e, y, n, r, color]);
  function flushParts() {
    for (const [color, list] of Object.entries(pipes)) { const m = new THREE.Mesh(THREE.mergeGeometries(list), matt({ color })); m.castShadow = m.receiveShadow = true; scene.add(m); }
    for (const [mat, l] of cards) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(l.uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); }
    for (const [kind, list] of Object.entries(discs)) { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18).rotateX(kind === 'glow' ? Math.PI / 2 : -Math.PI / 2), kind === 'glow' ? new THREE.MeshBasicMaterial() : matt({}), list.length), c = new THREE.Color(); list.forEach(([e, y, n, r, col], i) => { m.setMatrixAt(i, M.makeScale(r, 1, r).setPosition(e, y, -n)); m.setColorAt(i, c.set(col)); }); m.receiveShadow = kind === 'matt'; scene.add(m); }
  }
  function flat(poly, y, material, hole) {
    const s = new THREE.Shape(poly.map((p) => new THREE.Vector2(...p)));
    if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p))));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.renderOrder = 1 - Math.min(0.9, y); scene.add(m); // ground is drawn last and top layer first, so hidden layers cost nothing
    return m;
  }

  await step('Laying roads and lawns');
  // ---------- ground ----------
  const groundMat = look.ground, mats = {};
  const { at: [bx, by], rx, ry, deep, north, steps, tread, rim } = CAMPUS.bowl, bowlW = bx - rx, bowlE = (n) => bx + rx + 6 * Math.max(0, (n - by) / (north - by)), bowlHole = [[bowlW - 1.8, north], ...rim(steps * tread), [bowlE(north) + 1.8, north]];
  function dip([e, n]) { // height of open ground at a point: 0 everywhere except the south end of the cricket ground
    if (n >= north) return 0;
    if (n <= by) { for (let i = 0; i <= steps; i++) if (Math.hypot((e - bx) / (rx + i * tread), (n - by) / (ry + i * tread)) < 1) return deep * (i / steps - 1); return 0; }
    const t = (north - n) / (north - by); return -deep * t * t * (3 - 2 * t) * Math.min(1, Math.max(0, 1 + Math.min(e - bowlW, bowlE(n) - e) / 1.8));
  }
  flat([[-4000, -4000], [4000, -4000], [4000, 4000], [-4000, 4000]], 0, groundMat('earth'), bowlHole);
  const jcb = CAMPUS.buildings.find((b) => b.id === 'jc'), JW = wallTools(jcb.poly[0], jcb.poly[1], area(jcb.poly) > 0 ? 1 : -1), jm = JW.L / 2, AU = { rows: 9, rise: 0.325, deep: 0.78, front: 14.1, turn: 7.8, wing: 4.8, aisle: 1, back: 7.74, floor: jcb.lift, foot: 15.2, pit: 0.975, gap: 4.6, steps: 5, tread: 0.32 }; // metres, measured from the student video at 3:22-3:30: nine white rows from a brick floor `pit` below the stage up to 1.95 m above it, `gap` between seats and stage, terrace at 0.9 m, brick ramp down to `foot`, small steps at both ends. Depth and width of the sunken floor corrected by the user
  const auAt = (g, l, s) => JW.at(jm + g * (l === null ? AU.turn + s * 0.4142 : AU.turn + (l + s) * 0.7071), l === null ? AU.front - s : AU.front + (l - s) * 0.7071), auEnd = AU.wing + AU.steps * AU.tread; // s = metres behind the front row (negative: towards the stage), l = metres along the turned part, null = its corner
  // Kerbed roads and the parking lie about 15 cm lower than the lawns and paving beside them, as filmed. They are painted on a mask (see `sunk` in materials.js) and drawn on their own bed.
  const sunkPaths = CAMPUS.paths.filter((p) => p.kerb || p.sunk), sunkYards = CAMPUS.ground.filter((g) => g.kind === 'asphalt' || g.sunk), MASK = { w: -268, s: -223, e: -116, n: 8, k: 8 };
  const maskCtx = (() => { const { w, s, e, n, k } = MASK, c = canvas((e - w) * k, (n - s) * k, (g) => {
    const X = (p) => (p[0] - w) * k, Y = (p) => (n - p[1]) * k, trace = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p)))); }; g.lineJoin = 'round';
    for (const want of ['concrete', 'asphalt']) { g.fillStyle = g.strokeStyle = want === 'asphalt' ? '#f00' : '#0f0'; for (const y of sunkYards) if (y.kind === want) { trace(y.poly); g.fill(); } for (const p of sunkPaths) if (p.kind === want) { trace(p.pts); g.lineWidth = p.w * k; g.stroke(); } }
    g.fillStyle = '#000'; for (const y of CAMPUS.ground) if (y.kind === 'stamp') { trace(y.poly); g.fill(); } g.beginPath(); g.arc(X(CAMPUS.fountain.at), Y(CAMPUS.fountain.at), CAMPUS.fountain.r * k, 0, 7); g.fill(); // porch paving and the fountain island stay up
    g.globalCompositeOperation = 'lighter'; g.fillStyle = '#00f'; trace([auAt(-1, null, AU.back), auAt(-1, AU.wing, AU.back), auAt(-1, AU.wing, 0), auAt(-1, auEnd, 0), auAt(-1, auEnd, -AU.gap), auAt(-1, null, -AU.gap), auAt(1, null, -AU.gap), auAt(1, auEnd, -AU.gap), auAt(1, auEnd, 0), auAt(1, AU.wing, 0), auAt(1, AU.wing, AU.back), auAt(1, null, AU.back)]); g.fill(); g.globalCompositeOperation = 'source-over'; // sunken floor of the open auditorium
  }), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; look.sunk.map.value = t; look.sunk.box.value.set(w, s, 1 / (e - w), 1 / (n - s)); return c.getContext('2d'); })();
  const maskPx = maskCtx.getImageData(0, 0, maskCtx.canvas.width, maskCtx.canvas.height), isSunk = ([e, n]) => { const x = Math.round((e - MASK.w) * MASK.k), y = Math.round((MASK.n - n) * MASK.k); if (x < 0 || y < 0 || x >= maskPx.width || y >= maskPx.height) return 0; const i = (y * maskPx.width + x) * 4; return maskPx.data[i] > 127 ? 1 : maskPx.data[i + 1] > 127 ? 2 : 0; }; // 1 = tarmac, 2 = concrete, 0 = not sunk
  const bed = (p) => { let y = 0; for (const [e, n, r0, r1] of CAMPUS.joints) { const t = Math.min(1, Math.max(0, (r1 - dist(p, [e, n])) / (r1 - r0))); y = Math.max(y, 0.15 * t * t * (3 - 2 * t)); } return 0.004 + y; };
  { // the road bed: a 1.5 m grid under everything on the mask
    const pos = [], uv = [], cells = [[], []], id = {}, q = 1.5, at = (i, j) => (id[`${i},${j}`] ??= (() => { const p = [MASK.w + i * q, MASK.s + j * q]; pos.push(p[0], bed(p), -p[1]); uv.push(...p); return pos.length / 3 - 1; })());
    for (let i = 0; i < (MASK.e - MASK.w) / q; i++) for (let j = 0; j < (MASK.n - MASK.s) / q; j++) { let on = 0; for (let a = 0; a <= 4; a++) for (let c = 0; c <= 4; c++) on |= isSunk([MASK.w + (i + a / 4) * q, MASK.s + (j + c / 4) * q]); if (on) { const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const k of [0, 1]) if (on & (k + 1)) cells[k].push(a, c, d, a, d, e); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(cells.flat()); g.computeVertexNormals(); for (const [k, kind, mode] of [[0, 'asphalt', 'road'], [1, 'concrete', 'park']]) { const part = g.clone(); part.setIndex(cells[k]); const m = new THREE.Mesh(part, groundMat(kind, mode)); m.receiveShadow = true; m.renderOrder = 0.05; scene.add(m); } // after everything that stands on it, so hidden tarmac costs nothing
  }
  const frays = {}, soft = /redearth|dust|dry|field|soil|lawn|turf|clay/; // natural ground has no ruled edge: a frayed strip runs along every border
  function fray(kind, line, out, w, y, closed) { // out(i) = unit vector away from the patch at point i
    const f = frays[kind] ||= { pos: [], uv: [], col: [] }, n = line.length;
    for (let i = 0; i < n - (closed ? 0 : 1); i++) { const j = (i + 1) % n, [a, b] = [line[i], line[j]], [p, q] = [out(i), out(j)], v = [[a, 1], [b, 1], [[b[0] + q[0] * w, b[1] + q[1] * w], 0], [[a[0] + p[0] * w, a[1] + p[1] * w], 0]]; const up = (b[0] - a[0]) * (v[2][0][1] - a[1]) - (b[1] - a[1]) * (v[2][0][0] - a[0]) > 0; for (const k of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [c, t] = v[k]; f.pos.push(c[0], y, -c[1]); f.uv.push(...c); f.col.push(1, 1, 1, t); } }
  }
  CAMPUS.ground.forEach((g, i) => { if (g.dip || sunkYards.includes(g)) return;
    flat(g.poly, 0.03 + i * 0.003, groundMat(g.kind)); if (!soft.test(g.kind)) return;
    const o = -Math.sign(area(g.poly)), N = g.poly.length; fray(g.kind, g.poly, (k) => { const a = norm(g.poly[(k + N - 1) % N], g.poly[k]), b = norm(g.poly[k], g.poly[(k + 1) % N]), q = [a[0] + b[0], a[1] + b[1]], l = Math.max(0.7, Math.hypot(...q)); return [(q[0] / l) * o, (q[1] / l) * o]; }, 1.6, 0.0315 + i * 0.003, true);
  });

  { // the dip itself: grass running down to red earth, then black granite steps up to the paving
    const pos = [], uv = [], idx = [], rows = 14, cols = [-1.8, 0, 0.12, 0.3, 0.5, 0.7, 0.88, 1, 1.8], put = (g, mat) => { g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); return m; };
    for (let j = 0; j <= rows; j++) { const n = north + ((by - north) * j) / rows, w = bowlE(n) - bowlW; cols.forEach((c, i) => { const e = i ? i === cols.length - 1 ? bowlE(n) + 1.8 : bowlW + c * w : bowlW - 1.8; pos.push(e, dip([e, n]) + 0.06, -n); uv.push(e, n); if (i && j) { const k = j * cols.length + i, l = cols.length; idx.push(k - l - 1, k - 1, k, k - l - 1, k, k - l); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); put(g, groundMat('turf'));
    const line = [[bowlW, -144.6], [-180, -146.8], [-163, -149.4], [-130, -153.8], [-114, -153.8], [bx + rx, -151]], y = -deep; flat(rim(0), y + 0.04, groundMat('redearth')); flat([...line.slice(0, 3), [bowlW, by - 0.4]], y + 0.075, groundMat('redearth')); flat([line[2], line[3], line[4], line[5], [bx + rx, by], [-162, by]], y + 0.06, groundMat('turf'));
    fray('turf', line.slice(2), () => [0.1, -1], 1.5, y + 0.065, false); fray('redearth', line.slice(0, 3), () => [-0.1, 1], 1.3, y + 0.08, false);
    // steps
    const P = [], C = [], col = new THREE.Color(), face = (a, b, c, d2, hex) => { col.set(hex); for (const v of [a, b, c, a, c, d2]) { P.push(v[0], v[1], -v[2]); C.push(col.r, col.g, col.b); } }, n = 84, at = (k) => rim(k, n), h = deep / steps;
    for (let i = 0; i < steps; i++) { const a = at(i * tread), b = at((i + 1) * tread + (i === steps - 1 ? 0.5 : 0)), lo = y + i * h + (i ? 0 : 0), hi = i === steps - 1 ? 0.095 : lo + h; for (let j = 0; j < n; j++) { const q = (j * 5 + i * 3) % 4; face([a[j][0], lo, a[j][1]], [a[j + 1][0], lo, a[j + 1][1]], [a[j + 1][0], hi, a[j + 1][1]], [a[j][0], hi, a[j][1]], ['#15171a', '#1b1d20', '#17191c', '#1e2023'][q]); face([a[j][0], hi, a[j][1]], [a[j + 1][0], hi, a[j + 1][1]], [b[j + 1][0], hi, b[j + 1][1]], [b[j][0], hi, b[j][1]], ['#4a4c4d', '#525455', '#45474a', '#4e5052'][q]); } }
    const st = new THREE.BufferGeometry(); st.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); st.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); put(st, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.35, side: THREE.DoubleSide })).castShadow = true;
    for (const e of [bowlW - 0.9, bx + rx + 0.9]) box(e, -0.26, by + 0.2, 2.5, 0.86, 0.5, 0, '#1b1d20', 'satin'); // granite block closing each end
    for (const q of [0.24, 0.5, 0.76]) { const a = Math.PI * (1 + q); for (let i = 0; i < steps; i++) { const k = i * tread - 0.17, e = bx + Math.cos(a) * (rx + k), nn = by + Math.sin(a) * (ry + k); box(e, y + (i + 0.25) * h, nn, 1.3, h / 2, 0.34, Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx), '#a29d92'); } } // half steps to walk down
  }

  // roads as mitred ribbons
  function ribbon(pts, w, y, mat) {
    const pos = [], uv = [], idx = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const n1 = norm(a, p), n2 = norm(p, b), n = i === 0 ? n2 : i === pts.length - 1 ? n1 : [n1[0] + n2[0], n1[1] + n2[1]];
      const l = Math.hypot(...n) || 1, k = (w / 2) * Math.min(1.6, i === 0 || i === pts.length - 1 ? 1 : 2 / l);
      for (const s of [1, -1]) { const e = p[0] + (n[0] / l) * k * s, q = p[1] + (n[1] / l) * k * s; pos.push(e, y, -q); uv.push(e, q); }
      if (i) { const j = i * 2; idx.push(j - 2, j - 1, j, j - 1, j + 1, j); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.material.side = THREE.DoubleSide; m.renderOrder = 1 - Math.min(0.9, y); scene.add(m);
    return m;
  }
  function norm(a, b) { const l = dist(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }
  const layer = { dust: 0.125, path: 0.13, paver: 0.14, uni: 0.14, zig: 0.14, slab: 0.14, weave: 0.14, concrete: 0.15, worn: 0.155, asphalt: 0.16 };
  for (const p of CAMPUS.paths) if (p.verge) ribbon(p.pts, p.w + p.verge, 0.122, groundMat('dust')); // sandy shoulders
  for (const p of CAMPUS.paths) if (/dust|worn|path/.test(p.kind)) for (const [kind, w, y] of p.verge ? [['dust', p.w + p.verge, 0.1225], [p.kind, p.w, 0.1565]] : [[p.kind, p.w, layer[p.kind]]]) for (const s of [1, -1]) {
    const out = (i) => { const a = norm(p.pts[Math.max(0, i - 1)], p.pts[Math.max(1, i)]), b = norm(p.pts[Math.min(i, p.pts.length - 2)], p.pts[Math.min(i + 1, p.pts.length - 1)]), q = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...q) || 1; return [(q[0] / l) * s, (q[1] / l) * s, 2 / l]; };
    fray(kind, p.pts.map((v, i) => { const o = out(i), k = (w / 2 - 0.35) * Math.min(1.6, o[2]); return [v[0] + o[0] * k, v[1] + o[1] * k]; }), out, 1.3, y, false);
  }
  for (const [kind, f] of Object.entries(frays)) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', f.pos, 3], ['uv', f.uv, 2], ['color', f.col, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.pos.map((_, i) => +(i % 3 === 1)), 3)); const m = new THREE.Mesh(g, look.fringe(kind)); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m); }
  CAMPUS.paths.forEach((p, i) => { if (p.kind !== 'none' && !sunkPaths.includes(p)) ribbon(p.pts, p.w, layer[p.kind] + i * 0.0005, groundMat(p.kind)); });

  await step('Setting the kerbs');
  // ---------- kerbs ---------- black and white stones, as seen along the hospital garden and the college front
  // One unbroken row: stones share their end faces, corners are mitred, and a second row is never laid beside one that is there already.
  const kerbed = [], kerbPos = [], kerbCol = [], kerbCells = new Map(), KW = 0.1; // kerbed = where stones stand
  function kerbRow(pts, { closed = false, base = () => 0.09, skip = () => false, len = 0.95, dark = '#33383e', light = '#d6d3c9' } = {}) {
    pts = pts.filter((p, i) => !i || dist(p, pts[i - 1]) > 0.05); if (closed && dist(pts[0], pts.at(-1)) < 0.05) pts.pop(); const n = pts.length, own = kerbed.length, at = (i) => pts[(i + n) % n], dirs = pts.map((p, i) => { const q = at(i + 1), L = dist(p, q) || 1; return [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; });
    const side = (i) => { const a = closed || i > 0 ? dirs[(i - 1 + n) % n] : dirs[i], b = closed || i < n - 1 ? dirs[i % n] : dirs[i - 1], m = [-(a[1] + b[1]), a[0] + b[0]], l = Math.hypot(...m) || 1, k = Math.min(2.2, 1 / Math.max(0.3, (-a[1] * m[0] + a[0] * m[1]) / l)); return [(m[0] / l) * k, (m[1] / l) * k]; }; // across the row, longer at a corner so both sides meet
    const cuts = []; let run = 0; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i), b = at(i + 1), L = dist(a, b), sa = side(i), sb = side(closed ? (i + 1) % n : i + 1), nn = [-dirs[i][1], dirs[i][0]], count = Math.max(1, Math.round(L / len)); for (let k = 0; k < count; k++) { const f = k / count, g = (k + 1) / count, P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; cuts.push([P(f), k ? nn : sa, P(g), k === count - 1 ? sb : nn, run++, i]); } }
    const c = new THREE.Color(), prof = [[-1, -0.15], [-1, 0.12], [-0.8, 0.15], [0.8, 0.15], [1, 0.12], [1, -0.15]], show = cuts.map(([p, , q, , , i]) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return !skip(m, i) && !kerbed.slice(0, own).some((k) => Math.abs(k[0] - m[0]) < 0.62 && Math.abs(k[1] - m[1]) < 0.62); });
    for (let i = 0; i < cuts.length; i++) if (show[i] && !show[i - 1]) { let j = i; while (show[j + 1]) j++; if (j - i < 2 && !(closed && (i === 0 || j === cuts.length - 1))) for (let k = i; k <= j; k++) show[k] = false; i = j; } // no odd stone or two left over between openings
    cuts.forEach(([p, u, q, w, k], i) => {
      if (!show[i]) return; const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], y = base(m), V = ([s, h], o, v) => [o[0] + v[0] * s * KW, y + h, -(o[1] + v[1] * s * KW)], put = (...t) => { for (const v of t) kerbPos.push(...v); c.set(k % 2 ? dark : light); for (let j = 0; j < t.length; j++) kerbCol.push(c.r, c.g, c.b); };
      for (let j = 0; j < 5; j++) { const [A, B, C, D] = [V(prof[j], p, u), V(prof[j], q, w), V(prof[j + 1], q, w), V(prof[j + 1], p, u)]; put(A, C, B, A, D, C); }
      for (const [o, v, open, flip] of [[p, u, closed ? !show[(i - 1 + cuts.length) % cuts.length] : !show[i - 1], 0], [q, w, closed ? !show[(i + 1) % cuts.length] : !show[i + 1], 1]]) if (open) for (let j = 1; j < 5; j++) { const t = [V(prof[0], o, v), V(prof[j], o, v), V(prof[j + 1], o, v)]; put(...(flip ? t : t.reverse())); } // end faces only where a row ends
      kerbed.push(m); const key = `${Math.floor(m[0] / 2)},${Math.floor(m[1] / 2)}`; (kerbCells.get(key) || kerbCells.set(key, []).get(key)).push([p, q, y + 0.15]);
    });
  }
  const kerbTop = (p) => { let y = null; const i = Math.floor(p[0] / 2), j = Math.floor(p[1] / 2); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const [u, v, h] of kerbCells.get(`${i + a},${j + b}`) || []) if (dist(p, closestOnSegment(p, u, v)) < 0.17) y = Math.max(y ?? -9, h); return y; }; // you step onto a kerb, not through it
  const kerb = (pts, closed) => kerbRow(pts, { closed });
  function roadKerbs(road) { // both edges of a road, left open wherever another path joins
    const off = road.w / 2 + 0.1, P = road.pts.filter((p, i) => !i || dist(p, road.pts[i - 1]) > 0.05), loop = !!road.edge; if (loop && dist(P[0], P.at(-1)) < 0.05) P.pop(); const n = P.length;
    for (const s of road.edge ? [1] : [-1, 1]) {
      const line = P.map((p, i) => { const a = loop || i ? norm(P[(i - 1 + n) % n], p) : norm(p, P[1]), b = loop || i < n - 1 ? norm(p, P[(i + 1) % n]) : a, m = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...m) || 1, k = off / Math.max(0.35, (a[0] * m[0] + a[1] * m[1]) / l); return [p[0] + (m[0] / l) * s * k, p[1] + (m[1] / l) * s * k]; });
      kerbRow(line, { closed: loop, len: 0.9, light: '#c9c5b9', base: (p) => bed(p) + 0.08, skip: (p, i) => CAMPUS.paths.some((q) => q.pts.some((v, j) => j && !(q === road && Math.abs(j - 1 - i) < 2) && dist(p, closestOnSegment(p, q.pts[j - 1], v)) < Math.max(q.w, 3) / 2 + (q === road ? 0 : 0.35))) || dist(p, CAMPUS.fountain.at) < CAMPUS.fountain.r + 0.6 || CAMPUS.ground.some((g) => (g.kind === 'stamp' || (!road.edge && g.kind === 'asphalt')) && inside(p, g.poly)) });
    }
  }
  const yards = CAMPUS.ground.filter((g) => g.kind === 'asphalt'); // open tarmac is kerbed along its own outline
  CAMPUS.paths.filter((p) => p.kerb).forEach(roadKerbs); for (const g of yards) roadKerbs({ pts: [...g.poly, g.poly[0]], w: 0, edge: true });
  kerb(CAMPUS.ground.filter((g) => g.kind === 'lawn')[1].poly, true);
  kerb([[-75, -113.4], [-49, -119.6]]); kerb([[-32, -123.6], [-6, -129.8]]);

  await step('Putting up the buildings');
  // ---------- buildings ----------
  // Every wall is described in its own frame: u along the wall, v up, d outwards.
  function wallTools(a, b, sideOut) {
    const L = dist(a, b), r = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(r), s = Math.sin(r), nx = s * sideOut, ny = -c * sideOut;
    const at = (u, d) => [a[0] + c * u + nx * d, a[1] + s * u + ny * d];
    return {
      L, at, face: Math.atan2(nx, -ny), rot: r, n: [nx, ny],
      local: (p) => [(p[0] - a[0]) * c + (p[1] - a[1]) * s, (p[0] - a[0]) * nx + (p[1] - a[1]) * ny],
      area: (u0, u1, d0, d1) => [at(u0, d0), at(u1, d0), at(u1, d1), at(u0, d1)],
      put(u, v, d, w, h, t, color, kind) { const [e, n] = at(u, d); box(e, v, n, w, h, t, r, color, kind); },
      text(str, u, v, d, w, h, o) { const [e, n] = at(u, d); sign(str, e, v, n, w, h, Math.atan2(nx, -ny), o); },
    };
  }
  function windowAt(W, u, v, w, h, { frame = '#f4f4f0', glass = '#4d6675', shade = null, bars = 2 } = {}) {
    W.put(u, v, 0.03, w, h, 0.12, frame);
    W.put(u, v, 0.07, w - 0.16, h - 0.16, 0.1, glass, 'glass');
    for (let i = 1; i <= bars; i++) W.put(u - w / 2 + (w * i) / (bars + 1), v, 0.1, 0.06, h - 0.1, 0.1, frame);
    if (shade) W.put(u, v + h / 2 + 0.14, 0.3, w + 0.5, 0.12, 0.6, shade);
  }
  const bays = (L, size) => { const n = Math.max(1, Math.round(L / size)), w = L / n; return Array.from({ length: n }, (_, i) => [w * (i + 0.5), w, i, n]); };

  const STYLES = {
    // Cream walls, pink ribs and bands, stepped parapet, dark windows; plain white stair bays at intervals.
    hospital: { wall: '#f2ead0', facade(W, b) {
      const H = b.floors * b.fh, pink = '#e6b59c';
      for (const [u, w, i, n] of bays(W.L, 4.4)) {
        const stair = i % 6 === 4 && n > 6;
        W.put(u - w / 2, H / 2 + 0.5, 0.25, 0.85, H + 1, 0.7, pink);
        if (stair) { W.put(u, H / 2 + 0.7, 0.12, w - 0.8, H + 1.4, 0.3, '#f8f5e8'); W.put(u, H + 1.45, 0.3, w + 0.2, 0.22, 1, '#e9e6dc'); }
        else { W.put(u, H + 0.35, 0.15, w, 0.9, 0.4, '#f2ead0'); W.put(u, H + 0.95, 0.2, w * 0.45, 0.4, 0.5, pink); }
        for (let f = 0; f < b.floors; f++) {
          const v = f * b.fh + 2;
          if (b.id === 'hospital' && W.isFront && f === 0 && Math.abs(u - W.porch) < 6) continue;
          if (stair) { windowAt(W, u - 0.8, v + 0.3, 0.8, 1.1, { bars: 0 }); windowAt(W, u + 0.8, v + 0.3, 0.8, 1.1, { bars: 0 }); }
          else {
            windowAt(W, u, v, 1.7, 1.25, { frame: '#d8a78f', glass: '#2f3a40', bars: 1 });
            if ((i * 7 + f * 3) % 9 === 0) W.put(u + 1.45, v - 0.5, 0.45, 0.8, 0.6, 0.4, '#f1f1ee'); // air conditioners
          }
          if (f) W.put(u, f * b.fh - 0.05, 0.14, w, 0.55, 0.28, pink);
        }
      }
      W.put(W.L / 2, 0.35, 0.2, W.L, 0.7, 0.3, '#d9a78e');
    } },
    // White centre with yellow columns; then lavender, blue-grey and cream bays, mirrored, with grey frames at the ends.
    aims: { wall: '#dddbe4', facade(W, b) {
      const H = b.floors * b.fh, grey = '#8a92a3', cream = '#f3efcf', lav = '#d5d3df', win = { frame: '#f8f8f5', glass: '#56646c', shade: '#c9cad2', bars: 2 };
      const row = (u, skip) => { for (let f = 0; f < b.floors; f++) if (!skip || f) windowAt(W, u, f * b.fh + 2.1, 2.3, 1.5, win); };
      if (W.side === 1 || W.side === 2) { // towards the cricket ground: white upper floors over bare cement, as the drone video shows
        W.put(W.L / 2, b.fh * 4.05, 0.03, W.L, b.fh * 1.9, 0.1, '#dfe5ee'); W.put(W.L / 2, b.fh * 1.55, 0.02, W.L, b.fh * 3.1, 0.08, '#c2bfb7'); bays(W.L, 5.4).forEach(([u, w, i]) => { W.put(u - w / 2, H / 2, 0.08, 0.5, H, 0.16, i % 3 ? '#cfccc4' : '#e4e6ea'); row(u); }); W.put(W.L / 2, H + 0.45, 0.05, W.L, 0.9, 0.3, '#e3e8f0'); return;
      }
      if (!W.isFront) {
        bays(W.L, 5.4).forEach(([u, w, i]) => { W.put(u, H / 2, 0.02, w, H, 0.08, [lav, cream, lav, '#a9b0bf'][i % 4]); W.put(u - w / 2, H / 2, 0.12, 0.7, H, 0.3, grey); row(u); });
        W.put(W.L / 2, H + 0.45, 0.05, W.L, 0.9, 0.3, grey); return;
      }
      const m = W.L / 2;
      for (const s of [-1, 1]) {
        let u = 7; const edge = [];
        for (const [w, col] of [[3.6, lav], [5, '#9aa2b3'], [4.4, cream], [5, lav], [m - 25, cream]]) {
          const c = m + s * (u + w / 2);
          W.put(c, H / 2, 0.02, w, H, 0.08, col); edge.push(u);
          if (w > 6) { row(m + s * (u + w * 0.27)); row(m + s * (u + w * 0.74)); } else row(c);
          u += w;
        }
        for (const e of edge.slice(1)) W.put(m + s * e, H / 2, 0.12, 0.75, H, 0.3, grey);
        const x0 = 25, w = m - 25, mid = m + s * (x0 + w * 0.74); // grey "E" frame at each end of the building
        for (const v of [b.fh, b.fh * 2 + 0.2, b.fh * 3 + 0.1]) W.put(v < 4 ? m + s * (x0 + w / 2) : mid, v, 0.3, v < 4 ? w : w * 0.52, 0.8, 0.6, grey);
        W.put(m + s * (x0 + w * 0.48), b.fh * 2.55, 0.3, 0.8, b.fh + 0.7, 0.6, grey);
        W.put(m + s * 6.3, H / 2 + 0.3, 0.3, 1.4, H + 0.6, 0.6, '#efbd4e'); // yellow columns
        row(m + s * 3.3, true);
      }
      W.put(m, H / 2 + b.fh / 2, 0.02, 11.2, H - b.fh, 0.08, '#f0f0f2');
      windowAt(W, m, b.fh + 2.1, 1.8, 1.7, win);
      W.put(m, H + 0.1, 0.3, 14, 1, 0.6, '#efbd4e');
      W.put(W.L / 2, H + 0.45, 0.02, W.L, 0.9, 0.3, grey);
      // entrance canopy and steps
      W.put(m, b.fh + 0.15, 2.6, 17, 0.9, 5.2, '#e9e8e4');
      W.put(m, b.fh + 0.25, 5.25, 14, 1.15, 0.12, '#2f63a8');
      W.text('ARUNDATHI INSTITUTE OF MEDICAL SCIENCES', m, b.fh + 0.25, 5.34, 13.8, 1.05, { bg: '#2f63a8' });
      for (const s of [-1, 1]) W.put(m + s * 6.3, b.fh / 2, 4.6, 1.2, b.fh, 0.8, '#efbd4e');
      for (let i = 0; i < 4; i++) W.put(m, 0.075 + i * 0.15, 6.4 - i * 0.4 - 1.2, 15, 0.15, 2.4 - i * 0.2, '#a5a39d');
      W.put(m, 0.3, 2, 15, 0.6, 4, '#a5a39d');
    } },
    // Main block, from the college's 360 photo: white tiled columns, tan panels, dark louvres, blue ribbon glass, white roof beam.
    mlr: { wall: '#b9bcc0', facade(W, b) {
      const H = b.floors * b.fh, white = '#eceef0', tan = ['#d8a07a', '#d1976f', '#dda885'];
      for (const [u, w, i, n] of bays(W.L, 6.2)) {
        const cw = w - 0.8, columns = i === n - 1 ? [u - w / 2, u + w / 2] : [u - w / 2];
        if (b.tower && W.isFront && Math.abs(u - W.L / 2) < 6.1) continue; // the glass tower stands here, see mainblock.js
        for (const c of columns) { if (b.tower && W.isFront && Math.abs(c - W.L / 2) < 6) continue; W.put(c, H / 2, 0.5, 0.8, H, 1, white); for (let y = 1.2; y < H; y += 1.2) W.put(c, y, 1.005, 0.8, 0.03, 0.02, '#a9adb1'); }
        for (let f = 0; f < b.floors; f++) {
          if (W.skip(u, f, 6.6)) continue;
          const v = f * b.fh, k = (i * 7 + f * 11 + ((i * f) % 5)) % 12, s = k % 2 ? 1 : -1, clear = b.tower && W.isFront && f === 1, ph = clear ? 1.15 : 1.62; // first floor in front: lower panels and real glass, so you can look out
          if (!f && W.isFront) { W.put(u, 0.62, -0.06, w, 1.24, 0.2, '#d3a27e'); W.put(u, 1.27, -0.1, w, 0.06, 0.36, '#1d1f21', 'gloss'); W.put(u, 3.3, 0.1, w, 0.4, 0.3, '#eceef0'); continue; }
          if (!f) { W.put(u, 2, 0.05, cw, 2.1, 0.1, '#2c4152', 'glass'); W.put(u, 0.48, 0.18, cw, 0.95, 0.3, tan[k % 3]); W.put(u, 3.25, 0.16, cw, 0.45, 0.3, '#d8dbde'); for (const x of [-0.25, 0.25]) W.put(u + x * cw, 2, 0.12, 0.07, 2.1, 0.08, '#dfe3e6'); continue; }
          const lw = cw * [0.3, 0.42, 0.55][k % 3], pw = cw - lw, lu = u + (s * pw) / 2; // dark louvre beside a tan panel
          W.put(u - (s * lw) / 2, v + ph / 2 - 0.01, 0.24, pw - 0.04, ph, 0.4, tan[(k + f) % 3]); W.put(u - (s * lw) / 2, v + ph / 2 - 0.01, 0.445, 0.03, ph, 0.01, '#b07d5a');
          W.put(lu, v + ph / 2 - 0.01, 0.12, lw, ph, 0.16, '#2f2f33'); for (let q = 0; q < (clear ? 4 : 6); q++) W.put(lu, v + 0.13 + q * 0.27, 0.26, lw - 0.06, 0.13, 0.12, '#66656a');
          if (!clear) W.put(u, v + 2.5, 0.06, cw, 1.72, 0.1, k % 4 ? '#2c5f8a' : '#3a719c', 'glass'); W.put(u, v + 2.5, 0.12, cw, 0.05, 0.06, '#c9d3da');
          for (const x of [-0.5, -0.17, 0.17, 0.5]) W.put(u + x * (cw - 0.1), v + 2.5, 0.13, 0.08, 1.72, 0.1, '#dbe1e5');
          if (k % 5 === 1) W.put(u - s * cw * 0.33, v + 2.5, 0.16, cw * 0.32, 1.72, 0.12, white);
          if (k % 5 === 3) W.put(u + s * cw * 0.3, v + 2.12, 0.42, cw * 0.27, 0.06, 0.6, '#5b94bd', 'glass'); // a window pushed open
          if (k === 6) W.put(u + s * cw * 0.2, v + 1.9, 0.6, 0.85, 0.6, 0.36, '#f1f1ee');
        }
      }
      W.put(W.L / 2, H + 0.28, 0.75, W.L + 1.6, 0.4, 2.6, '#f1f0eb'); W.put(W.L / 2, H + 0.02, 1.95, W.L + 1.6, 0.14, 0.12, '#c9cbc9');
    } },
    // AK and JC blocks, from the college video: pale pink walls with deep-set narrow windows in pairs, yellow recesses, open stair landings on the short sides.
    cream: { wall: '#f0d8c3', facade(W, b) {
      const F = b.fh, N = b.floors, H = N * F, skin = ['#e9c4a9', '#f1d6be', '#f3dcc7'], yellow = '#f0bd3f', put = W.put, half = W.isFront && b.gap ? b.gap.half : 0, m = W.L / 2, tone = (f) => skin[Math.min(f, 2)];
      put(W.L / 2, H + 0.1, 0.32, W.L + 0.7, 0.3, 0.75, '#efefec'); put(W.L / 2, H - 0.08, 0.42, W.L + 0.4, 0.07, 0.2, '#8a8d8f'); // eaves of the sheet roof
      const span = (u0, u1, y0, y1, t, c, f) => { for (const [p, q] of half && f < b.gap.floors ? [[u0, Math.min(u1, m - half)], [Math.max(u0, m + half), u1]] : [[u0, u1]]) if (q - p > 0.02) put((p + q) / 2, (y0 + y1) / 2, t / 2, q - p, y1 - y0, t, c); };
      const pane = (u, v, w, h) => { put(u, v, 0.03, w, h, 0.05, '#e8e4da'); for (const s of [-1, 1]) put(u + s * w * 0.24, v + 0.2, 0.06, w * 0.42, h - 0.55, 0.04, '#38424a', 'glass'); put(u, v - h / 2 + 0.19, 0.06, w - 0.1, 0.26, 0.04, '#4b5358', 'glass'); };
      if (W.L < 30) { // short side
        const c = W.L * 0.52, small = W.L < 12; for (let f = 0; f <= N; f++) span(0, W.L, f * F - 0.16, f * F + 0.02, 0.05, '#e2c3a9', f);
        for (let f = 0; f < N; f++) { const v = f * F; if (small) { pane(W.L / 2, v + 1.9, 1.1, 1.5); continue; }
          put(c, v + 1.75, 0.02, 2.8, 2.5, 0.06, '#1b1a19'); put(c, v + 0.35, 0.05, 2.8, 0.5, 0.12, tone(f)); for (const y of [0.85, 1.15]) put(c, v + y, 0.06, 2.8, 0.05, 0.05, '#6b7074'); for (const q of [-1, 1]) put(c + q * 1.5, v + F / 2, 0.1, 0.22, F, 0.2, tone(f)); for (const q of [0.05, 0.37, 0.67, 0.93]) { put(W.L * q, v + 1.95, 0.02, 0.95, 1.6, 0.06, '#c4a48c'); pane(W.L * q, v + 1.95, 0.8, 1.45); } if (f && f < N - 1) put(W.L * 0.93, v + 1.95, 0.012, 2.4, 2.6, 0.04, yellow); }
        return;
      }
      const n = Math.round(W.L / 3.7), w = W.L / n, isY = (i, f) => b.yellow?.[f]?.includes(W.side === 0 ? i : n - 1 - i), wide = (i, f) => (isY(i, f) ? w / 2 - 0.1 : 1.27), gap = (i, f) => half && f < b.gap.floors && Math.abs((i + 0.5) * w - m) < half;
      for (let f = 0; f < N; f++) {
        const v = f * F, t = f ? 0.36 : 0.22, sill = (i) => v + (isY(i, f) ? 0.12 : 0.95), head = (i) => v + (isY(i, f) ? 3.1 : 2.75), low = (i) => (f ? v - F + (isY(i, f - 1) ? 3.1 : 2.75) : 0);
        for (let i = 0, j; i < n; i = j) { for (j = i + 1; j < n && sill(j) === sill(i) && low(j) === low(i); j++); span(i * w, j * w, low(i), sill(i), t, tone(f), f); } // wall between two rows of windows
        if (f === N - 1) for (let i = 0; i < n; i++) span(i * w, (i + 1) * w, head(i), H, t, tone(f), f);
        for (let i = 0; i <= n; i++) span(i ? (i - 0.5) * w + wide(i - 1, f) : 0, i < n ? (i + 0.5) * w - wide(i, f) : W.L, v + 0.3, v + 3, t, tone(f), f); // piers
        for (let i = 0; i < n; i++) { const u = (i + 0.5) * w; if (gap(i, f)) continue; if (isY(i, f)) { put(u, v + 1.6, 0.01, w - 0.2, 3, 0.04, yellow); for (const q of [-1, 1]) put(u + q * (w / 2 - 0.13), v + 1.6, 0.19, 0.06, 3, 0.37, '#f4c955'); for (const y of [0.15, 3.07]) put(u, v + y, 0.19, w - 0.2, 0.06, 0.37, '#e9b53a'); } else put(u, v + 1.85, t / 2, 0.66, 1.84, t, tone(f)); for (const q of [-1, 1]) pane(u + q * 0.8, v + 1.85, 0.92, 1.8); if ((i * 7 + f * 5) % 13 === 0) { put(u + 0.8, v + 1.25, t + 0.16, 0.85, 0.58, 0.32, '#f2f2ee'); put(u + 0.72, v + 1.25, t + 0.325, 0.42, 0.42, 0.01, '#8d9092'); } }
      }
      span(0, W.L, F - 0.2, F + 0.08, 0.5, '#e6c5ab', 0); span(0, W.L, 2 * F - 0.14, 2 * F + 0.06, 0.46, '#ecd0b8', 1);
    } },
    // Library block, from the 360 photo: glass-fronted Innovation Centre, grand stair, yellow fins over green glass, open frames on top.
    fins: { wall: '#e7e0d8', facade(W, b) {
      const H = b.floors * b.fh, F = b.fh, wall = '#ece6df', edge = '#d3b78f';
      const niche = (u, v, w, h, ac) => { W.put(u, v, 0.64, w, h, 0.06, '#26282a'); W.put(u, v, 0.67, w * 0.4, h - 0.1, 0.05, '#4d5a60', 'glass'); for (const s of [-1, 1]) { W.put(u, v + (s * h) / 2, 0.78, w + 0.3, 0.12, 0.4, edge); W.put(u + (s * w) / 2, v, 0.78, 0.12, h, 0.4, edge); } if (ac) { W.put(u + w * 0.18, v - 0.12, 0.86, 0.95, 0.68, 0.36, '#f4f4f1'); W.put(u + w * 0.13, v - 0.12, 1.045, 0.46, 0.46, 0.01, '#8d9092'); } };
      const fins = (u0, u1, y0, y1, n) => { const m = (u0 + u1) / 2, y = (y0 + y1) / 2, h = y1 - y0; W.put(m, y, 0.66, u1 - u0, h, 0.06, '#2a8a5c', 'glass'); for (let q = 1; q < h / 0.8; q++) W.put(m, y0 + q * 0.8, 0.71, u1 - u0, 0.05, 0.05, '#e4e8dd'); W.put(m, y, 0.78, u1 - u0, 0.34, 0.3, '#eadcae'); for (let i = 0; i < n; i++) { const u = u0 + ((u1 - u0) * i) / (n - 1); W.put(u, y - 0.1, 1.05, 0.17, h + 0.9, 0.85, '#e8d05a'); } };
      if (W.side === 3) { // east end, from the college video: framed windows, glass entrance, railed terrace under the gable
        const L = W.L, pink = '#f1d9c6', frame = (u, v, w, h) => { W.put(u, v, 0.14, w + 0.36, h + 0.36, 0.3, '#ecd8ab'); W.put(u, v, 0.2, w, h, 0.2, '#5a5148'); W.put(u, v, 0.29, w - 0.08, h - 0.08, 0.04, '#5f686b', 'glass'); for (let q = 1; q < w / 0.55; q++) W.put(u - w / 2 + q * 0.55, v, 0.32, 0.05, h, 0.03, '#e9e6de'); };
        W.put(L / 2, H / 2, 0.02, L, H, 0.05, pink); for (const y of [F, 2 * F]) W.put(L / 2, y, 0.05, L, 0.05, 0.03, '#a8968a');
        for (const f of [1, 2]) { for (const u of [L - 4.4, L - 7.8, L - 19.2, L - 22.4]) frame(u, f * F + 1.5, 1.35, 1.6); frame(L - 13.3, f * F + 1.5, 2.5, 1.6); } for (const u of [L - 18.6, L - 22.4]) W.put(u, 1.7, 0.05, 1.2, 1.2, 0.08, '#6d7f86', 'glass');
        W.put(L - 13.6, 1.55, 0.08, 4, 3.1, 0.12, '#23282b', 'glass'); for (const q of [-2, -0.7, 0.7, 2]) W.put(L - 13.6 + q, 1.55, 0.16, 0.08, 3.1, 0.06, '#3a3f42'); W.put(L - 13.6, 2.4, 0.16, 4, 0.07, 0.06, '#3a3f42'); W.put(L - 2.3, 1.2, 0.06, 1.35, 2.4, 0.1, '#7a5238'); W.put(L - 6.2, 2.2, 0.05, 0.85, 1.4, 0.03, '#b8382c');
        W.put(L / 2, F * 3 - 0.12, 0.65, L, 0.3, 1.3, '#ecd8c4'); for (const y of [0.3, 0.55, 0.8, 1.05]) W.put(L / 2, F * 3 + y, 1.24, L, 0.045, 0.045, '#4b4f53'); for (let u = 0.1; u < L; u += 1.6) W.put(u, F * 3 + 0.55, 1.24, 0.05, 1.1, 0.05, '#4b4f53');
        W.put(L - 2.6, F * 3 + 1.4, 0.06, 2.6, 2.7, 0.08, '#4a4d4f'); W.put(L - 13.6, F * 3 + 1.35, 0.06, 3.2, 2.1, 0.08, '#24211f'); W.put(L - 21.8, F * 3 + 1.2, 0.06, 1.8, 2.3, 0.08, '#9a958c'); W.put(L / 2, H + 0.45, 0, L, 0.9, 0.3, pink); return;
      }
      if (!W.isFront) { for (const [u] of bays(W.L, 4.6)) for (let f = 0; f < b.floors; f++) windowAt(W, u, f * F + 2, 2, 1.3, { glass: '#3e5a55', shade: edge, bars: 2 }); W.put(W.L / 2, H + 0.45, 0, W.L, 0.9, 0.3, wall); return; }
      const L = W.L, S = b.stairAt;
      for (const [a, c] of [[0, S - 4.6], [S + 4.6, L]]) W.put((a + c) / 2, F * 2, 0.3, c - a, F * 2 + 0.3, 0.6, wall); // first and second floors stand forward
      W.put(S, F * 2.55, 0.3, 9.2, F * 0.9, 0.6, wall); niche(S, F * 2.55, 4.4, 1.1, 1);
      // Innovation Centre
      const c0 = S + 4.8, c1 = L - 0.35, n = 4, cw = (c1 - c0) / n;
      for (let i = 0; i < n; i++) { const u = c0 + cw * (i + 0.5); W.put(u, 2.25, 0.12, cw, 2.6, 0.08, '#24343d', 'glass'); W.put(u, 0.48, 0.3, cw, 0.95, 0.5, '#a5523b'); for (let q = 1; q < 7; q++) W.put(u, q * 0.135, 0.555, cw, 0.018, 0.01, '#cfae99'); W.put(u, 0.98, 0.34, cw, 0.07, 0.62, '#d8d3c8'); }
      for (let i = 0; i <= n; i++) W.put(c0 + cw * i, 1.85, 0.42, 0.5, 3.7, 0.5, '#f1eee9');
      W.text('CENTRE FOR INNOVATION', c0 + cw * 1.5, 2.95, 0.19, cw - 0.7, 0.62, { fg: '#e2452c', font: 'Georgia, serif' }); W.text('& ENTREPRENEURSHIP', c0 + cw * 1.5, 2.32, 0.19, cw - 0.7, 0.62, { fg: '#e2452c', font: 'Georgia, serif' }); W.text('Making Ideas Happen', c0 + cw * 1.6, 1.8, 0.19, cw - 1.6, 0.42, { fg: '#f0c62c', font: 'Georgia, serif' });
      fins(c0 + 0.4, c0 + 4.8, F + 0.7, F * 3 - 0.2, 7); niche(c0 + 7.3, F * 1.5, 3.2, 1.15, 1); niche(c0 + 7.3, F * 2.45, 3.2, 1.15, 1); fins(c0 + 9.8, c1 - 4.6, F + 0.7, F * 3 - 0.2, 5); niche(c1 - 2.3, F * 1.5, 3.2, 1.15, 0); niche(c1 - 2.3, F * 2.45, 3.2, 1.15, 1);
      // east part
      fins(1, 7.4, F + 0.7, F * 3 - 0.2, 9); niche(10.3, F * 1.5, 3.2, 1.1, 1); niche(10.3, F * 2.45, 3.2, 1.1, 0); fins(13.4, S - 5.2, F + 0.7, F * 3 - 0.2, 7);
      for (let u = 2; u < S - 5; u += 2.9) windowAt(W, u + 0.3, 2.1, 1.5, 1.4, { frame: '#a98a63', glass: '#33423f', shade: edge, bars: 1 });
      // the library entrance, from youtu.be/kIQ7lQBwMzY at 2:50-2:59: a recess two floors high, four wide granite steps from the road to a landing, then a tall flight with steel rails
      const step = (u, y, d, w, h, t, tread = '#5d6366') => { W.put(u, y / 2, d, w, y, t, '#43494d', 'satin'); W.put(u, y - 0.012, d, w, 0.03, t, tread, 'satin'); W.put(u, y - 0.02, d + t / 2 - 0.02, w + 0.02, 0.045, 0.05, '#23282b'); };
      for (let i = 0; i < 4; i++) step(S + 0.1, 0.15 * (i + 1), i < 3 ? 2.125 - i * 0.35 : -2.775, 9.8, 0, i < 3 ? 0.35 : 8.05); // bottom steps, the fourth is the landing that runs to the back
      for (let i = 0; i < 14; i++) step(S - 1.9, 0.6 + 0.16 * (i + 1), i < 13 ? -0.55 - i * 0.3 : -5.55, 5.4, 0, i < 13 ? 0.3 : 2.5, '#6e7275'); // the flight, and the floor in front of the doors
      W.put(S + 0.86, 1.35, -3.6, 0.12, 2.7, 6.3, '#d8cbbd'); for (const x of [-4.05, -2.3]) { for (const [y, r] of [[0.95, 0.05], [0.5, 0.03]]) { const a = W.at(S + x, -0.3), b = W.at(S + x, -4.6); rod([a[0], 0.6 + y, a[1]], [b[0], 2.84 + y, b[1]], r * 0.7, '#cfd4d6'); } for (let i = 0; i < 6; i++) { const d = -0.3 - i * 0.86, y = 0.6 + (i * 2.24) / 5, p = W.at(S + x, d); rod([p[0], y, p[1]], [p[0], y + 0.95, p[1]], 0.03, '#cfd4d6'); } }
      { const a = W.at(S + 0.86, -4.5), b = W.at(S + 0.86, -6.7); for (const y of [3.35, 3.75]) rod([a[0], y, a[1]], [b[0], y, b[1]], 0.025, '#cfd4d6'); } // rail at the edge of the upper floor
      { const E = wallTools(W.at(S - 4.6, -6.8), W.at(S - 4.6, 0), -1); E.put(5.05, 3.75, 0.03, 2.9, 0.44, 0.05, '#c3242b'); E.text('LIBRARY & INFORMATION CENTER', 5.05, 3.75, 0.07, 2.75, 0.34, { fg: '#fbeeee' }); E.put(3.4, 0.68, 0.02, 6.8, 0.16, 0.04, '#23282b'); } // red board on the side wall
      W.put(S, 7.32, -3.4, 9.2, 0.14, 6.8, wall); for (const d of [-1, -2.6, -4.2]) W.put(S, 7.2, d, 8.8, 0.08, 0.24, '#86b83c');
      W.put(S - 1.9, 4.25, -6.74, 5.2, 2.75, 0.08, '#23343a', 'glass'); for (const x of [-4.5, -3.2, -1.9, -0.6, 0.7]) W.put(S + x, 4.25, -6.7, 0.07, 2.8, 0.08, '#c9cdd0'); W.put(S - 1.9, 4.05, -6.66, 0.1, 0.5, 0.06, '#e2e6e8'); W.put(S, 6.3, -6.72, 8.4, 0.95, 0.08, '#efe3d4'); W.text('MARRI BALREDDY LIBRARY', S - 0.9, 6.3, -6.66, 5.6, 0.6, { fg: '#8c1f1c' });
      W.put(S + 2.8, 1.9, -6.72, 2.2, 2.6, 0.08, '#24343d', 'glass'); // glass door of the Innovation Centre at landing level
      for (let u = 1.5; u < S - 5; u += 0.95) hedges.push([...W.at(u, 0.75), 0.46 + ((u * 7) % 3) * 0.05, [1.35, 1.3, 0.6], 0.05]); for (let u = 3.7; u < S - 5; u += 2.9) { W.put(u, 3.15, 0.86, 0.85, 0.62, 0.34, '#e8e8e4'); W.put(u - 0.1, 3.15, 1.04, 0.46, 0.46, 0.02, '#5a5f62'); W.put(u, 2.8, 0.8, 0.8, 0.05, 0.4, '#4b4f52'); } // hedge and the row of air conditioners
      // top floor: open terrace behind cream frames
      W.put(L / 2, F * 3.5, 0.05, L, F - 0.2, 0.1, '#45474a');
      for (let u = 1.6; u < L - 1; u += 3.3) { for (const y of [F * 3 + 0.9, H - 0.2]) W.put(u, y, 0.55, 2.9, 0.3, 0.9, '#ecd7ae'); for (const s of [-1, 1]) W.put(u + s * 1.4, F * 3.5 + 0.35, 0.55, 0.25, F - 1, 0.9, '#ecd7ae'); }
      W.put(L / 2, H + 0.25, 0.3, L, 0.5, 1, wall);
    } },
    hostel: { wall: '#f0d9c3', facade(W, b) {
      const H = b.floors * b.fh;
      for (const [u, w, i] of bays(W.L, 4)) {
        if (i % 3 === 0) W.put(u - w / 2, H / 2, 0.1, 0.5, H, 0.3, '#dfb79a');
        for (let f = 0; f < b.floors; f++) windowAt(W, u, f * b.fh + 1.8, 1.4, 1.25, { glass: '#4b5a63', shade: '#e8e0d6', bars: 1 });
      }
      for (let f = 1; f <= b.floors; f++) W.put(W.L / 2, f * b.fh, 0.08, W.L, 0.25, 0.22, '#dfb79a');
      W.put(W.L / 2, H + 0.5, -0.1, W.L, 1, 0.2, '#ead0b8');
    } },
    tower: { wall: '#ece7dc', facade(W, b) {
      const H = b.floors * b.fh;
      for (const [u, w, i] of bays(W.L, 3.8)) {
        W.put(u - w / 2, H / 2, 0.12, 0.4, H, 0.3, '#cfc7b8');
        for (let f = 0; f < b.floors; f++) {
          windowAt(W, u, f * b.fh + 1.85, 1.6, 1.3, { glass: '#50626c', shade: '#d8d2c6', bars: 1 });
          if (i % 3 === 1 && f) { W.put(u, f * b.fh + 0.05, 0.6, 2.6, 0.15, 1.2, '#cfc7b8'); W.put(u, f * b.fh + 0.6, 1.15, 2.6, 0.9, 0.08, '#b9b2a4'); }
        }
      }
      W.put(W.L / 2, H + 0.5, -0.1, W.L, 1, 0.2, '#ddd6c8');
    } },
    stadium: { wall: '#eee3cd', facade(W, b) {
      const H = b.floors * b.fh, front = W.isFront && !b.rear, rib = front ? '#d9b9a6' : '#d9c5a4';
      if (b.rear) { // white rear wing
        W.put(W.L / 2, H / 2, 0.02, W.L, H, 0.05, '#ebe7e3'); for (const [u, w, i] of bays(W.L, 4.6)) { if (i % 2 === 0) W.put(u - w / 2, H / 2, 0.08, 0.4, H, 0.16, '#dccabd'); for (let f = 0; f < b.floors; f++) windowAt(W, u, f * b.fh + 1.8, 1.5, 1.3, { glass: '#46555d', bars: 1 }); } W.put(W.L / 2, H + 0.45, 0, W.L, 0.9, 0.3, '#f1eeea'); return;
      }
      if (front) W.put(W.L / 2, H / 2 - 1.2, 0.03, W.L, H - 2.4, 0.06, '#e9ebee');
      for (const [u, w] of bays(W.L, front ? 4.6 : 6)) {
        W.put(u - w / 2, H / 2, 0.25, front ? 0.55 : 0.8, H, front ? 0.4 : 0.6, rib);
        if (front) { windowAt(W, u, H - 4.6, 1.9, 1.7, { glass: '#4b6472', bars: 2 }); windowAt(W, u, H - 8.2, 1.2, 1.4, { glass: '#4b6472', bars: 1 }); continue; }
        windowAt(W, u, H - 1.8, w - 1.6, 1.5, { glass: '#4b6472', bars: 3 }); windowAt(W, u, 2, 2.2, 1.4, { shade: '#d9c5a4' });
      }
      if (front) { W.put(W.L / 2, H - 1.3, 0.3, W.L, 3, 0.5, '#dcc0ae'); W.text('Marri Laxman Reddy', W.L * 0.36, H - 0.75, 0.57, 9.5, 1.15, { fg: '#2c69ad', font: 'Georgia, serif' }); W.text('Indoor Stadium', W.L * 0.36, H - 1.95, 0.57, 7.6, 1.15, { fg: '#2c69ad', font: 'Georgia, serif' }); }
      W.put(W.L / 2, H + 0.3, 0.2, W.L + 0.6, 0.4, 0.9, '#f6f4ee');
    } },
    // TEALS Block, from the drone and lane shots of the college video: pale walls, yellow piers and parapet, a taller middle bay with open landings, and a railed porch that bridges the lane.
    teals: { wall: '#ebdacb', facade(W, b) {
      const F = b.fh, N = b.floors, H = N * F, L = W.L, yellow = '#efe3b2', pier = '#e6d288', pale = '#efe2d4', front = W.isFront;
      if (L < 20) { W.put(L / 2, H + 0.55, 0.05, L, 1.1, 0.35, yellow); for (const q of [0.5, L - 0.5]) W.put(q, H / 2, 0.16, 1, H, 0.32, pier); for (let f = 0; f < N; f++) windowAt(W, L / 2, f * F + 1.8, 1.3, 1.4, { glass: '#3d4a50', shade: '#c9ab97', bars: 1 }); for (const q of [2, 2.35, L - 2.2]) W.put(q, H / 2, 0.12, 0.11, H, 0.11, '#c9b2a2'); return; }
      const c0 = front ? 23.2 : L - 31, c1 = c0 + 7.8, m = (c0 + c1) / 2, wide = c1 - c0;
      for (const [a, e] of [[0, c0], [c1, L]]) {
        const n = 4, w = (e - a) / n; W.put((a + e) / 2, H + 0.45, 0.12, e - a, 1.5, 0.4, yellow);
        for (let i = 0; i <= n; i++) if (a + i * w > 0.1 ? i < n || e === L : true) W.put(Math.min(L - 0.75, Math.max(0.75, a + i * w)), H / 2 + 0.7, 0.26, 1.5, H + 1.4, 0.52, pier);
        for (let i = 0; i < n; i++) { // bays counted from the middle: a pair of windows, two single ones, then a blank panel
          const k = a ? i : n - 1 - i, u = a + (i + 0.5) * w; for (let f = 0; f < N; f++) { const v = f * F; W.put(u, v + 0.1, 0.05, w - 1.5, 0.22, 0.1, '#d9c1ae');
            if (k === 3 && front) { W.put(u, v + 1.75, 0.03, w - 2.1, 2.3, 0.06, '#e2cebe'); W.put(u, v + 1.75, 0.05, w - 2.7, 1.7, 0.06, '#e8d7c9'); continue; }
            for (const x of k ? [k === 1 ? 0.5 : -0.4] : [-0.85, 0.85]) windowAt(W, u + x, v + 1.8, 1.15, 1.45, { glass: '#38464c', shade: front ? null : '#c2a28d', bars: 1 }); }
        }
      }
      // middle bay, one storey taller, with open stair landings
      W.put(m, H / 2 + 1.2, 0.04, wide, H + 2.4, 0.06, pale); for (const s of [c0 + 0.6, c1 - 0.6]) W.put(s, H / 2 + 1.2, 0.5, 1.2, H + 2.4, 1, pier); W.put(m, H + 0.55, 0.62, wide - 2.4, 4, 0.5, yellow); for (const y of [H - 0.6, H + 1.7]) W.put(m, y, 0.88, wide - 3.4, 0.1, 0.03, '#d6c37e'); for (const s of [-1, 1]) W.put(m + s * (wide / 2 - 1.7), H + 0.55, 0.88, 0.1, 2.3, 0.03, '#d6c37e');
      for (const y of front ? [H - 3.5, H - 6.8] : [H - 3.5, H - 6.8, H - 10.1]) { W.put(m, y + 1, 0.1, wide - 2.4, 2.1, 0.06, '#1f1d1b'); W.put(m, y - 0.6, 0.72, wide - 2.4, 1.25, 0.3, pale); W.put(m, y + 0.12, 0.72, wide - 2.4, 0.06, 0.36, '#d8c8ba'); }
      W.put(m, 1.5, 0.1, 4.4, 3, 0.1, '#262b2d', 'glass'); for (const x of [-1.1, 0, 1.1]) W.put(m + x, 1.5, 0.17, 0.07, 3, 0.06, '#cfd3d4');
      if (!front) return;
      for (let i = 0; i < 3; i++) W.put(m, 0.08 + i * 0.16, (1.5 - i * 0.4) / 2 + 0.1, 5, 0.16, 1.5 - i * 0.4, i % 2 ? '#8d8880' : '#99948b');
      const y = 3.35, out = 9.9, half = 3.5; W.put(m, y + 0.1, out / 2, half * 2, 0.24, out, '#b9937a'); // porch: deck, deep edge beams, steel rails, round posts beside the wall
      const edge = (u, d, l, t) => { W.put(u, y + 0.35, d, l, 1, t, '#ddb08c'); W.put(u, y + 0.87, d, l + 0.06, 0.06, t + 0.08, '#c99c79'); for (const h of [1.12, 1.32, 1.52, 1.76]) W.put(u, y + h, d, l > 1 ? l : 0.045, h > 1.7 ? 0.06 : 0.035, t > 1 ? t : 0.045, '#dfe3e4'); }; edge(m, out - 0.12, half * 2, 0.24); for (const s of [-1, 1]) { edge(m + s * (half - 0.12), out / 2 + 0.4, 0.24, out - 0.8); for (let d = 1; d < out; d += 1.75) W.put(m + s * (half - 0.12), y + 1.3, d, 0.05, 0.95, 0.05, '#dfe3e4'); } for (let u = -half + 0.12; u <= half; u += 1.69) W.put(m + u, y + 1.3, out - 0.12, 0.05, 0.95, 0.05, '#dfe3e4');
      for (const s of [-1, 1]) { const [e, n] = W.at(m + s * (half - 0.35), out - 0.35); rod([e, 0, n], [e, y - 0.02, n], 0.27, '#ead6c2'); solids.push(W.area(m + s * (half - 0.35) - 0.27, m + s * (half - 0.35) + 0.27, out - 0.62, out - 0.08)); }
      for (let u = -0.6; u < L + 1; u += 3) { W.put(u + 1.5, 0.95, 10.7, 3, 1.9, 0.16, '#dcb8a0'); W.put(u + 1.5, 1.94, 10.7, 3, 0.08, 0.28, '#c79f86'); W.put(u, 1, 10.7, 0.32, 2, 0.32, '#d3ab91'); } solids.push(W.area(-0.6, L + 1.6, 10.55, 10.85)); // pink compound wall across the lane
      for (let u = 0; u < L; u += 0.95) if (u < c0 - 0.3 || u > c1 - 0.6) W.put(u + 0.47, 0.15, 3.65, 0.93, 0.3, 0.16, ((u / 0.95) | 0) % 2 ? '#b8a48e' : '#a8947f');
      for (const [u, k, big] of [[2.5, 1.35, 1], [7.2, 1.2], [12.4, 1.45, 1], [17.6, 1.25], [34.6, 1.15], [39.2, 1.4, 1], [43.6, 1.25], [48, 1.5, 1]]) plants[big ? 'treeA' : 'treeB'].push([...W.at(u, 2.3), k]); for (const u of [20.6, 32.6, 36.8, 46]) hedges.push([...W.at(u, 1.9), 1.9]); for (let u = 1; u < L; u += 6.2) plants.treeB.push([...W.at(u, 12.6), 1.05 + ((u * 7) % 3) * 0.12]);
    } },
    brown: { wall: '#c2906d', facade(W, b) { // C.V. Raman Block: round brown wall with boxed windows; dark curved glass towards the cricket ground
      const H = b.floors * b.fh, F = b.fh; W.put(W.L / 2, H + 0.4, 0, W.L, 0.8, 0.3, '#ba8765');
      if (W.side === 2 || W.side === 3) { W.put(W.L / 2, H / 2, 0.08, W.L, H - 0.4, 0.14, '#1d3a40', 'glass'); for (let u = 0; u <= W.L; u += 1.3) W.put(u, H / 2, 0.16, 0.05, H - 0.4, 0.05, '#2b4a50'); for (let y = 1.6; y < H; y += 1.6) W.put(W.L / 2, y, 0.16, W.L, 0.05, 0.05, '#2b4a50'); return; }
      if (W.side === 4 || W.side === 5) { W.put(W.L / 2, 3 * F + 1.9, 0.04, W.L - 1.4, 1.5, 0.08, '#2f3a3d', 'glass'); for (let f = 0; f < 3; f++) windowAt(W, W.L / 2, f * F + 1.9, 2, 1.5, { glass: '#7f939c', bars: 2 }); return; }
      const glazed = W.side === 6 || W.side === 7 ? W.L : W.side === 8 ? W.L * 0.5 : 0; // canteen: glass between peach posts on a black and grey granite base; a blue glass front above it in the middle
      if (glazed) {
        const n = Math.round(glazed / 3.7), w = glazed / n; W.put(glazed / 2, 1.98, 0.05, glazed, 1.9, 0.08, '#1e2a2b', 'glass'); W.put(glazed / 2, 2.62, 0.1, glazed, 0.3, 0.03, '#8fa03a'); W.put(glazed / 2, 3.2, 0.2, glazed, 0.55, 0.42, '#dcb894');
        for (let u = 0.45; u < glazed; u += 0.9) W.put(u, 0.52, 0.1, 0.9, 1.04, 0.16, ((u / 0.9) | 0) % 2 ? '#1c1e20' : '#8d877d'); for (let i = 0; i <= n; i++) { W.put(Math.min(glazed - 0.2, Math.max(0.2, i * w)), 1.6, 0.24, 0.4, 3.2, 0.5, '#dcb894'); if (i < n) W.put((i + 0.5) * w, 1.98, 0.12, 0.08, 1.9, 0.06, '#17191a'); }
        if (W.side === 8) { W.put(w * 0.5, 1.35, 0.2, 1.5, 2.7, 0.06, '#0f1112'); W.put(w * 0.5 + 1.1, 0.45, 0.5, 0.42, 0.9, 0.42, '#2c7a3c'); }
        if (W.side === 7) { W.put(W.L / 2, F + 0.35, 0.3, W.L, 0.75, 0.6, '#f1efea'); W.put(W.L / 2, (F + H) / 2 + 0.3, 0.3, W.L, H - F - 0.9, 0.5, '#8fb7cf', 'glass'); for (let u = 1.5; u < W.L; u += 1.5) W.put(u, (F + H) / 2 + 0.3, 0.57, 0.05, H - F - 0.9, 0.04, '#dfe6e9'); for (let y = F + 2.3; y < H - 0.4; y += 1.6) W.put(W.L / 2, y, 0.57, W.L, 0.05, 0.04, '#dfe6e9'); return; }
      }
      for (const [u, , i] of bays(W.L, 4.4)) for (let f = 0; f < b.floors; f++) { if (W.L < 4 || (W.side === 8 && i === 1) || (!f && (W.side === 1 || u < glazed + 0.8))) continue; const v = f * F + 1.95; windowAt(W, u, v, 1.7, 1.75, { glass: '#a9b8bf', bars: 1 }); W.put(u, v + 0.35, 0.1, 1.6, 0.05, 0.09, '#f4f4f0'); W.put(u, v + 1.02, 0.3, 2.1, 0.12, 0.62, '#e6e2d8'); for (const q of [-1, 1]) W.put(u + q * 1, v + 0.72, 0.3, 0.1, 0.5, 0.6, '#e6e2d8'); if (!f || (i + f) % 5 === 0) { W.put(u + 1.45, v - 0.7, 0.24, 0.85, 0.62, 0.36, '#ecebe6'); W.put(u + 1.38, v - 0.7, 0.425, 0.44, 0.44, 0.01, '#85898b'); } W.put(u - 1.6, v, 0.03, 0.05, F, 0.05, '#97694c'); }
    } },
    mg: { wall: '#eae7e2', facade(W, b) { // Mahatma Gandhi Block
      const H = b.floors * b.fh, F = b.fh; W.put(W.L / 2, H + 0.1, 0.35, W.L + 0.9, 0.4, 0.9, '#f1eeea');
      if (W.side === 3) { // entrance side
        const c = W.L * 0.52; for (let f = 1; f < b.floors; f++) { W.put(c, f * F + 1.7, 0.03, 2.5, 1.9, 0.08, '#2b2a28'); W.put(c, f * F + 0.45, 0.06, 2.5, 0.75, 0.14, '#efece7'); for (const q of [0.32, 0.12]) windowAt(W, W.L * q, f * F + 1.75, 1.2, 1.4, { frame: '#3a3733', glass: '#2f3436', shade: '#efece7', bars: 0 }); }
        W.put(W.L * 0.39, 1.35, 0.05, 2.6, 2.7, 0.1, '#26282a'); W.put(W.L * 0.39, 3.02, 0.95, 4, 0.16, 1.9, '#efece7'); W.put(W.L * 0.39 + 1.75, 1.7, 0.06, 0.8, 1.3, 0.03, '#d8d6e6'); windowAt(W, W.L * 0.56, 1.7, 1.3, 1.5, { shade: '#efece7', bars: 1 });
        W.put(W.L * 0.72, 3.5, 0.08, 3.1, 0.95, 0.06, '#1d6a45'); W.text('MAHATMA GANDHI BLOCK', W.L * 0.72, 3.5, 0.12, 2.95, 0.8, { bg: '#f4f4f1', fg: '#c5302c' }); W.put(W.L * 0.72 + 0.2, 1.7, 0.05, 1, 1.7, 0.03, '#c5302c'); return;
      }
      for (const [u, , i] of bays(W.L, 3.3)) for (let f = 0; f < b.floors; f++) { windowAt(W, u, f * F + 1.7, 1.5, 1.45, { glass: '#69767c', shade: '#efece7', bars: 1 }); if (f < 2 || (i + f) % 4 === 0) { W.put(u + 0.2, f * F + 0.6, 0.3, 0.85, 0.6, 0.34, '#f3f3f0'); W.put(u + 0.13, f * F + 0.6, 0.475, 0.42, 0.42, 0.01, '#8d9092'); } }
    } },
    kc: { wall: '#f4dac3', facade(W, b) { // Kalpana Chawla Block
      const H = b.floors * b.fh, F = b.fh; W.put(W.L / 2, H + 0.1, 0.4, W.L + 1, 0.42, 1, '#ecd5a6');
      for (const [u, w, i] of bays(W.L, 3.5)) { if (i % 3 === 0) W.put(u - w / 2, H / 2, 0.06, 0.12, H, 0.12, '#e6c5ab'); for (let f = 0; f < b.floors; f++) { if (!f && ((W.isFront && Math.abs(u - W.L / 2) < 3.4) || (W.side === 1 && Math.abs(u - 5.2) < 2.2))) continue; windowAt(W, u, f * F + 1.7, 1.7, 1.45, { glass: f < 2 ? '#2f3436' : '#8b979b', shade: '#efdfcf', bars: 1 }); if (f > 2 && i % 4 !== 3) { W.put(u - 0.5, f * F + 0.62, 0.3, 0.8, 0.58, 0.32, '#f3f3f0'); W.put(u - 0.56, f * F + 0.62, 0.465, 0.4, 0.4, 0.01, '#8d9092'); } } }
      const gate = (u0, u1, y, h) => { for (let u = u0; u <= u1; u += 0.13) W.put(u, y + h / 2, 0.2, 0.03, h, 0.03, '#23262a'); for (const k of [0.12, 0.5, 0.88]) W.put((u0 + u1) / 2, y + h * k, 0.2, u1 - u0, 0.035, 0.035, '#23262a'); }; // collapsible steel gate, pushed half open
      if (W.isFront) { // steps, canopy on white piers, green department sign, ramp rail
        const m = W.L / 2, y = 0.45; W.put(m, y + 1.35, 0.06, 3.7, 2.7, 0.1, '#141719'); gate(m - 1.85, m - 1.3, y, 2.55); gate(m + 0.1, m + 1.85, y, 2.55); for (const s of [-1, 1]) { W.put(m + s * 2.15, 1.75, 0.2, 0.55, 3.5, 0.4, '#f4f1ec'); W.put(m + s * 4.2, 1.75, 0.03, 1.8, 1.7, 0.14, '#f7f5f1'); windowAt(W, m + s * 4.2, 1.75, 1.45, 1.35, { glass: '#3a4d4c', bars: 1 }); }
        W.put(m, 3.55, 0.95, 5.4, 0.2, 1.9, '#efeae3'); W.put(m, 2.95, 0.28, 2, 0.5, 0.05, '#1f6f57'); W.text('Department of', m, 3.06, 0.32, 1.9, 0.22); W.text('Computer Science and Engineering', m, 2.86, 0.32, 1.9, 0.2);
        for (let i = 0; i < 3; i++) W.put(m, 0.075 + i * 0.15, (1.7 - i * 0.4) / 2, 6.4 - i * 0.9, 0.15, 1.7 - i * 0.4, i % 2 ? '#1b1e21' : '#8b8e90'); solids.push(W.area(m - 3.2, m + 3.2, 0, 1.7)); for (const v of [0.35, 0.6, 0.85]) { const [p, q] = [W.at(m + 2.6, 1.9), W.at(m + 5.6, 1.9)]; rod([p[0], 0.45 + v, p[1]], [q[0], v, q[1]], 0.022, '#cfd3d5'); } for (const x of [2.6, 4.1, 5.6]) { const p = W.at(m + x, 1.9); rod([p[0], 0, p[1]], [p[0], 1.3 - (x - 2.6) * 0.15, p[1]], 0.025, '#cfd3d5'); }
      }
      if (W.side === 1) { const u = 5.2; W.put(u, 1.4, 0.05, 2.6, 2.7, 0.1, '#1d1f20'); gate(u - 1.3, u - 0.5, 0.1, 2.6); gate(u + 0.75, u + 1.3, 0.1, 2.6); W.put(u, 2.95, 0.6, 3.4, 0.14, 1.2, '#efdfcf'); for (let i = 0; i < 6; i++) W.put(u - 1.25 + i * 0.5, 0.06, 0.65, 0.5, 0.12, 1.3, i % 2 ? '#39414a' : '#aab0b4'); for (const s of [-1.55, 1.55]) { const [p, q] = [W.at(u + s, 0.1), W.at(u + s, 1.3)]; for (const v of [0.35, 0.6, 0.9]) rod([p[0], v, p[1]], [q[0], v, q[1]], 0.022, '#cfd3d5'); for (const t of [p, q]) rod([t[0], 0, t[1]], [t[0], 0.9, t[1]], 0.025, '#cfd3d5'); } W.put(1, 1.7, 0.04, 0.5, 0.4, 0.03, '#eef0f2'); W.text('KC BLOCK', 1, 1.7, 0.08, 0.46, 0.2, { fg: '#2a4a86' }); }
      if (W.isFront) { const u = W.L - 3.6; W.put(u, F + 0.28, 0.1, 3.7, 0.84, 0.06, '#e8efe9'); W.text('KALPANA CHAWLA BLOCK', u, F + 0.44, 0.14, 3.55, 0.42, { bg: '#1c4a3f' }); W.text('DEPARTMENT OF SCIENCE AND HUMANITIES', u, F + 0.06, 0.14, 3.55, 0.3, { bg: '#1c4a3f' }); }
    } },
    workshop: { wall: '#cfd1b1', facade(W, b) { // low rear part of the SR Block along the back lane
      if (W.side === 2) return;
      for (const [u, w, i] of bays(W.L, 6)) if (i % 3 === 1) { W.put(u, 1.35, 0.04, 2.6, 2.7, 0.08, '#a08b78'); for (let y = 0.2; y < 2.7; y += 0.2) W.put(u, y, 0.09, 2.6, 0.03, 0.02, '#7d6a5a'); W.put(u + 1.6, 1.2, 0.03, 0.5, 2.4, 0.06, '#2f78b0'); W.put(u, 3, 0.5, 3.2, 0.12, 1, '#8f9080'); } else { windowAt(W, u, 2, Math.min(2.7, w - 1), 2.2, { frame: '#4b382c', glass: '#5c6468', bars: 2 }); W.put(u, 3.3, 0.45, 3.4, 0.14, 0.9, '#97987f'); }
      if (W.isFront) for (let u = 0.6; u < W.L - 0.4; u += 0.95) { if (((u / 6) | 0) % 3 !== 1) { hedges.push([...W.at(u, 0.75), 1.05]); W.put(u, 0.17, 1.55, 0.92, 0.34, 0.18, ((u / 0.95) | 0) % 2 ? '#2f3338' : '#cfc7b0'); } }
    } },
    scaffold: { wall: '#8f8c85', facade(W, b) { // bare concrete frame with scaffolding
      const H = b.floors * b.fh;
      for (const [u, w] of bays(W.L, 3.4)) {
        W.put(u - w / 2, H / 2, 0.1, 0.42, H, 0.36, '#a5a29a'); for (const x of [-0.25, 0.25]) W.put(u + x * w, H / 2 + 0.7, 1.25, 0.06, H + 1.4, 0.06, '#8a6a4a');
        for (let f = 0; f < b.floors; f++) { W.put(u, f * b.fh + 1.85, 0.03, w - 0.5, 2.5, 0.08, '#35342f'); if ((f * 5 + Math.round(u)) % 3 === 0) W.put(u, f * b.fh + 1.6, 0.06, w - 0.5, 2.6, 0.06, '#a08b7c'); W.put(u, f * b.fh + 0.05, 0.3, w, 0.3, 0.8, '#aeaba2'); W.put(u, f * b.fh + 1.9, 1.25, w, 0.05, 0.05, '#8a6a4a'); }
      }
      W.put(W.L / 2, H, 0.3, W.L, 0.3, 0.8, '#aeaba2');
    } },
    shed: { wall: '#cdd5da', facade(W, b) { for (const [u, w] of bays(W.L, 5)) W.put(u - w / 2, b.fh / 2, 0.1, 0.3, b.fh, 0.25, '#9fabb3'); } },
    plain: { wall: '#eadfce', facade(W, b) { for (const [u, w] of bays(W.L, 4)) for (let f = 0; f < b.floors; f++) if (w > 2.5) windowAt(W, u, f * b.fh + 1.8, 1.3, 1.2, { bars: 1 }); } },
  };

  const solids = []; // outlines you cannot walk through
  const plants = { treeA: [], treeB: [], bush: [], palm: [], bloom: [] }, hedges = plants.bush; // [east, north, scale, tint?, height?]
  for (const b of CAMPUS.buildings) {
    const st = STYLES[b.style], y0 = b.lift || 0, H = b.floors * b.fh + y0, foot = b.ground || [b.poly], open = y0 + b.fh * (b.gap?.floors || 1);
    if (b.tower) foot.forEach((p) => { p.band = [-9, 1.2]; }); // these only block the ground floor; upstairs has its own walls
    solids.push(...foot); foot.forEach((p) => { p.tall = true; }); // tall = also stops the camera
    const wall = (poly, y0, y1) => { for (const [p, q] of edgesOf(poly)) quad(st.wall, [p[0], y0, -p[1]], [q[0], y0, -q[1]], [q[0], y1, -q[1]], [p[0], y1, -p[1]]); };
    if (b.ground) { foot.forEach((p) => wall(p, 0, open)); if (!b.tower) wall(b.poly, open, H); } else wall(b.poly, 0, H);
    if (b.tower) { const [p0, p1, p2, p3] = b.poly, e = b.ground[0][0], F = b.fh; for (const [p, q, y0, y1] of [[p0, p1, 2 * F, H], [p1, p2, F, H], [p2, p3, F, H], [p3, e, F, 2 * F], [p3, p0, 2 * F, H]]) quad(st.wall, [p[0], y0, -p[1]], [q[0], y0, -q[1]], [q[0], y1, -q[1]], [p[0], y1, -p[1]]); } // open where the first floor looks out
    if (b.hole) wall(b.hole, b.fh, H + 0.9);
    const out = area(b.poly) > 0 ? 1 : -1;
    edgesOf(b.poly).forEach(([p, q], i) => {
      const W = wallTools(p, q, out);
      W.isFront = i === 0; W.side = i; W.porch = W.L * 0.485; if (y0) { const up = W.put, half = b.gap.half; W.put = (u, v, ...r) => up(u, v + y0, ...r); for (const [p, q] of i ? [[0, W.L]] : [[0, W.L / 2 - half], [W.L / 2 + half, W.L]]) up((p + q) / 2, y0 / 2, 0.14, q - p, y0, 0.3, '#c9ab94'); }
      W.skip = (u, f, half) => (f === 0 && b.gap?.edges.includes(i) && Math.abs(u - W.L / 2) < half) || (b.tower && i === 3 && (!f || (f === 1 && u > W.L / 2))); // the main block opens at its east end
      const put = W.put;
      if (b.gap?.edges.includes(i) && b.style === 'mlr') W.put = (u, v, d, w, h, ...r) => { if (v - h / 2 < b.fh - 0.4 && Math.abs(u - W.L / 2) < b.gap.half && h > b.fh) put(u, v + b.fh / 2, d, w, h - b.fh, ...r); else put(u, v, d, w, h, ...r); };
      st.facade(W, b);
      if (i === 0 && !b.gap && !b.rear && !['hospital', 'fins', 'workshop', 'teals', 'kc'].includes(b.style)) { // simple entrance door
        const u = W.L / 2;
        put(u, 1.25, 0.14, 2.6, 2.5, 0.2, b.style === 'stadium' ? '#2f7fc4' : '#6b4a33'); put(u, 2.75, 0.9, 4, 0.18, 1.8, '#d8d2c6');
      }
    });
    if (b.hole) edgesOf(b.hole).forEach(([p, q]) => { const W = wallTools(p, q, -Math.sign(area(b.hole))); for (const [u] of bays(W.L, 5)) for (let f = 1; f < b.floors; f++) windowAt(W, u, f * b.fh + 2, 2, 1.4, { shade: '#c9cad2' }); });
    const roofMat = groundMat('concrete');
    flat(b.poly, H + 0.02, roofMat, b.hole);
    if (b.hole) flat(b.poly, b.fh, matt({ color: '#dcdad4', side: THREE.DoubleSide }), b.hole);
    roof(b, H);
  }

  function roof(b, H) {
    const [p0, p1, p2, p3] = b.poly;
    const mix = (s, t) => { const lerp = (a, c, k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k]; return lerp(lerp(p0, p1, s), lerp(p3, p2, s), t); };
    const v3 = (p, y) => [p[0], y, -p[1]];
    const L = dist(p0, p1), D = dist(p1, p2), r = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    if (b.roof === 'gable') {
      const long = L > D, y = H + 0.4, top = H + 0.4 + Math.min(L, D) * 0.12, c = [mix(-0.02, -0.02), mix(1.02, -0.02), mix(1.02, 1.02), mix(-0.02, 1.02)];
      const [r1, r2] = long ? [mix(-0.02, 0.5), mix(1.02, 0.5)] : [mix(0.5, -0.02), mix(0.5, 1.02)];
      const o = long ? c : [c[1], c[2], c[3], c[0]], [a, e] = long ? [r1, r2] : [r1, r2];
      quad('#eceae4', v3(o[0], y), v3(o[1], y), v3(e, top), v3(a, top)); quad('#eceae4', v3(o[3], y), v3(o[2], y), v3(e, top), v3(a, top));
      (tri['#dcd9d1'] ||= []).push(...v3(o[0], y), ...v3(o[3], y), ...v3(a, top), ...v3(o[1], y), ...v3(o[2], y), ...v3(e, top));
    }
    if (b.roof === 'darkSheet') { const y = H + 0.05, c = [mix(-0.02, -0.08), mix(1.02, -0.08), mix(1.02, 1.08), mix(-0.02, 1.08)], a = mix(-0.02, 0.5), e = mix(1.02, 0.5); quad(b.tint || '#5d5853', v3(c[0], y), v3(c[1], y), v3(e, y + 1.1), v3(a, y + 1.1)); quad(b.tint || '#5d5853', v3(c[3], y), v3(c[2], y), v3(e, y + 1.1), v3(a, y + 1.1)); (tri[STYLES[b.style].wall] ||= []).push(...v3(p0, H), ...v3(p3, H), ...v3(mix(0, 0.5), y + 1.05), ...v3(p1, H), ...v3(p2, H), ...v3(mix(1, 0.5), y + 1.05)); }
    if (b.roof === 'leanTo') { const a = 0.35, c = [mix(-0.004, -0.08), mix(1.004, -0.08), mix(1.004, 1.02), mix(-0.004, 1.02)]; quad('#66615a', v3(c[0], H + 0.05), v3(c[1], H + 0.05), v3(c[2], H + 0.05 + a), v3(c[3], H + 0.05 + a)); for (const [p, q] of [[p0, p3], [p1, p2]]) quad(STYLES[b.style].wall, v3(p, H), v3(q, H), v3(q, H + a), v3(p, H)); } // sheet roof rising to the wall it leans on
    if (b.roof === 'teals') { // taller middle, tanks, and blue sheet roofs beside it
      const at = (u, d) => mix(u / L, d / D), c = at(27.1, D / 2), g = at(33.8, D / 2); box(c[0], H + 1.2, c[1], 7.8, 2.4, D - 0.1, r, '#eee0c0'); box(c[0], H + 2.44, c[1], 7.9, 0.1, D, r, '#b3a593');
      quad('#3f86bb', v3(at(31, 0.8), H + 2.9), v3(at(36.4, 0.8), H + 2.1), v3(at(36.4, D - 0.8), H + 2.1), v3(at(31, D - 0.8), H + 2.9)); for (const [u, d] of [[36.2, 1], [36.2, D / 2], [36.2, D - 1]]) { const p = at(u, d); box(p[0], H + 1, p[1], 0.1, 2.1, 0.1, r, '#8d9498'); } const t = at(28.8, D * 0.68); box(t[0], H + 3.3, t[1], 3.8, 1.8, D * 0.5, r, '#eadfd2'); box(t[0], H + 4.25, t[1], 4.2, 0.1, D * 0.54, r, '#6f9fc4');
      for (const d of [0.42, 0.62]) { const p = at(24.6, D * d); cyl(p[0], H + 3.2, p[1], 0.75, 1.4, '#1f2124'); } const w = at(34, D * 0.3); box(w[0], H + 0.75, w[1], 2.2, 1.2, 1.2, r, '#e9e9e6'); box(g[0], H + 0.4, g[1], 1.4, 0.8, 1.1, r, '#8a8276');
    }
    if (b.rear) { // slab strips and the two roof rooms seen on satellite
      for (let i = 0; i < 9; i++) { const p = mix(0.2 + i * 0.062, 0.5); box(p[0], H + 0.35, p[1], 0.5, 0.7, D * 0.72, r, '#8f897f'); } for (const s of [0.11, 0.82]) { const p = mix(s, 0.5); box(p[0], H + 1.2, p[1], 5.5, 2.4, D * 0.7, r, '#efece7'); }
    }
    if (b.roof === 'halfSolar') { // low sheet gable; panels on the slope that faces south, light ribs on the other
      const long = L > D, y = H + 0.5, top = y + Math.min(L, D) * 0.07, at = (a, k, side) => { const t = 0.5 + side * k * 0.52, p = long ? mix(a * 1.02 - 0.01, t) : mix(t, a * 1.02 - 0.01); return p; }, spot = (a, k, side, up = 0) => v3(at(a, k, side), top + (y - top) * k + up), south = at(0.5, 1, 1)[1] < at(0.5, 1, -1)[1] ? 1 : -1;
      for (const s of [-1, 1]) quad('#eceeed', spot(0, 0, s), spot(1, 0, s), spot(1, 1, s), spot(0, 1, s)); (tri['#e9e2d8'] ||= []).push(...spot(0, 0, 1), ...spot(0, 1, 1), ...spot(0, 1, -1), ...spot(1, 0, 1), ...spot(1, 1, 1), ...spot(1, 1, -1));
      for (let g = 0; g < 4; g++) for (let r2 = 0; r2 < 3; r2++) for (let q = 0; q < 3; q++) { const a0 = 0.05 + g * 0.235, k0 = 0.1 + r2 * 0.29 + q * 0.085; quad('#2a3242', spot(a0, k0, south, 0.16), spot(a0 + 0.2, k0, south, 0.16), spot(a0 + 0.2, k0 + 0.077, south, 0.16), spot(a0, k0 + 0.077, south, 0.16)); }
      if (b.style === 'stadium') for (let i = 0; i < 4; i++) quad('#b9bdb8', spot(0.12, 0.45 + i * 0.1, -south, 0.12), spot(0.84, 0.45 + i * 0.1, -south, 0.12), spot(0.84, 0.48 + i * 0.1, -south, 0.12), spot(0.12, 0.48 + i * 0.1, -south, 0.12));
    }
    if (b.roof === 'sheet') quad('#eceae4', v3(p0, H + 0.6), v3(p1, H + 0.6), v3(p2, H + 0.6), v3(p3, H + 0.6));
    const panels = (s0, s1, t0, t1, y, rows) => {
      for (let j = 0; j < rows; j++) for (const [a, c] of [[0, 0.3], [0.35, 0.65], [0.7, 1]]) {
        const q = mix(s0 + (s1 - s0) * ((a + c) / 2), t0 + ((t1 - t0) * (j + 0.5)) / rows);
        box(q[0], y, q[1], L * (s1 - s0) * (c - a), 0.08, ((t1 - t0) * D) / rows * 0.6, r, '#26364d', 'glass');
      }
    };
    if (b.roof === 'solar') { quad('#efeee9', v3(p0, H + 0.4), v3(p1, H + 0.4), v3(p2, H + 0.4), v3(p3, H + 0.4)); panels(0.08, 0.92, 0.12, 0.88, H + 0.75, 9); }
    if (b.roof === 'solarCanopy') { // raised white canopy with panels over most of the roof; the south end is open
      const y = H + 3, c = [mix(0.02, 0.05), mix(0.78, 0.05), mix(0.78, 0.97), mix(0.02, 0.97)];
      quad('#f1f1ee', ...c.map((p) => v3(p, y)));
      for (let s = 0.03; s < 0.8; s += 0.125) for (const t of [0.07, 0.5, 0.95]) { const p = mix(s, t); box(p[0], H + 1.5, p[1], 0.2, 3, 0.2, r, '#c4c8cb'); }
      panels(0.05, 0.76, 0.1, 0.92, y + 0.15, 10);
      const k = mix(0.89, 0.5); box(k[0], H + 1.5, k[1], 8, 3, 6, r, '#efe6cc');
    }
    if (['hostel', 'tower', 'mg', 'kc'].includes(b.style)) {
      const k = mix(0.25, 0.3), t = mix(0.72, 0.7); box(k[0], H + 1.4, k[1], 5, 2.8, 5, r, '#e8d6c2');
      for (const d of [-1.4, 1.4]) cyl(t[0] + d, H + 0.9, t[1], 0.9, 1.8, '#26282b');
    }
  }
  const tpStair = wallTools([-135.4, -206.2], [-132, -206.2], 1); // foot of the Training & Placement stair
  function cyl(e, y, n, rad, h, color, top = rad) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, rad, h, 18), matt({ color }));
    m.position.set(e, y, -n); m.castShadow = m.receiveShadow = true; scene.add(m); shapes.push(m); return m;
  }

  // Hospital porch: wide canopy on round pink columns, steps, granite ramps with steel rails, glass doors
  {
    const h = CAMPUS.buildings[0], W = wallTools(h.poly[0], h.poly[1], area(h.poly) > 0 ? 1 : -1), u = W.L * 0.485;
    W.put(u, 6.1, 5.4, 15, 1.9, 11, '#f1e8cd'); W.put(u, 5.05, 5.4, 15.4, 0.3, 11.4, '#e6b59c'); W.put(u, 7.15, 5.4, 15.4, 0.3, 11.4, '#e6b59c');
    for (const s of [-1, 1]) { const [e, n] = W.at(u + s * 6.2, 9.6); cyl(e, 2.5, n, 0.55, 5, '#ecc4ad'); }
    W.put(u, 4.1, 0.55, 12, 1.9, 0.5, '#f1e4bd'); W.text('ARUNDATHI HOSPITAL', u, 4.1, 0.84, 7.5, 0.95, { fg: '#2c2a26' });
    for (let i = -2; i <= 2; i++) W.put(u + i * 1.5, 6.1, 10.92, 0.95, 0.9, 0.06, '#c98a6c'); // the canopy marks are not readable in public photos
    W.put(u, 1.85, 0.42, 10.5, 2.5, 0.1, '#3f5a55', 'glass');
    for (let i = -3; i <= 3; i++) W.put(u + i * 1.5, 1.85, 0.5, 0.08, 2.5, 0.1, '#cfd5d6');
    for (let i = 0; i < 4; i++) W.put(u, 0.075 + i * 0.15, (4 - i * 0.45) / 2, 8, 0.15, 4 - i * 0.45, '#8f9c97');
    for (const s of [-1, 1]) {
      W.put(u + s * 7, 0.35, 1.3, 6, 0.7, 2.4, '#59636a');
      for (const v of [1, 1.3, 1.6]) W.put(u + s * 7, v, 2.4, 6, 0.05, 0.05, '#d5dade');
      for (let i = 0; i < 5; i++) W.put(u + s * (4.2 + i * 1.4), 1.15, 2.4, 0.06, 0.95, 0.06, '#d5dade');
    }
  }
  for (const [e, n, w, d, f] of CAMPUS.houses) {
    const H = f * 3.1, col = ['#e8dccb', '#d9dfe2', '#ecd9c0', '#e2d2d0'][(rnd() * 4) | 0];
    box(e, H / 2, n, w, H, d, 0.26, col); box(e, H + 0.1, n, w + 0.6, 0.2, d + 0.6, 0.26, '#cfc9be');
    for (let k = 0; k < f; k++) for (const s of [-1, 1]) box(e + s * w * 0.24, k * 3.1 + 1.7, n, 1.3, 1.2, d + 0.1, 0.26, '#51626b', 'glass');
    const c = Math.cos(0.26), s = Math.sin(0.26);
    solids.push([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [e + x * c - y * s, n + x * s + y * c]));
  }

  await step('Marking the courts');
  // ---------- grounds: courts, track, walls, gates, fountain ----------
  const netting = cutMat(64, 64, (g) => { g.strokeStyle = '#d9dad6'; g.lineWidth = 5; for (const k of [0, 32, 64]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.moveTo(0, k); g.lineTo(64, k); g.stroke(); } }, true);
  for (const c of CAMPUS.courts) {
    const [a, b, c2, d] = c.poly, W = dist(a, b), L = dist(b, c2), gy = dip([(a[0] + c2[0]) / 2, (a[1] + c2[1]) / 2]);
    const t = texture(canvas(512, Math.round((512 * L) / W), (g, w, h) => {
      const k = w / W; g.fillStyle = c.base; g.fillRect(0, 0, w, h); g.strokeStyle = '#f5f5f2'; g.lineWidth = Math.max(3, k * 0.12);
      if (c.type === 'basketball') {
        const m = k * 1.6; g.fillStyle = c.key;
        for (const [y, s] of [[m, 1], [h - m, -1]]) { g.fillRect(w / 2 - k * 2.45, s > 0 ? y : y - k * 5.8, k * 4.9, k * 5.8); g.strokeRect(w / 2 - k * 2.45, s > 0 ? y : y - k * 5.8, k * 4.9, k * 5.8); g.beginPath(); g.arc(w / 2, y + s * k * 1.5, k * 6.4, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 2 * Math.PI); g.stroke(); }
        g.strokeRect(m, m, w - 2 * m, h - 2 * m); g.beginPath(); g.moveTo(m, h / 2); g.lineTo(w - m, h / 2); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, k * 1.8, 0, 7); g.stroke();
      } else { g.strokeRect(k * 2, k, w - 4 * k, h - 2 * k); g.beginPath(); for (const y of [h / 2, h / 2 - 3 * k, h / 2 + 3 * k]) { g.moveTo(k * 2, y); g.lineTo(w - k * 2, y); } g.stroke(); }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c2, d].flatMap((p) => [p[0], 0.19 + gy, -p[1]]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, matt({ map: t, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m);
    const mid = (p, q, k = 0.5) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], r = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (c.type === 'basketball') for (const [p, q] of [[mid(a, b), mid(d, c2)], [mid(d, c2), mid(a, b)]]) {
      const base = mid(p, q, 0.02), bd = mid(p, q, 0.07); cyl(base[0], 1.8, base[1], 0.1, 3.6, '#30343a');
      box(bd[0], 3.4, bd[1], 1.8, 1.1, 0.06, r, '#f4f4f2'); const rim = mid(p, q, 0.085);
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 20), matt({ color: '#d5521f' })); o.rotation.x = Math.PI / 2; o.position.set(rim[0], 3.05, -rim[1]); scene.add(o);
    } else { const p = mid(b, c2), q = mid(a, d); for (const v of [p, q]) for (let k = 0; k < 7; k++) cyl(v[0], gy + 0.2 + k * 0.36, v[1], 0.05, 0.36, k % 2 ? '#c8322b' : '#f2f2ee'); card(netting, p, q, gy + 1.45, gy + 2.4, 8); for (const [y, t] of [[2.42, 0.07], [1.44, 0.04]]) { const o = mid(p, q); box(o[0], gy + y, o[1], dist(p, q), t, 0.02, r, '#f2f2ee'); } }
  }
  {
    const { center: [cx, cy], halfWidth: w, halfLength: l, lane } = CAMPUS.track;
    const oval = (r) => { const p = [], s = l - w; for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI; p.push([cx + Math.cos(a) * r, cy + s + Math.sin(a) * r]); } for (let i = 0; i <= 32; i++) { const a = Math.PI + (i / 32) * Math.PI; p.push([cx + Math.cos(a) * r, cy - s + Math.sin(a) * r]); } return p; };
    flat(oval(w + lane), 0.17, groundMat('clay')); flat(oval(w), 0.18, groundMat('turf'));
    for (let i = 0; i <= 6; i++) { const p = oval(w + (lane * i) / 6); ribbon([...p, p[0]], 0.09, 0.2, mats.line ||= matt({ color: '#f3efe6' })); }
  }
  { // cricket pitch: a rectangle of rolled clay, 3.05 m x 22.6 m, with white creases, on a mown square inside mown rings
    const at = (x, y) => [-141.3 + x * 0.9916 + y * 0.13, -89 - x * 0.13 + y * 0.9916], q = (x0, x1, y0, y1) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], rings = texture(canvas(512, 512, (g) => { g.lineWidth = 2; for (let r = 252; r > 6; r -= 7) { g.strokeStyle = (r / 7) & 1 ? 'rgba(214,222,130,.13)' : 'rgba(40,80,20,.07)'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); } g.strokeStyle = 'rgba(240,244,214,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(256, 256, 253, 0, 7); g.stroke(); }));
    const m = flat(q(-27, 27, -27, 27), 0.115, look.pbr({ map: rings, transparent: true })), u = m.geometry.attributes.uv, p = m.geometry.attributes.position; for (let i = 0; i < u.count; i++) { const x = p.getX(i) + 141.3, y = p.getY(i) + 89; u.setXY(i, 0.5 + (x * 0.9916 - y * 0.13) / 54, 0.5 + (x * 0.13 + y * 0.9916) / 54); }
    const sheet = (x, y, h, material) => { const m = flat(q(-x, x, -y, y), h, material), u = m.geometry.attributes.uv, p = m.geometry.attributes.position; for (let i = 0; i < u.count; i++) { const e = p.getX(i) + 141.3, n = p.getY(i) + 89; u.setXY(i, 0.5 + (e * 0.9916 - n * 0.13) / (2 * x), 0.5 + (e * 0.13 + n * 0.9916) / (2 * y)); } return m; }; // one picture over a whole rectangle
    sheet(7.625, 12.4, 0.119, look.surface({ map: texture(canvas(320, 512, (g, w, h) => { for (let i = 0; i < 5; i++) { g.fillStyle = ['rgba(196,206,128,.34)', 'rgba(150,176,92,.26)'][i % 2]; g.fillRect((i * w) / 5, 0, w / 5, h); } g.fillStyle = 'rgba(214,198,140,.4)'; g.fillRect(w * 0.8, h * 0.06, w / 5, h * 0.88); for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(230,226,160,.16)' : 'rgba(50,80,24,.13)'; g.fillRect(rnd() * w, rnd() * h, 1.5, 4); } })), transparent: true, roughness: 0.92 }, { grain: 0.2, foot: false, close: true })); // the square: five strips side by side, one of them used last week
    sheet(1.525, 11.3, 0.127, look.surface({ map: texture(canvas(lite ? 192 : 384, lite ? 1420 : 2840, (g, w, h) => {
      const k = w / 3.05, X = (x) => (x + 1.525) * k, Y = (y) => h / 2 - y * k, blob = (x, y, r, c, sq = 1) => { g.save(); g.translate(X(x), Y(y)); g.scale(1, sq); const f = g.createRadialGradient(0, 0, 0, 0, 0, r * k); f.addColorStop(0, c); f.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = f; g.fillRect(-r * k, -r * k, 2 * r * k, 2 * r * k); g.restore(); };
      g.fillStyle = '#c9b184'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? 'rgba(255,244,210,.1)' : 'rgba(96,74,40,.07)'; g.fillRect((i * w) / 6, 0, w / 6, h); } // roller marks along its length
      for (let i = 0; i < 260; i++) blob((rnd() - 0.5) * 3, (rnd() - 0.5) * 22.6, 0.12 + rnd() * 0.45, rnd() < 0.5 ? 'rgba(226,206,160,.2)' : 'rgba(142,113,70,.15)', 1 + rnd() * 2);
      for (let i = 0; i < w * 24; i++) { g.fillStyle = ['rgba(255,246,218,.22)', 'rgba(92,70,40,.2)', 'rgba(126,134,70,.24)'][(rnd() * 3) | 0]; const s = 0.6 + rnd() * 1.6; g.fillRect(rnd() * w, rnd() * h, s, s * (1 + rnd() * 2)); }
      g.lineCap = 'round'; for (let i = 0; i < 90; i++) { let x = rnd() * w, y = rnd() * h, a = rnd() * 6.28; g.strokeStyle = `rgba(78,58,32,${0.16 + rnd() * 0.24})`; g.lineWidth = k * (0.003 + rnd() * 0.006); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { a += (rnd() - 0.5) * 1.3; x += Math.cos(a) * k * 0.07; y += Math.sin(a) * k * 0.07; g.lineTo(x, y); } g.stroke(); } // hairline cracks
      for (const s of [-1, 1]) { blob(0, 8.9 * s, 0.75, 'rgba(120,90,52,.5)', 0.8); blob(-0.45 * s, 8.4 * s, 0.45, 'rgba(108,80,46,.5)', 1.4); blob(0.55 * s, 8.2 * s, 0.42, 'rgba(112,84,48,.42)', 1.8); blob(0.1, 3.6 * s, 0.8, 'rgba(238,220,178,.3)', 2.6); } // where batters stand, bowlers land and the ball pitches
      for (const e of [0, w]) { const f = g.createLinearGradient(e, 0, e ? w - k * 0.1 : k * 0.1, 0); f.addColorStop(0, 'rgba(92,96,44,.55)'); f.addColorStop(1, 'rgba(92,96,44,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h); }
    })), roughness: 0.9 }, { grain: 0.25, foot: false, close: true }));
    const stumps = typeof Sports === 'undefined'; // the game has wickets of its own, which can be knocked over
    for (const s of [-1, 1]) { for (const [x0, x1, y0, y1] of [[-1.52, 1.52, 8.81, 8.86], [-1.32, 1.32, 10.035, 10.085], [-1.345, -1.295, 8.81, 11.2], [1.295, 1.345, 8.81, 11.2]]) flat(q(x0, x1, y0 * s, y1 * s), 0.133, mats.line ||= matt({ color: '#f3efe6', side: THREE.DoubleSide })); if (stumps) for (const x of [-0.11, 0, 0.11]) { const v = at(x, 10.06 * s); rod([v[0], 0, v[1]], [v[0], 0.71, v[1]], 0.019, '#e6cf9d'); } }
  }
  const put3 = (g, color, e, y, n, o = {}) => { const m = new THREE.Mesh(g, o.mat || matt({ color })); m.position.set(e, y, -n); if (o.rot) m.rotation.set(...o.rot); if (o.scale) m.scale.set(...o.scale); m.castShadow = m.receiveShadow = true; scene.add(m); shapes.push(m); return m; };

  // ---------- compound wall ----------
  const razor = cutMat(256, 128, (g) => { g.lineWidth = 3; for (let i = -1; i < 6; i++) for (const d of [0, 24]) { g.strokeStyle = d ? '#6f767a' : '#9ba2a5'; g.beginPath(); g.ellipse(i * 51.2 + 26 + d, 64, 34, 58, 0.18, 0, 7); g.stroke(); } g.fillStyle = '#b4babd'; for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, x = ((rnd() * 5) | 0) * 51.2 + 26; g.fillRect((x + Math.cos(a) * 34 + 256) % 256, 64 + Math.sin(a) * 58, 7, 3); } }, true);
  const barrier = (W, u0, u1, d0, d1) => solids.push(W.area(u0, u1, d0, d1));
  for (const { style, pts } of CAMPUS.walls) for (let i = 1; i < pts.length; i++) {
    const W = wallTools(pts[i - 1], pts[i], 1), n = Math.max(1, Math.round(W.L / 5.9)), w = W.L / n; barrier(W, 0, W.L, -0.12, 0.12);
    if (style === 'fence') { // low wall with a comb of staggered concrete posts
      W.put(W.L / 2, 0.45, 0, W.L, 0.9, 0.24, '#e6e3da'); W.put(W.L / 2, 0.14, 0.7, W.L, 0.28, 0.2, '#dddbd3');
      for (let u = 0.1, k = 0; u < W.L; u += 0.22, k++) W.put(u, 1.28, k % 2 ? 0.07 : -0.07, 0.12, 0.8 + ((k * 7) % 4) * 0.09, 0.12, '#4b4f53'); continue;
    }
    if (style === 'cream') card(razor, W.at(0, 0), W.at(W.L, 0), 2.42, 2.94, Math.round(W.L / 1.1));
    for (let k = 0; k <= n; k++) {
      const u = k * w, m = u + w / 2;
      if (style === 'cream') {
        if (k || i === 1) { for (const q of [-1, 1]) W.put(u + q * 0.425, 1.27, 0, 0.3, 2.54, 0.5, '#dcb563'); W.put(u, 2.32, 0, 1.15, 0.45, 0.5, '#dcb563'); W.put(u, 1.05, 0, 0.56, 2.1, 0.26, '#c49b4f'); for (const q of [-1, 1]) { const a = W.at(u, 0), b = W.at(u, q * 0.24); rod([a[0], 2.5, a[1]], [b[0], 2.98, b[1]], 0.018, '#26282b'); } }
        if (k < n) { W.put(m, 1.17, 0, w, 2.34, 0.2, '#cdbcae'); W.put(m, 2.38, 0, w, 0.09, 0.3, '#baa898'); for (const v of [0.15, 0.35, 0.55, 0.75]) for (const q of [-1, 1]) W.put(m, v, q * 0.1, w, 0.028, 0.014, '#94857a'); }
      } else {
        if (k || i === 1) W.put(u, 1.24, 0, 0.34, 2.48, 0.32, '#a7a49b');
        if (k < n) { W.put(m, 1.15, 0, w, 2.3, 0.12, k % 3 ? '#98958c' : '#8f8c84'); for (const v of [0.46, 0.92, 1.38, 1.84]) W.put(m, v, 0, w, 0.035, 0.145, '#6b6962'); }
      }
    }
  }
  { // roadside electricity poles with sagging wires
    const pole = [], wire = [], pts = CAMPUS.paths[0].pts; let left = 12;
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = dist(a, b), n = norm(a, b); for (; left < L; left += 34) { const q = [a[0] + ((b[0] - a[0]) * left) / L + n[0] * 5.8, a[1] + ((b[1] - a[1]) * left) / L + n[1] * 5.8]; if (!blocked(q, 0.8, true) && dist(q, [-266, -58]) > 9) pole.push([...q, Math.atan2(n[1], n[0])]); } left -= L; }
    pole.forEach(([e, n, r], i) => {
      rod([e, 0, n], [e, 8.6, n], 0.17, '#a5a299', 0.1); box(e, 8.2, n, 1.7, 0.1, 0.1, r, '#6f7478'); for (const x of [-0.75, 0, 0.75]) box(e + Math.cos(r) * x, 8.35, n + Math.sin(r) * x, 0.07, 0.2, 0.07, r, '#7a3b2c');
      const q = pole[i + 1]; if (q && dist([e, n], q) < 75) for (const x of [-0.75, 0, 0.75]) for (let k = 0, a = null; k <= 10; k++) { const t = k / 10, c = [e + (q[0] - e) * t + Math.cos(r) * x, 8.45 - Math.sin(t * Math.PI) * 0.7, -(n + (q[1] - n) * t + Math.sin(r) * x)]; if (a) wire.push(...a, ...c); a = c; }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#3b3d3e' })));
  }

  await step('Opening the gates');
  // ---------- gates ----------
  const geometric = cutMat(512, 256, (g) => { // MLRIT leaf, as filmed: close level bars crossed by diagonals, a quarter circle and a small key pattern
    g.strokeStyle = '#5a5e62'; g.lineWidth = 13; g.strokeRect(7, 7, 498, 242); g.lineWidth = 6; for (let y = 28; y < 256; y += 19) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } g.lineWidth = 8; for (const x of [150, 330]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    g.lineWidth = 11; for (const [a, b, c, d] of [[0, 20, 330, 250], [0, 250, 240, 60], [150, 130, 330, 8], [330, 150, 512, 20]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } g.beginPath(); g.arc(512, 250, 150, Math.PI, 4.71); g.stroke(); g.lineWidth = 8; for (const x of [352, 396, 440]) g.strokeRect(x, 16, 30, 40);
  }), ornate = cutMat(512, 256, (g) => { // hospital leaf: spear bars with scrolls
    g.strokeStyle = '#1b1c1e'; g.fillStyle = '#1b1c1e'; g.lineWidth = 14; g.strokeRect(7, 24, 498, 225); g.lineWidth = 7; for (const y of [70, 160]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    for (let x = 24; x < 512; x += 26) { g.lineWidth = 6; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 256); g.stroke(); g.beginPath(); g.moveTo(x - 7, 20); g.lineTo(x, 0); g.lineTo(x + 7, 20); g.fill(); } g.lineWidth = 6; for (let x = 60; x < 512; x += 98) { g.beginPath(); g.arc(x, 115, 32, 0, 7); g.stroke(); g.beginPath(); g.arc(x, 115, 14, 0, 7); g.stroke(); } g.fillRect(0, 205, 512, 51);
  });
  const leafPair = (W, u0, u1, mat, h, turn) => { for (const [u, s] of [[u0, 1], [u1, -1]]) { const l = (u1 - u0) / 2, a = W.at(u, -0.1), b = W.at(u + s * l * Math.cos(turn), -0.1 - l * Math.sin(turn)); card(mat, a, b, 0.12, h); solids.push([a, b, [b[0] + 0.05, b[1] + 0.05], [a[0] + 0.05, a[1] + 0.05]]); } };
  { // MLRIT main gate, measured from Street View: name-wall bay, 6.2 m opening, planted bay
    const S = [-255.6, -46], W = wallTools(S, [S[0] + 0.206 * 22.6, S[1] - 0.979 * 22.6], 1), blue = '#4d7fbd', line = '#2c62a6', maroon = '#7a2f2a';
    for (const [u, w] of [[0.75, 1.5], [7.05, 1.5], [14.65, 1.3], [21.95, 1.3]]) { W.put(u, 2.3, 0, w, 4.6, 1.3, blue); for (const q of [-1, 1]) { for (const v of [0.92, 1.84, 2.76, 3.68, 4.6]) W.put(u, v, q * 0.652, w, 0.03, 0.01, line); W.put(u, 2.3, q * 0.652, 0.03, 4.6, 0.01, line); } }
    W.put(11.3, 5.2, 0, 22.6, 1.2, 1.3, blue); for (const q of [-1, 1]) { W.put(11.3, 5.2, q * 0.652, 22.6, 0.03, 0.01, line); for (let u = 1.13; u < 22.6; u += 1.13) W.put(u, 5.2, q * 0.652, 0.03, 1.2, 0.01, line); }
    const serif = { font: 'Georgia, serif' }; W.text('MLR Institute of Technology', 11.9, 5.2, 0.67, 8.6, 1, serif); { const p = W.at(6.9, 0.68); for (let i = 0; i < 10; i++) put3(new THREE.CircleGeometry(0.13, 12), '#c3c8cd', p[0] + Math.cos(i * 0.6283) * 0.4 * Math.cos(W.face), 5.2 + Math.sin(i * 0.6283) * 0.4, p[1] - Math.cos(i * 0.6283) * 0.4 * -Math.sin(W.face), { rot: [0, W.face, 0] }).castShadow = false; for (const [r, c, o] of [[0.42, '#c3c8cd', 0], [0.2, '#8f979d', 0.01]]) { const m = put3(new THREE.CircleGeometry(r, 28), c, p[0] + W.n[0] * o, 5.2, p[1] + W.n[1] * o, { rot: [0, W.face, 0] }); m.castShadow = false; } }
    sign('MLR Institute of Technology', ...((p) => [p[0], 5.2, p[1]])(W.at(11, -0.67)), 8.6, 1, W.face + Math.PI, serif);
    W.put(3.9, 1.95, 0.12, 4.8, 3.9, 0.3, '#24262b'); W.text('MLR', 3.9, 2.55, 0.29, 2.6, 1, { fg: '#d9ac3e', ...serif }); W.text('INSTITUTE OF TECHNOLOGY', 3.9, 1.7, 0.29, 4.4, 0.6, { fg: '#d9ac3e', ...serif }); for (const u of [2.8, 4.6]) W.put(u, 3.1, -0.24, 0.9, 0.62, 0.34, '#efefec');
    W.put(18.3, 0.68, 0, 6, 1.36, 0.22, '#cbbba6'); W.put(18.3, 1.38, 0, 6, 0.08, 0.32, '#b8a893'); for (const u of [16.6, 18.3, 20]) for (const q of [-1, 1]) { W.put(u, 0.98, q * 0.115, 0.52, 0.4, 0.01, '#8f8371'); W.put(u, 0.98, q * 0.12, 0.42, 0.3, 0.012, '#3a4433'); }
    // raised earth beds behind black and white kerbs on both sides of the opening: soil banked half a metre up the wall and sloping down to the kerb
    { const pos = [], uv = [], beds = [[0.1, 7.7, 2.5, 0.52], [14.05, 22.5, 2.3, 0.46]]; for (const [u0, u1, out, top] of beds) { const nu = 14, nd = 5, P = (i, j) => { const u = u0 + ((u1 - u0) * i) / nu, k = j / nd, e = Math.min(1, Math.min(i, nu - i) / 2.2), d = 0.12 + (out - 0.12) * k, y = 0.2 + (top - 0.2) * (1 - k * k) * (0.45 + 0.55 * e) + 0.045 * Math.sin(u * 2.7 + j * 1.9) * (1 - k) * e, p = W.at(u, d); return [p[0], y, -p[1]]; }; for (let i = 0; i < nu; i++) for (let j = 0; j < nd; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const v = P(i + a, j + b); pos.push(...v); uv.push(v[0], -v[2]); }
        const line = [[u0, 0.7], [u0, out], [u1, out], [u1, 0.7]]; for (let q = 1, k = 0; q < 4; q++) { const [a, b] = [line[q - 1], line[q]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.72), along = Math.abs(b[0] - a[0]) > 0.01; for (let i = 0; i < n; i++, k++) { const t = (i + 0.5) / n; W.put(a[0] + (b[0] - a[0]) * t, 0.13, a[1] + (b[1] - a[1]) * t, along ? L / n - 0.01 : 0.2, 0.3, along ? 0.2 : L / n - 0.01, k % 2 ? '#26292d' : '#e8e6df'); } } barrier(W, u0, u1, 0.6, out + 0.1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('dry', 'free')); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
      plants.palm.push([...W.at(3.7, 1.35), 0.5, null, -1.72]); for (const [u, d, k, y] of [[1.2, 1.3, 0.4, 0.4], [6.2, 1.5, 0.34, 0.35], [5.3, 0.9, 0.3, 0.45], [15.2, 1.2, 0.35, 0.35], [21.3, 1.1, 0.5, 0.35], [19.4, 1.5, 0.3, 0.3]]) plants.bush.push([...W.at(u, d), k, null, y]); hedges.push([...W.at(18.6, -1.6), 1.7], [...W.at(20.4, -1.5), 1.5]); }
    { const q = [[7.85, -1.6], [14, -1.6], [14, 2.1], [7.85, 2.1]].map(([u, d]) => { const p = W.at(u, d); return [p[0], bed(p) + 0.012, -p[1]]; }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.flatMap((v) => [v[0], -v[2]]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('stamp', 'free')); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m); } // brown paving between the pillars
    for (const u of [6.9, 14.8]) W.put(u, 6.25, 0, 1.7, 0.9, 1.2, u < 9 ? '#d5cfc0' : '#aeaba3');
    { const at = (t, q, o = 0) => { const p = W.at(6.1 + t * 9.5, q * 0.6); return [p[0], 6.5 + Math.sin(t * Math.PI) * 2.1 + o, p[1]]; }; for (const q of [-1, 1]) for (const o of [0, 0.34]) for (let i = 0; i < 18; i++) rod(at(i / 18, q, o), at((i + 1) / 18, q, o), 0.055, maroon); for (let i = 0; i < 18; i++) { rod(at((i + 0.1) / 18, -1, 0.34), at((i + 0.8) / 18, 1, 0.34), 0.04, maroon); for (const q of [-1, 1]) rod(at(i / 18, q), at((i + 0.6) / 18, q, 0.34), 0.025, maroon); } } // curved steel crown
    leafPair(W, 7.85, 13.95, geometric, 2.25, 1.5); barrier(W, 0, 7.8, -0.65, 0.65); barrier(W, 14, 22.6, -0.65, 0.65);
    { const p = W.at(15.4, 3.2); rod([p[0], 0, p[1]], [p[0], 2.3, p[1]], 0.025, '#d8dcde'); put3(new THREE.ConeGeometry(1.25, 0.5, 8, 1, true), '#d8481f', p[0], 2.3, p[1], { mat: matt({ color: '#d8481f', side: THREE.DoubleSide }) }); box(p[0] + 0.5, 0.45, p[1] + 0.3, 0.45, 0.06, 0.45, 0.3, '#2a55a0'); box(p[0] + 0.7, 0.75, p[1] + 0.3, 0.05, 0.6, 0.45, 0.3, '#2a55a0'); }
  }
  { // hospital and medical college gate on the west side
    const g = CAMPUS.gates[1], W = wallTools(g.at, g.to, 1), L = W.L;
    for (const u of [-0.35, L + 0.35]) { W.put(u, 1.25, 0, 0.7, 2.5, 0.7, '#e6d8bd'); W.put(u, 2.56, 0, 0.9, 0.14, 0.9, '#cbb994'); barrier(W, u - 0.35, u + 0.35, -0.35, 0.35); const p = W.at(u, 0.2); rod([p[0], 0, p[1]], [p[0], 5.9, p[1]], 0.06, '#e9eaea'); }
    W.put(L / 2, 5.55, 0.2, L + 1, 1.1, 0.12, '#f3f4f4'); W.text('ARUNDATHI INSTITUTE OF', L / 2, 5.82, 0.27, L + 0.4, 0.46, { fg: '#1f4a94' }); W.text('MEDICAL SCIENCES & HOSPITAL', L / 2, 5.32, 0.27, L + 0.4, 0.46, { fg: '#b3262a' }); leafPair(W, 0.05, L - 0.05, ornate, 2.1, 1.45);
  }
  { // service gate on the north side
    const g = CAMPUS.gates[2], W = wallTools(g.at, g.to, -1), L = W.L, a = W.at(0, 0), b = W.at(L, 0);
    for (const p of [a, b]) { rod([p[0], 0, p[1]], [p[0], 5, p[1]], 0.07, '#7b5138'); solids.push([[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]].map(([x, y]) => [p[0] + x, p[1] + y])); } for (const y of [4.4, 5]) rod([a[0], y, a[1]], [b[0], y, b[1]], 0.05, '#7b5138'); for (let k = 0; k < 9; k++) { const p = W.at((L * k) / 9, 0), q = W.at((L * (k + 1)) / 9, 0); rod([p[0], k % 2 ? 5 : 4.4, p[1]], [q[0], k % 2 ? 4.4 : 5, q[1]], 0.03, '#7b5138'); }
    leafPair(W, 0.1, L - 0.1, ornate, 2.3, 1.45);
  }
  const sculpt = Sculptures(), stand = (mesh, e, y, n, turn, k = 1) => { mesh.position.set(e, y, -n); mesh.rotation.y = turn; mesh.scale.setScalar(k); scene.add(mesh); if (mesh.geometry.attributes.position.count > 15000) { let last = mesh.geometry; const far = [0.022, 0.05, 0.1].map((cell) => { last = look.coarse(last, cell); const m = new THREE.Mesh(last, mesh.material); m.castShadow = m.receiveShadow = true; m.position.copy(mesh.position); m.rotation.copy(mesh.rotation); m.scale.copy(mesh.scale); m.visible = false; scene.add(m); return m; }); lods.push([mesh, ...far]); } return mesh; }; // finely carved things get lighter copies for 14, 32 and 65 metres
  { // fountain garden in front of the main block: brick edge, hedge, lawn, blue pool, Saraswati Devi statue, stone mushrooms, little arched bridges
    const [e, n] = CAMPUS.fountain.at, R = CAMPUS.fountain.r, mb = CAMPUS.buildings.find((b) => b.id === 'mlrit'), W = wallTools(mb.poly[0], mb.poly[1], area(mb.poly) > 0 ? 1 : -1), f = [Math.sin(W.face), -Math.cos(W.face)], sd = [-f[1], f[0]]; // f points away from the building
    const g = (a, b) => [e + sd[0] * a + f[0] * b, n + sd[1] * a + f[1] * b], ring = (r, y, m) => flat(Array.from({ length: 56 }, (_, i) => [e + Math.cos((i / 56) * 6.2832) * r, n + Math.sin((i / 56) * 6.2832) * r]), y, m), rect = (x0, x1, z0, z1) => [g(x0, z0), g(x1, z0), g(x1, z1), g(x0, z1)];
    // Layout from the drone and front shots of the college video: a gently mounded lawn inside a low brick edge and a flowering hedge; statue in the middle on its log table; basin in front of it; a bridge at each back corner.
    const lift = (a, b) => 0.2 + 0.3 * Math.max(0, 1 - (a * a + b * b) / (R * R)), up = (a, b, y) => { const p = g(a, b); return [p[0], lift(a, b) + y, p[1]]; };
    { const pos = [], uv = [], idx = [], N = 48, K = 7; for (let k = 0; k <= K; k++) for (let i = 0; i <= N; i++) { const a = (i / N) * 6.2832, r = (R * k) / K, p = g(Math.cos(a) * r, Math.sin(a) * r); pos.push(p[0], 0.2 + 0.3 * (1 - (r / R) ** 2), -p[1]); uv.push(...p); if (k && i) { const q = k * (N + 1) + i; idx.push(q - N - 2, q - 1, q, q - N - 2, q, q - N - 1); } } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); m.computeVertexNormals(); if (m.attributes.normal.getY(0) < 0) { m.index.array.reverse(); m.computeVertexNormals(); } const o = new THREE.Mesh(m, groundMat('lawn', 'free')); o.receiveShadow = true; scene.add(o); }
    for (let i = 0, k = Math.round((R * 6.2832) / 0.15); i < k; i++) { const a = (i / k) * 6.2832, p = [e + Math.cos(a) * R, n + Math.sin(a) * R]; box(p[0], bed(p) + 0.12, p[1], 0.22, 0.28, 0.135, a, ['#a4644f', '#ae7059', '#985a47', '#a86a58'][(i * 7) % 4]); } // bricks on end
    const petal = []; for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.2832, x = Math.cos(a) * (R - 0.62), z = Math.sin(a) * (R - 0.62), front = z > 1.5; if (Math.abs(Math.abs(x) - 4.35) < 0.75 && z < -2.6) continue; if (front && i % 4 === 0) continue; const p = g(x, z), k = (front ? 0.54 : 0.66) + ((i * 7) % 5) * 0.03; hedges.push([...p, k, front ? [1.75, 1.6, 0.55] : i % 3 ? null : [1.25, 1.2, 0.8], 0.16]); if (!front || i % 4 === 1) for (let q = 0; q < 9; q++) { const b = q * 2.4 + i, r = 0.18 + ((q * 5) % 4) * 0.07; petal.push([p[0] + Math.cos(b) * r, 0.5 + k * 0.42 + ((q * 3) % 4) * 0.035, p[1] + Math.sin(b) * r, q % 3]); } } // clipped yellow-green at the front, pink and white flowers elsewhere
    { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.035, 0), matt({}), petal.length), M4 = new THREE.Matrix4(), c = new THREE.Color(); petal.forEach(([x, y, z, k], i) => { m.setMatrixAt(i, M4.makeTranslation(x, y, -z)); m.setColorAt(i, c.set(['#f0c3cd', '#f7ece9', '#e59db0'][k])); }); scene.add(m); }
    // stone-edged basin with four spray pipes, a faux log lying along each long side
    flat(rect(-2.35, 2.35, 1.25, 3.15), 0.53, matt({ color: '#59605d' })); { const m = flat(rect(-2.2, 2.2, 1.4, 3), 0.55, look.water('#26403c', { waves: 1.5 })); m.receiveShadow = true; }
    for (const [x, z, w, t] of [[0, 1.2, 4.9, 0.18], [0, 3.2, 4.9, 0.18], [-2.36, 2.2, 0.18, 1.85], [2.36, 2.2, 0.18, 1.85]]) { const p = g(x, z); box(p[0], 0.5, p[1], w, 0.34, t, W.rot, '#8e8c86'); }
    for (const [x0, x1, z, r, c] of [[-2.9, -0.2, 3.5, 0.15, '#5f5148'], [0.1, 2.8, 3.52, 0.16, '#6a584c']]) { const a = g(x0, z), b = g(x1, z + 0.06), y = lift(0, z) + 0.1; rod([a[0], y, a[1]], [b[0], y, b[1]], r, c, r * 0.88); } for (const x of [-1.6, -0.55, 0.55, 1.6]) { const p = g(x, 2.2); rod([p[0], 0.54, p[1]], [p[0], 0.74, p[1]], 0.028, '#d9dddd'); }
    { const p = g(0, -4.5), y = lift(0, -4.5); box(p[0], y + 0.46, p[1], 2.3, 0.07, 0.46, W.rot, '#e6e4de'); for (const q of [-0.95, 0, 0.95]) { const v = g(q, -4.5), k = g(q, -4.74); box(v[0], y + 0.22, v[1], 0.09, 0.46, 0.4, W.rot, '#d9d7d0'); box(k[0], y + 0.62, k[1], 0.09, 0.8, 0.05, W.rot, '#d9d7d0'); } const k = g(0, -4.7); for (const h of [0.66, 0.82, 0.98]) box(k[0], y + h, k[1], 2.3, 0.11, 0.04, W.rot, '#e6e4de'); } // white slatted bench at the back
    const c = g(0, -1.2); stand(sculpt.logs(), c[0], lift(0, -1.2) - 0.05, c[1], W.face); stand(sculpt.saraswati(), c[0], lift(0, -1.2) + 0.86, c[1], W.face); plants.palm.push([...g(0.25, -2.75), 0.56, null, -1.75]); // sago palm behind the statue
    for (const q of [-1, 1]) { const p = up(q * 3.45, -2.95, -0.04); stand(sculpt.bridge(2.7, 1.15), ...p, W.face + q * 0.74); }
    for (const [a, b, k] of [[-1.85, -4.75, 0.85], [1.85, -4.75, 0.85], [-4.95, -0.9, 1], [4.95, -0.9, 1], [-5, 1.7, 1.05], [5, 1.7, 1.05], [-3.75, 3.75, 1.1], [3.75, 3.75, 1.1], [-1.5, 4.75, 0.95], [1.5, 4.75, 0.95]]) { // stone mushrooms: broad thatched caps on short log stems
      const p = g(a, b), y = lift(a, b) - 0.03; rod([p[0], y, p[1]], [p[0], y + 0.66 * k, p[1]], 0.17 * k, '#6a4a3c', 0.14 * k); box(p[0] + f[0] * 0.15 * k, y + 0.36, p[1] + f[1] * 0.15 * k, 0.1, 0.13, 0.03, W.rot, '#b99c80'); put3(new THREE.LatheGeometry([[0.12, 0.03], [0.34, -0.01], [0.55, -0.05], [0.585, -0.02], [0.5, 0.07], [0.34, 0.155], [0.16, 0.215], [0, 0.23]].map((q) => new THREE.Vector2(q[0] * k, q[1] * k)), 26), '#c9b294', p[0], y + 0.66 * k, p[1]);
    }
    solids.push(Array.from({ length: 16 }, (_, i) => [e + Math.cos(i * 0.3927) * (R + 0.2), n + Math.sin(i * 0.3927) * (R + 0.2)]));
    // front gardens, from the 360 photo: clipped hedge along the kerb, lollipop trees, orange and red flowers, slim palms, notice boards
    const mid = W.L / 2, gr = (x, d) => W.at(mid + x, d), edge = (x) => (x < 0 ? (x > -27 ? 9.1 + ((x + 10.2) * 2.1) / 16.8 : 7 + ((x + 27) * 2) / 13.5) : 8.6), orange = [2.4, 1.05, 0.4], crimson = [2.6, 0.35, 0.7];
    const topiary = (x, d) => { const p = gr(x, d); rod([p[0], 0, p[1]], [p[0], 1.15, p[1]], 0.035, '#6b5138'); hedges.push([...p, 0.72, [1.15, 1.25, 0.8], 1.05]); };
    for (let x = 10.9; x < 40; x += 0.92) { hedges.push([...gr(-x, edge(-x) - 0.65), 0.55]); if (x < 13 || x > 15) hedges.push([...gr(x, x < 14 ? 7 : 6.2), 0.55]); hedges.push([...gr(-x, edge(-x) - 2.5), 0.42, orange]); }
    for (let x = 14.5; x < 40; x += 4.1) { topiary(-x, edge(-x) - 1.6); topiary(x + 2, 5); }
    for (const [x0, x1, d] of [[-17, -11.4, 5.2], [12, 19, 4.2], [24, 33, 3.4], [-36, -29, 2.2]]) for (let x = x0; x < x1; x += 0.9) hedges.push([...gr(x, d), 1.05, crimson], [...gr(x + 0.4, d - 1), 1.2, crimson]);
    for (const [x, d, k] of [[-11.6, 3.4, 1.3], [-12.7, 4.2, 1.5], [-13.8, 3.2, 1.2], [-14.6, 4.4, 1.4], [-16, 3.5, 1.25], [-21, 4, 1.2], [-25, 3.8, 1.35], [-31, 3.4, 1.15], [-36.5, 3, 1.25], [12.2, 3.2, 1.45], [13.3, 4, 1.2], [14.6, 3.3, 1.35], [20, 3.5, 1.2], [27, 3.6, 1.35], [29, 3, 1.2], [31, 3.8, 1.3], [35, 3.2, 1.2]]) plants.palm.push([...gr(x, d), k]);
    for (const [x, d, k] of [[17.5, 6.6, 1.05], [21.5, 7.4, 1.2], [25.5, 8.8, 1], [31, 9.5, 1.1]]) plants.treeA.push([...gr(x, d), k]); for (const [x, d] of [[16, 11], [19.5, 12.6], [27, 12]]) hedges.push([...gr(x, d), 1.2]);
    for (const x of [-10.1, 10.3]) kerbRow([gr(x, 1.5), gr(x, 9)], { base: () => 0.2, len: 0.9 }); // kerb at the sides of the forecourt
    { const p = gr(-13.2, 8); box(p[0], 2, p[1], 3.2, 1.5, 0.07, W.rot, '#f1f1ef'); const t = gr(-13.9, 8.05), u = gr(-12.4, 8.05); box(t[0], 2.1, t[1], 1.5, 1.1, 0.02, W.rot, '#b9cbd2'); box(u[0], 2, u[1], 1.4, 1.35, 0.02, W.rot, '#dfe6e4'); box(t[0], 2.68, t[1], 1.55, 0.18, 0.03, W.rot, '#c5342c'); for (const x of [-14.2, -12.2]) { const v = gr(x, 8); rod([v[0], 0, v[1]], [v[0], 1.4, v[1]], 0.04, '#8b9297'); } } // campus map board
  }
  await step('Building the main block');
  // ---------- main block: porch, lobby, rooms and first floor ----------
  const mainBlock = CAMPUS.buildings.find((b) => b.id === 'mlrit'), hall = wallTools(mainBlock.poly[0], mainBlock.poly[1], area(mainBlock.poly) > 0 ? 1 : -1);
  hall.disc = (u, v, d, r) => { const [e, n] = hall.at(u, d); disc(e, v, n, r, '#fff6dc', 'glow'); };
  hall.round = (u, v, d, r, color) => { const [e, n] = hall.at(u, d); put3(new THREE.CircleGeometry(r, 32), color, e, v, n, { rot: [0, hall.face, 0] }).castShadow = false; };
  const main = MainBlock({ scene, W: hall, look, solids, plants, glassMat });

  // ---------- how the blocks join, from the 360 photos and satellite ----------
  { // two cream bridges, one above the other, from the corner landing of the MT Block down to the C.V. Raman Block
    const mt = CAMPUS.buildings.find((b) => b.id === 'library'), W = wallTools(mt.poly[0], mt.poly[1], area(mt.poly) > 0 ? 1 : -1), cream = '#f0dfcd', v3 = (p, y) => [p[0], y, -p[1]], bar = '#474b4f';
    const rail = (p, q, y0, y1, d = 0.4) => { const L = dist(p, q), a = Math.atan2(q[1] - p[1], q[0] - p[0]); quad(cream, v3(p, y0 - 0.55), v3(q, y1 - 0.55), v3(q, y1 + d), v3(p, y0 + d)); for (const h of [0.2, 0.42, 0.64]) rod([p[0], y0 + d + h, p[1]], [q[0], y1 + d + h, q[1]], 0.022, bar); for (let i = 0, k = Math.max(2, Math.round(L / 1.8)); i <= k; i++) { const t = i / k, e = p[0] + (q[0] - p[0]) * t, n = p[1] + (q[1] - p[1]) * t, y = y0 + (y1 - y0) * t; rod([e, y + d, n], [e, y + d + 0.66, n], 0.024, bar); } };
    const A = [W.at(0.1, 3.1), W.at(3.1, 3.1)], B = [[-132.15, -213.6], [-134.7, -212.9]], E = [[-132.15, -207.2], [-134.7, -206.5]];
    for (const [y0, y1] of [[11.1, 10.5], [7.4, 7]]) {
      const l = [W.at(0, 0), W.at(3.4, 0), W.at(3.4, 3.2), W.at(0, 3.2)]; for (const [k, c] of [[-0.5, '#d9c6b3'], [0, '#a9654f']]) { quad(c, ...l.map((p) => v3(p, y0 + k))); quad(c, v3(A[0], y0 + k), v3(A[1], y0 + k), v3(B[1], y1 + k), v3(B[0], y1 + k)); quad(c, v3(B[0], y1 + k), v3(B[1], y1 + k), v3(E[1], y1 + k), v3(E[0], y1 + k)); }
      rail(l[0], l[3], y0, y0); rail(l[1], l[2], y0, y0); rail(A[0], B[0], y0, y1); rail(A[1], B[1], y0, y1); rail(B[1], E[1], y1, y1); rail(E[0], E[1], y1, y1);
    }
    for (const [p, h, t] of [[W.at(0.05, 3.15), 11.6, 0.6], [[-134.7, -211.5], 10.2, 0.5]]) { box(p[0], h / 2, p[1], t, h, t, W.rot, cream); solids.push([[p[0] - t / 2, p[1] - t / 2], [p[0] + t / 2, p[1] - t / 2], [p[0] + t / 2, p[1] + t / 2], [p[0] - t / 2, p[1] + t / 2]]); }
  }
  { // open portal where the road runs in between the Aeronautical and J.C. Bose blocks, with floors above it
    const W = wallTools([-260.2, -161.2], [-259.5, -165.5], -1), L = W.L, c = L / 2, cream = '#f1d6be';
    W.put(c, 10.6, -4.35, L + 0.5, 14, 6.5, cream); W.put(c, 17.8, -4.35, L + 0.7, 0.3, 6.8, '#f1efe9'); W.put(c, 3.35, -0.25, L, 0.5, 0.5, '#eccfae'); W.put(c, 3.5, -1, L, 0.14, 1.6, '#d9c7ae'); W.put(c, 1.75, -7.4, L, 3.5, 0.2, '#6a5f52'); W.put(c, 1.15, -7.28, 1.8, 2.3, 0.08, '#3a2b22'); for (const u of [0.12, L - 0.12]) W.put(u, 1.7, -4, 0.2, 3.4, 6.8, '#8d8170');
    for (let f = 1; f < 5; f++) { W.put(c, f * 3.5 + 2, -1.07, 2.5, 1.6, 0.1, '#e9e3d6'); W.put(c, f * 3.5 + 2, -1.03, 2.3, 1.4, 0.1, '#3f474a', 'glass'); W.put(c, f * 3.5 + 2, -0.96, 0.06, 1.4, 0.05, '#e9e3d6'); W.put(c, f * 3.5 + 2.95, -0.8, 2.9, 0.12, 0.6, '#eccfae'); }
    solids.push(W.area(0, L, -7.5, -6.6));
  }
  await step('Building the open auditorium');
  // ---------- open auditorium in front of the JC Block, from the college video ----------
  // Its own frame: x = metres right of the middle of the building, d = metres out from the wall. Rows run straight, then turn 45 degrees towards the stage at both ends.
  // On the building side the seats step down again: two dark sitting tiers, a deck, then the tiled terrace in front of the hall. BACK = [where it starts, height], for the sitting part and for the small steps beside the ramp.
  const BACK = { sit: [[0, 0.9], [4, 1.2], [5.75, 1.57]], step: [[0, 0.9], [5.1, 1.2], [5.5, 1.39], [5.8, 1.57], [6.08, 1.76]], hall: 2.2, walk: 4, ramp: 5.5 }; // walk = clear width beside the building
  function auditorium(p) { // floor height, or null outside it
    const [u, d] = JW.local(p), a = Math.abs(u - jm), { rows, rise, deep: t, front, turn, wing, aisle, back, floor, foot, pit, gap, steps, tread } = AU, edge = front - back; if (d > 26 || a > 19 || d < -9) return null;
    if (d < 0) return a < 2.7 ? floor : null; if (a < aisle && d >= BACK.ramp && d < front + gap) return d < foot ? 1.2 - ((1.2 + pit) * (d - BACK.ramp)) / (foot - BACK.ramp) : -pit;
    if (d < edge) { if (a > turn + back * 0.4142) return null; return (a < BACK.hall ? BACK.step : BACK.sit).filter(([q]) => d >= q).at(-1)[1]; }
    const s = Math.max(front - d, (a - turn - (d - front)) * 0.7071), along = (a - turn + d - front) * 0.7071; if (s <= -gap || s > back) return 0;
    if (along > wing) return s <= 0 && along < auEnd ? -pit + (pit * Math.ceil((along - wing) / tread)) / (steps + 1) : 0; return s <= 0 ? -pit : Math.min(rows, Math.ceil(s / t)) * rise - pit;
  }
  {
    const { rows, rise, deep: t, front, turn, wing, aisle, back, floor, foot } = AU, top = rows * rise - AU.pit, white = '#e9e6dd', dark = '#1c2023', tread = '#aeafab', at = (x, d, y) => { const p = JW.at(jm + x, d); return [p[0], y, -p[1]]; }, q7 = 0.7071;
    for (const g of [-1, 1]) {
      const row = (s, y) => [[aisle, front - s], [turn + s * 0.4142, front - s], [turn + (wing + s) * q7, front + (wing - s) * q7]].map(([x, d]) => at(g * x, d, y)), strip = (c, s0, y0, s1, y1) => { const a = row(s0, y0), b = row(s1, y1); for (const i of [0, 1]) quad(c, a[i], a[i + 1], b[i + 1], b[i]); };
      for (let i = 0; i < rows; i++) { const y = i * rise - AU.pit, s = i * t, end = i === rows - 1 ? back : s + t; strip(white, s, y, s, y + rise); strip('#f1efe8', s - 0.03, y + rise + 0.004, s + 0.2, y + rise + 0.004); strip(['#9a958b', '#a39d92', '#918c83'][i % 3], s + 0.2, y + rise, end, y + rise); for (const k of [0, 2]) quad(white, row(s, y)[k], row(back, y)[k], row(back, y + rise)[k], row(s, y + rise)[k]); }
      { const a = row(back, top), z = row(back, 0); quad('#d5cfc2', a[1], a[2], z[2], z[1]); } const c = turn + back * 0.4142, b = front - back;
      const slab = (x0, x1, d0, d1, y) => { const m = jm + (g * (x0 + x1)) / 2, w = x1 - x0; JW.put(m, y / 2 - 0.02, (d0 + d1) / 2, w, y - 0.04, d1 - d0, dark, 'satin'); JW.put(m, y - 0.02, (d0 + d1) / 2 - 0.02, w + 0.03, 0.045, d1 - d0 + 0.04, tread); }; // dark granite sides, pale top
      slab(BACK.hall, c, BACK.walk, b, 1.2); slab(BACK.hall, c, BACK.sit[2][0], b, 1.57); BACK.step.slice(1).forEach(([d0, y], i) => slab(i ? aisle : 0, BACK.hall, d0, i ? b : BACK.ramp, y)); JW.put(jm + g * (aisle + c) / 2, 1.75, b - 0.02, c - aisle, 0.36, 0.04, dark, 'satin'); JW.put(jm + g * (aisle + c) / 2, top - 0.02, b + 0.05, c - aisle, 0.045, 0.2, tread);
      const block = (x0, x1, d0, d1) => solids.push([[x0, d0], [x1, d0], [x1, d1], [x0, d1]].map(([x, d]) => JW.at(jm + g * x, d))); block(aisle, aisle + 0.08, BACK.step[3][0], front + 0.05); block(c, c + 0.1, 0, b);
      solids.push([[wing, 0], [wing, back], [wing + 0.1, back], [wing + 0.1, 0]].map(([l, s]) => JW.at(jm + g * (turn + (l + s) * q7), front + (l - s) * q7)), [[0, back], [wing, back], [wing, back + 0.1], [0, back + 0.1]].map(([l, s]) => JW.at(jm + g * (turn + s * 0.4142 * (l ? 0 : 1) + (l ? (l + s) * q7 : 0)), l ? front + (l - s) * q7 : front - s)));
      for (let i = 0; i < 7; i++) JW.put(jm + g * (12 + i * 1.6), 0.3, 1, 1.5, 0.6, 0.12, '#cdc4b4'); for (let i = 0; i < 10; i++) hedges.push([...JW.at(jm + g * (11.8 + i * 1.1), 0.6), 0.9 + (i % 3) * 0.2, i % 4 === 2 ? [2.3, 0.45, 0.6] : null]); for (let i = 0; i < 6; i++) hedges.push([...JW.at(jm + g * (3.3 + i), 0.35), 0.42 + (i % 3) * 0.08, null, floor]); // plants under the windows
      // white retaining wall between the stage and the sunken strip, coping on top, and the small white steps that close the strip at this end
      { const s = -AU.gap, P = (q, y) => [q[0], y, -q[1]], w0 = JW.at(jm, front + AU.gap), w1 = auAt(g, null, s), w2 = auAt(g, auEnd, s), z0 = auAt(g, wing, 0), z1 = auAt(g, auEnd, 0); for (const [p, q] of [[w0, w1], [w1, w2], [z0, z1]]) { quad('#ece9e1', P(p, -AU.pit), P(q, -AU.pit), P(q, 0.17), P(p, 0.17)); quad('#ece9e1', P(q, -AU.pit), P(p, -AU.pit), P(p, 0.17), P(q, 0.17)); const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r = Math.atan2(q[1] - p[1], q[0] - p[0]); box(m[0], 0.16, m[1], dist(p, q), 0.07, 0.3, r, '#f4f2ec'); solids.push([p, q, [q[0] + 0.06, q[1] + 0.06], [p[0] + 0.06, p[1] + 0.06]]); }
        const mid = auAt(g, wing + (AU.steps * AU.tread) / 2, s / 2), r = Math.atan2(z1[1] - z0[1], z1[0] - z0[0]), c = Math.cos(r), q = Math.sin(r); for (let i = 0; i < AU.steps; i++) { const y = (AU.pit * (i + 1)) / (AU.steps + 1), k = (i - (AU.steps - 1) / 2) * AU.tread; box(mid[0] + c * k, -AU.pit + y / 2, mid[1] + q * k, AU.tread + 0.01, y, AU.gap, r, i % 2 ? '#e4e1d9' : '#efede6'); }
        const e0 = auAt(g, auEnd, 0), e1 = auAt(g, auEnd, s); quad('#ece9e1', P(e0, -AU.pit), P(e1, -AU.pit), P(e1, 0.15), P(e0, 0.15)); quad('#ece9e1', P(e1, -AU.pit), P(e0, -AU.pit), P(e0, 0.15), P(e1, 0.15)); }
    }
    // the two spreading trees stand on the gate side only: one in the top row by the ramp, one behind the turn of the seats
    plants.treeA.push([...JW.at(jm - 3.5, 7.2), 1.05, null, 1.7], [...JW.at(jm - 14.4, 7.4), 1.6]);
    flat([auAt(-1, null, 0.1), auAt(-1, auEnd, 0.1), auAt(-1, auEnd, -AU.gap), auAt(-1, null, -AU.gap), auAt(1, null, -AU.gap), auAt(1, auEnd, -AU.gap), auAt(1, auEnd, 0.1), auAt(1, null, 0.1)], -AU.pit + 0.01, groundMat('yard', 'free')); // brick floor of the sunken strip
    { // terrace tiles, brick ramp, the green, white and red drum at its foot, and a kerbed bed of red dracaena
      const c = turn + back * 0.4142; for (const [w, d0, d1] of [[2 * c, 0, BACK.walk], [2 * BACK.hall, BACK.walk, BACK.step[1][0]]]) JW.put(jm, floor / 2 - 0.02, (d0 + d1) / 2, w, floor - 0.04, d1 - d0, '#8b867d'); for (const [w, d0, d1] of [[2 * c, 0, BACK.walk], [2 * BACK.hall, BACK.walk, BACK.step[1][0]]]) { JW.put(jm, floor - 0.02, (d0 + d1) / 2, w, 0.04, d1 - d0, '#8b939b'); for (let x = -w / 2 + 0.6; x < w / 2; x += 0.6) JW.put(jm + x, floor + 0.002, (d0 + d1) / 2, 0.014, 0.006, d1 - d0, '#5d6a76'); for (let y = d0 + 0.6; y < d1; y += 0.6) JW.put(jm, floor + 0.002, y, w, 0.006, 0.014, '#5d6a76'); }
      const g = new THREE.BufferGeometry(), v = [[-aisle, BACK.ramp, 1.2], [aisle, BACK.ramp, 1.2], [aisle, foot, 0.015 - AU.pit], [-aisle, foot, 0.015 - AU.pit]].map(([x, d, y]) => at(x, d, y)); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(v.flatMap((q) => [q[0], -q[2]]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('yard', 'free')); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
      const q = JW.at(jm - 1.6, 18.05); for (const [r, y, h, k] of [[0.46, 0.21, 0.2, '#1f7f52'], [0.44, 0.36, 0.1, '#f1f1ec'], [0.22, 0.45, 0.1, '#cf3a35']]) cyl(q[0], y - AU.pit - 0.1, q[1], r, h, k); solids.push(JW.area(jm - 2, jm - 1.2, 17.65, 18.45));
      kerb([[-17, 15.5], [-16, 17.8], [-14.2, 20.2], [-10.5, 22.6], [-4, 24.4], [4, 25], [10, 24.6], [15, 21.8], [16.2, 17]].map(([x, d]) => JW.at(jm + x, d)));
      { const bed = [[13.4, 16.4], [16.6, 15.2], [17, 18.6], [13.8, 18.4]].map(([x, d]) => JW.at(jm + x, d)); kerb([...bed, bed[0]]); flat(bed, 0.24, groundMat('lawn')); for (const [x, d, k] of [[14.4, 17.2, 0.6], [15.8, 16.4, 0.95], [16, 17.8, 0.6]]) plants.bush.push([...JW.at(jm + x, d), k, [2.4, 0.38, 0.62], 0.2]); }
    }
    // two-storey entrance hall
    const F = jcb.fh, hall = [[-2.7, 0], [2.7, 0], [2.7, -9], [-2.7, -9]].map(([x, d]) => JW.at(jm + x, d)); flat(hall, floor + 0.012, groundMat('slab')); quad('#caa68c', ...hall.map((p) => [p[0], floor + 2 * F, -p[1]]));
    for (const g of [-1, 1]) { JW.put(jm + g * 2.95, floor + F, 0.35, 0.5, 2 * F, 0.95, '#e8c6ac'); JW.put(jm + g * 2.62, floor + 1.7, -4.4, 0.06, 1.2, 2, '#2a5a78'); JW.put(jm + g * 2.6, floor + 1.7, -4.4, 0.05, 1, 1.8, '#e8e4d8'); }
    JW.put(jm, floor + 2 * F + 0.1, 0.35, 6.4, 0.6, 0.95, '#f0d8c3'); JW.put(jm, floor + F - 0.12, -6, 5.4, 0.5, 6, '#d3a98c'); for (const h of [0.45, 0.7, 0.95, 1.15]) JW.put(jm, floor + F + h, -3.05, 5.4, 0.045, 0.045, '#3b3f43'); for (let x = -2.6; x < 2.7; x += 1.04) JW.put(jm + x, floor + F + 0.6, -3.05, 0.05, 1.15, 0.05, '#3b3f43');
    JW.put(jm, floor + 1.25, -8.94, 2.6, 2.5, 0.08, '#2c2320'); JW.put(jm, floor + F + 1.3, -8.94, 3.6, 2, 0.08, '#33393c', 'glass'); for (const d of [-4.6, -7.4]) { const p = JW.at(jm, d); disc(p[0], floor + F - 0.39, p[1], 0.2, '#fff6dc', 'glow'); } solids.push(JW.area(jm - 2.7, jm + 2.7, -9, -8.8));
  }

  await step('Setting out the seats');
  // ---------- seating and small things, from the 360 photos ----------
  for (const [kind, e, n, deg, up = 0] of CAMPUS.seats) {
    const r = (deg * Math.PI) / 180, at = (x, y) => [e + x * Math.cos(r) - y * Math.sin(r), n + x * Math.sin(r) + y * Math.cos(r)], solid = (x, y, l, d) => solids.push([[-l / 2, -d / 2], [l / 2, -d / 2], [l / 2, d / 2], [-l / 2, d / 2]].map(([a, b]) => at(x + a, y + b)));
    const bench = (x, y, l, d) => { // polished black granite sides, overhanging slab on top, fine joints
      const p = at(x, y); box(p[0], up + 0.3, p[1], l, 0.44, d, r, '#0d1013', 'satin'); box(p[0], up + 0.54, p[1], l + 0.08, 0.05, d + 0.08, r, '#0e1114', 'gloss'); solid(x, y, l, d);
      for (const [len, wide, turn] of [[l, d, 0], [d, l, 1]]) for (let k = 1; k < len / 1.2; k++) { const v = -len / 2 + (k * len) / Math.ceil(len / 1.2), q = turn ? at(x, y + v) : at(x + v, y); box(q[0], up + 0.3, q[1], turn ? wide + 0.006 : 0.012, 0.44, turn ? 0.012 : wide + 0.006, r, '#3a3f45', 'satin'); }
    };
    if (kind === 'L') { bench(0, 0, 4.4, 0.8); bench(-1.8, 1.5, 0.8, 2.2); }
    if (kind === 'pair') for (const g of [-1, 1]) { bench(g * 0.35, g * 1.45, 3.7, 0.75); bench(g * 1.82, g * 0.45, 0.76, 1.25); } // two L benches facing each other, open at two corners
    if (kind === 'block') bench(0, 0, 4, 2); // solid polished platform
    if (kind === 'slab') bench(0, 0, 2.8, 2);
    if (kind === 'ring') { for (const s of [-1, 1]) { bench(0, s * 1.85, 4.2, 0.5); bench(s * 1.85, 0, 0.5, 3.2); } flat([[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]].map(([x, y]) => at(x, y)), 0.3, groundMat('soil')); plants.treeA.push([e, n, 1.15]); }
    if (kind === 'pool') { // three curved lily pools: black granite sides with upright joints, wide polished rim, pale aqua inside, water a hand below the rim
      const parts = { stone: [], tile: [], water: [] };
      for (const [x0, y0, k, turn] of [[0, 0, 1, 0], [4.7, 1.3, 0.85, 1.2], [1.6, 4.1, 0.8, 2.6]]) {
        const bean = (f, a) => { const x = Math.cos(a) * 2.3 * k * f, y = (Math.sin(a) * 1.25 + Math.cos(a * 2) * 0.42) * k * f; return [x0 + x * Math.cos(turn) - y * Math.sin(turn), y0 + x * Math.sin(turn) + y * Math.cos(turn)]; }, loop = (f) => Array.from({ length: 40 }, (_, i) => new THREE.Vector2(...at(...bean(f, (i / 40) * 6.2832))));
        const rim = (f0, f1, y, h) => { const q = new THREE.Shape(loop(f0)); q.holes.push(new THREE.Path(loop(f1))); return new THREE.ExtrudeGeometry(q, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0); };
        parts.stone.push(rim(1, 0.86, 0.08, 0.66)); parts.tile.push(rim(0.859, 0.83, 0.08, 0.65)); parts.water.push(new THREE.ShapeGeometry(new THREE.Shape(loop(0.835))).rotateX(-Math.PI / 2).translate(0, 0.5, 0)); for (let i = 0; i < 44; i++) { const t = (i / 44) * 6.2832, p = at(...bean(1.002, t)), q = at(...bean(1.002, t + 0.01)); box(p[0], 0.4, p[1], 0.016, 0.62, 0.02, Math.atan2(q[1] - p[1], q[0] - p[0]), '#6d747a'); } solids.push(loop(1).filter((_, i) => i % 3 === 0).map((v) => [v.x, v.y]));
        for (let i = 0; i < 5; i++) { const p = at(...bean(0.25 + ((i * 37) % 50) / 100, i * 2.4)); disc(p[0], 0.206, p[1], 0.12 + (i % 3) * 0.05, i % 4 ? '#7d8a52' : '#8f8a5a'); }
      }
      for (const [k, mat] of [['stone', new THREE.MeshStandardMaterial({ color: '#0d1013', roughness: 0.28, envMapIntensity: 0.26 })], ['tile', matt({ color: '#b4d2d0' })], ['water', look.water('#5f7f78')]]) { const o = new THREE.Mesh(THREE.mergeGeometries(parts[k]), mat); o.castShadow = o.receiveShadow = true; scene.add(o); }
    }
  }
  { // stainless-steel snack cart
    const [e, n, deg] = CAMPUS.cart, W = wallTools([e, n], [e + Math.cos((deg * Math.PI) / 180) * 1.9, n + Math.sin((deg * Math.PI) / 180) * 1.9], 1), steel = '#aeb4b8';
    W.put(0.95, 0.62, 0, 1.9, 0.86, 0.85, steel, 'gloss'); W.put(0.95, 1.07, 0, 2, 0.05, 0.95, '#c9ced1', 'gloss'); W.put(0.95, 2.06, 0, 2.05, 0.08, 1.05, '#8f969b', 'gloss'); W.put(0.95, 1.56, -0.42, 1.9, 0.95, 0.03, '#59686f'); for (const u of [0.04, 1.86]) for (const d of [-0.4, 0.4]) W.put(u, 1.56, d, 0.05, 0.98, 0.05, steel); W.put(0.95, 1.72, -0.2, 1.8, 0.03, 0.42, steel);
    for (const [u, d, h, c] of [[0.3, 0.1, 0.26, '#c5cacd'], [0.65, 0.05, 0.34, '#b7bdc0'], [1.05, 0.12, 0.24, '#2f62ad'], [1.32, 0.1, 0.24, '#e9e7e1'], [1.6, 0.1, 0.24, '#c33b2c']]) { const p = W.at(u, d); rod([p[0], 1.09, p[1]], [p[0], 1.09 + h, p[1]], 0.12, c); disc(p[0], 1.09 + h, p[1], 0.12, '#dfe2e3'); } for (let i = 0; i < 6; i++) W.put(0.25 + i * 0.28, 1.82, -0.2, 0.22, 0.16, 0.3, ['#a83a2a', '#c7902c', '#a83a2a'][i % 3]); for (const u of [0.2, 1.7]) for (const d of [-0.35, 0.35]) W.put(u, 0.14, d, 0.14, 0.14, 0.05, '#222');
    barrier(W, 0, 1.9, -0.45, 0.45);
  }
  { // tea stall on Hospital Lane
    const [e, n, deg] = CAMPUS.stall, r = (deg * Math.PI) / 180, W = wallTools([e, n], [e + Math.cos(r) * 3, n + Math.sin(r) * 3], 1);
    W.put(1.5, 1.2, -1.25, 3, 2.4, 2.4, '#e9edef'); W.put(1.5, 1.62, 0, 2.4, 1.1, 0.12, '#2a2f33'); W.put(1.5, 1.02, 0.18, 2.6, 0.06, 0.5, '#c9ced1', 'gloss'); W.put(1.5, 2.5, -0.95, 3.5, 0.12, 3.2, '#2b62ad'); W.put(1.5, 0.45, -0.02, 3.02, 0.5, 0.06, '#2b62ad'); W.text('TEA  COFFEE  SNACKS', 1.5, 2.62, 0.67, 3, 0.34, { bg: '#2b62ad' }); for (let i = 0; i < 5; i++) W.put(0.6 + i * 0.42, 1.18, 0.16, 0.16, 0.26, 0.16, ['#c8472f', '#e0b13a', '#3d8b57', '#d9d6cc', '#7a4a2a'][i]); barrier(W, 0, 3, -2.5, 0.4);
  }
  { // "I love MLRIT": white block letters on short stubs in the lawn west of the drive, facing the road, with the heart on two red posts
    const [e, n, deg] = CAMPUS.love, r = (deg * Math.PI) / 180, c = Math.cos(r) * 3.4, q = Math.sin(r) * 3.4, heart = '#b92f28'; stand(sculpt.letters('I♥MLRIT', { h: 1.22, depth: 0.27, legs: 0.07, colour: (g) => (g === '♥' ? heart : '#eeedf0'), legColour: (g) => (g === '♥' ? '#a82a24' : '#55585a'), y: (g) => (g === '♥' ? 0.08 : 0) }), e, 0.06, n, r);
    solids.push([[e - c - q * 0.05, n - q + c * 0.05], [e + c - q * 0.05, n + q + c * 0.05], [e + c + q * 0.05, n + q - c * 0.05], [e - c + q * 0.05, n - q - c * 0.05]]);
  }
  { // red footpath beside the drive: chequered edge, chain-link fence, speed limit sign; kerbs round the tree island and along the cricket ground
    const chequer = texture(canvas(64, 64, (g) => { g.fillStyle = '#d5d2c9'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#6f7476'; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); }), true); chequer.repeat.set(1.6, 1.6); const edge = matt({ map: chequer }), P = CAMPUS.ground.find((g) => g.kind === 'footpath').poly; ribbon([P[1], P[2], P[3]], 0.42, 0.165, edge); ribbon([P[0], P[5], P[4]], 0.42, 0.165, edge);
    const mesh = cutMat(64, 64, (g) => { g.strokeStyle = '#55595c'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }, true), F = CAMPUS.chain;
    for (let i = 1; i < F.length; i++) { const b = F[i], l = dist(F[i - 1], b), g = i === 2 ? 2.2 / l : 0, a = [F[i - 1][0] + (b[0] - F[i - 1][0]) * g, F[i - 1][1] + (b[1] - F[i - 1][1]) * g], L = dist(a, b), n = Math.round(L / 2.4); /* a gap to walk through at the start of the second length */ card(mesh, a, b, 0.12, 1.75, L * 5); rod([a[0], 1.76, a[1]], [b[0], 1.76, b[1]], 0.025, '#2a2c2e'); for (let k = 0; k <= n; k++) { const e = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; rod([e, 0, y], [e, 1.8, y], 0.04, '#2a2c2e'); } solids.push([a, b, [b[0] + 0.06, b[1]], [a[0] + 0.06, a[1]]]); }
    kerb([[-221.3, -66.5], [-218.5, -62.6], [-200, -62.6], [-199.9, -66]]); for (let i = 1; i < CAMPUS.kerbLine.length; i++) { const [a, b] = [CAMPUS.kerbLine[i - 1], CAMPUS.kerbLine[i]]; box((a[0] + b[0]) / 2, 0.16, (a[1] + b[1]) / 2, dist(a, b), 0.26, 0.24, Math.atan2(b[1] - a[1], b[0] - a[0]), '#b2502f'); }
    const [e, n] = CAMPUS.limit; rod([e, 0, n], [e, 2.1, n], 0.035, '#33363a'); for (const [r, c, o] of [[0.33, '#c8252b', 0], [0.25, '#f6f6f2', 0.012]]) for (const g of [1, -1]) put3(new THREE.CircleGeometry(r, 28), c, e, 2.05, n + g * (0.05 + o), { rot: [0, g > 0 ? Math.PI : 0, 0] }).castShadow = false; for (const g of [0, 1]) sign('20', e, 2.05, n + (g ? 0.07 : -0.07), 0.36, 0.26, g ? Math.PI : 0, { fg: '#1b1b1d' });
  }
  { // canteen yard, from the student video and satellite: white tents along the glass front, red umbrellas, round tables with stools, food stalls
    const cv = CAMPUS.buildings.find((b) => b.id === 'cvraman'), cw = (i) => wallTools(cv.poly[i], cv.poly[i + 1], area(cv.poly) > 0 ? 1 : -1), cloth = matt({ color: '#efeeea', side: THREE.DoubleSide }), steel = '#c9cdd0', brand = [];
    const table = (e, n) => { cyl(e, 0.74, n, 0.6, 0.04, '#241f1c'); for (let i = 0; i < 3; i++) { const a = i * 2.094; rod([e + Math.cos(a) * 0.36, 0, n + Math.sin(a) * 0.36], [e + Math.cos(a) * 0.12, 0.73, n + Math.sin(a) * 0.12], 0.018, '#1b1c1e'); } for (let i = 0; i < 4; i++) { const a = 0.5 + i * 1.571, x = e + Math.cos(a) * 1.02, y = n + Math.sin(a) * 1.02; box(x, 0.46, y, 0.34, 0.03, 0.34, a, steel); for (const q of [-1, 1]) for (const t of [-1, 1]) box(x + q * 0.13, 0.23, y + t * 0.13, 0.025, 0.46, 0.025, 0, '#1b1c1e'); } solids.push([[e - 0.55, n - 0.55], [e + 0.55, n - 0.55], [e + 0.55, n + 0.55], [e - 0.55, n + 0.55]]); };
    for (const [i, u] of [[6, 5.6], [7, 2.9], [7, 7.8]]) { const W = cw(i), half = 2.2, c = W.at(u, 2.8); for (const x of [-half, half]) for (const d of [0.6, 5]) { const p = W.at(u + x, d); rod([p[0], 0, p[1]], [p[0], 2.5, p[1]], 0.05, '#d9dcde'); } put3(new THREE.LatheGeometry([[2.75, 0], [1.6, 0.35], [0.7, 1.05], [0.05, 2.1]].map((q) => new THREE.Vector2(...q)), 4), '#efeeea', c[0], 2.45, c[1], { rot: [0, W.rot + Math.PI / 4, 0], scale: [1.2, 0.85, 1.2], mat: cloth }); for (const x of [-1.1, 1.1]) table(...W.at(u + x, 2.9)); }
    CAMPUS.umbrellas.forEach(([e, n, deg], i) => { const r = (deg * Math.PI) / 180; rod([e, 0, n], [e, 2.9, n], 0.035, '#17181a'); for (const [c, y, g] of [['#c0322f', 2.52, 2.18], ['#17181a', 2.5, 2.12]]) put3(new THREE.ConeGeometry(g, 0.72, 4, 1, true), c, e, y + 0.36, n, { rot: [0, r + Math.PI / 4, 0], mat: matt({ color: c, side: c === '#c0322f' ? THREE.FrontSide : THREE.BackSide }) }); for (let k = 0; k < 4; k++) { const a = r + k * 1.5708; brand.push([e + Math.sin(a) * 1.545, 2.41, n - Math.cos(a) * 1.545, a]); } if (i < 7) table(e + 0.75, n - 0.2); });
    { const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.08, 0.24), look.pbr({ map: texture(canvas(512, 40, (g) => { g.fillStyle = '#b92c2a'; g.fillRect(0, 0, 512, 40); g.fillStyle = '#fff'; g.font = 'italic 700 27px Georgia, serif'; g.textBaseline = 'middle'; for (const x of [30, 200, 370]) g.fillText('Coca-Cola', x, 21); })) }), brand.length), q = new THREE.Object3D(); brand.forEach(([e, y, n, a], i) => { q.position.set(e, y, -n); q.rotation.y = a; q.updateMatrix(); o.setMatrixAt(i, q.matrix); }); o.computeBoundingSphere(); const back = new THREE.InstancedMesh(o.geometry, look.pbr({ color: '#17181a', side: THREE.BackSide }), brand.length); back.instanceMatrix = o.instanceMatrix; back.computeBoundingSphere(); scene.add(o, back); }
    for (const { type, at: [e, n, deg] } of CAMPUS.kiosks) {
      const r = (deg * Math.PI) / 180, W = wallTools([e, n], [e + Math.cos(r), n + Math.sin(r)], 1), solid = (...a) => solids.push(W.area(...a)), roof = (L, D, c) => { for (const g of [-1, 1]) { const [a, b, c2, d] = [W.at(-0.3, g * (D / 2 + 0.35) - D / 2), W.at(L + 0.3, g * (D / 2 + 0.35) - D / 2), W.at(L + 0.3, -D / 2), W.at(-0.3, -D / 2)]; quad(c, [a[0], 2.5, -a[1]], [b[0], 2.5, -b[1]], [c2[0], 3.15, -c2[1]], [d[0], 3.15, -d[1]]); } };
      if (type === 'juice') { // painted stall: counter on the left, fruit picture on the right, red end wall towards the road
        W.put(2, 1.25, -1.25, 4, 2.5, 2.4, '#8d9296'); roof(4, 2.4, '#6f7f8c'); W.put(1.15, 1.75, -0.03, 2.1, 1.1, 0.1, '#22201f'); W.put(1.15, 1.17, 0.15, 2.2, 0.06, 0.45, '#d5d9db', 'gloss'); for (let i = 0; i < 9; i++) W.put(0.3 + i * 0.21, 2.42, 0.06, 0.16, 0.16, 0.12, ['#d9552b', '#e0a52c', '#b8352b'][i % 3]); W.put(4.02, 1.2, -1.25, 0.05, 2.3, 2.3, '#b32a28'); W.put(2, 0.1, 0.1, 4.6, 0.2, 3.3, '#8f8c86');
        const at = (u, v) => [...W.at(u, 0.03)], fruit = (g, W2, H2) => { g.fillStyle = '#e9d24b'; g.fillRect(0, 0, W2, H2); for (let i = 0; i < 14; i++) { g.fillStyle = ['#e2762a', '#c9382c', '#7fae3a', '#f1a52f'][i % 4]; g.beginPath(); g.arc(((i * 53) % 97) / 97 * W2, H2 * (0.72 + ((i * 31) % 23) / 90), W2 * 0.075, 0, 7); g.fill(); } for (const [x, c] of [[0.28, '#e88a2e'], [0.5, '#c8413a'], [0.72, '#8fb53f']]) { g.fillStyle = '#ffffffb0'; g.fillRect(W2 * (x - 0.08), H2 * 0.24, W2 * 0.16, H2 * 0.4); g.fillStyle = c; g.fillRect(W2 * (x - 0.07), H2 * 0.32, W2 * 0.14, H2 * 0.31); } };
        let p = at(3.1); board(p[0], 1.35, p[1], 1.7, 2.1, W.face, 110, fruit); p = at(1.15); board(p[0], 0.67, p[1], 2.1, 0.9, W.face, 110, (g, a, b, f) => { fruit(g, a, b); g.fillStyle = '#f7f2e4'; g.fillRect(a * 0.18, b * 0.08, a * 0.64, b * 0.5); g.fillStyle = '#c12f36'; f(g, 'MLRIT', a / 2, b * 0.27, 40, a * 0.6); g.fillStyle = '#2c7a3c'; f(g, 'Juice Point', a / 2, b * 0.48, 20, a * 0.6); }); solid(-0.1, 4.1, -2.5, 0.4);
      } else if (type === 'coffee') { // black coffee cabin with a gable, white awning over the counter
        W.put(1.5, 1.35, -1.5, 3, 2.3, 3, '#1c1d1f'); W.put(1.5, 0.12, -0.6, 4.4, 0.24, 5.4, '#24272a', 'gloss'); roof(3, 3, '#33363a'); for (const x of [0, 3]) { const [a, b, c] = [W.at(x, 0), W.at(x, -3), W.at(x, -1.5)]; for (const o of [[a, b, c], [b, a, c]]) (tri['#232527'] ||= []).push(...o.flatMap((q, i) => [q[0], i === 2 ? 3.1 : 2.45, -q[1]])); }
        W.put(1.5, 1.75, -0.02, 2.3, 1.2, 0.1, '#3a2c22'); W.put(1.5, 1.2, 0.2, 2.5, 0.06, 0.5, '#b9bdbf', 'gloss'); { const [a, b, c, d] = [W.at(-0.1, 0.05), W.at(3.1, 0.05), W.at(3.1, 1.7), W.at(-0.1, 1.7)]; for (const k of [[a, b, c, d], [d, c, b, a]]) quad('#e6e5df', ...k.map((q) => [q[0], q === a || q === b ? 2.62 : 2.3, -q[1]])); for (const q of [c, d]) rod([q[0], 0.2, q[1]], [q[0], 2.3, q[1]], 0.03, '#6c4a3c'); }
        W.put(1.5, 2.85, 0.03, 2, 0.5, 0.06, '#1c1d1f'); W.text('NESCAFÉ', 1.5, 2.85, 0.07, 1.8, 0.42); const ring = (e2, n2, y, k, rot, a, b2) => board(e2, y, n2, k, k, rot, 200, (g, w, h, f) => { g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#d42f63'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.49, 0, 7); g.fill(); g.fillStyle = '#f3f3f0'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.43, 0, 7); g.fill(); g.fillStyle = '#1c1d1f'; [a, b2].forEach((t, i) => f(g, t, w / 2, h * (0.42 + i * 0.17), 30, w * 0.7)); });
        const p = W.at(-0.02, -1.5), q = W.at(2.4, 0.05); ring(p[0], p[1], 1.5, 1.4, W.face - Math.PI / 2, 'YOUR SEARCH FOR', 'COFFEE ENDS HERE'); ring(q[0], q[1], 0.72, 0.75, W.face, 'COFFEE', 'TEA'); solid(-0.1, 3.1, -3.1, 0.45);
      } else { // purple container shop
        W.put(2, 1.3, -1.15, 4, 2.4, 2.3, '#5a3aa8'); W.put(2, 2.55, -1.15, 4.15, 0.12, 2.45, '#6d4cbb'); for (let u = 0.1; u < 4; u += 0.22) W.put(u, 1.3, 0.02, 0.08, 2.3, 0.05, '#6a48ba'); for (const [u, w] of [[1, 1.3], [2.9, 1.2]]) { W.put(u, 1.55, 0.06, w, 1.1, 0.06, '#191a22'); for (let i = 1; i < 6; i++) W.put(u - w / 2 + (i * w) / 6, 1.55, 0.1, 0.03, 1.1, 0.03, '#c9c5d8'); } solid(-0.05, 4.05, -2.35, 0.15);
      }
    }
  }
  { // Training & Placement stair tower on the west side of the C.V. Raman Block: broad dark steps under a sign, a narrower flight on, open landings above that take the two bridges
    const W = tpStair, plaster = '#e2c7ab', pale = '#efdcc6', H = 13.4;
    for (let i = 0; i < 8; i++) W.put(1.7, 0.08 + i * 0.16, (1.9 - i * 0.34 - 1.8) / 2, 3.1, 0.16, 3.7 - i * 0.34, i % 2 ? '#2b3034' : '#383e42');
    for (let i = 0; i < 11; i++) W.put(0.95, 1.36 + i * 0.16, -2 - i * 0.3, 1.5, 0.16, 0.34, i % 2 ? '#2b3034' : '#383e42'); W.put(0.95, 3, -6.6, 1.5, 0.2, 3, '#383e42');
    for (const u of [0.18, 3.2]) for (const d of [-0.55, -9.7]) W.put(u, H / 2, d, 0.45, H, 0.45, plaster); W.put(1.85, 2.6, -2.2, 0.35, 5.2, 0.4, plaster); // posts
    for (const y of [3.7, 7, 10.5]) { W.put(1.7, y - 0.18, -5.1, 3.4, 0.28, 9.6, pale); W.put(1.7, y - 0.1, -0.5, 3.4, 0.55, 0.4, plaster); if (y < 5) W.put(1.7, y + 0.55, -0.45, 3.4, 0.9, 0.2, pale); W.put(0.06, y + 0.35, -5.1, 0.16, 0.9, 9.2, plaster); W.put(0.03, y + 1.75, -5.1, 0.05, 1.7, 8.6, '#7f9aa3', 'glass'); }
    W.put(1.7, H + 0.1, -5.1, 3.8, 0.25, 10, pale); W.put(1.7, H / 2 + 1, -9.8, 3, H - 2, 0.1, '#6d8890', 'glass'); for (let y = 1.5; y < H; y += 1.6) W.put(1.7, y, -9.74, 3, 0.07, 0.06, '#24282b'); W.put(0.06, 0.65, -5.1, 0.2, 1.3, 9.2, plaster);
    { const p = (d, y, u) => { const q = W.at(u, d); return [q[0], y, -q[1]]; }; for (const u of [-0.08]) for (const [a, b] of [[3.6, 6.4], [6.9, 9.9]]) for (const f of [[p(-1, a, u), p(-9, b, u), p(-9, b + 0.95, u), p(-1, a + 0.95, u)]]) { quad(plaster, ...f); quad(plaster, ...[...f].reverse()); } const f = [p(-2.6, 1.5, 3.2), p(-2.6, 1.5, 2), p(-8, 3.6, 2), p(-8, 3.6, 3.2)]; quad(pale, ...f); quad(pale, ...[...f].reverse()); }
    W.put(1.7, 3.35, -0.2, 2.7, 0.56, 0.06, '#232a3a'); { const [e, n] = W.at(1.7, -0.16); sign([['TRAINING ', '#f4f4f1'], ['& ', '#f0c52e'], ['PLACEMENTS', '#e8603a']], e, 3.35, n, 2.6, 0.5, W.face); }
    solids.push(W.area(-0.05, 0.3, -10, 1.9), W.area(0, 3.4, -10, -1.9)); W.put(0.12, 0.6, 0.7, 0.3, 1.2, 2.4, plaster);
    const [e, n] = [-132.12, -209.6]; board(e, 2.1, n, 1.9, 1.7, -Math.PI / 2, 130, (g, w, h, f) => { g.fillStyle = '#1a1416'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9252b'; f(g, 'Career', w / 2, h * 0.2, 46, w * 0.9); f(g, 'Development Center', w / 2, h * 0.4, 30, w * 0.9); g.fillStyle = '#f4f4f1'; f(g, 'Training, Placements,', w / 2, h * 0.63, 24, w * 0.9); f(g, 'Higher Education', w / 2, h * 0.8, 24, w * 0.9); });
  }
  const T = CAMPUS.terrace, tS = T.steps, tW = wallTools(T.poly[tS.edge], T.poly[(tS.edge + 1) % T.poly.length], area(T.poly) > 0 ? 1 : -1); // raised ground beside the main gate
  {
    const granite = (poly, y0, h, gate) => edgesOf(poly).forEach(([p, q], i) => { const W = wallTools(p, q, area(poly) > 0 ? 1 : -1), parts = gate && i === tS.edge ? [[0, tS.at - tS.wide / 2], [tS.at + tS.wide / 2, W.L]] : [[0, W.L]]; for (const [a, b] of parts) { W.put((a + b) / 2, (y0 + h) / 2, -0.17, b - a, h - y0, 0.34, '#0d1013', 'satin'); W.put((a + b) / 2, h + 0.02, -0.18, b - a + 0.06, 0.05, 0.44, '#14181b', 'gloss'); for (let u = a + 1.2; u < b - 0.3; u += 1.2) W.put(u, (y0 + h) / 2, 0.003, 0.012, h - y0, 0.006, '#3a3f45'); solids.push(W.area(a, b, -0.36, 0.04)); } });
    granite(T.poly, 0, T.h, true); granite(T.tier.poly, T.h, T.tier.h); solids.push(T.tier.poly); const back = tS.count * tS.tread, hole = [[tS.at - tS.wide / 2, 0.05], [tS.at + tS.wide / 2, 0.05], [tS.at + tS.wide / 2, -back], [tS.at - tS.wide / 2, -back]].map(([u, d]) => tW.at(u, d));
    const o = T.poly.map((p, i) => i).flatMap((i) => (i === tS.edge ? [T.poly[i], hole[0], hole[3], hole[2], hole[1]] : [T.poly[i]])); flat(o, T.h - 0.01, groundMat('redearth')); flat(T.tier.poly, T.tier.h - 0.01, groundMat('soil'));
    for (let i = 0; i < tS.count; i++) { const h = (T.h * (i + 1)) / tS.count, m = -(i + 0.5) * tS.tread; tW.put(tS.at, h / 2, m, tS.wide, h, tS.tread, '#8b9396', 'satin'); tW.put(tS.at, h - 0.005, m, tS.wide, 0.03, tS.tread, '#3b4347', 'gloss'); tW.put(tS.at, h - 0.02, -i * tS.tread - 0.015, tS.wide + 0.02, 0.05, 0.05, '#c3c9cb'); } // pale risers under dark polished treads
    { const a = tS.at + tS.wide / 2, v = (u, d, y) => { const p = tW.at(u, d); return [p[0], y, -p[1]]; }; quad('#a87a55', v(a, -0.3, 0.05), v(a + 0.02, -0.3, T.h), v(a + 0.02, -back, T.h), v(a, -back, T.h - 0.02)); tW.put(tS.at - tS.wide / 2 - 0.06, 0.6, -1.35, 0.1, T.tier.h, 2.7, '#0d1013', 'satin'); } // earth on the open side; the tall bed closes the other
    for (const [poly, h, soil] of T.boxes) { granite(poly, 0, h); if (soil === 'slab') { const c = centre(poly); box(c[0], h - 0.02, c[1], 0.5, 0.06, 3.2, Math.atan2(poly[1][1] - poly[0][1], poly[1][0] - poly[0][0]), '#14181b', 'gloss'); } else flat(poly, h - 0.03, groundMat(soil)); solids.push(poly); }
    { const B = T.bank, W = wallTools(B.poly[0], B.poly[1], area(B.poly) > 0 ? 1 : -1); flat(B.poly, B.h, groundMat('lawn')); W.put(W.L / 2, B.h / 2 + 0.02, -0.08, W.L, B.h + 0.06, 0.2, '#14181b', 'satin'); for (const [p, q] of [[B.poly[1], B.poly[2]], [B.poly[3], B.poly[0]]]) quad('#5d6b37', [p[0], 0, -p[1]], [q[0], 0, -q[1]], [q[0], B.h, -q[1]], [p[0], B.h, -p[1]]); }
    const [bed, tub] = T.boxes, bc = centre(bed[0]), tc = centre(tub[0]); plants.treeA.push([tc[0], tc[1], 1.15, null, tub[1] - 0.06]); plants.treeB.push([-240.2, -81.2, 0.5, null, 0.08]); for (const [x, y, k] of [[-1.1, 0.7, 0.62], [-0.4, -0.6, 0.78], [0.3, 0.8, 0.7], [0.9, -0.4, 0.6], [1.2, 0.6, 0.55], [-1, -0.9, 0.55], [0.1, 0.1, 0.85]]) plants.palm.push([bc[0] + x, bc[1] + y, k, null, bed[1] - 0.05]); // clump of slim palms
    { const q = centre(T.tier.poly), y = T.tier.h - 0.08; for (const [x, k] of [[-3, 0.7], [-1.2, 0.85], [1.5, 0.75], [3.2, 0.65]]) plants.palm.push([q[0] + x * 0.97, q[1] - x * 0.23, k, null, y]); for (const [x, k] of [[-3.8, 0.5], [-2, 0.6], [0.3, 0.55], [2.4, 0.6], [3.8, 0.45]]) plants.bush.push([q[0] + x * 0.97, q[1] - x * 0.23 + 0.5, k, null, y]); }
  }
  { // start of the drive: direction board, placements board, raised barrier; name boards further in
    const { at: [e, n, deg], blades } = CAMPUS.direction, r = (deg * Math.PI) / 180, W = wallTools([e, n], [e + Math.cos(r), n + Math.sin(r)], 1); // W.u runs to the reader's right
    for (const x of [-0.75, 0.75]) W.put(x, 1.85, -0.06, 0.07, 3.7, 0.07, '#4a6fa8'); blades.forEach((t, i) => { const y = 3.5 - i * 0.37, p = W.at(0, 0.03); W.put(0, y, 0, 2.1, 0.32, 0.04, '#23549b'); board(p[0], y, p[1], 2.1, 0.32, W.face, 230, (g, w, h, f) => { g.fillStyle = '#23549b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3f3f0'; const two = t[2] ? [0.27, 0.6, 0.85] : [0.32, 0.74]; f(g, t[0], w / 2, h * two[0], t[2] ? 27 : 32, w * 0.76); f(g, t[1], w / 2, h * two[1], t[2] ? 15 : 24, w * 0.76); if (t[2]) f(g, t[2], w / 2, h * two[2], 15, w * 0.76); g.fillStyle = '#e02b2b'; f(g, t[3], t[3] === '←' ? w * 0.07 : w * 0.93, h * 0.5, 50, w * 0.12, 900); }); }); solids.push(W.area(-1.05, 1.05, -0.15, 0.15));
    const [me, mn, md] = CAMPUS.merit, mr = (md * Math.PI) / 180, B = wallTools([me, mn], [me + Math.cos(mr), mn + Math.sin(mr)], 1), p = B.at(0, 0.05); for (const x of [-2, 0, 2]) B.put(x, 2.1, -0.08, 0.11, 4.2, 0.11, '#8a4a34'); B.put(0, 3, 0, 4.7, 2.9, 0.06, '#e9eae8'); solids.push(B.area(-2.35, 2.35, -0.2, 0.15));
    board(p[0], 3, p[1], 4.7, 2.9, B.face, 150, (g, w, h, f) => { g.fillStyle = '#f4f5f3'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f3b36'; f(g, 'MERIT CLASS OF 2025: PLACED AND PROUD!', w * 0.5, h * 0.09, 30, w * 0.8); for (let q = 0; q < 3; q++) { for (let i = 0; i < 12 - q * 2; i++) { const x = w * (0.07 + i * 0.075), y = h * (0.22 + q * 0.2); g.fillStyle = '#2f6e62'; g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); g.fillStyle = '#e7d9cb'; g.beginPath(); g.arc(x, y - 3, 7, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 11, 11, 7, 0, 3.14, 6.28); g.fill(); } g.fillStyle = '#cf3a35'; g.fillRect(w * 0.035, h * (0.285 + q * 0.2), w * (0.9 - q * 0.15), 13); } for (let i = 0; i < 6; i++) { g.fillStyle = '#e8803a'; g.fillRect(w * (0.05 + (i % 3) * 0.2), h * (0.79 + ((i / 3) | 0) * 0.1), w * 0.15, 20); } g.lineWidth = 46; for (let i = 0; i < 4; i++) { g.strokeStyle = i % 2 ? '#e15a50' : '#cf3a35'; g.beginPath(); g.arc(w * 0.82, h * 0.72, 58, i * 0.785, i * 0.785 + 0.75); g.stroke(); } g.fillStyle = '#1f8a5c'; g.beginPath(); g.arc(w * 0.82, h * 0.7, 30, 0, 7); g.fill(); });
    for (const { at: [x, y, dg], size: [w, h], y: v, bg, fg, lines } of CAMPUS.panels) { const a = (dg * Math.PI) / 180, K = wallTools([x, y], [x + Math.cos(a), y + Math.sin(a)], 1), q = K.at(0, 0.05); K.put(0, v, 0, w, h, 0.05, bg); for (const s of w > 1.6 ? [-w / 2 + 0.1, w / 2 - 0.1] : [0]) K.put(s, (v + h / 2) / 2, -0.06, 0.07, v + h / 2, 0.07, '#6e5a4e'); board(q[0], v, q[1], w, h, K.face, 200, (g, W2, H2, f) => { g.fillStyle = bg; g.fillRect(0, 0, W2, H2); g.fillStyle = fg; const step = H2 / (lines.length + 0.6); lines.forEach((t, i) => f(g, t, W2 / 2, step * (i + 0.8), Math.min(34, step * (i ? 0.62 : 0.85)), W2 * 0.92)); }); solids.push(K.area(-w / 2, w / 2, -0.12, 0.12)); }
    const [be, bn] = CAMPUS.boom, tip = [be + 4.4, 5.9, bn + 1.2], along = (k) => [be + 4.4 * k, 1.05 + 4.85 * k, bn + 1.2 * k]; box(be, 0.55, bn, 0.3, 1.1, 0.3, 0.27, '#3d4144'); for (let i = 0; i < 9; i++) rod(along(i / 9), along((i + 1) / 9), 0.05, i % 2 ? '#2a2d30' : '#f0f0ec'); rod([be, 1.05, bn], [be - 1.1, 0.35, bn - 0.3], 0.05, '#2a2d30'); box(be - 1.2, 0.35, bn - 0.33, 0.6, 0.6, 0.6, 0.27, '#34383b'); put3(new THREE.SphereGeometry(0.26, 14, 10), '#f2f1ee', ...((q) => [q[0], q[1], q[2]])(along(0.55)), { scale: [1, 1, 0.4] }); solids.push([[be - 1.5, bn - 0.7], [be + 0.2, bn - 0.25], [be + 0.15, bn + 0.2], [be - 1.55, bn - 0.05]]);
  }
  { // JC Block: notice frame and poster on its north wall, department sign in the entrance hall. KC court wall. Saplings along the south wall. Pitch roller.
    const jc3 = CAMPUS.buildings.find((b) => b.id === 'jc').poly, N = wallTools(jc3[3], jc3[0], area(jc3) > 0 ? 1 : -1), a = N.at(19.7, 0.12), b = N.at(17.4, 0.12);
    board(a[0], 2.3, a[1], 1.7, 2.1, N.face, 90, (g, w, h) => { g.fillStyle = '#e9ebea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b9bfc0'; for (let i = 0; i < 26; i++) { g.beginPath(); g.moveTo((i * 37) % w, (i * 53) % h); g.lineTo((i * 71 + 30) % w, (i * 29 + 40) % h); g.stroke(); } g.lineWidth = 5; g.strokeStyle = '#a5abad'; g.strokeRect(2, 2, w - 4, h - 4); });
    board(b[0], 2.65, b[1], 1.15, 1.45, N.face, 130, (g, w, h, f) => { g.fillStyle = '#f5f4f2'; g.fillRect(0, 0, w, h); g.lineWidth = 8; g.strokeStyle = '#8c4a6a'; g.strokeRect(4, 4, w - 8, h - 8); g.strokeStyle = g.fillStyle = '#c9252b'; g.lineCap = 'round'; g.lineWidth = 13; g.beginPath(); g.ellipse(w / 2, h * 0.46, 25, 28, 0, 0, 7); g.fill(); for (const [x, y] of [[-34, -34], [-14, -56], [8, -58], [28, -46], [46, -8]]) { g.beginPath(); g.moveTo(w / 2 + x * 0.4, h * 0.46 + y * 0.3); g.lineTo(w / 2 + x, h * 0.46 + y); g.stroke(); } f(g, 'STOP RAGGING', w / 2, h * 0.82, 19, w * 0.8); });
    JW.text('Department of Electronics and Communication Engineering', jm, 3.75, -8.8, 4.2, 0.5, { bg: '#26345f' });
    const ws = CAMPUS.buildings.find((v) => v.style === 'workshop').poly, K = wallTools(ws[0], ws[1], area(ws) > 0 ? 1 : -1); K.put(50, 0.95, 2.3, 24, 1.9, 0.16, '#e4ccb4'); K.put(50, 1.93, 2.3, 24.1, 0.08, 0.26, '#d3b79c'); solids.push(K.area(38, 62, 2.2, 2.4)); for (const u of [42.5, 45.5, 54.5, 57.5]) plants.treeB.push([...K.at(u, 5.4), 0.7 + (u % 2) * 0.08]);
    plants.palm.push([-241.4, -163.6, 0.5, null, -1.9]); // sago palm by the AK Block floor guide
    for (let x = -297; x < -238; x += 5.6) plants.treeB.push([x, -249.5 - 0.25 * (x + 275.5), 0.42 + (((x | 0) + 300) % 3) * 0.09]); // along the compound wall
    const [e, n, deg] = CAMPUS.roller, r = (deg * Math.PI) / 180, y0 = dip([e, n]), V = wallTools([e, n], [e + Math.cos(r), n + Math.sin(r)], 1), put = (u, v, d, w, h, t, c) => V.put(u, v + y0, d, w, h, t, c), drum = (u, k) => { const [p, q] = [V.at(u, -0.6), V.at(u, 0.6)]; rod([p[0], y0 + k, p[1]], [q[0], y0 + k, q[1]], k, '#4a4c4d'); for (const o of [-0.6, 0.6]) put(u, k, o, k * 1.3, k * 1.3, 0.03, '#33363a'); };
    drum(-0.95, 0.42); drum(0.95, 0.42); put(0, 0.75, 0, 2.5, 0.5, 1.1, '#c98a22'); put(0.85, 1.1, 0, 0.8, 0.3, 0.9, '#b87b1c'); put(-0.35, 1.2, 0, 0.5, 0.45, 0.6, '#26282a'); put(0.3, 1.35, 0, 0.06, 0.6, 0.06, '#26282a'); for (const u of [-1, 0.45]) for (const d2 of [-0.5, 0.5]) put(u, 1.65, d2, 0.05, 1.4, 0.05, '#3a3c3e'); put(-0.27, 2.38, 0, 1.9, 0.07, 1.4, '#d9a53a'); solids.push(V.area(-1.45, 1.45, -0.7, 0.7));
  }
  for (const [e, n] of [[-208, -17], [-96, -43], [-117, -121], [-191, -70]]) { // floodlight masts with a railed platform
    rod([e, 0, n], [e, 18, n], 0.26, '#b9bfc3', 0.13); box(e, 17.4, n, 2.6, 0.1, 1.2, 0.8, '#8d9498'); for (const y of [17.2, 18.1, 19]) { box(e, y, n, 2.9, 0.09, 0.1, 0.8, '#8d9498'); if (y > 18) for (const x of [-1.1, -0.37, 0.37, 1.1]) box(e + Math.cos(0.8) * x, y + 0.3, n + Math.sin(0.8) * x, 0.55, 0.5, 0.35, 0.8, '#eef2f4'); }
    for (const x of [-1.3, 1.3]) rod([e + Math.cos(0.8) * x, 17.2, n + Math.sin(0.8) * x], [e + Math.cos(0.8) * x, 19.4, n + Math.sin(0.8) * x], 0.04, '#8d9498');
  }
  { // street lights beside the roads
    for (const p of CAMPUS.paths) if (p.w >= 5 && p.kind !== 'none') for (let i = 1; i < p.pts.length; i++) {
      const [a, b] = [p.pts[i - 1], p.pts[i]], L = dist(a, b), n = norm(a, b), r = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let s = 9; s < L - 4; s += 28) { const q = [a[0] + Math.cos(r) * s + n[0] * (p.w / 2 + 0.8), a[1] + Math.sin(r) * s + n[1] * (p.w / 2 + 0.8)]; if (!blocked(q, 1, true) && !CAMPUS.places.some((v) => dist(v.view, q) < 9)) { const t = [q[0] - n[0] * 1.5, 7.7, q[1] - n[1] * 1.5]; rod([q[0], 0, q[1]], [q[0], 7.2, q[1]], 0.085, '#9aa3a8', 0.055); rod([q[0], 7.2, q[1]], t, 0.035, '#9aa3a8'); box(t[0] - n[0] * 0.2, 7.7, t[2] - n[1] * 0.2, 0.24, 0.09, 0.62, r, '#dfe4e6', 'gloss'); } }
    }
  }

  await step('Parking the vehicles');
  // ---------- vehicles ----------
  const motor = Vehicles(look), swaps = [], parked = []; // parked = one entry per CAMPUS.fleet, in the same order
  const park = (kind, colours, lean = 0) => { const [l, w] = motor.size(kind), list = CAMPUS.fleet.filter((v) => v[0] === kind); if (list.length) swaps.push(motor.fleet(scene, kind, list.map(([, e, n, deg, tone], i) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), q = Math.sin(r); solids.push([[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map(([x, y]) => [e + x * c - y * q, n + x * q + y * c])); return [e, n, r, tone || colours[(i * 7 + ((i / 3) | 0)) % colours.length], lean]; }))); list.forEach((v, i) => { parked[CAMPUS.fleet.indexOf(v)] = { kind, set: swaps.at(-1), i, solid: solids.length - list.length + i }; }); };
  const carColours = ['#f3f3f1', '#b9bfc4', '#f3f3f1', '#23262b', '#8d1d22', '#6d7479', '#f3f3f1', '#28456f', '#8a7a68'];
  for (const kind of ['hatch', 'mpv', 'sedan']) park(kind, carColours);
  park('bus', ['#f0b01e']); park('ambulance', ['#f6f6f4']); park('auto', ['#eec02a']);
  park('bike', ['#17181b', '#a11c21', '#1e3f86', '#17181b', '#3b3e42'], -0.13); park('scooter', ['#e9e9e6', '#7a8188', '#a11c21', '#2b4f8c', '#3b3e42'], -0.12);

  await step('Planting the trees');
  // ---------- planting ----------
  function blocked(p, pad, skipPaths) {
    if (solids.some((s) => inside(p, s) || (pad && s.some((v, i) => dist(p, closestOnSegment(p, v, s[(i + 1) % s.length])) < pad)))) return true;
    if (CAMPUS.courts.some((c) => inside(p, c.poly)) || inside(p, bowlHole) || yards.some((g) => inside(p, g.poly))) return true; { const [u, d] = JW.local(p); if (d > -1 && d < 26 && Math.abs(u - jm) < 17.5) return true; }
    return !skipPaths && CAMPUS.paths.some((r) => r.pts.some((v, i) => i && dist(p, closestOnSegment(p, r.pts[i - 1], v)) < Math.max(r.w, 2.5) / 2 + 1));
  }
  plants.palm.push(...CAMPUS.palms.map((p) => [...p, 0.8 + rnd() * 0.4]));
  for (const [e, n] of CAMPUS.bougainvillea) for (const [x, y, k] of [[0, 0, 2.3], [1.5, 0.5, 1.9], [-1.4, 0.4, 2]]) plants.bloom.push([e + x, n + y, k]);
  for (const [e, n] of CAMPUS.shrubs) plants.treeB.push([e, n, 0.5 + rnd() * 0.2]);
  const sights = CAMPUS.places.map(({ view: v, look, at }) => { const t = look || at, L = dist(v, t) || 1, k = Math.min(1, 26 / L); return [v, [v[0] + (t[0] - v[0]) * k, v[1] + (t[1] - v[1]) * k]]; }); // no trunk right in front of a viewpoint
  for (const w of CAMPUS.woods) {
    const xs = w.poly.map((p) => p[0]), ys = w.poly.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
    for (let i = 0, tries = 0; i < w.n && tries < w.n * 25; tries++) {
      const p = [x0 + rnd() * dx, y0 + rnd() * dy];
      if (!inside(p, w.poly) || blocked(p, w.bush ? 1 : 2.4) || (!w.bush && sights.some(([v, t]) => dist(p, closestOnSegment(p, v, t)) < 2.6))) continue;
      plants[w.bush ? 'bush' : rnd() < 0.62 ? 'treeA' : 'treeB'].push([...p, w.bush ? 0.7 + rnd() : 0.85 + rnd() * 0.75, w.gold && i % 6 === 2 ? [2.3, 1.55, 0.35] : null]); i++; // gold = copper-pod trees in flower
    }
  }
  { const paved = CAMPUS.ground.filter((g) => g.kind === 'uni'); for (const k of ['treeA', 'treeB']) for (const [e, n, q] of plants[k]) if (paved.some((g) => inside([e, n], g.poly))) disc(e, 0.12, n, 0.45 + q * 0.2, '#6b4e36'); } // bare soil round every trunk in the paving
  for (const [e, n, deg, text, bg, post = '#6b7075'] of CAMPUS.boards) { const r = (deg * Math.PI) / 180, f = [Math.sin(r), -Math.cos(r)]; box(e, 1.75, n, 3.2, 1.5, 0.08, r, '#f1f1ef'); for (const s of [-1.2, 1.2]) box(e + Math.cos(r) * s, 0.9, n + Math.sin(r) * s, 0.09, 1.9, 0.09, r, post); sign(text, e + f[0] * 0.06, 1.75, n + f[1] * 0.06, 3.1, 1.4, r, { bg }); }
  for (const [e, n] of CAMPUS.bins) ['#1f63b5', '#1c8a4d', '#c92f2b'].forEach((c, i) => { const y = n + i * 0.95; rod([e, 0.12, y], [e, 1.02, y], 0.29, c, 0.33); put3(new THREE.SphereGeometry(0.35, 16, 8, 0, 6.2832, 0, 1.5708), c, e, 1.02, y, { scale: [1, 0.85, 1] }); box(e + 0.33, 1.12, y, 0.04, 0.16, 0.3, 0, '#17181a'); solids.push([[e - 0.3, y - 0.3], [e + 0.3, y - 0.3], [e + 0.3, y + 0.3], [e - 0.3, y + 0.3]]); }); // domed litter bins
  { // potted plants on the hospital steps
    const h = CAMPUS.buildings[0], W = wallTools(h.poly[0], h.poly[1], area(h.poly) > 0 ? 1 : -1), u = W.L * 0.485;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = W.at(u + s * 3.75, 0.9 + i * 0.75), y = Math.max(0.16, 0.62 - i * 0.16); cyl(p[0], y + 0.2, p[1], 0.17, 0.4, '#d9691f', 0.25); plants.bush.push([...p, 0.42]); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) plants.bush.push([...W.at(u + s * (8.6 + i * 0.9), 11.6), 1.1 + (i % 2) * 0.4]);
  }

  // Raised floor of the AIMS portal and courtyard
  const A = CAMPUS.buildings.find((b) => b.id === 'aims'), aw = wallTools(A.poly[0], A.poly[1], area(A.poly) > 0 ? 1 : -1), am = aw.L / 2;
  const deck = [[-5.5, 0], [5.5, 0], [5.5, -30.5], [-5.5, -30.5]].map(([u, d]) => aw.at(am + u, d));
  flat(deck, A.base, groundMat('concrete'));
  const porch = [[-7.5, 0], [7.5, 0], [7.5, 6.4], [-7.5, 6.4]].map(([u, d]) => aw.at(am + u, d));
  const lib = CAMPUS.buildings.find((b) => b.id === 'library'), lw = wallTools(lib.poly[0], lib.poly[1], area(lib.poly) > 0 ? 1 : -1), libFloor = (p) => { const [u, d] = lw.local(p), x = u - lib.stairAt; return x < -4.8 || x > 5 || d > 2.3 || d < -6.8 ? null : d > 1.25 ? 0.15 * Math.ceil((2.3 - d) / 0.35) : d > -0.4 || x > 0.86 ? 0.6 : 0.6 + 0.16 * Math.min(14, Math.ceil((-0.4 - d) / 0.3)); }; // steps, landing, flight
  solids.push(Object.assign(lw.area(lib.stairAt + 0.8, lib.stairAt + 0.92, -6.8, -0.75), { tall: true })); for (const x of [-4.05, -2.3]) solids.push(lw.area(lib.stairAt + x - 0.03, lib.stairAt + x + 0.03, -4.5, -0.3));
  { // where nothing is kerbed, the ground slopes down onto the sunken road instead of ending in a lip
    const pos = [], uv = [], put = (a, b, n) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], o = (k) => [m[0] + n[0] * k, m[1] + n[1] * k]; if (!isSunk(o(-0.45)) || isSunk(o(0.35)) || bed(m) > 0.1 || dist(m, CAMPUS.fountain.at) < CAMPUS.fountain.r + 1.2 || kerbed.some((q) => Math.abs(q[0] - m[0]) < 0.8 && Math.abs(q[1] - m[1]) < 0.8)) return; const v = [[a, -0.5], [b, -0.5], [b, 0.12], [a, 0.12]].map(([p, k]) => { const q = [p[0] + n[0] * k, p[1] + n[1] * k]; return [q[0], k < 0 ? bed(q) - 0.004 : 0.15, -q[1]]; }); for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); uv.push(v[i][0], -v[i][2]); } };
    const run = (a, b, n) => { const L = dist(a, b), k = Math.ceil(L / 0.9); for (let i = 0; i < k; i++) put([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k], [a[0] + ((b[0] - a[0]) * (i + 1)) / k, a[1] + ((b[1] - a[1]) * (i + 1)) / k], n); };
    for (const g of sunkYards) { const o = -Math.sign(area(g.poly)); g.poly.forEach((a, i) => { const c = g.poly[(i + 1) % g.poly.length], n = norm(a, c); run(a, c, [n[0] * o, n[1] * o]); }); }
    for (const p of sunkPaths) for (let i = 1; i < p.pts.length; i++) { const [a, c] = [p.pts[i - 1], p.pts[i]], n = norm(a, c); for (const s of [-1, 1]) { const o = [n[0] * s, n[1] * s], h = p.w / 2; run([a[0] + o[0] * h, a[1] + o[1] * h], [c[0] + o[0] * h, c[1] + o[1] * h], o); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('dust', 'free')); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
  }
  await step('Shaping the ground');
  // ---------- lie of the land: soil banked against the walls, low rises in open ground ----------
  const wave = (x) => Math.sin(x * 1.31) * 0.5 + Math.sin(x * 0.57 + 1.7) * 0.5, clear = (p, verge = 1) => Math.min(...CAMPUS.paths.map((r) => { let d = 1e9; for (let i = 1; i < r.pts.length; i++) d = Math.min(d, dist(p, closestOnSegment(p, r.pts[i - 1], r.pts[i]))); return d - Math.max(r.w + verge * (r.verge || 0), 2) / 2; })), rises = [];
  {
    const pos = [], uv = [], prof = [[0.08, 1], [0.5, 0.66], [1, 0.3], [1.7, 0]];
    for (const { style, pts } of CAMPUS.walls) if (style !== 'fence') for (let i = 1; i < pts.length; i++) for (const s of [-1, 1]) {
      const W = wallTools(pts[i - 1], pts[i], s), n = Math.max(1, Math.round(W.L / 1.7)), rib = Array.from({ length: n + 1 }, (_, k) => { const u = (W.L * k) / n, q = W.at(u, 1.4), h = isSunk(W.at(u, 1.2)) ? 0 : Math.min(1, Math.max(0, clear(q, 0) / 1.2)) * (0.42 + 0.17 * wave(q[0] + q[1] * 1.3)), w = 1 + 0.3 * wave(q[0] * 1.7 - q[1]); return prof.map(([d, k2]) => { const p = W.at(u, d * w); return [p[0], 0.02 + h * k2, -p[1]]; }); });
      for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = rib[k + a][j + b]; pos.push(...v); uv.push(v[0], -v[2]); }
      for (let u = 1.5 + rnd() * 3; u < W.L - 1; u += 3 + rnd() * 5) { const p = W.at(u, 0.55 + rnd() * 0.5); if (clear(p, 0) > 1.4 && !isSunk(p)) plants.bush.push([...p, 0.28 + rnd() * 0.3, rnd() < 0.5 ? [1.3, 1.2, 0.6] : null, 0.12]); } // weeds along the foot of the wall
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, groundMat('dry', 'free')); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
    const open = CAMPUS.ground.map((y, i) => ({ ...y, y: 0.03 + i * 0.003 })), by = {};
    for (const G of open) if (/field|dust|soil|dry|lawn/.test(G.kind)) { const xs = G.poly.map((p) => p[0]), ys = G.poly.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0, lawn = G.kind === 'lawn', want = Math.min(26, Math.ceil((dx * dy) / (lawn ? 130 : 420)));
      for (let i = 0; i < want; i++) { const p = [x0 + rnd() * dx, y0 + rnd() * dy], r = lawn ? 2.4 + rnd() * 1.8 : 4 + rnd() * 5, on = open.filter((q) => inside(p, q.poly)).at(-1); if (on !== G || !G.poly.every((v, k) => dist(p, closestOnSegment(p, v, G.poly[(k + 1) % G.poly.length])) > r * 0.8) || clear(p) < r * 0.75 || blocked(p, Math.min(r * 0.7, 3), true)) continue; const h = lawn ? 0.12 + rnd() * 0.12 : 0.18 + rnd() * 0.3; rises.push([...p, r, h]);
        const l = by[G.kind] ||= { pos: [], uv: [] }, N = 18, K = 5, P = (k, j) => { const a = (j / N) * 6.2832, t = k / K; return [p[0] + Math.cos(a) * r * t, G.y - 0.012 + 0.016 * (1 - t) + h * (1 - t * t) ** 2, -(p[1] + Math.sin(a) * r * t)]; }; for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const v = P(k + a, j + b); l.pos.push(...v); l.uv.push(v[0], -v[2]); } }
    }
    for (const [kind, l] of Object.entries(by)) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(l.pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(l.uv, 2)); q.computeVertexNormals(); const o = new THREE.Mesh(q, groundMat(kind)); o.receiveShadow = true; scene.add(o); }
  }
  const rise = (p) => { let y = 0; for (const [e, n, r, h] of rises) { const t = ((p[0] - e) ** 2 + (p[1] - n) ** 2) / (r * r); if (t < 1) y = Math.max(y, h * (1 - t) ** 2); } return y; };
  const built = (p, f) => { // floor of anything man-made under p, or null on open ground
    const y = main.heightAt(p, f); if (y !== null) return y;
    const lf = libFloor(p); if (lf !== null) return lf;
    if (inside(p, deck)) return A.base;
    { const [u, d] = tpStair.local(p); if (u > 0.25 && u < 3.3 && d > -1.95 && d < 1.9) return Math.min(1.28, Math.ceil((1.9 - d) / 0.34) * 0.16); }
    const au = auditorium(p); if (au !== null) return au;
    if (inside(p, T.bank.poly)) return T.bank.h;
    if (inside(p, T.poly)) { const [u, d] = tW.local(p); return Math.abs(u - tS.at) < tS.wide / 2 && -d < tS.count * tS.tread ? (T.h * Math.ceil(Math.max(0.01, -d) / tS.tread)) / tS.count : T.h; }
    if (!inside(p, porch)) return null;
    const d = dist(p, closestOnSegment(p, porch[0], porch[1])); return d < 4 ? A.base : (A.base * (6.4 - d)) / 2.4;
  };
  const heightAt = (p, f) => built(p, f) ?? dip(p) + rise(p);
  const skin = (p, f) => { // paving drawn on top of the open ground, so that feet and tyres stand on what you see
    const b = built(p, f); if (b !== null) return b === 0 && auditorium(p) === 0 ? (kerbTop(p) ?? 0.145) : 0; if (isSunk(p)) return kerbTop(p) ?? bed(p) + 0.01; if (dip(p) < -0.02) return 0.06;
    const k = kerbTop(p); if (k !== null) return k; let y = 0; CAMPUS.ground.forEach((q, i) => { if (!q.dip && inside(p, q.poly)) y = 0.03 + i * 0.003; }); if (CAMPUS.courts.some((c) => inside(p, c.poly))) return 0.19; const { center: c, halfWidth: w, halfLength: l, lane } = CAMPUS.track; if (Math.hypot(p[0] - c[0], Math.max(0, Math.abs(p[1] - c[1]) - l + w)) < w + lane) return 0.18;
    for (const r of CAMPUS.paths) if (r.kind !== 'none' && !sunkPaths.includes(r)) for (let i = 1; i < r.pts.length; i++) { const d = dist(p, closestOnSegment(p, r.pts[i - 1], r.pts[i])); y = Math.max(y, d < r.w / 2 ? layer[r.kind] : r.verge && d < (r.w + r.verge) / 2 ? 0.12 : 0); }
    return y;
  };
  const indoors = (p, f) => main.heightAt(p, f) !== null;

  { // soft shade where walls and trunks meet the ground
    const pos = [], uv = [], idx = [], strip = (a, b, n, w) => { const k = pos.length / 3; for (const [p, d, v] of [[a, -0.05, 1], [b, -0.05, 1], [b, w, 0], [a, w, 0]]) { pos.push(p[0] + n[0] * d, 0.215, -(p[1] + n[1] * d)); uv.push(0.5, v); } idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    for (const b of CAMPUS.buildings) for (const poly of b.ground || [b.poly]) { const o = area(poly) > 0 ? 1 : -1; edgesOf(poly).forEach(([p, q]) => { const n = norm(p, q); strip(p, q, [-n[0] * o, -n[1] * o], 2.2); }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const t = texture(canvas(4, 64, (c) => { const k = c.createLinearGradient(0, 0, 0, 64); k.addColorStop(0, 'rgba(24,20,14,.5)'); k.addColorStop(0.4, 'rgba(24,20,14,.17)'); k.addColorStop(1, 'rgba(24,20,14,0)'); c.fillStyle = k; c.fillRect(0, 0, 4, 64); }));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 1; scene.add(m);
  }
  { // the row of kerb stones is one mesh
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(kerbCol, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, matt({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  await step('Checking every path');
  // ---------- nothing to walk through ---------- whatever stands between knee and chest height outdoors, and is not solid yet, becomes solid here
  const stems = []; // trunks and posts: these also push the camera aside
  {
    const LOW = 0.45, HIGH = 1.45, bounds = solids.map((s) => { const x = s.map((p) => p[0]), y = s.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; });
    const taken = (p, pad = 0.05) => solids.some((s, i) => { const b = bounds[i]; return b && p[0] > b[0] - pad && p[0] < b[2] + pad && p[1] > b[1] - pad && p[1] < b[3] + pad && inside(p, s); }), stands = (p, y0, y1) => { if (built(p, 0) !== null && !inside(p, T.poly)) return false; const f = heightAt(p, 0); return y1 > f + LOW && y0 < f + HIGH; };
    const round = (p, r, n = 8) => Array.from({ length: n }, (_, i) => [p[0] + Math.cos((i / n) * 6.2832) * r, p[1] + Math.sin((i / n) * 6.2832) * r]), add = (s, stem) => { solids.push(s); if (stem) stems.push(s); };
    const strip = (a, b, r) => { const n = norm(a, b); return [[a[0] + n[0] * r, a[1] + n[1] * r], [b[0] + n[0] * r, b[1] + n[1] * r], [b[0] - n[0] * r, b[1] - n[1] * r], [a[0] - n[0] * r, a[1] - n[1] * r]]; };
    for (const [kind, girth] of [['treeA', 0.29], ['treeB', 0.25], ['palm', 0.17]]) for (const t of plants[kind]) if ((t[4] ?? 0) > -1) { const p = [t[0], t[1]]; if (!taken(p)) add(round(p, girth * t[2]), true); }
    for (const kind of ['bush', 'bloom']) for (const [e, n, k] of plants[kind]) if (k >= 0.55 && !taken([e, n])) add(round([e, n], 0.42 * k, 6));
    for (const [a, b, r] of bars) { const p = [a[0], a[2]], q = [b[0], b[2]], L = dist(p, q), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (r < 0.018 || !stands(m, Math.min(a[1], b[1]), Math.max(a[1], b[1])) || taken(m)) continue; if (L < 0.25) add(round(p, Math.max(0.05, r + 0.02), 6), r > 0.03); else if (Math.abs(a[1] - b[1]) < 0.6) add(strip(p, q, Math.max(0.04, r))); }
    for (const kind of ['matt', 'detail', 'gloss', 'satin', 'glass']) for (const [m] of boxes[kind]) { const e = m.elements, y = Math.abs(e[5]) / 2, p = [e[12], -e[14]]; const floor = built(p, 0), pillar = floor !== null && y > 1.2 && e[13] - y < floor + 1 && e[13] + y > floor + 1.5 && Math.hypot(e[0], e[2]) * Math.hypot(e[8], e[10]) < 3; if (Math.abs(e[1]) + Math.abs(e[9]) > 0.3 || !(pillar || stands(p, e[13] - y, e[13] + y))) continue; const x = [e[0] / 2, -e[2] / 2], z = [e[8] / 2, -e[10] / 2], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + x[0] * i + z[0] * j, p[1] + x[1] * i + z[1] * j]), tall = e[13] + y > heightAt(p, 0) + 1.6; // pillars and frames that stick out of a wall count too
      const home = solids.findIndex((s, i) => { const b = bounds[i]; return b && p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3] && inside(p, s); }); if (home >= 0) { const s = solids[home]; if (tall && Math.abs(area(s)) < 40) s.tall = true; if (q.every((v) => inside(v, s) || s.some((a, k) => dist(v, closestOnSegment(v, a, s[(k + 1) % s.length])) < 0.07))) continue; } if (Math.abs(area(q)) > 60) continue; q.tall = tall; add(q); }
    for (const o of shapes) { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), p = [(b.min.x + b.max.x) / 2, -(b.min.z + b.max.z) / 2], r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; if (r < 1.6 && r > 0.02 && stands(p, b.min.y, b.max.y) && !taken(p)) add(round(p, r * 0.96, 8), r < 0.3); }
    for (const c of CAMPUS.courts) if (c.type !== 'basketball') { const [a, b, c2, d] = c.poly, k = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; add(strip(k(b, c2), k(a, d), 0.05)); } // volleyball nets
  }
  for (const k of ['treeA', 'treeB', 'palm']) for (const t of plants[k]) t[4] ??= dip(t) + rise(t) + skin([t[0], t[1]], 0) - 0.06; // roots lie on the ground that you see
  const sortTrees = look.forest(scene, plants, swaps);
  flushTriangles(); flushBoxes(); flushParts();
  { // every plain-coloured one-off shape becomes a single mesh: one draw call in place of two hundred
    const one = scene.children.filter((m) => m.isMesh && !m.isInstancedMesh && m.material.userData.surface && !m.material.map && !m.material.transparent && !m.material.vertexColors && !m.children.length);
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) {
      const list = one.filter((m) => m.material.side === side).map((m) => {
        m.updateMatrix(); const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix), { r, g: gr, b } = m.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        for (let i = 0; i < n; i++) col.set([r, gr, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); scene.remove(m); return g;
      });
      if (list.length) { const m = new THREE.Mesh(THREE.mergeGeometries(list), matt({ vertexColors: true, side })); m.castShadow = m.receiveShadow = true; scene.add(m); }
    }
  }
  { // still things of one material become one mesh, cut into 130 m squares where there is a lot of it: fewer orders to the graphics card, and what lies behind you costs nothing
    const kinds = new Map(), special = new Set(lods.flat()), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const m of scene.children) if (m.isMesh && !m.isInstancedMesh && !m.children.length && m.visible && m.material.userData?.surface && !m.material.transparent && !special.has(m)) { const k = [m.material.uuid, m.castShadow, m.receiveShadow, m.renderOrder, Object.keys(m.geometry.attributes).sort()].join(); (kinds.get(k) || kinds.set(k, []).get(k)).push(m); }
    for (const list of kinds.values()) {
      const count = (g) => (g.index || g.attributes.position).count, big = list.reduce((s, m) => s + count(m.geometry), 0) > 6000; if (list.length < 2 && !big) continue; const cells = new Map(), names = Object.keys(list[0].geometry.attributes);
      for (const m of list) { m.updateMatrix(); nm.getNormalMatrix(m.matrix); const g = m.geometry, n = count(g), at = (i) => (g.index ? g.index.getX(i) : i), P = g.attributes.position; for (let i = 0; i < n; i += 3) {
        const q = [at(i), at(i + 1), at(i + 2)], w = q.map((j) => v.fromBufferAttribute(P, j).applyMatrix4(m.matrix).toArray()), key = big ? Math.floor((w[0][0] + w[1][0] + w[2][0]) / 390) + ',' + Math.floor((w[0][2] + w[1][2] + w[2][2]) / 390) : ''; let c = cells.get(key); if (!c) cells.set(key, c = Object.fromEntries(names.map((k) => [k, []])));
        q.forEach((j, t) => { for (const k of names) { if (k === 'position') c[k].push(...w[t]); else if (k === 'normal') { v.fromBufferAttribute(g.attributes[k], j).applyMatrix3(nm).normalize(); c[k].push(v.x, v.y, v.z); } else for (let s = 0; s < g.attributes[k].itemSize; s++) c[k].push(g.attributes[k].getComponent(j, s)); } }); } scene.remove(m); }
      for (const c of cells.values()) { const g = new THREE.BufferGeometry(); for (const k of names) g.setAttribute(k, new THREE.Float32BufferAttribute(c[k], list[0].geometry.attributes[k].itemSize)); const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.renderOrder = list[0].renderOrder; scene.add(m); }
    }
  }
  scene.traverse((o) => { if (o.material?.isMeshStandardMaterial && o.material !== glassMat) o.material.envMap = scene.environment; }); // three.js ignores envMapIntensity unless the material holds the map itself; glass is shared with the rooms, which set their own
  const C = new THREE.Vector3();
  function update(camera, sky) { // choose what is worth drawing from here
    horizon.visible = !sky;
    for (const l of lods) { const d = camera.position.distanceTo(l[0].position), k = d < 14 ? 0 : d < 32 ? 1 : d < 65 ? 2 : 3; l.forEach((m, i) => { m.visible = i === k; }); }
    for (const m of details) m.visible = C.copy(m.boundingSphere.center).distanceTo(camera.position) - m.boundingSphere.radius < (sky ? 230 : 110);
    sortTrees(camera, sky ? 0 : lite ? 32 : 48); main.update(camera, sky);
  }
  return { scene, solids, heightAt, skin, indoors, open: (p) => built(p, 0) === null, parked, ribbon, centre, update, look, glassMat, weather, sun, stems, crowns: [...plants.treeA, ...plants.treeB], stemsAndLeaves: () => { const l = []; scene.traverse((o) => { if (o.isInstancedMesh && (o.material.alphaTest || o.material.map)) l.push(o); }); return l; }, sortAll: ([x, y, z]) => sortTrees({ position: { x, y, z: -z }, fov: 60, aspect: 1, getWorldDirection: (v) => v.set(0, 0, 1) }, 48, true) };
}
