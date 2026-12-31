// Cut-out grass: tufts of alpha-masked blades that stand on lawns and dry ground round you and sway in the wind. Only those near you exist.
const Grass = ({ campus, look, lite }) => {
  const [W, S, E, N] = CAMPUS.bounds, K = 3, c = look.canvas((E - W) * K, (N - S) * K, () => {}), g = c.getContext('2d', { willReadFrequently: true }), X = (p) => [(p[0] - W) * K, (N - p[1]) * K];
  { // a picture of what grows where: red = 255 lawn, 128 dry grass, 100 bare soil; everything else is black
    const trace = (pts, close) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...X(p))); if (close) g.closePath(); }; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.lineJoin = g.lineCap = 'round';
    for (const a of CAMPUS.ground) { trace(a.poly, true); if (a.kind === 'lawn') { g.strokeStyle = '#000'; g.lineWidth = 2.4 * K; g.stroke(); } g.fillStyle = a.kind === 'lawn' ? '#f00' : /^(dry|field|earth)$/.test(a.kind) ? '#800000' : a.kind === 'soil' ? '#640000' : '#000'; g.fill(); }
    g.fillStyle = g.strokeStyle = '#000'; g.lineWidth = 0.9 * K; for (const a of CAMPUS.ground) { trace(a.poly, true); g.stroke(); } // nothing grows out of a kerb or an edging
    for (const p of CAMPUS.paths) { trace(p.pts); g.lineWidth = ((p.w || 1.4) + (p.verge || 0) + 0.7) * K; g.stroke(); } for (const q of CAMPUS.courts) { trace(q.poly, true); g.fill(); } g.lineWidth = 0.5 * K; for (const s of campus.solids) { trace(s, true); g.fill(); g.stroke(); } for (const w of CAMPUS.walls) { trace(w.pts); g.lineWidth = 1.2 * K; g.stroke(); }
    { const { center: [x, y], halfWidth: w, halfLength: l, lane } = CAMPUS.track, a = X([x - w - lane, y + l + lane]), b = X([x + w + lane, y - l - lane]); g.fillRect(...a, b[0] - a[0], b[1] - a[1]); } // the football field is mown short
    g.beginPath(); g.arc(...X(CAMPUS.fountain.at), (CAMPUS.fountain.r + 1) * K, 0, 7); g.fill();
  }
  const px = g.getImageData(0, 0, c.width, c.height).data, grows = (x, z) => { const i = Math.floor((x - W) * K), j = Math.floor((N - z) * K); return i < 0 || j < 0 || i >= c.width || j >= c.height ? 0 : px[(j * c.width + i) * 4]; };
  const blades = look.cutout(128, (q, s) => { for (let i = 0; i < 58; i++) { const x = 10 + look.rnd() * (s - 20), h = s * (0.35 + look.rnd() ** 1.5 * 0.62), lean = (look.rnd() - 0.5) * 46, w = 1.5 + look.rnd() * 1.5, f = q.createLinearGradient(0, s, 0, s - h), v = 150 + look.rnd() * 80; f.addColorStop(0, `rgb(${v * 0.72},${v * 0.74},${v * 0.62})`); f.addColorStop(1, `rgb(${v},${v},${v * 0.86})`); q.fillStyle = f; q.beginPath(); q.moveTo(x - w, s); q.quadraticCurveTo(x - w * 0.6 + lean * 0.3, s - h * 0.6, x + lean, s - h); q.quadraticCurveTo(x + w * 0.8 + lean * 0.3, s - h * 0.55, x + w, s); q.fill(); } }, '#8d9078');
  const R = lite ? 9 : 14, STEP = lite ? 0.42 : 0.29, MAX = lite ? 1700 : 7000, mat = look.foliage(blades, 0.38), base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#define LEAF', ''); s.vertexShader = s.vertexShader.replace('transformed = sway(transformed, instanceMatrix, 1.0);', `
    vec2 foot = vec2(instanceMatrix[3][0], instanceMatrix[3][2]); transformed *= 1.0 - smoothstep(${(R * 0.62).toFixed(1)}, ${R.toFixed(1)}, distance(foot, cameraPosition.xz)); // grows in as you come nearer
    transformed.xz += position.y * position.y * (wind.xy * wind.z * 0.16 + (0.35 + wind.z) * 0.09 * vec2(sin(wind.w * 1.9 - dot(foot, wind.xy) * 0.9), cos(wind.w * 1.4 + foot.y * 1.1)));`); }; mat.customProgramCacheKey = () => 'grass';
  const b = [], n = [], u = [], col = [], idx = []; for (const a of [0, 1.05, 2.1]) { const k = b.length / 3, x = Math.cos(a) / 2, z = Math.sin(a) / 2; b.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z); for (let i = 0; i < 4; i++) { n.push(0, 1, 0); col.push(1, 1, 1); } u.push(0, 1, 1, 1, 1, 0, 0, 0); /* the picture's first row is its top */ idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const geo = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', b, 3], ['normal', n, 3], ['uv', u, 2], ['color', col, 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); geo.setIndex(idx);
  const mesh = new THREE.InstancedMesh(geo, mat, MAX), M = new THREE.Matrix4(), T = new THREE.Matrix4(), C = new THREE.Color(); mesh.setColorAt(0, C); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.count = 0; campus.scene.add(mesh);
  const chance = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }; let cells = new Map(), at = [1e9, 0];
  const place = new Float32Array(MAX * 16), tint = new Float32Array(MAX * 3); let job = null;
  function* plant(x, z) { // a few rows at a time, so replanting never holds up a picture; the blades at the edge are still lying down meanwhile
    const next = new Map(), i0 = Math.floor((x - R) / STEP), j0 = Math.floor((z - R) / STEP), w = Math.ceil((R * 2) / STEP); let k = 0;
    for (let i = i0; i <= i0 + w; i++) {
      const across = Math.sqrt(Math.max(0, R * R - ((i + 0.5) * STEP - x) ** 2)), a = Math.floor((z - across) / STEP), b = Math.ceil((z + across) / STEP);
      for (let j = a; j <= b; j++) {
        const key = i * 1e5 + j; let t = cells.get(key); if (t === undefined) { // where a tuft stands never changes, so everybody sees the same grass
          const e = (i + chance(i, j, 1)) * STEP, q = (j + chance(i, j, 2)) * STEP, kind = grows(e, q); t = null; if (kind && (kind > 200 || chance(i, j, 3) < (kind > 110 ? 0.34 : 0.09))) { const y = campus.heightAt([e, q], 0); if (Math.abs(y) < 0.3 && campus.open([e, q])) t = { e, q, y: y + campus.skin([e, q], y) - 0.012, dry: kind < 200, a: chance(i, j, 4) * 6.28, s: 0.7 + chance(i, j, 5) * 0.6, v: chance(i, j, 6) }; } }
        next.set(key, t); if (!t || k >= MAX) continue; const h = t.dry ? 0.24 * t.s : 0.115 * t.s, d = t.dry ? 0.3 : 0.34;
        M.makeRotationY(t.a).multiply(T.makeScale(d, h, d)).setPosition(t.e, t.y, -t.q).toArray(place, k * 16); (t.dry ? C.setRGB(0.4 + t.v * 0.2, 0.36 + t.v * 0.15, 0.15) : C.setRGB(0.19 + t.v * 0.12, 0.4 + t.v * 0.13, 0.085)).toArray(tint, k++ * 3);
      }
      if ((i - i0) % 6 === 5) yield;
    }
    cells = next; mesh.count = k; mesh.instanceMatrix.array.set(place.subarray(0, k * 16)); mesh.instanceColor.array.set(tint.subarray(0, k * 3)); for (const [q, n] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { q.clearUpdateRanges(); q.addUpdateRange(0, k * n); q.needsUpdate = true; }
  }
  return { mesh, grows, update(x, z) {
    const gone = Math.hypot(x - at[0], z - at[1]); if (gone > R) job = null; if (!job && gone > 1.5) { at = [x, z]; job = plant(x, z); if (gone > R) { while (!job.next().done); job = null; } } if (job && job.next().done) job = null;
  } };
};
