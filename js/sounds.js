// Every sound is made on the phone from filtered noise, so there are no audio files to download.
export const SOUNDS = [
  { id: 'rain', name: 'Rain on leaves' }, { id: 'shore', name: 'Slow shoreline' }, { id: 'wind', name: 'Wind in pines' },
  { id: 'embers', name: 'Embers' }, { id: 'dusk', name: 'Field at dusk' },
];
let ctx, live = null;

function noise(brown) {
  const n = ctx.sampleRate * 6, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = brown ? (last = (last + 0.02 * w) / 1.02) * 3.5 : w;
  }
  const m = ctx.sampleRate * 0.05 | 0;                       // blend the ends so the loop has no click
  for (let i = 0; i < m; i++) d[n - m + i] = d[n - m + i] * (1 - i / m) + d[i] * (i / m);
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.05; return s;
}

export function play(id) {
  stop();
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iOS */ }
  ctx.resume();
  const out = ctx.createGain(), nodes = [], timers = [], now = ctx.currentTime;
  out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(0.5, now + 1.5); out.connect(ctx.destination);
  const run = n => { n.start(); nodes.push(n); return n; };
  const layer = (brown, type, freq, q, gain) => {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    run(noise(brown)).connect(f).connect(g).connect(out); return { f, g };
  };
  const sway = (param, hz, depth) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); run(o);
  };
  const often = (fn, lo, hi) => { const go = () => { fn(); timers[0] = setTimeout(go, lo + Math.random() * (hi - lo)); }; go(); };
  const tick = (freq, len, gain, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len);
  };
  if (id === 'rain') { layer(false, 'highpass', 1800, 0.3, 0.13); layer(false, 'bandpass', 700, 0.6, 0.12); often(() => tick(900 + Math.random() * 1600, 0.05, 0.05), 40, 190); }
  if (id === 'shore') { const a = layer(true, 'lowpass', 520, 0.2, 0.75); sway(a.g.gain, 0.09, 0.5); const b = layer(false, 'highpass', 2600, 0.2, 0.035); sway(b.g.gain, 0.09, 0.03); }
  if (id === 'wind') { const a = layer(false, 'bandpass', 460, 0.9, 0.3); sway(a.f.frequency, 0.07, 190); sway(a.g.gain, 0.11, 0.14); layer(true, 'lowpass', 240, 0.2, 0.4); }
  if (id === 'embers') { layer(true, 'lowpass', 320, 0.2, 0.8); often(() => tick(1400 + Math.random() * 2600, 0.02, 0.05 + Math.random() * 0.22, 'square'), 50, 520); }
  if (id === 'dusk') { layer(true, 'lowpass', 380, 0.2, 0.3); often(() => { for (let i = 0; i < 4; i++) timers.push(setTimeout(() => tick(4300, 0.045, 0.035), i * 62)); if (timers.length > 40) timers.splice(1, 30); }, 700, 1500); }
  live = { id, out, nodes, timers };
}
export function stop() {
  if (!live) return;
  const { out, nodes, timers } = live, t = ctx.currentTime; live = null;
  timers.forEach(clearTimeout);
  out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.5);
  setTimeout(() => { nodes.forEach(n => n.stop()); out.disconnect(); }, 600);
}
export const playing = () => live?.id || null;

/* ---------- reward chimes: a soft wooden bar, tuned so any run of notes sounds right ---------- */
const SCALE = [392, 440, 493.9, 587.3, 659.3, 784, 880, 987.8, 1174.7];
// Call inside a tap, or iPhone keeps the audio asleep.
export function wakeChimes() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (!live && navigator.audioSession) navigator.audioSession.type = 'ambient';   // stays quiet when the phone is on silent
    ctx.resume();
  } catch { /* no audio, no problem */ }
}
export function note(i, delay = 0, loud = 0.2) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + delay, f = SCALE[Math.min(SCALE.length - 1, i)];
  for (const [mult, vol, len] of [[1, loud, 0.9], [3.93, loud * 0.22, 0.14]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f * mult; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
  }
}
