// Draws the tree: one ring per day. Earlier runs become the dark heartwood; the current run is the pale outer wood.
const wob = a => 0.032 * Math.sin(2 * a + 1) + 0.018 * Math.sin(3 * a + 2.1) + 0.009 * Math.sin(5 * a + 0.7);

export function drawRings(cv, { past = [], days = 0, sweep = 1, live = 0 }) {
  const size = cv.clientWidth, dpr = Math.min(3, window.devicePixelRatio || 1);
  if (!size) return;
  cv.width = cv.height = size * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const old = past.reduce((a, b) => a + b, 0), total = old + days;
  const R = size * 0.455, core = size * 0.035;
  const fill = Math.min(1, 0.3 + total / 60 * 0.7);          // a young tree is a thin one
  const wood = core + (R - core) * fill, cx = size / 2, cy = size / 2;
  const path = (r, to = 1) => {
    const k = r / wood, ox = -size * 0.035 * (1 - k), oy = size * 0.02 * (1 - k);
    g.beginPath();
    const n = 120, end = Math.round(n * to);
    for (let i = 0; i <= end; i++) {
      const a = i / n * Math.PI * 2 - Math.PI / 2, q = r * (1 + wob(a) * (0.35 + 0.65 * k));
      g.lineTo(cx + ox + Math.cos(a) * q, cy + oy + Math.sin(a) * q);
    }
    if (to >= 1) g.closePath();
  };
  path(wood + size * 0.026); g.fillStyle = '#3a241b'; g.fill();
  path(wood + size * 0.012); g.fillStyle = '#7b4a30'; g.fill();
  path(wood); g.fillStyle = '#e6c390'; g.fill();
  const at = i => core + (wood - core) * (total ? i / total : 1);
  if (old) { path(at(old)); g.fillStyle = '#b9764a'; g.fill(); }
  const step = Math.max(1, Math.ceil(total / 110));
  let edge = 0; const edges = new Set(past.map(d => edge += d));
  for (let i = 1; i <= total; i++) {
    const mark = edges.has(i);
    if (!mark && i % step && i !== total) continue;
    const newest = i === total && days > 0;
    path(at(i), newest ? sweep : 1);
    g.strokeStyle = mark ? '#4a2a1c' : i <= old ? 'rgba(74,38,22,.55)' : newest ? '#c25a24' : 'rgba(150,84,42,.62)';
    g.lineWidth = mark ? 2.4 : newest ? 2.6 : 0.8 + 0.7 * Math.abs(Math.sin(i * 2.4));
    g.stroke();
  }
  if (live > 0) {                                            // the ring being grown right now, round the bark
    path(wood + size * 0.02, live); g.lineCap = 'round';
    g.strokeStyle = '#b0d684'; g.lineWidth = Math.max(4, size * 0.016); g.stroke();
  }
  path(core * 0.55); g.fillStyle = '#5b321f'; g.fill();
}

// Light runs once round the bark while the newest ring draws itself, then done() fires.
export function growRing(cv, data, done = () => {}, ms = 1100) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { drawRings(cv, data); return done(); }
  const t0 = performance.now();
  const f = t => {
    if (!cv.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k * k * (3 - 2 * k);
    drawRings(cv, k < 1 ? { ...data, sweep: e, live: Math.max(0.005, e) } : data);
    k < 1 ? requestAnimationFrame(f) : done();
  };
  requestAnimationFrame(f);
}
