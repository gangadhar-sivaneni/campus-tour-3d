// MLRIT main block: the porch, and the two floors you can walk through.
// Frame: x = metres west of the middle of the entrance, v = height, d = metres out of the front (rooms are at negative d).
// Room order and fittings come from the college's 360 photos; sizes are judged by eye from them, not measured.
function MainBlock({ scene, W, look, solids, plants, glassMat }) {
  const m = W.L / 2, G = 0.3, UP1 = 3.52, TOP = [3.4, 6.86], { canvas, texture, rnd } = look;
  const at = (x, v, d) => { const [e, n] = W.at(m + x, d); return new THREE.Vector3(e, v, -n); };
  const X = new THREE.Vector3(Math.cos(W.rot), 0, -Math.sin(W.rot)), D = new THREE.Vector3(W.n[0], 0, -W.n[1]), frame = { o: at(-m, 0, 0), u: X, n: D };
  const solid = (x0, x1, d0, d1, lo = -9, hi = 99) => solids.push(Object.assign(W.area(m + x0, m + x1, d0, d1), { band: [lo, hi] })); // band = floor heights at which it is in your way
  const GROUND = [-9, 1.2], UPPER = [2.75, 99];

  // ---------- kit ----------
  const level = () => ({ box: [], clear: [], bar: [], glow: [], tri: { pos: [], col: [] }, floors: [], prints: { pos: [], uv: [] } }), L0 = level(), L1 = level(), on = (v) => (v < 3.46 ? L0 : L1);
  const Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const put = (x, v, d, w, h, t, color, turn = 0, l = on(v)) => l.box.push([new THREE.Matrix4().compose(at(x, v, d), Q.setFromAxisAngle(UP, W.rot + turn), new THREE.Vector3(w, h, t)), color]);
  const glass = (x, v, d, w, h, t = 0.03, color = '#cfe0e0', turn = 0) => on(v).clear.push([new THREE.Matrix4().compose(at(x, v, d), Q.setFromAxisAngle(UP, W.rot + turn), new THREE.Vector3(w, h, t)), color]);
  const span = (x0, x1, v0, v1, d0, d1, color, l) => put((x0 + x1) / 2, (v0 + v1) / 2, (d0 + d1) / 2, Math.abs(x1 - x0), v1 - v0, Math.abs(d1 - d0), color, 0, l);
  const bar = (a, b, r = 0.022, color = '#c3c9cc', l = on(a[1])) => { const p = at(...a), q = at(...b), y = q.clone().sub(p), n = y.length(); l.bar.push([new THREE.Matrix4().compose(p.lerp(q, 0.5), Q.setFromUnitVectors(UP, y.normalize()), new THREE.Vector3(r, n, r)), color]); };
  const sheet = (a, b, c, e, color, l = on(a[1])) => { col.set(color); for (const p of [a, b, c, a, c, e]) { l.tri.pos.push(...at(...p).toArray()); l.tri.col.push(col.r, col.g, col.b); } };
  const lamp = (x, d, l) => l.glow.push([x, d]);
  const local = (x, d, turn, y = G) => (dx, v, dd, w, h, t, c) => put(x + dx * Math.cos(turn) + dd * Math.sin(turn), y + v, d - dx * Math.sin(turn) + dd * Math.cos(turn), w, h, t, c, turn); // furniture in its own frame
  // every sign, poster and photo is drawn on one sheet
  const SHEET = 2048, page = canvas(SHEET, SHEET, () => {}), pen = page.getContext('2d'); let px = 0, py = 0, row = 0;
  function print(x, v, d, w, h, dir, pw, ph, draw) { // dir: where it faces, 'out' | 'in' | 'west' | 'east'
    pw = Math.min(1020, Math.round(pw)); ph = Math.round(ph); if (px + pw + 4 > SHEET) { px = 0; py += row + 4; row = 0; } if (py + ph > SHEET) return console.warn('sign sheet is full');
    pen.save(); pen.translate(px, py); pen.beginPath(); pen.rect(0, 0, pw, ph); pen.clip(); draw(pen, pw, ph); pen.restore();
    const [rx, rd] = { out: [1, 0], in: [-1, 0], west: [0, -1], east: [0, 1] }[dir], u0 = px / SHEET, u1 = (px + pw) / SHEET, w1 = 1 - py / SHEET, w0 = 1 - (py + ph) / SHEET, c = [[-1, -1, u0, w0], [1, -1, u1, w0], [1, 1, u1, w1], [-1, 1, u0, w1]], P = on(v).prints;
    for (const i of [0, 1, 2, 0, 2, 3]) { const [a, b, s, t] = c[i]; P.pos.push(...at(x + (rx * a * w) / 2, v + (b * h) / 2, d + (rd * a * w) / 2).toArray()); P.uv.push(s, t); } px += pw + 4; row = Math.max(row, ph);
  }
  const say = (text, x, v, d, w, h, dir, { fg = '#fff', bg = null, font = '"Segoe UI", Arial, sans-serif', weight = 700, ph = 72 } = {}) => print(x, v, d, w, h, dir, (ph * w) / h, ph, (g, a, b) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, a, b); } const lines = [].concat(text), k = b / lines.length; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = k * 0.82; do g.font = `${weight} ${s}px ${font}`; while (lines.some((t) => g.measureText(t).width > a * 0.94) && --s > 7); lines.forEach((t, i) => g.fillText(t, a / 2, k * (i + 0.53)));
  });
  const photo = (x, v, d, w, h, dir, tone = 0) => print(x, v, d, w, h, dir, 110, (110 * h) / w, (g, a, b) => { // framed group photo, people not recognisable
    g.fillStyle = '#6b4a2c'; g.fillRect(0, 0, a, b); g.fillStyle = ['#dfe7ea', '#e9e1d2', '#d6e2d3'][tone % 3]; g.fillRect(6, 6, a - 12, b - 12); g.fillStyle = ['#8fa9b8', '#b59a78', '#8aa184'][tone % 3]; g.fillRect(6, b * 0.5, a - 12, b * 0.5 - 6);
    for (let i = 0; i < 7; i++) { const u = 14 + (i * (a - 28)) / 6.4, c = ['#23344f', '#7b2c2c', '#ece8de', '#33523c', '#41352b'][(i * 3 + tone) % 5]; g.fillStyle = c; g.fillRect(u - 5, b * 0.55, 11, b * 0.33); g.fillStyle = '#a5785a'; g.beginPath(); g.arc(u, b * 0.49, 4.4, 0, 7); g.fill(); }
  });
  const poster = (x, v, d, w, h, dir, head, hue) => print(x, v, d, w, h, dir, 96, (96 * h) / w, (g, a, b) => { g.fillStyle = '#f6f5f0'; g.fillRect(0, 0, a, b); g.fillStyle = hue; g.fillRect(0, 0, a, b * 0.24); g.fillStyle = '#fff'; g.font = '700 13px "Segoe UI", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(head, a / 2, b * 0.12, a * 0.9); g.fillStyle = hue; g.globalAlpha = 0.35; g.fillRect(a * 0.1, b * 0.3, a * 0.8, b * 0.24); g.globalAlpha = 1; g.fillStyle = '#7d8488'; for (let i = 0; i < 6; i++) g.fillRect(a * 0.1, b * (0.6 + i * 0.062), a * (0.8 - (i % 3) * 0.14), 2.4); });
  const board = (x, v, d, w, h, dir, n, frameCol = '#7a4a22') => { const along = dir === 'west' || dir === 'east' ? [0, 1] : [1, 0], out = { out: [0, 1], in: [0, -1], west: [1, 0], east: [-1, 0] }[dir]; put(x, v, d, along[0] ? w : 0.05, h, along[0] ? 0.05 : w, frameCol); for (let i = 0; i < n; i++) { const k = (-0.5 + (i + 0.5) / n) * w; poster(x + along[0] * k + out[0] * 0.03, v, d + along[1] * k + out[1] * 0.03, (w / n) * 0.84, h * 0.86, dir, ['NOTICE', 'EVENTS', 'RESULTS', 'NSS', 'CIRCULAR'][(i * 2) % 5], ['#2f6fb0', '#c9502e', '#3d8b57', '#d08a2a', '#8a3b6b'][i % 5]); } };

  // ---------- polished floors ----------
  const speck = (g, base, cols) => { g.fillStyle = base; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 5200; i++) { g.globalAlpha = 0.45; g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(rnd() * 512, rnd() * 512, 1.8, 1.8); } g.globalAlpha = 1; };
  const stone = (metres, shine, draw) => { const map = texture(canvas(512, 512, draw), true); map.repeat.set(1 / metres, 1 / metres); return look.indoor({ map, side: THREE.DoubleSide }, frame, { shine }); };
  const joints = (g, k, c = 'rgba(40,42,42,.35)') => { g.strokeStyle = c; g.lineWidth = 2; for (let i = 0; i <= 512; i += k) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } };
  const granite = stone(3.2, 0.42, (g) => { speck(g, '#8b8e8d', ['#a5a8a6', '#727574', '#989b99']); joints(g, 128); g.fillStyle = '#26282a'; g.fillRect(0, 30, 512, 26); g.fillRect(0, 456, 512, 26); for (const x of [96, 130, 352, 386]) g.fillRect(x, 200, 13, 112); });
  const dark = stone(3.2, 0.5, (g) => { speck(g, '#5a5753', ['#706c67', '#454340', '#64605b']); joints(g, 128, 'rgba(20,20,20,.4)'); g.fillStyle = '#17181a'; for (const x of [96, 130, 352, 386]) g.fillRect(x, 200, 13, 112); g.fillRect(0, 30, 512, 20); g.fillRect(0, 462, 512, 20); });
  const lattice = stone(2.2, 0.42, (g) => { speck(g, '#55585b', ['#74777a', '#3c3e41', '#66696c']); g.strokeStyle = '#a5766c'; g.lineWidth = 24; for (const o of [-512, 0, 512]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + 512, 512); g.moveTo(o + 512, 0); g.lineTo(o, 512); g.stroke(); } });
  const chequer = stone(1.7, 0.46, (g) => { speck(g, '#8f9190', ['#a8aaa8', '#777978']); g.fillStyle = '#1d1f21'; for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512], [256, 256]]) { g.beginPath(); g.moveTo(x, y - 128); g.lineTo(x + 128, y); g.lineTo(x, y + 128); g.lineTo(x - 128, y); g.fill(); } g.strokeStyle = 'rgba(30,30,30,.4)'; g.lineWidth = 2; for (const o of [-256, 0, 256, 512, 768]) { g.beginPath(); g.moveTo(o - 256, 0); g.lineTo(o + 256, 512); g.moveTo(o + 256, 0); g.lineTo(o - 256, 512); g.stroke(); } });
  const tile = stone(1.2, 0.3, (g) => { speck(g, '#ddd6c6', ['#e8e2d4', '#cfc7b5']); joints(g, 256, 'rgba(120,110,95,.5)'); });
  function floor(x0, x1, d0, d1, y, mat) { const l = y < 3 ? L0 : L1, g = new THREE.BufferGeometry(), q = [[x0, d0], [x1, d0], [x1, d1], [x0, d1]]; g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(([x, d]) => at(x, y, d).toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.flatMap(([x, d]) => [x, d]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); l.floors.push([g, mat]); }

  // ---------- furniture ----------
  const mesh = (x, d, turn = 0, y = G) => { const p = local(x, d, turn, y); p(0, 0.46, 0, 0.46, 0.07, 0.46, '#26282b'); p(0, 0.82, -0.23, 0.44, 0.56, 0.05, '#2f3235'); p(0, 0.25, 0, 0.05, 0.36, 0.05, '#7c8184'); p(0, 0.05, 0, 0.52, 0.04, 0.06, '#1b1c1e'); p(0, 0.05, 0, 0.06, 0.04, 0.52, '#1b1c1e'); };
  const pc = (x, d, turn = 0, y = G) => { const p = local(x, d, turn, y); p(0, 0.75, 0, 1.12, 0.04, 0.62, '#d9cdb6'); p(0, 0.38, -0.28, 1.1, 0.7, 0.03, '#c9bda5'); p(-0.38, 0.32, 0, 0.18, 0.4, 0.42, '#17181a'); p(0, 1.02, -0.12, 0.5, 0.3, 0.04, '#141517'); p(0, 1.02, -0.097, 0.46, 0.26, 0.005, '#3d5f86'); p(0, 0.82, -0.12, 0.06, 0.12, 0.05, '#1b1c1e'); p(0, 0.785, 0.14, 0.42, 0.02, 0.14, '#222426'); };
  const plastic = (x, d, turn = 0, y = G) => { const p = local(x, d, turn, y), c = '#f3f3ef'; p(0, 0.43, 0, 0.44, 0.04, 0.42, c); p(0, 0.67, -0.2, 0.42, 0.44, 0.03, c); for (const a of [-0.19, 0.19]) { for (const b of [-0.18, 0.18]) p(a, 0.21, b, 0.04, 0.42, 0.04, c); p(a * 1.12, 0.63, 0, 0.04, 0.03, 0.4, c); } };
  const sofa = (x, d, turn, seats, c = '#5a3a2a') => { const p = local(x, d, turn), w = seats * 0.62 + 0.3; p(0, 0.22, 0, w, 0.36, 0.8, c); p(0, 0.62, -0.32, w, 0.6, 0.2, c); for (const s of [-1, 1]) p((s * w) / 2, 0.42, 0, 0.18, 0.5, 0.82, c); for (let i = 0; i < seats; i++) p((i - (seats - 1) / 2) * 0.62, 0.45, 0.06, 0.58, 0.12, 0.62, '#6b4735'); };
  const fan = (x, d, y) => { const l = y < 3.46 ? L0 : L1; bar([x, y, d], [x, y - 0.42, d], 0.015, '#e9e6de', l); put(x, y - 0.44, d, 0.2, 0.09, 0.2, '#e4dfd2', 0, l); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; l.box.push([new THREE.Matrix4().compose(at(x + Math.cos(a) * 0.38, y - 0.45, d - Math.sin(a) * 0.38), Q.setFromAxisAngle(UP, W.rot + a), new THREE.Vector3(0.62, 0.012, 0.13)), '#efeadd']); } };
  const fire = (x, v, d) => { put(x, v, d, 0.34, 0.5, 0.18, '#b3201c'); put(x, v, d + 0.1, 0.24, 0.36, 0.02, '#d9dcdc'); };
  // a leaf door in the wall at depth d, facing the front
  const door = (x, d, y, { w = 1.05, leaf = '#6f4a2c', trim = '#e4e0d4', plate = null, plateBg = '#1f4f8f', double = false } = {}) => { const W2 = double ? w * 1.7 : w; put(x, y + 1.08, d + 0.03, W2 + 0.2, 2.2, 0.06, trim); put(x, y + 1.04, d + 0.05, W2, 2.08, 0.05, leaf); if (double) { put(x, y + 1.04, d + 0.077, 0.02, 2.08, 0.01, '#3a3d40'); for (const s of [-1, 1]) put(x + s * W2 * 0.25, y + 1.5, d + 0.078, 0.2, 0.66, 0.01, '#9fb4bb'); } put(x + W2 * (double ? 0.06 : 0.4), y + 1, d + 0.1, 0.04, 0.16, 0.05, '#c9ced1'); if (plate) say(plate, x, y + 2.42, d + 0.045, 1.3, 0.26, 'out', { bg: plateBg }); };
  // white partition with skirting and a tan dado, from x0 to x1 at depth d; gap = [x0, x1] left open as a doorway
  const partition = (x0, x1, d, y, top, { dado = true, gap = null, both = false } = {}) => { for (const [a, b] of gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]]) { if (b - a < 0.02) continue; span(a, b, y, top, d, d - 0.1, '#f1f0ea'); if (dado) { span(a, b, y + 0.1, y + 1, d + 0.015, d, '#c99a66'); span(a, b, y + 0.98, y + 1.03, d + 0.03, d, '#8a6238'); } span(a, b, y, y + 0.11, d + 0.025, d, '#2b2d2f'); if (both) span(a, b, y, y + 0.11, d - 0.1, d - 0.125, '#2b2d2f'); } if (gap) { span(gap[0], gap[1], y + 2.3, top, d, d - 0.1, '#f1f0ea'); for (const g of gap) span(g - 0.05, g + 0.05, y, y + 2.35, d + 0.03, d - 0.13, '#8a6238'); } };
  const ceiling = (x0, x1, d0, d1, l, colour = '#eceae3') => span(x0, x1, TOP[l], TOP[l] + 0.05, d0, d1, colour, l ? L1 : L0);
  const recess = (x, d, w, t, l) => put(x, TOP[l] - 0.004, d, w, 0.012, t, '#8fd23f', 0, l ? L1 : L0);
  const view = texture(canvas(256, 256, (g) => { const s = g.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#cfe2f0'); s.addColorStop(0.55, '#f0f3ee'); g.fillStyle = s; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 520; i++) { g.globalAlpha = 0.6; g.fillStyle = `hsl(${82 + rnd() * 26} ${30 + rnd() * 18}% ${28 + rnd() * 34}%)`; g.beginPath(); g.ellipse(rnd() * 256, 150 + rnd() * 110, 6 + rnd() * 12, 4 + rnd() * 9, rnd() * 3, 0, 7); g.fill(); } })), daylight = new THREE.MeshBasicMaterial({ map: view, side: THREE.DoubleSide }), upstairs = [], downstairs = [];
  const outlook = (x, v, d, w, h) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), daylight); o.position.copy(at(x, v, d)); o.rotation.y = W.face; scene.add(o); (v < 3.46 ? downstairs : upstairs).push(o); }; // bright garden behind a rear window
  const rearWindow = (x, v, d, w, h, { blind = null, frameCol = '#3d3128' } = {}) => { outlook(x, v, d + 0.01, w, h); for (const s of [-1, 0, 1]) put(x + (s * w) / 2, v, d + 0.04, 0.07, h, 0.06, frameCol); for (const s of [-1, 1]) put(x, v + (s * h) / 2, d + 0.04, w + 0.07, 0.07, 0.06, frameCol); if (blind) for (let i = 0; i < 9; i++) put(x, v + h / 2 - 0.05 - i * 0.075, d + 0.07, w, 0.05, 0.02, blind); };

  // ==================== outside: porch ====================
  const o = (x, v, d, w, h, t, c, kind) => W.put(m + x, v, d, w, h, t, c, kind), acp = '#5b6167', joint = '#1f2225';
  // Size from satellite and the drone video: as wide as the tower (9.4 m) and 10.4 m deep, so that it stops just short of the fountain garden and cars pass under it.
  const P = 4.7, DP = 10.4, top = 5.4, low = 3.7, mid = (top + low) / 2, fh = top - low, white = '#f0f1f0';
  o(0, 3.63, DP / 2, P * 2 - 0.2, 0.14, DP - 0.1, '#8b8a85'); for (const x of [-2.4, 2.4]) for (const d of [2, 5.2, 8.4]) { o(x, 3.555, d, 0.5, 0.012, 0.5, '#6f6e6a'); W.disc(m + x, 3.545, d, 0.17); } // dark soffit with round lamps
  o(0, mid, DP - 0.1, P * 2, fh, 0.2, white); for (const s of [-1, 1]) { o(s * (P - 0.1), mid, DP / 2, 0.2, fh, DP, white); o(s * (P - 0.17), top + 0.02, DP / 2, 0.38, 0.06, DP, '#d9dbda'); } o(0, top + 0.02, DP - 0.17, P * 2 + 0.06, 0.06, 0.4, '#d9dbda'); // white panelled fascia
  for (let i = 1; i < 8; i++) o(-P + (i * P) / 4, mid, DP + 0.003, 0.02, fh, 0.008, '#8f9598'); for (const s of [-1, 1]) for (let i = 1; i < 8; i++) o(s * (P + 0.003), mid, (i * DP) / 8, 0.008, fh, 0.02, '#8f9598');
  { const t = texture(canvas(64, 64, (c) => { for (const [x, y, k] of [[0, 0, '#d9d8d2'], [32, 0, '#5a5e61'], [0, 32, '#5a5e61'], [32, 32, '#c4c3bd']]) { c.fillStyle = k; c.fillRect(x, y, 32, 32); } }), true); t.repeat.set(4.5, 4); t.rotation = Math.PI / 4; const q = new THREE.Mesh(new THREE.PlaneGeometry(P * 2 - 0.5, DP - 2.4), look.pbr({ map: t })); q.rotation.set(-Math.PI / 2, W.face, 0, 'YXZ'); q.position.copy(at(0, 4.4, DP / 2 + 1)); q.receiveShadow = true; scene.add(q); } // checkered terrace on top
  for (const d of [DP - 0.95, 1.6]) o(0, 3.38, d, P * 2 - 1.3, 0.62, 0.34, '#a3a8ab'); for (const s of [-1, 1]) o(s * (P - 0.8), 3.38, DP / 2 + 0.3, 0.34, 0.62, DP - 2.4, '#a3a8ab'); for (let i = 1; i < 5; i++) o(-4 + i * 1.6, 3.38, DP - 0.775, 0.02, 0.62, 0.008, '#70757a'); // second beam, set back under the fascia
  for (const s of [-1, 1]) for (const d of [DP - 1.35, 2.3]) { // four square columns in dark grey panels with black joints
    const x = s * 3.65; o(x, 1.55, d, 1, 3.1, 1, acp, 'satin'); for (const v of [0.12, 1.55]) o(x, v, d, 1.01, v < 0.2 ? 0.24 : 0.025, 1.01, joint); for (const t of [-1, 1]) { o(x, 1.55, d + t * 0.502, 0.02, 3.1, 0.008, joint); o(x + t * 0.502, 1.55, d, 0.008, 3.1, 0.02, joint); }
    solid(x - 0.51, x + 0.51, d - 0.51, d + 0.51, ...GROUND);
  }
  const serif = { font: 'Georgia, serif' }, red = '#c3271f';
  W.text('MLR INSTITUTE OF TECHNOLOGY', m + 0.47, mid + 0.01, DP + 0.007, 6.7, 0.66, { fg: 'rgba(40,20,16,.35)', ...serif }); W.text('MLR INSTITUTE OF TECHNOLOGY', m + 0.45, mid + 0.03, DP + 0.02, 6.7, 0.66, { fg: red, ...serif });
  W.text('Eamcet code: MLID', m + 3.45, low + 0.22, DP + 0.02, 2.4, 0.3, { fg: '#23694a' }); W.text('Estd: 2005', m + 3.95, top - 0.22, DP + 0.02, 1.4, 0.28, { fg: '#23694a' });
  for (let i = 0; i < 12; i++) W.round(m - 3.4 + Math.cos(i * 0.5236) * 0.25, mid + Math.sin(i * 0.5236) * 0.25, DP + 0.008, 0.09, '#17603a'); W.round(m - 3.4, mid, DP + 0.012, 0.28, '#17603a'); // green leaf badge with two yellow bands
  for (const [k, r] of [[0.02, 0.26], [0.13, 0.22]]) for (let i = 0; i < 9; i++) { const a = 0.45 + i * 0.28; o(-3.4 + Math.cos(a) * r, mid + k - 0.05 + Math.sin(a) * r * 0.55, DP + 0.02, 0.08, 0.04, 0.004, '#d9d23c'); }
  // one black granite step with a pale border, a rubber mat, and shade under the roof
  o(0, 0.15, 0.17, 11, 0.3, 0.34, '#17191b', 'gloss'); o(0, 0.306, 0.2, 11, 0.012, 0.26, '#b9bcbb', 'gloss'); o(0, 0.312, 0.335, 11, 0.02, 0.03, '#17191b', 'gloss'); o(0, 0.235, 1.15, 3.4, 0.02, 1.1, '#1c1d1e');
  { const g = new THREE.PlaneGeometry(11, 12), t = texture(canvas(64, 64, (c, w, h) => { const im = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(1, Math.min(x, w - 1 - x) / 12), f = Math.min(1, (h - 1 - y) / 12), b = Math.min(1, y / 3 + 0.4); im.data.set([20, 16, 12, 160 * e * f * b * (0.72 + 0.28 * (1 - y / h))], (y * w + x) * 4); } c.putImageData(im, 0, 0); })); const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); q.rotation.set(-Math.PI / 2, W.face, 0, 'YXZ'); q.position.copy(at(0, 0.222, 5.9)); q.renderOrder = 1; scene.add(q); }
  for (const s of [-1, 1]) { // boards at the corner of each garden, and the pillars where the lobby begins
    for (const [x, d, h, c] of s < 0 ? [[-10.9, 8.1, 2.3, '#2b3f7a'], [-11, 6.6, 2.7, '#5a2440']] : [[10.9, 6.2, 1.6, '#b3262a']]) { o(x, h / 2 + 0.25, d, 1.15, h, 0.06, '#ecebe6'); o(x, h + 0.02, d + 0.035, 1.15, 0.45, 0.01, c); W.text(s < 0 ? 'MLRIT' : 'ADMISSIONS', m + x, h + 0.02, d + 0.045, 0.95, 0.24); for (let k = 0; k < Math.floor(h * 3.2); k++) for (const q of [-0.28, 0.28]) o(x + q, h - 0.42 - k * 0.26, d + 0.035, 0.44, 0.17, 0.01, k % 3 ? '#8d95a3' : '#a9b4c6'); solid(x - 0.6, x + 0.6, d - 0.1, d + 0.1, ...GROUND); }
    o(s * 5.75, 1.75, 0, 0.72, 3.5, 0.72, '#a9aeb1', 'satin'); for (const v of [1.2, 2.1]) o(s * 5.75, v, 0, 0.728, 0.02, 0.728, '#5e6367'); solid(s * 5.75 - 0.36, s * 5.75 + 0.36, -0.4, 0.4, ...GROUND);
  }
  o(0, 3.3, 0, 11, 0.42, 0.3, '#2f8f8c'); o(0, 3.08, 0, 11, 0.04, 0.34, '#dfe3e3'); // green strip over the opening
  // tower: tiled piers either side of the tall blue glass. The glass has no back, so from inside you look out.
  const T = 5 * 3.5 + 2.2, panes = [], pane = (x0, x1, v0, v1, d) => { const a = at(x0, v0, d), b = at(x1, v0, d), c = at(x1, v1, d), e = at(x0, v1, d); for (const p of [a, b, c, a, c, e]) panes.push(...p.toArray()); };
  for (const s of [-1, 1]) { // tiled pier, a narrow bay of panels beside it, and the white column that ends the bay
    const x = s * 3.55, n = s * 5.25; o(x, T / 2 + 2, 1.1, 2.3, T - 4, 2.2, '#e9ebec'); for (let y = 5; y < T; y += 1.1) o(x, y, 2.204, 2.3, 0.02, 0.01, '#a9aeb1');
    for (let f = 1; f < 5; f++) { const v = f * 3.5, c = (f + (s > 0 ? 1 : 0)) % 2; o(n, v + (f > 1 ? 0.81 : 0.57), 0.2, 1.15, f > 1 ? 1.62 : 1.15, 0.36, c ? '#d8a07a' : '#6a696d'); if (f > 1) o(n, v + 2.5, 0.06, 1.15, 1.72, 0.1, '#2c5f8a', 'glass'); } o(s * 6.2, 8.75, 0.5, 0.8, 17.5, 1, '#eceef0'); for (let y = 1.2; y < 17.5; y += 1.2) o(s * 6.2, y, 1.005, 0.8, 0.03, 0.02, '#a9adb1');
  }
  pane(-2.4, 2.4, 3.7, T - 0.9, 1.9); for (let k = 0; k < 10; k++) o(0, 4.6 + k * 1.5, 1.92, 4.8, 0.06, 0.06, '#a9cbe0'); for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) o(x, T / 2 + 1.4, 1.92, 0.05, T - 5, 0.05, '#a9cbe0');
  o(0, T - 0.5, 1.15, 9.5, 1.7, 2.4, '#eff1f1'); W.text([['MLR ', red], ['Institute of Technology', '#2a4f8f']], m, T - 0.5, 2.37, 8.8, 1.1, serif);
  pane(-m, -4.7, 4.66, 6.86, 0.08); pane(4.7, m, 4.66, 6.86, 0.08);
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3)); g.computeVertexNormals(); const mat = glassMat.clone(); mat.color.set('#2f6593'); mat.envMapIntensity = 1; const q = new THREE.Mesh(g, mat); if (g.attributes.normal.getX(0) * D.x + g.attributes.normal.getZ(0) * D.z < 0) mat.side = THREE.BackSide; scene.add(q); }

  // ==================== ground floor ====================
  const END = -11.6; // back of the rooms
  floor(-m, m, 0, -3.2, G, granite); ceiling(-m, m, 0, -3.2, 0);
  solid(-m, -5.7, -0.28, 1, ...GROUND); solid(5.7, m, -0.28, 1, ...GROUND);
  for (const s of [-1, 1]) { const x0 = s < 0 ? -m : 5.7, x1 = s < 0 ? -5.7 : m; span(x0, x1, 0.2, 1.24, 0, -0.24, '#c99a66', L0); span(x0, x1, 1.24, 1.3, 0.05, -0.3, '#1d1f21', L0); span(x0, x1, 3, 3.4, 0, -0.2, '#c99a66', L0); }
  for (let x = -m + 3.1; x < m; x += 3.1) { recess(x, -1.6, 1.7, 0.5, 0); lamp(x - 1.55, -1.6, L0); }
  // rooms with closed fronts
  const names = ['EXAMINATION CELL', 'STAFF ROOM', 'LABORATORY', 'STORE', 'ACCOUNTS', 'CLASSROOM'];
  { // AI research centre: brown mirror glass
    const a = -m + 0.4, b = -m + 9.2; span(a, b, G, 3.1, -3.15, -3.25, '#5d4334'); span(a, b, 3.1, 3.4, -3.12, -3.25, '#f1f0ea'); for (let i = 0; i <= 6; i++) put(a + ((b - a) * i) / 6, 1.7, -3.13, 0.05, 2.8, 0.05, '#2c211b'); for (const k of [0.6, 2.1, 3.6, 5.4, 7]) sheet([a + k, G, -3.14], [a + k + 0.34, G, -3.14], [a + k + 0.95, 3.1, -3.14], [a + k + 0.6, 3.1, -3.14], '#7a5a47');
    say('AIERC', a + 3.1, 2.55, -3.09, 2.6, 0.62, 'out', { fg: '#f08a24', weight: 800 }); say(['ARTIFICIAL INTELLIGENCE EXPLORATION', '& RESEARCH CENTRE', 'DEPARTMENT OF CSE (AI & ML)'], a + 3.1, 1.85, -3.09, 3.9, 0.66, 'out', { ph: 120 });
    put(a + 7.4, 1.4, -3.1, 1.7, 2.2, 0.05, '#a9bdbf'); put(a + 7.4, 1.4, -3.07, 0.03, 2.2, 0.02, '#40474a'); say(['MLRIT AI-BOTS', 'ROBOTICS'], a + 7.4, 1.75, -3.06, 1.1, 0.42, 'out', { fg: '#1f4f8f', ph: 90 }); put(a + 7.4, 0.31, -2.6, 1.6, 0.02, 0.8, '#3f7d43');
  }
  { // administrative office
    const a = -m + 9.2, b = -m + 16.4; partition(a, b, -3.2, G, 3.4); put(a + 3.6, 1.5, -3.16, 4.2, 2.3, 0.05, '#e8c98a'); for (let i = 0; i <= 4; i++) put(a + 1.5 + i * 1.05, 1.5, -3.12, 0.05, 2.3, 0.05, '#8f959a'); for (const v of [0.36, 2.64]) put(a + 3.6, v, -3.12, 4.25, 0.05, 0.05, '#8f959a');
    say(['WELCOME', 'ADMINISTRATIVE OFFICE'], a + 3.6, 1.75, -3.09, 2.9, 0.62, 'out', { fg: '#d9a514', ph: 120 }); put(a + 3.6, 2.98, -3.02, 3.4, 0.4, 0.1, '#b3201c'); say('ADMINISTRATIVE OFFICE', a + 3.6, 2.98, -2.965, 3.2, 0.32, 'out'); poster(a + 0.75, 1.9, -3.1, 0.9, 1.25, 'out', 'NOTICE', '#1f4f8f'); poster(a + 6.5, 1.9, -3.1, 0.9, 1.25, 'out', 'MLRIT', '#b3201c');
  }
  const plainFront = (x0, x1) => { partition(x0, x1, -3.2, G, 3.4); const n = Math.round((x1 - x0) / 3.1), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + w * (i + 0.5); if (i % 2 === 0) door(x, -3.2, G, { plate: names[(i >> 1) % 6] }); else if (i % 4 === 1) board(x, 1.95, -3.16, 2.5, 1.1, 'out', 3); else { put(x, 1.95, -3.17, 1.7, 1.2, 0.05, '#5a4433'); put(x, 1.95, -3.14, 1.56, 1.06, 0.03, '#aebfc4'); put(x, 1.95, -3.12, 0.04, 1.06, 0.03, '#5a4433'); } } };
  plainFront(-m + 16.4, -15); for (const k of [0.9, 1.5]) { put(-15.4 - k, 1.65, -3.12, 0.22, 0.3, 0.12, '#d8d2c0'); put(-15.4 - k, 1.7, -3.05, 0.08, 0.22, 0.05, '#26282b'); } // wall phones
  plainFront(24, m - 0.3);
  // R&D cell, east of the lobby
  {
    const a = -15, b = -5.52, yellow = '#e3b52a'; floor(a, b, -3.2, END, G, chequer); ceiling(a, b, -3.2, END, 0); for (const x of [-12.4, -8.1]) { recess(x, -7.4, 2, 5, 0); for (const d of [-4.7, -7.7, -10.7]) lamp(x, d, L0); fan(x + 2.1, -7, 3.4); }
    span(a, b, 2.65, 3.4, -3.15, -3.25, '#f1f0ea'); say('INTELLECTUAL PROPERTY FACILITATION CENTRE', -12.3, 3, -3.12, 4.6, 0.36, 'out', { bg: '#1f4f8f' }); say('RESEARCH & DEVELOPMENT CELL', -7.6, 3, -3.12, 3.7, 0.36, 'out', { bg: '#b3201c' });
    for (const [x0, x1] of [[a, -13.3], [-13.3, -11.5], [-11.5, -9.7], [-7.9, -6.7], [-6.7, b]]) { glass((x0 + x1) / 2, 1.48, -3.2, x1 - x0, 2.34); glass((x0 + x1) / 2, 1.5, -3.18, x1 - x0, 0.55, 0.01, '#ffffff'); for (const x of [x0, x1]) put(x, 1.48, -3.2, 0.07, 2.36, 0.08, yellow); for (const v of [0.34, 2.62]) put((x0 + x1) / 2, v, -3.2, x1 - x0, 0.07, 0.08, yellow); }
    glass(-9.66, 1.45, -4.05, 1.6, 2.25, 0.03, '#cfe0e0', Math.PI / 2); put(-9.64, 1.35, -4.75, 0.05, 0.5, 0.05, '#c3c9cc'); // open door leaf
    solid(a, -9.7, -3.25, -3.15, ...GROUND); solid(-7.9, b, -3.25, -3.15, ...GROUND);
    span(a, a + 0.06, G, 3.4, -3.25, END, '#f1f0ea'); span(b - 0.06, b, G, 3.4, -3.25, END, '#f1f0ea'); span(a, b, G, 3.4, END, END - 0.05, '#f1f0ea');
    for (const x of [-11.6]) { put(x, 1.85, -7.4, 0.42, 3.1, 0.42, yellow); solid(x - 0.21, x + 0.21, -7.61, -7.19, ...GROUND); }
    for (let i = 0; i < 6; i++) { const x = -14 + i * 1.45; pc(x, -11.25, 0); mesh(x, -10.45, Math.PI); } solid(a, b - 1, END, -10.95, ...GROUND); for (let i = 0; i < 4; i++) { const d = -5 - i * 1.3; pc(-14.55, d, Math.PI / 2); mesh(-13.75, d, -Math.PI / 2); } solid(a, -14.2, -10.95, -4.3, ...GROUND);
    for (let i = 0; i < 3; i++) rearWindow(-13.4 + i * 3.1, 2.1, END + 0.02, 1.7, 1.2, { blind: '#3f8a57' }); put(-7.4, 0.68, -8.6, 1.7, 0.76, 0.8, '#b98a58'); put(-7.4, 1.08, -8.6, 1.8, 0.04, 0.9, '#e6dcc8'); put(-7.7, 1.28, -8.7, 0.46, 0.3, 0.04, '#141517'); mesh(-7.4, -9.4); plastic(-7.2, -7.5, Math.PI); plastic(-8.1, -7.4, Math.PI); solid(-8.3, -6.5, -9.05, -8.15, ...GROUND);
    board(-5.62, 1.95, -6.2, 2.8, 1.2, 'east', 4, '#1f4f8f'); fire(-5.9, 1.5, -11.55); photo(-14.92, 2.4, -7, 1, 0.7, 'west', 1);
  }
  // director and principal's chamber, west of the lobby
  {
    const a = 5.52, b = 15; floor(a, b, -3.2, END, G, tile); ceiling(a, b, -3.2, END, 0); recess(10.2, -7.6, 5.4, 3.6, 0); put(10.2, 3.385, -7.6, 3.6, 0.03, 2.1, '#a8713d'); for (const x of [7.6, 12.8]) for (const d of [-4.7, -7.7, -10.7]) lamp(x, d, L0);
    span(a, 10.6, G, 3.4, -3.15, -3.25, '#a9adad'); for (let i = 1; i < 4; i++) put(a + i * 1.27, 1.85, -3.147, 0.012, 3.1, 0.01, '#85898a'); for (const v of [1.3, 2.35]) put(8.06, v, -3.147, 5.05, 0.012, 0.01, '#85898a'); // grey marble wall with photographs
    for (let i = 0; i < 6; i++) photo(6.4 + (i % 3) * 1.15, 2.5 - (i > 2 ? 0.95 : 0), -3.13, 0.98, 0.76, 'out', i); say(["DIRECTOR'S CHAMBER", "PRINCIPAL'S CHAMBER"], 9.85, 2.2, -3.13, 1.15, 0.5, 'out', { bg: '#2a2c2e', fg: '#e6c873', ph: 96 });
    span(12.3, b, G, 3.4, -3.15, -3.25, '#f1f0ea'); span(10.6, 12.3, 2.62, 3.4, -3.15, -3.25, '#f1f0ea'); for (const x of [10.6, 12.3]) put(x, 1.46, -3.2, 0.09, 2.34, 0.14, '#8a6238'); glass(10.66, 1.45, -3.65, 0.82, 2.25, 0.03, '#d9e4df', Math.PI / 2); glass(12.24, 1.45, -3.65, 0.82, 2.25, 0.03, '#d9e4df', Math.PI / 2); board(13.6, 1.95, -3.12, 2, 1.1, 'out', 2, '#b9791f');
    solid(a, 10.65, -3.25, -3.15, ...GROUND); solid(12.25, b, -3.25, -3.15, ...GROUND);
    span(a, a + 0.06, G, 3.4, -3.25, END, '#efe9dc'); span(b - 0.06, b, G, 3.4, -3.25, END, '#efe9dc'); span(a, b, G, 3.4, END, END - 0.05, '#efe9dc'); for (const x of [a, b]) solid(x - 0.06, x + 0.06, END, -3.25, -9, 2);
    sofa(6.15, -6.3, Math.PI / 2, 3); sofa(6.15, -9.3, Math.PI / 2, 3); sofa(14.4, -6.6, -Math.PI / 2, 3); solid(a, 6.65, -10.7, -5, ...GROUND); solid(13.9, b, -8, -5.2, ...GROUND); put(7.9, 0.62, -7.8, 0.7, 0.05, 1.7, '#3a2417'); for (const t of [-0.7, 0.7]) put(7.9, 0.45, -7.8 + t, 0.6, 0.3, 0.08, '#3a2417'); solid(7.5, 8.3, -8.7, -6.9, ...GROUND);
    put(11.6, 0.7, -10, 2.6, 0.8, 0.12, '#6b4226'); put(11.6, 1.08, -10.35, 2.8, 0.06, 0.95, '#7d5030'); for (const s of [-1, 1]) put(11.6 + s * 1.25, 0.68, -10.4, 0.1, 0.76, 0.8, '#6b4226'); put(12.3, 1.28, -10.4, 0.5, 0.32, 0.04, '#141517'); put(11, 1.17, -10.25, 0.4, 0.12, 0.28, '#d9d6cc'); mesh(11.6, -11.1); mesh(11, -9.2, Math.PI); mesh(12.2, -9.2, Math.PI); solid(10.2, 13, END, -9.9, ...GROUND);
    for (let i = 0; i < 5; i++) photo(a + 0.08, 2.45, -4.6 - i * 1.35, 1, 0.72, 'west', i + 1); for (let i = 0; i < 4; i++) photo(b - 0.08, 2.45, -5 - i * 1.4, 1, 0.72, 'east', i); rearWindow(8, 2.1, END + 0.02, 1.9, 1.2, { blind: '#b98a58' }); photo(11.6, 2.5, END + 0.03, 1.3, 0.9, 'out', 1);
  }
  // conference room, next along the corridor
  {
    const a = 15, b = 24; floor(a, b, -3.2, END, G, tile); ceiling(a, b, -3.2, END, 0); recess(19.5, -7.4, 5.6, 0.35, 0); for (const d of [-5.6, -9.2]) recess(19.5, d, 5.6, 0.35, 0); for (const x of [16.6, 19.5, 22.4]) for (const d of [-4.7, -7.7, -10.7]) lamp(x, d, L0);
    span(a, 22.1, G, 3.4, -3.15, -3.25, '#8a5a34'); span(23.7, b, G, 3.4, -3.15, -3.25, '#8a5a34'); span(22.1, 23.7, 2.62, 3.4, -3.15, -3.25, '#8a5a34'); for (let i = 0; i < 6; i++) { put(a + 0.65 + i * 1.18, 1.95, -3.14, 1.06, 2.9, 0.03, i % 2 ? '#a06c40' : '#96633a'); put(a + 0.65 + i * 1.18, 1.95, -3.262, 1.06, 2.9, 0.02, '#a06c40'); } say('CONFERENCE ROOM', 22.9, 2.95, -3.12, 1.7, 0.28, 'out', { bg: '#2a2c2e', fg: '#e6c873' }); put(23.66, 1.4, -4, 0.06, 2.2, 1.5, '#ece2cc');
    solid(a, 22.15, -3.25, -3.15, ...GROUND); solid(23.65, b, -3.25, -3.15, ...GROUND);
    span(a, a + 0.06, G, 3.4, -3.25, END, '#f1ece0'); span(b - 0.06, b, G, 3.4, -3.25, END, '#f1ece0'); span(a, b, G, 3.4, END, END - 0.05, '#f1ece0'); for (const x of [a, b]) solid(x - 0.06, x + 0.06, END, -3.25, -9, 2);
    { const oval = (i, k) => { const t = -Math.cos((i / 28) * Math.PI); return [19.3 + t * 2.9 * k, 1.3 * k * Math.sqrt(1 - t * t)]; }, skirt = (k, y0, y1, c) => { for (let i = 0; i < 28; i++) for (const s of [-1, 1]) { const [p, w] = oval(i, k), [q, z] = oval(i + 1, k); sheet([p, y0, -7.4 + s * w], [q, y0, -7.4 + s * z], [q, y1, -7.4 + s * z], [p, y1, -7.4 + s * w], c, L0); if (y1 > 1) sheet([p, y1, -7.4], [q, y1, -7.4], [q, y1, -7.4 + s * z], [p, y1, -7.4 + s * w], '#ecdfc4', L0); } }; skirt(1, 0.99, 1.07, '#d8c7a4'); skirt(0.8, G, 0.99, '#c9a878'); } // oval table
    for (let i = 0; i < 6; i++) { const x = 17.1 + i * 0.88; mesh(x, -5.65, Math.PI); mesh(x, -9.15); } mesh(15.95, -7.4, Math.PI / 2); mesh(22.6, -7.4, -Math.PI / 2); solid(16.6, 22, -8.75, -6.05, ...GROUND);
    for (let i = 0; i < 3; i++) { const x = 16.6 + i * 2.9; rearWindow(x, 2.2, END + 0.02, 1.4, 1.2, { blind: '#3f8a57' }); put(x + 1.45, 1.9, END + 0.14, 1.05, 2.3, 0.26, '#c8502c'); for (let k = 0; k < 4; k++) { put(x + 1.45, 1.1 + k * 0.52, END + 0.28, 0.95, 0.42, 0.02, '#5a2618'); for (let q = -1; q < 2; q++) { put(x + 1.45 + q * 0.27, 1.05 + k * 0.52, END + 0.31, 0.1, 0.22, 0.06, q ? '#d9b54a' : '#cfd4d6'); put(x + 1.45 + q * 0.27, 0.95 + k * 0.52, END + 0.31, 0.15, 0.05, 0.08, '#3a2417'); } } } solid(a, b, END, END + 0.35, ...GROUND);
    put(a + 0.1, 2.05, -7.4, 0.05, 1.5, 2.4, '#fbfbf8'); put(a + 0.11, 1.35, -10.4, 0.06, 2.1, 1, '#7d5030'); for (let i = 0; i < 3; i++) photo(b - 0.08, 2.2, -6 - i * 1.5, 1.1, 0.8, 'east', i + 2);
  }
  // lobby
  floor(-5.46, 5.46, -3.2, -12, G + 0.002, lattice); floor(-6.4, 6.4, 0.32, 0, G, granite); ceiling(-5.46, 5.46, -3.2, -6.5, 0); recess(0, -4.8, 6.4, 0.42, 0); for (const s of [-1, 1]) recess(s * 4.2, -4.85, 0.42, 2.6, 0); for (const x of [-3, 0, 3]) lamp(x, -4.2, L0);
  for (const s of [-1, 1]) {
    const x = s * 5.46, f = s < 0 ? 'west' : 'east'; put(x, 3.58, -7.6, 0.1, 6.56, 8.9, '#f1f0ea', 0, L0); put(x - s * 0.06, 0.42, -7.6, 0.03, 0.24, 8.9, '#2b2d2f'); put(x - s * 0.2, G + 0.006, -6.4, 0.3, 0.01, 6.4, '#c4c6c4'); solid(x - 0.06, x + 0.06, -3.2, -12.1);
    // help desk
    const k = s * 3.75, t = -6.7; put(k, 0.82, t, 2.3, 1.02, 0.06, '#f6f6f3'); put(k, 1.35, t - 0.3, 2.4, 0.05, 0.72, '#fbfbf8'); for (const q of [-1, 1]) put(k + q * 1.16, 0.82, t - 0.3, 0.06, 1.02, 0.66, '#9a6a3c'); put(k, 0.4, t + 0.035, 2.3, 0.14, 0.01, '#1f4f8f'); say('ADMISSIONS HELP DESK', k, 1, t + 0.04, 2.1, 0.3, 'out', { fg: '#1f4f8f' }); put(k + 0.45, 1.385, t - 0.28, 0.34, 0.02, 0.24, '#2a2c2e'); put(k + 0.45, 1.5, t - 0.17, 0.34, 0.22, 0.02, '#2a2c2e'); mesh(k - 0.3, t - 1.05); solid(k - 1.2, k + 1.2, t - 0.7, t + 0.05, ...GROUND);
    if (s < 0) { put(x + 0.07, 1.75, -4.95, 0.04, 2.1, 2.7, '#cfdcd7'); for (const v of [0.72, 2.8]) put(x + 0.1, v, -4.95, 0.06, 0.08, 2.76, '#a7b93c'); for (let i = 0; i < 4; i++) put(x + 0.1, 1.75, -3.6 - i * 0.9, 0.06, 2.1, 0.08, '#a7b93c'); say('HOSTEL ENQUIRY / ALLOTMENT', x + 0.13, 2.45, -4.95, 2.3, 0.34, f, { bg: '#1f8a4c' }); }
    else { put(x - 0.06, 1.95, -4.95, 0.04, 1.9, 2.9, '#b9692e'); say('ROLL OF HONOUR', x - 0.09, 2.72, -4.95, 2.2, 0.26, f, { fg: '#f4e3b8' }); for (let i = 0; i < 4; i++) poster(x - 0.09, 1.85, -3.85 - i * 0.72, 0.62, 1.2, f, 'TOPPERS', ['#c9762a', '#a8551e'][i % 2]); }
    fire(s * 4.95, 1.5, -9.4); span(Math.min(s * 1.95, x), Math.max(s * 1.95, x), G, 2, -9.5, -9.58, '#efeee8'); solid(Math.min(s * 1.95, x), Math.max(s * 1.95, x), -8.8, -12.1, -9, 1); if (s > 0) { put(3.9, 1.18, -9.48, 0.95, 1.7, 0.05, '#ece2cc'); put(4.25, 1.1, -9.44, 0.04, 0.14, 0.04, '#8f959a'); }
  }
  plastic(4.9, -3.75, -Math.PI / 2);

  // ==================== stairs ====================
  const steel = '#c9cfd2', nose = '#d9d7cf', tread = '#3b3e41';
  for (let i = 0; i < 13; i++) { const y = G + ((i + 1) * 1.8) / 13, d = -5.6 - i * 0.3; span(-1.9, 1.9, G, y, d, d - 0.3, tread, L0); span(-1.9, 1.9, y - 0.02, y + 0.004, d + 0.02, d - 0.03, nose, L0); }
  span(-5.46, 5.46, 1.95, 2.1, -9.5, -12, '#3b3e41', L0); span(-5.46, 5.46, 2.1, 2.106, -9.5, -9.56, nose, L0);
  for (const s of [-1, 1]) {
    const a = s * 1.95, b = s * 5.42, lo = Math.min(a, b), hi = Math.max(a, b);
    for (let i = 0; i < 10; i++) { const y = 2.1 + (i + 1) * 0.142, d = -9.5 + i * 0.3; span(lo, hi, y - 0.17, y, d, d + 0.3, tread, L0); span(lo, hi, y - 0.02, y + 0.004, d - 0.02, d + 0.03, nose, L0); }
    sheet([lo, 1.9, -9.5], [hi, 1.9, -9.5], [hi, 3.32, -6.5], [lo, 3.32, -6.5], '#f1f0ea', L0); sheet([a, 1.9, -9.5], [a, 3.32, -6.5], [a, 3.56, -6.5], [a, 2.14, -9.5], '#f1f0ea', L0); // white sloping underside and string
    const c = s * 1.92, rail = (p, q, posts) => { for (const h of [0.35, 0.65, 0.95]) bar([p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]], h > 0.9 ? 0.03 : 0.014, steel, L0); for (let i = 0; i <= posts; i++) { const t = i / posts, y = p[1] + (q[1] - p[1]) * t, x = p[0] + (q[0] - p[0]) * t, d = p[2] + (q[2] - p[2]) * t; bar([x, y, d], [x, y + 0.95, d], 0.02, steel, L0); } };
    rail([c, G + 0.1, -5.6], [c, 2.1, -9.45], 7); rail([c, 2.15, -9.45], [c, UP1, -6.5], 6); if (s > 0) rail([-1.92, UP1, -6.5], [1.92, UP1, -6.5], 5);
    solid(c - 0.04, c + 0.04, -5.6, -9.35, -9, 3.2); solid(c - 0.04, c + 0.04, -6.45, -9.35, 2.05, 99);
  }
  solid(-1.92, 1.92, -6.6, -6.5, ...UPPER); solid(-5.5, 5.5, -11.6, -11.9); span(-5.46, 5.46, G, 6.86, -11.62, -11.68, '#f1f0ea', L0); span(-5.46, 5.46, 3.3, 3.54, -6.5, -6.62, '#e2e0d8', L0);
  for (const x of [-3.3, 0, 3.3]) rearWindow(x, 4.5, -11.61, 1.7, 2.9); ceiling(-5.46, 5.46, -3.2, -12, 1); for (const s of [-1, 1]) recess(s * 4.6, -7.6, 0.4, 7.4, 1); for (const x of [-3, 0, 3]) for (const d of [-4.7, -7.7, -10.7]) lamp(x, d, L1);

  // ==================== first floor ====================
  floor(-m, m, 0, -3.2, UP1, dark); floor(-5.46, 5.46, -3.2, -6.5, UP1, chequer); ceiling(-m, m, 0, -3.2, 1);
  for (const d of [-0.5, -2.7]) put(0, 6.852, d, 2 * m, 0.012, 0.16, '#8fd23f'); for (let x = -m + 1.55; x < m; x += 3.1) lamp(x, -1.6, L1);
  span(-m, m, UP1, 4.62, 0, -0.14, '#eee6d4', L1); span(-m, m, 4.62, 4.67, 0.03, -0.2, '#1d1f21', L1); span(-m, m, 6.5, 6.86, 0, -0.14, '#f1f0ea', L1); span(-m, m, 5.86, 5.92, 0, -0.08, '#4a3324', L1); for (let x = -m + 0.03; x <= m; x += 1.55) put(x, 5.58, -0.04, 0.07, 1.86, 0.08, '#4a3324'); solid(-m, m, -0.22, 0.3, ...UPPER);
  const labs = [[5.5, 17, 'SR-106', 'CYBER SECURITY LAB'], [17, 28.5, 'SR-105', 'DATA SCIENCE LAB']];
  for (const [x0, x1, first] of [[-m, -5.46, 101], [28.5, m, 107]]) { partition(x0, x1, -3.2, UP1, 6.86, { dado: false }); solid(x0, x1, -3.4, -3.15, ...UPPER); const n = Math.round((x1 - x0) / 6.2), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + w * (i + 0.5); door(x - 1, -3.2, UP1, { double: true, leaf: '#8f979b', trim: '#e0b52c', plate: `SR-${first + i}`, plateBg: '#1f8a4c' }); put(x + 1.6, UP1 + 0.5, -3, 1.5, 0.9, 0.34, '#2f62ad'); for (const q of [0.28, 0.56]) put(x + 1.6, UP1 + q, -2.86, 1.4, 0.03, 0.1, '#173a6b'); if (i % 2) board(x + 1.6, UP1 + 1.75, -3.16, 1.9, 0.9, 'out', 3); else put(x + 1.6, UP1 + 1.9, -3.17, 1.6, 0.8, 0.04, '#aebfc4'); } }
  for (const [x, d, r] of [[-3.6, -3.4, 0], [3.6, -3.4, 1]]) { if (r) bar([x, UP1, d], [x, 6.86, d], 0.24, '#f3f2ec'); else put(x, 5.19, d, 0.46, 3.34, 0.46, '#f3f2ec'); solid(x - 0.23, x + 0.23, d - 0.23, d + 0.23, ...UPPER); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) poster(s * 5.39, UP1 + 1.75, -4 - i * 0.85, 0.68, 0.95, s < 0 ? 'west' : 'east', ['WORKSHOP', 'HACKATHON', 'SEMINAR'][i], ['#c9502e', '#2f6fb0', '#3d8b57'][(i + s + 3) % 3]);
  say('SRINIVASA RAMANUJAN BLOCK  |  FIRST FLOOR', 0, 6.62, -3.14, 5, 0.3, 'out', { bg: '#1f4f8f' }); span(-2.6, 2.6, 6.44, 6.86, -3.16, -3.24, '#f1f0ea', L1);
  for (const [a, b, code, name] of labs) {
    floor(a, b, -3.2, END, UP1, tile); ceiling(a, b, -3.2, END, 1); const g0 = a + 1.1, g1 = a + 2.7, y = UP1;
    for (let x = a + 2.9; x < b - 1.4; x += 2.8) { recess(x, -7.4, 1.5, 5.6, 1); for (const d of [-4.7, -7.7, -10.7]) lamp(x, d, L1); }
    partition(a, b, -3.2, y, 6.86, { dado: false, gap: [g0, g1], both: true }); solid(a, g0, -3.32, -3.18, ...UPPER); solid(g1, b, -3.32, -3.18, ...UPPER); for (const g of [g0, g1]) put(g, y + 1.17, -3.25, 0.1, 2.34, 0.2, '#1b1c1e'); put((g0 + g1) / 2, y + 2.34, -3.25, 1.7, 0.1, 0.2, '#1b1c1e'); for (const [q, t] of [[g0 + 0.04, 1], [g1 - 0.04, -1]]) { glass(q, y + 1.12, -3.66, 0.76, 2.2, 0.03, '#cfe0e0', Math.PI / 2); for (const v of [0.05, 2.2]) put(q, y + v, -3.66, 0.05, 0.07, 0.76, '#1b1c1e'); put(q, y + 1.12, -4.04, 0.05, 2.2, 0.05, '#1b1c1e'); }
    say(code, g1 + 0.65, y + 2.1, -3.17, 0.7, 0.3, 'out', { bg: '#1f8a4c' }); say(name, g1 + 0.65 + 1.6, y + 2.1, -3.17, 2.2, 0.3, 'out', { bg: '#1f8a4c' }); say('MLRIT RESEARCH CENTRE', b - 2.4, y + 1.9, -3.17, 2.6, 0.5, 'out', { bg: '#17603a', ph: 60 });
    span(a, a + 0.05, y, 6.86, -3.25, END, '#f1f0ea'); span(b - 0.05, b, y, 6.86, -3.25, END, '#f1f0ea'); span(a, b, y, 6.86, END, END - 0.05, '#f1f0ea'); solid(a - 0.05, a + 0.05, -3.2, END, ...UPPER); solid(b - 0.05, b + 0.05, -3.2, END, ...UPPER); solid(a, b, END, END - 0.3, ...UPPER);
    put(b - 0.1, y + 1.6, -7.4, 0.05, 1.2, 3.4, '#fdfdfb'); for (const v of [1, 2.2]) put(b - 0.12, y + v, -7.4, 0.06, 0.05, 3.5, '#a5abae'); put(b - 1.3, y + 0.38, -5.4, 1.2, 0.74, 0.6, '#b98a58'); put(b - 1.3, y + 0.77, -5.4, 1.3, 0.04, 0.7, '#e6dcc8'); solid(b - 2, b - 0.6, -5.8, -5, ...UPPER);
    for (let x = a + 1.7; x < b - 1; x += 2.9) rearWindow(x, y + 1.9, END + 0.02, 1.9, 1.3, { blind: '#3f8a57' });
    for (let r = 0; r < 3; r++) { const x = a + 3.6 + r * 2.4; for (let i = 0; i < 5; i++) { const d = -5.4 - i * 1.18; for (const s of [-1, 1]) { pc(x + s * 0.34, d, (s * Math.PI) / 2, y); mesh(x + s * 0.98, d + 0.05, (-s * Math.PI) / 2, y); } put(x, y + 1.02, d - 0.58, 1.3, 0.5, 0.03, i % 2 ? '#e3c83a' : '#7fb24a'); } put(x, y + 0.95, -7.76, 0.04, 0.62, 5.9, '#7fb24a'); solid(x - 0.72, x + 0.72, -10.75, -4.75, ...UPPER); } fan(a + 2.4, -7.2, 6.86); fan(b - 2.6, -8.6, 6.86);
  }
  // west ends of both corridors: glass doors towards the J.C. Bose block
  for (const [y, l] of [[G, L0], [UP1, L1]]) { put(m - 0.1, y + 1.6, -1.6, 0.12, 3.2, 3.2, '#e9e8e2', 0, l); put(m - 0.18, y + 1.12, -1.6, 0.05, 2.24, 1.9, '#3f4a4e', 0, l); for (const t of [-0.95, 0, 0.95]) put(m - 0.21, y + 1.12, -1.6 + t, 0.05, 2.24, 0.06, '#c9ced1', 0, l); solid(m - 0.2, m + 0.2, 0, -3.2, ...(l === L0 ? GROUND : UPPER)); } say('TO J.C. BOSE BLOCK', m - 0.22, 2.75, -1.6, 1.9, 0.26, 'east', { bg: '#1f4f8f' });
  // east ends: steps down to the covered passage, and a balcony above it
  for (const [k, h] of [[0.25, 0.24], [0.6, 0.19]]) W.put(-k, h / 2, -1.6, 0.36, h, 3.1, '#8d9190'); say('LIBRARY  |  AUDITORIUM', -m + 0.25, 3.12, -1.6, 2.2, 0.26, 'west', { bg: '#1f4f8f' });

  // ==================== link to the library ====================
  { // open balconies on every upper floor, over a covered passage from the front road to the back
    const u = -2.77, w = 5.46, white = '#eceae4', pink = '#b08d80', rail = (y, d) => { for (const h of [0.3, 0.55, 0.8, 1.05]) W.put(u, y + h, d, w, h > 1 ? 0.06 : 0.035, 0.05, '#6d757a'); for (let k = 0; k <= 6; k++) W.put(u - w / 2 + 0.05 + (k * (w - 0.1)) / 6, y + 0.52, d, 0.045, 1.05, 0.045, '#6d757a'); };
    for (const y of [3.52, 7.02, 10.52]) { W.put(u, y - 0.15, -5.75, w, 0.3, 11.7, white); W.put(u, y - 0.06, 0.13, w, 0.95, 0.12, '#f3ebe0'); rail(y, 0.06); W.put(u, y + 1.6, -3.55, w, 3.2, 0.14, '#cdb9a8'); W.put(u + 1.3, y + 1.08, -3.46, 1.5, 2.16, 0.06, '#4a3527'); W.put(u - 1.2, y + 1.75, -3.46, 1.5, 1.2, 0.05, '#3f4c52', 'glass'); W.put(u, y + 1.6, -11.45, w, 3.2, 0.14, '#e4d8c8'); for (const k of [-1.3, 1.3]) W.put(u + k, y + 1.8, -11.55, 1.5, 1.2, 0.08, '#4b5a63', 'glass'); }
    W.put(u, 14.35, -5.6, w + 0.1, 0.34, 12.2, white); W.put(u, 14.75, 0.35, w + 0.1, 0.5, 0.2, white); for (const [q, d] of [[-5.15, -0.15], [-5.3, -5.8], [-5.5, -11.3], [-0.3, -11.3]]) W.put(q, 7.1, d, 0.5, 14.2, 0.5, pink);
    W.put(-4.9, 1.2, -9.4, 1.1, 2.4, 0.1, '#3a2b22'); W.put(-0.75, 0.55, -10.2, 0.6, 1.1, 1.8, '#efeeea'); W.put(-0.75, 1.13, -10.2, 0.7, 0.05, 1.9, '#2b2d2f', 'gloss'); for (const d of [-2.5, -6, -9.5]) W.disc(u, 3.21, d, 0.16);
    const a = -m - 5.5, b = -m; solid(a, b, -0.12, 0.2, ...UPPER); solid(a, b, -3.62, -3.45, ...UPPER); solid(a - 0.2, a + 0.1, 0, -3.5, ...UPPER); solid(-m - 5.4, -m - 4.9, -0.4, 0.1, ...GROUND); solid(-m - 1.05, -m - 0.45, -11.1, -9.3, ...GROUND);
  }

  // ==================== build ====================
  const unit = new THREE.BoxGeometry(1, 1, 1), tube = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), dot = new THREE.CircleGeometry(0.12, 16).rotateX(Math.PI / 2), ind = (p) => look.indoor(p, frame), map = texture(page), M4 = new THREE.Matrix4();
  const mats = { box: ind({}), clear: ind({ transparent: true, opacity: 0.3, depthWrite: false }), bar: ind({}), tri: ind({ vertexColors: true, side: THREE.DoubleSide }), print: ind({ map, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), glow: new THREE.MeshBasicMaterial({ color: '#fffdf2', toneMapped: false }) };
  const floors = [L0, L1].map((l, i) => {
    const g = new THREE.Group(), add = (geo, mat) => { const q = new THREE.Mesh(geo, mat); g.add(q); return q; };
    for (const [k, geo] of [['box', unit], ['clear', unit], ['bar', tube]]) { const q = new THREE.InstancedMesh(geo, mats[k], l[k].length); l[k].forEach(([mt, c], j) => { q.setMatrixAt(j, mt); q.setColorAt(j, col.set(c)); }); q.computeBoundingSphere(); g.add(q); }
    if (l.tri.pos.length) { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(l.tri.pos, 3)); t.setAttribute('color', new THREE.Float32BufferAttribute(l.tri.col, 3)); add(t, mats.tri); }
    { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(l.prints.pos, 3)); t.setAttribute('uv', new THREE.Float32BufferAttribute(l.prints.uv, 2)); add(t, mats.print); }
    for (const mat of new Set(l.floors.map((f) => f[1]))) add(THREE.mergeGeometries(l.floors.filter((f) => f[1] === mat).map((f) => f[0])), mat);
    const q = new THREE.InstancedMesh(dot, mats.glow, l.glow.length); l.glow.forEach(([x, d], j) => q.setMatrixAt(j, M4.makeTranslation(at(x, TOP[i] - 0.012, d)))); q.computeBoundingSphere(); g.add(q);
    for (const w of i ? upstairs : downstairs) g.add(w); scene.add(g); return g;
  });
  const clamp = look.clamp;
  return {
    heightAt(p, f = 0) { // floor under p for someone whose feet are now at height f; null = not in this building
      const [u, d] = W.local(p), x = u - m, a = Math.abs(x);
      if (f > 2.6 && x > -m - 5.5 && x < -m && d < 0 && d > -3.4) return UP1; // balcony of the link to the library
      if (d > 0.34 || d < -12.5 || u < 0 || u > W.L) return u < 0 && u > -0.78 && d < 0 && d > -3.2 ? (u > -0.42 ? 0.2 : 0.1) : null;
      if (d > 0) return a < 6.4 ? G : null;
      if (a < 5.46 && d < -5.6) {
        if (d < -9.5) return f > 1 ? 2.1 : G; if (a < 1.92 && f < 2.6) return G + clamp((-5.6 - d) / 3.9) * 1.8;
        if (a >= 1.92 && d < -6.5) return f > 1.5 ? 2.1 + clamp((d + 9.5) / 3) * 1.42 : G;
      }
      return f > 2.6 ? UP1 : G;
    },
    update(camera, sky) {
      const [u, d] = W.local([camera.position.x, -camera.position.z]), near = u > -14 && u < W.L + 8 && d > -13 && d < 12, home = near && u > -6 && u < W.L && d < 1;
      look.adapt.value = home ? 1 : 0.28 + 0.72 * clamp((8 - Math.max(d, 1)) / 7) * (Math.abs(u - m) < 9 || d < 1 ? 1 : 0); floors[0].visible = !sky && d > -1e3 && Math.hypot(u - m, d) < 170; floors[1].visible = !sky && near;
    },
  };
}
