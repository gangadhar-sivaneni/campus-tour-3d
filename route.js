// Walking routes over CAMPUS.paths, plus the small geometry helpers the map shares.
const Route = (() => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function inside(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  function closestOnSegment(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return [a[0] + dx * t, a[1] + dy * t];
  }

  function build(paths) {
    const nodes = [], edges = [];
    const node = (p) => {
      let i = nodes.findIndex((q) => dist(p, q) < 0.3);
      if (i < 0) i = nodes.push(p) - 1;
      return i;
    };
    for (const path of paths)
      for (let i = 1; i < path.pts.length; i++) edges.push({ a: node(path.pts[i - 1]), b: node(path.pts[i]), name: path.name });
    return { nodes, edges };
  }

  // Nearest point on the network: { p, edge }
  function snap(g, p) {
    let best = null;
    for (const e of g.edges) {
      const q = closestOnSegment(p, g.nodes[e.a], g.nodes[e.b]), d = dist(p, q);
      if (!best || d < best.d) best = { d, p: q, edge: e };
    }
    return best;
  }

  // Shortest walk between two free points -> { pts, names, length } or null.
  function find(g, from, to) {
    const s = snap(g, from), t = snap(g, to), n = g.nodes.length;
    const adj = Array.from({ length: n + 2 }, () => []);
    const link = (a, b, d, name) => { adj[a].push([b, d, name]); adj[b].push([a, d, name]); };
    for (const e of g.edges) link(e.a, e.b, dist(g.nodes[e.a], g.nodes[e.b]), e.name);
    for (const [i, q] of [[n, s], [n + 1, t]])
      for (const end of [q.edge.a, q.edge.b]) link(i, end, dist(q.p, g.nodes[end]), q.edge.name);
    if (s.edge === t.edge) link(n, n + 1, dist(s.p, t.p), s.edge.name);

    // ponytail: O(n^2) Dijkstra, fine for ~100 junctions; use a heap past a few thousand
    const D = Array(n + 2).fill(Infinity), prev = [], open = new Set(D.keys());
    D[n] = 0;
    while (open.size) {
      let u = -1;
      for (const i of open) if (u < 0 || D[i] < D[u]) u = i;
      if (D[u] === Infinity || u === n + 1) break;
      open.delete(u);
      for (const [v, d, name] of adj[u]) if (D[u] + d < D[v]) { D[v] = D[u] + d; prev[v] = [u, name]; }
    }
    if (D[n + 1] === Infinity) return null;
    const at = (i) => (i === n ? s.p : i === n + 1 ? t.p : g.nodes[i]);
    const pts = [at(n + 1)], names = [];
    for (let i = n + 1; i !== n; i = prev[i][0]) { pts.unshift(at(prev[i][0])); names.unshift(prev[i][1]); }
    // drop zero-length steps left by snapping onto a junction
    for (let i = pts.length - 1; i > 0; i--) if (dist(pts[i], pts[i - 1]) < 0.05) { pts.splice(i, 1); names.splice(i - 1, 1); }
    return { pts, names, length: D[n + 1] };
  }

  // Turn-by-turn text from a route.
  function steps(r) {
    const out = [];
    let run = 0;
    for (let i = 0; i < r.names.length; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      let turn = '';
      if (i > 0) {
        const o = r.pts[i - 1];
        const h1 = Math.atan2(a[1] - o[1], a[0] - o[0]), h2 = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const d = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)) * 180 / Math.PI; // + = left
        if (Math.abs(d) > 40) turn = d > 0 ? 'Turn left' : 'Turn right';
      }
      const newName = i === 0 || r.names[i] !== r.names[i - 1];
      if (newName || turn) {
        if (out.length) out[out.length - 1].metres = run;
        run = 0;
        out.push({ text: `${turn || (i ? 'Continue' : 'Start')} ${newName && i && turn ? 'onto' : 'along'} ${r.names[i]}` });
      }
      run += dist(a, b);
    }
    if (out.length) out[out.length - 1].metres = run;
    return out;
  }

  return { dist, inside, closestOnSegment, build, snap, find, steps };
})();
if (typeof module !== 'undefined') module.exports = Route;
