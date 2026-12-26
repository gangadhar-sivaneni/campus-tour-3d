// Rooms you can step into, modelled from the college's 360 photos. Each is its own small scene, so the campus outside costs nothing meanwhile.
// Units: metres, [x, n] with n = north. Sizes are judged by eye from the photos, not measured.
function buildRoom(id, look, env) {
  const scene = new THREE.Scene(), { canvas, texture, rnd, surface } = look, solids = [];
  scene.background = new THREE.Color('#dfe6ea'); scene.environment = env; scene.environmentIntensity = 0.22;
  scene.add(new THREE.HemisphereLight('#ffffff', '#e6e2da', 2.6));
  const lamp = new THREE.DirectionalLight('#fff6e6', 1.1); lamp.position.set(6, 12, 9); scene.add(lamp);

  // ---------- kit ----------
  const lists = { matt: [], glow: [], gloss: [], glass: [] }, mats = {
    matt: surface({}, { foot: false, grain: 0.35 }), glow: new THREE.MeshBasicMaterial({ toneMapped: false }),
    gloss: new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.25 }), glass: new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }),
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), geo = new THREE.BoxGeometry(1, 1, 1);
  const box = (x, y, n, l, h, d, color, kind = 'matt', rot = 0, tilt = 0) => lists[kind].push([new THREE.Matrix4().compose(new THREE.Vector3(x, y, -n), Q.setFromEuler(E.set(tilt, rot, 0, 'YXZ')).clone(), new THREE.Vector3(l, h, d)), color]);
  const many = (g, mat, at, color) => { const m = new THREE.InstancedMesh(g, mat, at.length), c = new THREE.Color(color); at.forEach((a, i) => { m.setMatrixAt(i, a.isMatrix4 ? a : M.makeTranslation(a[0], a[1], -a[2])); m.setColorAt(i, c); }); m.frustumCulled = false; scene.add(m); return m; };
  const plane = (w, h, x, y, n, face, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, -n); m.rotation.y = face; scene.add(m); return m; }; // face: 0 looks south, PI looks north, +-PI/2 east/west
  const SOUTH = 0, NORTH = Math.PI, EAST = Math.PI / 2, WEST = -Math.PI / 2;
  const print = (map, o = {}) => new THREE.MeshLambertMaterial({ map, ...o });
  const text = (parts, w, h, x, y, n, face, bg, font = '"Segoe UI", Arial, sans-serif') => plane(w, h, x, y, n, face, new THREE.MeshLambertMaterial({ transparent: !bg, map: texture(canvas(Math.round((128 * w) / h), 128, (g, W, H) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } const whole = parts.map((p) => p[0]).join(''); let px = 106; do g.font = `700 ${px}px ${font}`; while (g.measureText(whole).width > W * 0.94 && --px > 9); g.textBaseline = 'middle'; let q = (W - g.measureText(whole).width) / 2; for (const [t, c] of parts) { g.fillStyle = c; g.fillText(t, q, H / 2 + 4); q += g.measureText(t).width; } })) }));
  function floor(x0, x1, n0, n1, y, W, H, draw, shade = 0.4) { // drawn floor with soft dark edges
    const w = x1 - x0, d = n1 - n0, k = W / w, m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0, envMapIntensity: 0.9, map: texture(canvas(W, H, (g) => {
      draw(g, k, (x) => (x - x0) * k, (n) => (n1 - n) * k);
      for (const [a, b, c, e] of [[0, 0, 0, 1], [0, H, 0, -1], [0, 0, 1, 0], [W, 0, -1, 0]]) { const l = k * 1.3, s = g.createLinearGradient(a, b, a + c * l, b + e * l); s.addColorStop(0, `rgba(15,12,8,${shade})`); s.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
    })) }));
    m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, -(n0 + n1) / 2); scene.add(m); return m;
  }
  const blobs = (list, r) => { // contact shadows under furniture
    const t = texture(canvas(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 4, 32, 32, 32); k.addColorStop(0, 'rgba(10,8,5,.5)'); k.addColorStop(1, 'rgba(10,8,5,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); }));
    const g = new THREE.PlaneGeometry(r * 2, r * 2); g.rotateX(-Math.PI / 2); many(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), list, '#fff');
  };
  const block = (x0, n0, x1, n1) => solids.push([[x0, n0], [x1, n0], [x1, n1], [x0, n1]]);
  let outdoors; // bright garden seen through windows
  const garden = () => outdoors ||= texture(canvas(1024, 256, (g, W, H) => {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#dcebf4'); s.addColorStop(0.5, '#f3f6f1'); s.addColorStop(0.72, '#cfc7ae'); s.addColorStop(1, '#b9a98d'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1500; i++) { const x = rnd() * W, y = 30 + rnd() * 120 + 18 * Math.sin(x / 60); g.globalAlpha = 0.55; g.fillStyle = `hsl(${82 + rnd() * 28} ${34 + rnd() * 20}% ${30 + rnd() * 34}%)`; g.beginPath(); g.ellipse(x, y, 5 + rnd() * 12, 4 + rnd() * 8, rnd() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 0.8; for (let i = 0; i < 26; i++) { g.fillStyle = '#6b5a45'; g.fillRect(rnd() * W, 120, 3 + rnd() * 4, 75); } g.globalAlpha = 1;
  }));
  const backdrop = (w, h, x, y, n, face) => plane(w, h, x, y, n, face, new THREE.MeshBasicMaterial({ map: garden() }));
  const tiles = (rx, ry, line = '#c9ccca', base = '#f3f3f0') => { const t = texture(canvas(128, 128, (g) => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); }), true); t.repeat.set(rx, ry); return t; };
  const ceiling = (w, d, x, y, n, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = Math.PI / 2; m.position.set(x, y, -n); scene.add(m); };
  let plants = [], sortPlants = null;
  const pot = (x, y, n, s = 1) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * s, 0.18 * s, 0.42 * s, 16), mats.matt.clone()); m.material = surface({ color: '#b9663a' }, { foot: false }); m.position.set(x, y + 0.21 * s, -n); scene.add(m); const b = look.leaves(); b.position.set(x, y + 0.3 * s, -n); b.scale.setScalar(0.62 * s); scene.add(b); };

  const ROOMS = {
    // ---------- badminton hall ----------
    stadium() {
      const L = 24, D = 27, sky = '#63b3ea', deep = '#2148b8', orange = '#df8a48';
      floor(-L, L, 0, D, 0, 2048, 1152, (g, k, X, Y) => {
        for (let i = 0; i < 2048; i += 9) { g.fillStyle = `hsl(${26 + rnd() * 6} ${48 + rnd() * 12}% ${36 + rnd() * 11}%)`; g.fillRect(0, i, 2048, 9); }
        for (const cx of [-15.7, 0, 15.7]) for (const cy of [7, 20]) {
          g.fillStyle = '#1c8f72'; g.fillRect(X(cx - 7.3), Y(cy + 5.6), 14.6 * k, 11.2 * k);
          for (let i = 0; i < 260; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.02)' : 'rgba(0,40,30,.05)'; g.beginPath(); g.arc(X(cx - 7 + rnd() * 14), Y(cy - 5 + rnd() * 10), 10 + rnd() * 26, 0, 7); g.fill(); }
          g.strokeStyle = '#eef6f2'; g.lineWidth = 2.4; const r = (a, b, c, d) => g.strokeRect(X(cx + a), Y(cy + d), (c - a) * k, (d - b) * k);
          r(-6.7, -3.05, 6.7, 3.05); r(-6.7, -2.59, 6.7, 2.59); r(-5.94, -3.05, 5.94, 3.05); r(-1.98, -3.05, 1.98, 3.05);
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(cx + s * 1.98), Y(cy)); g.lineTo(X(cx + s * 6.7), Y(cy)); g.stroke(); }
        }
      });
      const net = texture(canvas(256, 64, (g) => { g.strokeStyle = 'rgba(30,34,40,.75)'; g.lineWidth = 1.2; for (let i = 0; i <= 256; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); } for (let i = 0; i <= 64; i += 6) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, 256, 6); }));
      for (const cx of [-15.7, 0, 15.7]) for (const cy of [7, 20]) {
        plane(6.1, 0.76, cx, 1.17, cy, EAST, print(net, { transparent: true, side: THREE.DoubleSide }));
        for (const s of [-1, 1]) { box(cx, 0.78, cy + s * 3.15, 0.07, 1.56, 0.07, '#2b62c9'); box(cx, 0.05, cy + s * 3.3, 0.5, 0.1, 0.4, '#2b62c9'); block(cx - 0.1, cy + s * 3.15 - 0.1, cx + 0.1, cy + s * 3.15 + 0.1); }
        for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) box(cx + a, 0.85, cy + 4.3 + b, 0.05, 1.7, 0.05, '#2d6fd6'); // umpire chair
        box(cx, 1.7, cy + 4.3, 0.62, 0.07, 0.6, '#2d6fd6'); box(cx, 2.05, cy + 4.6, 0.6, 0.6, 0.05, '#2d6fd6'); for (const y of [0.5, 1, 1.4]) box(cx, y, cy + 4, 0.6, 0.05, 0.05, '#2d6fd6'); block(cx - 0.35, cy + 3.9, cx + 0.35, cy + 4.7);
      }
      box(0, 6, -0.15, 2 * L + 12.4, 12, 0.3, sky); box(0, 1.05, 0.03, 1.8, 2.1, 0.1, '#174a9e'); box(-0.45, 1.15, 0.09, 0.6, 1.6, 0.04, '#2d67c4'); box(0.45, 1.15, 0.09, 0.6, 1.6, 0.04, '#2d67c4'); box(-3, 1.9, 0.06, 1, 0.65, 0.06, '#1d2b2b');
      for (let x = -21; x < 22; x += 5.2) { box(x, 10.4, 0.05, 1.5, 0.32, 0.1, '#33434c'); }
      // two galleries on the far side
      box(0, 6, D + 2.6, 2 * L + 12.4, 12, 0.2, sky); box(0, 1.7, D + 0.12, 2 * L, 3.4, 0.2, deep);
      for (let x = -22; x < 23; x += 4.4) { box(x, 1.7, D - 0.1, 0.5, 3.4, 0.5, '#2b57c9'); box(x + 2.2, 1.05, D, 1, 2.1, 0.06, (x | 0) % 3 ? '#5b4335' : '#dfe8ee'); }
      box(0, 3.75, D - 0.5, 2 * L, 1.1, 1.4, '#79c2f2'); box(0, 5.3, D + 0.12, 2 * L, 2.1, 0.2, deep); box(0, 6.8, D - 0.5, 2 * L, 1.2, 1.4, '#79c2f2'); box(0, 9.7, D + 0.12, 2 * L, 4.7, 0.2, sky);
      for (let x = -21; x < 22; x += 3) { box(x, 5.35, D, 1.1, 1, 0.06, '#dce6ea'); box(x, 5.35, D - 0.03, 0.95, 0.85, 0.06, '#33506b', 'gloss'); box(x, 8.7, D, 1.35, 1.35, 0.06, '#eef2f3'); box(x, 8.7, D - 0.03, 1.15, 1.15, 0.06, '#49667f', 'gloss'); box(x, 8.7, D - 0.07, 0.06, 1.15, 0.04, '#eef2f3'); }
      text([['MLR IT ', '#ffd94a'], ['BADMINTON ACADEMY', '#ffffff']], 15, 0.95, 0, 6.8, D - 1.22, SOUTH, '#1f3f9b');
      // raised stands at both ends, on orange frames
      for (const s of [-1, 1]) {
        box(s * (L + 6), 6, D / 2, 0.3, 13, D + 6, orange); box(s * (L + 2.8), 3.15, D / 2, 6, 0.55, D, orange); for (const n of [0.4, 5.4, 10.4, 16.6, 21.6, 26.6]) box(s * (L + 0.1), 1.6, n, 0.6, 3.2, 0.7, orange);
        box(s * (L + 1.2), 1.5, D / 2, 0.2, 3, D, '#4b3a30'); for (let n = 2.5; n < D; n += 4.6) { box(s * (L + 1.05), 1.4, n, 0.1, 1.6, 2.2, '#c8dbe5', 'gloss'); }
        for (let i = 0; i < 8; i++) { box(s * (L + 1.3 + i * 0.62), 3.6 + i * 0.46, D / 2, 0.62, 0.5 + i * 0.05, D - 1, '#3c4046'); box(s * (L + 1.2 + i * 0.62), 3.92 + i * 0.46, D / 2, 0.36, 0.1, D - 1.6, i % 2 ? '#23262b' : '#2c3036'); }
        for (const y of [3.75, 4.1, 4.45]) box(s * (L - 0.1), y, D / 2, 0.05, 0.05, D, '#c5ccd1'); for (let n = 0.5; n < D; n += 1.9) box(s * (L - 0.1), 3.95, n, 0.05, 1.1, 0.05, '#c5ccd1');
        for (let n = 2; n < D - 1; n += 2.6) { box(s * (L + 5.8), 9, n + 0.6, 0.1, 1.5, 1.8, '#5a3b27'); box(s * (L + 5.74), 9, n + 0.6, 0.1, 1.2, 1.5, '#7fb8dc', 'gloss'); } box(s * (L + 5.8), 10.4, D / 2, 0.2, 0.5, D, '#b9672f');
      }
      // roof
      const sheet = texture(canvas(64, 64, (g) => { for (let i = 0; i < 64; i++) { const v = 96 + 26 * Math.sin((i / 64) * 6.283 * 4); g.fillStyle = `rgb(${v},${v + 5},${v + 9})`; g.fillRect(i, 0, 1, 64); } }), true); sheet.repeat.set(30, 1);
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * L + 13, D / 2 + 3.4), print(sheet, { side: THREE.DoubleSide })); m.rotation.x = Math.PI / 2 + s * 0.09; m.position.set(0, 12.2, -(D / 2 + s * (D / 4 + 1.4))); scene.add(m); }
      for (let x = -24; x <= 24; x += 8) { box(x, 11.5, D / 2, 0.22, 0.5, D + 3, '#565d63'); }
      for (let x = -20; x <= 20; x += 8) { box(x, 10.9, D / 2, 0.14, 0.09, D - 5, '#f4f1ff', 'glow'); box(x, 10.98, D / 2, 0.3, 0.06, D - 4.8, '#8d949a'); }
      for (const n of [4, 13.5, 23]) box(0, 11.65, n, 2 * L + 12, 0.16, 0.16, '#4c5359');
      return { name: 'MLR Indoor Stadium', start: [-9, 3], heading: 0.75, bounds: [-L + 0.6, 0.6, L - 0.6, D - 1.4] };
    },

    // ---------- auditorium ----------
    auditorium() {
      const W = 13, rows = 27, back = 32, rise = (n) => Math.max(0, Math.min(rows * 0.95, n - 3) * 0.135);
      const carpet = (g, k) => { g.fillStyle = '#157a55'; g.fillRect(0, 0, 4000, 4000); for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,30,18,.08)'; g.fillRect(rnd() * 1024, rnd() * 512, 2, 2); } };
      floor(-W, W, -10, 0, 1.1, 1024, 400, (g, k, X, Y) => { carpet(g); g.fillStyle = '#b3935c'; for (const n of [-0.35, -3.4, -6.6]) g.fillRect(0, Y(n), 1024, 5); });
      box(0, 0.55, 0.05, 2 * W, 1.1, 0.12, '#a87c46'); floor(-W, W, 0, 3, 0, 1024, 120, (g) => { g.fillStyle = '#8e8f8c'; g.fillRect(0, 0, 1024, 120); });
      { const g = new THREE.PlaneGeometry(2 * W, 27.6), m = new THREE.Mesh(g, surface({ color: '#8b8c89' }, { foot: false })); m.rotation.x = -Math.PI / 2 + Math.atan(0.135); m.position.set(0, rise(16.4) + 0, -16.6); scene.add(m); box(0, rise(40) / 2, back - 0.6, 2 * W, rise(40), 2.6, '#8b8c89'); }
      // seats
      const seat = [], arm = [], T = (x, y, n, l, h, d, tilt) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, -n), Q.setFromEuler(E.set(tilt || 0, 0, 0)).clone(), new THREE.Vector3(l, h, d));
      for (let r = 0; r < rows; r++) { const n = 3.7 + r * 0.95, y = rise(n); for (const s of [-1, 1]) { for (let i = 0; i < 17; i++) { const x = s * (1.25 + i * 0.6); seat.push(T(x, y + 0.45, n, 0.5, 0.13, 0.48), T(x, y + 0.82, n + 0.27, 0.5, 0.66, 0.1, -0.16)); if (i % 1 === 0) arm.push(T(x - 0.3, y + 0.42, n + 0.05, 0.05, 0.56, 0.42)); } } box(0, y + 0.02, n, 1.6, 0.12, 0.42, '#a5a6a2'); }
      many(geo, surface({}, { foot: false, grain: 0.4 }), seat, '#d8811c'); many(geo, mats.matt, arm, '#2a2320');
      for (const s of [-1, 1]) block(...(s < 0 ? [-11.3, 3.1, -0.85, 3.1 + rows * 0.95] : [0.85, 3.1, 11.3, 3.1 + rows * 0.95]));
      // orange, navy and cream sound panels; white walls above
      const panels = texture(canvas(512, 256, (g) => { const cols = ['#e4752b', '#e4752b', '#23294f', '#ecd9ad', '#d9632a', '#2d3563', '#f0dfb8', '#e98a3c']; for (let j = 0; j < 8; j++) for (let i = -1; i < 8; i++) { const x = i * 64 + (j % 2) * 32; g.fillStyle = cols[(rnd() * 8) | 0]; g.fillRect(x, j * 32, 64, 32); g.strokeStyle = 'rgba(40,20,10,.35)'; g.strokeRect(x, j * 32, 64, 32); } }), true);
      const long = panels.clone(); long.repeat.set(7, 1); long.needsUpdate = true;
      for (const s of [-1, 1]) {
        box(s * (W + 0.1), 5.5, 11, 0.2, 11, 43, '#eceae6'); plane(back - 1, 3.6, s * (W - 0.02), 3.1, back / 2 + 0.4, s > 0 ? WEST : EAST, print(long)); box(s * (W - 0.03), 5.25, back / 2 + 0.4, 0.14, 0.6, back - 1, '#c9cdd2');
        for (let n = 3; n < back; n += 5) box(s * (W - 0.12), 5.25, n, 0.08, 0.28, 1.6, '#2b2f34');
        box(s * (W - 0.02), 2.2, -3.4, 0.1, 2.2, 1.3, '#4a3a30'); box(s * 11.4, 6.6, 0.6, 0.5, 0.95, 0.5, '#17181a'); box(s * 11.7, 1.65, -0.8, 0.75, 1.1, 0.7, '#1b1c1e'); box(s * 11.7, 2.5, -0.8, 0.6, 0.6, 0.55, '#1b1c1e');
      }
      box(0, 5.5, -10.1, 2 * W, 11, 0.2, '#f0efec'); box(0, 6.5, back + 0.6, 2 * W, 13, 0.2, '#eceae6'); plane(2 * W, 3.2, 0, rise(40) + 1.8, back + 0.48, SOUTH, print(panels));
      ceiling(2 * W, 44, 0, 9.4, 11, print(tiles(22, 36)));
      for (let n = -7; n < back; n += 3.3) for (const x of [-10, -6, -2, 2, 6, 10]) box(x, 9.36, n, 1.15, 0.05, 0.6, '#ffffff', 'glow');
      // on the stage
      const S = 1.1; box(-8.6, S + 0.6, -1.4, 0.75, 1.2, 0.6, '#a9743c'); box(-8.6, S + 1.24, -1.42, 0.95, 0.08, 0.75, '#8d5c2c', 'matt', 0, 0.2);
      for (const [x, n] of [[5.4, -8.3], [8.2, -7.6], [-3.4, -8.6]]) { box(x, S + 0.42, n, 2.5, 0.84, 0.75, '#46b549'); box(x, S + 0.13, n + 0.02, 2.54, 0.26, 0.79, '#efc72e'); }
      for (let i = 0; i < 7; i++) { const x = -1.5 + i * 0.72; box(x, S + 0.46, -8.9, 0.52, 0.08, 0.5, '#1f2124'); box(x, S + 0.85, -9.15, 0.5, 0.66, 0.06, '#1f2124', 'matt', 0, 0.12); for (const q of [-0.22, 0.22]) box(x + q, S + 0.23, -8.9, 0.04, 0.46, 0.46, '#a4a9ad'); }
      box(-10.4, S + 1.1, -0.9, 1, 2.1, 0.06, '#3a57c0', 'matt', 0.3); for (const x of [-10.8, -4.4, 4.6, 9.4]) pot(x, S, -0.75, x < -9 ? 1.5 : 1);
      box(0.3, S + 0.5, -0.9, 0.09, 1, 0.09, '#d0a441', 'gloss'); box(0.3, S + 1.02, -0.9, 0.42, 0.06, 0.42, '#d0a441', 'gloss'); box(0.3, S + 0.03, -0.9, 0.44, 0.06, 0.44, '#d0a441', 'gloss');
      return { name: 'MLR Auditorium', start: [0, -4.5], heading: 0, bounds: [-W + 0.5, -9.4, W - 0.5, back - 0.6], heightAt: ([x, n]) => (n < 0 ? S : n < 1.2 ? S * (1 - n / 1.2) : rise(n)) };
    },

    // ---------- library entrance ----------
    library() {
      const cream = '#f3edd6', lime = '#a8c93a', H = 4.3;
      floor(-7, 5.5, -9, 7, 0, 1000, 1280, (g, k) => { g.fillStyle = '#474c51'; g.fillRect(0, 0, 1000, 1280); for (let i = 0; i < 26000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.12)'; g.fillRect(rnd() * 1000, rnd() * 1280, 2, 2); } g.strokeStyle = '#a9aeb0'; g.lineWidth = k * 0.24; for (const [a, b, c, d] of [[1, 1, 8, 10], [5, 0, 12, 9], [0, 6, 7, 15], [10, 5, 4, 14], [12, 9, 7, 16], [2, 9, 9, 3], [0, 12, 4, 16]]) { g.beginPath(); g.moveTo(a * k, b * k); g.lineTo(c * k, d * k); g.stroke(); } });
      // name wall on the east side
      box(5.6, H / 2, -1, 0.2, H, 16, cream);
      const art = canvas(1200, 330, (g) => { g.fillStyle = '#f3edd6'; g.fillRect(0, 0, 1200, 330); g.fillStyle = '#e9dc4a'; for (const f of [0, 1]) { g.save(); if (f) { g.translate(1200, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(40, 20); g.quadraticCurveTo(210, 62, 400, 34); g.lineTo(424, 318); g.quadraticCurveTo(230, 284, 74, 312); g.closePath(); g.fill(); g.restore(); } g.fillStyle = '#2b8fdc'; g.beginPath(); g.moveTo(372, 6); g.quadraticCurveTo(600, 44, 828, 6); g.lineTo(782, 326); g.quadraticCurveTo(600, 296, 418, 326); g.closePath(); g.fill(); g.fillStyle = '#e8eef0'; for (const x of [500, 585, 670]) for (const y of [118, 208]) g.fillRect(x, y, 42, 46); for (const x of [190, 960]) { g.fillStyle = '#d9d2bd'; g.fillRect(x, 120, 62, 74); } });
      plane(9.4, 2.55, 5.48, 1.75, -0.6, WEST, print(texture(art))); text([['MARRI BALREDDY ', '#c3271f'], ['LIBRARY', '#27408c']], 6.6, 0.62, 5.47, 3.45, -0.6, WEST);
      for (const n of [3.5, -4.7]) { box(5.46, 3.45, n, 0.03, 0.12, 0.8, '#d2281f'); box(5.46, 3.45, n + 0.42, 0.03, 0.26, 0.12, '#d2281f'); }
      // glass doors to the information centre, reading area and stair behind
      box(-4.6, H / 2, 7.1, 5, H, 0.2, cream); box(4.4, H / 2, 7.1, 2.4, H, 0.2, cream); box(0.55, 3.75, 7.1, 5.3, 1.1, 0.2, cream);
      for (const x of [-2, -0.9, 1.9, 3.1]) box(x, 1.6, 7.05, 0.08, 3.2, 0.12, '#aab0b4'); for (const x of [-1.45, 2.5]) { box(x, 1.6, 7.05, 1.05, 3.1, 0.03, '#cfe3e6', 'glass'); for (const y of [0.8, 1.6, 2.4]) box(x, y, 7.05, 1.1, 0.06, 0.1, '#aab0b4'); }
      text([['LIBRARY INFORMATION CENTER', '#ffffff']], 2.7, 0.42, 0.5, 2.95, 6.9, SOUTH, '#26479e'); text([['1', '#ffffff']], 0.55, 0.62, -1.75, 2.95, 6.9, SOUTH, '#26479e'); text([['2', '#ffffff']], 0.55, 0.62, 2.8, 2.95, 6.9, SOUTH, '#c32a26');
      floor(-2.4, 5.5, 7, 15, 0, 512, 512, (g) => { g.fillStyle = '#7e8488'; g.fillRect(0, 0, 512, 512); }); box(1.6, H / 2, 15, 9, H, 0.2, '#dfe6ec'); box(1.5, 0.55, 9.8, 2.2, 1.1, 0.8, '#c9302b'); box(1.5, 1.13, 9.8, 2.4, 0.07, 1, '#ece9e4'); box(-2.5, H / 2, 11, 0.2, H, 8, '#dfe6ec'); box(5.6, H / 2, 11, 0.2, H, 8, '#dfe6ec');
      for (let i = 0; i < 12; i++) box(-1, 0.09 + i * 0.17, 11.4 + i * 0.3, 2, 0.17, 0.3, '#8d9aa6'); for (const s of [-2, 0]) box(s, 1.9, 13.2, 0.05, 0.06, 4, '#d5dadd', 'matt', 0, -0.51); for (let i = 0; i < 5; i++) { box(4.9, 0.5 + i * 0.5, 12, 0.5, 0.04, 4, '#8a5a34'); for (let q = 0; q < 24; q++) box(4.9, 0.7 + i * 0.5, 10.1 + q * 0.16, 0.24, 0.32, 0.1, ['#a83232', '#2f5d8a', '#d9b341', '#3f7a4a', '#e8e2d4'][(rnd() * 5) | 0]); }
      // corridor to the south: green glass on the left, lockers on the right
      floor(-1.2, 4, -34, -9, 0, 512, 1400, (g) => { g.fillStyle = '#aab0b2'; g.fillRect(0, 0, 512, 1400); g.strokeStyle = 'rgba(60,65,68,.4)'; for (let i = 0; i < 1400; i += 60) g.strokeRect(0, i, 512, 60); });
      box(4.8, H / 2, -9.1, 1.6, H, 0.2, cream); box(-4.1, H / 2, -9.1, 5.9, H, 0.2, cream); box(1.4, 3.6, -9.1, 5.4, 1.4, 0.2, cream);
      for (let n = -33; n < -9; n += 3) { box(4, 1.5, n + 1.5, 0.04, 2.9, 2.9, '#7fc29a', 'glass'); box(4, 1.5, n, 0.08, 3, 0.1, '#59655f'); box(5.2, 0.4, n + 1.5, 0.8, 0.8, 2.4, '#8fbf3b'); box(-1.2, 1.1, n + 1.5, 0.35, 2.2, 2.7, '#3d2b45'); for (let i = 0; i < 4; i++) box(-1.01, 0.35 + i * 0.52, n + 1.5, 0.02, 0.44, 2.5, i % 2 ? '#5b3f66' : '#6d4c79'); box(1.4, 3.18, n + 1.5, 1.2, 0.05, 0.5, '#ffffff', 'glow'); }
      box(6.6, 1.6, -21, 0.2, 3.3, 25, '#e4ead9'); ceiling(8.5, 26, 2.6, 3.25, -21.5, print(tiles(12, 36))); backdrop(6, 3.2, 1.4, 1.6, -34, NORTH);
      // west: wide stair down to the trees
      box(-7.1, H / 2, 5, 0.2, H, 4.4, cream); box(-7.1, H / 2, -6.5, 0.2, H, 5.4, cream);
      for (let i = 0; i < 10; i++) box(-7.3 - i * 0.34, -0.09 - i * 0.16, -0.5, 0.34, 0.18, 6.6, i % 2 ? '#5b6064' : '#4c5155'); for (const n of [3, -4]) box(-9.6, 1.2, n, 5, 6.5, 0.2, cream); backdrop(9, 4.6, -12.6, 1, -0.5, EAST);
      for (const n of [-2.4, 1.4]) { box(-6.7, 1.02, n, 0.06, 0.06, 1.9, '#c9ced1'); for (const q of [-0.9, 0, 0.9]) box(-6.7, 0.5, n + q, 0.05, 1, 0.05, '#c9ced1'); }
      text([['EXIT', '#ffffff']], 1.8, 0.34, -6.95, 3.05, -0.5, EAST, '#1d8a4e');
      ceiling(12.6, 16.2, -0.75, H, -1, new THREE.MeshLambertMaterial({ color: '#f0efe9' }));
      for (let i = 0; i < 6; i++) { const n = -7.4 + i * 2.6; box(-4.4, H - 0.18, n, 5.2, 0.36, 0.55, lime); for (const x of [-5.6, -3.4]) box(x, H - 0.03, n + 1.25, 0.3, 0.04, 0.3, '#ffffff', 'glow'); }
      for (const [x, n, r] of [[1.6, 3.6, 0.7], [2.9, 0.4, 0.5], [1.2, -2.6, 0.9], [3.2, -5.6, 0.6]]) { box(x, H - 0.1, n, 3.6, 0.18, 0.5, '#e2e1db', 'matt', r); box(x, H - 0.21, n, 3.2, 0.03, 0.14, '#ffffff', 'glow', r); }
      for (let i = 0; i < 12; i++) { const n = -8 + rnd() * 14; if (Math.abs(n + 0.5) > 3.2) box(-6.96, 1 + rnd() * 1.9, n, 0.1, 0.13, 0.9, lime); }
      box(-3.6, 1.6, 6.95, 1.15, 1.35, 0.06, '#c9ced0'); box(-3.6, 1.6, 6.91, 1, 1.2, 0.03, '#f7f7f3'); box(-2.5, 1.95, 6.95, 0.9, 1.9, 0.04, '#e7f1ea');
      block(-2.1, 6.9, -0.9, 7.2); block(1.9, 6.9, 3.2, 7.2); block(-7, 6.9, -2, 7.4); block(3.1, 6.9, 5.5, 7.4); block(0.4, 9.3, 2.7, 10.3); block(-2, 11, 0, 15); block(4.5, 9.9, 5.4, 14.1); block(-7, -9.4, -1.2, -9); block(4, -9.4, 5.5, -9); block(-7.3, -34, -1, -9.2); block(3.95, -34, 5.5, -9.2); block(-7, 7.2, -2.4, 15);
      return { name: 'Library entrance', start: [-3.6, -0.8], heading: 1.5, bounds: [-6.5, -31, 5.2, 14.6] };
    },

    // ---------- cafeteria ----------
    cafeteria() {
      const X = 6.5, N0 = -10, N1 = 14, H = 4;
      floor(-X, X, N0, N1, 0, 900, 1660, (g, k, x_, Y) => { g.fillStyle = '#a7a49e'; g.fillRect(0, 0, 900, 1660); g.fillStyle = '#55575c'; for (let n = N0; n < N1; n += 3.4) { g.fillRect(0, Y(n + 1.5), 330, 1.5 * k); g.fillRect(570, Y(n + 3.1), 330, 1.5 * k); } g.fillRect(330, 0, 50, 1660); g.fillRect(520, 0, 50, 1660); for (let i = 0; i < 30000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.1)'; g.fillRect(rnd() * 900, rnd() * 1660, 2, 2); } });
      ceiling(2 * X, N1 - N0, 0, H, 2, surface({ color: '#1d1b2b' }, { foot: false }));
      for (let n = N0; n <= N1; n += 4) box(0, H - 0.22, n, 2 * X, 0.45, 0.35, '#262336'); box(0, H - 0.2, 2, 0.35, 0.4, 24, '#262336');
      const duct = new THREE.CylinderGeometry(0.33, 0.33, N1 - N0, 18); duct.rotateX(Math.PI / 2); for (const s of [-1, 1]) { const m = new THREE.Mesh(duct, surface({ color: '#93b52a' }, { foot: false })); m.position.set(s * (X - 0.55), 3.25, -2); scene.add(m); for (let n = -8; n < 13; n += 4) box(s * (X - 0.9), 3.2, n, 0.06, 0.2, 1, '#5f7524'); }
      for (const s of [-1, 1]) {
        backdrop(34, 5.6, s * (X + 3.4), 1.9, 2, s > 0 ? WEST : EAST);
        for (let n = N0; n < N1; n += 4) { if (n === -2) { box(s * X, 1.5, n, 0.35, 3, 0.35, '#2d2f33'); continue; } box(s * X, 0.55, n + 2, 0.22, 1.1, 4, (n / 4) % 2 ? '#8e8c88' : '#4a4b50'); box(s * X, 1.13, n + 2, 0.36, 0.07, 4, '#c5c0b5'); box(s * X, 1.5, n, 0.35, 3, 0.35, '#2d2f33'); box(s * X, 2, n + 2, 0.02, 1.7, 3.6, '#dcecef', 'glass'); }
        box(s * X, 3.4, 2, 0.25, 1.2, 24, '#2b2d32'); block(...(s > 0 ? [X - 0.25, N0, X + 1, -2.2] : [-X - 1, N0, -X + 0.25, -2.2])); block(...(s > 0 ? [X - 0.25, 2.2, X + 1, N1] : [-X - 1, 2.2, -X + 0.25, N1]));
        floor(...(s > 0 ? [X, X + 3.4] : [-X - 3.4, -X]), -9, 13, -0.02, 128, 512, (g) => { g.fillStyle = '#c3b8a6'; g.fillRect(0, 0, 128, 512); }, 0.1);
      }
      backdrop(2 * X, 2.6, 0, 2.3, N0 - 0.3, NORTH); box(0, 0.55, N0, 2 * X, 1.1, 0.2, '#5a5b60'); for (const x of [-X, -2.2, 2.2, X]) box(x, 1.7, N0, 0.35, 3.4, 0.35, '#2d2f33');
      // serving counter
      box(0, 0.55, N1 - 2.2, 8.5, 1.1, 0.8, '#6a6c70'); box(0, 1.14, N1 - 2.2, 8.8, 0.08, 1, '#c9c4b9', 'gloss'); box(0, 2, N1, 2 * X, 4, 0.2, '#c8ccc9'); box(0, 1.9, N1 - 1.85, 8.4, 1.3, 0.03, '#d6e8ec', 'glass'); for (let i = -3; i < 4; i++) { box(i * 1.2, 1.35, N1 - 2.1, 0.7, 0.28, 0.5, '#c4c8ca', 'gloss'); box(i * 1.2, 3, N1 - 0.4, 0.9, 0.55, 0.08, ['#d43f33', '#e9b52d', '#2f8f56'][(i + 3) % 3], 'glow'); } block(-4.4, N1 - 2.7, 4.4, N1);
      // granite tables with bent-steel legs, square stools
      const tops = [], legs = [], table = new THREE.CylinderGeometry(0.72, 0.72, 0.05, 30); table.scale(1.25, 1, 0.9);
      for (const x of [-4.3, 4.3]) for (let n = -8; n < 10.5; n += 2.75) { if (Math.abs(n - 0.2) < 1.2) continue; const j = x + (rnd() - 0.5) * 0.5; tops.push([j, 0.78, n]); for (let q = 0; q < 4; q++) legs.push(new THREE.Matrix4().makeRotationY(q * 1.571 + 0.78).setPosition(j, 0, -n)); block(j - 0.7, n - 0.55, j + 0.7, n + 0.55);
        for (let q = 0; q < 4; q++) { const a = q * 1.571 + 0.35 + rnd() * 0.3, sx = j + Math.cos(a) * 1.2, sn = n + Math.sin(a) * 1.0; box(sx, 0.52, sn, 0.36, 0.05, 0.36, '#b9b6ae', 'matt', a); for (const [p, r] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(sx + p * 0.14, 0.25, sn + r * 0.14, 0.03, 0.5, 0.03, '#2b2c30'); } }
      many(table, new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.1, map: texture(canvas(256, 256, (g) => { g.fillStyle = '#4b4f4d'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 6000; i++) { g.fillStyle = ['rgba(210,215,205,.5)', 'rgba(20,20,20,.5)', 'rgba(130,110,90,.5)'][(rnd() * 3) | 0]; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); } })) }), tops, '#ffffff');
      many(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.5, 0.75, 0], [0.16, 0.42, 0], [0.42, 0.03, 0]].map((p) => new THREE.Vector3(...p))), 10, 0.02, 6), mats.matt, legs, '#26272b'); blobs(tops.map(([x, , n]) => [x, 0.012, n]), 1.15);
      for (const n of [-6, -1, 4, 9]) for (const x of [-2.6, 2.6]) { box(x, H - 0.55, n, 0.04, 0.6, 0.04, '#cfcac0'); box(x, H - 0.85, n, 0.26, 0.14, 0.26, '#e6e0cf'); for (let q = 0; q < 3; q++) box(x + Math.cos(q * 2.094 + n) * 0.45, H - 0.87, n + Math.sin(q * 2.094 + n) * 0.45, 0.72, 0.02, 0.14, '#ddd3b8', 'matt', q * 2.094 + n); }
      for (const n of [-3.5, 1.5, 6.5]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 20, 1, true), new THREE.MeshLambertMaterial({ color: '#dfe7ea', side: THREE.DoubleSide })); m.position.set(0, H - 0.7, -n); scene.add(m); box(0, H - 0.78, n, 0.13, 0.1, 0.13, '#fffbe8', 'glow'); }
      for (const [x, c] of [[-5.4, '#1f9f9a'], [-5.4, '#e4bf27']]) box(x, 0.4, c === '#1f9f9a' ? 2.8 : 3.5, 0.5, 0.8, 0.5, c);
      return { name: 'Cafeteria', start: [0, -6.5], heading: 0, bounds: [-X + 0.4, N0 + 0.6, X - 0.4, N1 - 2.7] };
    },

    // ---------- digital classroom ----------
    classroom() {
      const X = 5.2, D = 12.5, H = 3.4, cream = '#efeadb';
      floor(-X, X, 0, D, 0, 900, 1080, (g, k) => { g.fillStyle = '#e3dfd0'; g.fillRect(0, 0, 900, 1080); g.strokeStyle = 'rgba(120,115,100,.28)'; for (let i = 0; i < 1080; i += 0.6 * k) { g.beginPath(); g.moveTo(0, i); g.lineTo(900, i); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1080); g.stroke(); } g.fillStyle = '#26272a'; g.fillRect(170, 1080 - 1.1 * k, 560, 1 * k); }, 0.22);
      for (const [x, n, l, d] of [[0, -0.1, 2 * X, 0.2], [0, D + 0.1, 2 * X, 0.2], [-X - 0.1, D / 2, 0.2, D]]) { box(x, H / 2, n, l, H, d, cream); }
      box(X + 0.1, H / 2, 7.2, 0.2, H, 10.6, cream); box(X + 0.1, 2.85, 1.2, 0.2, 1.1, 1.4, cream); box(X + 0.1, H / 2, 0.25, 0.2, H, 0.5, cream); backdrop(1.6, 2.4, X + 1.2, 1.2, 1.2, WEST);
      for (const [x, n, l, d] of [[0, 0.03, 2 * X, 0.04], [0, D - 0.03, 2 * X, 0.04], [-X + 0.03, D / 2, 0.04, D], [X - 0.03, 7.2, 0.04, 10.6]]) { box(x, 1, n, l, 0.12, d, '#222327'); box(x, 0.07, n, l, 0.14, d, '#222327'); }
      // green smart board, white board
      box(0.2, 1.75, 0.08, 3.3, 1.95, 0.12, '#17191b'); plane(3.05, 1.7, 0.2, 1.78, 0.155, NORTH, new THREE.MeshBasicMaterial({ map: texture(canvas(512, 288, (g) => { const k = g.createRadialGradient(256, 130, 20, 256, 140, 330); k.addColorStop(0, '#12a377'); k.addColorStop(1, '#04483a'); g.fillStyle = k; g.fillRect(0, 0, 512, 288); g.fillStyle = '#e8fff6'; for (let i = 0; i < 9; i++) g.fillRect(176 + i * 18, 268, 9, 9); })) }));
      box(-3.4, 1.75, 0.06, 2.4, 1.35, 0.06, '#9aa1a5'); box(-3.4, 1.75, 0.1, 2.28, 1.23, 0.03, '#fafafa', 'gloss');
      // windows with grey curtains
      for (const n of [3, 6.8, 10.4]) { backdrop(1.7, 1.6, -X + 0.02, 1.95, n, EAST); for (const y of [1.12, 2.78]) box(-X + 0.05, y, n, 0.08, 0.08, 1.85, '#d9d6cd'); for (const q of [-0.9, 0, 0.9]) box(-X + 0.05, 1.95, n + q, 0.08, 1.7, 0.06, '#d9d6cd'); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(-X + 0.12 + (i % 2) * 0.04, 1.85, n + s * (0.52 + i * 0.09), 0.07, 2, 0.09, i % 2 ? '#a9a39e' : '#8f8983'); }
      // dark red desks on white frames, bench backs behind
      const spots = [];
      for (const x of [-3.2, 0, 3.2]) for (let r = 0; r < 6; r++) { const n = 3 + r * 1.55; box(x, 0.76, n, 1.9, 0.05, 0.46, '#7c2b22', 'gloss'); box(x, 0.45, n + 0.62, 1.9, 0.05, 0.34, '#7c2b22', 'gloss'); box(x, 0.78, n + 0.82, 1.9, 0.24, 0.04, '#8c3328', 'gloss'); box(x, 0.6, n + 0.1, 1.7, 0.28, 0.03, '#e9e7e0'); for (const s of [-0.8, 0.8]) { box(x + s, 0.38, n + 0.02, 0.05, 0.76, 0.06, '#efeee9', 'matt', 0, 0.28); box(x + s, 0.4, n + 0.72, 0.05, 0.8, 0.06, '#efeee9', 'matt', 0, -0.18); box(x + s, 0.04, n + 0.35, 0.06, 0.06, 1, '#efeee9'); } spots.push([x, 0.012, n + 0.3]); block(x - 0.95, n - 0.23, x + 0.95, n + 0.85); }
      blobs(spots, 1.15);
      ceiling(2 * X, D, 0, H, D / 2, print(tiles(17, 21))); for (const [x, n, l, d] of [[0, 0.9, 8.8, 0.3], [0, D - 0.9, 8.8, 0.3], [-4.25, D / 2, 0.3, D - 1.8], [4.25, D / 2, 0.3, D - 1.8]]) box(x, H - 0.07, n, l, 0.12, d, '#a9cc3f');
      for (const x of [-2.6, 0, 2.6]) for (let n = 2.2; n < D; n += 2.7) box(x, H - 0.03, n, 0.26, 0.03, 0.26, '#ffffff', 'glow');
      box(-4, H - 0.6, 1.4, 0.4, 0.5, 0.1, '#f0f0ee'); box(4.4, 0.6, 1.9, 0.1, 0.1, 0.1, '#222');
      return { name: 'Digital classroom', start: [1.6, 11.6], heading: Math.PI + 0.12, bounds: [-X + 0.4, 0.5, X - 0.4, D - 0.5] };
    },
  };

  const room = ROOMS[id]();
  for (const [kind, list] of Object.entries(lists)) if (list.length) { const m = new THREE.InstancedMesh(geo, mats[kind], list.length), c = new THREE.Color(); list.forEach(([t, col], i) => { m.setMatrixAt(i, t); m.setColorAt(i, c.set(col)); }); m.frustumCulled = false; if (kind === 'glass') m.renderOrder = 2; scene.add(m); }
  return { scene, solids, heightAt: () => 0, ...room };
}
