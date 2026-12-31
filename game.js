// The game: your student, the camera, vehicles, other players and the connection. The sports themselves are in sports.js, their rules in room.js.
window.startGame = async (step) => { // step(what comes next): called by the loading screen in index.html
  const $ = (id) => document.getElementById(id), view = $('view'), { RIDES, SAY } = Play, { inside, dist, closestOnSegment } = Route;
  await step('Waking up the graphics'); let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: view, antialias: matchMedia('(pointer: coarse)').matches || screen.width < 760, powerPreference: 'high-performance' }); } catch { $('fail').style.display = 'grid'; return; } // no 3D on this device
  const touch = matchMedia('(pointer: coarse)').matches, lite = touch || screen.width < 760, /* a phone, not a narrow window on a computer */ ratio = Math.min(devicePixelRatio, lite ? 1.5 : 1.75); renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  view.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 800)); // the device dropped its graphics: start afresh instead of staying black
  await step('Unpacking the materials'); const built = await buildScene(renderer, lite, step); await step('Getting the students ready', 0.85); const campus = Walk.arena({ ...built, bounds: CAMPUS.bounds }, built.parked.map((p) => p.solid)), rooms = {}, scene = campus.scene, people = People(64, campus.look.pbr), A = people.A, camera = new THREE.PerspectiveCamera(64, 1, 0.12, 2600);
  for (const p of campus.parked) p.set.a.castShadow = false; // vehicles can move, and the sun's shadows are drawn only once
  const casters = () => [...people.group.children.filter((m) => m.castShadow || m.caster), ...[...cars.values()].map((c) => c.body), ...sports.casters], grass = Grass({ campus, look: campus.look, lite }), mirror = Mirror({ renderer, scene, look: campus.look, lite, skip: () => [...campus.weather.unseen, grass.mesh], keep: () => [...people.group.children, ...sports.casters, ...campus.parked.flatMap((p) => [p.set.a, p.set.b])] }), air = Air({ renderer, campus, lite }), shadows = Shadows({ renderer, campus, movers: casters, lite }); for (const m of people.group.children) m.caster = m.castShadow;
  const once = (s) => s.traverse((o) => { for (const m of [o.material].flat()) if (m?.transparent) m.forceSinglePass = true; }); once(scene); // three.js would draw glass and paint marks twice, and prepare their materials afresh every time
  scene.add(people.group); if (touch) document.body.classList.add('touch');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)), TAU = Math.PI * 2, store = { get: () => { try { return JSON.parse(localStorage.getItem('campus-player')) || {}; } catch { return {}; } }, set: (v) => { try { localStorage.setItem('campus-player', JSON.stringify(v)); } catch { /* private window */ } } };

  // you, and everybody you can see
  const SIZE = people.size, saved = store.get(), pickAny = (k) => Math.floor(Math.random() * people.LOOK[k].length);
  const me = { id: 0, name: saved.name || '', look: people.KEYS.map((k, i) => (Number.isInteger(saved.look?.[i]) ? saved.look[i] % people.LOOK[k].length : pickAny(k))), x: -224.5, z: -74, y: 0.15, f: 0, vy: 0, vx: 0, vz: 0, h: 2.6, yaw: 2.6, tilt: -0.08, s: 0, ph: 0, a: 0, at: 0, w: '', v: null, sp: 0, st: 0, roll: 0 };
  const others = new Map(), cars = new Map(); // cars: vehicles that are not where they were parked
  let world = campus, playing = false, clock = 0, frame = 0, shake = 0, looked = -9;
  const floorAt = (x, z, f) => { const h = world.heightAt([x, z], f); return [h, h + (world.skin ? world.skin([x, z], f) : 0)]; };
  const everyone = () => (me.id ? [me, ...others.values()] : [me]), who = (id) => (id === me.id ? me : others.get(id)), nameOf = (id) => (id === me.id ? 'You' : who(id)?.name || 'Student');

  // ---------- controls ----------
  const keys = new Set(), stick = [0, 0]; let runOn = false;
  const typing = (e) => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]');
  addEventListener('keydown', (e) => {
    if (!playing || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (/Arrow|Space|Tab/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code);
    if (e.code === 'KeyE') use(); else if (e.code === 'Space') jump(); else if (e.code === 'KeyF') act(true); else if (e.code === 'KeyH') net.send({ t: 'horn' }); else if (e.code === 'Enter' || e.code === 'KeyT') { e.preventDefault(); openTalk(); } else if (e.code === 'KeyG') panel('games'); else if (/^Digit[1-3]$/.test(e.code)) emote(+e.code[5]);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyF') act(false); }); addEventListener('blur', () => { keys.clear(); act(false); });
  const look = (dx, dy) => { if (sports.look(dx, dy)) return; me.yaw += dx; me.tilt = clamp(me.tilt - dy, -1.1, 0.75); if (Math.abs(dx) > 0.001) looked = clock; };
  let drag = null; const locked = () => document.pointerLockElement === view;
  view.addEventListener('pointerdown', (e) => { if (!playing) return; view.focus({ preventScroll: true }); closePanels(); if (locked()) return e.button === 2 ? sports.alt() : act(true); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); if (!touch) view.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('pointermove', (e) => { if (locked()) return look(e.movementX * 0.0026, e.movementY * 0.0022); if (!drag || drag.id !== e.pointerId) return; const k = touch ? 0.0065 : 0.0042; look((e.clientX - drag.x) * k, (e.clientY - drag.y) * k * 0.8); drag.x = e.clientX; drag.y = e.clientY; });
  addEventListener('pointerup', (e) => { if (drag?.id === e.pointerId) drag = null; if (locked()) act(false); }); addEventListener('pointercancel', () => { drag = null; }); view.addEventListener('contextmenu', (e) => e.preventDefault());
  const pad = $('stick'), knob = pad.firstElementChild, setStick = (x, y) => { stick[0] = x; stick[1] = y; knob.style.transform = `translate(${x * 36}px,${-y * 36}px)`; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); move(e); }); const move = (e) => { if (!pad.hasPointerCapture(e.pointerId)) return; const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 46, y = -(e.clientY - r.top - r.height / 2) / 46, l = Math.max(1, Math.hypot(x, y)); setStick(x / l, y / l); };
  pad.addEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => setStick(0, 0));
  $('bJump').onpointerdown = () => jump(); $('bRun').onclick = () => { runOn = !runOn; $('bRun').setAttribute('aria-pressed', runOn); }; $('bAct').onpointerdown = () => act(true); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('bAct').addEventListener(t, () => act(false));
  const input = () => { let [x, y] = stick; const on = (...k) => k.some((c) => keys.has(c)); if (on('KeyW', 'ArrowUp')) y++; if (on('KeyS', 'ArrowDown')) y--; if (on('KeyA', 'ArrowLeft')) x--; if (on('KeyD', 'ArrowRight')) x++; const l = Math.max(1, Math.hypot(x, y)); return [x / l, y / l]; };
  let holding = false; function act(down) { if (down === holding || !playing) return; holding = down; sports.act(down); }
  const setAct = (a) => { me.a = a; me.at = 0; };
  function jump() { if (!playing || sports.alt()) return; if (me.v === null && me.vy === 0 && !sports.lock()) { me.vy = 4.3; setAct(A.jump); } }
  const emote = (n) => { if (me.v === null && !sports.lock()) setAct([0, A.wave, A.dance, A.clap][n]); };

  // ---------- on foot ----------
  function walk(dt) {
    let [x, y] = input(); const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || runOn, top = (run ? 6.6 : 3.1) * Math.min(1, Math.hypot(x, y)), a = me.yaw + Math.atan2(x, y), k = 1 - Math.exp(-dt * (me.vy ? 2 : 11));
    me.vx += (Math.sin(a) * top - me.vx) * k; me.vz += (Math.cos(a) * top - me.vz) * k; const v = Math.hypot(me.vx, me.vz), n = Math.ceil((v * dt) / 0.25);
    if (top > 0.1) { me.h += turn(a - me.h) * (1 - Math.exp(-dt * 12)); if (me.a >= A.wave && me.a < A.dribble) setAct(0); }
    const x0 = me.x, z0 = me.z; for (let i = 0; i < n; i++) { [me.x, me.z] = Walk.pushOut(world, [me.x + (me.vx * dt) / n, me.z + (me.vz * dt) / n], me.f, 0.29); me.f = world.heightAt([me.x, me.z], me.f); }
    me.s = dt ? Math.min(v, Math.hypot(me.x - x0, me.z - z0) / dt) : 0; settle(dt);
  }
  function settle(dt) { // feet on the ground, or falling towards it
    const g = floorAt(me.x, me.z, me.f)[1]; me.floor = g;
    if (me.vy || me.y > g + 0.45) { me.vy -= 11.5 * dt; me.y += me.vy * dt; if (me.y <= g && me.vy < 0) { me.y = g; me.vy = 0; if (me.a === A.jump) setAct(0); if (playing) sound.step(); } else if (me.a === 0) setAct(A.jump); } else me.y += (g - me.y) * Math.min(1, dt * 14);
  }

  // ---------- vehicles ----------
  const kindOf = (v) => RIDES[CAMPUS.fleet[v][0]], homeOf = (v) => { const f = CAMPUS.fleet[v]; return { x: f[1], z: f[2], h: Math.PI / 2 - (f[3] * Math.PI) / 180 }; }, FAR = [[9e3, 9e3], [9e3 + 1, 9e3], [9e3, 9e3 + 1]];
  const box = (x, z, h, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + Math.sin(h) * a * k.len + Math.cos(h) * b * k.wide, z + Math.cos(h) * a * k.len - Math.sin(h) * b * k.wide]);
  const setSolid = (v, s) => { const i = campus.parked[v].solid; campus.solids[i] = s; campus.limits[i] = Walk.limit(s); };
  function setCar(v, p, h, r) {
    const spot = campus.parked[v], { set, i } = spot; let c = cars.get(v);
    if (!p) { if (!c) return; scene.remove(c.g); cars.delete(v); shadows.refresh(); set.m[i * 16 + 13] = 0.15; set.under.setMatrixAt(i, c.home); set.under.instanceMatrix.needsUpdate = true; const o = homeOf(v); setSolid(v, box(o.x, o.z, o.h, kindOf(v))); seen.set(1e9, 0, 0); return; }
    if (!c) { // lift it out of the parked set and give it a body of its own
      c = { v, g: new THREE.Group(), home: new THREE.Matrix4(), r: [], x: p[0], z: p[2], y: p[1], h, lean: 0 }; const m = new THREE.InstancedMesh(set.a.geometry, set.a.material, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color().fromArray(set.c, i * 3)); m.receiveShadow = m.castShadow = true; c.body = m; shadows.refresh();
      const u = new THREE.Mesh(set.under.geometry, set.under.material); u.position.y = 0.035; u.renderOrder = 1; c.g.add(m, u); scene.add(c.g); cars.set(v, c); set.under.getMatrixAt(i, c.home); set.under.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, -60, 0)); set.under.instanceMatrix.needsUpdate = true; set.m[i * 16 + 13] = -60; seen.set(1e9, 0, 0);
    }
    const mine = c.r.includes(me.id), now = r.includes(me.id); c.r = r; for (const o of others.values()) if (o.v === v && !r.includes(o.id)) o.v = null; for (const id of r) { const o = who(id); if (o) o.v = v; }
    if (r[0] !== me.id || !mine || !p) { c.x = p[0]; c.z = p[2]; c.h = h; } if (!r.length) { const g = campus.heightAt([c.x, c.z], p[1]); c.y = g + campus.skin([c.x, c.z], g); }
    if (!r.length) shadows.refresh(); setSolid(v, r.length ? FAR : box(c.x, c.z, c.h, kindOf(v)));
    if (now && !mine) { me.v = v; me.sp = me.st = 0; me.yaw = c.h; me.f = campus.heightAt([c.x, c.z], me.f); me.x = c.x; me.z = c.z; looked = -9; if (me.w) setWorld(''); note(kindOf(v).open || r[0] === me.id ? (r[0] === me.id ? `You are driving. ${touch ? 'Use the stick.' : 'W A S D to drive, Space to brake, H for the horn.'}` : 'You are riding along.') : 'You are a passenger.'); }
    if (mine && !now) leaveCar(c);
  }
  function leaveCar(c) { const k = kindOf(c.v); me.v = null; me.a = 0; me.roll = 0; me.vx = me.vz = me.vy = 0; for (const s of [-1, 1]) { const q = [c.x + Math.cos(c.h) * s * (k.wide + 0.6), c.z - Math.sin(c.h) * s * (k.wide + 0.6)], p = Walk.pushOut(campus, q, me.f, 0.32); [me.x, me.z] = p; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3) break; } me.f = campus.heightAt([me.x, me.z], me.f); me.y = floorAt(me.x, me.z, me.f)[1]; me.h = c.h; }
  function drive(dt) {
    const c = cars.get(me.v), k = kindOf(me.v); if (!c) return; if (c.r[0] !== me.id) return; // a passenger only looks around
    const [ix, iy] = sports.lock() ? [0, 0] : input(), brake = keys.has('Space') || sports.lock(); let v = me.sp;
    if (brake) v -= Math.sign(v) * Math.min(Math.abs(v), 16 * dt); else if (iy > 0.05) v += (v < 0 ? 14 : k.pull * (1 - v / k.top)) * iy * dt; else if (iy < -0.05) v += (v > 0.3 ? 13 : v > -4 ? k.pull * 0.6 : 0) * iy * dt; else v -= Math.sign(v) * Math.min(Math.abs(v), (0.9 + Math.abs(v) * 0.12) * dt);
    const want = ix * (0.6 - 0.46 * Math.min(1, Math.abs(v) / k.top)); me.st += (want - me.st) * Math.min(1, dt * 7); c.h += ((v * Math.tan(me.st)) / k.base) * dt;
    const n = Math.ceil((Math.abs(v) * dt) / 0.3) || 1, sx = Math.sin(c.h), sz = Math.cos(c.h); let moved = 0;
    for (let i = 0; i < n; i++) {
      let x = c.x + (sx * v * dt) / n, z = c.z + (sz * v * dt) / n; const reach = k.len - k.wide;
      for (const o of k.len > 3 ? [reach, 0, -reach] : [reach, -reach]) { const q = [x + sx * o, z + sz * o], p = Walk.pushOut(campus, q, me.f, k.wide); const dx = p[0] - q[0], dz = p[1] - q[1]; x += dx; z += dz; if (Math.abs(o) > 0.2 && (dx || dz)) c.h += clamp(((dx * sz - dz * sx) / o) * 0.5, -0.05, 0.05); }
      const f = campus.heightAt([x + sx * k.len * Math.sign(v), z + sz * k.len * Math.sign(v)], me.f), g = campus.heightAt([x, z], me.f); if (Math.abs(f - me.f) > 0.32 || Math.abs(g - me.f) > 0.32 || !campus.open([x, z]) || !campus.open([x + sx * k.len * Math.sign(v), z + sz * k.len * Math.sign(v)])) { if (Math.abs(v) > 3) sound.thud(); v *= -0.15; break; } // steps, terraces and lobbies are for walking
      moved += (x - c.x) * sx + (z - c.z) * sz; c.x = x; c.z = z; me.f = g;
    }
    const real = dt ? moved / dt : 0; if (Math.abs(v) > 4 && Math.abs(real) < Math.abs(v) * 0.6) { sound.thud(); shake = 0.25; } me.sp = Math.abs(real) < Math.abs(v) ? real + (v - real) * 0.3 : v; me.x = c.x; me.z = c.z; me.h = c.h; me.s = me.sp;
    const g = floorAt(c.x, c.z, me.f)[1]; c.y += (g - c.y) * Math.min(1, dt * 12); me.y = c.y; if (k.open) c.lean = clamp(me.st * Math.abs(me.sp) * 0.16, -0.5, 0.5) * 0.9;
  }
  function placeCars(dt) {
    for (const c of cars.values()) {
      const k = kindOf(c.v), d = who(c.r[0]); if (d && d !== me) { const was = c.h; c.x = d.x; c.z = d.z; c.y = d.y; c.h = d.h; if (k.open && dt) c.lean += (clamp((turn(c.h - was) / dt) * Math.abs(d.s) * 0.06, -0.5, 0.5) - c.lean) * Math.min(1, dt * 5); } if (!d) c.lean += ((k.open ? -0.12 : 0) - c.lean) * Math.min(1, dt * 8);
      c.g.position.set(c.x, c.y, -c.z); c.g.rotation.set(0, Math.PI / 2 - c.h, 0); c.body.rotation.x = c.lean; c.g.visible = !me.w;
      c.r.forEach((id, i) => { const o = who(id), s = k.seats[i]; if (!o || !s) return; const up = s[2] || 0.4, q = s[1] + Math.sin(c.lean) * up, X = c.x + Math.sin(c.h) * s[0] + Math.cos(c.h) * q, Z = c.z + Math.cos(c.h) * s[0] - Math.sin(c.h) * q; if (o === me && i) { me.x = c.x; me.z = c.z; me.y = c.y; me.h = c.h; me.s = 0; } o.seat = { x: X, z: Z, y: c.y + up * Math.cos(c.lean), h: c.h, a: k.open ? A.ride : A.hidden, back: i > 0, roll: k.open ? -c.lean : 0, floor: c.y }; });
    }
  }
  function nearCar() { let best = null, d = 1e9; for (let v = 0; v < CAMPUS.fleet.length; v++) { const o = cars.get(v) || homeOf(v), k = kindOf(v), dx = me.x - o.x, dz = me.z - o.z; if (dx * dx + dz * dz > 60) continue; const a = Math.max(0, Math.abs(dx * Math.sin(o.h) + dz * Math.cos(o.h)) - k.len), b = Math.max(0, Math.abs(dx * Math.cos(o.h) - dz * Math.sin(o.h)) - k.wide), q = Math.hypot(a, b); if (q < 1.5 && q < d && (o.r?.length || 0) < k.seats.length) { d = q; best = v; } } return best; }

  // ---------- rooms you can enter ----------
  function setWorld(w) {
    if (w === me.w) return; const from = me.w; me.w = w; if (w) { if (!from) me.out = { x: me.x, z: me.z, f: me.f, h: me.h }; if (!rooms[w]) { rooms[w] = Walk.arena(buildRoom(w, campus.look, scene.environment)); once(rooms[w].scene); } world = rooms[w]; [me.x, me.z] = world.start; me.h = me.yaw = world.heading; me.f = 0; } else { world = campus; const o = me.out; if (o) { me.x = o.x; me.z = o.z; me.f = o.f; me.h = me.yaw = o.h + Math.PI; } }
    me.vx = me.vz = me.vy = 0; me.y = floorAt(me.x, me.z, me.f)[1]; world.scene.add(people.group); seen.set(1e9, 0, 0);
  }
  const enter = (w) => { net.send({ t: 'w', w }); setWorld(w); };
  function goTo(x, z, h) { if (me.v !== null) { net.send({ t: 'off' }); const c = cars.get(me.v); if (c) { c.r = c.r.filter((i) => i !== me.id); leaveCar(c); } } if (me.w) enter(''); [me.x, me.z] = Walk.pushOut(campus, [x, z], 0, 0.32); me.f = campus.heightAt([me.x, me.z], 0); me.y = floorAt(me.x, me.z, me.f)[1]; me.vx = me.vz = me.vy = 0; if (h !== undefined) me.h = me.yaw = h; me.tilt = -0.08; near.n = 0; }

  // ---------- what you can do right here ----------
  const ponds = [...CAMPUS.seats.filter((s) => s[0] === 'pool').map((s) => [s[1], s[2], 0.5]), [...CAMPUS.fountain.at, 0.55]]; // [east, north, height of the water]
  const doors = CAMPUS.places.flatMap((p) => (p.rooms || []).map(([id, t]) => ({ id, t, at: p.at }))); let offer = null; const near = { n: 0 };
  function find() {
    if (me.v !== null) return { text: kindOf(me.v).open ? 'Get off' : 'Get out', fn: () => net.send({ t: 'off' }) }; if (me.w) return Math.hypot(me.x - world.start[0], me.z - world.start[1]) < 3 ? { text: 'Go outside', fn: () => enter('') } : null;
    const g = sports.offer(); if (g?.first) return g; const v = nearCar(); if (v !== null) { const c = cars.get(v); return { text: `${c?.r.length ? (kindOf(v).open ? 'Sit behind on' : 'Get in') : kindOf(v).open ? 'Ride' : 'Drive'} the ${kindOf(v).name}`, fn: () => net.send({ t: 'ride', v }) }; }
    const d = doors.filter((q) => Math.hypot(q.at[0] - me.x, q.at[1] - me.z) < 6).sort((a, b) => Math.hypot(a.at[0] - me.x, a.at[1] - me.z) - Math.hypot(b.at[0] - me.x, b.at[1] - me.z)); if (d.length) { const i = Math.floor(clock / 3) % d.length; return { text: `Enter: ${d[i].t}`, fn: () => enter(d[i].id) }; } return g;
  }
  function prompt() { if (near.n-- > 0) return; near.n = 8; offer = playing ? find() : null; const b = $('prompt'), s = offer?.text || ''; if (b.dataset.t !== s) { b.dataset.t = s; b.lastElementChild.textContent = s; b.hidden = !s; } }
  const use = () => { near.n = 0; if (offer) offer.fn(); }; $('prompt').onclick = () => { use(); view.focus({ preventScroll: true }); };

  // ---------- camera ----------
  const stemBox = campus.stems.map(Walk.limit), pivot = new THREE.Vector3(), dir = new THREE.Vector3(), seen = new THREE.Vector3(1e9), seenD = new THREE.Vector3(); let back = 3.4;
  const hulls = CAMPUS.buildings.map((b) => ({ s: b.poly, box: Walk.limit(b.poly), from: (b.lift || 0) + b.fh * (b.gap?.floors || 1) - 0.35, to: (b.lift || 0) + b.fh * b.floors + 1 })); // upper floors that stand out over the ground floor
  const touches = (s, b, x, z, pad) => x > b[0] && x < b[2] && z > b[1] && z < b[3] && (inside([x, z], s) || s.some((v, k) => dist([x, z], closestOnSegment([x, z], v, s[(k + 1) % s.length])) < pad));
  const blockedAt = (x, y, z, inn, pad = 0.28) => world.near(x, z).some((i) => { const s = world.solids[i]; return (inn || s.tall) && !(s.band && (me.f < s.band[0] || me.f > s.band[1])) && touches(s, world.limits[i], x, z, inn ? 0.14 : pad); }) || (!inn && hulls.some((h) => y > h.from && y < h.to && touches(h.s, h.box, x, z, pad))); // pad: the picture is wider than the camera, so it keeps this far from every wall
  function follow(dt) {
    const c = me.v !== null && cars.get(me.v), k = c && kindOf(me.v), shot = sports.camera(); if (shot) { const q = 1 - Math.exp(-dt * (shot.snap ? 99 : 7)); camera.position.lerp(shot.from, q); pivot.lerp(shot.to, shot.snap ? 1 : 1 - Math.exp(-dt * 9)); camera.lookAt(pivot); return; }
    if (c && clock - looked > 1.4) { me.yaw += turn(c.h - me.yaw) * (1 - Math.exp(-dt * 3.2)); me.tilt += (-0.14 - me.tilt) * Math.min(1, dt * 2); }
    const want = c ? (k.open ? 4.8 : k.len * 1.7 + 3.4) : sports.wide() ? 5.6 : touch ? 3.9 : 3.5, up = c ? (k.open ? 1.6 : k.len > 4 ? 3 : 1.75) : sports.wide() ? 2 : 1.5 * SIZE, side = c ? 0 : 0.38, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), ct = Math.cos(me.tilt), st = Math.sin(me.tilt), inn = me.w || (world.indoors && world.indoors([me.x, me.z], me.f));
    let px = me.x + cy * side, pz = me.z - sy * side; if (!me.w && blockedAt(px, me.y + up, pz, inn)) { px = me.x; pz = me.z; } pivot.set(px, me.y + up, -pz);
    let d = 0.02; for (; d < want; d += 0.15) { const x = px - sy * ct * (d + 0.15), z = pz - cy * ct * (d + 0.15); if (me.w ? x < world.bounds[0] || x > world.bounds[2] || z < world.bounds[1] || z > world.bounds[3] : blockedAt(x, me.y + up - st * (d + 0.15), z, inn)) break; } d = Math.min(d, want); back = d < back ? d : back + (d - back) * (1 - Math.exp(-dt * 4));
    camera.position.set(px - sy * ct * back, me.y + up - st * back, -(pz - cy * ct * back));
    if (!me.w) for (const [i, s] of campus.stems.entries()) { const b = stemBox[i], x = camera.position.x, z = -camera.position.z; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue; const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], r = (b[2] - b[0]) / 2 - 1 + 0.24, l = dist([x, z], m) || 0.01; if (l < r) { camera.position.x = m[0] + ((x - m[0]) / l) * r; camera.position.z = -(m[1] + ((z - m[1]) / l) * r); } } /* slide round a trunk instead of looking out of it */ const low = floorAt(camera.position.x, -camera.position.z, me.f)[1] + 0.25; if (camera.position.y < low) camera.position.y = low; if (inn) camera.position.y = Math.min(camera.position.y, me.f + 2.5);
    if (shake > 0) { shake -= dt; camera.position.y += Math.sin(clock * 70) * shake * 0.12; } dir.set(sy * ct, st, -cy * ct); camera.lookAt(pivot.x + dir.x * 8, pivot.y + dir.y * 8, pivot.z + dir.z * 8);
  }

  // ---------- connection ----------
  const SERVER = document.querySelector('meta[name=game-server]').content || (location.protocol === 'file:' ? '' : location.origin.replace(/^http/, 'ws'));
  const net = { send() {}, on: false };
  function connect(room) { // resolves with the room, or rejects with a sentence for the player
    return new Promise((ok, no) => {
      if (!SERVER) return no('Playing with others needs the game server. Start it and open the address it shows.'); let ws; try { ws = new WebSocket(SERVER); } catch { return no('The game server address is not right.'); } let done = false; const quit = setTimeout(() => ws.close(), 8000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name: me.name, look: me.look, room }));
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'no') { done = true; clearTimeout(quit); ws.close(); return no(m.x); } if (m.t === 'hi') { done = true; clearTimeout(quit); net.on = true; net.send = (x) => ws.readyState === 1 && ws.send(JSON.stringify(x)); net.code = m.code; receive(m); return ok(m); } receive(m); };
      ws.onclose = () => { clearTimeout(quit); if (!done) return no('The game server cannot be reached. Check your internet, then try again.'); if (net.on) { net.on = false; net.send = () => {}; note('Connection lost. Joining again…', 1e6); retry(net.code || ''); } };
    });
  }
  const retry = (room, n = 0) => setTimeout(() => connect(room).then(() => note('You are back.')).catch((x) => (n > 20 || /code/.test(x) ? note(x + ' Open the menu to join again.', 1e6) : retry(room, n + 1))), 2500);
  function alone() { const r = new Play.Room({ code: 'SOLO' }); net.on = true; net.solo = true; net.code = 'SOLO'; const id = r.join(me.name, me.look, (m) => receive(JSON.parse(JSON.stringify(m)))); net.send = (m) => r.msg(id, m); setInterval(() => r.tick(Date.now()), 50); }
  const addPlayer = ([id, name, l, w]) => { if (id !== me.id) others.set(id, { id, name, look: l, w, x: 0, y: -50, z: 0, h: 0, a: 0, at: 0, s: 0, ph: 0, v: null, buf: [] }); };
  function receive(m) {
    if (m.t === 's') { const t = performance.now(); for (const [id, x, y, z, h, a, s] of m.p) { const o = others.get(id); if (!o) continue; o.buf.push({ t, x, y, z, h, a, s }); if (o.buf.length > 5) o.buf.shift(); } if (m.b) sports.ball(m.b, t); }
    else if (m.t === 'sky') { campus.weather.set(m.k); note({ sun: 'The sun is coming out.', cloud: 'Clouds are moving in.', rain: 'Rain is on its way.' }[m.k]); }
    else if (m.t === 'hi') { campus.weather.set(m.sky, true); setTimeout(campus.weather.preload, 9000); if (!swap.begun) { swap.begun = true; setTimeout(prepareDry, 2500); } me.id = m.id; me.v = null; others.clear(); for (const v of [...cars.keys()]) setCar(v, null); m.ps.forEach(addPlayer); m.cars.forEach(([v, p, h, r]) => setCar(v, p, h, r)); m.games.forEach((g) => sports.msg(g)); if (me.w) net.send({ t: 'w', w: me.w }); roster(); }
    else if (m.t === 'in') { addPlayer(m.p); roster(); note(`${m.p[1]} joined`); } else if (m.t === 'out') { const o = others.get(m.id); if (o) { others.delete(m.id); tagOf(o)?.remove(); roster(); } }
    else if (m.t === 'w') { const o = others.get(m.id); if (o) { o.w = m.w; o.buf.length = 0; o.y = -50; } } else if (m.t === 'v') setCar(m.v, m.p, m.h, m.r);
    else if (m.t === 'say') hear(m.id, m.x); else if (m.t === 'horn') { const o = who(m.id); if (o) sound.horn(Math.hypot(o.x - me.x, o.z - me.z)); } else if (m.t === 'note') note(m.x); else sports.msg(m);
  }
  function smooth(dt) { // others are drawn a moment late, sliding between the last two places they were seen
    const t = performance.now() - 130; for (const o of others.values()) { const b = o.buf; if (!b.length) continue; let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const q = b[i], p = b[i - 1] || q, k = q === p ? 1 : clamp((t - p.t) / (q.t - p.t), 0, 1.4), far = Math.hypot(q.x - p.x, q.z - p.z) > 12; for (const c of ['x', 'y', 'z']) o[c] = far ? q[c] : p[c] + (q[c] - p[c]) * k; o.h = p.h + turn(q.h - p.h) * k; o.s = q.s; if (o.a !== q.a) { o.a = q.a; o.at = 0; } }
  }
  let sent = 0; const report = (dt) => { sent += dt; if (sent < 0.09 || !net.on) return; sent = 0; net.send({ t: 'm', p: [me.x, me.y, me.z], h: me.h, a: me.v !== null ? 0 : me.a, s: me.s }); };

  // ---------- names over heads, messages ----------
  const tags = new Map(), tagOf = (o) => tags.get(o), v3 = new THREE.Vector3(), words = new Map();
  function names() {
    const W = innerWidth, H = innerHeight, list = [...others.values()].filter((o) => o.w === me.w && o.y > -40).map((o) => [Math.hypot(o.x - me.x, o.z - me.z), o]).sort((a, b) => a[0] - b[0]).slice(0, 14).filter(([d]) => d < 45); if (words.get(me.id) || sports.mark(me)) list.push([0, me]); const on = new Set(list.map((l) => l[1]));
    for (const [o, el] of tags) if (!on.has(o)) { el.remove(); tags.delete(o); }
    for (const [d, o] of list) { let el = tags.get(o); if (!el) { el = document.createElement('div'); el.className = 'tag'; $('tags').append(el); tags.set(o, el); } const w = words.get(o.id), s = w ? w.x : o === me ? 'You' : o.name, cls = 'tag' + (w ? ' said' : '') + (sports.mark(o) ? ' it' : ''); if (el.textContent !== s) el.textContent = s; if (el.className !== cls) el.className = cls; const at = o.seat && o.v !== null ? o.seat : o; v3.set(at.x, at.y + (o.v !== null ? (kindOf(o.v).open ? 1.25 : kindOf(o.v).len > 4 ? 3.2 : 1.7) : 2 * SIZE), -at.z).project(camera); el.style.opacity = v3.z < 1 ? 1 : 0; el.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2) * W}px,${((1 - v3.y) / 2) * H}px)`; el.style.zIndex = 100 - Math.round(d); }
    for (const [id, w] of words) if (clock > w.until) words.delete(id);
  }
  function note(x, ms = 3500) { const n = $('note'); n.textContent = x; n.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { n.hidden = true; }, ms); }
  function hear(id, x) { words.set(id, { x, until: clock + 5 }); const p = document.createElement('p'), b = document.createElement('b'); b.textContent = nameOf(id) + ': '; p.append(b, x); const l = $('log'); l.append(p); while (l.children.length > 40) l.firstChild.remove(); l.scrollTop = 1e6; }
  const closePanels = () => { for (const p of document.querySelectorAll('.pop')) p.hidden = true; }, panel = (id) => { const p = $(id), was = p.hidden; closePanels(); p.hidden = !was; if (was && locked()) document.exitPointerLock(); if (id === 'games' && was) sports.board(); if (was) p.querySelector('button,input')?.focus(); };
  function openTalk() { if ($('talk').hidden) panel('talk'); if (net.code) $('msg').focus(); }
  SAY.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = s; b.onclick = () => { net.send({ t: 'say', x: i }); closePanels(); view.focus(); }; $('quick').append(b); });
  $('talkForm').onsubmit = (e) => { e.preventDefault(); const x = $('msg').value.trim(); if (x) net.send({ t: 'say', x }); $('msg').value = ''; closePanels(); view.focus(); };
  document.querySelectorAll('[data-emote]').forEach((b) => { b.onclick = () => { emote(+b.dataset.emote); closePanels(); view.focus(); }; }); addEventListener('keydown', (e) => { if (e.code === 'Escape') { closePanels(); view.focus(); } });
  for (const [b, p] of [['bGames', 'games'], ['bTalk', 'talk'], ['bPeople', 'crowd']]) $(b).onclick = () => panel(p);
  function roster() { $('count').textContent = `${others.size + 1} ${others.size ? 'players' : 'player'}`; const l = $('names'); l.replaceChildren(); for (const o of everyone()) { const li = document.createElement('li'); li.textContent = o === me ? `${me.name} (you)` : o.name; l.append(li); } const pri = net.code && !net.solo; $('where').textContent = net.solo ? 'Practice' : pri ? `Room ${net.code}` : 'Public campus'; $('invite').hidden = !!net.solo; $('inviteCode').textContent = pri ? `Room code: ${net.code}` : 'Anyone with the link can join this campus.'; $('msg').parentElement.hidden = !net.code; }
  const link = () => location.origin + location.pathname + (net.code ? '?room=' + net.code : ''); $('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); note('Link copied. Send it to your friends.'); } catch { note(link(), 12000); } }; $('leave').onclick = () => { location.href = location.pathname; };

  // ---------- sound ---------- made on the spot, no files
  const sound = (() => {
    let ac, out, eng, wash, on = saved.sound !== false; const start = () => { if (ac || !on) return; try { ac = new AudioContext(); } catch { return; } out = ac.createGain(); out.gain.value = 0.35; out.connect(ac.destination); const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0; o.connect(f).connect(g).connect(out); o.start(); eng = { o, g }; };
    const tone = (hz, len, vol = 0.4, type = 'sine', to = hz, wait = 0) => { if (!ac || !on) return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); };
    const hiss = (len, vol, hz, wait = 0) => { if (!ac || !on) return; const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = hz; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(ac.currentTime + wait); };
    return { start, step: () => hiss(0.07, 0.25, 500), thud: () => { tone(110, 0.16, 0.6, 'triangle', 50); hiss(0.1, 0.4, 700); }, bat: () => { tone(950, 0.06, 0.6, 'triangle', 420); hiss(0.05, 0.7, 2200); }, kick: () => tone(170, 0.12, 0.8, 'sine', 65), whistle: () => { tone(2300, 0.25, 0.15, 'square', 2200); tone(2350, 0.4, 0.15, 'square', 2250, 0.3); }, good: () => [523, 659, 784].forEach((h, i) => tone(h, 0.22, 0.3, 'triangle', h, i * 0.1)), bad: () => tone(300, 0.35, 0.3, 'triangle', 140), cheer: () => { for (let i = 0; i < 5; i++) hiss(1.3, 0.35, 700 + i * 260, i * 0.09); }, tick: () => tone(880, 0.08, 0.3), horn: (d) => { const v = Math.max(0, 0.35 - d * 0.005); if (v > 0) { tone(415, 0.35, v, 'square'); tone(523, 0.35, v, 'square'); } },
      rain(v) { if (!ac || !out) return; if (!wash) { if (!v) return; const n = ac.sampleRate * 3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), s = ac.createBufferSource(), f = ac.createBiquadFilter(); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.35; wash = ac.createGain(); wash.gain.value = 0; s.connect(f).connect(wash).connect(out); s.start(); } wash.gain.setTargetAtTime(on && document.hasFocus() ? v * 0.22 : 0, ac.currentTime, 0.4); }, thunder: (wait) => { for (let i = 0; i < 4; i++) hiss(1.6 + i * 0.5, 0.9 - i * 0.18, 90 + i * 30, wait + i * 0.28); },
      engine(v, k) { if (eng) { eng.o.frequency.setTargetAtTime(k ? (k.open ? 62 : k.len > 4 ? 34 : 46) + Math.abs(v) * (k.open ? 9 : 5) : 40, ac.currentTime, 0.08); eng.g.gain.setTargetAtTime(k && on && document.hasFocus() ? 0.1 : 0, ac.currentTime, 0.1); } }, toggle() { on = !on; if (on) start(); store.set({ ...store.get(), sound: on }); return on; }, get on() { return on; } };
  })();
  campus.weather.onThunder = sound.thunder;
  const muteText = () => { $('mute').textContent = sound.on ? 'Turn sound off' : 'Turn sound on'; }; $('mute').onclick = () => { sound.toggle(); muteText(); }; muteText();

  const sports = Sports({ scene, camera, solid: (s) => { campus.loose.push(campus.solids.push(s) - 1); campus.limits.push(Walk.limit(s)); }, pbr: campus.look.pbr, people, me, net, who, nameOf, others, sound, note, setAct, goTo, floorAt: (x, z) => campus.heightAt([x, z], 0) + campus.skin([x, z], 0), input, clock: () => clock, touch, cars, closePanels, view, holding: () => holding });

  // ---------- start screen ----------
  const swatches = { skin: 'Skin', hair: 'Hair', shirt: 'Shirt', pants: 'Trousers', bag: 'Bag' };
  for (const [k, label] of Object.entries(swatches)) { const i = people.KEYS.indexOf(k), f = document.createElement('fieldset'), g = document.createElement('legend'); g.textContent = label; f.append(g); people.LOOK[k].forEach((col, j) => { const l = document.createElement('label'), r = document.createElement('input'); r.type = 'radio'; r.name = k; r.checked = me.look[i] === j; r.setAttribute('aria-label', `${label} ${j + 1}`); r.onchange = () => { me.look[i] = j; me.col = null; }; l.style.background = col || 'linear-gradient(45deg, #fff 45%, #a3262c 45% 55%, #fff 55%)'; if (!col) r.setAttribute('aria-label', 'No bag'); l.append(r); f.append(l); }); $('looks').append(f); }
  { const i = people.KEYS.indexOf('style'); $('style').value = me.look[i]; $('style').onchange = () => { me.look[i] = +$('style').value; me.col = null; }; } $('name').value = me.name;
  const wanted = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); if (wanted) { $('code').value = wanted; $('friends').open = true; $('go').textContent = `Join room ${wanted}`; }
  async function begin(room, solo) {
    const err = $('err'); err.textContent = ''; me.name = Play.cleanName($('name').value); $('name').value = me.name; store.set({ ...store.get(), name: me.name, look: me.look }); sound.start(); const all = document.querySelectorAll('#start button'); all.forEach((b) => { b.disabled = true; });
    try { if (solo) alone(); else { err.textContent = 'Joining…'; await connect(room); } } catch (x) { err.textContent = x; all.forEach((b) => { b.disabled = false; }); return; }
    err.textContent = ''; $('start').hidden = true; document.body.classList.add('play'); playing = true; const q = Walk.pushOut(campus, [-223.5 + Math.random() * 3.5, -80 - Math.random() * 12], 0, 0.32); goTo(q[0], q[1], 3.05); resize(); view.focus({ preventScroll: true }); roster(); if (net.code && !net.solo && room === 'NEW') { panel('crowd'); history.replaceState(null, '', '?room=' + net.code); } note(touch ? 'Left stick to move, drag to look. Tap Games to play.' : 'W A S D to move, Shift to run, Space to jump, mouse to look. Press G for games.', 8000);
  }
  $('startForm').onsubmit = (e) => { e.preventDefault(); begin(wanted); }; $('make').onclick = () => begin('NEW'); $('joinCode').onclick = () => { const c = $('code').value.trim(); if (c.length !== 5) { $('err').textContent = 'A room code has five letters.'; $('code').focus(); return; } begin(c); }; $('solo').onclick = () => begin('', true); $('code').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('joinCode').click(); } };

  // ---------- loop ----------
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 66 : 54; // close to what a person sees: a wider lens would make the college look small and far away
    if (playing) camera.clearViewOffset(); else if (innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, -210, 0, innerWidth, innerHeight); else camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.28, innerWidth, innerHeight); camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  let last = 0, first = true, stuck = 0;
  // On dry days the ground and walls use a shorter program without the rain in it. It is prepared in the background once you are playing, then swapped in a few materials at a time, and swapped out again before the first drop.
  const swap = { list: [...new Set(built.scene.children.flatMap((o) => { const l = []; o.traverse((q) => { if (q.material?.userData?.surface) l.push(q.material); }); return l; }))], ready: false, dry: false, at: 0 };
  async function prepareDry() {
    const s = new THREE.Scene(), had = new Set(), dry = new Map(); built.scene.traverse((o) => { const m = o.material; if (!o.isMesh || !m?.userData?.surface) return; const k = [m.uuid, o.isInstancedMesh, !!o.instanceColor, o.receiveShadow].join(); if (had.has(k)) return; had.add(k);
      if (!dry.has(m)) { const d = m.clone(); d.defines = { ...m.defines, DRY: '' }; d.onBeforeCompile = m.onBeforeCompile; d.customProgramCacheKey = m.customProgramCacheKey; d.forceSinglePass = m.forceSinglePass; dry.set(m, d); } const q = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, dry.get(m), 1) : new THREE.Mesh(o.geometry, dry.get(m)); if (o.instanceColor) q.setColorAt(0, new THREE.Color()); q.receiveShadow = o.receiveShadow; s.add(q); });
    renderer.setRenderTarget(air.whole || null); const done = renderer.compileAsync(s, camera, built.scene); renderer.setRenderTarget(null); await done; swap.ready = true;
  }
  function swapDry() { const dry = campus.weather.wet <= 0 && !campus.weather.fall; if (!swap.ready || (swap.at === 0 && dry === swap.dry)) return; if (swap.at === 0) swap.dry = dry; for (let i = 0; i < (swap.dry ? 4 : 30) && swap.at < swap.list.length; i++) { const m = swap.list[swap.at++]; m.defines = { ...m.defines }; if (swap.dry) m.defines.DRY = ''; else delete m.defines.DRY; m.needsUpdate = true; } if (swap.at >= swap.list.length) swap.at = 0; }
  // Graphics: "best" always draws every dot; "smooth" keeps the game quick on slow devices: the campus is drawn a little smaller and enlarged again (air.js), and at full size again as soon as there is time for it. If drawing smaller does not help, the fault lies elsewhere and the size goes back up.
  const LEAST = Math.min(1, (lite ? 1 : 0.76) / ratio), pace = { size: 1, n: 0, ms: 0, was: 0, good: 0, wait: 3, floor: LEAST, best: saved.best ?? !lite }, setSize = (v) => { pace.size = v; if (lite) renderer.setPixelRatio(ratio * v); else air.scale = v; };
  function keepPace(raw) {
    if (raw > 0.15 || !raw || document.hidden) return; pace.n++; pace.ms += raw * 1000; if (pace.n < 40) return; const ms = pace.ms / pace.n; pace.n = pace.ms = 0;
    if (pace.best) { if (ms > 45 && ++pace.good > 6 && !pace.told) { pace.told = true; note('The game runs slowly on this device. For smoother play, tap the player count at the top left and choose smooth graphics.', 9000); } return; }
    if (pace.was) { const helped = ms < pace.was * 0.96; pace.was = 0; if (!helped) { pace.floor = pace.before; return setSize(pace.before); } } // smaller did not help
    if (ms > 24 && pace.size > pace.floor + 0.01) { if (pace.tried) { pace.wait = Math.min(40, pace.wait * 2); pace.tried = false; } else pace.was = ms; pace.good = 0; pace.before = pace.size; return setSize(Math.max(pace.floor, pace.size - 0.1)); }
    pace.tried = false; if (ms < 17.6 && pace.size < 1 && ++pace.good >= pace.wait) { pace.good = 0; pace.tried = true; setSize(Math.min(1, pace.size + 0.1)); }
  }
  const qualityText = () => { $('quality').textContent = pace.best ? 'Graphics: best' : 'Graphics: smooth'; }; $('quality').onclick = () => { Object.assign(pace, { best: !pace.best, n: 0, ms: 0, was: 0, good: 0, wait: 3, floor: LEAST, tried: false }); setSize(1); air.calm = false; stuck = 0; store.set({ ...store.get(), best: pace.best }); qualityText(); note(pace.best ? 'Best graphics: always the full picture.' : 'Smooth graphics: less detail when this device cannot keep up.'); }; qualityText();
  function tick(now) {
    const raw = Math.max(0, (now - last) / 1000 || 0), dt = Math.min(0.05, raw); last = now; clock += dt; me.at += dt;
    if (playing) { if (me.v !== null) drive(dt); else if (!sports.lock()) walk(dt); else { me.s = sports.pace; settle(dt); } if (me.a === A.throw && me.at > 0.7) setAct(0); if (me.a === A.kick && me.at > 0.5) setAct(0); if ((me.a === A.wave || me.a === A.cheer || me.a === A.sad) && me.at > 3 && !sports.lock()) setAct(0); report(dt); } else { settle(dt); me.h = 2.6 + Math.sin(clock * 0.5) * 0.25; }
    smooth(dt); for (const o of others.values()) o.at += dt; placeCars(dt); sports.update(dt); prompt();
    if (playing) follow(dt); else { const a = 2.6, r = 3.2; camera.position.set(me.x + Math.sin(a) * r, me.y + 1.3, -(me.z + Math.cos(a) * r)); camera.lookAt(me.x, me.y + 0.86, -me.z); }
    for (const o of everyone()) if (o.v === null) o.ph += (Math.abs(o.s) * TAU * dt) / (1.05 + 0.24 * Math.abs(o.s));
    people.eye.copy(camera.position); if (frame % 2 === 0 || !me.w) people.draw([...everyone().filter((o) => o.w === me.w && o.y > -40 && !(o === me && playing && back < 0.75 && !sports.camera())).map((o) => (o.v !== null && o.seat ? Object.assign(o.shown ||= {}, o.seat, { look: o.look, col: o === me ? null : o.shown?.col, at: 0, s: 0, ph: 0 }) : o)), ...(me.w ? [] : sports.bots())], clock); sports.held();
    { const c = camera.position, inn = !me.w && campus.indoors([c.x, -c.z], me.f); campus.weather.tick(dt, camera, { inside: inn, off: !!me.w }); sound.rain((campus.weather.fall || 0) * (me.w ? 0.3 : inn ? 0.5 : 1)); }
    sound.engine(me.sp, me.v !== null ? kindOf(me.v) : null);
    if (world === campus && !first) { camera.getWorldDirection(dir); if (seen.distanceToSquared(camera.position) > 2.5 || seenD.distanceToSquared(dir) > 0.006) { seen.copy(camera.position); seenD.copy(dir); campus.update(camera, false); } }
    if (playing) { keepPace(raw); swapDry(); } if (raw > 0.045 && raw < 0.15) stuck++; else stuck = Math.max(0, stuck - 2); if (stuck > 200 && !pace.best) air.calm = true; /* really struggling: do without the sun rays */
    if (world === campus) { if (!first) shadows.before(me.x, me.y, me.z, me.v !== null ? me.sp : 0); grass.update(playing ? camera.position.x + (me.x - camera.position.x) * 1.6 : me.x, playing ? -camera.position.z + (me.z + camera.position.z) * 1.6 : me.z); air.blow(dt, camera, (x, z) => floorAt(x, z, 0)[1]); }
    if (world === campus && !first) { // the mirror: the nearest pond, or the wet ground while it rains
      camera.getWorldDirection(dir); const w = campus.weather.wet, c = camera.position, [far, pond] = ponds.map((p) => [Math.hypot(p[0] - c.x, p[1] + c.z), p]).sort((a, b) => a[0] - b[0])[0], near = Math.min(1, (24 - far) / 5), ahead = far < 5 || (pond[0] - c.x) * dir.x - (pond[1] + c.z) * dir.z > far * 0.45;
      if (near > 0 && ahead && (w <= 0.05 || far < 9)) mirror.draw(camera, pond[2], 0.02, near); else if (w > 0.05) mirror.draw(camera, 0.06, 0.16); else mirror.off();
    }
    const warm = []; if (first) scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; warm.push(o); } }); air.draw(world.scene, camera, dt, world !== campus); for (const o of warm) o.frustumCulled = true; if (shadows.after()) seen.set(1e9, 0, 0); if (first) { first = false; shadows.start(); campus.weather.shelter([people.group, grass.mesh, ...campus.stemsAndLeaves(), ...new Set(campus.parked.flatMap((p) => [p.set.a, p.set.b, p.set.under]))]); mirror.draw(camera, 0.06); seen.set(1e9, 0, 0); }
    names(); frame++;
  }
  // the graphics card prepares every material and picture before the first view, in small helpings
  await step('Mixing the materials', 0.88); settle(0.05); people.draw([me], 0); await Promise.race([renderer.compileAsync(scene, camera), new Promise((ok) => setTimeout(ok, 15000))]);
  { const pics = new Set(); scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'alphaMap', 'emissiveMap']) if (m[k]?.image) pics.add(m[k]); }); let n = 0, t = performance.now(); for (const p of pics) { renderer.initTexture(p); n++; if (performance.now() - t > 40) { await step('Hanging up the pictures', 0.9 + (0.06 * n) / pics.size); t = performance.now(); } } }
  await step('Almost there: turning on the light', 0.98); tick(performance.now()); await step('Almost there: turning on the light', 0.99); tick(performance.now()); renderer.setAnimationLoop(tick);
  window.campusGame = { me, others, cars, campus, sports, tick, net, renderer, camera, goTo, enter, keys, input, use, act, jump, begin, find, people, air, pace, setSize, swap, get offer() { return offer; } };
};
