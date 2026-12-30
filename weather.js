// Real photographed skies (HDRI) that light the campus, and the weather that changes between them. Each sky is one small file in sky/, loaded when it is first needed.
const Weather = ({ renderer, scene, sun, probe, horizon, look, lite }) => {
  const KINDS = { // sunlight, light from the sky and the ground, haze, brightness of far trees, how wet
    sun: { sun: 2.9, sunC: '#ffefd6', sky: 1.05, lum: 1, fog: '#c9d4dc', near: 220, far: 1500, trees: 1, wet: 0, open: 0.686 },
    cloud: { sun: 0.3, sunC: '#eef2f6', sky: 1.05, lum: 1.38, fog: '#b1b2b5', near: 150, far: 1150, trees: 0.72, wet: 0, open: 0.98 },
    rain: { sun: 0.05, sunC: '#dfe6ee', sky: 1, lum: 0.95, fog: '#85868a', near: 25, far: 480, trees: 0.45, wet: 1, gain: 1.6, open: 1.52 }, // lum = how bright ground and trees are in reflections; open = turns the picture back into light
  };
  const W = 256, H = 128, LINEAR = THREE.LinearFilter, loaded = {}, C = (c) => new THREE.Color(c), rgb = (c) => { const v = C(c).getRGB({}, THREE.SRGBColorSpace); return new THREE.Vector3(v.r, v.g, v.b); };

  // ---------- a sky file: the picture you see, and the light it gives ----------
  function decode(kind) { // RGBE light map -> numbers; the lower half becomes ground, with trees along the horizon, because that is what windows and car doors reflect
    const b = Uint8Array.from(atob(SKY[kind].light), (c) => c.charCodeAt(0)), a = new Float32Array(W * H * 4), m = KINDS[kind], lum = m.lum, land = C('#787464').multiplyScalar(lum * 0.9), tree = C('#39512a').multiplyScalar(lum * 0.9);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4, f = 2 ** (b[i + 3] - 136) * (m.gain || 1), el = Math.PI * (0.5 - (y + 0.5) / H), top = 0.13 + 0.05 * Math.sin(x * 0.39) + 0.035 * Math.sin(x * 1.7 + 2), c = el < 0 ? land : el < top ? tree : null; // rows run upwards in a data texture
      a[j] = c ? c.r : b[i] * f; a[j + 1] = c ? c.g : b[i + 1] * f; a[j + 2] = c ? c.b : b[i + 2] * f; a[j + 3] = 1;
    }
    return a;
  }
  function harmonics(a) { // four numbers per colour for the light arriving from every direction (spherical harmonics): the average, and how much brighter it is towards up, z and x
    const h = new Array(12).fill(0), step = 2; let sum = 0; for (let y = 0; y < H; y += step) { const el = Math.PI * ((y + 1) / H - 0.5), w = Math.cos(el), up = el < 0 ? 1.5 : 1; for (let x = 0; x < W; x += step) { const az = ((x + 1) / W - 0.5) * 6.28319, i = (y * W + x) * 4, B = [1, Math.sin(el) * 2, Math.sin(az) * w * 2, Math.cos(az) * w * 2]; sum += w; for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) h[k * 3 + c] += a[i + c] * up * B[k] * w; } } // up: sunlit ground throws a little extra light back
    return h.map((v) => (v * Math.PI) / sum);
  }
  const load = (kind) => (loaded[kind] ||= new Promise((ok, no) => {
    const go = () => { const s = { rows: SKY[kind].rows, light: decode(kind), tex: new THREE.Texture(), ...KINDS[kind], fogV: rgb(KINDS[kind].fog) }, im = new Image(); s.sh = harmonics(s.light); s.map = new THREE.DataTexture(Uint16Array.from(s.light, THREE.DataUtils.toHalfFloat), W, H, THREE.RGBAFormat, THREE.HalfFloatType); s.map.minFilter = s.map.magFilter = LINEAR; s.map.wrapS = THREE.RepeatWrapping; s.map.needsUpdate = true; s.tex.wrapS = THREE.RepeatWrapping; s.tex.generateMipmaps = false; s.tex.minFilter = s.tex.magFilter = LINEAR; im.onload = () => { s.tex.image = im; s.tex.needsUpdate = true; renderer.initTexture(s.tex); ok(s); }; im.onerror = no; im.src = SKY[kind].picture; SKY[kind] = null; };
    if (window.SKY?.[kind]) return go(); const t = document.createElement('script'); t.src = `sky/${kind}.js`; t.onload = go; t.onerror = () => { loaded[kind] = null; no(new Error('sky file missing: ' + kind)); }; document.head.append(t);
  }));

  // ---------- light ---------- the two skies are mixed and filtered into one reflection map, always the same texture, so materials never have to change
  const blank = new THREE.DataTexture(new Uint8Array([201, 212, 220, 255]), 1, 1); blank.needsUpdate = true; const EW = lite ? 512 : 1024, sheet = new THREE.WebGLRenderTarget(EW, EW / 2, { type: THREE.HalfFloatType, depthBuffer: false }); sheet.texture.mapping = THREE.EquirectangularReflectionMapping; sheet.texture.wrapS = THREE.RepeatWrapping;
  const V = { a: { value: blank }, b: { value: blank }, la: { value: blank }, lb: { value: blank }, ra: { value: 1 }, rb: { value: 1 }, oa: { value: 1 }, ob: { value: 1 }, k: { value: 0 } }, quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene(); // the sharp picture above the horizon is turned back into light; ground and trees come from the light map
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: V, depthTest: false, toneMapped: false, vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 q; uniform sampler2D a, b, la, lb; uniform float ra, rb, oa, ob, k;
    vec3 sky(sampler2D pic, sampler2D low, float rows, float open) { vec3 l = texture2D(low, q).rgb; float v = 1.0 - q.y, el = (0.5 - v) * 3.14159, x = q.x * 256.0, top = 0.13 + 0.05 * sin(x * 0.39) + 0.035 * sin(x * 1.7 + 2.0) + 0.012 * sin(x * 7.3); if (rows > 0.99 || el < top) return el > 0.0 && rows < 0.99 ? texture2D(low, vec2(q.x, 0.515)).rgb : l;
      vec3 c = pow(texture2D(pic, vec2(q.x, 1.0 - min(v / rows, 0.985))).rgb, vec3(2.2)); float t = max(c.r, max(c.g, c.b)), m = t < 0.45 ? t : 0.45 - 0.75 * log(max(0.004, 1.0 - (t - 0.45) / 0.55)); return min(c * (m / max(t, 0.001)) * open, vec3(4.0)); }
    void main() { gl_FragColor = vec4(mix(sky(a, la, ra, oa), sky(b, lb, rb, ob), k), 1.0); }` })));
  const pm = new THREE.PMREMGenerator(renderer); let map = null;
  function relight(a, b, k) {
    Object.assign(V.a, { value: a?.tex || blank }); V.b.value = b?.tex || blank; V.la.value = a?.map || blank; V.lb.value = b?.map || blank; V.ra.value = a?.rows || 1; V.rb.value = b?.rows || 1; V.oa.value = a?.open || 1; V.ob.value = b?.open || 1; V.k.value = k;
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(sheet); renderer.render(quadScene, quadCam); renderer.setRenderTarget(old); map = pm.fromEquirectangular(sheet.texture, map); if (a) { const h = a.sh.map((v, j) => v + (b.sh[j] - v) * k); probe.forEach((l, i) => { const g = 3 * [3, 1, 2][i], c = (s) => [0, 1, 2].map((q) => h[q] / 3 + s * h[g + q]); l.color.setRGB(...c(1)); l.groundColor.setRGB(...c(-1)); }); } // the three lights add up to the average plus the slope along each axis
  }
  relight(null, null, 0); scene.environment = map.texture;

  // ---------- the sky you see ----------
  const U = { a: { value: blank }, b: { value: blank }, ra: { value: 1 }, rb: { value: 1 }, k: { value: 0 }, fog: { value: rgb('#c9d4dc') }, flash: { value: 0 }, boltAt: { value: new THREE.Vector3(0, 1, 0) }, drift: { value: 0 } }, D3 = new THREE.Vector3();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D a, b; uniform float ra, rb, k, flash, drift; uniform vec3 fog, boltAt;
      vec3 pick(sampler2D t, float rows, vec2 q) { return texture2D(t, vec2(q.x, 1.0 - min(q.y / rows, 0.985))).rgb; }
      void main() { vec3 n = normalize(d); vec2 q = vec2(atan(n.z, n.x) * 0.15915494 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) * 0.31830989);
        vec3 c = mix(pick(a, ra, q + vec2(drift, 0.0)), pick(b, rb, q + vec2(drift, 0.0)), k); gl_FragColor = vec4(mix(fog, c, smoothstep(-0.005, 0.11, n.y)) * (1.0 + flash * (0.12 + 0.75 * exp((dot(n, boltAt) - 1.0) * 16.0))) + flash * vec3(0.03, 0.035, 0.07), 1.0); }` }));
  dome.frustumCulled = false; dome.renderOrder = 3; scene.add(dome); scene.background = null; // drawn after the campus, so only where nothing hides it

  const api = { onThunder: null, get kind() { return kind; }, get wet() { return wetness; } };

  // ---------- shelter ---------- once, from straight above: the height of the highest thing at every spot. Rain stops there, splashes start there, and what lies below stays dry.
  const [BW, BS, BE, BN] = CAMPUS.bounds, roof = new THREE.WebGLRenderTarget(lite ? 1024 : 2048, lite ? 1024 : 2048, { type: THREE.HalfFloatType, minFilter: LINEAR, magFilter: LINEAR }); let sheltered = false;
  api.shelter = (hide) => { // hide = things that move, and leaves
    const cam = new THREE.OrthographicCamera((BW - BE) / 2, (BE - BW) / 2, (BN - BS) / 2, (BS - BN) / 2, 1, 200); cam.position.set((BW + BE) / 2, 100, -(BS + BN) / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld();
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float y; void main() { vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p; y = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: 'varying float y; void main() { gl_FragColor = vec4(y, 0.0, 0.0, 1.0); }' }), off = [dome, horizon, rain, veil, splash, ...hide].filter((o) => o.visible); scene.traverse((o) => { if (o.isMesh && o.visible && !off.includes(o) && (o.material.transparent || o.isPoints)) off.push(o); });
    for (const o of off) o.visible = false; scene.overrideMaterial = mat; const old = renderer.getRenderTarget(); renderer.setRenderTarget(roof); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); scene.overrideMaterial = null; for (const o of off) o.visible = true; mat.dispose();
    look.wet.roof.value = roof.texture; look.wet.area.value.set(BW, -BS, 1 / (BE - BW), -1 / (BN - BS)); sheltered = true;
  };

  // ---------- rain ---------- drops near you, curtains of rain further off, and little crowns where drops land
  const N = lite ? 2600 : 6500, BOX = [24, 14, 24], pos = new Float32Array(N * 12), tip = new Float32Array(N * 8), idx = []; for (let i = 0; i < N; i++) { const p = [Math.random(), Math.random(), Math.random()]; for (let j = 0; j < 4; j++) { pos.set(p, (i * 4 + j) * 3); tip.set([j & 1 ? 1 : -1, j > 1 ? 1 : 0], (i * 4 + j) * 2); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('tip', new THREE.BufferAttribute(tip, 2)); rg.setIndex(idx);
  const R = { t: { value: 0 }, much: { value: 0 }, box: { value: new THREE.Vector3(...BOX) }, blown: { value: new THREE.Vector2() }, wind: { value: new THREE.Vector2(-0.9, 0.5) }, light: { value: new THREE.Vector3(0.6, 0.62, 0.65) }, wetRoof: look.wet.roof, wetArea: look.wet.area }, HIGH = 'uniform sampler2D wetRoof; uniform vec4 wetArea; float high(vec2 p) { return texture2D(wetRoof, (p - wetArea.xy) * wetArea.zw).r; }';
  const drawn = (o) => new THREE.ShaderMaterial({ uniforms: R, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o }), put = (m, order) => { m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); return m; };
  const rain = put(new THREE.Mesh(rg, drawn({ // each drop is a thin lens: brighter in the middle than at its rim, faint at the head and tail, longer the faster it falls
    vertexShader: `attribute vec2 tip; uniform float t, much; uniform vec3 box; uniform vec2 blown, wind; varying float al; varying vec2 q; ${HIGH}
      void main() { float h = fract(position.x * 71.0), fast = 8.5 + 3.5 * h, size = 0.6 + 0.8 * h * h; vec3 p = mod(position * box + vec3(blown.x, -fast * t, blown.y) - cameraPosition, box) - box * 0.5; float far = length(p.xz);
        vec3 dir = normalize(vec3(wind.x, -fast, wind.y)), side = normalize(cross(dir, -normalize(p + vec3(0.001)))), w = p + cameraPosition; float open = step(high(w.xz), w.y + 0.15);
        p += dir * -tip.y * (0.38 + 0.3 * h) + side * tip.x * (0.0026 * size + far * 0.00055); q = tip; al = open * much * step(fract(position.z * 37.0), much) * smoothstep(0.6, 1.8, far) * (1.0 - smoothstep(8.5, 12.0, far)) * size; gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0); }`,
    fragmentShader: 'varying float al; varying vec2 q; uniform vec3 light; void main() { float x = 1.0 - q.x * q.x, ends = smoothstep(0.0, 0.12, q.y) * (1.0 - smoothstep(0.35, 1.0, q.y)); gl_FragColor = vec4(light * (0.95 + 0.75 * x * x), al * x * ends * 0.62); }' })), 6);
  const shells = [11, 19, 32].map((r, i) => { const g = new THREE.CylinderGeometry(r, r, 30, 40, 1, true), a = new Float32Array(g.attributes.position.count).fill(i); g.setAttribute('shell', new THREE.BufferAttribute(a, 1)); return g; });
  const veil = put(new THREE.Mesh(THREE.mergeGeometries(shells), drawn({ // sheets of rain that drift with the gusts
    vertexShader: 'attribute float shell; varying vec3 w; varying float s; varying vec2 q; void main() { vec3 p = position; p.y += 8.0; w = p + vec3(cameraPosition.x, 0.0, cameraPosition.z); s = shell; q = vec2(atan(p.z, p.x), w.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec3 w; varying float s; varying vec2 q; uniform float t, much; uniform vec2 wind; uniform vec3 light; float h1(float n) { return fract(sin(n * 91.7) * 4357.3); }
      void main() { float a = 0.0; for (int k = 0; k < 2; k++) { float n = (170.0 + 150.0 * s) * (k == 0 ? 1.0 : 1.63), x = (q.x + q.y * wind.x * 0.004) * n, c = floor(x), r = h1(c + s * 311.0 + float(k) * 77.0), y = fract(q.y * (0.1 + 0.06 * r) + t * (0.95 + 0.5 * r) + r * 13.0); a += (1.0 - abs(fract(x) * 2.0 - 1.0)) * smoothstep(0.0, 0.1, y) * smoothstep(0.42, 0.1, y) * step(0.35, r); }
        float sheet = 0.55 + 0.45 * sin(q.x * 3.0 + t * 0.35 + s * 2.0) * sin(q.x * 1.3 - t * 0.21); gl_FragColor = vec4(light, a * much * sheet * (0.085 + 0.03 * s) * smoothstep(-1.0, 3.0, q.y)); }` })), 6);
  const SPLASH = lite ? 160 : 480, sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SPLASH * 3 }, Math.random), 3)); sg.instanceCount = SPLASH;
  const splash = put(new THREE.Mesh(sg, drawn({
    vertexShader: `attribute vec3 seed; uniform float t, much; varying vec2 q; varying float age, al, h; ${HIGH}
      void main() { float a = t * (2.6 + seed.z * 1.6) + seed.x * 40.0, n = floor(a); age = fract(a); vec2 r = fract(seed.xy * 91.0 + vec2(n * 0.618, n * 0.755)), p = cameraPosition.xz + (r - 0.5) * 19.0; float y = high(p), far = distance(p, cameraPosition.xz); h = seed.z; q = position.xy;
        vec3 w = vec3(p.x, y + 0.004, p.y), side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); w += side * position.x * 0.055 + vec3(0.0, position.y * 0.085, 0.0); al = much * step(seed.y, much) * smoothstep(1.2, 2.2, far) * (1.0 - smoothstep(7.5, 9.5, far)) * step(y, cameraPosition.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 q; varying float age, al, h; uniform vec3 light; void main() { float a = 0.0; for (int i = 0; i < 6; i++) { float d = (float(i) - 2.5) * 0.36 + (h - 0.5) * 0.25, up = 0.55 + 0.45 * fract(h * 7.0 + float(i) * 0.37); vec2 c = vec2(d * age * 0.95, 3.6 * up * age * (1.0 - age)); a += smoothstep(0.13, 0.03, length((q - c) * vec2(1.0, 0.9))); } a += (1.0 - age) * smoothstep(0.32, 0.0, abs(q.y - 0.06)) * smoothstep(0.35 + age * 0.5, 0.0, abs(q.x)) * 0.35; gl_FragColor = vec4(light * 1.25, min(1.0, a) * al * (1.0 - age * age) * 0.7); }` })), 5);

  // ---------- lightning ---------- a crooked path from the cloud to the ground with side branches, new every time; the clouds round it light up from inside
  const BOLT = { amount: { value: 0 } }, fork = put(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: BOLT, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 edge; varying vec2 e; void main() { e = edge; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 e; uniform float amount; void main() { float x = e.x * e.x; gl_FragColor = vec4((vec3(1.0) * exp(-x * 420.0) + vec3(0.5, 0.6, 1.0) * 0.38 * exp(-x * 9.0) * (1.0 - x)) * e.y * amount, 1.0); }' })), 4);
  function lightning(camera) {
    camera.getWorldDirection(D3); const a = Math.atan2(D3.x, -D3.z) + (Math.random() - 0.5) * 1.5, far = 420 + Math.random() * 520, cx = camera.position.x + Math.sin(a) * far, cz = camera.position.z - Math.cos(a) * far, rx = Math.cos(a), rz = Math.sin(a), pos = [], edge = [], idx = [];
    const path = (u, y, u1, y1, power, depth) => { let pts = [[u, y], [u1, y1]]; for (let n = 0, j = Math.hypot(u1 - u, y1 - y) * 0.17; n < 6; n++, j *= 0.55) pts = pts.flatMap((p, i) => (i ? [[(pts[i - 1][0] + p[0]) / 2 + (Math.random() - 0.5) * 2 * j, (pts[i - 1][1] + p[1]) / 2 + (Math.random() - 0.5) * 0.7 * j], p] : [p]));
      const w = far * 0.02 * (0.45 + 0.55 * power), b = pos.length / 3; pts.forEach(([s, h], i) => { const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, v = power * (depth ? 1 - i / pts.length : 1); for (const m of [-1, 1]) { const S = s + nx * w * m; pos.push(cx + rx * S, h + ny * w * m, cz + rz * S); edge.push(m, v); } if (i) { const k = b + i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
      if (depth < 2) for (let i = 0; i < (depth ? 2 : 6); i++) { const p = pts[Math.floor(pts.length * (0.12 + Math.random() * 0.6))], side = Math.random() < 0.5 ? -1 : 1, L = (y - y1) * (0.16 + Math.random() * 0.22); path(p[0], p[1], p[0] + side * L * (0.5 + Math.random() * 0.6), p[1] - L, power * 0.42, depth + 1); } };
    path(0, far * 0.52, (Math.random() - 0.5) * far * 0.22, -4, 1, 0); const g = fork.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 2)); g.setIndex(idx); U.boltAt.value.set(cx - camera.position.x, far * 0.42, cz - camera.position.z).normalize(); return far;
  }

  // ---------- change ----------
  let from = null, to = null, k = 1, lit = -1, kind = null, clock = 0, bolt = 14, flash = 0, wetness = 0, want = null, gust = 0, blow = 0.35, strike = 0; const still = matchMedia('(prefers-reduced-motion: reduce)').matches, mix = (a, b) => a + (b - a) * k, ca = C(0), blend = (c, a, b) => c.copy(ca.set(a)).lerp(C(b), k);
  const glow = (v) => { for (const l of probe) l.intensity = v; };
  function apply() {
    const e = k * k * (3 - 2 * k); U.k.value = e; U.fog.value.lerpVectors(from.fogV, to.fogV, k); sun.intensity = mix(from.sun, to.sun); blend(sun.color, from.sunC, to.sunC); glow(mix(from.sky, to.sky));
    scene.fog.color.setRGB(U.fog.value.x, U.fog.value.y, U.fog.value.z, THREE.SRGBColorSpace); scene.fog.near = mix(from.near, to.near); scene.fog.far = mix(from.far, to.far); horizon.material.color.setScalar(mix(from.trees, to.trees)); const steps = lite ? 4 : 8, s = Math.round(e * steps); if (s !== lit) { lit = s; relight(from, to, s / steps); }
  }
  api.set = async (next, now = false) => { // now = without the slow change
    want = next; if (next === kind) return; let s; try { s = await load(next); } catch { return; } if (want !== next || next === kind) return; if (to && k < 1) { k = 1; apply(); }
    from = now || !to ? s : to; to = s; kind = next; k = now || from === s ? 1 : 0; lit = -1; U.a.value = from.tex; U.ra.value = from.rows; U.b.value = to.tex; U.rb.value = to.rows; if (k === 1) wetness = to.wet; apply();
  };
  api.preload = () => Object.keys(KINDS).reduce((p, q) => p.then(() => load(q)).catch(() => {}), Promise.resolve());
  api.tick = (dt, camera, { inside = false, off = false } = {}) => { // off = you are in a room of its own
    if (!to) return; clock += dt; if (k < 1) { k = Math.min(1, k + dt / 16); apply(); }
    wetness += Math.sign(to.wet - wetness) * Math.min(Math.abs(to.wet - wetness), dt * (to.wet ? 0.09 : 0.03)); const fall = to.wet ? Math.max(0, (k - 0.45) / 0.55) : from.wet ? Math.max(0, 1 - k * 2) : 0; api.fall = fall; // it rains only once the clouds are there; the ground dries slowly
    U.drift.value = still ? 0 : (from.sun > 1 || to.sun > 1 ? 0 : 1) * (clock * 0.0001 % 1); look.wet.now.value = off ? 0 : wetness; look.wet.fall.value = off ? 0 : fall; look.wet.t.value = clock; R.t.value = clock; R.much.value = fall; rain.visible = veil.visible = fall > 0.01 && !off && sheltered; if (inside) veil.visible = false; splash.visible = rain.visible;
    gust = 0.5 + 0.5 * Math.sin(clock * 0.31) * Math.sin(clock * 0.73 + 1.3); blow += ((to.wet ? 0.95 + gust * 1.15 : (to.sun > 1 ? 0.3 : 0.65) * (0.6 + 0.8 * gust)) - blow) * Math.min(1, dt * 0.5); look.wind.value.z = blow; look.wind.value.w += dt * (still ? 0.25 : 0.7 + 0.35 * blow); R.wind.value.copy(look.wind.value).multiplyScalar(0.35 + 1.15 * blow); // one wind for rain, trees, grass and mist; it picks up before the rain comes
    if (to.sun > 1 && k === 1 && !still) sun.intensity = to.sun * (1 - 0.42 * Math.max(0, Math.min(1, (Math.sin(clock * 0.083 + 3.3) + Math.sin(clock * 0.037 + 4) - 0.75) * 2))); /* now and then a cloud passes before the sun */
    R.blown.value.addScaledVector(R.wind.value, dt); R.light.value.setScalar(0.62 + flash * 0.5);
    if (fall > 0.9 && (bolt -= dt) < 0) { bolt = 11 + Math.random() * 20; const far = lightning(camera); strike = still ? 0 : 1; api.onThunder?.(far / 343); } // you hear it later, by its distance
    strike = Math.max(0, strike - dt * 1.7); const beat = strike > 0.93 ? 1 : strike > 0.86 ? 0.25 : strike > 0.74 ? 0.95 : strike > 0.66 ? 0.4 : strike > 0.6 ? 0.7 : strike; flash = strike ? beat : 0; U.flash.value = flash; BOLT.amount.value = strike > 0.45 ? flash : 0; fork.visible = BOLT.amount.value > 0 && !off; if (strike > 0 || fork.lit) { fork.lit = strike > 0; glow(mix(from.sky, to.sky) * (1 + flash * 0.35)); sun.intensity = mix(from.sun, to.sun) + flash * 0.55; }
  };
  api.unseen = [dome, horizon, rain, veil, splash]; return api; // unseen = not in the water mirror: the sky there comes from the reflection map
};
