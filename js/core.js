// Streak rules and data shape. No screen code here, so all of it can be tested.
export const DAY = 86400e3;
export const MAX_REST = 2;
export const TRIGGERS = ['Bored', 'Stressed', 'Tired', 'Lonely', 'Angry', 'Scrolling', 'Something else'];
export const STAGES = [
  [0, 'Seed'], [1, 'Root'], [3, 'Shoot'], [7, 'Sapling'], [14, 'Alder'], [30, 'Birch'],
  [60, 'Rowan'], [90, 'Cedar'], [180, 'Oak'], [365, 'Yew'],
].map(([day, name]) => ({ day, name }));

const pad = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (k, n) => new Date(utc(k) + n * DAY).toISOString().slice(0, 10);
export const dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / DAY);

export function elapsed(start, now) {
  const s = Math.max(0, Math.floor((now - start) / 1000));
  return { days: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}
export const runDays = r => elapsed(r.start, r.end).days;
export const bestDays = (s, now) => Math.max(elapsed(s.startedAt, now).days, ...s.runs.map(runDays));

// Daily check-ins. Every 7th in a row saves a rest day (two at most); a missed day spends one.
export function streak(checkins, today) {
  const keys = Object.keys(checkins).filter(k => k <= today).sort();
  const out = { count: 0, longest: 0, rest: 0, today: !!checkins[today], covered: new Set() };
  if (!keys.length) return out;
  for (let k = keys[0]; k <= today; k = addDays(k, 1)) {
    if (checkins[k]) {
      out.count++;
      if (out.count % 7 === 0) out.rest = Math.min(MAX_REST, out.rest + 1);
      out.longest = Math.max(out.longest, out.count);
    } else if (k === today) break;
    else if (out.count && out.rest) { out.rest--; out.covered.add(k); }
    else out.count = 0;
  }
  return out;
}

export function stage(days) {
  const i = STAGES.findLastIndex(s => days >= s.day);
  return { ...STAGES[i], next: STAGES[i + 1] || null };
}

export const fresh = () => ({
  v: 1, startedAt: 0, runs: [], checkins: {}, moments: [], journal: [], chat: [], read: [], lastBackup: 0, seen: null,
  profile: { chime: true, name: '', goal: 90, reasons: [], actions: ['Walk outside', 'Cold water on your face', '20 push-ups', 'Call someone'], aiKey: '', aiModel: 'claude-haiku-5-5', lock: null },
});

export const reset = (s, now, { trigger = '', note = '' } = {}) =>
  ({ ...s, startedAt: now, runs: [...s.runs, { start: s.startedAt, end: now, trigger, note }] });
export function undoReset(s) {
  const last = s.runs.at(-1);
  return last ? { ...s, startedAt: last.start, runs: s.runs.slice(0, -1) } : s;
}

const timeOf = h => h < 5 ? 'the middle of the night' : h < 12 ? 'the morning' : h < 17 ? 'the afternoon' : h < 21 ? 'the early evening' : 'the late evening';
const commonest = list => {
  const n = {}; for (const x of list) if (x) n[x] = (n[x] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
};
export function patterns(s) {
  const all = [...s.moments, ...s.runs.map(r => ({ at: r.end, trigger: r.trigger }))];
  if (all.length < 3) return null;
  return { trigger: commonest(all.map(e => e.trigger)), time: commonest(all.map(e => timeOf(new Date(e.at).getHours()))), n: all.length };
}

export function month(y, m) {
  const lead = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate();
  const g = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${y}-${pad(m + 1)}-${pad(i + 1)}`)];
  while (g.length % 7) g.push(null);
  return g;
}

export function backup(s) {
  const { aiKey, lock, ...profile } = s.profile;
  return JSON.stringify({ app: 'abdico', saved: new Date().toISOString(), state: { ...s, profile } }, null, 1);
}

const num = (v, d) => Number.isFinite(v) ? v : d;
const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, num(v, d)));
const str = (v, max = 5000) => typeof v === 'string' ? v.slice(0, max) : '';
const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const words = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x).map(x => x.slice(0, 200)) : [];

export function clean(x) {
  const d = fresh(), p = x.profile || {}, now = Date.now();
  return {
    v: 1, startedAt: num(x.startedAt, now), lastBackup: num(x.lastBackup, 0),
    runs: list(x.runs).filter(r => Number.isFinite(r.start) && Number.isFinite(r.end)).map(r => ({ start: r.start, end: r.end, trigger: str(r.trigger, 40), note: str(r.note) })),
    checkins: Object.fromEntries(Object.entries(x.checkins || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v)
      .map(([k, v]) => [k, { mood: clamp(v.mood, 1, 5, 3), pull: clamp(v.pull, 0, 4, 0), note: str(v.note), at: num(v.at, 0) }])),
    moments: list(x.moments).filter(m => Number.isFinite(m.at)).map(m => ({ at: m.at, trigger: str(m.trigger, 40) })),
    journal: list(x.journal).filter(j => Number.isFinite(j.at)).map(j => ({ at: j.at, text: str(j.text, 20000) })),
    chat: list(x.chat).filter(m => m.role === 'user' || m.role === 'assistant').map(m => ({ role: m.role, text: str(m.text, 20000) })),
    read: words(x.read), seen: Number.isFinite(x.seen?.start) && Number.isFinite(x.seen?.day) ? { start: x.seen.start, day: x.seen.day } : null,
    profile: { ...d.profile, chime: p.chime !== false, name: str(p.name, 40), goal: clamp(p.goal, 1, 3650, 90), reasons: words(p.reasons), actions: Array.isArray(p.actions) ? words(p.actions) : d.profile.actions,
      aiKey: str(p.aiKey, 300), aiModel: p.aiModel === 'claude-opus-5-6' ? p.aiModel : d.profile.aiModel, lock: p.lock?.hash ? { hash: str(p.lock.hash, 100), salt: str(p.lock.salt, 100) } : null },
  };
}
export function restore(text) {
  let x; try { x = JSON.parse(text); } catch { throw new Error('That file is not an Abdico backup.'); }
  if (x?.app !== 'abdico' || !x.state) throw new Error('That file is not an Abdico backup.');
  return clean(x.state);
}

export function reminder(time, d = new Date()) {
  const day = dayKey(d).replaceAll('-', '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Abdico//EN', 'BEGIN:VEVENT', 'UID:abdico-daily-check-in', `DTSTAMP:${day}T000000Z`,
    `DTSTART:${day}T${time.replace(':', '')}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'TRANSP:TRANSPARENT', 'SUMMARY:Check in',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Check in', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
