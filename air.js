// The air you look through: sunlight made visible between the trees, mist near the ground, and leaves that blow about.
// The campus is drawn into a picture first. Then, in a small second picture, every line of sight is walked in steps and each step asks the sun's shadow map: is the air here in the sun? The two are laid over each other.
const Air = ({ renderer, campus, lite }) => {
  const { scene, sun, look, weather } = campus, C = (v) => ({ value: v }), dot = new THREE.Vector2(), big = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = (fragmentShader, uniforms) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader }))); s.children[0].frustumCulled = false; return s; };

  // ---------- leaves on the wind ----------
  const MANY = lite ? 16 : 46, crowns = campus.crowns, shape = new THREE.Shape(); shape.moveTo(0, -0.05); shape.quadraticCurveTo(0.034, -0.012, 0, 0.055); shape.quadraticCurveTo(-0.034, -0.012, 0, -0.05); const geo = new THREE.ShapeGeometry(shape, 4); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.5); geo.computeVertexNormals(); }
  const loose = new THREE.InstancedMesh(geo, look.pbr({ roughness: 0.6, side: THREE.DoubleSide }), MANY), bits = Array.from({ length: MANY }, () => ({ t: Math.random() * 9, y: -90, rest: 0, spin: 1 + Math.random() * 3, p: Math.random() * 6 })), M = new THREE.Matrix4(), E = new THREE.Euler(), K = new THREE.Color(); loose.frustumCulled = false; loose.receiveShadow = true; bits.forEach((b, i) => loose.setColorAt(i, K.set(['#8a7a2e', '#a5822f', '#6d7f35', '#8b5e2b', '#5f7a35'][i % 5]))); scene.add(loose);
  function blow(dt, camera, ground) {
    const w = look.wind.value, cx = camera.position.x, cz = camera.position.z; bits.forEach((b, i) => {
      if ((b.t -= dt) < 0 && b.y < -50) { const near = crowns.filter((c) => Math.abs(c[0] - cx) < 22 && Math.abs(-c[1] - cz) < 22), c = near[(Math.random() * near.length) | 0]; b.t = 0.5 + Math.random() * (5 / (0.4 + w.z)); if (c) { const a = Math.random() * 6.28, r = Math.random() * 2.4 * c[2]; Object.assign(b, { x: c[0] + Math.cos(a) * r, z: -c[1] + Math.sin(a) * r, y: (3 + Math.random() * 2.4) * c[2], rest: 0 }); } }
      if (b.y > -50) { const g = ground(b.x, -b.z) + 0.012; b.p += dt * b.spin; if (b.y > g + 0.01) { b.y = Math.max(g, b.y - dt * (0.55 + 0.35 * Math.sin(b.p * 1.7))); b.x += dt * (w.x * w.z * 1.5 + Math.sin(b.p * 1.3) * 0.5); b.z += dt * (w.y * w.z * 1.5 + Math.cos(b.p) * 0.5); M.makeRotationFromEuler(E.set(Math.sin(b.p) * 1.2, b.p * 0.7, Math.cos(b.p * 0.8) * 1.2)); } else { b.rest += dt; if (w.z > 0.9) { b.x += dt * w.x * w.z * 0.5; b.z += dt * w.y * w.z * 0.5; b.y = g; } M.makeRotationFromEuler(E.set(-1.5, 0, b.p)); if (b.rest > 7) b.y = -90; else b.p -= dt * b.spin; } } else M.makeScale(0, 0, 0);
      loose.setMatrixAt(i, M.setPosition(b.x || 0, b.y, b.z || 0)); }); loose.instanceMatrix.needsUpdate = true;
  }
  if (lite) return { loose, blow, draw(world, camera) { renderer.render(world, camera); } }; // phones: no second picture

  // ---------- sunlit air ----------
  const S = 0.3, whole = new THREE.WebGLRenderTarget(16, 16, { samples: 2 }), rays = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false }); whole.depthTexture = new THREE.DepthTexture(16, 16, THREE.UnsignedIntType); whole.texture.colorSpace = THREE.SRGBColorSpace; whole.texture.internalFormat = 'RGBA8'; whole.isXRRenderTarget = true; // three.js finishes the colours of a picture marked like this just as it does for the screen
  const U = { depth: C(whole.depthTexture), shade: C(null), toShade: C(new THREE.Matrix4()), back: C(new THREE.Matrix4()), eye: C(new THREE.Vector3()), sunAt: C(new THREE.Vector3()), clip: C(new THREE.Vector2()), t: C(0), mist: C(0), wind: look.wind };
  const march = quad(`precision highp sampler2DShadow; varying vec2 q; uniform sampler2D depth; uniform sampler2DShadow shade; uniform mat4 toShade, back; uniform vec3 eye, sunAt; uniform vec2 clip; uniform vec4 wind; uniform float t, mist;
    float thick(vec3 p) { float y = max(p.y, 0.0); vec2 w = p.xz - wind.xy * t * 0.6; float puff = 0.5 + 0.5 * sin(w.x * 0.21 + 1.7 * sin(w.y * 0.13 + t * 0.05)) * sin(w.y * 0.19 + 1.3 * sin(w.x * 0.11 - t * 0.04)); return 0.0036 + mist * (0.006 * exp(-y * 0.12) + 0.05 * puff * exp(-y * 1.1)); }
    void main() { float z = texture2D(depth, q).r; vec4 h = back * vec4(vec3(q, z) * 2.0 - 1.0, 1.0); vec3 d = h.xyz / h.w - eye; float far = length(d), end = min(far, 85.0); d /= far;
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), left = 1.0, beam = 0.0, all = 0.0, fog = 0.0, was = 0.0; const int N = 10;
      for (int i = 0; i < N; i++) { float a = (float(i) + 1.0) / float(N), to = end * a * a, at = mix(was, to, jit), len = to - was; was = to; vec3 p = eye + d * at; vec4 s = toShade * vec4(p, 1.0); float lit = s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 ? texture(shade, vec3(s.xy, s.z - 0.0008)) : 1.0, k = 1.0 - exp(-thick(p) * len), b = left * (1.0 - exp(-thick(p) * len * 1.8)); beam += b * lit; all += b; fog += left * k; left *= 1.0 - k; }
      float c = dot(d, sunAt), g = 0.62, phase = 0.06 + 0.3 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5); beam *= 1.0 + 3.0 * (1.0 - beam / max(all, 1e-4)); /* where shade and sun alternate, the shafts stand out */ gl_FragColor = vec4(beam * phase, fog, far, 1.0); }`, U);
  const V = { pic: C(whole.texture), rays: C(rays.texture), depth: U.depth, clip: U.clip, px: C(new THREE.Vector2()), sunC: C(new THREE.Vector3()), fogC: C(new THREE.Vector3()), on: C(1) };
  const lay = quad(`varying vec2 q; uniform sampler2D pic, rays, depth; uniform vec2 px, clip; uniform vec3 sunC, fogC; uniform float on;
    void main() { vec3 c = texture2D(pic, q).rgb; if (on > 0.5) { float z = texture2D(depth, q).r, far = clip.x * clip.y / (clip.y - z * (clip.y - clip.x)); vec2 r = vec2(0.0); float n = 0.0; // the small picture is smoothed only where neighbours are equally far away, so rays do not leak round edges
        for (int i = 0; i < 5; i++) { vec2 o = i == 4 ? vec2(0.0) : vec2(i < 2 ? -0.8 : 0.8, i % 2 == 0 ? -0.8 : 0.8); vec4 s = texture2D(rays, q + o * px); float w = 1.0 / (0.02 + abs(s.z - far) / (far + 1.0)); r += s.xy * w; n += w; } r /= n;
        c = mix(c, fogC, min(0.85, r.y * 0.75)); vec3 b = 1.0 - exp(-sunC * r.x); c = 1.0 - (1.0 - c) * (1.0 - b); }
      gl_FragColor = vec4(c, 1.0); }`, V);
  let damp = 0;
  return { loose, blow, whole, calm: false, draw(world, camera, dt, room) { // calm = this computer is too slow for the rays
    renderer.getDrawingBufferSize(dot); const w = dot.x, h = dot.y; if (whole.width !== w || whole.height !== h) { whole.setSize(w, h); rays.setSize(Math.round(w * S), Math.round(h * S)); V.px.value.set(1 / rays.width, 1 / rays.height); }
    renderer.setRenderTarget(whole); renderer.render(world, camera); const map = sun.shadow.map, wet = weather.wet; damp = wet > damp ? Math.min(wet, damp + dt * 0.06) : Math.max(0, damp - dt * 0.011); // the air stays misty for a minute and a half after rain
    const bright = Math.max(0, sun.intensity - 0.9) / 2; // a lightning flash or a dull sky makes no rays
    V.on.value = !this.calm && !room && map && (bright > 0.05 || damp > 0.02) ? 1 : 0;
    if (V.on.value) {
      U.shade.value = map.depthTexture || map.texture; U.toShade.value.copy(sun.shadow.matrix); U.back.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse); U.eye.value.setFromMatrixPosition(camera.matrixWorld); U.sunAt.value.copy(sun.position).sub(sun.target.position).normalize(); U.clip.value.set(camera.near, camera.far); U.t.value = look.wind.value.w; U.mist.value = damp * 0.6;
      V.sunC.value.set(1, 0.86, 0.64).multiplyScalar(2.6 * bright); V.fogC.value.set(scene.fog.color.r, scene.fog.color.g, scene.fog.color.b).toArray().forEach((v, i) => V.fogC.value.setComponent(i, v ** (1 / 2.2))); renderer.setRenderTarget(rays); renderer.render(march, big);
    }
    renderer.setRenderTarget(null); renderer.render(lay, big);
  } };
};
