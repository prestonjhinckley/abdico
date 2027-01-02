import * as C from './core.js';
import { drawRings, growRing } from './rings.js';
import { burst, calm } from './fx.js';
import { SOUNDS, play, stop, playing, note, wakeChimes } from './sounds.js';
import { GUIDES } from './guides.js';
import { MODELS, send } from './talk.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const app = $('#app'), tabs = $('#tabs'), sheet = $('#sheet'), full = $('#full'), lock = $('#lock');
const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great'], PULLS = ['None', 'Faint', 'Some', 'Strong', 'Fierce'];
const KEY = 'abdico';

/* ---------- storage ---------- */
let S, damaged = false;
try { const raw = localStorage.getItem(KEY); S = raw ? C.clean(JSON.parse(raw)) : C.fresh(); }
catch { S = C.fresh(); damaged = true; const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '-damaged', raw); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { toast('That didn’t save. Your phone may be out of space.'); return false; }
}
const today = () => C.dayKey();
const when = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const whenLong = t => new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/* ---------- icons ---------- */
const I = (d, s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  today: I('<circle cx="12" cy="12" r="9"/><path d="M12 7.2a4.8 4.8 0 1 1-4.8 4.8"/><circle cx="12" cy="12" r=".8"/>'),
  progress: I('<path d="M4 19c3-1 4-9 8-9s4 4 8-5"/><path d="M4 21h16"/>'),
  library: I('<path d="M12 6c-2-1.6-5-2-8-1.6V18c3-.4 6 0 8 1.6 2-1.6 5-2 8-1.6V4.400C17 4 14 4.4 12 6zM12 6v13.5"/>'),
  you: I('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1-4 4-5.5 7.5-5.500s6.5 1.5 7.5 5.5"/>'),
  steady: I('<path d="M12 21v-8M12 13c0-4 3-7 8-7 0 5-3 8-8 7zM12 16c0-3-2.5-5-7-5 0 4 3 6 7 5z"/>', 28),
  leaf: I('<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8-8"/>', 18),
  breathe: I('<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>'),
  journal: I('<path d="M5 20l1-4L17 5l3 3L9 19zM14 8l3 3"/>'),
  talk: I('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'),
  reset: I('<path d="M5 12a7 7 0 1 0 2.5-5.300L5 9M5 4.500V9h4.5"/>'),
  play: I('<path d="M8 5l11 7-11 7z"/>', 20), stop: I('<path d="M7 7h10v10H7z"/>', 20), check: I('<path d="M5 12.500l4.5 4.500L19 7"/>', 18), close: I('<path d="M6 6l12 12M18 6L6 18"/>', 22),
};

/* ---------- small helpers ---------- */
let toastT;
function toast(msg, action) {
  const t = $('#toast'); clearTimeout(toastT);
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button data-act="${action.act}">${esc(action.label)}</button>` : ''}`;
  t.classList.add('on'); toastT = setTimeout(() => t.classList.remove('on'), action ? 9000 : 3800);
}
function openSheet(title, html) {
  sheet.innerHTML = `<div class="sheet-in"><header><h2>${esc(title)}</h2><button class="icon" data-act="close" aria-label="Close">${ICON.close}</button></header>${html}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const closeSheet = () => sheet.open && sheet.close();
const pick = (name, items, sel, vals) => `<div class="pick" role="radiogroup" aria-label="${esc(name)}">${items.map((t, i) => { const v = vals ? vals[i] : t; return `<label><input type="radio" name="${name}" value="${esc(v)}" ${String(v) === String(sel) ? 'checked' : ''}><span>${esc(t)}</span></label>`; }).join('')}</div>`;
const val = n => $(`[name="${n}"]:checked`, sheet.open ? sheet : full)?.value || '';
const woodData = () => ({ past: S.runs.map(C.runDays), days: C.elapsed(S.startedAt, Date.now()).days, live: ((Date.now() - S.startedAt) % C.DAY) / C.DAY });
const span = ms => { const m = Math.max(1, Math.ceil(ms / 60e3)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const toMidnight = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d; };
const localInput = t => { const d = new Date(t); return `${C.dayKey(d)}T${String(d.getHours()).padStart(2, 0)}:${String(d.getMinutes()).padStart(2, 0)}`; };

/* ---------- screens ---------- */
let tab = 'today', shown = today(), viewMonth = null;
const TABS = [['today', 'Today'], ['progress', 'Progress'], ['steady', 'Steady'], ['library', 'Library'], ['you', 'You']];

function render(keep) {
  const y = window.scrollY;
  if (!S.startedAt) { tabs.hidden = true; return welcome(); }
  tabs.hidden = false; shown = today();
  tabs.innerHTML = TABS.map(([id, n]) => id === 'steady'
    ? `<button class="steady" data-act="steady">${ICON.steady}<span>Steady</span></button>`
    : `<button data-act="tab" data-id="${id}" ${tab === id ? 'aria-current="page"' : ''}>${ICON[id]}<span>${n}</span></button>`).join('');
  app.className = tab; app.innerHTML = { today: vToday, progress: vProgress, library: vLibrary, you: vYou }[tab]();
  const cv = $('#wood'); if (cv) drawRings(cv, woodData());
  tick(); window.scrollTo(0, keep ? y : 0);
}

function welcome() {
  app.className = 'welcome';
  app.innerHTML = `<canvas id="wood" class="wood" aria-hidden="true"></canvas>
    <h1>Abdico</h1><p class="lead">A private place to train your mind. Every day you hold adds a ring to your tree.</p>
    <form data-form="start">
      <label class="field"><span>Your first name, if you like</span><input name="name" maxlength="40" autocomplete="off"></label>
      <label class="field"><span>Counting from</span><input name="start" type="datetime-local" max="${localInput(Date.now())}" value="${localInput(Date.now())}" required></label>
      <label class="field"><span>Goal in days</span><input name="goal" type="number" inputmode="numeric" min="1" max="3650" value="90" required></label>
      <label class="field"><span>One reason you’re doing this</span><input name="reason" maxlength="200" autocomplete="off"></label>
      <button class="main">Plant it</button></form>
    <p class="quiet">Everything stays on this phone. No account.</p>
    <button class="text" data-act="restore">Restore from a backup</button>`;
  drawRings($('#wood'), { past: [9, 16], days: 28 });
}

function vToday() {
  const e = C.elapsed(S.startedAt, Date.now()), st = C.stage(e.days), k = C.streak(S.checkins, today()), p = S.profile;
  const week = Array.from({ length: 7 }, (_, i) => C.addDays(today(), i - 6));
  const goalPct = Math.min(100, e.days / p.goal * 100), reason = p.reasons.length ? p.reasons[C.dayDiff('2026-01-01', today()) % p.reasons.length] : '';
  const nag = Object.keys(S.checkins).length >= 7 && Date.now() - S.lastBackup > 30 * C.DAY;
  return `<header class="top"><h1>Abdico</h1></header>
  <section class="hero ${e.days > 99 ? 'big' : ''}"><canvas id="wood" class="wood" role="img" aria-label="Tree with ${plural(C.runDays({ start: S.startedAt, end: Date.now() }), 'new ring')}"></canvas>
    <div class="count"><strong class="${e.days > 999 ? 'long' : ''}">${e.days}</strong><span>${e.days === 1 ? 'day' : 'days'} strong</span></div>
    <div class="clock" role="timer" aria-label="Time into today’s ring">${['hours', 'minutes', 'seconds'].map(u => `<div><b data-u="${u}">00</b><span>${u}</span></div>`).join('')}</div>
    <p class="next"><b>Next ring in <span id="ringleft"></span></b><br>${st.name}${st.next ? `, ${st.next.name} in ${plural(st.next.day - e.days, 'day')}` : ''}</p></section>
  <section class="checkin"><button class="streak ${k.today ? 'lit' : ''}" data-act="streak">${ICON.leaf}<b>${k.count}</b><span>${k.count ? `${k.count === 1 ? 'check-in' : 'check-ins'} in a row` : 'Start your check-in streak'}<small>${k.today ? (k.rest ? `Safe today, ${plural(k.rest, 'rest day')} saved` : 'Safe until tomorrow') : k.count ? '<span id="left"></span> left to keep it' : 'One tap a day keeps it going'}</small></span></button><ol class="week">${week.map(d => `<li class="${S.checkins[d] ? 'done' : k.covered.has(d) ? 'rest' : ''} ${d === today() ? 'now' : ''}"><span>${new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</span><i>${S.checkins[d] ? ICON.check : ''}</i><em class="sr">${S.checkins[d] ? 'checked in' : k.covered.has(d) ? 'rest day' : 'not checked in'}</em></li>`).join('')}</ol>
    ${k.today ? `<p class="held">You’re in for today, feeling ${MOODS[S.checkins[today()].mood - 1].toLowerCase()}. <button class="text" data-act="checkin">Edit</button></p>`
      : `<button class="main" data-act="checkin">Check in for today</button>`}</section>
  <section class="quick">${[['breathe', 'Breathe'], ['journal', 'Journal'], ['talk', 'Talk'], ['reset', 'Reset']].map(([a, n]) => `<button data-act="${a}">${ICON[a]}<span>${n}</span></button>`).join('')}</section>
  <section class="goal"><div><span>Goal</span><b>${e.days >= p.goal ? `Reached ${plural(p.goal, 'day')}` : `${e.days} of ${plural(p.goal, 'day')}`}</b></div><div class="bar" role="progressbar" aria-label="Goal" aria-valuenow="${Math.round(goalPct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${goalPct}%"></i></div></section>
  ${reason ? `<blockquote>${esc(reason)}</blockquote>` : `<button class="row" data-act="tab" data-id="you"><span><b>Add a reason</b><small>It shows up here, and when you press Steady.</small></span></button>`}
  <dl class="facts"><div><dt>Best run</dt><dd>${plural(C.bestDays(S, Date.now()), 'day')}</dd></div><div><dt>Pulls outlasted</dt><dd>${S.moments.length}</dd></div><div><dt>Resets</dt><dd>${S.runs.length}</dd></div></dl>
  ${nag ? `<button class="row" data-act="backup"><span><b>Save a backup</b><small>Your record lives only on this phone.</small></span></button>` : ''}`;
}

function vProgress() {
  const now = new Date(); viewMonth ||= [now.getFullYear(), now.getMonth()];
  const [y, m] = viewMonth, k = C.streak(S.checkins, today()), days = C.elapsed(S.startedAt, Date.now()).days, best = C.bestDays(S, Date.now());
  const resets = new Set(S.runs.map(r => C.dayKey(new Date(r.end)))), pat = C.patterns(S);
  const last = Array.from({ length: 30 }, (_, i) => C.addDays(today(), i - 29)), pts = last.map((d, i) => S.checkins[d] ? [i, S.checkins[d].mood, S.checkins[d].pull] : null).filter(Boolean);
  const X = i => 8 + i * (304 / 29), line = (j, max, min) => pts.map(p => `${X(p[0]).toFixed(1)},${(100 - (p[j] - min) / (max - min) * 84).toFixed(1)}`).join(' ');
  const dots = (j, max, min, c) => pts.map(p => `<circle class="${c}" cx="${X(p[0]).toFixed(1)}" cy="${(100 - (p[j] - min) / (max - min) * 84).toFixed(1)}" r="3"/>`).join('');
  return `<header class="top"><h1>Progress</h1></header>
  <section><div class="month"><button class="icon" data-act="month" data-n="-1" aria-label="Previous month">‹</button><h2>${new Date(y, m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2><button class="icon" data-act="month" data-n="1" aria-label="Next month" ${y === now.getFullYear() && m === now.getMonth() ? 'disabled' : ''}>›</button></div>
    <div class="cal">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow">${d}</span>`).join('')}${C.month(y, m).map(d => !d ? '<span></span>' : `<button data-act="day" data-d="${d}" class="${S.checkins[d] ? 'done' : k.covered.has(d) ? 'rest' : ''} ${resets.has(d) ? 'mark' : ''} ${d === today() ? 'now' : ''}" ${d > today() ? 'disabled' : ''}>${+d.slice(8)}</button>`).join('')}</div>
    <p class="key"><span class="done">Checked in</span><span class="rest">Rest day used</span><span class="mark">Reset</span></p></section>
  <section><h2>Mood and pull, last 30 days</h2>${pts.length < 2 ? '<p class="quiet">Two check-ins and the lines start here.</p>' : `<svg class="chart" viewBox="0 0 320 112" role="img" aria-label="Mood and pull from ${pts.length} check-ins"><path class="grid" d="M8 16H312M8 58H312M8 100H312"/><polyline class="pull" points="${line(2, 4, 0)}"/>${dots(2, 4, 0, 'pull')}<polyline class="mood" points="${line(1, 5, 1)}"/>${dots(1, 5, 1, 'mood')}</svg><p class="key"><span class="mood">Mood</span><span class="pull">Strength of pull</span></p>`}</section>
  <section><h2>What tends to set it off</h2>${pat ? `<p class="say">Most often <b>${esc((pat.trigger || 'something you haven’t named').toLowerCase())}</b>, and most often in <b>${pat.time}</b>.</p><p class="quiet">From ${pat.n} moments you’ve logged.</p>` : '<p class="quiet">Log three moments with Steady and a pattern will show here.</p>'}</section>
  <section><h2>Stages</h2><ol class="stages">${C.STAGES.slice(1).map(s => `<li class="${days >= s.day ? 'here' : best >= s.day ? 'been' : ''}"><i>${best >= s.day ? ICON.check : ''}</i><b>${s.name}</b><span>${plural(s.day, 'day')}</span></li>`).join('')}</ol></section>
  ${S.runs.length ? `<section><h2>Earlier runs</h2><ul class="lines">${S.runs.slice().reverse().map(r => `<li><b>${plural(C.runDays(r), 'day')}</b><span>${when(r.start)} to ${when(r.end)}${r.trigger ? `, ${esc(r.trigger.toLowerCase())}` : ''}</span>${r.note ? `<p>${esc(r.note)}</p>` : ''}</li>`).join('')}</ul><button class="text" data-act="undolast">Undo last reset</button></section>` : ''}`;
}

function vLibrary() {
  return `<header class="top"><h1>Library</h1></header>
  <section><h2>Sounds</h2><div class="sounds">${SOUNDS.map(s => `<button data-act="sound" data-id="${s.id}" class="snd ${s.id}" aria-pressed="${playing() === s.id}"><b>${s.name}</b>${playing() === s.id ? ICON.stop : ICON.play}</button>`).join('')}</div><p class="quiet">They play while Abdico is open.</p></section>
  <section><h2>Breathing</h2><div class="trio">${[1, 3, 10].map(n => `<button class="soft" data-act="breathe" data-min="${n}">${plural(n, 'minute')}</button>`).join('')}</div></section>
  <section><h2>Short reads</h2>${GUIDES.map(g => `<button class="row" data-act="guide" data-id="${g.id}"><span><b>${g.title}</b><small>${plural(g.mins, 'minute')}${S.read.includes(g.id) ? ', read' : ''}</small></span></button>`).join('')}</section>
  <section><h2>Journal</h2><button class="soft wide" data-act="journal">Write an entry</button>${S.journal.length ? S.journal.slice().reverse().map(j => `<button class="row" data-act="entry" data-at="${j.at}"><span><b>${esc(j.text.split('\n')[0].slice(0, 70))}</b><small>${whenLong(j.at)}</small></span></button>`).join('') : '<p class="quiet">Nothing written yet.</p>'}</section>`;
}

function vYou() {
  const p = S.profile, items = (k, ph) => `<ul class="edit">${p[k].map((r, i) => `<li><span>${esc(r)}</span><button class="icon" data-act="drop" data-k="${k}" data-i="${i}" aria-label="Remove ${esc(r)}">${ICON.close}</button></li>`).join('')}</ul><form class="add" data-form="add" data-k="${k}"><input name="v" maxlength="200" placeholder="${ph}" aria-label="${ph}" autocomplete="off"><button class="soft">Add</button></form>`;
  return `<header class="top"><h1>${p.name ? esc(p.name) : 'You'}</h1></header>
  <section><h2>Your reasons</h2>${items('reasons', 'Add a reason')}</section>
  <section><h2>Things to do instead</h2>${items('actions', 'Add something quick')}</section>
  <section><h2>Your count</h2><form data-form="count"><label class="field"><span>Name</span><input name="name" maxlength="40" value="${esc(p.name)}" autocomplete="off"></label><label class="field"><span>Counting from</span><input name="start" type="datetime-local" max="${localInput(Date.now())}" value="${localInput(S.startedAt)}" required></label><label class="field"><span>Goal in days</span><input name="goal" type="number" inputmode="numeric" min="1" max="3650" value="${p.goal}" required></label><button class="soft wide">Save changes</button></form></section>
  <section><h2>Daily reminder</h2><p class="quiet">Adds a repeating “Check in” alert to your phone’s calendar.</p><form class="add" data-form="remind"><input name="t" type="time" value="21:00" aria-label="Reminder time" required><button class="soft">Add to calendar</button></form></section>
  <section><h2>Website filter</h2><p>iPhone has a filter built in that covers Safari and other browsers.</p><ol class="steps"><li>Open Settings, then Screen Time.</li><li>Open Content &amp; Privacy Restrictions and turn it on.</li><li>Find Web Content and choose the option that limits websites.</li><li>Set a Screen Time passcode. It works best if someone you trust picks it.</li></ol></section>
  <section><h2>Chimes</h2><p class="quiet">Short wooden notes when you check in or finish something. They follow your phone’s silent switch.</p><button class="soft wide" data-act="chime">${p.chime ? 'Turn off chimes' : 'Turn on chimes'}</button></section>
  <section><h2>Passcode</h2><p class="quiet">${p.lock ? 'Abdico asks for your code when it opens.' : 'Ask for a 4-digit code when Abdico opens. It keeps out a passing glance; it doesn’t encrypt your record.'}</p><button class="soft wide" data-act="${p.lock ? 'unlockoff' : 'setlock'}">${p.lock ? 'Turn off passcode' : 'Set a passcode'}</button></section>
  <section><h2>Talk</h2><p class="quiet">Optional. Chat with Claude using your own Anthropic API key, the same kind Hangar uses. The key stays on this phone. What you type in the chat, your day count and your reasons go to Anthropic.</p><form data-form="ai"><label class="field"><span>API key</span><input name="key" type="password" value="${esc(p.aiKey)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${MODELS.map(m => `<label class="choice"><input type="radio" name="model" value="${m.id}" ${p.aiModel === m.id ? 'checked' : ''}><span><b>${m.name}</b><small>${m.note}</small></span></label>`).join('')}<button class="soft wide">Save chat settings</button></form></section>
  <section><h2>Your record</h2><p class="quiet">${S.lastBackup ? `Last backup ${when(S.lastBackup)}.` : 'No backup yet.'} It lives only on this phone, so save a copy now and then. Backup files aren’t locked.</p><div class="trio"><button class="soft" data-act="backup">Save backup</button><button class="soft" data-act="restore">Restore</button></div><button class="text warn" data-act="erase">Erase everything</button></section>`;
}

/* ---------- sheets ---------- */
function checkin(d = today()) {
  const c = S.checkins[d] || { mood: 3, pull: 0, note: '' };
  openSheet(d === today() ? 'Check in' : new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
    `<form data-form="checkin" data-d="${d}"><h3>How are you?</h3>${pick('mood', MOODS, c.mood, [1, 2, 3, 4, 5])}<h3>How strong was the pull?</h3>${pick('pull', PULLS, c.pull, [0, 1, 2, 3, 4])}<label class="field"><span>Note, if you want one</span><textarea name="note" rows="3">${esc(c.note)}</textarea></label><button class="main">${d === today() ? 'I’m in today' : 'Save day'}</button></form>`);
}
function journal(at) {
  const j = S.journal.find(x => x.at === at);
  openSheet(j ? whenLong(j.at) : 'New entry', `<form data-form="journal" data-at="${j?.at || ''}"><label class="field"><span class="sr">Entry</span><textarea name="text" rows="9" required placeholder="What’s on your mind?">${esc(j?.text)}</textarea></label><button class="main">Save entry</button>${j ? `<button type="button" class="text warn" data-act="unjournal" data-at="${j.at}">Delete entry</button>` : ''}</form>`);
}
let pending = null;
const resetSheet = () => openSheet('Start a new count', `<p>Your ${plural(C.elapsed(S.startedAt, Date.now()).days, 'day')} stay in the tree, and your check-in streak carries on.</p><form data-form="reset"><h3>What was going on?</h3>${pick('trigger', C.TRIGGERS, '')}<label class="field"><span>What happened in the hour before?</span><textarea name="note" rows="3"></textarea></label><button class="main">Continue</button></form>`);
function streakSheet() {
  const k = C.streak(S.checkins, today());
  openSheet('Check-in streak', `<dl class="facts"><div><dt>Now</dt><dd>${plural(k.count, 'day')}</dd></div><div><dt>Longest</dt><dd>${plural(k.longest, 'day')}</dd></div><div><dt>Rest days saved</dt><dd>${k.rest} of ${C.MAX_REST}</dd></div></dl><p>Check in once a day to keep it going. Every seven in a row saves you a rest day, and a rest day covers one you miss.</p><p>Resetting your count doesn’t break this streak. Being honest keeps it alive.</p>`);
}

/* ---------- full screen: breathing and Steady ---------- */
let loop, wake;
const clearLoop = () => { clearInterval(loop); loop = null; };
async function awake(on) { try { if (on) wake = await navigator.wakeLock?.request('screen'); else { wake?.release(); wake = null; } } catch { /* fine without it */ } }
function openFull(html) { clearLoop(); full.innerHTML = `<div class="full-in"><button class="icon out" data-act="leave" aria-label="Close">${ICON.close}</button>${html}</div>`; if (!full.open) { full.showModal(); awake(true); } }
full.addEventListener('close', () => { clearLoop(); awake(false); stop(); if (tab === 'library') render(true); });
sheet.addEventListener('close', () => { chatStop?.abort(); pending = null; });

function breathing(secs, done, extra = '') {
  openFull(`<div class="breath"><div class="orb"><i></i><i></i><i></i><i></i></div><h2 id="cue" aria-live="polite">Breathe in</h2><p id="left" class="quiet"></p></div>${extra}`);
  const t0 = Date.now(); let last = '';
  const f = () => {
    const t = (Date.now() - t0) / 1000, rem = Math.ceil(secs - t), cue = t % 10 < 4 ? 'Breathe in' : 'Breathe out';
    if (rem <= 0) { clearLoop(); return done(); }
    $('#left').textContent = `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, 0)}`;
    if (cue !== last) { last = cue; $('#cue').textContent = cue; $('.orb', full).classList.toggle('in', cue === 'Breathe in'); }
  };
  loop = setInterval(f, 100); requestAnimationFrame(f);
}
const steady = () => breathing(60, steadyWhy, `<button class="soft wide" data-act="why">Skip to the next step</button>`);
function steadyWhy() {
  const r = S.profile.reasons;
  openFull(`<div class="mid"><h2>${r.length ? 'You wrote this on a clear day' : 'This will pass'}</h2>${r.length ? r.map(x => `<blockquote>${esc(x)}</blockquote>`).join('') : '<p>A pull rises, peaks and drops, usually within minutes. You only need to outlast this one.</p>'}</div><button class="main" data-act="move">Next</button>`);
}
function steadyMove() {
  openFull(`<div class="mid"><h2>Change where you are</h2><p>Stand up and pick one. Ten minutes starts when you tap.</p><div class="stack">${(S.profile.actions.length ? S.profile.actions : ['Leave the room']).map(a => `<button class="soft wide" data-act="ride" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div></div>`);
}
function steadyRide(what) {
  openFull(`<div class="mid"><h2>${esc(what)}</h2><p id="ten" class="ten">10:00</p><p id="msg">Leave the phone here if you can.</p><button class="soft" data-act="ridesound" aria-pressed="false">Play rain</button></div><button class="main" data-act="passed">It passed</button><div class="trio"><button class="text" data-act="talk">Talk</button><button class="text" data-act="reset">Reset</button></div>`);
  const end = Date.now() + 600e3;
  loop = setInterval(() => { const r = Math.max(0, Math.ceil((end - Date.now()) / 1000)); $('#ten').textContent = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, 0)}`; if (!r) { clearLoop(); $('#msg').textContent = 'Ten minutes. How is it now?'; } }, 250);
}
const steadyDone = () => openFull(`<form data-form="passed" class="mid"><h2>You outlasted it</h2><p>What set it off? This is how your patterns get useful.</p>${pick('trigger', C.TRIGGERS, '')}<button class="main">Save and close</button></form>`);

const chime = (i, delay, loud) => { if (S.profile.chime) note(i, delay, loud); };
// The small reward, for finishing anything other than the daily check-in.
function reward(msg, size = 1) {
  toast(msg);
  burst(document.body, 0.5, 0.82, { n: 22 * size, power: 0.9 + size * 0.15, spread: 2.1 });
  [2, 4, 5].forEach((n, i) => chime(n + (size > 1 ? 2 : 0), i * 0.085, 0.16));
}
// The big one. Once a day, right after the check-in: light circles the tree, the number lands, the week fills in.
function celebrate(prev) {
  const k = C.streak(S.checkins, today()), days = C.elapsed(S.startedAt, Date.now()).days, st = C.stage(days);
  const moved = st.day > 0 && prev >= S.startedAt && C.stage(C.elapsed(S.startedAt, prev).days).day < st.day;
  const n = k.count % 7, record = k.count === k.longest && k.count > 7, big = moved || !n || record;
  const line = moved ? `You’ve reached ${st.name}, ${plural(st.day, 'day')} strong.` : !n ? 'Seven more in the bank. That earns a rest day.' : record ? 'Your longest streak yet.' : `${plural(7 - n, 'more check-in')} to earn a rest day.`;
  const week = Array.from({ length: 7 }, (_, i) => C.addDays(today(), i - 6));
  openFull(`<div class="mid party"><button class="tree" data-act="leaves" aria-label="Shake the tree"><i class="wave"></i><i class="wave"></i><canvas id="grow" class="wood"></canvas></button>
    <strong class="wait">${k.count - 1}</strong><h2>${k.count === 1 ? 'Your streak starts today' : 'check-ins in a row'}</h2>
    <ol class="week">${week.map(d => `<li class="${d === today() ? 'now' : ''}"><span>${new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</span><i data-hit="${S.checkins[d] ? 'done' : k.covered.has(d) ? 'rest' : ''}">${S.checkins[d] ? ICON.check : ''}</i></li>`).join('')}</ol>
    <p class="line ${big ? 'big' : ''}">${line}</p></div><button class="main" data-act="leave">Keep going</button>`);
  const box = $('.party'), num = $('strong', box), dots = [...box.querySelectorAll('[data-hit]')].filter(d => d.dataset.hit), gap = calm() ? 0 : 1;
  const at = (ms, fn) => setTimeout(() => { if (box.isConnected && full.open) fn(); }, ms * gap);
  if (gap) [0, 1, 2, 3].forEach(i => at(i * 230, () => chime(i, 0, 0.07)));
  growRing($('#grow'), { ...woodData(), live: 0 }, () => {
    if (!box.isConnected || !full.open) return;
    num.textContent = k.count; num.className = 'slam'; box.classList.add('hit');
    burst(full, 0.5, 0.3, { n: big ? 90 : 60, power: big ? 1.35 : 1.1 });
    [0, 2, 4, 7].forEach((x, i) => chime(x, i * 0.03, 0.17));
    dots.forEach((d, i) => at(480 + i * 110, () => {
      d.parentElement.classList.add(d.dataset.hit, 'pop'); chime(8 - dots.length + 1 + i, 0, 0.13);
      if (i === dots.length - 1) { const r = d.getBoundingClientRect(); burst(full, (r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight, { n: 14, power: 0.55 }); }
    }));
    const end = 620 + dots.length * 110;
    at(end, () => $('.line', box).classList.add('show'));
    if (big) at(end + 120, () => { burst(full, 0, 0.75, { n: 50, power: 1.5, angle: -1.05, spread: 0.8 }); burst(full, 1, 0.75, { n: 50, power: 1.5, angle: -2.09, spread: 0.8 }); [4, 5, 7, 8].forEach((x, i) => chime(x, i * 0.1, 0.17)); });
  }, 950);
}
// A new day reached since you last looked: the ring closes on the home screen.
function greet(days) {
  if (full.open || sheet.open || !lock.hidden) return;
  const was = S.seen; if (was?.start === S.startedAt && was.day === days) return;
  S.seen = { start: S.startedAt, day: days }; save();
  if (!days || was?.start !== S.startedAt || days < was.day) return;
  growRing($('#wood'), woodData(), () => { $('.count strong')?.classList.add('slam'); burst(document.body, 0.72, 0.24, { n: 34 }); toast(`Day ${days}. A new ring.`); }, 1300);
}

/* ---------- talk ---------- */
let chatStop = null, draft = '';
function talk() {
  if (!S.profile.aiKey) return openSheet('Talk', `<p>Talk is a private chat with Claude. It needs your own Anthropic API key, the same kind Hangar uses.</p><button class="main" data-act="tab" data-id="you" data-to="ai">Add a key</button><button class="soft wide" data-act="journal">Write in the journal instead</button><p class="quiet">If you’re thinking about hurting yourself, call or text 988 in the US. A person will answer, any hour.</p>`);
  openSheet('Talk', `<div id="chat" class="chat" aria-live="polite"></div><form data-form="chat" class="add"><textarea name="text" rows="2" required aria-label="Message" placeholder="What’s going on?">${esc(draft)}</textarea><button class="soft">Send</button></form><p class="quiet">Claude is an AI, not a therapist. In a crisis, call or text 988 in the US.${S.chat.length ? ' <button class="text" data-act="clearchat">Clear chat</button>' : ''}</p>`);
  drawChat();
}
function drawChat(partial) {
  const box = $('#chat'); if (!box) return;
  const all = partial === undefined ? S.chat : [...S.chat, { role: 'assistant', text: partial || '…' }];
  box.innerHTML = all.length ? all.map(m => `<p class="${m.role}">${esc(m.text)}</p>`).join('') : '<p class="quiet">Say it however it comes out.</p>';
  box.lastElementChild.scrollIntoView({ block: 'nearest' });
}
async function chatSend(text) {
  if (chatStop) return;
  const mine = chatStop = new AbortController(), p = S.profile; let got = '';
  S.chat.push({ role: 'user', text }); draft = ''; drawChat('');
  const box = $('textarea', sheet); if (box) box.value = '';
  try {
    let h = S.chat.slice(-30); while (h[0].role !== 'user') h = h.slice(1);
    const context = `day ${C.elapsed(S.startedAt, Date.now()).days} of the current run${p.name ? `, name ${p.name}` : ''}${p.reasons.length ? `, their reasons: ${p.reasons.join('; ')}` : ''}.`;
    const reply = await send({ key: p.aiKey, model: p.aiModel, history: h, context, signal: mine.signal, onText: d => { got += d; drawChat(got); } });
    S.chat.push({ role: 'assistant', text: reply || got }); S.chat = S.chat.slice(-60); save(); drawChat();
  } catch (e) {
    S.chat.pop(); draft = text; drawChat();                 // hand the message back so nothing is lost
    const b = $('[data-form="chat"] textarea', sheet); if (b) b.value = text;
    if (!mine.signal.aborted) toast(e.message);
  } finally { if (chatStop === mine) chatStop = null; }
}

/* ---------- passcode ---------- */
const hash = async (pin, salt) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin)))].map(b => b.toString(16).padStart(2, '0')).join('');
const pinField = '<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" required autocomplete="off" aria-label="4-digit code">';
function showLock() {
  if (!S.profile.lock || !lock.hidden) return;
  stop(); closeSheet(); if (full.open) full.close();
  app.inert = tabs.inert = true; lock.hidden = false;
  lock.innerHTML = `<form data-form="unlock"><h1>Abdico</h1>${pinField}<button class="main">Open</button><button type="button" class="text" data-act="forgot">Forgot code</button></form>`;
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (S.profile.lock && Date.now() - hiddenAt > 30e3) showLock();
  if (shown !== today() && S.startedAt) render(true);
});

/* ---------- files ---------- */
async function give(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
function restoreFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    try {
      const next = C.restore(await i.files[0].text());
      if (S.startedAt && !confirm('Replace what’s on this phone with the backup?')) return;
      const { aiKey, lock: l } = S.profile; S = next; S.profile.aiKey = aiKey; S.profile.lock = l;
      if (save()) { render(); toast('Backup restored'); }
    } catch (e) { toast(e.message); }
  };
  i.click();
}

/* ---------- actions ---------- */
const ACT = {
  tab: b => { closeSheet(); tab = b.dataset.id; viewMonth = null; render(); if (b.dataset.to) $(`[data-form="${b.dataset.to}"]`)?.scrollIntoView({ block: 'center' }); },
  close: closeSheet, leave: () => full.close(), streak: streakSheet, checkin: () => checkin(), steady, why: steadyWhy, move: steadyMove,
  ride: b => steadyRide(b.dataset.v), passed: steadyDone, restore: restoreFile,
  breathe: b => breathing((+b.dataset.min || 3) * 60, () => { full.close(); reward('Done. Notice how you feel.'); }),
  journal: () => journal(), entry: b => journal(+b.dataset.at),
  talk: () => { if (full.open) full.close(); talk(); }, reset: () => { if (full.open) full.close(); resetSheet(); },
  doreset: () => { if (!pending) return; S = C.reset(S, Date.now(), pending); pending = null; if (save()) { closeSheet(); tab = 'today'; render(); toast('New count started. The rings stay.', { act: 'undoreset', label: 'Undo' }); } },
  undolast: () => { const r = S.runs.at(-1); if (r && confirm(`Undo your last reset? Your count goes back to starting ${when(r.start)}.`)) ACT.undoreset(); },
  undoreset: () => { S = C.undoReset(S); save(); render(); toast('Your count is back'); },
  month: b => { viewMonth = (d => [d.getFullYear(), d.getMonth()])(new Date(viewMonth[0], viewMonth[1] + +b.dataset.n, 1)); render(true); },
  day: b => { const d = b.dataset.d; if (d === today() || S.checkins[d]) checkin(d); else toast('No check-in that day'); },
  sound: b => { playing() === b.dataset.id ? stop() : play(b.dataset.id); render(true); },
  ridesound: b => { const on = playing(); on ? stop() : play('rain'); b.textContent = on ? 'Play rain' : 'Stop rain'; b.setAttribute('aria-pressed', !on); },
  guide: b => { const g = GUIDES.find(x => x.id === b.dataset.id); openSheet(g.title, `<div class="read">${g.body.map(p => `<p>${p}</p>`).join('')}</div><button class="main" data-act="finish" data-id="${g.id}">Finished</button>`); },
  finish: b => { if (!S.read.includes(b.dataset.id)) { S.read.push(b.dataset.id); save(); } closeSheet(); render(true); reward(S.read.length === GUIDES.length ? 'That’s every read finished' : `${S.read.length} of ${GUIDES.length} reads finished`); },
  leaves: () => { burst(full, 0.5, 0.3, { n: 16, power: 0.8 }); chime(3 + Math.random() * 5 | 0); },
  chime: () => { S.profile.chime = !S.profile.chime; save(); render(true); if (S.profile.chime) { wakeChimes(); setTimeout(() => [0, 2, 4].forEach((n, i) => chime(n, i * 0.09)), 60); } },
  drop: b => { S.profile[b.dataset.k].splice(+b.dataset.i, 1); save(); render(true); },
  unjournal: b => { if (!confirm('Delete this entry?')) return; S.journal = S.journal.filter(j => j.at !== +b.dataset.at); save(); closeSheet(); render(true); },
  clearchat: () => { S.chat = []; save(); talk(); },
  backup: async () => { if (await give(`abdico-${today()}.json`, C.backup(S), 'application/json')) { S.lastBackup = Date.now(); save(); render(true); } },
  setlock: () => openSheet('Set a passcode', `<form data-form="setlock"><p>If you forget it, the only way back in is to erase Abdico and restore a backup.</p>${pinField}<button class="main">Set passcode</button></form>`),
  unlockoff: () => { S.profile.lock = null; save(); render(true); toast('Passcode off'); },
  forgot: () => { if (confirm('Erase everything in Abdico on this phone? You can then restore from a backup.')) erase(); },
  erase: () => { if (confirm('Erase your count, check-ins and journal from this phone? This can’t be undone.')) erase(); },
};
function erase() { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-damaged'); S = C.fresh(); tab = 'today'; lock.hidden = true; app.inert = tabs.inert = false; render(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { if (S.profile.chime && b.dataset.act !== 'sound') wakeChimes(); ACT[b.dataset.act]?.(b); } });

const startTime = v => { const t = new Date(v).getTime(); return Number.isFinite(t) ? Math.min(t, Date.now()) : Date.now(); };
const FORM = {
  start: f => {
    // the picker drops seconds, so an untouched field means now
    const t = startTime(f.start.value); S.startedAt = Date.now() - t < 60e3 ? Date.now() : t;
    S.profile.name = f.name.value.trim(); S.profile.goal = +f.goal.value; if (f.reason.value.trim()) S.profile.reasons = [f.reason.value.trim()];
    save(); navigator.storage?.persist?.(); render();
  },
  checkin: (f, el) => {
    const d = el.dataset.d, first = !S.checkins[d], prev = Math.max(0, ...Object.values(S.checkins).map(c => c.at));
    S.checkins[d] = { mood: +val('mood') || 3, pull: +val('pull') || 0, note: f.note.value.trim(), at: S.checkins[d]?.at || Date.now() };
    if (!save()) return; closeSheet(); render(true);
    if (first) celebrate(prev);
  },
  journal: (f, el) => { const at = +el.dataset.at, text = f.text.value.trim(); if (!text) return; const j = S.journal.find(x => x.at === at); j ? j.text = text : S.journal.push({ at: Date.now(), text }); if (save()) { closeSheet(); render(true); reward('Entry saved', 0.6); } },
  reset: f => {
    pending = { trigger: val('trigger'), note: f.note.value.trim() };
    const d = C.elapsed(S.startedAt, Date.now()).days, run = d ? `${plural(d, 'day')}` : 'current count';
    openSheet(d ? `Reset your ${run}?` : 'Reset your count?', `<p>Your count goes back to zero. Nothing has changed yet.</p><button class="text warn wide" data-act="doreset">Yes, reset to zero</button><button class="main" data-act="close">No, keep my ${run}</button>`);
  },
  passed: () => { S.moments.push({ at: Date.now(), trigger: val('trigger') }); save(); full.close(); render(true); reward(`${plural(S.moments.length, 'pull')} outlasted`, 2); },
  add: (f, el) => { const v = f.v.value.trim(); if (!v) return; S.profile[el.dataset.k].push(v); save(); render(true); },
  count: f => { const t = startTime(f.start.value); S.profile.name = f.name.value.trim(); if (f.start.value !== localInput(S.startedAt)) S.startedAt = t; S.profile.goal = +f.goal.value; save(); render(true); toast('Changes saved'); },
  remind: f => give('check-in.ics', C.reminder(f.t.value), 'text/calendar'),
  ai: f => { S.profile.aiKey = f.key.value.trim(); S.profile.aiModel = f.model.value; save(); toast('Chat settings saved'); },
  chat: f => { const t = f.text.value.trim(); if (t) chatSend(t); },
  setlock: async f => { const salt = crypto.randomUUID(); S.profile.lock = { salt, hash: await hash(f.pin.value, salt) }; save(); closeSheet(); render(true); toast('Passcode set'); },
  unlock: async f => { const l = S.profile.lock; if (await hash(f.pin.value, l.salt) === l.hash) { lock.hidden = true; lock.innerHTML = ''; app.inert = tabs.inert = false; } else { f.pin.value = ''; f.pin.focus(); toast('That code doesn’t match'); } },
};
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); if (S.profile.chime) wakeChimes(); FORM[f.dataset.form](f.elements, f); });

function tick() {
  const c = $('.clock'); if (!c) return;
  const e = C.elapsed(S.startedAt, Date.now()), z = n => String(n).padStart(2, '0'), left = $('#left');
  $('[data-u=hours]', c).textContent = z(e.h); $('[data-u=minutes]', c).textContent = z(e.m); $('[data-u=seconds]', c).textContent = z(e.s);
  $('#ringleft').textContent = span(C.DAY - (Date.now() - S.startedAt) % C.DAY);
  if (left) left.textContent = span(toMidnight());
  if (!e.s) drawRings($('#wood'), woodData());               // the new ring creeps on once a minute
  if (+$('.count strong').textContent.replace(/\D/g, '') !== e.days || shown !== today()) return render(true);
  greet(e.days);
}
setInterval(tick, 1000);
addEventListener('resize', () => { const cv = $('#wood'); if (cv && S.startedAt) drawRings(cv, woodData()); });

render(); showLock();
if (damaged) toast('Your saved record couldn’t be read. A copy was kept on this phone.');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
