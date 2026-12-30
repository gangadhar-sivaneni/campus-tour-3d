// Sculpts the student and writes person.js. Run it again only after changing a shape here: node make-person.js
// Every part is a smooth solid (a distance function), turned into a mesh whose corners are then pulled exactly onto the surface.
// Metres, x = the person's right, y = up, f = forward. Arms are held 38 degrees out while sculpting, so sleeves do not grow into the chest.
const fs = require('fs');
const { hypot, sin, cos, max, min, abs, atan2, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, f, cx, cy, cf, rx, ry, rf) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (f - cf) / rf, l = hypot(a, b, c), g = hypot(a / rx, b / ry, c / rf); return g ? (l * (l - 1)) / g : -min(rx, ry, rf); };
const cone = (x, y, f, a, b, ra, rb) => { const dx = b[0] - a[0], dy = b[1] - a[1], df = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (f - a[2]) * df) / (dx * dx + dy * dy + df * df), 0, 1); return hypot(x - a[0] - dx * t, y - a[1] - dy * t, f - a[2] - df * t) - mix(ra, rb, t); };
const line = (x, y, f, pts) => { let d = 9; for (let i = 1; i < pts.length; i++) d = min(d, cone(x, y, f, pts[i - 1], pts[i], 0, 0)); return d; };
const rbox = (x, y, f, cx, cy, cf, hx, hy, hf, r) => { const a = abs(x - cx) - hx + r, b = abs(y - cy) - hy + r, c = abs(f - cf) - hf + r; return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r; };
const hash = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = step(0, 1, x - i), v = step(0, 1, y - j), w = step(0, 1, z - k); let s = 0; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) s += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); return s * 2 - 1; };
// a body as ovals at given heights: [y, half width, half depth, forward, sideways], joined by smooth curves
const curve = (rows, y) => { if (y <= rows[0][0]) return rows[0]; const n = rows.length; if (y >= rows[n - 1][0]) return rows[n - 1]; let i = 1; while (rows[i][0] < y) i++; const a = rows[i - 1], b = rows[i], h = b[0] - a[0], t = (y - a[0]) / h, p = rows[i - 2] || a, q = rows[i + 1] || b; return a.map((v, k) => { if (!k) return y; const m0 = i > 1 ? ((b[k] - p[k]) / (b[0] - p[0])) * h : b[k] - v, m1 = i < n - 1 ? ((q[k] - v) / (q[0] - a[0])) * h : b[k] - v, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1; }); };
const oval = (rows, x, y, f, sq = 2) => { const r = curve(rows, y), a = abs(x - (r[4] || 0)) / r[1], b = abs(f - (r[3] || 0)) / r[2]; return ((a ** sq + b ** sq) ** (1 / sq) - 1) * min(r[1], r[2]); };

const HEAD = 1.492, SH = [0.182, 1.398], OUT = (38 * PI) / 180; // the same joints as in people.js
// arm frame: o = away from the body, a = down the arm, f = forward
const toArm = (x, y) => { const X = x - SH[0], Y = y - SH[1]; return [X * cos(OUT) + Y * sin(OUT), X * sin(OUT) - Y * cos(OUT)]; }, fromArm = (o, a) => [SH[0] + o * cos(OUT) + a * sin(OUT), SH[1] + o * sin(OUT) - a * cos(OUT)];

// ---------- shirt ----------
const TORSO = [[0.84, 0.187, 0.14, -0.014], [0.93, 0.185, 0.139, -0.014], [1, 0.172, 0.124, -0.004], [1.08, 0.163, 0.115, 0.003], [1.18, 0.168, 0.12, 0.007], [1.28, 0.181, 0.127, 0.009], [1.35, 0.183, 0.12, 0.004], [1.39, 0.166, 0.106, -0.001], [1.425, 0.14, 0.092, -0.007], [1.46, 0.1, 0.077, -0.012], [1.5, 0.071, 0.066, -0.012], [1.54, 0.06, 0.06, -0.012]];
function shirtBody(x, y, f, folds = true) {
  const s = abs(x); let d = oval(TORSO, s, y, f, 2.25); d = smin(d, ell(s, y, f, 0.075, 1.305, 0.085, 0.075, 0.06, 0.045), 0.05); d = smin(d, ell(s, y, f, 0.08, 1.34, -0.07, 0.075, 0.08, 0.045), 0.05); // chest, shoulder blades
  const [o, a] = toArm(s, y), fall = 1 + 0.06 * step(0.05, 0.22, a); const sl = (hypot((o + 0.002) / 1, f / 1.08) - 0.056 * fall + 0.02 * step(0.1, -0.02, a)); d = smin(d, smax(smax(sl, -a - 0.03, 0.05), a - 0.232, 0.013), 0.05);
  if (folds) {
    const n = noise(x * 9 + 3, y * 7, f * 9), w = step(0.88, 0.98, y) * step(1.2, 1.06, y), pit = hypot(s - 0.17, (y - 1.31) * 0.9), ang = atan2(y - 1.31, s - 0.17);
    d += 0.0042 * w * sin(y * 74 + 7 * n + s * 22) * (0.55 + 0.45 * noise(x * 6, y * 5 + 9, f * 6)); // where cloth gathers at the waist
    d += 0.0036 * sin(ang * 11 + 3 * n) * Math.exp(-(((pit - 0.075) / 0.05) ** 2)) * step(0.24, 0.16, s); d += 0.0026 * step(0.2, 0.25, s) * sin(a * 62 + 4 * n + f * 26) * step(0.02, 0.1, a);
    d += 0.0032 * noise(x * 13 + 7, y * 6, f * 13) * step(1.45, 1.36, y); if (f > 0 && y < 1.49) d -= 0.0022 * step(0.0195, 0.0165, s); // the front strip with the buttons
    if (f < 0) d += 0.003 * step(1.32, 1.1, y) * sin(x * 60 + 3 * n) * step(0.16, 0.1, s);
  }
  return d;
}
const hem = (x, f) => 0.862 + 0.022 * step(0.1, 0.18, abs(x)); // shirt tail, higher at the sides
const shirt = (x, y, f) => { let d = smax(smax(shirtBody(x, y, f), hem(x, f) - y, 0.014), y - 1.497, 0.008); return smax(d, -cone(x, y, f, [0, 1.425, 0.05], [0, 1.6, 0], 0.03, 0.06) * 0.9, 0.012); };
function collar(x, y, f) { // a folded shirt collar with two points and the top button open
  const s = abs(x), F = f + 0.008, tilt = y - 0.24 * F, r = hypot(s * 1.0, F * 0.98), stand = smax(abs(r - 0.0635) - 0.0045, abs(tilt - 1.496) - 0.018, 0.005);
  const t = (1.516 - tilt) / 0.05, w = 0.0665 + 0.021 * clamp(t, -0.2, 1.4), len = 0.036 + 0.026 * step(0.02, 0.07, F) * step(0.075, 0.03, s), fold = smax(smax(abs(r - w - 0.002) - 0.0045, 1.516 - len - tilt, 0.005), tilt - 1.519, 0.005); const gap = 0.006 + max(0, 1.52 - y) * 0.42 - s; return smax(min(stand, fold), f > 0 ? gap : -1, 0.005);
}

// ---------- trousers ----------
const LEG = [[0.06, 0.061, 0.07, -0.012, 0.099], [0.16, 0.057, 0.066, -0.014, 0.098], [0.3, 0.06, 0.068, -0.014, 0.097], [0.4, 0.062, 0.069, -0.006, 0.096], [0.5, 0.064, 0.07, 0.004, 0.095], [0.62, 0.072, 0.08, 0.004, 0.093], [0.76, 0.081, 0.092, 0, 0.09], [0.86, 0.084, 0.1, -0.004, 0.086], [0.95, 0.08, 0.1, -0.004, 0.08]];
const SEAT = [[0.8, 0.13, 0.09, -0.01], [0.86, 0.168, 0.113, -0.01], [0.91, 0.166, 0.112, -0.008], [0.95, 0.15, 0.1, -0.004], [1.03, 0.14, 0.09, 0]];
function trousers(x, y, f) {
  const s = abs(x), n = noise(x * 11, y * 8 + 4, f * 11), side = x < 0 ? 5 : 0, m = noise(x * 7 + side, y * 4, f * 7), ang = atan2(f, s - 0.095); let d = max(oval(LEG, s, y, f, 2.1), y - 0.93), p = max(oval(SEAT, s, y, f, 2.3), 0.845 - y); p = smin(p, ell(s, y, f, 0.075, 0.87, -0.055, 0.078, 0.07, 0.06), 0.04); d = smin(d, p, 0.03);
  d += 0.0046 * step(0.26, 0.09, y) * sin(y * 92 + 2.2 * sin(ang * 2 + side) + 3 * n) + 0.004 * Math.exp(-(((y - 0.5) / 0.075) ** 2)) * sin(y * 68 + ang * 1.4 + 3 * n + side) + 0.0034 * Math.exp(-(((y - 0.83) / 0.06) ** 2)) * sin(y * 60 - s * 70 + 2 * n) * step(-0.02, 0.05, f) + 0.0036 * m;
  return smax(max(d, y - 0.96), 0.066 - y + 0.12 * min(0, f), 0.012);
}
const foot = (x, f, k = 1) => { const X = x - 0.098, F = f + 0.02, a = 0.12 * k; return [X * cos(a) - F * sin(a), X * sin(a) + F * cos(a) - 0.02]; };
function shoe(x, y, f) {
  const [X, F] = foot(abs(x), f), top = smin(smin(ell(X, y, F, 0.002, 0.042, 0.128, 0.046, 0.034, 0.072), ell(X, y, F, 0, 0.05, 0.055, 0.041, 0.046, 0.09), 0.03), smin(ell(X, y, F, 0, 0.052, -0.035, 0.037, 0.05, 0.045), cone(X, y, F, [0, 0.06, -0.022], [0, 0.112, -0.03], 0.036, 0.041), 0.03), 0.035), t = clamp((F + 0.045) / 0.185, 0, 1);
  const lace = 0.0022 * step(0.022, 0.012, abs(X)) * step(0.035, 0.05, F) * step(0.125, 0.11, F) * (0.6 + 0.4 * sin(F * 420)), out = hypot(X, F - mix(-0.045, 0.14, t)) - mix(0.0405, 0.05, step(0, 0.8, t)), lift = 0.012 * step(0.14, 0.2, F), Y = y - lift; return min(max(top - lace, 0.02 - y, y - 0.118), smax(out, abs(Y - 0.0165) - 0.0165, 0.012));
}

// ---------- arm and hand ---------- in the arm's own frame; the palm faces the leg and the thumb points forward
const FINGERS = [[0.029, 0.07, 0.0088], [0.0095, 0.079, 0.009], [-0.01, 0.073, 0.0086], [-0.028, 0.057, 0.0076]];
const BONES = FINGERS.map(([f, l, r], i) => { let p = [0.001, 0.583 - (i === 3 ? 0.008 : i === 0 ? 0.003 : 0), f], an = 0.1 + i * 0.05; const out = []; for (const [k, bend] of [[0.44, 0.24], [0.32, 0.3], [0.24, 0.2]]) { const q = [p[0] - sin(an) * l * k, p[1] + cos(an) * l * k, p[2] * (1 + 0.02 * k)]; out.push([p, q]); p = q; an += bend; } return { r, out }; });
const FORE = [[0.13, 0.044, 0.047], [0.2, 0.042, 0.044], [0.262, 0.0385, 0.041], [0.3, 0.0405, 0.0425], [0.345, 0.0395, 0.042], [0.42, 0.031, 0.035], [0.475, 0.024, 0.0295], [0.5, 0.0215, 0.0285], [0.53, 0.021, 0.029]]; // heights are distances down the arm; the wrist is at .5
function arm(o, a, f) {
  let d = max(oval(FORE, o, a, f), 0.12 - a, a - 0.525); d = smin(d, ell(o, a, f, 0.004, 0.27, -0.022, 0.026, 0.03, 0.022), 0.02);
  const A = a - 0.07; d = smin(d, smax(rbox(o, A, f, -0.001, 0.472, 0.0, 0.0135, 0.05, 0.039, 0.013), -(ell(o, A, f, -0.022, 0.475, -0.002, 0.012, 0.03, 0.022)), 0.012), 0.022); d = smin(d, ell(o, A, f, -0.007, 0.458, 0.024, 0.015, 0.03, 0.017), 0.014);
  let g = 9; for (const { r, out } of BONES) { let q = 9; out.forEach(([p, e], i) => { q = smin(q, cone(o, a, f, p, e, r * (1 - i * 0.07), r * (0.95 - i * 0.09)), 0.003); }); g = min(g, q); } d = smin(d, g, 0.008);
  const th = min(cone(o, A, f, [-0.006, 0.452, 0.03], [-0.013, 0.487, 0.052], 0.0125, 0.0105), cone(o, A, f, [-0.013, 0.487, 0.052], [-0.018, 0.519, 0.058], 0.0102, 0.0088)); return smin(d, th, 0.012);
}
const watch = (o, a, f) => { const r = curve(FORE, a), q = (hypot(o / (r[1] + 0.0035), f / (r[2] + 0.0035)) - 1) * r[1]; return min(max(abs(q) - 0.002, abs(a - 0.485) - 0.0095), max(hypot(a - 0.485, f) - 0.0185, abs(o - r[1] - 0.004) - 0.0045)); };

// ---------- head ---------- heights from the neck joint
function head(x, Y, f) {
  const y = Y - HEAD, s = abs(x); let d = ell(s, y, f, 0, 0.207, -0.014, 0.0745, 0.099, 0.0935); d = smin(d, ell(s, y, f, 0, 0.158, 0.02, 0.0585, 0.088, 0.0675), 0.03);
  d = smin(d, ell(s, y, f, 0, 0.108, 0.028, 0.0455, 0.036, 0.05), 0.03); d = smin(d, ell(s, y, f, 0.041, 0.122, -0.002, 0.013, 0.026, 0.028), 0.03); d = smin(d, ell(s, y, f, 0, 0.088, 0.066, 0.019, 0.014, 0.016), 0.022); // jaw, its corners, chin
  d = smin(d, ell(s, y, f, 0.043, 0.16, 0.05, 0.02, 0.016, 0.021), 0.024); d = smin(d, cone(s, y, f, [0.004, 0.211, 0.0785], [0.038, 0.2125, 0.064], 0.0105, 0.0085), 0.016); // cheekbones, brow
  d = smax(d, -ell(s, y, f, 0.031, 0.1895, 0.0965, 0.0185, 0.0125, 0.0165), 0.014); d = smin(d, ell(s, y, f, 0.0312, 0.189, 0.0665, 0.0148, 0.0112, 0.0135), 0.005); // eye socket, closed round the eyeball
  d = smin(d, cone(s, y, f, [0, 0.2, 0.0765], [0, 0.157, 0.0985], 0.0068, 0.0088), 0.012); d = smin(d, ell(s, y, f, 0, 0.1525, 0.1, 0.0105, 0.0095, 0.0105), 0.008); d = smin(d, ell(s, y, f, 0.0125, 0.1495, 0.0885, 0.0068, 0.0072, 0.0105), 0.007); d = smax(d, -ell(s, y, f, 0.0062, 0.1435, 0.0975, 0.0033, 0.004, 0.0055), 0.003); // nose
  d = smin(d, ell(s, y, f, 0, 0.12, 0.074, 0.027, 0.02, 0.016), 0.014); d = smin(d, cone(s, y, f, [0.004, 0.1262, 0.0885], [0.0215, 0.1218, 0.0775], 0.0047, 0.0022), 0.005); d = smin(d, cone(s, y, f, [0, 0.1142, 0.087], [0.0185, 0.1192, 0.0775], 0.0056, 0.0024), 0.005); d = smax(d, -cone(s, y, f, [0, 0.1204, 0.0955], [0.024, 0.1216, 0.081], 0.0014, 0.001), 0.003); // lips
  d = smin(d, cone(s, y, f, [0, -0.07, -0.022], [0, 0.11, -0.014], 0.061, 0.053), 0.022); d = smin(d, ell(s, y, f, 0, 0.042, 0.036, 0.009, 0.014, 0.011), 0.014); d = smin(d, cone(s, y, f, [0.05, 0.12, -0.03], [0.012, -0.03, 0.036], 0.011, 0.009), 0.022); // neck and its two long muscles
  const E = s - 0.0765 - max(0, -f - 0.002) * 0.42, ey = y - 0.176, ef = f + 0.012 + ey * 0.22; let ear = ell(E, ey, ef, 0, 0, 0, 0.0075, 0.031, 0.0185); ear = min(ear, ell(E, ey, ef, -0.001, -0.022, 0.003, 0.0075, 0.012, 0.0105)); ear = smax(ear, -ell(E, ey, ef, 0.0085, 0.003, 0.003, 0.0075, 0.02, 0.0105), 0.005); return max(smin(d, ear, 0.006), -0.065 - y);
}
const LINE = [[-0.115, 0.045], [-0.07, 0.05], [-0.045, 0.085], [-0.026, 0.17], [-0.012, 0.206], [0.004, 0.198], [0.018, 0.152], [0.03, 0.158], [0.036, 0.208], [0.05, 0.232], [0.07, 0.25], [0.1, 0.258]]; // where the hair starts: nape, round the ear, sideburn, temple, forehead
function strands(x, y, f, k) { const a = atan2(x - 0.02, f + 0.03), up = noise(a * 9, y * 9, 2) * 1.2; return k * (0.3 * sin(a * 30 + up * 6 + y * 24) + 0.7 * noise(a * 17 + y * 22, y * 26, f * 12)); }
function hair0(x, Y, f) { // short, thicker on top and brushed to one side
  const y = Y - HEAD, s = abs(x), h = curve(LINE, f)[1]; let d = ell(s, y, f, 0, 0.2125, -0.016, 0.0795, 0.1, 0.0995); d = smin(d, ell(x, y, f, 0.004, 0.272, 0.018, 0.069, 0.052, 0.079), 0.03); d = smin(d, ell(x, y, f, 0.022, 0.294, 0.052, 0.042, 0.028, 0.042), 0.03);
  d = smin(d, ell(s, y, f, 0, 0.135, -0.045, 0.0635, 0.1, 0.06), 0.03); d += strands(x, y, f, 0.0026 * step(0.17, 0.27, y) + 0.0004); d += 0.0025 * step(0.2, 0.1, y); return smax(d, (h + 0.004 * noise(x * 90, f * 90, 1) - y) * 0.8, 0.007);
}
function hair1(x, Y, f) { // long, parted, down to the shoulder blades
  const y = Y - HEAD, s = abs(x), h = f > 0.03 ? curve(LINE, f)[1] - 0.004 : -9; let d = ell(s, y, f, 0, 0.2125, -0.016, 0.083, 0.103, 0.102); d = smin(d, ell(s, y, f, 0, 0.262, 0.012, 0.074, 0.056, 0.082), 0.03);
  const back = max(oval([[-0.17, 0.062, 0.02, -0.128], [-0.1, 0.084, 0.032, -0.122], [0, 0.088, 0.04, -0.102], [0.08, 0.087, 0.058, -0.068], [0.17, 0.085, 0.084, -0.034], [0.22, 0.082, 0.09, -0.02]], s, y, f), y - 0.22, -0.165 - y + 0.012 * noise(x * 60, 1, f * 60)); d = min(smin(max(d, 0.12 - y), back, 0.03), 9);
  const X = x - 0.012, lock = min(...[-1, 1].map((g) => { const q = X * g + 0.012 * g; return min(cone(q, y, f, [0.01, 0.296, 0.058], [0.05, 0.252, 0.08], 0.012, 0.0125), cone(q, y, f, [0.05, 0.252, 0.08], [0.073, 0.18, 0.052], 0.0125, 0.0125), cone(q, y, f, [0.073, 0.18, 0.052], [0.078, 0.06, 0.024], 0.0125, 0.014), cone(q, y, f, [0.078, 0.06, 0.024], [0.084, -0.09, 0.028], 0.014, 0.009)); })); d = smin(d, lock, 0.016); d += strands(x, y, f, 0.0014); d += 0.003 * step(0.012, 0, abs(x - 0.012)) * step(0.27, 0.3, y); return min(smax(d, (h - y) * 0.8, 0.007), lock + 0.001);
}

// ---------- backpack ----------
const STRAP = [[0.088, 1.36, -0.13], [0.092, 1.42, -0.085], [0.094, 1.46, -0.03], [0.096, 1.455, 0.03], [0.1, 1.41, 0.09], [0.108, 1.33, 0.13], [0.122, 1.25, 0.13], [0.147, 1.18, 0.1], [0.172, 1.13, 0.03], [0.168, 1.1, -0.04], [0.13, 1.07, -0.12]];
function bag(x, y, f, part) { // part: the straps, which need a finer mesh than the sack
  const s = abs(x), sag = 0.006 * noise(x * 11, y * 9, f * 11); let d = rbox(s, y, f, 0, 1.235, -0.196 - 0.02 * step(1.36, 1.1, y), 0.136 - 0.018 * step(1.25, 1.44, y), 0.205, 0.072 - 0.02 * step(1.28, 1.44, y), 0.052) + sag; d = smin(d, rbox(s, y, f, 0, 1.145, -0.283, 0.104, 0.092, 0.028, 0.026) + sag, 0.008); d -= 0.0015 * step(0.004, 0.001, abs(hypot(max(0, s - 0.06), max(0, y - 1.36)) - 0.055)) * step(-0.17, -0.2, f);
  const handle = max(hypot(hypot(s, y - 1.437) - 0.03, f + 0.165) - 0.006, 1.43 - y), b = shirtBody(x, y, f, false), belt = smax(abs(b - 0.013) - 0.0075, line(s, y, f, STRAP) - 0.024, 0.009); return part ? min(smax(belt, 1.05 - y, 0.004), handle) : d;
}

// ---------- mesh ----------
function mesh(d, lo, hi, cell) { // surface nets
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), at = (i, j, k) => (k * n[1] + j) * n[0] + i, v = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(v.length).fill(-1), P = [], I = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = d(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], grad = (p, e) => [d(p[0] + e, p[1], p[2]) - d(p[0] - e, p[1], p[2]), d(p[0], p[1] + e, p[2]) - d(p[0], p[1] - e, p[2]), d(p[0], p[1], p[2] + e) - d(p[0], p[1], p[2] - e)].map((q) => q / (2 * e));
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = []; let neg = 0; for (let q = 0; q < 8; q++) { c.push(v[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]); neg += c[q] < 0; } if (!neg || neg === 8) continue;
    const s = [0, 0, 0]; let m = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); for (let q = 0; q < 3; q++) { const A = (a >> q) & 1, B = (b >> q) & 1; s[q] += A + (B - A) * t; } m++; }
    let p = [lo[0] + (i + s[0] / m) * cell, lo[1] + (j + s[1] / m) * cell, lo[2] + (k + s[2] / m) * cell]; const p0 = p; for (let q = 0; q < 3; q++) { const g = grad(p, cell * 0.12), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1, e = d(...p); p = p.map((w, r) => w - (clamp(e / l, -cell, cell) * g[r]) * 0.9); } if (hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) > cell * 0.9) p = p0; id[at(i, j, k)] = P.length; P.push(p);
  }
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let a = 0; a < 3; a++) { const s = v[at(i, j, k)] < 0, t = v[at(i + axes[a][0], j + axes[a][1], k + axes[a][2])] < 0; if (s === t) continue; const u = axes[(a + 1) % 3], w = axes[(a + 2) % 3], q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([b, c]) => id[at(i - b * u[0] - c * w[0], j - b * u[1] - c * w[1], k - b * u[2] - c * w[2])]); if (q.some((z) => z < 0)) continue; if (s) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  const N = P.map((p) => { const g = grad(p, cell * 0.16), l = hypot(...g) || 1; return g.map((q) => q / l); }); return { P, N, I };
}
const flip = (m) => ({ P: m.P.map(([x, y, f]) => [-x, y, f]), N: m.N.map(([x, y, f]) => [-x, y, f]), I: m.I.map((_, i) => m.I[i - (i % 3) + [0, 2, 1][i % 3]]) }), armOut = (m) => ({ P: m.P.map(([o, a, f]) => [...fromArm(o, a), f]), N: m.N.map(([o, a, f]) => [o * cos(OUT) + a * sin(OUT), o * sin(OUT) - a * cos(OUT), f]), I: m.I.map((_, i) => m.I[i - (i % 3) + [0, 2, 1][i % 3]]) });

// zones: 0 skin, 1 shirt, 2 trousers, 3 short hair, 4 long hair, 5 bag, 6 shoes, 7 watch
function person(k) { // k = 1 fine, larger = coarser
  const list = [], put = (zone, m) => list.push({ zone, ...m }), a1 = mesh(arm, [-0.075, 0.1, -0.075], [0.075, 0.7, 0.1], 0.0062 * k), A = armOut(a1), S = mesh(shoe, [0.03, -0.01, -0.12], [0.18, 0.13, 0.23], 0.0085 * k);
  put(1, mesh(shirt, [-0.42, 0.82, -0.2], [0.42, 1.53, 0.2], 0.0125 * k)); put(1, mesh(collar, [-0.12, 1.42, -0.12], [0.12, 1.56, 0.12], 0.0046 * (k > 2 ? 2 : 1))); put(2, mesh(trousers, [-0.21, 0.04, -0.17], [0.21, 1.03, 0.15], 0.0135 * k)); put(0, A); put(0, flip(A)); put(0, mesh(head, [-0.105, HEAD - 0.08, -0.125], [0.105, HEAD + 0.33, 0.125], 0.0043 * k));
  put(3, mesh(hair0, [-0.11, HEAD + 0.05, -0.14], [0.11, HEAD + 0.35, 0.12], 0.0066 * k)); put(4, mesh(hair1, [-0.12, HEAD - 0.2, -0.18], [0.12, HEAD + 0.35, 0.12], 0.0076 * k)); put(5, mesh(bag, [-0.25, 1.0, -0.33], [0.25, 1.5, 0.18], 0.0115 * k)); put(5, mesh((x, y, f) => bag(x, y, f, true), [-0.22, 1.02, -0.2], [0.22, 1.5, 0.18], 0.0068 * (k > 2 ? 2 : 1))); put(6, S); put(6, flip(S)); if (k < 2) put(7, flip(armOut(mesh(watch, [-0.05, 0.46, -0.05], [0.05, 0.51, 0.05], 0.0036)))); return list;
}
const solid = (x, y, f) => min(shirt(x, y, f), trousers(x, y, f), head(x, y, f), shoe(x, y, f), collar(x, y, f)); // what darkens the corners between parts
function pack(list) {
  let n = 0, t = 0; for (const m of list) { n += m.P.length; t += m.I.length; } if (n > 65535) throw new Error('too many corners: ' + n); const pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), idx = new Uint16Array(t); let v = 0, i = 0;
  for (const m of list) { for (const q of m.I) idx[i++] = q + v; m.P.forEach((p, j) => { const N = m.N[j]; let ao = 1; for (const h of [0.008, 0.02, 0.045, 0.085]) ao -= max(0, h - max(-0.02, solid(p[0] + N[0] * h, p[1] + N[1] * h, p[2] + N[2] * h))) * (0.32 / h) * 0.72; ao = clamp(ao, 0.16, 1); pos.set([p[0] * 16000, p[1] * 16000, -p[2] * 16000, ao * 32000], v * 4); nor.set([N[0] * 127, N[1] * 127, -N[2] * 127, m.zone], v * 4); v++; }); }
  for (let q = 0; q < t; q += 3) [idx[q + 1], idx[q + 2]] = [idx[q + 2], idx[q + 1]]; // z = -forward turns every triangle round
  // which way round is right: compare the first triangles with their normals
  let ok = 0; for (let q = 0; q < t; q += 3) { const [a, b, c] = [idx[q], idx[q + 1], idx[q + 2]].map((e) => [pos[e * 4], pos[e * 4 + 1], pos[e * 4 + 2]]), u = b.map((w, r) => w - a[r]), w = c.map((z, r) => z - a[r]), g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], e = idx[q] * 4; ok += g[0] * nor[e] + g[1] * nor[e + 1] + g[2] * nor[e + 2] > 0; } const b64 = (a, n) => { const o = a.slice(), k = a.length / n; for (let c = 0; c < n; c++) for (let i = 0; i < k; i++) o[c * k + i] = a[i * n + c] - (i ? a[(i - 1) * n + c] : 0); return Buffer.from(o.buffer).toString('base64'); }; // number by number, each as the step from the one before: small, and it packs well
  console.log(`${n} corners, ${t / 3} triangles, ${((100 * ok) / (t / 3)).toFixed(1)}% face outwards`); return { pos: b64(pos, 4), nor: b64(nor, 4), idx: b64(idx, 3) };
}
const t0 = Date.now(), out = { fine: pack(person(1.45)), far: pack(person(3.1)) }; fs.writeFileSync(__dirname + '/person.js', `// Made by make-person.js: the student as two meshes, close up and from afar. Do not edit by hand.\nconst PERSON = ${JSON.stringify(out)};\n`); console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s, ' + Math.round(fs.statSync(__dirname + '/person.js').size / 1024) + ' KB');
