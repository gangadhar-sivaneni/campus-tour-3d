// Surfaces and trees. Every texture is drawn here in code; only the skies (sky/, weather.js) are photographs.
const Look = (renderer, lite) => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const texture = (c, repeat) => {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(lite ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };

  // ---------- noise ----------
  const N = 512;
  function field(cells, octaves) { // seamless noise, 0..1
    const out = new Float32Array(N * N); let amp = 1, sum = 0;
    for (let o = 0; o < octaves; o++, amp *= 0.55) {
      const n = cells << o; if (n > N) break;
      const g = Float32Array.from({ length: n * n }, rnd), k = n / N; sum += amp;
      for (let y = 0; y < N; y++) {
        const fy = y * k, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = y0 * n, b = ((y0 + 1) % n) * n;
        for (let x = 0; x < N; x++) {
          const fx = x * k, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % n;
          out[y * N + x] += amp * ((g[a + x0] * (1 - sx) + g[a + x1] * sx) * (1 - sy) + (g[b + x0] * (1 - sx) + g[b + x1] * sx) * sy);
        }
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] / sum - 0.5) * 1.7 + 0.5);
    return out;
  }
  const big = field(4, 6), mid = field(16, 5), fine = field(128, 3);
  const at = (f, x, y) => f[((y & 511) << 9) | (x & 511)];
  const paint = (fn) => canvas(N, N, (g) => {
    const im = g.createImageData(N, N), d = im.data;
    for (let i = 0; i < N * N; i++) { const c = fn(i % N, i >> 9, i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  });

  // ---------- weathered surfaces ----------
  // Fine grain, big stains and rain streaks laid over any colour in world space, so no two walls look alike.
  const grime = { value: new THREE.CanvasTexture(paint((x, y, i) => [at(fine, x, y) * 150 + mid[i] * 105, big[i] * 255, at(mid, x * 3, y >> 3) * 255])) };
  grime.value.wrapS = grime.value.wrapT = THREE.RepeatWrapping; grime.value.anisotropy = 4;
  const none = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
  // Rain and water: how wet the ground is, how hard it rains, time; `roof` = height of the highest thing at every spot, so shelter stays dry; `mirror` = the campus upside down (water.js), its matrix, and whether it is in use. Set by weather.js and water.js.
  const wet = { now: { value: 0 }, fall: { value: 0 }, t: { value: 0 }, roof: { value: none(0, 0, 0, 255) }, area: { value: new THREE.Vector4(0, 0, 1e-6, 1e-6) }, mirror: { value: none(0, 0, 0, 0) }, matrix: { value: new THREE.Matrix4() }, seen: { value: 0 } };
  const wetUniforms = (s) => Object.assign(s.uniforms, { grime, wetAll: wet.now, wetFall: wet.fall, wetT: wet.t, wetRoof: wet.roof, wetArea: wet.area, wetMirror: wet.mirror, wetMatrix: wet.matrix, wetSeen: wet.seen });
  const WATER = `varying vec3 vG; uniform sampler2D grime, wetRoof, wetMirror; uniform float wetT;
    #ifdef DRY
      const float wetAll = 0.0, wetFall = 0.0, wetSeen = 0.0; // on dry days the rain is left out of the program altogether
    #else
      uniform float wetAll, wetFall, wetSeen;
    #endif
    uniform vec4 wetArea; uniform mat4 wetMatrix;
    float hash1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    vec2 rings(vec2 p, float t) { // drops falling on water: rings that spread and fade, three sizes of them
      vec2 n = vec2(0.0); for (int k = 0; k < 3; k++) { vec2 q = p * (2.3 + float(k) * 1.45) + float(k) * 7.31, c = floor(q); float h = hash1(c), a = t * (0.75 + 0.5 * h) + h * 9.0, age = fract(a), r2 = hash1(c + floor(a) * 1.7); vec2 d = fract(q) - 0.5 - 0.22 * (vec2(r2, fract(r2 * 17.3)) - 0.5); float r = length(d) + 1e-4, w = r - age * 0.38; n += d / r * sin(w * 62.0) * smoothstep(0.1, 0.0, abs(w)) * (1.0 - age) * (1.0 - age); } return n; }
    float dryAt(vec2 p, float y) { float s = 0.0; vec2 j = (texture2D(grime, p * 0.7).rb - 0.5) * 1.1; for (int i = 0; i < 2; i++) { vec2 q = (p + (i == 0 ? j : -j.yx) - wetArea.xy) * wetArea.zw; s += smoothstep(0.5, 1.2, texture2D(wetRoof, q).r - y); } return s * 0.5; }
    vec4 mirrorAt(vec3 p, vec2 push) { vec4 m = wetMatrix * vec4(p, 1.0); vec2 q = m.xy / m.w + push; vec2 e = smoothstep(vec2(0.0), vec2(0.04), q) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - q); vec4 c = texture2D(wetMirror, clamp(q, 0.002, 0.998)); return vec4(c.rgb, c.a * e.x * e.y * wetSeen); }`; // sky shows where the mirror is empty
  // Physically based material: roughness decides how sharply it mirrors the HDRI sky. The soft light from the sky comes from the hemisphere light, and only the sky map is mirrored (three.js would also mirror the hemisphere light as a flat white sky).
  const mirrorOnly = '#ifdef RE_IndirectSpecular\nradiance = vec3(0.0);\n#endif\n' + THREE.ShaderChunk.lights_fragment_maps.replace(/irradiance\s*\+=\s*getIBLIrradiance[^;]*;/i, ''), pbr = (o, more) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.8, ...o }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', mirrorOnly); more?.(s); }; m.customProgramCacheKey = () => 'pbr'; return m; };
  // Relief: a normal map worked out from the picture itself (dark joints and cracks lie low, pale stones stand out). slope = how steep it is on average.
  function reliefOf(c, slope, size = lite ? 256 : 512) {
    const s = canvas(size, size, (g) => g.drawImage(c, 0, 0, size, size)), g = s.getContext('2d'), im = g.getImageData(0, 0, size, size), d = im.data, h = new Float32Array(size * size), m = size - 1, nx = new Float32Array(h.length), ny = new Float32Array(h.length); let sum = 0;
    for (let i = 0; i < h.length; i++) h[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    const H = (x, y) => h[(y & m) * size + (x & m)]; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; nx[i] = 2 * (H(x - 1, y) - H(x + 1, y)) + H(x - 1, y - 1) - H(x + 1, y - 1) + H(x - 1, y + 1) - H(x + 1, y + 1); ny[i] = 2 * (H(x, y + 1) - H(x, y - 1)) + H(x - 1, y + 1) - H(x - 1, y - 1) + H(x + 1, y + 1) - H(x + 1, y - 1); sum += nx[i] ** 2 + ny[i] ** 2; }
    const k = slope / (Math.sqrt(sum / h.length) || 1); for (let i = 0; i < h.length; i++) { const x = clamp(nx[i] * k, -2, 2), y = clamp(ny[i] * k, -2, 2), l = Math.hypot(x, y, 1); d[i * 4] = (x / l) * 127 + 128; d[i * 4 + 1] = (y / l) * 127 + 128; d[i * 4 + 2] = 127 / l + 128; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); const t = texture(s, true); t.colorSpace = THREE.NoColorSpace; return t;
  }
  const plaster = { value: reliefOf(grime.value.image, 0.11) }; // fine unevenness for every wall, kerb and slab without a picture of its own
  function surface(o = {}, { grain = 1, foot = true, close = false, road = false, relief = null } = {}) { // close = grit you can see at your feet; with vertex colours it also frays the edge of a patch
    const m = pbr({ envMapIntensity: 0.75, ...o }, (s) => {
      wetUniforms(s); s.uniforms.relief = relief ? { value: relief } : plaster;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
        #endif
        vG = (modelMatrix * gw).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D relief; ' + WATER)
      .replace(mirrorOnly, mirrorOnly + '\nif (wet > 0.0 && up) { irradiance *= 1.0 - wet * mix(0.1, 0.5, puddle); radiance *= 1.0 + 0.35 * puddle * wet; vec4 m = mirrorAt(vG, wave * 0.045 / (1.0 + 0.12 * length(vViewPosition))); radiance = mix(radiance, m.rgb * 1.15, m.a * wet * mix(0.3, 1.0, puddle)); }') // water lets little soft light back out: it mirrors
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (0.5 - grain) * 0.16, 0.05, 1.0); if (up) roughnessFactor = mix(roughnessFactor, mix(0.36, 0.04, puddle), wet); else roughnessFactor = mix(roughnessFactor, 0.34, wet * (0.35 + 0.65 * trickle));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 b = texture2D(relief, ${relief && o.map ? 'vMapUv' : 'gu * 0.43'}).xyz * 2.0 - 1.0; b.xy *= 1.0 - 0.96 * puddle * wet; if (up && wet > 0.0) b.xy += vec2(wave.x, -wave.y) * mix(0.1, 0.32, puddle) * wet;
          vec3 w = up ? vec3(b.x, 0.0, -b.y) : gn.x > gn.z ? vec3(0.0, b.y, b.x) : vec3(b.xy, 0.0); normal = normalize(normal + (viewMatrix * vec4(w, 0.0)).xyz); }`).replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gn = abs(normalize(cross(dFdx(vG), dFdy(vG))));
        bool up = gn.y > 0.6; vec2 gu = up ? vG.xz : (gn.x > gn.z ? vG.zy : vG.xy);
        float wet = 0.0, trickle = 0.0; vec2 wave = vec2(0.0); if (wetAll > 0.0) { vec3 gs = normalize(cross(dFdx(vG), dFdy(vG))); if (dot(gs, cameraPosition - vG) < 0.0) gs = -gs; wet = wetAll * (1.0 - dryAt(vG.xz + (up ? vec2(0.0) : gs.xz * 0.9), vG.y)); // under a roof the ground stays dry
          if (up) { float far = length(cameraPosition - vG); if (wetFall > 0.0 && far < 22.0) wave = rings(vG.xz, wetT) * wetFall * (1.0 - smoothstep(12.0, 22.0, far)); wave += (texture2D(grime, vG.xz * 0.9 + wetT * vec2(0.05, 0.035)).rb - 0.5) * 0.09; } else trickle = smoothstep(0.55, 0.75, texture2D(grime, vec2(gu.x * 0.9, gu.y * 0.05 + wetT * 0.03 * wetFall)).r); }
        float stain = texture2D(grime, gu * 0.017).g, grain = texture2D(grime, gu * ${close ? '2.3' : '0.31'}).r;
        float puddle = wet > 0.0 && up ? smoothstep(0.49, 0.59, texture2D(grime, vG.xz * 0.023 + 0.2).g * 0.72 + texture2D(grime, vG.xz * 0.12).r * 0.28) : 0.0; if (up) diffuseColor.rgb *= 1.0 - wet * mix(0.34, 0.6, puddle); else diffuseColor.rgb *= 1.0 - wet * (0.14 + 0.16 * trickle);
        diffuseColor.rgb *= (0.85 + 0.27 * stain) * mix(1.0, 0.86 + 0.27 * grain, ${grain.toFixed(2)});
        ${close ? 'diffuseColor.rgb *= 0.84 + 0.32 * grain;' : ''}${close && o.vertexColors ? 'diffuseColor.a = smoothstep(0.3, 0.72, diffuseColor.a + (texture2D(grime, gu * 0.09).r - 0.5) * 0.9 + (stain - 0.5) * 0.5);' : ''}
        ${road ? `{ // worn tarmac: damp patches with sharp edges, paler repairs, a dusty bloom
          float a = texture2D(grime, gu * 0.047).g * 0.62 + texture2D(grime, gu * 0.19).r * 0.38, b = texture2D(grime, gu.yx * 0.031 + 0.37).g * 0.7 + texture2D(grime, gu * 0.13).r * 0.3;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.86, 0.86), smoothstep(0.55, 0.66, a) * 0.8) * mix(vec3(1.0), vec3(1.08, 1.065, 1.04), smoothstep(0.56, 0.66, b));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.27, 0.2), smoothstep(0.5, 0.8, texture2D(grime, gu * 0.083 + 0.61).g) * 0.16); }` : ''}
        ${foot ? `if (!up) { diffuseColor.rgb *= 1.0 - 0.16 * texture2D(grime, vec2(gu.x * 0.09, gu.y * 0.012)).b; diffuseColor.rgb *= mix(vec3(0.74, 0.7, 0.64), vec3(1.0), smoothstep(-0.1, 1.5, vG.y)); }` : ''}`);
    }); m.userData.surface = true;
    m.customProgramCacheKey = () => `surface${grain}${foot}${close}${road}${!!o.vertexColors}${!!relief}`;
    return m;
  }

  // ---------- open water ---------- ponds and the fountain: slow waves, rain rings, the mirrored campus, and the water's own colour where you look straight down
  function water(color, { waves = 1 } = {}) {
    const m = pbr({ color, roughness: 0.03, envMapIntensity: 1 }, (s) => {
      wetUniforms(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + WATER).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 wave = ((texture2D(grime, vG.xz * 0.21 + wetT * vec2(0.018, 0.012)).rb + texture2D(grime, vG.zx * 0.34 - wetT * vec2(0.013, 0.021)).br) - 1.0) * ${(0.1 * waves).toFixed(3)}; if (wetFall > 0.0) wave += rings(vG.xz, wetT) * wetFall * 0.5; normal = normalize((viewMatrix * vec4(wave.x, 1.0, wave.y, 0.0)).xyz);`)
        .replace(mirrorOnly, mirrorOnly + '\n{ vec4 m = mirrorAt(vG, wave * 0.11); radiance = mix(radiance, m.rgb * 1.1, m.a); }');
    }); m.customProgramCacheKey = () => 'water' + waves; return m;
  }

  // ---------- indoor light ----------
  // Rooms of the main block are lit by their own ceiling lamps, not by the sky. From outdoors they look dim; as you step in, your eye adjusts (adapt).
  // frame: o = corner of the building, u = along the front, n = out of the front (three.js axes). Lamps hang on a 3.1 m grid.
  const adapt = { value: 0.4 }, LAMP = { u: 3.1, corridor: -1.6, room: -4.7, row: 3 };
  function indoor(o, frame, { shine = 0 } = {}) {
    const m = new THREE.MeshBasicMaterial(o);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { grime, adapt, fo: { value: frame.o }, fu: { value: frame.u }, fn: { value: frame.n } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', `#include <project_vertex>
        vec4 gw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw;
        #endif
        vG = (modelMatrix * gw).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vG; uniform sampler2D grime; uniform float adapt; uniform vec3 fo, fu, fn;
        float lampRow(float d) { return d > -3.24 ? ${LAMP.corridor.toFixed(1)} : ${LAMP.room.toFixed(1)} - ${LAMP.row.toFixed(1)} * clamp(floor((-3.2 - d) / ${LAMP.row.toFixed(1)}), 0.0, 2.0); }`).replace('#include <opaque_fragment>', `
        vec3 g = vG - fo, q = vec3(dot(g, fu), vG.y, dot(g, fn)), wn = normalize(cross(dFdx(vG), dFdy(vG))), k = vec3(dot(wn, fu), wn.y, dot(wn, fn));
        float up = step(3.47, q.y), low = mix(0.3, 3.52, up), top = mix(3.4, 6.86, up);
        vec3 l = vec3((floor(q.x / ${LAMP.u}) + 0.5) * ${LAMP.u}, top, lampRow(q.z)) - q; float r2 = dot(l, l);
        float pool = max(0.0, dot(k, l) / sqrt(r2)) / (r2 * 0.4 + 0.9), day = exp(min(0.0, q.z) * 0.34) * (0.4 + 0.6 * max(0.0, k.z));
        vec3 lit = vec3(0.6, 0.6, 0.585) + vec3(1.0, 0.95, 0.86) * pool * 0.95 + vec3(0.78, 0.88, 1.0) * day * 0.3;
        if (k.y < -0.5) lit = vec3(0.86, 0.86, 0.83) + 0.12 * day;
        else if (k.y < 0.5) lit *= mix(0.7, 1.0, smoothstep(-0.05, 0.5, q.y - low)) * mix(0.84, 1.0, smoothstep(0.0, 0.5, top - q.y));
        float grain = texture2D(grime, (abs(k.y) > 0.5 ? q.xz : vec2(q.x + q.z, q.y)) * 0.23).g; lit *= 0.94 + 0.12 * grain;
        outgoingLight *= lit;
        ${shine ? `{ // polished stone mirrors the lamps, the white ceiling and the daylight at the front
          vec3 v = normalize(vG - cameraPosition), r = vec3(dot(v, fu), abs(v.y), dot(v, fn)); float t = (top - q.y) / max(r.y, 0.04), c = 1.0 - r.y;
          vec2 h = q.xz + r.xz * t; vec2 w = vec2((fract(h.x / ${LAMP.u}) - 0.5) * ${LAMP.u}, h.y - lampRow(h.y));
          float soft = 0.1 + 0.05 * t, glow = exp(-dot(w, w) / (soft * soft * 6.0)), wall = q.z > -3.24 ? smoothstep(-3.9, -2.9, h.y) : 1.0;
          vec3 mirror = mix(vec3(0.5), vec3(0.78), wall) + vec3(2.4, 2.3, 2.1) * glow * wall + vec3(0.9, 1.0, 1.1) * smoothstep(0.0, 2.5, h.y);
          outgoingLight = mix(outgoingLight, mirror, ${shine.toFixed(2)} * (0.1 + 0.9 * c * c * c * c)); }` : ''}
        outgoingLight *= adapt;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `indoor${shine}`;
    return m;
  }

  // ---------- ground ----------
  const strokes = (c, n, len, colours, alpha = 0.5) => { const g = c.getContext('2d'); g.lineWidth = 1.1; for (let i = 0; i < n; i++) { const x = rnd() * N, y = rnd() * N, a = -1.57 + (rnd() - 0.5) * 2.2, l = len * (0.5 + rnd()); g.globalAlpha = alpha * (0.4 + rnd() * 0.6); g.strokeStyle = colours[(rnd() * colours.length) | 0]; for (const dx of [0, x > N - 20 ? -N : 0]) { g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } g.globalAlpha = 1; return c; };
  const blend = (cols, warp = 1) => { const c = cols.map(hex); return paint((x, y, i) => { const a = ease(0.3, 0.7, mid[i]), b = ease(0.35, 0.75, big[i]), f = 0.8 + 0.4 * fine[i] * warp; return [0, 1, 2].map((k) => mix(mix(c[0][k], c[1][k], a * 0.6), c[2][k], b * 0.25) * f); }); };
  const stones = (c, n, cols, r = 1.6) => { const g = c.getContext('2d'); for (let i = 0; i < n; i++) { g.globalAlpha = 0.35 + rnd() * 0.5; g.fillStyle = cols[(rnd() * cols.length) | 0]; g.beginPath(); g.ellipse(rnd() * N, rnd() * N, r * (0.4 + rnd()), r * (0.3 + rnd() * 0.7), rnd() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; return c; };
  const blocks = (nx, ny, colour, joint = '#6f6a62', bond = true) => { const c = blend(['#8f8a80', '#a09a8f', '#857f75']), g = c.getContext('2d'), w = N / nx, h = N / ny; for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) { const x = (i + (bond && j % 2 ? 0.5 : 0)) * w; g.globalAlpha = 0.86; seed = 9973 + ((i + nx) % nx) * 131 + j * 7919; rnd(); g.fillStyle = colour(((i + nx) % nx), j); for (const dx of i < 0 || i === nx - 1 ? [0, N] : [0]) { g.fillRect(x + dx + 1, j * h + 1, w - 2, h - 2); } } g.globalAlpha = 0.5; g.strokeStyle = joint; g.lineWidth = 1.4; for (let j = 0; j < ny; j++) { g.beginPath(); g.moveTo(0, j * h); g.lineTo(N, j * h); g.stroke(); for (let i = 0; i <= nx; i++) { const x = (i + (bond && j % 2 ? 0.5 : 0)) * w; g.beginPath(); g.moveTo(x, j * h); g.lineTo(x, (j + 1) * h); g.stroke(); } } g.globalAlpha = 1; seed = 4242; return c; };
  const crack = (c, n) => { const g = c.getContext('2d'); g.strokeStyle = '#3d3b38'; for (let i = 0; i < n; i++) { let x = 80 + rnd() * 350, y = 80 + rnd() * 350, a = rnd() * 6.28; g.lineWidth = 0.6 + rnd() * 0.8; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; return c; };
  const pick = (l) => l[(rnd() * l.length) | 0];
  const GROUND = { // [metres one tile covers, drawing]
    earth: [9, () => stones(strokes(blend(['#86724f', '#988362', '#73733f']), 1800, 7, ['#7c7f43', '#9a9558', '#66713a']), 900, ['#b9a88a', '#6f5f45'])],
    dry: [8, () => stones(strokes(blend(['#8f7650', '#a58a5f', '#7c7843']), 2600, 9, ['#8f8a4a', '#b3a565', '#6d7038']), 500, ['#b09c7c'])],
    field: [8, () => strokes(blend(['#62702f', '#7f8a44', '#8d8a50']), 5200, 11, ['#5a6d2a', '#8f9a4b', '#74843a', '#a39f5c'])],
    soil: [7, () => stones(blend(['#b48f62', '#c9a679', '#a5815a']), 1500, ['#d3b78e', '#8c6c49', '#a08466'])],
    lawn: [4, () => strokes(blend(['#46692a', '#557a33', '#64803c'], 1.1), 11000, 10, ['#3a5d23', '#64893c', '#769849', '#4d7230', '#859f58'], 0.6)],
    turf: [5, () => strokes(blend(['#4a6e2f', '#587c38', '#6c8441'], 1.1), 9500, 8, ['#3f6129', '#66893f', '#76934b', '#858f52'], 0.55)],
    clay: [6, () => stones(blend(['#a9643a', '#bd7747', '#98573a']), 900, ['#cf9266', '#86492e'])],
    concrete: [5, () => { const c = crack(stones(blend(['#aa9e8b', '#b8ac99', '#998d7a']), 700, ['#c6bba9', '#897d6b'], 1), 4), g = c.getContext('2d'); g.strokeStyle = '#6e6a62'; g.globalAlpha = 0.55; g.lineWidth = 2; g.strokeRect(0, 0, N, N); return c; }],
    asphalt: [11, () => { // smooth grey-brown tarmac: fine grit, long thin cracks and tar-filled joints
      const c = crack(stones(blend(['#a39482', '#aa9b89', '#9a8b79'], 0.3), 2600, ['#ad9f8d', '#928472', '#b3a592'], 0.75), 3), g = c.getContext('2d'); g.strokeStyle = '#4a443d';
      for (let i = 0; i < 2; i++) { const y = 90 + i * 250 + rnd() * 24, a = rnd() * 40 - 20; g.globalAlpha = 0.42; g.lineWidth = 0.7 + rnd() * 0.7; g.beginPath(); for (let x = 0; x <= N; x += 16) g[x ? 'lineTo' : 'moveTo'](x, y + a * Math.sin((x / N) * 6.2832) + (x % N ? (rnd() - 0.5) * 5 : 0)); g.stroke(); } g.globalAlpha = 1; return c; }],
    weave: [1.6, () => { // rose and grey bricks laid in pairs, as on the path by "I love MLRIT"
      const c = blend(['#9b8f86', '#a59a90', '#8d827a']), g = c.getContext('2d'), s = 64, rose = ['#a9786a', '#b3816f', '#a06f62'], ash = ['#8f8b83', '#99958c', '#85817a'];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (let k = 0; k < 2; k++) { const flat = (x + y) % 2; g.globalAlpha = 0.82; g.fillStyle = pick((flat ? (x >> 1) + y : x + (y >> 1)) % 2 ? rose : ash); g.fillRect(x * s + (flat ? 1 : k * 32 + 1), y * s + (flat ? k * 32 + 1 : 1), flat ? 62 : 30, flat ? 30 : 62); }
      g.globalAlpha = 1; return c; }],
    footpath: [1.9, () => { const c = blend(['#a85a45', '#b3654e', '#9c513e']), g = c.getContext('2d'); g.globalAlpha = 0.3; g.strokeStyle = '#6d3527'; g.lineWidth = 2; for (let i = 0; i <= 512; i += 85.33) { g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); } g.globalAlpha = 1; return c; }], // red walk beside the cricket ground
    path: [4, () => stones(blend(['#a3885f', '#b79c72', '#947a54']), 900, ['#c8b28c', '#7d6748'])],
    redearth: [6, () => stones(blend(['#b98a62', '#c89a72', '#ad7b53']), 900, ['#d8b08a', '#9b6a45'])], // the sandy red earth of the volleyball courts
    yard: [2.2, () => blocks(10, 20, () => pick(['#82746a', '#8c7e73', '#786a60', '#95877b', '#857469']))], // brown-grey bricks of the open auditorium
    dust: [7, () => stones(blend(['#b99a78', '#c9ad8a', '#ab8c6b']), 1700, ['#d6bf9f', '#94785a', '#a98d6d'], 1.3)],
    worn: [7, () => crack(stones(blend(['#8f867a', '#a1978a', '#ab9273']), 4200, ['#aa9e8d', '#7d7468', '#b19c80'], 1.1), 8)],
    zig: [1.8, () => GROUND.uni[1](['#a2675a', '#b0776a', '#98605a', '#8d8c92', '#9b98a0', '#a9877a'])], // red and grey ones on the lane behind the main block
    uni: [1.8, (tones = ['#a37f65', '#ad8a6e', '#94705a', '#b4937a', '#9b7d6a', '#a88a74']) => { // tan interlocking pavers with wavy edges, as round the seats in front of the main block
      const c = blend(['#a5846a', '#b08e72', '#94745c']), g = c.getContext('2d'), w = 64, h = 32, wave = (x) => Math.abs(((x / 32) % 2) - 1) * 9 - 4.5, edge = (x0, x1, y) => { const p = []; for (let x = x0; x <= x1; x += 8) p.push([x, y + wave(x + 512)]); return p; };
      for (let j = 0; j <= 16; j++) for (let i = -1; i < 8; i++) { const x = i * w + (j % 2 ? 32 : 0), y = j * h - 16, q = [...edge(x + 1.2, x + w - 1.2, y + 1.2), ...edge(x + 1.2, x + w - 1.2, y + h - 1.2).reverse()]; seed = 7001 + ((i + 8) % 8) * 37 + (j % 16) * 911; rnd(); g.globalAlpha = 0.55; g.fillStyle = pick(tones); for (const d of [0, 512]) { g.beginPath(); q.forEach((v, k) => g[k ? 'lineTo' : 'moveTo'](v[0] + d, v[1])); g.closePath(); g.fill(); g.strokeStyle = '#5d4838'; g.lineWidth = 1.7; g.stroke(); } }
      g.globalAlpha = 1; seed = 4242; return c; }],
    stamp: [1.2, () => { const c = blend(['#7d5b49', '#8a6652', '#6c4d3d']), g = c.getContext('2d'); g.lineWidth = 3; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const a = x * 128 + 64, b = y * 128 + 64; for (const [r, col] of [[52, '#5a3e30'], [38, '#9c7862'], [24, '#5a3e30'], [10, '#9c7862']]) { g.globalAlpha = 0.6; g.strokeStyle = col; g.beginPath(); g.arc(a, b, r, 0, 7); g.stroke(); } g.globalAlpha = 0.7; g.strokeStyle = '#4b3428'; g.strokeRect(x * 128, y * 128, 128, 128); } g.globalAlpha = 1; return c; }],
    paver: [2.4, () => blocks(9, 18, () => pick(['#985f52', '#8e564b', '#a06c5d', '#9c968c', '#a6a096', '#918b82', '#94594d', '#a49a8d']))], // red and grey bricks, as at the hospital porch
    slab: [3.6, () => blocks(4, 8, () => pick(['#96918a', '#a39e95', '#8b8780', '#aca79d', '#99918a']))],
    tile: [2, () => blocks(3, 3, () => pick(['#8f9793', '#99a19d', '#878f8b']), '#54524e', false)],
    brick: [1.6, () => blocks(7, 20, () => pick(['#a04a33', '#a9553b', '#8f412d', '#b2614a']), '#c0b3a2')],
  };
  const FEEL = { // [how uneven, how rough]
    earth: [0.32, 0.95], dry: [0.38, 0.95], field: [0.42, 0.95], soil: [0.3, 0.95], lawn: [0.5, 0.9], turf: [0.42, 0.9], clay: [0.24, 0.92], concrete: [0.14, 0.78], asphalt: [0.2, 0.8], weave: [0.2, 0.7], footpath: [0.16, 0.72], path: [0.26, 0.92], redearth: [0.24, 0.95],
    yard: [0.2, 0.7], dust: [0.28, 0.95], worn: [0.26, 0.86], zig: [0.24, 0.7], uni: [0.24, 0.72], stamp: [0.22, 0.6], paver: [0.24, 0.7], slab: [0.16, 0.62], tile: [0.1, 0.4], brick: [0.28, 0.82],
  };
  const made = {};
  // The kerbed roads lie lower than the ground beside them. `sunk` = a picture of those roads (red = tarmac, green = concrete, blue = a hole for a lower floor); ordinary ground is cut away there, and the road surface is drawn only there.
  const sunk = { map: { value: null }, box: { value: new THREE.Vector4(0, 0, 0, 0) } }, KEEP = { out: 'max(k.r, max(k.g, k.b)) > 0.5', edge: 'max(max(texture2D(sunkMap, q + vec2(0.34, 0.0) * sunkBox.zw).r, texture2D(sunkMap, q - vec2(0.34, 0.0) * sunkBox.zw).r), max(texture2D(sunkMap, q + vec2(0.0, 0.34) * sunkBox.zw).r, texture2D(sunkMap, q - vec2(0.0, 0.34) * sunkBox.zw).r)) + max(k.r, max(k.g, k.b)) > 0.5', road: 'k.r < 0.5', park: 'k.g < 0.5 || k.r > 0.5' };
  const clip = (m, mode) => { const before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s) => { before(s); s.uniforms.sunkMap = sunk.map; s.uniforms.sunkBox = sunk.box; s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D sunkMap; uniform vec4 sunkBox;
    void main() { { vec2 q = (vec2(vG.x, -vG.z) - sunkBox.xy) * sunkBox.zw; vec4 k = q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture2D(sunkMap, q) : vec4(0.0); if (${KEEP[mode]}) discard; }`); }; m.customProgramCacheKey = () => key + mode; return m; };
  const ground = (kind, mode = 'out') => made[kind + mode] ||= (() => { const [metres, draw] = GROUND[kind], pic = draw(), t = texture(pic, true), [slope, roughness] = FEEL[kind] || [0.24, 0.85], n = reliefOf(pic, slope); t.repeat.set(1 / metres, 1 / metres); const m = surface({ map: t, roughness }, { relief: n, grain: kind === 'asphalt' ? 0.2 : 0.35, foot: false, close: true, road: kind === 'asphalt' }); if (mode === 'free') return m; return clip(m, mode); })();
  const fringe = (kind) => made[kind + '~'] ||= clip(surface({ map: ground(kind).map, roughness: 0.92, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }, { grain: 0.35, foot: false, close: true }), 'edge'); // edge = also keeps clear of the kerb beside a road

  // ---------- lighter shapes ---------- for things far away: points closer together than one dot on the screen become one
  function coarse(g, cell) {
    const P = g.attributes.position, N = g.attributes.normal, more = Object.keys(g.attributes).filter((k) => k !== 'position' && k !== 'normal'), ix = g.index?.array, n = ix ? ix.length : P.count, spots = new Map(), at = [], of = new Int32Array(P.count), ids = new Map(), pick = [], nor = [], id = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)], m = [N.getX(i), N.getY(i), N.getZ(i)], k = p.map((v) => Math.round(v / cell)).join(); let c = spots.get(k); if (c === undefined) { spots.set(k, c = at.length); at.push([0, 0, 0, 0]); } p.forEach((v, j) => { at[c][j] += v; }); at[c][3]++; of[i] = c;
      let q = c + '|' + m.map(Math.round); for (const k of more) { const t = g.attributes[k]; for (let j = 0; j < t.itemSize; j++) q += ',' + Math.round(t.getComponent(i, j) * (k === 'uv' ? 48 : 12)); } let v = ids.get(q); if (v === undefined) { ids.set(q, v = pick.length); pick.push(i); nor.push([0, 0, 0]); } id[i] = v; m.forEach((x, j) => { nor[v][j] += x; });
    }
    const idx = [], had = new Set(); for (let i = 0; i < n; i += 3) { const t = [i, i + 1, i + 2].map((j) => (ix ? ix[j] : j)), [a, b, c] = t.map((v) => of[v]); if (a === b || b === c || a === c) continue; const w = t.map((v) => id[v]), s = w.join(); if (!had.has(s)) { had.add(s); idx.push(...w); } }
    const o = new THREE.BufferGeometry(), set = (k, a, size) => o.setAttribute(k, new THREE.Float32BufferAttribute(a, size)); set('position', pick.flatMap((i) => at[of[i]].slice(0, 3).map((v) => v / at[of[i]][3])), 3); set('normal', nor.flatMap((v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }), 3); for (const k of more) { const t = g.attributes[k]; set(k, pick.flatMap((i) => Array.from({ length: t.itemSize }, (_, j) => t.getComponent(i, j))), t.itemSize); } o.setIndex(idx); return o;
  }

  // ---------- trees ----------
  // A crown is a cloud of leaf cards. Cards are shaded as if they were on a round crown, which is what makes them read as foliage.
  function cutout(size, draw, edge) { // keeps the leaf colour under transparent pixels, so edges do not turn black in the distance
    const c = canvas(size, size, draw), im = c.getContext('2d').getImageData(0, 0, size, size), d = new Uint8Array(im.data.buffer), e = hex(edge);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; if (d[i + 3] < 12) { d[i] = e[0]; d[i + 1] = e[1]; d[i + 2] = e[2]; } }
    const t = new THREE.DataTexture(d, size, size); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.relief = reliefOf(c, 0.5, 256); return t; // relief = the blades and leaves stand up from the card
  }
  const leafMap = cutout(lite ? 256 : 512, (g, s) => { // twigs with pointed leaves on both sides, darker ones behind and sunnier ones in front
    const k = s / 512, leaf = (x, y, a, l, q) => {
      const h = (rnd() < 0.05 ? 58 : 82) + rnd() * 20, t = 27 + rnd() * 16, v = 11 + q * 17 + rnd() * 7, w = l * (0.27 + rnd() * 0.06); g.save(); g.translate(x, y); g.rotate(a); g.scale(1, 0.75 + rnd() * 0.35);
      for (const m of [-1, 1]) { const f = g.createLinearGradient(0, 0, l, 0); f.addColorStop(0, `hsl(${h} ${t}% ${v + (m > 0 ? 4 : 0) - 3}%)`); f.addColorStop(1, `hsl(${h - 6} ${t + 5}% ${v + (m > 0 ? 9 : 4)}%)`); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.18, m * w * 1.25, l * 0.62, m * w * 1.05, l, 0); g.closePath(); g.fill(); } // two halves folded along the rib
      g.strokeStyle = `hsl(${h - 8} 34% ${v + 19}% / .75)`; g.lineWidth = 1.3 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.95, 0); g.stroke(); g.lineWidth = 0.6 * k; g.globalAlpha = 0.5; g.beginPath(); for (let e = 0.2; e < 0.8; e += 0.16) for (const m of [-1, 1]) { g.moveTo(l * e, 0); g.lineTo(l * (e + 0.17), m * w * 0.62 * (1.1 - Math.abs(e - 0.4))); } g.stroke(); g.restore();
    };
    for (let i = 0, n = 26; i < n; i++) { const q = i / n, a = i * 2.39996 + rnd() * 0.5, r0 = s * (0.02 + rnd() * 0.2), len = s * (0.17 + rnd() * 0.09); let x = s / 2 + Math.cos(a) * r0, y = s / 2 + Math.sin(a) * r0, d = a + (rnd() - 0.5) * 0.7; const steps = 7, bend = (rnd() - 0.5) * 0.16;
      for (let e = 0; e <= steps; e++) { const x1 = x + (Math.cos(d) * len) / steps, y1 = y + (Math.sin(d) * len) / steps, l = k * (41 - e * 1.6 + rnd() * 9); g.strokeStyle = `hsl(48 24% ${20 + q * 14}%)`; g.lineWidth = (2.6 - e * 0.25) * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); if (e < steps) leaf(x, y, d + (e % 2 ? 1 : -1) * (0.75 + rnd() * 0.35), l, q); else leaf(x, y, d, l, q); x = x1; y = y1; d += bend; } }
  }, '#33491f');
  const bloomMap = cutout(256, (g, s) => { // bougainvillea: papery pink bracts over a few green leaves
    for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * s * 0.41, q = i / 420, pink = rnd() < 0.15 + q * 0.55, l = pink ? 5 + rnd() * 4 : 9 + rnd() * 6; g.save(); g.translate(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); g.rotate(rnd() * 6.283); g.fillStyle = pink ? `hsl(${322 + rnd() * 16} ${46 + rnd() * 14}% ${38 + q * 16 + rnd() * 10}%)` : `hsl(${90 + rnd() * 20} 34% ${18 + rnd() * 12}%)`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l, l, 0); g.quadraticCurveTo(0, l, -l, 0); g.fill(); g.restore(); }
  }, '#8f2f62');
  const frondMap = cutout(256, (g, s) => { // base of the frond on the left, tip on the right
    for (let i = 0; i < 38; i++) for (const u of [-1, 1]) {
      const t = i / 38, x = 8 + t * (s - 42), l = s * 0.47 * Math.sin(Math.min(1, t * 1.15 + 0.3) * 2.72);
      g.fillStyle = `hsl(${74 + rnd() * 18} ${36 + rnd() * 12}% ${21 + rnd() * 13}%)`; g.beginPath(); g.moveTo(x - 1.5, s / 2); g.quadraticCurveTo(x + 9, s / 2 + u * l * 0.55, x + 27 + 6 * t, s / 2 + u * l); g.quadraticCurveTo(x + 15, s / 2 + u * l * 0.5, x + 4.5, s / 2); g.fill();
    }
    g.fillStyle = '#6f7a3c'; g.fillRect(0, s / 2 - 2.5, s - 22, 5);
  }, '#3c5122');
  // The wind moves everything that grows: whole trees lean and come back, gusts pass over the campus, leaves tremble. x, y = direction, z = strength, w = time; set by weather.js.
  const wind = { value: new THREE.Vector4(-0.87, 0.49, 0.35, 0) }, SWAY = `uniform vec4 wind; vec3 sway(vec3 p, mat4 m, float tremble) {
    float s2 = dot(m[0].xyz, m[0].xyz), h = max(0.0, p.y) * sqrt(s2), a = wind.w * 1.35 - dot(m[3].xz, wind.xy) * 0.22 + m[3].x * 0.07; vec3 w = (m * vec4(p, 1.0)).xyz, d = vec3(wind.x, 0.0, wind.y) * wind.z * h * h * 0.0021 * (0.55 + 0.6 * sin(a) + 0.3 * sin(a * 2.7 + m[3].z)); d.y -= dot(d.xz, d.xz) * 0.12;
    d += tremble * min(1.6, 0.35 + wind.z) * 0.021 * vec3(sin(wind.w * 5.3 + w.x * 3.1 + w.y * 2.0), sin(wind.w * 6.7 + w.z * 3.7 + w.x), cos(wind.w * 4.7 + w.z * 2.9 - w.y * 2.3)); return p + (transpose(mat3(m)) * d) / s2; }`;
  const swaying = (s, tremble) => { s.uniforms.wind = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY).replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      transformed = sway(transformed, instanceMatrix, ${tremble.toFixed(1)});
    #endif`); };
  const foliage = (map, cut = 0.42) => { // not PBR on purpose: its mirror term turns the rim of a crown dark
    const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: cut, alphaToCoverage: true });
    m.onBeforeCompile = (s) => { swaying(s, 1); s.uniforms.leafRelief = { value: map.relief }; s.uniforms.leafWet = wet.now; s.fragmentShader = '#define LEAF\n' + s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D leafRelief; uniform float leafWet;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(normalize(vNormal) + vec3(texture2D(leafRelief, vMapUv).xy * 2.0 - 1.0, 0.0) * 0.75); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.22 * leafWet;\n#ifdef LEAF\n{ vec3 e = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.1, 0.34, abs(dot(e, normalize(vViewPosition)))) * smoothstep(0.7, 2.2, length(vViewPosition)); }\n#endif').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if defined( LEAF ) && NUM_DIR_LIGHTS > 0
      {
        #ifndef LEAF_LIT
          float leafLit = 1.0; // the map tour has plain shadows
        #endif
        vec3 L = directionalLights[0].direction, sunny = directionalLights[0].color * (0.22 + 0.78 * leafLit); float through = max(0.0, dot(-geometryViewDir, L)), shine = pow(max(0.0, dot(normal, normalize(L + geometryViewDir))), 26.0); // sunlight comes through a leaf warm and yellow-green; a waxy skin glints, more so when wet
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.25, 0.35) * sunny * (0.06 + 0.62 * through * through * through) * vColor.r + sunny * leafLit * shine * (0.028 + 0.06 * leafWet); }
      #endif`); };
    m.customProgramCacheKey = () => 'foliage'; return m;
  };
  const builder = () => { const pos = [], nor = [], uv = [], col = [], idx = []; return {
    quad(p, n, shade, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const b = pos.length / 3; p.forEach((v, i) => { pos.push(...v); const q = n[i] || n[0], l = Math.hypot(...q) || 1; nor.push(q[0] / l, q[1] / l, q[2] / l); uv.push(...uvs[i]); const s = Array.isArray(shade) ? shade[i] : shade; col.push(s, s, s); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); },
    done() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g; },
  }; };
  function crown(lobes, cards, size) { // lobes: [x, y, z, radius]
    const b = builder(), lo = Math.min(...lobes.map((l) => l[1] - l[3])), hi = Math.max(...lobes.map((l) => l[1] + l[3])), cy = (lo + hi) / 2;
    const all = lobes.reduce((s, l) => s + l[3] ** 2, 0);
    for (const [lx, ly, lz, r] of lobes) for (let i = 0, n = Math.max(3, Math.round((cards * r * r) / all)); i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + lx * 3, q = Math.sqrt(1 - y * y), d = r * (0.62 + rnd() * 0.38), c = [lx + Math.cos(a) * q * d, ly + y * d * 0.8, lz + Math.sin(a) * q * d];
      const u = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), w = new THREE.Vector3(Math.cos(a) * q, y + 0.35, Math.sin(a) * q).normalize(); u.cross(w).normalize(); const v = w.clone().cross(u).applyAxisAngle(u, (rnd() - 0.5) * 1.3), s = size * (0.75 + rnd() * 0.5) / 2;
      const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, k]) => [c[0] + (u.x * m + v.x * k) * s, c[1] + (u.y * m + v.y * k) * s, c[2] + (u.z * m + v.z * k) * s]);
      const n4 = p.map((e) => [e[0] - lx * 0.4, (e[1] - cy) * 1.1 + 0.7, e[2] - lz * 0.4]);
      b.quad(p, n4, p.map((e) => mix(0.52, 1.18, ease(lo, hi, e[1])) * (0.92 + rnd() * 0.16)));
    }
    return b.done();
  }
  const barkMap = texture(paint((x, y) => { // long upright ridges with dark cracks between them
    const w = at(mid, x, y) * 40, r = 1 - Math.abs(2 * at(mid, x * 4 + w, y) - 1), c = ease(0.15, 0.75, r) * 0.7 + 0.3 * at(fine, x * 2, y), v = at(big, x, y), f = at(fine, x, y); return [44 + c * 86 + v * 26 + f * 12, 36 + c * 74 + v * 24 + f * 11, 29 + c * 60 + v * 20 + f * 10];
  }), true);
  // ---------- wood ---------- trunk, roots and branches are tapering tubes along curves that start inside their parent, so nothing looks stuck on
  function limb(pts, radius, seg, sides) { // radius(t, angle, y)
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, 1, sides), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength(), P = new THREE.Vector3(), V = new THREE.Vector3(), wrap = Math.max(1, Math.round(radius(0.5, 0, 9) * 9));
    for (let i = 0; i <= seg; i++) { c.getPointAt(i / seg, P); for (let k = 0; k <= sides; k++) { const n = i * (sides + 1) + k; V.fromBufferAttribute(p, n).sub(P); V.multiplyScalar(radius(i / seg, Math.atan2(V.z, V.x), P.y)).add(P); p.setXYZ(n, V.x, V.y, V.z); uv.setXY(n, (k / sides) * wrap, (i / seg) * L * 0.8); } }
    g.computeVertexNormals(); const q = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * (sides + 1), b = a + sides; V.fromBufferAttribute(q, a).add(P.fromBufferAttribute(q, b)).normalize(); for (const n of [a, b]) q.setXYZ(n, V.x, V.y, V.z); } return g; // no seam
  }
  const taper = (a, b) => (t) => mix(a, b, t) * (1 - 0.12 * Math.sin(t * Math.PI));
  function wood({ trunk, r0, r1, flare = 0, roots = 0, limbs = [], rings = 0 }, near) { // far = the same tree with fewer sides and without twigs
    const out = [], lobe = (a) => 0.45 + 0.55 * Math.max(0, Math.cos(a * roots)) ** 1.5, foot = (y) => (y < 0.75 ? ((0.75 - Math.max(y, -0.1)) / 0.85) ** 2.4 : 0);
    out.push(limb(trunk, (t, a, y) => mix(r0, r1, t) * (1 + (near ? 0.05 * Math.sin(a * 3 + y * 2.1) : 0)) * (rings && near ? 1 + 0.07 * Math.sin(y * rings) : 1) + flare * foot(y) * (roots ? lobe(a) : 1), near ? (rings ? 44 : 16) : 5, near ? 14 : 6));
    if (near) for (let k = 0; k < roots; k++) { const a = (k / roots) * 6.2832, l = 0.75 + 0.45 * Math.abs(Math.sin(k * 2.7 + 1)), b = a + 0.35 * Math.sin(k * 4.1), p = (r, y, q) => [Math.cos(q) * r, y, Math.sin(q) * r]; out.push(limb([p(r0 * 0.5, 0.42, a), p(r0 + flare * 0.55, 0.17, a), p(r0 + l * 0.6, 0.06, (a + b) / 2), p(r0 + l, -0.09, b)], taper(r0 * 0.5, 0.022), 8, 6)); } // roots run out over the ground and sink into it
    for (const [pts, a, b, twigs = []] of limbs) { out.push(limb(pts, taper(a, b), near ? 9 : 3, near ? 8 : 4)); if (near) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); for (const [t, x, y, z] of twigs) { const o = c.getPointAt(t), r = mix(a, b, t) * 0.62; out.push(limb([[o.x, o.y, o.z], [o.x + x * 0.45, o.y + y * 0.35, o.z + z * 0.45], [o.x + x, o.y + y, o.z + z]], taper(r, r * 0.3), 5, 5)); } } }
    return THREE.mergeGeometries(out);
  }
  function palmLeaves(n, seg) {
    const b = builder();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 * 2.618 + 0.4, lift = 0.95 - (i / n) * 1.75, L = 2.9 + rnd() * 0.5, line = (t) => { const d = L * t; return [Math.cos(a) * d * Math.cos(lift * 0.6), 6.3 + d * Math.sin(lift) * 0.75 - 1.75 * t * t * (1.2 - lift * 0.35), Math.sin(a) * d * Math.cos(lift * 0.6)]; };
      for (let k = 0; k < seg; k++) for (const s of [-1, 1]) {
        const e = (t, w) => { const p = line(t), x = 0.8 * w; return [p[0] - Math.sin(a) * x, p[1] - Math.abs(w) * 0.24, p[2] + Math.cos(a) * x]; }, t0 = k / seg, t1 = (k + 1) / seg;
        b.quad([e(t0, 0), e(t1, 0), e(t1, s), e(t0, s)], [[Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]], [0.7, 1.05, 1.1, 0.75], [[t0, 0.5], [t1, 0.5], [t1, s > 0 ? 1 : 0], [t0, s > 0 ? 1 : 0]]);
      }
    }
    return b.done();
  }
  const wide = [[0, 5.6, 0, 1.75], [1.5, 4.7, 0.4, 1.45], [-1.4, 4.8, 0.6, 1.4], [0.3, 4.5, -1.5, 1.4], [-0.3, 4.4, 1.6, 1.25]], tall = [[0, 6.5, 0, 1.35], [0.6, 5.2, 0.4, 1.35], [-0.6, 4.9, -0.4, 1.3], [0.1, 3.9, 0.2, 1.05]], low = [[0, 0.62, 0, 0.62], [0.5, 0.5, 0.25, 0.48], [-0.42, 0.48, -0.25, 0.46]];
  const trunkA = { // spreading tree: the trunk forks at two metres into four limbs and a leader
    trunk: [[0, -0.22, 0], [0.01, 0.45, 0.01], [0.09, 1.35, 0.05], [0.12, 2.45, 0.05]], r0: 0.185, r1: 0.15, flare: 0.17, roots: 5, limbs: [
      [[[0.1, 1.95, 0.05], [0.42, 2.75, 0.16], [0.95, 3.6, 0.34], [1.45, 4.75, 0.42]], 0.11, 0.035, [[0.45, 0.55, 0.75, -0.55], [0.62, 0.35, 0.8, 0.6], [0.8, 0.6, 0.45, -0.1]]],
      [[[0.12, 2.02, 0.05], [-0.22, 2.8, 0.2], [-0.8, 3.65, 0.42], [-1.35, 4.8, 0.55]], 0.105, 0.035, [[0.42, -0.3, 0.8, 0.65], [0.6, -0.55, 0.65, -0.5], [0.8, -0.5, 0.5, 0.2]]],
      [[[0.13, 2.1, 0.04], [0.2, 2.85, -0.38], [0.3, 3.6, -0.95], [0.3, 4.6, -1.45]], 0.1, 0.03, [[0.45, 0.6, 0.7, -0.35], [0.65, -0.55, 0.6, -0.3]]],
      [[[0.1, 2.15, 0.06], [0.02, 2.95, 0.5], [-0.15, 3.65, 1.05], [-0.28, 4.5, 1.55]], 0.095, 0.03, [[0.45, 0.55, 0.65, 0.4], [0.65, -0.55, 0.65, 0.2]]],
      [[[0.12, 2.2, 0.05], [0.06, 3.3, 0.02], [0.1, 4.4, -0.05], [0, 5.7, 0]], 0.12, 0.035, [[0.4, 0.5, 0.7, 0.35], [0.55, -0.55, 0.7, -0.2], [0.72, 0.2, 0.6, -0.5]]]],
  }, trunkB = { // upright tree: one stem with branches winding up round it
    trunk: [[0, -0.22, 0], [0.02, 0.6, 0.01], [0.06, 2, -0.02], [0.02, 3.6, 0.02], [0, 5.1, 0], [0, 6.5, 0]], r0: 0.165, r1: 0.035, flare: 0.15, roots: 4, limbs: [[2.5, 0.3, 0.95], [2.95, 2.5, 0.9], [3.3, 4.6, 0.95], [3.75, 1.35, 0.85], [4.15, 3.5, 0.8], [4.55, 5.6, 0.75], [5, 2.2, 0.6]].map(([y, a, l], i) => { const c = Math.cos(a), s = Math.sin(a), r = 0.068 - i * 0.005; return [[[0.04, y - 0.12, 0], [c * l * 0.4, y + 0.28, s * l * 0.4], [c * l * 0.85, y + 0.85, s * l * 0.85], [c * l, y + 1.45, s * l]], r, 0.018, [[0.5, c * 0.3 - s * 0.35, 0.45, s * 0.3 + c * 0.35], [0.72, c * 0.2 + s * 0.35, 0.4, s * 0.2 - c * 0.35]]]; }),
  }, trunkP = { trunk: [[0, -0.2, 0], [0.04, 1.4, 0.01], [0.13, 3.2, 0], [0.06, 5, 0], [0, 6.45, 0]], r0: 0.125, r1: 0.085, flare: 0.11, rings: 34 }; // palm: ringed stem, swollen at the foot
  const SPECIES = { // near leaves, far leaves, wood
    treeA: [() => crown(wide, lite ? 95 : 165, 1.42), () => crown(wide, 26, 2.9), trunkA],
    treeB: [() => crown(tall, lite ? 80 : 130, 1.3), () => crown(tall, 20, 2.6), trunkB],
    bush: [() => crown(low, 26, 0.72), () => crown(low, 9, 1.1), null],
    bloom: [() => crown(low, 34, 0.8), () => crown(low, 11, 1.15), null],
    palm: [() => palmLeaves(18, 4), () => palmLeaves(12, 2), trunkP],
  };
  // plants: { treeA: [[east, north, scale, tint?], ...], ... }. Returns update(camera), which keeps full detail only where you can see it.
  function forest(scene, plants, extra = []) { // extra = vehicle sets, sorted the same way at their own distance
    const leaf = foliage(leafMap), petal = foliage(bloomMap), frond = foliage(frondMap, 0.24), bark = surface({ map: barkMap, roughness: 0.92 }, { grain: 0.3, relief: reliefOf(barkMap.image, 0.45) }), sets = [...extra]; { const before = bark.onBeforeCompile, key = bark.customProgramCacheKey(); bark.onBeforeCompile = (s) => { before(s); swaying(s, 0); }; bark.customProgramCacheKey = () => key + 'sway'; }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
    for (const [kind, [near, far, stem]] of Object.entries(SPECIES)) {
      const list = plants[kind] || [], n = list.length; if (!n) continue;
      const m = new Float32Array(n * 16), c = new Float32Array(n * 3);
      list.forEach(([e, q, s, tint, h = 0], i) => { M.compose(P.set(e, h, -q), Q.setFromAxisAngle(UP, rnd() * 6.283), S.set(s, s * (0.92 + rnd() * 0.22), s)).toArray(m, i * 16); const v = 0.86 + rnd() * 0.3, y = rnd() * 0.22; c.set(tint || [v * (0.95 + y), v, v * (0.92 - y)], i * 3); });
      const mesh = (g, mat, shadow) => { const x = new THREE.InstancedMesh(g, mat, n); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.instanceMatrix.array.set(m); x.frustumCulled = false; x.castShadow = shadow; x.receiveShadow = true; scene.add(x); return x; };
      const mat = kind === 'palm' ? frond : kind === 'bloom' ? petal : leaf, a = mesh(near(), mat, true), b = mesh(far(), mat, false), trunk = stem && wood(stem, true), w = stem && mesh(trunk, bark, true), u = stem && mesh(coarse(trunk, 0.035), bark, true), v = stem && mesh(wood(stem, false), bark, true);
      for (const x of [a, b]) x.instanceColor = new THREE.InstancedBufferAttribute(c.slice(), 3).setUsage(THREE.DynamicDrawUsage);
      sets.push({ list, m, c, a, b, w, u, v });
    }
    const dir = new THREE.Vector3();
    return (camera, near, all = false) => { // sort every plant into near, far or out of view (all = also behind you, for the shadows)
      camera.getWorldDirection(dir); const { x, y, z } = camera.position, cos = Math.cos(Math.min(1.5, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.hypot(1, camera.aspect)) + 0.22));
      let seen = 0;
      for (const s of sets) {
        let i0 = 0, i1 = 0, iw = 0, iu = 0, iv = 0; const swap = s.near ? (s.near * near) / 48 : near;
        for (let i = 0; i < s.list.length; i++) {
          const dx = s.m[i * 16 + 12] - x, dy = 3 - y, dz = s.m[i * 16 + 14] - z, d = Math.hypot(dx, dy, dz);
          if (!all && d > 14 && (dx * dir.x + dy * dir.y + dz * dir.z) / d < cos) continue;
          const isNear = d < swap, t = isNear ? s.a : s.b, j = isNear ? i0++ : i1++, sub = s.m.subarray(i * 16, i * 16 + 16);
          t.instanceMatrix.array.set(sub, j * 16); t.instanceColor.array.set(s.c.subarray(i * 3, i * 3 + 3), j * 3); seen++;
          if (s.w && d < near * 0.27) s.w.instanceMatrix.array.set(sub, iw++ * 16); else if (s.u && d < near * 0.62) s.u.instanceMatrix.array.set(sub, iu++ * 16); else if (s.v && d < near * 5) s.v.instanceMatrix.array.set(sub, iv++ * 16);
        }
        for (const [t, k] of [[s.a, i0], [s.b, i1], [s.w, iw], [s.u, iu], [s.v, iv]]) if (t) { t.count = k; t.visible = k > 0; t.instanceMatrix.needsUpdate = true; if (t.instanceColor) t.instanceColor.needsUpdate = true; }
      }
      return seen;
    };
  }
  function treeline(scene) { // hazy belt of trees on the horizon, for the view from the ground
    const c = canvas(1024, 64, (g, w, h) => { for (let x = -20; x < w + 20; x += 5) { const y = 18 + 26 * (1 - at(mid, (x + 1024) % 512, 90)) , r = 7 + rnd() * 10; g.fillStyle = `hsl(${88 + rnd() * 18} 20% ${44 + rnd() * 9}%)`; g.beginPath(); g.ellipse(x, y + r * 0.6, r, r * 0.8, 0, 0, 7); g.fill(); g.fillRect(x - 4, y + r * 0.6, 9, h); } });
    const t = texture(c, true); t.repeat.set(9, 1);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(620, 620, 24, 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.8, side: THREE.BackSide, fog: false, depthWrite: false }));
    m.position.set(-30, 9, 40); scene.add(m); return m;
  }

  const leaves = () => new THREE.Mesh(crown(low, 26, 0.72), leaves.mat ||= foliage(leafMap));
  return { leaves, rnd, canvas, texture, surface, indoor, adapt, ground, sunk, fringe, wet, wind, water, pbr, coarse, relief: reliefOf, cutout, foliage, forest, treeline, mix, clamp };
};
