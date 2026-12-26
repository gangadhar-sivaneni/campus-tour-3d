// Run after editing campus-data.js:  node check.js
// Fails if a place cannot be reached, if a path walks through a building, a wall or a parked vehicle, or if two solid things overlap.
const assert = require('assert');
const C = require('./campus-data.js'), R = require('./route.js');
const g = R.build(C.paths), problems = [];
const solids = C.buildings.flatMap((b) => (b.ground || [b.poly]).map((poly) => ({ id: b.id || 'unnamed', poly })))
  .concat(C.houses.map(([x, y, w, d]) => ({ id: 'house', poly: [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]] })));

for (const p of C.paths)
  for (let i = 1; i < p.pts.length; i++) {
    const [a, b] = [p.pts[i - 1], p.pts[i]], n = Math.ceil(R.dist(a, b) / 0.5);
    for (let k = 0; k <= n; k++) {
      const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      // 0.45 m of clearance for the walker, except in the last metre at a doorway
      const end = Math.min(R.dist(q, p.pts[0]), R.dist(q, p.pts.at(-1))) < 1;
      const hit = solids.find((s) => R.inside(q, s.poly) || (!end && s.poly.some((v, j) => R.dist(q, R.closestOnSegment(q, v, s.poly[(j + 1) % s.poly.length])) < 0.45)));
      if (hit) { problems.push(`"${p.name}" hits ${hit.id} near ${q.map((v) => v.toFixed(1))}`); break; }
    }
  }
for (const p of C.places) {
  if (R.snap(g, p.at).d > 0.5) problems.push(`${p.id}: "at" is not on a path`);
  if (solids.some((s) => R.inside(p.view, s.poly))) problems.push(`${p.id}: "view" is inside a building`);
  for (const q of C.places) if (!R.find(g, p.at, q.at)) problems.push(`no route ${p.id} -> ${q.id}`);
}
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cut = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const pairs = (pts, closed) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]).slice(0, closed ? undefined : -1);
for (const w of C.walls) for (const [a, b] of pairs(w.pts)) {
  for (const p of C.paths) if (pairs(p.pts).some(([c, d]) => cut(a, b, c, d))) problems.push(`"${p.name}" crosses the ${w.style} wall near ${a}`);
  for (const s of solids) if (pairs(s.poly, true).some(([c, d]) => cut(a, b, c, d))) problems.push(`${s.id} crosses the ${w.style} wall near ${a}`);
}
for (const [kind, l, w] of [['buses', 10.4, 2.5], ['cars', 4.4, 1.8], ['bikes', 2, 0.7], ['autos', 2.7, 1.3], ['ambulance', 5.1, 1.95]]) for (const [e, n, deg] of C[kind]) {
  const r = (deg * Math.PI) / 180, box = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([x, y]) => [e + (x * Math.cos(r) - y * Math.sin(r)) / 2, n + (x * Math.sin(r) + y * Math.cos(r)) / 2]), near = `${kind} at ${e.toFixed(1)},${n.toFixed(1)}`;
  for (const p of C.paths) for (const [a, b] of pairs(p.pts)) if (pairs(box, true).some(([c, d]) => cut(a, b, c, d)) || box.some((q) => R.dist(q, R.closestOnSegment(q, a, b)) < 0.8)) { problems.push(`${near} blocks "${p.name}"`); break; }
  for (const s of solids) if (box.some((q) => R.inside(q, s.poly))) problems.push(`${near} is inside ${s.id}`);
  for (const v of C.walls) if (pairs(v.pts).some(([a, b]) => pairs(box, true).some(([c, d]) => cut(a, b, c, d)))) problems.push(`${near} is in the ${v.style} wall`);
}
for (const p of C.paths) if (!['none', 'dust', 'path', 'paver', 'uni', 'zig', 'slab', 'weave', 'concrete', 'worn', 'asphalt'].includes(p.kind)) problems.push(`"${p.name}" has an unknown surface "${p.kind}"`); // must match `layer` in scene.js
assert.strictEqual(new Set(C.places.map((p) => p.id)).size, C.places.length, 'duplicate place id');
const straight = R.find(R.build([{ name: 'x', pts: [[0, 0], [10, 0], [10, 10]] }]), [2, 1], [10, 5]);
assert.strictEqual(straight.length, 13);
assert.match(R.steps(straight)[1].text, /left/);
assert.deepStrictEqual(problems, []);
console.log(`OK: ${C.places.length} places, all reachable from each other, no path crosses a building, wall or vehicle.`);
