// Path geometry: Catmull-Rom smoothing, even resampling, plot generation. Pure (no DOM).
export const STEP = 4;      // px between resampled path points
export const HALF_W = 26;   // road half width
export const W = 1280, H = 720;

export function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function buildPath(ctrl) {
  const P = ctrl.map((p) => ({ x: p[0], y: p[1] }));
  const dense = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let s = 0; s < 28; s++) {
      const t = s / 28, t2 = t * t, t3 = t2 * t;
      dense.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  dense.push(P[P.length - 1]);
  // even resample
  const xs = [dense[0].x], ys = [dense[0].y];
  let carry = 0;
  for (let i = 1; i < dense.length; i++) {
    let ax = dense[i - 1].x, ay = dense[i - 1].y; const bx = dense[i].x, by = dense[i].y;
    let seg = Math.hypot(bx - ax, by - ay); if (seg === 0) continue;
    const ux = (bx - ax) / seg, uy = (by - ay) / seg;
    let d = STEP - carry;
    while (d <= seg) { xs.push(ax + ux * d); ys.push(ay + uy * d); d += STEP; }
    carry = seg - (d - STEP);
  }
  const n = xs.length;
  return { xs, ys, n, total: (n - 1) * STEP };
}

export function posAt(path, d, out) {
  const f = Math.max(0, Math.min(path.n - 1.001, d / STEP)); const i = f | 0, t = f - i;
  const x = path.xs[i] + (path.xs[i + 1] - path.xs[i]) * t, y = path.ys[i] + (path.ys[i + 1] - path.ys[i]) * t;
  let dx = path.xs[i + 1] - path.xs[i], dy = path.ys[i + 1] - path.ys[i]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  out.x = x; out.y = y; out.dx = dx; out.dy = dy; return out;
}

// nearest point on any path: returns {path, d, x, y, dist}
export function nearestOnPaths(paths, x, y) {
  let best = null;
  for (let pi = 0; pi < paths.length; pi++) {
    const p = paths[pi];
    for (let i = 0; i < p.n; i += 2) {
      const dd = (p.xs[i] - x) ** 2 + (p.ys[i] - y) ** 2;
      if (!best || dd < best.dd) best = { pi, d: i * STEP, x: p.xs[i], y: p.ys[i], dd };
    }
  }
  best.dist = Math.sqrt(best.dd); return best;
}
export function distToPaths(paths, x, y) {
  let m = Infinity;
  for (const p of paths) for (let i = 0; i < p.n; i += 2) { const dd = (p.xs[i] - x) ** 2 + (p.ys[i] - y) ** 2; if (dd < m) m = dd; }
  return Math.sqrt(m);
}
const inside = (x, y, m) => x >= m && x <= W - m && y >= m && y <= H - m;

// Build sites: candidates beside the road, greedy pick by road coverage + spread.
export function genPlots(paths, count, seed = 1) {
  const cands = [];
  const OFF = HALF_W + 46;
  for (const p of paths) {
    for (let i = 6; i < p.n - 6; i += 9) {
      const dx = p.xs[i + 1] - p.xs[i], dy = p.ys[i + 1] - p.ys[i]; const l = Math.hypot(dx, dy) || 1;
      for (const side of [-1, 1]) {
        const x = p.xs[i] + (-dy / l) * OFF * side, y = p.ys[i] + (dx / l) * OFF * side;
        if (x < 70 || x > W - 70 || y < 118 || y > H - 92) continue;
        if (distToPaths(paths, x, y) < HALF_W + 38) continue;
        cands.push({ x, y });
      }
    }
  }
  // keep clear of entrances / exits that are on screen
  const ends = [];
  for (const p of paths) { for (const i of [0, p.n - 1]) if (inside(p.xs[i], p.ys[i], -10)) ends.push({ x: p.xs[i], y: p.ys[i] }); }
  const ok = cands.filter((c) => ends.every((e) => Math.hypot(e.x - c.x, e.y - c.y) > 120));
  for (const c of ok) {
    let cov = 0;
    for (const p of paths) for (let i = 0; i < p.n; i += 3) if ((p.xs[i] - c.x) ** 2 + (p.ys[i] - c.y) ** 2 < 150 * 150) cov++;
    c.cov = cov;
  }
  const maxCov = Math.max(1, ...ok.map((c) => c.cov));
  const chosen = [];
  const rng = mulberry32(seed * 7919 + 13);
  while (chosen.length < count) {
    let best = null, bs = -1;
    for (const c of ok) {
      let md = 400;
      for (const q of chosen) { const d = Math.hypot(q.x - c.x, q.y - c.y); if (d < md) md = d; }
      if (md < 96) continue;
      const s = c.cov / maxCov + 0.75 * (md / 400) + rng() * 0.05;
      if (s > bs) { bs = s; best = c; }
    }
    if (!best) break;
    chosen.push({ x: Math.round(best.x), y: Math.round(best.y), cov: best.cov });
  }
  chosen.sort((a, b) => a.y - b.y || a.x - b.x);
  return chosen;
}
