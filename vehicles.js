// Cars, buses, ambulance, auto-rickshaws, motorbikes and scooters, all in metres: x forward, y up, z to the vehicle's right.
// A body is one smooth skin stretched over side and plan curves. Glass, lamps, seams and lettering are painted in the same metres, so they always line up with the shape.
const Vehicles = ({ canvas, texture, relief }) => {
  const V3 = (a) => new THREE.Vector3(...a);
  const curve = (p) => { // smooth line through [x, y] points that never overshoots them
    const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
    return (x) => {
      if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
      let i = 0; while (x > p[i + 1][0]) i++;
      const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, a = t * t, b = a * t;
      return (2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1];
    };
  };

  // ---------- shapes ----------
  // top = roof line, belt = bottom of the windows, w = half width seen from above, sill = underside, tum = how far the cabin leans in
  const SHAPES = {
    hatch: { x0: -1.93, x1: 1.93, h: 1.52, w0: 0.86, r: 0.3, arch: 0.352, axles: [-1.2, 1.24], tum: 0.36, sill: 0.24,
      top: [[-1.93, 0.64], [-1.88, 0.98], [-1.72, 1.22], [-1.5, 1.4], [-1.1, 1.48], [-0.4, 1.51], [0.1, 1.48], [0.42, 1.39], [1.02, 1], [1.4, 0.93], [1.72, 0.8], [1.88, 0.64], [1.93, 0.54]],
      belt: [[-1.93, 0.6], [-1.85, 0.88], [-1.6, 0.97], [-0.9, 0.95], [0.2, 0.9], [1, 0.86], [1.6, 0.74], [1.88, 0.58], [1.93, 0.5]],
      w: [[-1.93, 0.66], [-1.86, 0.77], [-1.6, 0.83], [-0.8, 0.86], [0.8, 0.86], [1.5, 0.81], [1.8, 0.7], [1.93, 0.52]],
      doors: [0.86, -0.12, -0.98], glassEnd: -1.36, screen: [0.46, 1.03], rear: [1, 1.38], lamp: [0.63, 0.79], tail: [0.74, 1.03] },
    sedan: { x0: -2.15, x1: 2.15, h: 1.48, w0: 0.87, r: 0.31, arch: 0.362, axles: [-1.28, 1.35], tum: 0.4, sill: 0.23,
      top: [[-2.15, 0.66], [-2.1, 0.95], [-1.95, 1.03], [-1.55, 1.07], [-1.35, 1.12], [-0.85, 1.36], [-0.5, 1.44], [0, 1.47], [0.4, 1.42], [0.65, 1.33], [1.25, 1], [1.7, 0.91], [1.98, 0.78], [2.11, 0.62], [2.15, 0.52]],
      belt: [[-2.15, 0.6], [-2.08, 0.86], [-1.9, 0.95], [-1, 0.95], [0.3, 0.91], [1.2, 0.87], [1.8, 0.76], [2.1, 0.57], [2.15, 0.5]],
      w: [[-2.15, 0.66], [-2.05, 0.78], [-1.6, 0.85], [-0.8, 0.87], [0.9, 0.87], [1.6, 0.83], [2, 0.7], [2.15, 0.5]],
      doors: [1.02, 0, -0.92], glassEnd: -1.12, screen: [0.7, 1.26], rear: [1.125, 1.35], lamp: [0.62, 0.77], tail: [0.74, 0.96] },
    mpv: { x0: -2.25, x1: 2.25, h: 1.77, w0: 0.91, r: 0.335, arch: 0.395, axles: [-1.35, 1.4], tum: 0.27, sill: 0.27,
      top: [[-2.25, 0.75], [-2.21, 1.15], [-2.1, 1.45], [-1.95, 1.62], [-1.6, 1.7], [-0.6, 1.75], [0.2, 1.73], [0.6, 1.62], [1.3, 1.12], [1.75, 1.03], [2.05, 0.88], [2.2, 0.7], [2.25, 0.58]],
      belt: [[-2.25, 0.7], [-2.18, 1], [-1.9, 1.06], [0.2, 1.02], [1.3, 0.98], [1.9, 0.86], [2.2, 0.64], [2.25, 0.55]],
      w: [[-2.25, 0.72], [-2.15, 0.85], [-1.8, 0.9], [-0.8, 0.91], [1, 0.91], [1.7, 0.87], [2.1, 0.74], [2.25, 0.55]],
      doors: [1.05, 0.05, -0.95], glassEnd: -1.86, screen: [0.64, 1.31], rear: [1.14, 1.58], lamp: [0.72, 0.9], tail: [0.8, 1.32] },
    bus: { x0: -5.2, x1: 5.2, h: 3.16, w0: 1.25, r: 0.48, arch: 0.57, axles: [-2.3, 3.15], tum: 0.05, sill: 0.42, sides: 2, size: 2048, steel: true,
      top: [[-5.2, 2.8], [-5.12, 3], [-4.7, 3.13], [4.4, 3.14], [4.95, 3.04], [5.14, 2.88], [5.2, 2.72]], belt: [[-5.2, 1.55], [5.2, 1.5]],
      w: [[-5.2, 1.14], [-5.05, 1.24], [-4.6, 1.25], [4.6, 1.25], [5.05, 1.18], [5.2, 1.02]] },
    ambulance: { x0: -2.55, x1: 2.55, h: 2.5, w0: 0.97, r: 0.36, arch: 0.43, axles: [-1.6, 1.6], tum: 0.1, sill: 0.34, sides: 2, steel: true,
      top: [[-2.55, 2.1], [-2.5, 2.35], [-2.2, 2.47], [0.6, 2.49], [1.05, 2.38], [1.75, 1.5], [2.2, 1.28], [2.45, 1.05], [2.55, 0.85]], belt: [[-2.55, 1.28], [1.2, 1.25], [1.9, 1.16], [2.4, 0.92], [2.55, 0.74]],
      w: [[-2.55, 0.88], [-2.45, 0.96], [-2, 0.97], [1.3, 0.97], [2.1, 0.9], [2.45, 0.76], [2.55, 0.6]] },
    auto: { x0: -1.3, x1: 1.3, h: 1.72, w0: 0.65, r: 0.2, arch: 0.25, axles: [-0.85], tum: 0.1, sill: 0.24, nose: 1,
      top: [[-1.3, 1.15], [-1.26, 1.45], [-1.05, 1.64], [0.1, 1.7], [0.55, 1.66], [0.72, 1.52], [1, 0.98], [1.2, 0.86], [1.3, 0.66]], belt: [[-1.3, 0.9], [0.5, 0.92], [1.05, 0.82], [1.3, 0.6]],
      w: [[-1.3, 0.54], [-1.2, 0.63], [0, 0.65], [0.5, 0.6], [0.9, 0.42], [1.2, 0.25], [1.3, 0.14]] },
  };
  for (const S of Object.values(SHAPES)) {
    for (const k of ['top', 'belt', 'w']) S[k] = curve(S[k]);
    S.crown = (x) => { const h = S.top(x) - S.belt(x); return Math.min(0.11, h * 0.6); };
    S.rail = (x) => S.top(x) - S.crown(x); // where the side windows end and the roof begins
    S.railZ = (x) => S.w(x) * 0.93 - S.tum * (S.rail(x) - S.belt(x));
    S.xAt = (y, from, to) => { for (let i = 0; i <= 200; i++) { const x = from + ((to - from) * i) / 200; if (S.top(x) >= y) return x; } return to; };
  }
  const flank = curve([[0, 0.93], [0.2, 0.975], [0.5, 1], [0.76, 0.992], [0.92, 0.968], [1, 0.93]]);
  function section(S, x) { // right half of the slice at x, from the sill up and over to the middle of the roof: [z, y]
    const w = S.w(x), b = S.belt(x), y = S.rail(x), zr = S.railZ(x), c = S.crown(x); let low = S.sill + (S.nose && x > 0.55 ? Math.min(0.2, (x - 0.55) * 0.8) : 0);
    for (const a of S.axles) { const d = Math.abs(x - a); if (d <= S.arch) low = Math.max(low, S.r + Math.sqrt(S.arch ** 2 - d * d)); }
    low = Math.min(low, b - 0.03);
    const out = [[w * 0.78, low]];
    for (const f of [0, 0.2, 0.45, 0.7, 0.88, 1]) { const v = low + (b - low) * f; out.push([w * flank(Math.max(0, (v - S.sill) / (b - S.sill))), v]); }
    for (const f of [0.34, 0.68]) out.push([w * 0.93 + (zr - w * 0.93) * f, b + (y - b) * f]);
    for (const f of [1, 0.96, 0.88, 0.68, 0.34, 0]) out.push([zr * f, y + c - c * f ** 6]);
    return out;
  }
  function loft(S, sheet, fine) {
    const xs = new Set([S.x0, S.x1]), step = fine ? 0.13 : 0.5, K = fine ? 12 : 5;
    for (let x = S.x0 + step; x < S.x1 - step / 2; x += step) xs.add(x);
    for (const d of fine ? [0.012, 0.03, 0.06, 0.1, 0.17, 0.24] : [0.05, 0.16]) { xs.add(S.x0 + d); xs.add(S.x1 - d); }
    for (const a of S.axles) for (let k = 0; k <= K; k++) { xs.add(a + Math.cos((k / K) * Math.PI) * S.arch * 0.9999); if (!k || k === K) xs.add(a + Math.cos((k / K) * Math.PI) * (S.arch + 0.006)); }
    const pos = [], idx = [], rows = [...xs].sort((a, b) => a - b); let J;
    for (const x of rows) { const s = section(S, x), all = [...s, ...s.slice(0, -1).reverse().map(([z, y]) => [-z, y])]; J = all.length; for (const [z, y] of all) pos.push(x, y, z); }
    for (let i = 1; i < rows.length; i++) for (let j = 1; j < J; j++) { const a = (i - 1) * J + j - 1, b = i * J + j - 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    for (let j = 1; j < (J + 1) / 2; j++) { const e = (rows.length - 1) * J, k = J - 1 - j; idx.push(e + j - 1, e + k + 1, e + k, e + j - 1, e + k, e + j); idx.push(j - 1, k, k + 1, j - 1, j, k); } // nose and tail
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g = g.toNonIndexed();
    const p = g.attributes.position, uv = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      const strip = (i / 6 | 0) % (J - 1), lip = i < (rows.length - 1) * (J - 1) * 6 && (!strip || strip === J - 2); // folded edge under the sills and round the wheel arches
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
      const view = lip || n.y < -0.6 ? null : Math.abs(n.x) > 0.6 ? (n.x > 0 ? 'front' : 'back') : Math.abs(n.z) > 0.5 ? (n.z > 0 ? 'right' : 'left') : 'top';
      for (const q of [A, B, C]) uv.push(...(view ? sheet.uv(view, q) : sheet.swatch('black')));
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
  }

  // ---------- paint shop ----------
  // Two pictures per vehicle: the colour, and what it is made of (red = takes the body colour, green = roughness, blue = metal).
  const FINISH = { paint: 'rgb(255,70,45)', glass: 'rgb(0,14,140)', dull: 'rgb(0,175,0)', chrome: 'rgb(0,60,235)', lamp: 'rgb(0,24,60)', vinyl: 'rgb(0,120,0)' };
  const SWATCH = { paint: ['#fff', 'paint'], black: ['#17181a', 'dull'], chrome: ['#cdd2d5', 'chrome'], white: ['#eef2f5', 'lamp'], red: ['#a5181c', 'lamp'], amber: ['#df861b', 'lamp'], grey: ['#7c8184', 'chrome'], seat: ['#202124', 'vinyl'], glass: ['#2b3940', 'glass'], blue: ['#1d4fc4', 'lamp'], plate: ['#f3f2ea', 'dull'], tan: ['#8a6a48', 'vinyl'] };
  const poly = (pts, open) => { const p = new Path2D(); pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...q)); if (!open) p.closePath(); return p; };
  const rr = (x, y, w, h, r = 0.02) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
  const disc = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, 7); return p; };
  function makeSheet(S, art) {
    const size = S.size || 1024, W = (S.w0 || 0.1) * 2 + 0.1, H = (S.h || 0.1) + 0.05, n = S.sides || 1, s = S.x1 ? Math.min((size - 8) / (S.x1 - S.x0 + 0.04), (size - 14) / (H * (n + 1) + W / 2)) : 1;
    const left = 4 - (S.x0 || 0) * s, y1 = 4 + H * s, y2 = 4 + n * H * s, y3 = y2 + 3 + (W / 2) * s + 3 + H * s, fx = 4 + (W / 2) * s, bx = fx + W * s + 3;
    const view = { right: [left, y1, -1], left: n > 1 ? [4 + S.x1 * s, y2, -1] : [left, y1, -1], top: [left, y2 + 3, 1], front: [fx, y3, -1], back: [bx, y3, -1] };
    const X = S.x1 ? bx + (W / 2) * s + 5 : 4, Q = Math.min(size - X - 4, S.x1 ? H * s * 0.62 : 140), Y = S.x1 ? y3 - H * s : 4, names = Object.keys(SWATCH), cell = Math.min(24, (size - X - 4) / 4);
    const spot = (k) => { const i = names.indexOf(k); return [X + ((i % 4) + 0.5) * cell, Y + Q + 6 + (((i / 4) | 0) + 0.5) * cell]; };
    const color = canvas(size, size, () => {}), mask = canvas(size / 2, size / 2, () => {}), g = color.getContext('2d'), m = mask.getContext('2d');
    const to = (a, b, c, d) => { g.setTransform(a, 0, 0, b, c, d); m.setTransform(a / 2, 0, 0, b / 2, c / 2, d / 2); };
    const pen = {
      g, use(v) { const [ox, oy, f] = view[v]; to(s, f * s, ox, oy); },
      fill(p, c, f) { g.fillStyle = c; g.fill(p); if (f) { m.fillStyle = FINISH[f]; m.fill(p); } },
      line(p, c, w, f) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(p); if (f) { m.strokeStyle = FINISH[f]; m.lineWidth = w; m.lineJoin = m.lineCap = 'round'; m.stroke(p); } },
      text(t, x, y, h, c, { f = 'dull', font = '"Segoe UI", Arial, sans-serif', weight = 700, max = 9, flip = 1 } = {}) { for (const [k, col] of [[g, c], [m, FINISH[f]]]) { k.save(); k.translate(x, y); k.scale((h / 100) * flip, -h / 100); k.font = `${weight} 100px ${font}`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = col; k.fillText(t, 0, 0, (max / h) * 100); k.restore(); } },
      fade(x0, y0, x1, y1, ...stops) { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; },
    };
    to(1, 1, 0, 0); pen.fill(rr(0, 0, size, size, 0), '#fff', 'paint');
    if (art) art(pen, S);
    // wheel seen from the side
    to(1, 1, 0, 0); pen.fill(rr(X - 2, Y - 2, size - X + 2, Q + 4 + cell * 4, 0), '#17181a', 'dull'); to(Q / 2, Q / 2, X + Q / 2, Y + Q / 2);
    for (const r of [0.95, 0.9, 0.78]) pen.line(disc(0, 0, r), '#26282a', 0.015); pen.fill(disc(0, 0, 0.69), '#0f1011', 'dull');
    if (S.steel) {
      pen.fill(disc(0, 0, 0.64), pen.fade(-0.5, -0.5, 0.5, 0.5, '#c9ccce', '#8f9497'), 'chrome'); for (let k = 0; k < 8; k++) { const a = k * 0.785; pen.fill(disc(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.085), '#121314', 'dull'); }
      pen.fill(disc(0, 0, 0.27), '#6a6f72', 'chrome'); for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.3; pen.fill(disc(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.03), '#2a2c2e', 'dull'); } pen.fill(disc(0, 0, 0.12), '#3d4144', 'dull');
    } else {
      pen.fill(disc(0, 0, 0.42), '#3a3d40', 'chrome');
      for (let k = 0; k < 5; k++) { const a = k * 1.2566, at = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r]; for (const q of [-1, 1]) pen.fill(poly([at(0.1, q * 0.9), at(0.66, q * 0.36), at(0.66, q * 0.12), at(0.12, q * 0.12)]), pen.fade(-0.6, -0.6, 0.6, 0.6, '#e6e9eb', '#a9aeb1'), 'chrome'); }
      pen.fill(disc(0, 0, 0.17), '#c3c8cb', 'chrome'); pen.fill(disc(0, 0, 0.075), '#4a4e51', 'dull'); for (let k = 0; k < 5; k++) { const a = k * 1.2566 + 0.63; pen.fill(disc(Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0.02), '#2f3234', 'dull'); }
    }
    pen.line(disc(0, 0, 0.665), '#cfd4d6', 0.035, 'chrome');
    to(1, 1, 0, 0); for (const k of names) { const [x, y] = spot(k); pen.fill(rr(x - cell / 2, y - cell / 2, cell, cell, 0), SWATCH[k][0], SWATCH[k][1]); }
    const map = texture(color), rough = texture(mask); rough.colorSpace = THREE.NoColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: relief(mask, 0.1, 512), roughnessMap: rough, metalnessMap: rough, roughness: 1, metalness: 1, envMapIntensity: 1.05 });
    mat.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, texture2D(roughnessMap, vRoughnessMapUv).r);\n#endif'); };
    const uv = (x, y) => [x / size, 1 - y / size];
    return { mat, swatch: (k) => uv(...spot(k)), uv: (v, p) => { const [ox, oy, f] = view[v], a = v === 'front' ? -p.z : v === 'back' ? p.z : v === 'left' && n > 1 ? -p.x : p.x; return uv(ox + a * s, oy + f * s * (v === 'top' ? Math.abs(p.z) : p.y)); }, wheel: (x, y) => uv(X + Q / 2 + (x * Q) / 2, Y + Q / 2 - (y * Q) / 2) };
  }

  const sample = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, f(x)]; });
  function plate(p, x, y, w = 0.5, h = 0.115) { p.fill(rr(x - w / 2, y - h / 2, w, h, 0.012), '#f3f2ea', 'dull'); p.line(rr(x - w / 2, y - h / 2, w, h, 0.012), '#1a1b1c', 0.008); p.text('TG 00 MLR 0000', x, y, h * 0.62, '#17181a', { max: w * 0.88 }); }
  const lampAt = (p, pts, inner = true) => { p.fill(poly(pts), '#0e0f10', 'glass'); const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]), k = pts.map((q) => [c[0] + (q[0] - c[0]) * 0.86, c[1] + (q[1] - c[1]) * 0.8]); p.fill(poly(k), p.fade(c[0] - 0.15, c[1] - 0.06, c[0] + 0.12, c[1] + 0.07, '#aeb9c0', '#f6fafc', '#8f9ba3'), 'lamp'); if (inner) { p.fill(disc(c[0], c[1], 0.05), '#59646b', 'chrome'); p.fill(disc(c[0], c[1], 0.034), '#f8fbfd', 'lamp'); } };
  const tailAt = (p, pts) => { p.fill(poly(pts), '#5f0d10', 'lamp'); const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]), k = (f, d) => pts.map((q) => [c[0] + (q[0] - c[0]) * f, c[1] + d + (q[1] - c[1]) * f * 0.8]); p.fill(poly(k(0.84, 0)), '#b3161b', 'lamp'); p.fill(poly(k(0.5, -0.03)), '#e8e3df', 'lamp'); p.fill(poly(k(0.5, 0.05)), '#d9302f', 'lamp'); };
  const pane = (p, pts, y0, y1) => { p.fill(poly(pts), p.fade(0, y0, 0, y1, '#1d282d', '#2e3d44', '#46585f'), 'glass'); };

  const shieldFront = (S, a, b, inset) => { const l = sample(a, b, 14, (x) => S.railZ(x) - inset); return poly([...l.map(([x, z]) => [z, S.top(x)]), ...l.reverse().map(([x, z]) => [-z, S.top(x)])]); }; // the same windscreen as seen from ahead
  function carArt(p, S) {
    const seam = 'rgba(12,12,14,.8)', belt = S.belt, rail = S.rail, [dA, dB, dC] = S.doors, high = S.h > 1.6;
    p.use('right');
    p.fill(rr(S.x0, 0, S.x1 - S.x0, S.sill + 0.05, 0), '#1b1c1e', 'dull'); p.fill(rr(S.x0, 0.25, S.x1 - S.x0, 0.3, 0), p.fade(0, 0.25, 0, 0.55, 'rgba(96,82,62,.42)', 'rgba(96,82,62,0)')); // road dust
    for (const a of S.axles) p.line(disc(a, S.r, S.arch + 0.012), high ? '#1b1c1e' : 'rgba(10,10,12,.55)', high ? 0.075 : 0.028, high ? 'dull' : null);
    // windows
    const nose = S.screen[1], ends = sample(S.glassEnd, nose, 60, rail).filter(([x, y]) => y - 0.03 > belt(x) + 0.035), hi = ends.map(([x, y]) => [x, y - 0.026]), lo = sample(S.glassEnd - 0.1, hi[hi.length - 1][0] + 0.05, 40, (x) => belt(x) + 0.014).reverse();
    p.fill(poly([...hi, ...lo]), '#0b0c0d', 'glass'); p.line(poly(lo, true), '#c5cacd', 0.012, 'chrome');
    const cut = (a, b, slant = 0) => { const t = sample(a + slant, b, 24, (x) => rail(x) - 0.052).filter(([x, y]) => y > belt(x) + 0.07); if (t.length > 1) pane(p, [...t, ...sample(a, t[t.length - 1][0] + 0.03, 12, (x) => belt(x) + 0.035).reverse()], belt(a), rail(a)); };
    cut(dB + 0.045, nose); cut(dC + 0.04, dB - 0.045); if (dC - S.glassEnd > 0.2) cut(S.glassEnd + 0.03, dC - 0.03, 0.1);
    // doors, sculpted lines, handles, fuel flap
    const wheel = S.axles[0] + S.arch, foot = S.sill + 0.1;
    for (const l of [[[dA + 0.1, belt(dA)], [dA, 0.62], [dA - 0.05, foot], [dB, foot]], [[dB, belt(dB) + 0.02], [dB - 0.01, foot], [wheel + 0.1, foot]], [[wheel + 0.1, foot], [wheel - 0.02, S.r + 0.2], [wheel - 0.16, S.r + S.arch + 0.04], [dC, belt(dC)]]]) p.line(poly(l, true), seam, 0.011);
    p.line(poly(sample(S.x0 + 0.2, S.x1 - 0.55, 30, (x) => belt(x) - 0.115), true), 'rgba(0,0,0,.2)', 0.022); p.line(poly(sample(S.x0 + 0.2, S.x1 - 0.55, 30, (x) => belt(x) - 0.095), true), 'rgba(255,255,255,.55)', 0.014);
    p.line(poly([[dB + 0.7, 0.42], [dC + 0.5, 0.46]], true), 'rgba(0,0,0,.2)', 0.03);
    for (const x of [dB + 0.1, dC + 0.14]) { p.fill(rr(x - 0.02, belt(x) - 0.2, 0.2, 0.05, 0.02), 'rgba(0,0,0,.38)'); p.fill(rr(x - 0.01, belt(x) - 0.183, 0.18, 0.026, 0.012), '#d6dadc', 'chrome'); }
    p.line(rr(S.x0 + 0.42, 0.74, 0.17, 0.15, 0.03), seam, 0.007); p.fill(rr(dA + 0.13, belt(dA) - 0.16, 0.09, 0.035, 0.015), '#d98a22', 'lamp');
    lampAt(p, [[S.x1 - 0.42, S.lamp[1] - 0.015], [S.x1 - 0.12, S.lamp[1] - 0.06], [S.x1 - 0.02, S.lamp[0] + 0.02], [S.x1 - 0.2, S.lamp[0] + 0.03]], false);
    tailAt(p, [[S.x0, S.tail[1]], [S.x0 + 0.3, S.tail[1] - 0.03], [S.x0 + 0.16, S.tail[0] + 0.04], [S.x0, S.tail[0]]]);
    // front
    p.use('front'); const w = S.w0, [l0, l1] = S.lamp; p.fill(shieldFront(S, S.screen[0] - 0.03, S.screen[1] + 0.03, 0.02), '#0b0c0d', 'glass'); p.fill(shieldFront(S, S.screen[0] + 0.01, S.screen[1] - 0.03, 0.06), p.fade(0, S.top(S.screen[1]), 0, S.top(S.screen[0]), '#182126', '#2b3940', '#4d6068'), 'glass'); p.fill(rr(-w, 0, 2 * w, S.sill + 0.04, 0), '#1b1c1e', 'dull');
    p.fill(rr(-0.46, l0 - 0.02, 0.92, l1 - l0 + 0.02, 0.05), '#101112', 'dull'); for (let i = 0; i < 4; i++) p.fill(rr(-0.43, l0 + 0.005 + i * 0.036, 0.86, 0.012, 0.005), '#5b6063', 'chrome'); p.line(rr(-0.46, l0 - 0.02, 0.92, l1 - l0 + 0.02, 0.05), '#cfd4d6', 0.016, 'chrome');
    p.fill(disc(0, (l0 + l1) / 2, 0.062), '#d9dde0', 'chrome'); p.line(disc(0, (l0 + l1) / 2, 0.04), '#6a7074', 0.012, 'chrome');
    p.fill(poly([[-0.62, S.sill + 0.2], [0.62, S.sill + 0.2], [0.54, S.sill + 0.05], [-0.54, S.sill + 0.05]]), '#111213', 'dull'); for (let i = 0; i < 3; i++) p.line(poly([[-0.55, S.sill + 0.08 + i * 0.04], [0.55, S.sill + 0.08 + i * 0.04]], true), '#2c2f31', 0.008);
    for (const q of [-1, 1]) { lampAt(p, [[q * 0.44, l0], [q * 0.46, l1 - 0.03], [q * (w - 0.06), l1 + 0.01], [q * (w - 0.02), l0 + 0.05]]); p.fill(rr(q * 0.585 - 0.055, S.sill + 0.11, 0.11, 0.07, 0.03), '#101112', 'dull'); p.fill(disc(q * 0.585, S.sill + 0.145, 0.026), '#e8eef1', 'lamp'); }
    plate(p, 0, S.sill + 0.25);
    // tail
    p.use('back'); const [r0, r1] = S.rear, [t0, t1] = S.tail, hatch = S.xAt(r0, S.x0, 0) < S.x0 + 0.35;
    p.fill(rr(-w, 0, 2 * w, S.sill + 0.12, 0), '#1b1c1e', 'dull'); for (const q of [-1, 1]) { tailAt(p, [[q * (w - 0.02), t1], [q * (w - 0.28), t1 - 0.03], [q * (w - 0.3), t0 + 0.05], [q * (w - 0.02), t0]]); p.fill(rr(q * 0.62 - 0.07, S.sill + 0.16, 0.14, 0.03, 0.01), '#b01a1d', 'lamp'); }
    if (hatch) { p.fill(poly([[-w + 0.17, r0], [w - 0.17, r0], [w - 0.27, r1], [-w + 0.27, r1]]), '#0b0c0d', 'glass'); pane(p, [[-w + 0.21, r0 + 0.03], [w - 0.21, r0 + 0.03], [w - 0.3, r1 - 0.03], [-w + 0.3, r1 - 0.03]], r0, r1); p.line(poly([[0.05, r0 - 0.01], [-0.32, r0 + 0.1]], true), '#0a0a0b', 0.018, 'dull'); }
    p.line(poly([[-w + 0.3, t1 + 0.02], [-w + 0.31, t0], [-w + 0.36, S.sill + 0.3], [w - 0.36, S.sill + 0.3], [w - 0.31, t0], [w - 0.3, t1 + 0.02]], true), seam, 0.01);
    p.fill(rr(-0.34, t0 + 0.13, 0.68, 0.03, 0.01), '#d3d8da', 'chrome'); p.fill(disc(0, t0 + 0.2, 0.045), '#d9dde0', 'chrome'); plate(p, 0, t0 + 0.05);
    // bonnet, windscreens and roof from above
    p.use('top'); const [s0, s1] = S.screen, zr = (x) => S.railZ(x), shield = (a, b, inset) => poly([[a, 0], ...sample(a, b, 14, (x) => zr(x) - inset), [b, 0]]);
    p.fill(shield(s0 - 0.03, s1 + 0.03, 0.02), '#0b0c0d', 'glass'); p.fill(shield(s0 + 0.01, s1 - 0.03, 0.06), p.fade(s0, 0, s1, 0, '#4d6068', '#2b3940', '#182126'), 'glass'); p.fill(rr(s1 - 0.02, 0, 0.1, zr(s1) - 0.02, 0.01), '#141516', 'dull');
    for (const z of [0.1, 0.45]) p.line(poly([[s1 + 0.02, z + 0.08], [s1 - 0.09, z - 0.3]], true), '#08090a', 0.016, 'dull');
    const back = [S.xAt(r0, S.x0, 0), S.xAt(r1, S.x0, 0)]; p.fill(shield(back[0], back[1], 0.05), '#0b0c0d', 'glass'); p.fill(shield(back[0] + 0.02, back[1] - 0.03, 0.09), '#2b3940', 'glass');
    p.line(poly([[s1 + 0.09, 0], [s1 + 0.1, zr(s1) - 0.03], [S.x1 - 0.22, S.w(S.x1 - 0.22) - 0.16]], true), seam, 0.01); p.line(poly([[s1 + 0.15, 0.4], [S.x1 - 0.25, 0.3]], true), 'rgba(0,0,0,.12)', 0.03);
    if (high) p.line(poly([[-1.8, zr(-1) - 0.07], [0.25, zr(0) - 0.07]], true), 'rgba(20,20,22,.8)', 0.03, 'dull');
  }

  const BLUE = '#1f4794';
  function busArt(p, S) {
    const x0 = S.x0, L = S.x1 - S.x0;
    for (const side of ['right', 'left']) {
      p.use(side); const f = side === 'right' ? 1 : -1, X = (x) => x * f, box = (a, b, y0, y1, r) => rr(Math.min(X(a), X(b)), y0, Math.abs(b - a), y1 - y0, r);
      p.fill(rr(-6, 0, 12, 0.62, 0), '#26282b', 'dull'); p.fill(rr(-6, 0.6, 12, 0.16, 0), p.fade(0, 0.6, 0, 0.76, 'rgba(90,76,56,.6)', 'rgba(90,76,56,0)'));
      p.fill(rr(-6, 1.2, 12, 0.2, 0), BLUE, 'chrome'); p.fill(rr(-6, 1.12, 12, 0.04, 0), BLUE, 'chrome');
      for (const y of [0.98, 1.44, 2.72]) p.line(poly([[-6, y], [6, y]], true), 'rgba(0,0,0,.28)', 0.012);
      for (let x = x0 + 0.65; x < S.x1 - 0.4; x += 1.3) p.line(poly([[X(x), 0.62], [X(x), 1.5]], true), 'rgba(0,0,0,.28)', 0.012);
      for (let x = x0 + 0.2; x < S.x1; x += 0.13) p.fill(disc(X(x), 1.46, 0.008), 'rgba(0,0,0,.35)');
      // sliding windows behind guard rails
      for (let i = 0; i < 7; i++) { const a = -4.95 + i * 1.22, b = a + 1.12; if (side === 'left' && i === 7) continue;
        p.fill(box(a, b, 1.62, 2.62, 0.07), '#0c0d0e', 'dull'); for (const [c, d] of [[a + 0.04, (a + b) / 2 - 0.01], [(a + b) / 2 + 0.01, b - 0.04]]) { p.fill(box(c, d, 1.66, 2.58, 0.04), p.fade(0, 1.66, 0, 2.58, '#1c2529', '#30414a', '#4f646d'), 'glass'); p.line(box(c, d, 1.66, 2.58, 0.04), '#a9afb2', 0.022, 'chrome'); }
        p.fill(box(a + 0.12, a + 0.5, 1.68, 1.98, 0.08), 'rgba(40,60,110,.55)'); p.fill(box(b - 0.5, b - 0.12, 1.68, 1.98, 0.08), 'rgba(40,60,110,.55)'); // seat backs
      }
      for (const y of [1.76, 1.9, 2.04]) { p.line(poly([[X(-4.98), y - 0.012], [X(3.52), y - 0.012]], true), 'rgba(0,0,0,.6)', 0.02); p.line(poly([[X(-4.98), y], [X(3.52), y]], true), '#d5b13a', 0.022, 'chrome'); }
      if (side === 'left') { // folding passenger door ahead of the front wheel
        p.fill(box(3.86, 4.86, 0.5, 2.7, 0.05), '#101112', 'dull'); for (const a of [3.9, 4.38]) { p.fill(box(a, a + 0.44, 0.56, 2.64, 0.04), '#e5e5e0', 'paint'); p.fill(box(a + 0.05, a + 0.39, 1.45, 2.56, 0.05), '#2b3a42', 'glass'); p.fill(box(a + 0.05, a + 0.39, 0.72, 1.32, 0.05), '#2b3a42', 'glass'); } p.line(poly([[X(4.36), 1.2], [X(4.36), 1.9]], true), '#dfe3e5', 0.03, 'chrome');
      } else { p.fill(box(3.7, 4.72, 1.5, 2.62, 0.08), '#0c0d0e', 'dull'); p.fill(box(3.76, 4.66, 1.56, 2.56, 0.05), '#31434b', 'glass'); p.line(box(3.72, 4.7, 0.7, 2.64, 0.05), 'rgba(0,0,0,.55)', 0.014); p.fill(box(3.8, 3.98, 1.02, 1.06, 0.01), '#cfd4d6', 'chrome'); }
      p.text('MLR INSTITUTE OF TECHNOLOGY', X(-0.75), 1.3, 0.17, '#f7f5ea', { max: 5 }); p.text('COLLEGE BUS', X(0), 2.88, 0.2, BLUE, { weight: 800 });
      for (const a of S.axles) p.line(disc(X(a), S.r, S.arch + 0.02), '#1a1b1d', 0.05, 'dull');
      for (const x of [-4.4, -1.2, 1.6, 4.9]) p.fill(rr(X(x) - 0.05, 0.86, 0.1, 0.05, 0.01), '#e08a1c', 'lamp'); p.fill(box(0.3, 1.3, 0.64, 0.95, 0.02), 'rgba(0,0,0,.1)'); p.line(box(0.3, 1.3, 0.64, 0.95, 0.02), 'rgba(0,0,0,.4)', 0.01);
    }
    p.use('front'); p.fill(rr(-1.3, 0, 2.6, 0.72, 0), '#2a2c2f', 'dull'); p.fill(rr(-1.3, 1.2, 2.6, 0.2, 0), BLUE, 'chrome');
    p.fill(rr(-1.1, 1.48, 2.2, 1.16, 0.14), '#0b0c0d', 'glass'); for (const q of [-1, 1]) p.fill(rr(q > 0 ? 0.025 : -1.055, 1.54, 1.03, 1.04, 0.1), p.fade(0, 1.54, 0, 2.58, '#1f2a2f', '#364952', '#6d848e'), 'glass');
    p.fill(rr(-0.95, 2.68, 1.9, 0.26, 0.04), BLUE, 'dull'); p.text('COLLEGE BUS', 0, 2.81, 0.21, '#fff', { weight: 800 }); p.text('MLR INSTITUTE OF TECHNOLOGY', 0, 1.3, 0.13, '#f7f5ea', { max: 2 });
    p.fill(rr(-0.55, 0.8, 1.1, 0.32, 0.05), '#121314', 'dull'); for (let i = 0; i < 5; i++) p.fill(rr(-0.52, 0.83 + i * 0.058, 1.04, 0.02, 0.005), '#767b7e', 'chrome'); p.fill(disc(0, 0.96, 0.09), '#dadfe1', 'chrome');
    for (const q of [-1, 1]) { p.fill(disc(q * 0.84, 0.95, 0.155), '#c9ced1', 'chrome'); p.fill(disc(q * 0.84, 0.95, 0.125), '#eef3f6', 'lamp'); p.fill(disc(q * 0.84, 0.95, 0.05), '#fff', 'lamp'); p.fill(rr(q * 0.84 - 0.08, 0.72, 0.16, 0.06, 0.02), '#e08a1c', 'lamp'); p.line(poly([[q * 0.2, 1.5], [q * 0.75, 1.62]], true), '#08090a', 0.03, 'dull'); }
    plate(p, 0, 0.56, 0.62, 0.15);
    p.use('back'); p.fill(rr(-1.3, 0, 2.6, 0.7, 0), '#2a2c2f', 'dull'); p.fill(rr(-1.3, 1.2, 2.6, 0.2, 0), BLUE, 'chrome');
    p.fill(rr(-0.95, 1.62, 1.9, 0.92, 0.1), '#0b0c0d', 'glass'); p.fill(rr(-0.89, 1.68, 1.78, 0.8, 0.07), p.fade(0, 1.68, 0, 2.48, '#1f2a2f', '#364952', '#5b727c'), 'glass'); for (const y of [1.84, 2.0]) p.line(poly([[-0.95, y], [0.95, y]], true), '#d5b13a', 0.022, 'chrome');
    p.text('COLLEGE BUS', 0, 2.78, 0.24, BLUE, { weight: 800 }); p.text('MLR INSTITUTE OF TECHNOLOGY', 0, 1.3, 0.13, '#f7f5ea', { max: 2 }); p.line(rr(-0.6, 0.76, 1.2, 0.4, 0.03), 'rgba(0,0,0,.45)', 0.012);
    for (const q of [-1, 1]) for (const [y, c] of [[1.08, '#c01c20'], [0.94, '#e08a1c'], [0.8, '#ece9e4']]) p.fill(rr(q * 0.98 - 0.09, y - 0.055, 0.18, 0.11, 0.02), c, 'lamp'); plate(p, 0, 0.58, 0.62, 0.15);
    p.use('top'); p.fill(rr(x0, 0, L, 1.3, 0), '#f0eee6', 'dull'); for (let x = x0 + 0.5; x < S.x1 - 0.3; x += 0.62) p.line(poly([[x, 0], [x, 1.2]], true), 'rgba(0,0,0,.14)', 0.02);
  }

  function vanArt(p, S) { // ambulance
    const red = '#c9252b';
    for (const side of ['right', 'left']) {
      p.use(side); const f = side === 'right' ? 1 : -1, box = (a, b, y0, y1, r) => rr(Math.min(a * f, b * f), y0, Math.abs(b - a), y1 - y0, r);
      p.fill(rr(-3, 0, 6, 0.44, 0), '#1c1d1f', 'dull'); p.fill(rr(-3, 0.44, 6, 0.14, 0), p.fade(0, 0.44, 0, 0.58, 'rgba(96,82,62,.4)', 'rgba(96,82,62,0)'));
      p.fill(rr(-3, 0.98, 6, 0.17, 0), red, 'paint'); p.fill(rr(-3, 0.9, 6, 0.035, 0), red, 'paint');
      p.fill(poly([[0.62 * f, 2.2], [1.02 * f, 2.16], [1.62 * f, 1.42], [1.62 * f, 1.3], [0.62 * f, 1.3]]), '#0b0c0d', 'glass'); p.fill(poly([[0.67 * f, 2.14], [1 * f, 2.1], [1.54 * f, 1.4], [1.54 * f, 1.35], [0.67 * f, 1.35]]), '#2d3c43', 'glass');
      p.fill(box(-2.3, 0.42, 1.36, 2.2, 0.08), '#e8ecee', 'lamp'); p.line(box(-2.3, 0.42, 1.36, 2.2, 0.08), '#17181a', 0.03, 'dull'); p.text('AMBULANCE', -0.94 * f, 1.8, 0.34, red, { weight: 800, max: 2.4 });
      for (const l of [[[0.5, 2.3], [0.5, 0.5]], [[1.7, 1.3], [1.62, 0.95], [1.2, 0.7], [1.15, 0.5]], [[-0.95, 2.3], [-0.95, 0.5]]]) p.line(poly(l.map(([x, y]) => [x * f, y]), true), 'rgba(12,12,14,.7)', 0.012);
      p.fill(box(0.58, 0.78, 1.18, 1.215, 0.012), '#1a1b1d', 'dull'); p.fill(box(-0.9, -0.7, 1.18, 1.215, 0.012), '#1a1b1d', 'dull'); lampAt(p, [[2.12 * f, 0.98], [2.4 * f, 0.92], [2.52 * f, 0.74], [2.2 * f, 0.74]], false); p.text('24 x 7 EMERGENCY', 0.02 * f, 0.74, 0.13, '#23489c', { max: 1.7 });
    }
    p.use('front'); p.fill(shieldFront(S, 1.08, 1.76, 0.03), '#0b0c0d', 'glass'); p.fill(shieldFront(S, 1.13, 1.7, 0.08), p.fade(0, 1.5, 0, 2.35, '#1d282d', '#33454d', '#50656e'), 'glass'); p.fill(rr(-1.1, 0, 2.2, 0.6, 0), '#2a2c2f', 'dull'); p.fill(rr(-0.5, 0.66, 1, 0.2, 0.04), '#121314', 'dull'); for (let i = 0; i < 3; i++) p.fill(rr(-0.47, 0.69 + i * 0.055, 0.94, 0.02, 0.005), '#8b9093', 'chrome'); p.fill(disc(0, 0.76, 0.06), '#dadfe1', 'chrome'); for (const q of [-1, 1]) lampAt(p, [[q * 0.54, 0.68], [q * 0.54, 0.9], [q * 0.86, 0.96], [q * 0.9, 0.74]]); plate(p, 0, 0.5);
    p.text('AMBULANCE', 0, 1.02, 0.14, red, { weight: 800, max: 1.3, flip: -1 }); // mirrored, so it reads correctly in a car mirror
    p.use('back'); p.fill(rr(-1.1, 0, 2.2, 0.5, 0), '#2a2c2f', 'dull'); p.fill(rr(-1.1, 0.98, 2.2, 0.17, 0), red, 'paint'); for (const q of [-1, 1]) { p.fill(rr(q > 0 ? 0.05 : -0.75, 1.38, 0.7, 0.72, 0.06), '#2b3940', 'glass'); p.line(rr(q > 0 ? 0.05 : -0.75, 1.38, 0.7, 0.72, 0.06), '#101112', 0.03, 'dull'); tailAt(p, [[q * 0.92, 1.3], [q * 0.8, 1.3], [q * 0.8, 0.72], [q * 0.92, 0.72]]); } p.line(poly([[0, 2.3], [0, 0.5]], true), 'rgba(12,12,14,.7)', 0.014); p.text('AMBULANCE', 0, 2.24, 0.14, red, { weight: 800, max: 1.4 }); plate(p, 0, 0.64);
    p.use('top'); const z = (x) => S.railZ(x) - 0.03; p.fill(poly([[1.08, 0], ...sample(1.08, 1.76, 10, z), [1.76, 0]]), '#0b0c0d', 'glass'); p.fill(poly([[1.13, 0], ...sample(1.13, 1.7, 10, (x) => z(x) - 0.05), [1.7, 0]]), p.fade(1.1, 0, 1.7, 0, '#50656e', '#1d282d'), 'glass'); p.fill(rr(1.76, 0, 0.09, 0.75, 0.01), '#141516', 'dull'); p.text('AMBULANCE', 2, 0, 0.1, red, { max: 0.1 });
  }

  function autoArt(p, S) {
    p.use('right'); p.fill(rr(-1.4, 0.94, 2.8, 1, 0), '#17181a', 'vinyl'); p.fill(rr(-1.4, 0, 2.8, 0.3, 0), '#1c1d1f', 'dull'); p.fill(rr(-1.4, 0.72, 2.8, 0.05, 0), '#1e7a46', 'paint'); // black hood, yellow body, green stripe
    p.fill(poly([[-0.42, 1.5], [0.5, 1.5], [0.72, 1.42], [0.94, 0.95], [0.82, 0.4], [0.2, 0.34], [-0.36, 0.34], [-0.42, 0.5]]), '#0b0b0c', 'vinyl'); p.fill(rr(-0.42, 0.56, 0.4, 0.13, 0.04), '#5b4a3a', 'vinyl'); p.fill(rr(-0.42, 0.68, 0.14, 0.5, 0.05), '#4b3d30', 'vinyl'); p.fill(rr(0.24, 0.6, 0.3, 0.1, 0.04), '#2c2d30', 'vinyl'); p.line(poly([[0.18, 0.36], [0.18, 1.5]], true), '#caa23a', 0.03, 'chrome'); p.line(poly([[0.74, 0.95], [0.6, 1.02]], true), '#9aa0a3', 0.025, 'chrome');
    p.fill(rr(-1.08, 1.08, 0.42, 0.3, 0.06), '#2b3940', 'glass'); p.line(disc(-0.85, 0.2, 0.27), '#1b1c1e', 0.03, 'dull');
    p.use('front'); p.fill(rr(-0.7, 0, 1.4, 0.32, 0), '#1c1d1f', 'dull'); p.fill(disc(0, 0.7, 0.1), '#c9ced1', 'chrome'); p.fill(disc(0, 0.7, 0.08), '#f2f6f8', 'lamp'); for (const q of [-1, 1]) p.fill(disc(q * 0.17, 0.62, 0.035), '#e08a1c', 'lamp'); p.fill(rr(-0.44, 0.98, 0.88, 0.58, 0.06), '#0b0c0d', 'glass'); p.fill(rr(-0.4, 1.02, 0.8, 0.5, 0.05), '#33454d', 'glass');
    p.use('back'); p.fill(rr(-0.7, 0.94, 1.4, 1, 0), '#17181a', 'vinyl'); p.fill(rr(-0.3, 1.12, 0.6, 0.26, 0.05), '#2b3940', 'glass'); p.fill(rr(-0.7, 0, 1.4, 0.3, 0), '#1c1d1f', 'dull'); for (const q of [-1, 1]) p.fill(rr(q * 0.5 - 0.05, 0.6, 0.1, 0.16, 0.02), '#b3161b', 'lamp'); p.line(rr(-0.36, 0.42, 0.72, 0.4, 0.04), 'rgba(0,0,0,.5)', 0.012); plate(p, 0, 0.36, 0.4, 0.1);
    p.use('top'); p.fill(rr(-1.4, 0, 2.05, 1, 0), '#1a1b1d', 'vinyl'); for (const x of [-0.95, -0.5, 0, 0.45]) p.line(poly([[x, 0], [x, 0.7]], true), '#2f3134', 0.02); p.fill(poly([[0.66, 0], [0.66, 0.44], [1, 0.3], [1, 0]]), '#33454d', 'glass'); p.line(poly([[0.66, 0.46], [1, 0.32], [1, 0]], true), '#c9a23a', 0.03, 'chrome');
  }

  // ---------- parts ----------
  const merge = (l) => THREE.mergeGeometries(l.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));
  const tag = (sheet, g, k) => { const [u, v] = sheet.swatch(k), a = g.attributes.uv.array; for (let i = 0; i < a.length; i += 2) { a[i] = u; a[i + 1] = v; } return g; };
  const kit = (sheet, fine) => { // small parts in one flat colour each
    const put = (g, k, [x, y, z], [a, b, c] = [0, 0, 0], sc = [1, 1, 1]) => { g.scale(...sc); g.rotateX(a); g.rotateY(b); g.rotateZ(c); g.translate(x, y, z); return tag(sheet, g, k); };
    return {
      box: (k, at, size, rot) => put(new THREE.BoxGeometry(...size), k, at, rot),
      ball: (k, at, size, rot) => put(new THREE.SphereGeometry(1, fine ? 16 : 7, fine ? 11 : 5), k, at, rot, size),
      rod: (k, a, b, r, r2 = r) => { const p = V3(a), q = V3(b), g = new THREE.CylinderGeometry(r2, r, p.distanceTo(q), fine ? 8 : 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())); g.translate(...p.lerp(q, 0.5).toArray()); return tag(sheet, g, k); },
      tube: (k, pts, r) => tag(sheet, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V3)), fine ? 18 : 5, r, fine ? 7 : 3), k),
      ring: (k, at, R, r, arc = 6.2832, turn = 0, flat = 1) => put(new THREE.TorusGeometry(R, r, fine ? 8 : 4, fine ? Math.ceil(arc * 4.6) : Math.ceil(arc * 1.9), arc), k, at, [0, 0, turn], [1, 1, flat]),
    };
  };
  const WHEEL = [[0.5, -0.5], [0.9, -0.5], [1, -0.32], [1, 0.3], [0.975, 0.42], [0.88, 0.5], [0.73, 0.47], [0.67, 0.4], [0.6, 0.16], [0.24, 0.2], [0.18, 0.31], [0, 0.32]];
  function wheel(sheet, r, w, at, side, fine) { // tyre with a dished rim; side = 1 right, -1 left
    const g = new THREE.LatheGeometry(WHEEL.map(([a, b]) => new THREE.Vector2(a * r, b * w)), fine ? 26 : 10).toNonIndexed(), p = g.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) uv.push(...sheet.wheel((p.getX(i) / r) * 0.985, (p.getZ(i) / r) * 0.985));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.rotateX(Math.PI / 2); if (side < 0) g.rotateY(Math.PI); g.translate(...at); return g;
  }
  const fourWheels = (S, sheet, fine, w) => S.axles.flatMap((x) => [1, -1].map((s) => wheel(sheet, S.r, w, [x, S.r, s * (S.w(x) - w * 0.5 - 0.012)], s, fine)));
  const under = (S, k) => k.box('black', [(S.x0 + S.x1) / 2, S.sill + 0.24, 0], [S.x1 - S.x0 - 0.5, 0.5, (S.w0 - 0.24) * 2]);

  const car = (kind) => ({ sheet: () => makeSheet(SHAPES[kind], carArt), size: [SHAPES[kind].x1 * 2, SHAPES[kind].w0 * 2], near: 26, build(sheet, fine) {
    const S = SHAPES[kind], k = kit(sheet, fine), m = S.screen[1] - 0.17, y = S.belt(m) + 0.07, z = S.w(m), out = [loft(S, sheet, fine), ...fourWheels(S, sheet, fine, 0.2), under(S, k)];
    for (const s of [-1, 1]) { out.push(k.ball('paint', [m, y + 0.03, s * (z + 0.045)], [0.07, 0.062, 0.095])); if (fine) out.push(k.box('black', [m + 0.02, y - 0.02, s * z], [0.06, 0.03, 0.14]), k.ball('glass', [m - 0.03, y + 0.03, s * (z + 0.045)], [0.048, 0.05, 0.08]), k.box('amber', [m + 0.064, y + 0.03, s * (z + 0.07)], [0.02, 0.012, 0.06])); }
    if (fine) out.push(k.rod('black', [S.glassEnd + 0.3, S.top(S.glassEnd + 0.3) - 0.01, 0], [S.glassEnd + 0.12, S.top(S.glassEnd + 0.3) + 0.17, 0], 0.006), k.rod('chrome', [S.x0 + 0.2, S.sill, 0.5], [S.x0 - 0.02, S.sill, 0.5], 0.03));
    if (kind === 'mpv') for (const s of [-1, 1]) out.push(k.tube('chrome', [[-1.75, 1.66, s * 0.6], [-1.5, 1.755, s * 0.6], [-0.4, 1.79, s * 0.6], [0.2, 1.7, s * 0.6]], 0.016));
    return merge(out);
  } });
  const KINDS = {
    hatch: car('hatch'), sedan: car('sedan'), mpv: car('mpv'),
    bus: { sheet: () => makeSheet(SHAPES.bus, busArt), size: [10.4, 2.5], near: 45, build(sheet, fine) {
      const S = SHAPES.bus, k = kit(sheet, fine), out = [loft(S, sheet, fine), ...fourWheels(S, sheet, fine, 0.3), under(S, k), k.box('grey', [5.2, 0.52, 0], [0.14, 0.24, 2.12]), k.box('grey', [-5.2, 0.52, 0], [0.14, 0.24, 2.3])];
      for (const s of [-1, 1]) out.push(k.tube('black', [[4.95, 2.7, s * 1.12], [5.25, 2.72, s * 1.32], [5.3, 2.5, s * 1.38]], 0.022), k.box('black', [5.3, 2.28, s * 1.38], [0.07, 0.42, 0.24]), k.box('glass', [5.262, 2.28, s * 1.38], [0.012, 0.37, 0.2]));
      if (fine) { for (const x of [-2.6, 1.6]) out.push(k.box('grey', [x, 3.18, 0], [0.7, 0.1, 0.7])); for (const s of [-1, 1]) out.push(k.box('black', [S.axles[0] - 0.72, 0.42, s * 0.98], [0.03, 0.46, 0.42]), k.box('black', [S.axles[1] - 0.72, 0.42, s * 0.98], [0.03, 0.46, 0.42])); out.push(k.box('grey', [0.9, 0.5, 1.02], [0.9, 0.36, 0.34])); }
      return merge(out);
    } },
    ambulance: { sheet: () => makeSheet(SHAPES.ambulance, vanArt), size: [5.1, 1.94], near: 40, build(sheet, fine) {
      const S = SHAPES.ambulance, k = kit(sheet, fine), out = [loft(S, sheet, fine), ...fourWheels(S, sheet, fine, 0.23), under(S, k), k.box('black', [0.72, 2.52, 0], [0.34, 0.06, 1.3])];
      for (const s of [-1, 1]) out.push(k.box(s > 0 ? 'red' : 'blue', [0.72, 2.6, s * 0.36], [0.28, 0.14, 0.5]), k.box('black', [1.62, 1.55, s * 1.08], [0.1, 0.3, 0.18]), k.rod('black', [1.6, 1.36, s * 0.92], [1.62, 1.5, s * 1.06], 0.018)); out.push(k.box('white', [0.72, 2.6, 0], [0.26, 0.12, 0.2]));
      return merge(out);
    } },
    auto: { sheet: () => makeSheet(SHAPES.auto, autoArt), size: [2.7, 1.3], near: 26, build(sheet, fine) {
      const S = SHAPES.auto, k = kit(sheet, fine), out = [loft(S, sheet, fine), ...fourWheels(S, sheet, fine, 0.12), wheel(sheet, 0.2, 0.12, [1.03, 0.2, 0.03], 1, fine), k.ring('paint', [1.03, 0.2, 0], 0.27, 0.05, 2.5, 0.4, 1.5), k.box('black', [-0.2, 0.34, 0], [1.7, 0.18, 0.9])];
      for (const s of [-1, 1]) out.push(k.rod('black', [0.82, 1.1, s * 0.42], [0.86, 1.18, s * 0.6], 0.01), k.ball('black', [0.86, 1.22, s * 0.62], [0.03, 0.07, 0.05]), k.rod('black', [1.03, 0.22, s * 0.09], [0.96, 0.6, s * 0.09], 0.02));
      return merge(out);
    } },
    bike: { sheet: () => makeSheet({ size: 256 }), size: [2, 0.7], near: 14, build(sheet, fine) {
      const k = kit(sheet, fine), out = [];
      for (const x of [-0.63, 0.63]) { out.push(k.ring('black', [x, 0.3, 0], 0.255, 0.045), k.ring('chrome', [x, 0.3, 0], 0.212, 0.013, 6.2832, 0, 2), k.rod('grey', [x, 0.3, -0.06], [x, 0.3, 0.06], x < 0 ? 0.075 : 0.06)); for (let i = 0; i < (fine ? 5 : 3); i++) { const a = i * (fine ? 1.2566 : 2.094) + 0.3; out.push(k.rod('grey', [x, 0.3, 0], [x + Math.cos(a) * 0.21, 0.3 + Math.sin(a) * 0.21, 0], 0.016, 0.011)); } }
      out.push(k.ball('paint', [0.16, 0.84, 0], [0.28, 0.12, 0.135], [0, 0, 0.1]), k.ball('paint', [-0.42, 0.7, 0], [0.33, 0.1, 0.105], [0, 0, -0.14]), k.ball('seat', [-0.3, 0.83, 0], [0.4, 0.06, 0.13], [0, 0, -0.03]), k.ball('paint', [0.53, 0.9, 0], [0.11, 0.14, 0.13], [0, 0, 0.25]), k.ball('black', [0.6, 0.89, 0], [0.055, 0.1, 0.108], [0, 0, 0.25]), k.ball('white', [0.628, 0.885, 0], [0.04, 0.078, 0.086], [0, 0, 0.25]), k.ball('red', [-0.76, 0.76, 0], [0.04, 0.035, 0.07]));
      out.push(k.box('grey', [0.08, 0.38, 0], [0.32, 0.18, 0.2]), k.rod('grey', [0.14, 0.42, 0], [0.24, 0.68, 0], 0.075), k.rod('chrome', [0.02, 0.38, -0.13], [0.02, 0.38, 0.13], 0.1), k.tube('chrome', [[0.27, 0.6, 0.05], [0.34, 0.45, 0.1], [0.24, 0.23, 0.12], [-0.1, 0.22, 0.14]], 0.02), k.rod('chrome', [-0.1, 0.22, 0.14], [-0.78, 0.33, 0.15], 0.038, 0.045));
      out.push(k.ring('black', [0.63, 0.3, 0], 0.325, 0.03, 1.9, 0.75, 2), k.ring('black', [-0.63, 0.3, 0], 0.335, 0.03, 1.9, 1, 2.2), k.tube('black', [[0.4, 0.78, 0], [0.1, 0.72, 0], [-0.4, 0.66, 0], [-0.7, 0.72, 0]], 0.022), k.tube('black', [[0.42, 0.8, 0], [0.32, 0.4, 0], [0.1, 0.27, 0], [-0.25, 0.32, 0]], 0.02));
      for (const s of [-1, 1]) { out.push(k.rod('chrome', [0.64, 0.3, s * 0.075], [0.42, 0.96, s * 0.075], 0.018), k.rod('chrome', [-0.6, 0.32, s * 0.11], [-0.42, 0.68, s * 0.11], 0.026), k.tube('black', [[0.42, 0.98, 0], [0.38, 1.02, s * 0.16], [0.3, 1.02, s * 0.36]], 0.012), k.rod('black', [0.33, 1.02, s * 0.27], [0.29, 1.02, s * 0.39], 0.02)); if (fine) out.push(k.rod('black', [0.34, 1.02, s * 0.22], [0.36, 1.2, s * 0.3], 0.006), k.ball('black', [0.36, 1.22, s * 0.31], [0.02, 0.04, 0.06]), k.ball('amber', [0.52, 0.82, s * 0.17], [0.03, 0.025, 0.03]), k.ball('amber', [-0.7, 0.7, s * 0.14], [0.03, 0.025, 0.03]), k.rod('black', [0, 0.28, s * 0.1], [0, 0.28, s * 0.27], 0.014)); }
      if (fine) out.push(k.box('black', [-0.32, 0.36, -0.12], [0.62, 0.09, 0.03]), k.box('plate', [-0.86, 0.58, 0], [0.01, 0.12, 0.2], [0, 0, 0.25]), k.rod('black', [-0.05, 0.28, -0.1], [-0.16, 0, -0.24], 0.012));
      return merge(out);
    } },
    scooter: { sheet: () => makeSheet({ size: 256 }), size: [1.8, 0.7], near: 14, build(sheet, fine) {
      const k = kit(sheet, fine), out = [];
      for (const x of [-0.58, 0.62]) out.push(k.ring('black', [x, 0.215, 0], 0.17, 0.047), k.rod('grey', [x, 0.215, -0.045], [x, 0.215, 0.045], 0.13), k.rod('black', [x, 0.215, -0.05], [x, 0.215, 0.05], 0.045));
      out.push(k.ball('paint', [0.47, 0.62, 0], [0.085, 0.37, 0.21], [0, 0, 0.26]), k.ball('black', [0.4, 0.58, 0], [0.06, 0.3, 0.18], [0, 0, 0.26]), k.ball('paint', [0.63, 0.4, 0], [0.2, 0.1, 0.085], [0, 0, -0.1]), k.box('black', [0.14, 0.27, 0], [0.5, 0.06, 0.3]), k.ball('paint', [-0.4, 0.53, 0], [0.45, 0.22, 0.175], [0, 0, -0.13]), k.ball('seat', [-0.32, 0.76, 0], [0.4, 0.07, 0.14], [0, 0, -0.05]), k.box('black', [-0.35, 0.32, 0], [0.5, 0.2, 0.2]));
      out.push(k.ball('paint', [0.39, 1, 0], [0.1, 0.08, 0.16]), k.ball('black', [0.455, 1, 0], [0.045, 0.062, 0.115]), k.ball('white', [0.476, 1, 0], [0.034, 0.048, 0.09]), k.ball('black', [0.55, 0.66, 0], [0.03, 0.2, 0.05], [0, 0, 0.26]), k.box('chrome', [0.56, 0.78, 0], [0.03, 0.025, 0.12], [0, 0, 0.26]), k.ball('red', [-0.82, 0.62, 0], [0.04, 0.045, 0.09]), k.rod('black', [0.38, 0.95, 0], [0.6, 0.25, 0], 0.025), k.rod('chrome', [-0.25, 0.24, 0.13], [-0.78, 0.27, 0.15], 0.045, 0.05), k.ring('black', [-0.58, 0.215, 0], 0.25, 0.025, 1.6, 1.4, 2.4));
      for (const s of [-1, 1]) { out.push(k.tube('black', [[0.37, 1.02, s * 0.1], [0.33, 1.04, s * 0.2], [0.27, 1.03, s * 0.35]], 0.016)); if (fine) out.push(k.rod('black', [0.34, 1.04, s * 0.2], [0.34, 1.22, s * 0.28], 0.006), k.ball('black', [0.34, 1.24, s * 0.29], [0.02, 0.045, 0.055]), k.ball('amber', [0.55, 0.72, s * 0.15], [0.03, 0.04, 0.03]), k.ball('chrome', [-0.4, 0.5, s * 0.165], [0.25, 0.012, 0.015], [0, 0, -0.13])); }
      if (fine) out.push(k.box('plate', [-0.86, 0.45, 0], [0.01, 0.12, 0.2], [0, 0, 0.2]), k.tube('chrome', [[-0.62, 0.78, 0.13], [-0.8, 0.8, 0.1], [-0.84, 0.8, 0], [-0.8, 0.8, -0.1], [-0.62, 0.78, -0.13]], 0.012), k.rod('black', [-0.2, 0.24, -0.08], [-0.26, 0, -0.2], 0.014));
      return merge(out);
    } },
  };

  const blot = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: texture(canvas(128, 128, (g) => { const f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, 'rgba(12,11,10,.78)'); f.addColorStop(0.62, 'rgba(12,11,10,.62)'); f.addColorStop(1, 'rgba(12,11,10,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); })) });
  // list: [east, north, heading in radians, colour, lean]. Returns a set for forest() in materials.js, which picks the detailed or the plain shape for every vehicle, or skips it when it is out of view.
  function fleet(scene, kind, list) {
    const K = KINDS[kind], sheet = K.sheet(), M = new THREE.Matrix4(), R = new THREE.Matrix4(), c = new THREE.Color(), [len, wide] = K.size, set = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, list.length); scene.add(m); return m; };
    const under = set(new THREE.PlaneGeometry(len * 1.14, wide * 1.5).rotateX(-Math.PI / 2), blot); under.renderOrder = 1; // soft dark patch where the body keeps the light off the ground
    const [a, b] = [true, false].map((fine) => { const m = set(K.build(sheet, fine), sheet.mat); m.receiveShadow = true; m.castShadow = fine; m.frustumCulled = false; return m; });
    list.forEach(([e, n, r, col, lean = 0], i) => { under.setMatrixAt(i, M.makeRotationY(r).setPosition(e, 0.185, -n)); M.multiply(R.makeRotationX(lean)).setPosition(e, 0.15, -n); for (const m of [a, b]) { m.setMatrixAt(i, M); m.setColorAt(i, c.set(col)); } });
    return { list, a, b, under, m: a.instanceMatrix.array.slice(), c: a.instanceColor.array.slice(), near: K.near };
  }
  return { fleet, size: (k) => KINDS[k].size };
};
