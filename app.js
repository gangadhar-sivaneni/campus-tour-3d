// Moving around, labels, map, search and routes.
(() => {
  const $ = (id) => document.getElementById(id), view = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' }); }
  catch { $('fail').style.display = 'grid'; return; }
  const lite = matchMedia('(pointer: coarse)').matches || innerWidth < 760, full = Math.min(devicePixelRatio, 2);
  let ratio = Math.min(full, lite ? 1.5 : 1.75); renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;

  // A "world" is whatever you are walking in: the campus, or one of the rooms.
  const arena = (w) => { w.limits = w.solids.map((s) => { const x = s.map((p) => p[0]), y = s.map((p) => p[1]); return [Math.min(...x) - 1, Math.min(...y) - 1, Math.max(...x) + 1, Math.max(...y) + 1]; }); return w; };
  const campus = arena({ ...buildScene(renderer, lite), bounds: CAMPUS.bounds }), { scene, ribbon, centre } = campus, rooms = {};
  let world = campus, back = null, awake = 60; // awake: frames still to draw although nothing moves
  const wake = () => { awake = Math.max(awake, 24); };
  for (const e of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'click', 'resize', 'input', 'change', 'focus']) addEventListener(e, wake, { capture: true, passive: true });
  const { inside, closestOnSegment, dist } = Route, graph = Route.build(CAMPUS.paths);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 2600), EYE = 1.7, BODY = 0.4;
  const orbit = new THREE.OrbitControls(camera, view);
  Object.assign(orbit, { enableDamping: true, maxPolarAngle: 1.45, minDistance: 25, maxDistance: 750, enabled: false });
  const places = Object.fromEntries(CAMPUS.places.map((p) => [p.id, p]));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // you: position in campus metres, heading in radians from north clockwise, pitch
  const me = { p: [60, 8], h: 0, tilt: 0.05, y: EYE, f: 0 }; // f = height of the floor under your feet
  let mode = 'walk', picked = null, route = null, routeMesh = null, follow = null;

  // ---------- walking ----------
  const keys = new Set(), stick = [0, 0];
  const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; keys.add(e.code); if (e.code.startsWith('Arrow') && mode === 'walk') e.preventDefault(); if (MOVE[e.code]) follow = null; });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  let drag = null;
  view.addEventListener('pointerdown', (e) => { view.focus({ preventScroll: true }); drag = { x: e.clientX, y: e.clientY, moved: 0 }; if (mode === 'walk') view.setPointerCapture(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'walk' && !follow) { me.h -= dx * 0.0042; me.tilt = Math.max(-1.2, Math.min(1.3, me.tilt + dy * 0.0036)); }
  });
  addEventListener('pointerup', () => { drag = null; }); addEventListener('pointercancel', () => { drag = null; });

  const pad = $('stick'), knob = pad.firstElementChild;
  const setStick = (x, y) => { stick[0] = x; stick[1] = y; knob.style.transform = `translate(${x * 34}px,${-y * 34}px)`; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); follow = null; });
  pad.addEventListener('pointermove', (e) => { if (!pad.hasPointerCapture(e.pointerId)) return; const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 45, y = -(e.clientY - r.top - r.height / 2) / 45; const l = Math.max(1, Math.hypot(x, y)); setStick(x / l, y / l); });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => setStick(0, 0));

  // Push a point out of anything solid, so you slide along walls.
  function pushOut(p) {
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < world.solids.length; i++) {
      const b = world.limits[i]; if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) continue;
      const s = world.solids[i]; if (s.band && (me.f < s.band[0] || me.f > s.band[1])) continue; let q = null, d = Infinity;
      s.forEach((v, j) => { const c = closestOnSegment(p, v, s[(j + 1) % s.length]), k = dist(p, c); if (k < d) { d = k; q = c; } });
      const isIn = inside(p, s); if (!isIn && d >= BODY) continue;
      const l = d || 1, k = (isIn ? -1 : 1) / l; p = [q[0] + (p[0] - q[0]) * k * BODY, q[1] + (p[1] - q[1]) * k * BODY];
    }
    const [w, s, e, n] = world.bounds; return [Math.max(w, Math.min(e, p[0])), Math.max(s, Math.min(n, p[1]))];
  }
  function step(side, ahead, metres) {
    const s = Math.sin(me.h), c = Math.cos(me.h), n = Math.ceil(metres / 0.3); // short steps: never jump through a wall
    for (let i = 0; i < n; i++) { me.p = pushOut([me.p[0] + ((s * ahead + c * side) * metres) / n, me.p[1] + ((c * ahead - s * side) * metres) / n]); me.f = world.heightAt(me.p, me.f); }
  }
  const stand = (f) => { me.f = world.heightAt(me.p, f); me.y = me.f + EYE; };
  const turnTo = (h, k) => { me.h += Math.atan2(Math.sin(h - me.h), Math.cos(h - me.h)) * k; };
  function walk(dt) {
    if (follow) {
      let left = follow.speed * dt;
      while (left > 0 && follow.i < route.pts.length) { const t = route.pts[follow.i], d = dist(me.p, t); if (follow.i === route.pts.length - 1 && d < 10 && shapeOf($('to').value).length) { follow.i++; break; } if (d <= left) { me.p = [...t]; follow.i++; left -= d; } else { me.p = [me.p[0] + ((t[0] - me.p[0]) * left) / d, me.p[1] + ((t[1] - me.p[1]) * left) / d]; left = 0; } }
      if (follow.i >= route.pts.length) { const to = places[$('to').value]; follow = null; lookAtPlace(to); me.tilt = Math.min(me.tilt, 0.08); hint(`You have reached ${to.name}.`); }
      else { const t = route.pts[follow.i], n = route.pts[follow.i + 1], a = n && dist(me.p, t) < 5 ? n : t; turnTo(Math.atan2(a[0] - me.p[0], a[1] - me.p[1]), 1 - Math.exp(-dt * 3.5)); me.tilt += (0.04 - me.tilt) * dt * 2; }
    } else {
      let [x, y] = stick;
      for (const k in MOVE) if (keys.has(k)) { x += MOVE[k][0]; y += MOVE[k][1]; }
      if (keys.has('ArrowLeft') || keys.has('KeyQ')) me.h -= dt * 1.8;
      if (keys.has('ArrowRight') || keys.has('KeyE')) me.h += dt * 1.8;
      const l = Math.hypot(x, y); if (l > 0.05) step(x / Math.max(1, l), y / Math.max(1, l), (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 14 : 5.5) * dt);
    }
    me.f = world.heightAt(me.p, me.f); me.y += (me.f + EYE - me.y) * Math.min(1, dt * 9);
    placeCamera();
  }
  function placeCamera() {
    camera.position.set(me.p[0], me.y, -me.p[1]);
    camera.lookAt(me.p[0] + Math.sin(me.h) * Math.cos(me.tilt), me.y + Math.sin(me.tilt), -(me.p[1] + Math.cos(me.h) * Math.cos(me.tilt)));
  }

  // ---------- places ----------
  const shapeOf = (id) => CAMPUS.buildings.filter((b) => b.id === id);
  const targetOf = (p) => { const b = shapeOf(p.id); return b.length ? centre(b.flatMap((x) => x.poly)) : p.id === 'track' ? CAMPUS.track.center : p.id === 'cricket' ? [-145, -95] : p.id === 'transport' ? [5, 138] : p.id === 'busyard' ? [48, 125] : p.at; };
  const topOf = (p) => { const b = shapeOf(p.id); return b.length ? Math.max(...b.map((x) => x.floors * x.fh)) + 4 : 4; };
  function lookAtPlace(p) {
    let t = p.look || targetOf(p); if (dist(me.p, t) < 2) t = [me.p[0] + 0.2, me.p[1] - 1];
    me.h = Math.atan2(t[0] - me.p[0], t[1] - me.p[1]); me.tilt = p.look ? 0.16 : Math.min(0.32, Math.atan2(topOf(p) * 0.36, dist(me.p, t)));
  }
  function enter(id) { // step into a room
    if (world === campus) { setMode('walk'); back = { p: me.p, h: me.h, tilt: me.tilt, f: me.f }; }
    follow = null; world = rooms[id] ||= arena(buildRoom(id, campus.look, scene.environment));
    me.p = [...world.start]; me.h = world.heading; me.tilt = 0.02; stand(0); keys.clear();
    document.body.classList.add('indoors'); $('room').textContent = world.name; fold(true); placeCamera(); usual(); wake(); view.focus({ preventScroll: true });
  }
  function leave() {
    if (world === campus) return;
    world = campus; me.p = back.p; me.h = back.h; me.tilt = back.tilt; stand(back.f); document.body.classList.remove('indoors'); placeCamera(); usual(); wake();
  }
  $('out').onclick = leave;
  const pano = $('pano');
  function openPano([title, , code]) { $('panoTitle').textContent = title; $('panoFrame').src = 'https://www.google.com/maps/embed?pb=' + code; pano.showModal(); }
  pano.addEventListener('close', () => { $('panoFrame').src = 'about:blank'; wake(); }); $('panoClose').onclick = () => pano.close();

  function goTo(p) { leave(); follow = null; setMode('walk'); me.f = p.floor || 0; me.p = pushOut([...p.view]); stand(me.f); lookAtPlace(p); placeCamera(); frame = 0; }
  function select(p) {
    picked = p;
    const d = $('detail'); d.hidden = false; $('route').hidden = true; d.replaceChildren();
    const add = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; d.append(e); return e; };
    add('h2', p.name); if (p.short) add('p', p.short); add('p', p.info); if (p.confirm) add('p', 'To confirm: ' + p.confirm, 'confirm');
    const row = add('div', '', 'row');
    for (const [text, cls, fn] of [['Show route', 'btn main', () => openRoute(p)], ['Go there', 'btn', () => { goTo(p); fold(true); }], ['Close', 'btn', () => { d.hidden = true; picked = null; }]]) { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.onclick = fn; row.append(b); }
    const extra = (title, list) => { if (!list.length) return; add('h3', title); const r = add('div', '', 'row'); for (const [t, fn] of list) { const b = document.createElement('button'); b.textContent = t; b.className = 'btn'; b.onclick = fn; r.append(b); } };
    extra('Step inside', [...(p.goes || []).map(([id, t]) => [t, () => { goTo(places[id]); fold(true); }]), ...(p.rooms || []).map(([id, t]) => [t, () => enter(id)])]);
    extra('Real 360° photos', CAMPUS.panos.filter((x) => x[3] === p.id).map((x) => [x[0], () => openPano(x)]));
    fold(false); $('body').scrollTop = 0;
    if (mode === 'sky') { const t = targetOf(p); flyTo(t, 150); }
  }
  const cats = [...new Set(CAMPUS.places.map((p) => p.cat))];
  function list() {
    const q = $('q').value.trim().toLowerCase(), box = $('list'); box.replaceChildren(); let n = 0;
    for (const c of cats) {
      const hits = CAMPUS.places.filter((p) => p.cat === c && `${p.name} ${p.short || ''} ${p.cat} ${p.info}`.toLowerCase().includes(q)); if (!hits.length) continue;
      const h = document.createElement('p'); h.className = 'cat'; h.textContent = c; box.append(h);
      for (const p of hits) { const b = document.createElement('button'); b.className = 'item'; b.textContent = p.name; b.onclick = () => select(p); box.append(b); n++; }
    }
    for (const c of new Set(CAMPUS.panos.map((x) => x[1]))) {
      const hits = CAMPUS.panos.filter((x) => x[1] === c && `${x[0]} ${c} 360 photo`.toLowerCase().includes(q)); if (!hits.length) continue;
      const h = document.createElement('p'); h.className = 'cat'; h.textContent = '360° photos: ' + c; box.append(h);
      for (const x of hits) { const b = document.createElement('button'); b.className = 'item'; b.textContent = x[0]; b.onclick = () => openPano(x); box.append(b); n++; }
    }
    $('none').hidden = n > 0;
  }
  $('q').oninput = list; list();
  const fold = (f) => { if (innerWidth > 760) return; $('panel').classList.toggle('folded', f); $('fold').textContent = f ? 'Places' : 'Hide'; $('fold').setAttribute('aria-expanded', !f); };
  $('fold').onclick = () => fold(!$('panel').classList.contains('folded'));

  // ---------- routes ----------
  for (const s of [$('from'), $('to')]) {
    if (s.id === 'from') s.add(new Option('Where I am standing', ''));
    for (const c of cats) { const g = document.createElement('optgroup'); g.label = c; for (const p of CAMPUS.places) if (p.cat === c) g.append(new Option(p.name, p.id)); s.append(g); }
    s.onchange = plan;
  }
  function openRoute(p) { leave(); $('detail').hidden = true; $('browse').hidden = true; $('route').hidden = false; $('from').value = ''; $('to').value = p.id; plan(); }
  function plan() {
    follow = null; $('follow').textContent = 'Walk this route';
    const from = places[$('from').value], to = places[$('to').value]; picked = to;
    route = Route.find(graph, from ? from.at : me.p, to.at);
    drawRoute();
    $('steps').replaceChildren();
    if (!route || route.length < 2) { $('total').textContent = route ? 'You are already there.' : 'No walking route found.'; $('follow').disabled = true; drawMap(); return; }
    $('follow').disabled = false;
    $('total').textContent = `${Math.round(route.length)} m, about ${Math.max(1, Math.round(route.length / 75))} min on foot`;
    for (const s of Route.steps(route)) { const li = document.createElement('li'), m = document.createElement('span'); li.textContent = s.text + ' '; m.textContent = `${Math.max(1, Math.round(s.metres))} m`; li.append(m); $('steps').append(li); }
    if (mode === 'sky') { const xs = route.pts.map((p) => p[0]), ys = route.pts.map((p) => p[1]); flyTo([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], Math.max(140, route.length * 0.75)); }
    drawMap();
  }
  function drawRoute() { // from the air the line is wider and shows through buildings
    if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh.material.dispose(); routeMesh = null; }
    if (!route || route.length < 2) return;
    const sky = mode === 'sky';
    routeMesh = ribbon(route.pts, sky ? 4 : 1.3, 0.75, new THREE.MeshBasicMaterial({ color: '#1477d4', transparent: true, opacity: 0.85, depthWrite: false, depthTest: !sky }));
    routeMesh.receiveShadow = false; routeMesh.renderOrder = 5;
  }
  $('follow').onclick = () => {
    if (follow) { follow = null; $('follow').textContent = 'Walk this route'; return; }
    leave(); setMode('walk'); me.p = [...route.pts[0]]; stand(0); const t = route.pts[1]; me.h = Math.atan2(t[0] - me.p[0], t[1] - me.p[1]); me.tilt = 0.04;
    follow = { i: 1, speed: 7 }; $('follow').textContent = 'Stop here'; fold(true); view.focus({ preventScroll: true });
  };
  $('clear').onclick = () => { follow = null; route = null; picked = null; drawRoute(); $('route').hidden = true; $('browse').hidden = false; drawMap(); };

  // ---------- aerial view ----------
  let flight = null;
  function flyTo(t, r) { const to = new THREE.Vector3(t[0], 0, -t[1]); flight = { t: still ? 1 : 0, a: camera.position.clone(), b: new THREE.Vector3(t[0] + r * 0.45, r * 0.75, -t[1] + r * 0.75), ta: orbit.target.clone(), tb: to }; }
  function setMode(m) {
    if (m === 'sky') leave();
    for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === m);
    if (m === mode) return;
    mode = m; document.body.classList.toggle('walk', m === 'walk'); orbit.enabled = m === 'sky'; scene.fog.far = m === 'sky' ? 2400 : 1500; scene.fog.near = m === 'sky' ? 900 : 220;
    if (m === 'sky') { follow = null; $('follow').textContent = 'Walk this route'; orbit.target.set(me.p[0], 0, -me.p[1]); flyTo([-35, -50], innerWidth > 760 ? 400 : 620); } else { flight = null; placeCamera(); }
    camera.near = m === 'sky' ? 3 : 0.3; seenP.set(1e9, 0, 0); camera.updateProjectionMatrix(); drawRoute(); usual();
  }
  $('modes').onclick = (e) => e.target.dataset.mode && setMode(e.target.dataset.mode);
  const hint = (t) => { $('hint').textContent = t; clearTimeout(hint.t); hint.t = setTimeout(usual, 6000); };
  function usual() { $('hint').textContent = world !== campus ? 'W A S D or arrow keys to walk, drag to look around.' : mode === 'walk' ? 'W A S D or arrow keys to walk, Shift to run, drag to look. Click the map to jump.' : 'Drag to rotate, scroll to zoom, right-drag to move. Click a name for details.'; }
  usual();

  // ---------- labels ----------
  const tags = CAMPUS.places.map((p) => { const el = document.createElement('button'); el.className = 'label'; el.textContent = p.short && p.id !== 'mlrit' ? p.short : p.name; el.tabIndex = -1; el.onclick = () => select(p); $('labels').append(el); const t = targetOf(p); return { p, el, w: 0, at: new THREE.Vector3(t[0], topOf(p), -t[1]) }; });
  const v = new THREE.Vector3();
  // Is the straight line from you to a place blocked by some other building?
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const hits = (a, b, poly) => poly.some((c, i) => { const d = poly[(i + 1) % poly.length]; return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0; });
  const hidden = (t) => { const a = [camera.position.x, -camera.position.z], b = [t.at.x, -t.at.z]; return CAMPUS.buildings.some((x) => x.floors > 1 && x.id !== t.p.id && hits(a, b, x.poly)); };
  function labels() {
    const W = innerWidth, H = innerHeight, used = [];
    for (const t of tags) { t.d = t.at.distanceTo(camera.position); t.w ||= t.el.offsetWidth; if (frame % 12 === 0) t.hid = mode === 'walk' && hidden(t); }
    for (const t of [...tags].sort((a, b) => (b.p === picked) - (a.p === picked) || a.d - b.d)) {
      v.copy(t.at).project(camera); const on = t.p === picked;
      let x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H; if (mode === 'walk') y = Math.max(y, 70);
      const box = [x - t.w / 2 - 4, y - 16, x + t.w / 2 + 4, y + 16];
      const show = v.z < 1 && x > -50 && x < W + 50 && y > 0 && y < H && (on || mode === 'sky' || (t.d < 190 && !t.hid)) && !used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]);
      t.el.style.visibility = show ? 'visible' : 'hidden';
      if (show) { used.push(box); t.el.style.transform = `translate(${x - t.w / 2}px,${y - 14}px)`; t.el.classList.toggle('on', on); }
    }
  }

  // ---------- map ----------
  const map = $('map'), mg = map.getContext('2d'), [bw, bs, be, bn] = CAMPUS.bounds, k = Math.min(map.width / (be - bw), map.height / (bn - bs));
  const ox = (map.width - (be - bw) * k) / 2, oy = (map.height - (bn - bs) * k) / 2;
  const mx = (p) => [ox + (p[0] - bw) * k, oy + (bn - p[1]) * k];
  const trace = (g, pts, close) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...mx(p))); if (close) g.closePath(); };
  const base = document.createElement('canvas'); base.width = map.width; base.height = map.height;
  {
    const g = base.getContext('2d'); g.fillStyle = '#f2efe6'; g.fillRect(0, 0, base.width, base.height);
    for (const a of CAMPUS.ground) if (/lawn|turf|concrete|clay|uni|zig|yard|stamp/.test(a.kind)) { trace(g, a.poly, true); g.fillStyle = { lawn: '#cfe0b8', turf: '#b7d59f', concrete: '#e2dfd6', clay: '#e6c7a6', uni: '#e6d8c8', zig: '#e6d8c8', yard: '#dccfc2', stamp: '#e3cdbf' }[a.kind]; g.fill(); }
    const { center: c, halfWidth: w, halfLength: l, lane } = CAMPUS.track, q = mx([c[0] - w - lane / 2, c[1] + l + lane / 2]);
    g.beginPath(); g.roundRect(q[0], q[1], (2 * w + lane) * k, (2 * l + lane) * k, (w + lane / 2) * k); g.fillStyle = '#b7d59f'; g.fill(); g.strokeStyle = '#dba679'; g.lineWidth = lane * k; g.stroke();
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; for (const p of CAMPUS.paths) if (p.kind !== 'none') { trace(g, p.pts); g.lineWidth = Math.max(3, p.w * k * 1.2); g.stroke(); }
    g.lineWidth = 2.5; for (const w of CAMPUS.walls) { trace(g, w.pts); g.strokeStyle = w.style === 'fence' ? '#a9b2a0' : '#b08d57'; g.stroke(); }
    for (const b of CAMPUS.buildings) { trace(g, b.poly, true); g.fillStyle = ['hospital', 'aims', 'towers'].includes(b.id) ? '#0f5272' : '#8b9aa5'; g.fill(); }
  }
  function drawMap() {
    mg.drawImage(base, 0, 0);
    if (route) { trace(mg, route.pts); mg.lineJoin = 'round'; mg.strokeStyle = '#1477d4'; mg.lineWidth = 6; mg.stroke(); }
    if (picked) { const p = mx(picked.at); mg.beginPath(); mg.arc(p[0], p[1], 8, 0, 7); mg.fillStyle = '#c22f2f'; mg.fill(); mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.stroke(); }
    const [x, y] = mx(me.p); mg.save(); mg.translate(x, y); mg.rotate(me.h); mg.beginPath(); mg.moveTo(0, -15); mg.lineTo(10, 11); mg.lineTo(0, 5); mg.lineTo(-10, 11); mg.closePath(); mg.fillStyle = '#f0a92b'; mg.strokeStyle = '#1d2b36'; mg.lineWidth = 2.5; mg.fill(); mg.stroke(); mg.restore();
  }
  map.onclick = (e) => { const r = map.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * map.width, y = ((e.clientY - r.top) / r.height) * map.height; leave(); follow = null; setMode('walk'); me.f = 0; me.p = pushOut([(x - ox) / k + bw, bn - (y - oy) / k]); stand(0); };

  // ---------- loop ----------
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; if (innerWidth > 760) camera.setViewOffset(innerWidth, innerHeight, -165, 0, innerWidth, innerHeight); else camera.clearViewOffset(); /* centre the scene beside the panel */ camera.updateProjectionMatrix(); tags.forEach((t) => { t.w = 0; }); }
  addEventListener('resize', resize); resize();
  if (innerWidth <= 760) fold(true);
  let last = 0, frame = 0, slow = 0, idle = 0, first = true, moving = false;
  const seenP = new THREE.Vector3(1e9), seenD = new THREE.Vector3(), dir = new THREE.Vector3(), oldP = new THREE.Vector3(), oldQ = new THREE.Quaternion();
  const setRatio = (r) => { if (Math.abs(renderer.getPixelRatio() - r) > 0.01) renderer.setPixelRatio(r); };
  function tick(now) {
    const raw = (now - last) / 1000 || 0, dt = Math.min(0.05, raw); last = now;
    if (mode === 'walk') walk(dt);
    else {
      if (flight) { flight.t = Math.min(1, flight.t + dt / 1.2); const s = flight.t * flight.t * (3 - 2 * flight.t); camera.position.lerpVectors(flight.a, flight.b, s); orbit.target.lerpVectors(flight.ta, flight.tb, s); if (flight.t === 1) flight = null; }
      orbit.update();
    }
    if (!follow && $('follow').textContent === 'Stop here') $('follow').textContent = 'Walk this route';
    // Draw only when something changed. While you move, a slow device drops a little sharpness; the moment you stop, the picture is drawn at full sharpness.
    const was = moving; moving = oldP.distanceToSquared(camera.position) > 1e-7 || 1 - Math.abs(oldQ.dot(camera.quaternion)) > 1e-9;
    oldP.copy(camera.position); oldQ.copy(camera.quaternion); idle = moving ? 0 : idle + 1;
    if (moving && was) { slow = raw > 0.027 && raw < 0.15 ? slow + 1 : Math.max(0, slow - 2); if (slow > 25 && ratio > (lite ? 1 : 0.8)) { slow = 0; ratio = Math.max(lite ? 1 : 0.8, ratio * 0.85); } }
    if (moving) setRatio(ratio); else if (idle === 10) { setRatio(full); wake(); }
    if (!moving && idle > 12 && awake <= 0) return;
    awake--;
    if (world === campus && !first) { camera.getWorldDirection(dir); if (seenP.distanceToSquared(camera.position) > 2.5 || seenD.distanceToSquared(dir) > 0.006 || awake > 50) { seenP.copy(camera.position); seenD.copy(dir); campus.update(camera, mode === 'sky'); } }
    const warm = []; if (first) scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; warm.push(o); } }); // the first picture draws everything once, so nothing has to load while you walk
    renderer.render(world.scene, camera); for (const o of warm) o.frustumCulled = true;
    if (first) { first = false; renderer.shadowMap.autoUpdate = false; seenP.set(1e9, 0, 0); wake(); } // nothing casts a moving shadow, so shadows are drawn once
    if (world === campus) { labels(); if (frame % 3 === 0) drawMap(); }
    frame++;
  }
  goTo(places[location.hash.slice(1)] || places.hospital); // index.html#aims opens at that place
  renderer.setAnimationLoop(tick);
  view.addEventListener('pointerdown', () => { flight = null; });
  window.campusTour = { enter, leave, renderer, get ratio() { return ratio; }, get world() { return world; }, me, goTo: (id) => goTo(places[id]), setMode, step, tick, info: () => renderer.info.render, camera, orbit, pushOut };
})();
