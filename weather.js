// Real photographed skies (HDRI) that light the campus, and the weather that changes between them. Each sky is one small file in sky/, loaded when it is first needed.
const Weather = ({ renderer, scene, sun, hemi, horizon, look, lite }) => {
  const KINDS = { // sunlight, light from the sky and the ground, haze, brightness of far trees, how wet
    sun: { sun: 2.9, sunC: '#ffefd6', sky: 1.85, skyC: '#e2ebf3', low: '#b3a68e', fog: '#c9d4dc', near: 220, far: 1500, trees: 1, wet: 0 },
    cloud: { sun: 0.3, sunC: '#eef2f6', sky: 2.55, skyC: '#e6eaef', low: '#a39d90', fog: '#b1b2b5', near: 150, far: 1150, trees: 0.72, wet: 0 },
    rain: { sun: 0.05, sunC: '#dfe6ee', sky: 1.75, skyC: '#c9d0d8', low: '#80807c', fog: '#85868a', near: 25, far: 560, trees: 0.45, wet: 1, gain: 1.6 },
  };
  const W = 256, H = 128, LINEAR = THREE.LinearFilter, loaded = {}, C = (c) => new THREE.Color(c), rgb = (c) => { const v = C(c).getRGB({}, THREE.SRGBColorSpace); return new THREE.Vector3(v.r, v.g, v.b); };

  // ---------- a sky file: the picture you see, and the light it gives ----------
  function decode(kind) { // RGBE light map -> numbers; the lower half becomes ground, with trees along the horizon, because that is what windows and car doors reflect
    const b = Uint8Array.from(atob(SKY[kind].light), (c) => c.charCodeAt(0)), a = new Float32Array(W * H * 4), m = KINDS[kind], lum = m.sky / 1.85, land = C('#787464').multiplyScalar(lum * 0.9), tree = C('#39512a').multiplyScalar(lum * 0.9);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4, f = 2 ** (b[i + 3] - 136) * (m.gain || 1), el = Math.PI * (0.5 - (y + 0.5) / H), top = 0.13 + 0.05 * Math.sin(x * 0.39) + 0.035 * Math.sin(x * 1.7 + 2), c = el < 0 ? land : el < top ? tree : null; // rows run upwards in a data texture
      a[j] = c ? c.r : b[i] * f; a[j + 1] = c ? c.g : b[i + 1] * f; a[j + 2] = c ? c.b : b[i + 2] * f; a[j + 3] = 1;
    }
    return a;
  }
  const load = (kind) => (loaded[kind] ||= new Promise((ok, no) => {
    const go = () => { const s = { rows: SKY[kind].rows, light: decode(kind), tex: new THREE.Texture(), ...KINDS[kind], fogV: rgb(KINDS[kind].fog) }, im = new Image(); s.tex.wrapS = THREE.RepeatWrapping; s.tex.generateMipmaps = false; s.tex.minFilter = s.tex.magFilter = LINEAR; im.onload = () => { s.tex.image = im; s.tex.needsUpdate = true; renderer.initTexture(s.tex); ok(s); }; im.onerror = no; im.src = SKY[kind].picture; SKY[kind] = null; };
    if (window.SKY?.[kind]) return go(); const t = document.createElement('script'); t.src = `sky/${kind}.js`; t.onload = go; t.onerror = () => { loaded[kind] = null; no(new Error('sky file missing: ' + kind)); }; document.head.append(t);
  }));

  // ---------- light ---------- the two skies are mixed and filtered into one reflection map, always the same texture, so materials never have to change
  const half = new Uint16Array(W * H * 4).fill(15360), mixed = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); mixed.mapping = THREE.EquirectangularReflectionMapping; mixed.minFilter = mixed.magFilter = LINEAR; mixed.wrapS = THREE.RepeatWrapping;
  const pm = new THREE.PMREMGenerator(renderer); let map = null;
  function relight(a, b, k) { for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(a[i] + (b[i] - a[i]) * k); mixed.needsUpdate = true; map = pm.fromEquirectangular(mixed, map); }
  relight(...(() => { const g = new Float32Array(half.length).fill(0.5); return [g, g]; })(), 0); scene.environment = map.texture;

  // ---------- the sky you see ----------
  const blank = new THREE.DataTexture(new Uint8Array([201, 212, 220, 255]), 1, 1); blank.needsUpdate = true;
  const U = { a: { value: blank }, b: { value: blank }, ra: { value: 1 }, rb: { value: 1 }, k: { value: 0 }, fog: { value: rgb('#c9d4dc') }, flash: { value: 0 }, drift: { value: 0 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D a, b; uniform float ra, rb, k, flash, drift; uniform vec3 fog;
      vec3 pick(sampler2D t, float rows, vec2 q) { return texture2D(t, vec2(q.x, 1.0 - min(q.y / rows, 0.985))).rgb; }
      void main() { vec3 n = normalize(d); vec2 q = vec2(atan(n.z, n.x) * 0.15915494 + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) * 0.31830989);
        vec3 c = mix(pick(a, ra, q + vec2(drift, 0.0)), pick(b, rb, q + vec2(drift, 0.0)), k); gl_FragColor = vec4(mix(fog, c, smoothstep(-0.005, 0.11, n.y)) + flash * 0.35, 1.0); }` }));
  dome.frustumCulled = false; dome.renderOrder = 3; scene.add(dome); scene.background = null; // drawn after the campus, so only where nothing hides it

  // ---------- rain ----------
  const N = lite ? 2600 : 6000, BOX = [24, 13, 24], pos = new Float32Array(N * 12), tip = new Float32Array(N * 8), idx = []; for (let i = 0; i < N; i++) { const p = [Math.random(), Math.random(), Math.random()]; for (let j = 0; j < 4; j++) { pos.set(p, (i * 4 + j) * 3); tip.set([j & 1 ? 1 : -1, j > 1 ? 1 : 0], (i * 4 + j) * 2); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('tip', new THREE.BufferAttribute(tip, 2)); rg.setIndex(idx);
  const R = { t: { value: 0 }, much: { value: 0 }, box: { value: new THREE.Vector3(...BOX) } }, rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: R, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 tip; uniform float t, much; uniform vec3 box; varying float al; varying float across;
      void main() { float fast = 9.0 + 3.0 * fract(position.x * 71.0); vec3 fall = vec3(-0.9, -fast, 0.5), p = mod(position * box + fall * t - cameraPosition, box) - box * 0.5; float far = length(p.xz);
        vec3 dir = normalize(fall), side = normalize(cross(dir, -normalize(p + vec3(0.001)))); p += dir * -tip.y * 0.62 + side * tip.x * (0.0035 + far * 0.00055); across = tip.x;
        al = much * step(fract(position.z * 37.0), much) * smoothstep(0.7, 2.2, far) * (1.0 - smoothstep(9.0, 13.0, far)) * (1.0 - tip.y * 0.8); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.0); }`,
    fragmentShader: 'varying float al; varying float across; void main() { gl_FragColor = vec4(0.82, 0.86, 0.9, al * 0.55 * (1.0 - across * across)); }' })); rain.frustumCulled = false; rain.renderOrder = 6; rain.visible = false; scene.add(rain);
  const SPLASH = lite ? 80 : 180, splash = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dfe6ec', transparent: true, opacity: 0.3, depthWrite: false }), SPLASH), drops = Array.from({ length: SPLASH }, () => ({ age: 9, life: 0.3 })), M = new THREE.Matrix4(), dir = new THREE.Vector3(); splash.frustumCulled = false; splash.renderOrder = 5; splash.visible = false; scene.add(splash);

  // ---------- change ----------
  let from = null, to = null, k = 1, lit = -1, kind = null, clock = 0, bolt = 14, flash = 0, wetness = 0, want = null; const still = matchMedia('(prefers-reduced-motion: reduce)').matches, mix = (a, b) => a + (b - a) * k, ca = C(0), blend = (c, a, b) => c.copy(ca.set(a)).lerp(C(b), k), api = { onThunder: null, get kind() { return kind; }, get wet() { return wetness; } };
  function apply() {
    const e = k * k * (3 - 2 * k); U.k.value = e; U.fog.value.lerpVectors(from.fogV, to.fogV, k); sun.intensity = mix(from.sun, to.sun); blend(sun.color, from.sunC, to.sunC); hemi.intensity = mix(from.sky, to.sky); blend(hemi.color, from.skyC, to.skyC); blend(hemi.groundColor, from.low, to.low);
    scene.fog.color.setRGB(U.fog.value.x, U.fog.value.y, U.fog.value.z, THREE.SRGBColorSpace); scene.fog.near = mix(from.near, to.near); scene.fog.far = mix(from.far, to.far); horizon.material.color.setScalar(mix(from.trees, to.trees)); const steps = lite ? 4 : 8, s = Math.round(e * steps); if (s !== lit) { lit = s; relight(from.light, to.light, s / steps); }
  }
  api.set = async (next, now = false) => { // now = without the slow change
    want = next; if (next === kind) return; let s; try { s = await load(next); } catch { return; } if (want !== next || next === kind) return; if (to && k < 1) { k = 1; apply(); }
    from = now || !to ? s : to; to = s; kind = next; k = now || from === s ? 1 : 0; lit = -1; U.a.value = from.tex; U.ra.value = from.rows; U.b.value = to.tex; U.rb.value = to.rows; if (k === 1) wetness = to.wet; apply();
  };
  api.preload = () => Object.keys(KINDS).reduce((p, q) => p.then(() => load(q)).catch(() => {}), Promise.resolve());
  api.tick = (dt, camera, { ground = null, inside = false, off = false } = {}) => { // off = you are in a room of its own
    if (!to) return; clock += dt; if (k < 1) { k = Math.min(1, k + dt / 16); apply(); }
    wetness += Math.sign(to.wet - wetness) * Math.min(Math.abs(to.wet - wetness), dt * (to.wet ? 0.09 : 0.03)); const fall = to.wet ? Math.max(0, (k - 0.45) / 0.55) : from.wet ? Math.max(0, 1 - k * 2) : 0; api.fall = fall; // it rains only once the clouds are there; the ground dries slowly
    U.drift.value = still ? 0 : (from.sun > 1 || to.sun > 1 ? 0 : 1) * (clock * 0.0001 % 1); look.wet.now.value = off ? 0 : wetness; look.wet.t.value = clock; R.t.value = clock; R.much.value = fall; rain.visible = fall > 0.01 && !inside && !off; splash.visible = rain.visible && !!ground;
    if (fall > 0.9 && (bolt -= dt) < 0) { bolt = 16 + Math.random() * 26; flash = still ? 0 : 1; api.onThunder?.(0.6 + Math.random() * 1.8); } flash = Math.max(0, flash - dt * 2.6); U.flash.value = flash; hemi.intensity = mix(from.sky, to.sky) * (1 + flash * 0.9);
    if (!splash.visible) return; camera.getWorldDirection(dir); drops.forEach((d, i) => { d.age += dt; if (d.age > d.life) { const a = Math.atan2(dir.x, -dir.z) + (Math.random() - 0.5) * 1.7, r = 1.8 + Math.random() * 11, x = camera.position.x + Math.sin(a) * r, z = -camera.position.z + Math.cos(a) * r, y = Math.random() < fall ? ground(x, z) : null; Object.assign(d, { age: 0, life: 0.22 + Math.random() * 0.16, x, z, y: y === null ? -90 : y + 0.018 }); } const s = 0.008 + (d.age / d.life) * 0.05; splash.setMatrixAt(i, M.makeScale(s, 1, s).setPosition(d.x, d.y, -d.z)); }); splash.instanceMatrix.needsUpdate = true;
  };
  return api;
};
