// Serves the game and connects the players:  node server.js   (PORT=8123 by default)
// One public campus for everybody, plus private rooms that open with a five-letter code and disappear when they are empty.
const http = require('http'), fs = require('fs'), path = require('path'), { randomInt } = require('crypto'), { WebSocketServer } = require('ws'), { Room, PUBLIC_MAX } = require('./room.js');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const PAGES = new Set(fs.readdirSync(__dirname).filter((f) => /\.(html|js)$/.test(f) && !/^(server|check)/.test(f)).concat(...['vendor', 'sky'].map((d) => fs.readdirSync(path.join(__dirname, d)).map((f) => d + '/' + f)))); // only these files are ever sent
const server = http.createServer((req, res) => {
  let f; try { f = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html'; } catch { f = ''; }
  if (!PAGES.has(f) || !/^(GET|HEAD)$/.test(req.method)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  if (req.method === 'HEAD') return res.end(); fs.createReadStream(path.join(__dirname, f)).on('error', () => res.destroy()).pipe(res);
});

const campus = new Room(), rooms = new Map(), LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', MAX_ROOMS = 300, ROOM_MAX = 40; // no I, L or O: easy to read out
const newCode = () => { let c; do c = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(c)); return c; };
function pick(want) { // -> a room, or a sentence saying why not
  if (!want) return campus.players.size < PUBLIC_MAX ? campus : 'The campus is full right now. Try again in a minute, or make a private room.';
  if (want === 'NEW') { if (rooms.size >= MAX_ROOMS) return 'Too many private rooms are open. Try again in a minute.'; const code = newCode(), r = new Room({ code }); rooms.set(code, r); return r; }
  const r = rooms.get(String(want).toUpperCase()); return !r ? 'No room has this code. Check it with your friend.' : r.players.size >= ROOM_MAX ? 'This room is full.' : r;
}

const wss = new WebSocketServer({ server, maxPayload: 2048 });
wss.on('connection', (ws) => {
  let room = null, id = 0, tokens = 60, seen = Date.now(); ws.alive = true;
  const send = (m) => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(JSON.stringify(m)); };
  ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  ws.on('message', (raw) => {
    const now = Date.now(); tokens = Math.min(60, tokens + ((now - seen) / 1000) * 40); seen = now; if (--tokens < 0) return; // at most 40 messages a second
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (room) { try { room.msg(id, m); } catch (e) { console.error(e); } return; } // one bad message must not stop the campus
    if (m?.t !== 'join') return;
    const r = pick(m.room); if (typeof r === 'string') return send({ t: 'no', x: r }); room = r; room.empty = 0; id = room.join(m.name, m.look, send);
  });
  ws.on('close', () => room?.leave(id));
});
setInterval(() => { const now = Date.now(); campus.tick(now); for (const [c, r] of rooms) { r.tick(now); if (r.players.size) r.empty = 0; else if (!r.empty) r.empty = now; else if (now - r.empty > 120000) rooms.delete(c); } }, 50); // an empty room waits two minutes, so a lost connection can come back
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 20000);

const port = +process.env.PORT || 8123;
server.listen(port, () => {
  console.log(`Campus game: http://localhost:${port}`);
  for (const l of Object.values(require('os').networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`Same Wi-Fi:  http://${l.address}:${port}`);
});
