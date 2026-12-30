// Solid things in a world (the campus, or one room), shared by the tour and the game.
const Walk = (() => {
  const { inside, closestOnSegment, dist } = Route;
  const limit = (s) => { const x = s.map((p) => p[0]), y = s.map((p) => p[1]); return [Math.min(...x) - 1, Math.min(...y) - 1, Math.max(...x) + 1, Math.max(...y) + 1]; };
  const CELL = 6, key = (i, j) => i * 4096 + j;
  // loose = numbers of the solids that can move or change (vehicles). The rest are filed in squares of 6 m, so only the few near you are ever looked at.
  const arena = (w, loose = []) => {
    w.limits = w.solids.map(limit); w.loose = [...loose]; const free = new Set(w.loose), grid = new Map(), none = [];
    w.limits.forEach((b, n) => { if (free.has(n)) return; for (let i = Math.floor((b[0] - 0.6) / CELL); i <= Math.floor((b[2] + 0.6) / CELL); i++) for (let j = Math.floor((b[1] - 0.6) / CELL); j <= Math.floor((b[3] + 0.6) / CELL); j++) (grid.get(key(i, j)) || grid.set(key(i, j), []).get(key(i, j))).push(n); });
    w.near = (x, y) => grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) || none; return w;
  };
  // Push a round body (radius r, feet at height f) out of anything solid, so it slides along walls.
  function pushOut(world, p, f, r) {
    for (let pass = 0; pass < 3; pass++) for (const list of [world.near(p[0], p[1]), world.loose]) for (const i of list) {
      const b = world.limits[i]; if (p[0] < b[0] - r || p[0] > b[2] + r || p[1] < b[1] - r || p[1] > b[3] + r) continue;
      const s = world.solids[i]; if (s.band && (f < s.band[0] || f > s.band[1])) continue; let q = null, d = Infinity;
      s.forEach((v, j) => { const c = closestOnSegment(p, v, s[(j + 1) % s.length]), k = dist(p, c); if (k < d) { d = k; q = c; } });
      const isIn = inside(p, s); if (!isIn && d >= r) continue;
      const l = d || 1, k = (isIn ? -1 : 1) / l; p = [q[0] + (p[0] - q[0]) * k * r, q[1] + (p[1] - q[1]) * k * r];
    }
    const [w, s, e, n] = world.bounds; return [Math.max(w, Math.min(e, p[0])), Math.max(s, Math.min(n, p[1]))];
  }
  return { arena, limit, pushOut };
})();
