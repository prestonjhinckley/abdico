// Reward effects: leaves that burst, tumble and fall. Skipped entirely when the phone asks for reduced motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLORS = ['#b0d684', '#8fbf62', '#d6ecb4', '#e6c390', '#f1e6d2'];
const live = new WeakMap();

// x and y are fractions of the screen. host must be the open dialog, or body, so the leaves sit on top.
export function burst(host, x, y, { n = 40, power = 1, angle = -Math.PI / 2, spread = Math.PI * 2 } = {}) {
  if (calm()) return;
  let s = live.get(host);
  if (!s || !s.cv.isConnected) {
    const cv = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
    cv.className = 'fx'; cv.setAttribute('aria-hidden', 'true'); host.append(cv);
    const w = innerWidth, h = innerHeight; cv.width = w * dpr; cv.height = h * dpr;
    s = { cv, w, h, g: cv.getContext('2d'), bits: [], last: performance.now() }; s.g.scale(dpr, dpr);
    live.set(host, s); requestAnimationFrame(t => step(s, t));
  }
  for (let i = 0; i < n && s.bits.length < 260; i++) {
    const a = angle + (Math.random() - 0.5) * spread, v = (190 + Math.random() * 470) * power;
    s.bits.push({ x: x * s.w, y: y * s.h, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130 * power, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 9,
      size: 7 + Math.random() * 10, c: COLORS[Math.random() * COLORS.length | 0], t: 0, life: 1.7 + Math.random() * 1.3, p: Math.random() * 6.3 });
  }
}
function step(s, now) {
  const dt = Math.min(0.04, (now - s.last) / 1000), { g } = s; s.last = now;
  if (!s.cv.isConnected) return;
  g.clearRect(0, 0, s.w, s.h);
  s.bits = s.bits.filter(b => (b.t += dt) < b.life && b.y < s.h + 30);
  for (const b of s.bits) {
    const drag = Math.exp(-2.1 * dt); b.vx *= drag; b.vy = b.vy * drag + 430 * dt;
    b.x += (b.vx + Math.sin(b.t * 5 + b.p) * 38) * dt; b.y += b.vy * dt; b.r += b.vr * dt;
    g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.t * 4 + b.p)));
    g.globalAlpha = Math.min(1, (b.life - b.t) * 2.2); g.fillStyle = b.c;
    g.beginPath(); g.moveTo(-b.size, 0); g.quadraticCurveTo(0, -b.size * 0.85, b.size, 0); g.quadraticCurveTo(0, b.size * 0.85, -b.size, 0); g.fill();
    g.restore();
  }
  if (s.bits.length) requestAnimationFrame(t => step(s, t)); else s.cv.remove();
}
