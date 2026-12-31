// Run after editing room.js or server.js:  node check-game.js
// Plays every game with pretend players and pretend time, then starts the real server and checks that rooms stay apart.
const assert = require('assert'), { Room, CR, FB, RACE, RIDES } = require('./room.js'), C = require('./campus-data.js');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const make = (code) => { let now = 1e6; const r = new Room({ code, rnd, now }); r.run = (s, each) => { for (let i = 0; i < s * 20; i++) { r.tick((now += 50)); each?.(); } }; r.add = (n) => { const box = [], id = r.join(n, [], (m) => box.push(JSON.parse(JSON.stringify(m)))); return { id, box, say: (m) => r.msg(id, m), at: (e, n2, h = 0) => r.msg(id, { t: 'm', p: [e, 0, n2], h, a: 0, s: 0 }), last: (t, k) => box.findLast((m) => m.t === t && (!k || m.k === k)) }; }; return r; };

{ // vehicles: one driver, a passenger, handing over, nothing from far away
  const r = make(), a = r.add('A'), b = r.add('B'), v = C.fleet.findIndex((f) => f[0] === 'bike'), [, e, n] = C.fleet[v];
  a.at(0, 0); a.say({ t: 'ride', v }); assert.strictEqual(r.players.get(a.id).v, null, 'too far to ride'); a.at(e, n); b.at(e, n); a.say({ t: 'ride', v }); b.say({ t: 'ride', v });
  assert.deepStrictEqual(r.cars.get(v).r, [a.id, b.id]); a.at(e + 9, n); assert.strictEqual(r.cars.get(v).p[0], e + 9); b.at(0, 0); assert.strictEqual(r.cars.get(v).p[0], e + 9, 'a passenger does not steer');
  r.leave(a.id); assert.deepStrictEqual(r.cars.get(v).r, [b.id]); b.say({ t: 'off' }); r.run(200); assert(!r.cars.has(v), 'abandoned vehicle goes home');
  for (const f of C.fleet) assert(RIDES[f[0]], f[0]);
}
{ // bad input never breaks a room; free text only in private rooms
  const pub = make(), pri = make('ABCDE'), x = pub.add('<b>x</b>'), y = pri.add('Y'); for (const m of [null, 5, {}, { t: 'm', p: [NaN, 1e9, 'x'] }, { t: 'ride', v: 'q' }, { t: 'leave', g: 'constructor' }, { t: 'g', g: '__proto__' }, { t: 'shot' }, { t: 'w', w: 'nowhere' }]) x.say(m);
  assert(pub.players.get(x.id).p.every(Number.isFinite)); assert.strictEqual(pub.name(x.id), 'bxb'); pub.run(2); pri.run(2); x.say({ t: 'say', x: 'free text' }); y.say({ t: 'say', x: 'free text' }); assert(!x.last('say')); assert.strictEqual(y.last('say').x, 'free text');
}
{ // cricket: every timing gives a sensible ball; a full match for two reaches a winner
  const count = {}; for (let i = 0; i < 4000; i++) { const b = { line: (rnd() - 0.5) * 0.9, len: 2 + rnd() * 5.5, v: 13.5 + rnd() * 6, spin: 0 }, t = CR.arrive(b), p = CR.ball(b, t); assert(Math.abs(p[1] - CR.crease) < 0.01 && p[2] >= 0.04 && p[2] < 2.2, 'ball reaches the bat'); const h = CR.swing(b, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 2, i % 2, rnd()), o = h && CR.outcome(CR.hit(h), CR.field, rnd()); const k = !h ? 'miss' : (i % 2 ? 'loft ' : 'low ') + (o.out || o.runs); count[k] = (count[k] || 0) + 1; }
  console.log('cricket shots', JSON.stringify(count)); assert(count['loft 6'] > 60 && count['low 4'] > 60 && count['loft Caught'] > 60);
  const r = make(), a = r.add('A'), b = r.add('B'); for (const p of [a, b]) { p.at(-141, -89); p.say({ t: 'join', g: 'cr' }); }
  let balls = 0; r.run(200, () => { const g = r.games.cr; if (g.phase === 'bowl' && g.bowler) (g.bowler === a.id ? a : b).say({ t: 'g', g: 'cr', k: 'bowl', line: 0.5, len: 4, v: 16 }); else if (g.phase === 'air' && r.now > g.until - 900) { balls++; (g.batter === a.id ? a : b).say({ t: 'g', g: 'cr', k: 'bat', e: 0.03, a: 0.4, loft: balls % 2 }); } });
  assert(a.last('cr', 'over')?.win, 'the last innings names a winner'); assert.strictEqual(a.box.filter((m) => m.k === 'over').length, 2, 'one innings each, then the match stops'); assert.strictEqual(a.box.filter((m) => m.k === 'res').length, a.box.filter((m) => m.k === 'ball').length, 'every ball gets a result'); assert.strictEqual(r.games.cr.phase, 'idle');
  const s = make(), c = s.add('C'); c.say({ t: 'join', g: 'cr' }); const g = s.games.cr, inns = () => c.box.filter((m) => m.k === 'over').length; s.run(120); assert.strictEqual(inns(), 1); assert(!g.q.includes(c.id) && g.phase === 'idle', 'out: you leave, and nothing starts by itself');
  s.run(30); assert.strictEqual(inns(), 1); c.say({ t: 'join', g: 'cr' }); assert(g.phase === 'ready' && g.ball === 0 && g.score[c.id].r === 0, 'joining again starts a new innings'); s.run(120); assert.strictEqual(inns(), 2); c.say({ t: 'join', g: 'cr' }); s.leave(c.id); assert.strictEqual(g.phase, 'idle');
}
{ // football: two teams, a goal counts, the keeper can save
  const r = make(), a = r.add('A'), b = r.add('B'), f = r.games.fb; a.at(...FB.at); b.at(FB.at[0], FB.at[1] - 9); r.run(1); assert.notStrictEqual(f.team[a.id], f.team[b.id]);
  let goals = 0; for (let i = 0; i < 60; i++) { r.run(7); f.b = [0, 20, 0.11]; f.v = [0, 0, 0]; f.free = 0; a.at(FB.at[0], FB.at[1] + 18.6); a.say({ t: 'g', g: 'fb', k: 'kick', a: (rnd() - 0.5) * 0.36, p: 0.9, up: rnd() * 0.3 }); const was = a.box.filter((m) => m.k === 'goal').length; r.run(2); goals += a.box.filter((m) => m.k === 'goal').length > was; } console.log('football goals', goals, 'of 60'); assert(goals > 12 && goals < 55);
}
{ // race: bikes on the grid, checkpoints in order, a winner
  const r = make(), a = r.add('A'), b = r.add('B'); for (const p of [a, b]) p.say({ t: 'join', g: 'rc' }); assert(r.players.get(a.id).v !== null && r.players.get(b.id).v !== r.players.get(a.id).v); r.run(13); assert.strictEqual(r.games.rc.phase, 'go');
  a.say({ t: 'g', g: 'rc', k: 'cp' }); assert.strictEqual(r.games.rc.r[a.id].cp, 0, 'not there yet'); for (const p of RACE.cps) for (const q of [a, b]) { q.at(...p); q.say({ t: 'g', g: 'rc', k: 'cp' }); r.run(1); } assert.strictEqual(r.games.rc.phase, 'done'); assert(a.last('rc').best); r.run(9); assert.strictEqual(r.games.rc.phase, 'idle');
}
{ // catch: touching passes it on, the round ends
  const r = make(), a = r.add('A'), b = r.add('B'); a.at(0, 0); b.at(50, 0); for (const p of [a, b]) p.say({ t: 'join', g: 'tg' }); const it = r.games.tg.it; r.run(5); a.at(50, 0); r.run(0.2); assert.notStrictEqual(r.games.tg.it, it); r.run(125); assert(a.last('tg', 'end'));
}
(async () => { // the real server
  process.env.PORT = 18123; const quiet = console.log; console.log = () => {}; require('./server.js'); await new Promise((r) => setTimeout(r, 300)); console.log = quiet;
  const go = (room, name) => new Promise((ok) => { const ws = new WebSocket('ws://localhost:18123'), box = []; ws.onmessage = (e) => { const m = JSON.parse(e.data); box.push(m); if (m.t === 'hi' || m.t === 'no') ok({ ws, box, hi: m, send: (x) => ws.send(JSON.stringify(x)) }); }; ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, room })); });
  const a = await go('', 'A'), b = await go('', 'B'), c = await go('NEW', 'C'), d = await go(c.hi.code.toLowerCase(), 'D'), x = await go('ZZZZZ', 'X');
  assert.strictEqual(b.hi.ps.length, 2); assert.strictEqual(d.hi.ps.length, 2); assert.match(c.hi.code, /^[A-Z]{5}$/); assert.strictEqual(x.hi.t, 'no');
  c.ws.send('not json'); c.send({ t: 'say', x: 'only friends' }); a.send({ t: 'm', p: [5, 0, 6], h: 1, a: 0, s: 0 }); await new Promise((r) => setTimeout(r, 400));
  assert(d.box.some((m) => m.t === 'say')); assert(!a.box.concat(b.box).some((m) => m.t === 'say'), 'private talk stays private'); assert(b.box.some((m) => m.t === 's' && m.p[0]?.[1] === 5));
  for (const [u, s] of [['/', 200], ['/game.js', 200], ['/server.js', 404], ['/package.json', 404], ['/.git/config', 404], ['/..%2f..%2fx', 404], ['/%', 404]]) assert.strictEqual((await fetch('http://localhost:18123' + u)).status, s, u);
  a.ws.close(); await new Promise((r) => setTimeout(r, 200)); assert(b.box.some((m) => m.t === 'out')); console.log('OK: vehicles, cricket, football, race, catch, public campus and private rooms.'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
