// One campus full of players: who is where, who rides what, and the rules of every game.
// server.js runs one Room for everybody and one per private code. Without a server the browser runs a Room of its own, so playing alone uses the same rules.
// Metres; positions are [east, height, north]; headings are radians clockwise from north.
const Play = (() => {
  const C = typeof CAMPUS !== 'undefined' ? CAMPUS : require('./campus-data.js'), G = 9.81;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0), flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

  // ---------- vehicles ---------- top speed m/s, pull m/s2, wheelbase, half length, half width, seats [ahead, right, height], open = rider can be seen
  const car = (o) => ({ top: 17, pull: 6, base: 2.6, len: 2.1, wide: 0.88, seats: [[0.1, 0.36], [0.1, -0.36], [-0.8, 0.36], [-0.8, -0.36]], ...o });
  const RIDES = {
    hatch: car({ name: 'car', len: 1.93 }), sedan: car({ name: 'car', top: 19, len: 2.15 }), mpv: car({ name: 'MPV', top: 16, len: 2.25 }),
    bus: { name: 'college bus', top: 13, pull: 3, base: 5.4, len: 5.2, wide: 1.25, seats: Array.from({ length: 21 }, (_, i) => (i ? [3 - Math.floor((i - 1) / 4) * 1.5, [0.95, 0.45, -0.45, -0.95][(i - 1) % 4]] : [4.4, 0.6])) },
    ambulance: car({ name: 'ambulance', top: 18, base: 3.2, len: 2.55, wide: 0.97 }), auto: car({ name: 'auto', top: 11, pull: 4, base: 1.9, len: 1.3, wide: 0.65, seats: [[0.35, 0], [-0.5, 0.25], [-0.5, -0.25]] }),
    bike: { name: 'bike', top: 18, pull: 7.5, base: 1.26, len: 1, wide: 0.38, open: true, seats: [[-0.22, 0, 0.83], [-0.6, 0, 0.87]] },
    scooter: { name: 'scooter', top: 14, pull: 6, base: 1.2, len: 0.9, wide: 0.38, open: true, seats: [[-0.2, 0, 0.78], [-0.55, 0, 0.82]] },
  };

  // ---------- cricket ---------- local frame of the real pitch: x to the right, y up the pitch towards the north, batter at the south end
  const CR = {
    at: (x, y) => [-141.3 + x * 0.9916 + y * 0.13, -89 - x * 0.13 + y * 0.9916], local: (e, n) => [(e + 141.3) * 0.9916 - (n + 89) * 0.13, (e + 141.3) * 0.13 + (n + 89) * 0.9916],
    north: 0.1304, rope: { cy: 8, rx: 40, ry: 37 }, field: [[14, 14], [-14, 12], [26, -2], [-26, -4], [15, 34], [-15, 35], [3, -22]], crease: -8, balls: 6,
    lead: 1.3, // seconds of run-up between "bowl" and the ball leaving the hand
  };
  CR.edge = (x, y) => Math.hypot(x / CR.rope.rx, (y - CR.rope.cy) / CR.rope.ry); // 1 = on the rope
  // b = { line, len, v, spin }: where it pitches (metres off the middle stump, metres in front of the crease) and its pace
  CR.bounce = (b) => (9 - (CR.crease + b.len)) / b.v;
  CR.arrive = (b) => CR.bounce(b) + b.len / (b.v * 0.86);
  CR.ball = (b, t) => {
    const t1 = CR.bounce(b), yb = CR.crease + b.len, z0 = 1.7, vz = (0.04 - z0 + (G / 2) * t1 * t1) / t1;
    if (t < t1) return [0.35 + ((b.line - 0.35) * t) / t1, 9 - b.v * t, z0 + vz * t - (G / 2) * t * t];
    const s = t - t1, up = Math.abs(vz - G * t1) * 0.58, z = 0.04 + up * s - (G / 2) * s * s; return [b.line + b.spin * s, yb - b.v * 0.86 * s, Math.max(0.04, z)];
  };
  CR.bowled = (b) => { const p = CR.ball(b, CR.arrive(b) + 0.1); return Math.abs(p[0]) < 0.16 && p[2] < 0.76; }; // would it hit the stumps
  // The whole path of a hit ball, 30 points a second, until it stops or crosses the rope.
  CR.hit = (h) => {
    const dt = 1 / 30, pts = []; let [x, y, z] = [h.x, CR.crease, h.z], vx = Math.sin(h.a) * Math.cos(h.up) * h.v, vy = Math.cos(h.a) * Math.cos(h.up) * h.v, vz = Math.sin(h.up) * h.v, first = -1, rope = -1;
    for (let i = 0; i < 300 && rope < 0; i++) {
      pts.push([x, y, z]); const v = Math.hypot(vx, vy); if (v < 0.4 && z < 0.1) break;
      const air = z > 0.06 || vz > 0.5, slow = air ? 1 - 0.004 * v * dt : Math.max(0, 1 - (3.2 * dt) / v); vx *= slow; vy *= slow; vz -= G * dt; x += vx * dt; y += vy * dt; z += vz * dt;
      if (z < 0.04) { z = 0.04; if (first < 0) first = i; if (vz < -1) { vz *= -0.42; vx *= 0.78; vy *= 0.78; } else vz = 0; }
      if (CR.edge(x, y) >= 1) { rope = i; pts.push([x, y, z]); }
    }
    return { pts, first: first < 0 ? pts.length : first, rope };
  };
  // Swing -> hit ball. e = seconds late (+) or early (-), a = aimed direction, null when the bat misses.
  CR.swing = (b, e, a, loft, r) => { const q = 1 - Math.abs(e) / 0.2; if (q <= 0) return null; const p = CR.ball(b, CR.arrive(b)); return { q, x: p[0], z: clamp(p[2], 0.15, 1.3), a: a + e * 4 + (r - 0.5) * 0.12, up: loft ? 0.5 + q * 0.2 : 0.03 + (1 - q) * 0.5, v: (loft ? 13 : 12) + q * (loft ? 15 : 17) }; };
  // Which helper gets to it first, and what that means.
  CR.outcome = (path, crew, r) => {
    let best = null;
    crew.forEach(([x, y], k) => { for (let i = 8; i < path.pts.length && (!best || i < best.i); i++) { const p = path.pts[i]; if (p[2] < 2.3 && Math.hypot(p[0] - x, p[1] - y) < 5.2 * (i / 30 - 0.3) + 0.5) { best = { i, k }; break; } } });
    if (best && best.i < path.first && r < 0.7) return { ...best, runs: 0, out: 'Caught' };
    if (path.rope >= 0 && (!best || best.i >= path.rope)) return { i: path.rope, k: -1, runs: path.first >= path.rope ? 6 : 4 };
    const i = best ? best.i : path.pts.length - 1, p = path.pts[i]; return { i, k: best ? best.k : -1, runs: Math.min(3, Math.floor((i / 30 + Math.hypot(p[0], p[1]) / 24) / 2.1)) };
  };

  class Cricket {
    constructor(room) { this.room = room; this.q = []; this.score = {}; this.past = []; this.ball = 0; this.phase = 'idle'; this.until = 0; this.best = null; } // q: the first bats, the second bowls, the rest field; past: innings already over in this match
    get batter() { return this.q[0]; }
    get bowler() { return this.q[1] ?? null; }
    crew() { const n = Math.max(2, 7 - Math.max(0, this.q.length - 2)); return CR.field.slice(0, n); }
    state() { return { t: 'cr', k: 'st', q: this.q, bat: this.batter, bowl: this.bowler, score: this.score, past: this.past.slice(-5), ball: this.ball, phase: this.phase, crew: this.crew().length, best: this.best }; }
    tell(m) { this.room.all({ t: 'cr', ...m }); }
    share() { this.room.all(this.state()); }
    set(phase, wait) { this.phase = phase; this.until = this.room.now + wait; }
    join(id) { if (this.q.includes(id) || this.q.length >= 11) return; this.q.push(id); this.score[id] = { r: 0, b: 0 }; if (this.phase === 'idle') { this.ball = 0; this.past = []; this.set('ready', 3500); } this.share(); }
    leave(id) {
      const k = this.q.indexOf(id); if (k < 0) return; this.q.splice(k, 1); delete this.score[id];
      if (!k) this.ball = 0; if (!this.q.length) this.phase = 'idle'; else if (!k || (k === 1 && this.phase !== 'rest')) this.set('ready', 3000); this.share();
    }
    msg(id, m) {
      if (m.k === 'bowl' && this.phase === 'bowl' && id === this.bowler) this.bowl({ line: num(m.line, -1.1, 1.1), len: num(m.len, 1.2, 10), v: num(m.v, 11, 23), spin: num(m.spin, -1.6, 1.6) });
      if (m.k === 'bat' && this.phase === 'air' && id === this.batter) this.bat(num(m.e, -1, 1), num(m.a, -7, 7), !!m.loft);
    }
    bowl(b) { this.b = b; this.e = null; this.set('air', (CR.lead + CR.arrive(b)) * 1000 + 450); this.tell({ k: 'ball', b }); }
    bat(e, a, loft) {
      if (this.e !== null) return; const h = CR.swing(this.b, e, a, loft, this.room.rnd()); if (!h) { this.e = e; return; } // swung and missed: the ball still has to get there
      this.path = CR.hit(h); this.res = CR.outcome(this.path, this.crew(), this.room.rnd()); this.t0 = this.room.now + 100; this.set('hit', (this.res.i / 30) * 1000 + 100); /* the bat comes down in a tenth of a second */ this.tell({ k: 'hit', h, res: this.res });
    }
    missed() { this.done({ runs: 0, out: CR.bowled(this.b) ? 'Bowled' : null, miss: true, e: this.e }); }
    done(res) {
      const s = this.score[this.batter], who = this.batter; if (!s) return this.set('ready', 1500);
      s.r += res.runs; s.b++; if (res.out) s.out = res.out; this.ball++; if (res.by) { const f = this.score[res.by]; if (f) f.c = (f.c || 0) + 1; }
      if (!this.best || s.r > this.best.r) this.best = { r: s.r, n: this.room.name(who) }; this.set('rest', 2800); this.tell({ ...res, k: 'res', who }); this.share();
    }
    tick(now) {
      if (this.phase === 'hit' && now > this.t0 + 350) { // people in the field stop or catch the ball by getting to it
        const i = Math.floor((now - this.t0) * 0.03), p = this.path.pts[Math.min(i, this.path.pts.length - 1)], [e, n] = CR.at(p[0], p[1]);
        for (const id of this.q) if (id !== this.batter) { const a = this.room.players.get(id); if (a && !a.w && a.v === null && p[2] < a.p[1] + 2.6 && Math.hypot(a.p[0] - e, a.p[2] - n) < 1.7) { const air = i < this.path.first; return this.done({ runs: air ? 0 : Math.min(3, Math.floor((i / 30 + Math.hypot(p[0], p[1]) / 24) / 2.1)), out: air ? 'Caught' : null, by: id }); } }
      }
      if (this.phase === 'idle' || now < this.until) return;
      if (this.phase === 'ready') { this.set('bowl', this.bowler ? 14000 : 0); this.share(); }
      else if (this.phase === 'bowl') { const r = this.room.rnd; this.bowl({ line: (r() - 0.5) * 0.9, len: 2 + r() * 5.5, v: 13.5 + r() * 6, spin: r() < 0.35 ? (r() - 0.5) * 2 : 0 }); }
      else if (this.phase === 'air') this.missed();
      else if (this.phase === 'hit') this.done(this.res);
      else if (this.phase === 'rest') {
        const id = this.batter, s = this.score[id]; if (this.ball < CR.balls && !s.out) { this.set('ready', 1200); return this.share(); }
        this.past.push({ id, n: this.room.name(id), r: s.r, out: s.out }); const top = [...this.past].sort((a, b) => b.r - a.r); // out, or six balls faced: your innings is over and you leave the game until you join again
        this.tell({ k: 'over', who: id, r: s.r, out: s.out, win: this.q.length > 1 || !top[1] ? null : top[0].r === top[1].r ? 'tie' : top[0] }); this.leave(id);
      }
    }
  }

  // ---------- football ---------- on the grass inside the running track; x to the east, y to the north
  const FB = { at: [197, 100], w: 20, l: 35, goal: 3.2, bar: 2.3, win: 5 };
  class Football {
    constructor(room) { this.room = room; this.team = {}; this.score = [0, 0]; this.keep = [0, 0]; this.reset(); this.pause = 0; }
    reset() { this.b = [0, 0, 0.11]; this.v = [0, 0, 0]; }
    state() { return { t: 'fb', k: 'st', team: this.team, score: this.score }; }
    leave(id) { if (id in this.team) { delete this.team[id]; if (!Object.keys(this.team).length) { this.score = [0, 0]; this.reset(); } this.room.all(this.state()); } }
    msg(id, m) {
      const p = this.room.players.get(id); if (m.k !== 'kick' || !(id in this.team) || Math.hypot(p.p[0] - FB.at[0] - this.b[0], p.p[2] - FB.at[1] - this.b[1]) > 2.6 || this.b[2] > 2.2 || this.pause > this.room.now) return;
      const v = 8 + num(m.p, 0, 1) * 19, a = num(m.a, -99, 99); this.v = [Math.sin(a) * v, Math.cos(a) * v, 1 + num(m.p, 0, 1) * num(m.up, 0, 1) * 9]; this.free = this.room.now + 350; this.last = id; this.room.all({ t: 'fb', k: 'kick' });
    }
    tick(now, dt) {
      const near = []; let changed = false;
      for (const [id, a] of this.room.players) {
        const x = a.p[0] - FB.at[0], y = a.p[2] - FB.at[1], on = !a.w && a.v === null && Math.abs(x) < FB.w + 2 && Math.abs(y) < FB.l + 2, off = a.w || Math.abs(x) > FB.w + 9 || Math.abs(y) > FB.l + 9;
        if (on && !(id in this.team)) { const n = Object.values(this.team), r = n.filter((k) => !k).length; this.team[id] = r > n.length - r ? 1 : 0; changed = true; }
        if (id in this.team && off) { this.leave(id); continue; } if (on) near.push([x, y, a]);
      }
      if (changed) this.room.all(this.state());
      this.live = near.length > 0; if (!this.live) return; if (this.pause) { if (now < this.pause) return; this.pause = 0; this.reset(); }
      const { b, v } = this;
      for (const [x, y, a] of near) { const dx = b[0] - x, dy = b[1] - y, d = Math.hypot(dx, dy) || 0.01; if (d < 0.75 && b[2] < 1.2 && now > (this.free || 0)) { const s = Math.hypot(a.vx, a.vy); v[0] = a.vx * 1.18 + (dx / d) * (1 + s * 0.1); v[1] = a.vy * 1.18 + (dy / d) * (1 + s * 0.1); b[0] = x + (dx / d) * 0.76; b[1] = y + (dy / d) * 0.76; } }
      for (let i = 0; i < 3; i++) {
        const h = dt / 3, s = Math.hypot(v[0], v[1]), low = b[2] < 0.13 && Math.abs(v[2]) < 0.6, k = low ? Math.max(0, 1 - (2.4 * h) / (s || 1)) : 1 - 0.006 * s * h; v[0] *= k; v[1] *= k; v[2] -= G * h; const was = b[1];
        for (let j = 0; j < 3; j++) b[j] += v[j] * h; if (b[2] < 0.11) { b[2] = 0.11; v[2] = v[2] < -0.8 ? -v[2] * 0.6 : 0; }
        for (const g of [0, 1]) { const e = g ? 1 : -1, want = clamp(b[0], -FB.goal + 0.6, FB.goal - 0.6); this.keep[g] += clamp(want - this.keep[g], -2.7 * h, 2.7 * h); const y = e * (FB.l - 0.7); if ((was - y) * (b[1] - y) <= 0 && v[1] * e > 0 && Math.abs(b[0] - this.keep[g]) < 0.6 && b[2] < 1.9) { b[1] = y - e * 0.1; v[1] *= -0.45; v[0] += (this.room.rnd() - 0.5) * 8; v[2] = 2; } } // the keepers
        if (Math.abs(b[1]) > FB.l) { if (Math.abs(b[0]) < FB.goal && b[2] < FB.bar) return this.goal(b[1] > 0 ? 0 : 1, now); b[1] = Math.sign(b[1]) * FB.l; v[1] *= -0.6; }
        if (Math.abs(b[0]) > FB.w) { b[0] = Math.sign(b[0]) * FB.w; v[0] *= -0.6; }
      }
    }
    goal(side, now) { this.score[side]++; const won = this.score[side] >= FB.win; this.pause = now + (won ? 6000 : 3000); this.room.all({ t: 'fb', k: 'goal', side, who: this.last, own: this.team[this.last] !== side, won, score: [...this.score] }); if (won) this.score = [0, 0]; this.room.all(this.state()); }
  }

  // ---------- race ---------- one lap of the real roads round both colleges
  const RACE = { cps: [[27, -65], [9, -130], [-16, -228], [-38, -243], [-81, -238.5], [-121, -217.6], [-180, -200.6], [-221, -150], [-222, -88], [-253.4, -56.7], [-245, 12], [-156, -2], [-78, -23], [3, -56]], wait: 12000 };
  RACE.grid = (i) => { const [a, b] = [[34, -45], [41, -23]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], d = 2 + Math.floor(i / 2) * 3, s = i % 2 ? 1.2 : -1.2; return [a[0] + u[0] * d - u[1] * s, a[1] + u[1] * d + u[0] * s, Math.atan2(-u[0], -u[1])]; };
  class Race {
    constructor(room) { this.room = room; this.phase = 'idle'; this.r = {}; this.best = null; }
    state() { return { t: 'rc', k: 'st', phase: this.phase, r: this.r, left: this.until - this.room.now, best: this.best }; }
    join(id) {
      if (this.phase === 'go') return this.room.to(id, { t: 'note', x: 'A race is running. You can join the next one.' }); if (this.r[id] || Object.keys(this.r).length >= 12) return;
      const spot = Math.min(...Array.from({ length: 12 }, (_, i) => i).filter((i) => !Object.values(this.r).some((x) => x.spot === i))), [e, n, h] = RACE.grid(spot); if (!this.room.lend(id, e, n, h)) return this.room.to(id, { t: 'note', x: 'Every bike is taken. Try again in a minute.' });
      this.r[id] = { spot, cp: 0 }; if (this.phase === 'idle') { this.phase = 'wait'; this.until = this.room.now + RACE.wait; } this.room.all(this.state());
    }
    leave(id) { if (!this.r[id]) return; delete this.r[id]; this.over(); this.room.all(this.state()); }
    over() { const l = Object.values(this.r); if (!l.length) { this.phase = 'idle'; } else if (this.phase === 'go' && l.every((x) => x.time)) { this.phase = 'done'; this.until = this.room.now + 8000; } }
    msg(id, m) {
      const x = this.r[id], a = this.room.players.get(id); if (this.phase !== 'go' || m.k !== 'cp' || !x || x.time) return; const p = RACE.cps[x.cp]; if (Math.hypot(a.p[0] - p[0], a.p[2] - p[1]) > 16) return;
      if (++x.cp === RACE.cps.length) { x.time = (this.room.now - this.t0) / 1000; if (!this.best || x.time < this.best.t) this.best = { t: x.time, n: this.room.name(id) }; this.over(); } this.room.all(this.state());
    }
    tick(now) {
      if (this.phase === 'idle' || now < this.until) return;
      if (this.phase === 'wait') { this.phase = 'go'; this.t0 = now; this.until = now + 240000; } else { this.phase = 'idle'; this.r = {}; } this.room.all(this.state());
    }
  }

  // ---------- catch ---------- one player is "it"; touch somebody to pass it on; whoever was "it" for the shortest time wins
  class Catch {
    constructor(room) { this.room = room; this.in = {}; this.it = null; this.until = 0; }
    state() { return { t: 'tg', k: 'st', in: this.in, it: this.it, left: this.until - this.room.now }; }
    join(id) { if (id in this.in) return; this.in[id] = 0; const l = Object.keys(this.in); if (!this.it && l.length > 1) { this.it = +l[Math.floor(this.room.rnd() * l.length)]; this.until = this.room.now + 120000; this.safe = this.room.now + 4000; } this.room.all(this.state()); }
    leave(id) { if (!(id in this.in)) return; delete this.in[id]; const l = Object.keys(this.in); if (l.length < 2) this.it = null; else if (this.it === id) this.it = +l[0]; this.room.all(this.state()); }
    tick(now, dt) {
      if (!this.it) return; this.in[this.it] += dt; const a = this.room.players.get(this.it);
      if (now > this.until) { const win = +Object.keys(this.in).sort((x, y) => this.in[x] - this.in[y])[0]; this.room.all({ t: 'tg', k: 'end', win, in: this.in }); this.in = {}; this.it = null; return this.room.all(this.state()); }
      if (now > this.safe) for (const k in this.in) { const b = this.room.players.get(+k); if (+k !== this.it && a.w === b.w && flat(a.p, b.p) < 1.5 && Math.abs(a.p[1] - b.p[1]) < 2) { this.it = +k; this.safe = now + 2500; return this.room.all(this.state()); } }
    }
  }

  // ---------- weather ---------- one timetable for the whole campus, read off the clock, so everybody has the same sky
  const SKIES = [['sun', 300], ['cloud', 75], ['rain', 150], ['cloud', 75]], skyAt = (ms) => { let s = (ms / 1000) % SKIES.reduce((a, q) => a + q[1], 0); for (const [k, len] of SKIES) { if (s < len) return k; s -= len; } }; // seconds

  // ---------- the room ----------
  const SAY = ['Hello!', 'Follow me', 'Come and play cricket', 'Football, anyone?', 'Let us race', 'Good shot!', 'Well played', 'Wait for me', 'Where are you?', 'Thank you', 'Sorry', 'Bye'];
  const PUBLIC_MAX = 150, SEE = 40, EMPTY_RESET = 180000;
  const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Student';
  class Room {
    constructor({ code = null, rnd = Math.random, now = Date.now() } = {}) {
      Object.assign(this, { code, rnd, now, players: new Map(), cars: new Map(), next: 1, beat: 0, hoop: null, last: now }); // cars: only the vehicles that have been moved
      this.games = { cr: new Cricket(this), fb: new Football(this), rc: new Race(this), tg: new Catch(this) };
    }
    all(m) { for (const p of this.players.values()) p.send(m); }
    to(id, m) { this.players.get(id)?.send(m); }
    name(id) { return this.players.get(id)?.name || 'Student'; }
    card(id, p) { return [id, p.name, p.look, p.w]; }
    join(name, look, send) {
      const id = this.next++, p = { name: cleanName(name), look: [0, 1, 2, 3, 4, 5].map((i) => Math.floor(num(look?.[i], 0, 15))), send, p: [0, 0, 0], h: 0, a: 0, s: 0, w: '', v: null, vx: 0, vy: 0, at: this.now, chat: 0 };
      this.all({ t: 'in', p: this.card(id, p) }); this.players.set(id, p);
      send({ t: 'hi', id, code: this.code, ps: [...this.players].map(([i, q]) => this.card(i, q)), cars: [...this.cars].map(([v, c]) => [v, c.p, c.h, c.r]), games: [...Object.values(this.games).map((g) => g.state()), { t: 'bb', best: this.hoop }], sky: skyAt(this.now) }); return id;
    }
    leave(id) { if (!this.players.has(id)) return; this.off(id); for (const g of Object.values(this.games)) g.leave(id); this.players.delete(id); this.all({ t: 'out', id }); }
    // vehicles
    car(v) { let c = this.cars.get(v); if (!c) { const f = C.fleet[v]; c = { p: [f[1], 0, f[2]], h: Math.PI / 2 - (f[3] * Math.PI) / 180, r: [], idle: this.now }; this.cars.set(v, c); } return c; }
    tellCar(v) { const c = this.cars.get(v); this.all({ t: 'v', v, p: c.p, h: c.h, r: c.r }); }
    ride(id, v) {
      const a = this.players.get(id), f = C.fleet[v]; if (!f || a.v !== null || a.w) return; const c = this.car(v), k = RIDES[f[0]]; if (flat(a.p, c.p) > k.len + 5 || c.r.length >= k.seats.length) return;
      c.r.push(id); a.v = v; this.tellCar(v);
    }
    off(id) { const a = this.players.get(id); if (!a || a.v === null) return; const v = a.v, c = this.cars.get(v); a.v = null; c.r = c.r.filter((x) => x !== id); c.idle = this.now; this.tellCar(v); }
    lend(id, e, n, h) { // a bike nobody is using, brought to this spot
      const a = this.players.get(id); this.off(id); const v = C.fleet.findIndex((f, i) => f[0] === 'bike' && !this.cars.get(i)?.r.length); if (v < 0) return false;
      const c = this.car(v); c.p = [e, 0, n]; c.h = h; c.r = [id]; a.v = v; a.w = ''; a.p = [...c.p]; this.all({ t: 'w', id, w: '' }); this.tellCar(v); return true;
    }
    msg(id, m) {
      const a = this.players.get(id); if (!a || !m || typeof m !== 'object') return;
      if (m.t === 'm' && Array.isArray(m.p)) {
        const [B, p] = [C.bounds, [num(m.p[0], -340, 340), num(m.p[1], -5, 40), num(m.p[2], -310, 310)]]; const dt = Math.max(0.03, (this.now - a.at) / 1000);
        if (!a.w) { p[0] = clamp(p[0], B[0], B[2]); p[2] = clamp(p[2], B[1], B[3]); } const k = 0.6; a.vx += (clamp((p[0] - a.p[0]) / dt, -9, 9) - a.vx) * k; a.vy += (clamp((p[2] - a.p[2]) / dt, -9, 9) - a.vy) * k;
        a.at = this.now; a.p = p; a.h = num(m.h, -1e4, 1e4); a.a = Math.floor(num(m.a, 0, 20)); a.s = num(m.s, -30, 30);
        if (a.v !== null) { const c = this.cars.get(a.v); if (c.r[0] === id) { c.p = p; c.h = a.h; c.idle = this.now; } }
      } else if (m.t === 'ride') this.ride(id, Math.floor(num(m.v, -1, 1e4)));
      else if (m.t === 'off') this.off(id);
      else if (m.t === 'w') { this.off(id); a.w = ['', 'stadium', 'classroom', 'library', 'auditorium', 'cafeteria'].includes(m.w) ? m.w : ''; for (const g of ['cr', 'rc']) if (a.w) this.games[g].leave(id); this.all({ t: 'w', id, w: a.w }); }
      else if (m.t === 'say') { if (this.now < a.chat) return; a.chat = this.now + 1200; const x = Number.isInteger(m.x) ? SAY[m.x] : this.code ? String(m.x ?? '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 120) : null; if (x) this.all({ t: 'say', id, x }); } // free text only among friends; the public campus uses ready-made lines
      else if (m.t === 'join' && this.games[m.g]?.join) { if (m.g !== 'tg') for (const g of ['cr', 'rc']) if (g !== m.g) this.games[g].leave(id); this.games[m.g].join(id); }
      else if (m.t === 'leave' && this.games[m.g]?.leave) this.games[m.g].leave(id);
      else if (m.t === 'horn') { if (a.v !== null && this.now > (a.horn || 0)) { a.horn = this.now + 400; this.all({ t: 'horn', id }); } }
      else if (m.t === 'shot') { if (this.now > (a.shot || 0)) { a.shot = this.now + 400; for (const [i, p] of this.players) if (i !== id && flat(p.p, a.p) < 80) p.send({ t: 'shot', id, f: [0, 1, 2].map((i) => num(m.f?.[i], -400, 400)), g: [0, 1, 2].map((i) => num(m.g?.[i], -400, 400)), ok: !!m.ok }); } }
      else if (m.t === 'bb') { const n = Math.floor(num(m.n, 0, 120)); if (!this.hoop || n > this.hoop.n) { this.hoop = { n, who: a.name }; this.all({ t: 'bb', best: this.hoop }); } }
      else if (m.t === 'g' && this.games[m.g]?.msg) this.games[m.g].msg(id, m);
    }
    tick(now) { // 20 times a second
      const dt = Math.min(0.1, (now - this.last) / 1000); this.last = this.now = now; for (const g of Object.values(this.games)) g.tick(now, dt);
      const sky = skyAt(now); if (sky !== this.sky) { if (this.sky) this.all({ t: 'sky', k: sky }); this.sky = sky; }
      if (++this.beat % 2) return; // positions go out 10 times a second, to each player the 40 people nearest to them
      if (this.beat % 100 === 0) for (const [v, c] of this.cars) if (!c.r.length && now - c.idle > EMPTY_RESET) { this.cars.delete(v); this.all({ t: 'v', v, p: null }); } // an abandoned vehicle goes back to its parking place
      const rows = [...this.players].map(([id, a]) => [id, a, [id, ...a.p.map((v) => Math.round(v * 100) / 100), Math.round(a.h * 1000) / 1000, a.a, Math.round(a.s * 10) / 10]]), fb = this.games.fb, ball = fb.live ? [...fb.b, ...fb.keep].map((v) => Math.round(v * 100) / 100) : null;
      for (const [id, me] of this.players) {
        let l = rows.filter(([i, a]) => i !== id && a.w === me.w); if (l.length > SEE) l = l.map((r) => [flat(r[1].p, me.p), r]).sort((a, b) => a[0] - b[0]).slice(0, SEE).map((r) => r[1]);
        const m = { t: 's', p: l.map((r) => r[2]) }; if (ball && Math.hypot(me.p[0] - FB.at[0], me.p[2] - FB.at[1]) < 130) m.b = ball; me.send(m);
      }
    }
  }
  return { Room, RIDES, CR, FB, RACE, SAY, PUBLIC_MAX, cleanName, skyAt };
})();
if (typeof module !== 'undefined') module.exports = Play;
