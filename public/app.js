import { planTrip, comparePlans, normalize, clock, when, hours, dayOf, DEFAULTS } from './engine.js';
import { TRIP, TIMETABLES, NOTES, FARES, FARE_BENCHMARKS, AIRPORTS } from './data.js';
import { drawMap } from './map.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const cad = (n) => `$${n.toLocaleString('en-CA')}`;

let settings = fromUrl();
let origin = '';
try { origin = localStorage.getItem('origin') ?? ''; } catch { /* private mode */ }

function fromUrl() {
  try { return normalize(Object.fromEntries(new URLSearchParams(location.hash.slice(1)))); } catch { return { ...DEFAULTS }; }
}
function toUrl() {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(settings)) if (v !== DEFAULTS[k] && v !== null) q.set(k, v);
  history.replaceState(null, '', q.size ? `#${q}` : location.pathname);
}
function change(patch) {
  // A hand-picked sailing only makes sense for the trip it was picked in.
  const moved = Object.keys(patch).some((k) => !['inSail', 'outSail', 'party'].includes(k));
  settings = normalize({ ...settings, ...(moved ? { inSail: null, outSail: null } : {}), ...patch });
  toUrl(); render();
}

// --- Rendering ---
function render() {
  const plan = planTrip(settings);
  syncControls();
  $('summary').textContent = plan.ok ? plan.summary : plan.reason;
  $('warnings').replaceChildren(...plan.warnings.map((w) => el('li', { className: w.level, textContent: w.text })));
  for (const id of ['stats', 'days']) $(id).hidden = !plan.ok;
  document.querySelector('.key').hidden = !plan.ok;
  document.querySelector('.steps-wrap > div').hidden = !plan.ok;
  document.querySelector('.costs').hidden = !plan.ok;
  drawMap($('map'), plan);
  if (plan.ok) { stats(plan); days(plan); steps(plan); picks(plan); costs(plan); }
  compare();
  fares();
}

function syncControls() {
  const yvr = settings.airport === 'YVR';
  for (const n of document.querySelectorAll('.yvr-only')) n.hidden = !yvr;
  document.querySelector('.route-field').hidden = !yvr || settings.midpoint === 'sidney';
  for (const f of document.querySelectorAll('fieldset')) {
    const labels = [...f.querySelectorAll('label')], shown = labels.filter((l) => !l.hidden);
    labels.forEach((l) => l.classList.toggle('end', l === shown.at(-1)));
    const r = f.querySelector(`input[value="${settings[f.dataset.name]}"]`); if (r) r.checked = true;
  }
  for (const k of ['landTime', 'party', 'ceremony', 'timetable']) if (document.activeElement !== $(k)) $(k).value = settings[k];
  $('ceremonyNote').hidden = TRIP.ceremonyConfirmed || settings.ceremony !== TRIP.ceremonyDefault;
}

function stats(p) {
  const items = [
    ['Reach Saturna', when(p.arriveSaturna)],
    ['Before the ceremony', p.buffer < 0 ? 'Too late' : p.buffer > 1440 ? 'A day or more' : hours(p.buffer)],
    ['In transit there', hours(p.inTransit)], ['In transit back', hours(p.outTransit)],
    ['Friday dinner', p.dinner], ['Sunday brunch', p.brunch],
    ['Shortest night', p.shortestNight === null ? 'None' : `${hours(p.shortestNight)} asleep`],
    ['Fly home from', when(p.earliestFlight)],
  ];
  $('stats').replaceChildren(...items.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
}

const SHORT = { ferry: 'Ferry', sleep: 'Asleep', wedding: 'Wedding', wait: '', road: '', airport: '' };
function days(p) {
  const first = dayOf(p.events[0].start), last = dayOf(p.earliestFlight);
  const rows = [];
  for (let d = first; d <= last && d < TRIP.days.length; d++) {
    const track = el('div', { className: 'track' });
    for (const e of p.events) {
      const a = Math.max(e.start, d * 1440), b = Math.min(e.end, (d + 1) * 1440);
      if (b <= a) continue;
      const bar = el('div', { className: `bar ${e.type}`, title: `${e.title}, ${clock(e.start)} to ${clock(e.end)}`, });
      bar.append(el('span', { textContent: SHORT[e.type] ?? '' }));
      bar.style.left = `${(a - d * 1440) / 14.4}%`; bar.style.width = `${(b - a) / 14.4}%`;
      track.append(bar);
    }
    rows.push(el('div', { className: 'day' }, el('b', { textContent: TRIP.days[d].short }), track));
  }
  const scale = el('div', { className: 'hours' }, ...['Midnight', '6 am', 'Noon', '6 pm'].map((t) => el('span', { textContent: t })));
  $('days').replaceChildren(...rows, el('div', { className: 'day' }, el('span'), scale));
  $('days').setAttribute('aria-hidden', 'true'); // the step list carries the same facts as text
}

function steps(p) {
  const out = []; let day = -1;
  for (const e of p.events) {
    if (dayOf(e.start) !== day) { day = dayOf(e.start); out.push(el('li', { className: 'dayhead', textContent: TRIP.days[day].long })); }
    const detail = [hours(e.end - e.start), e.how, e.sub].filter(Boolean).join(', ');
    const other = e.check && e.check.other && e.check.gap !== 0 ? `${e.check.other} in the ${e.check.label} timetable` : null;
    out.push(el('li', { className: `step ${e.type}` }, el('time', { textContent: clock(e.start) }),
      el('div', {}, e.type === 'ferry' ? el('strong', { textContent: e.title }) : e.title, el('small', { textContent: detail }), other && el('small', { textContent: other }))));
  }
  $('steps').replaceChildren(...out);
}

function picks(p) {
  const fill = (id, opts, chosen) => {
    $(id).replaceChildren(...opts.map((o) => el('option', { value: o.id, textContent: `${when(o.dep)} from ${o.legs[0].from}, arrives ${clock(o.arr)}`, selected: o.id === chosen.id })));
  };
  fill('inSail', p.inOptions, p.inbound); fill('outSail', p.outOptions, p.outbound);
}

function costs(p) {
  $('costs').replaceChildren(
    ...p.costs.lines.map((l) => el('tr', {}, el('td', { textContent: l.label }), el('td', { textContent: `${l.kind === 'estimate' ? '~' : ''}${cad(l.amount)}` }))),
    el('tr', { className: 'total' }, el('td', { textContent: settings.party > 1 ? `Total for ${settings.party}` : 'Total' }), el('td', { textContent: `~${cad(p.costs.total)}` })));
}

function compare() {
  const rows = []; let group = '';
  for (const r of comparePlans(settings)) {
    if (r.airport !== group) { group = r.airport; rows.push(el('tr', { className: 'group' }, el('th', { colSpan: 3, scope: 'rowgroup', textContent: `Fly into ${AIRPORTS[group].name}` }))); }
    rows.push(el('tr', {}, el('th', { scope: 'row', textContent: r.label }), ...r.cells.map(({ leave, plan }) => {
      const set = { airport: r.airport, ...r.set, leave, route: 'auto' };
      const active = Object.entries(set).every(([k, v]) => settings[k] === v);
      const late = plan.ok && plan.buffer < 60;
      const b = el('button', { type: 'button', className: `cell${!plan.ok || late ? ' no' : ''}` },
        el('b', { textContent: !plan.ok ? 'No connection' : late ? (plan.buffer < 0 ? 'Misses the ceremony' : 'Too tight for the ceremony') : `Arrive ${when(plan.arriveSaturna)}` }),
        plan.ok ? `${hours(plan.transit)} in transit, shortest night ${plan.shortestNight === null ? 'none' : hours(plan.shortestNight)}, ~${cad(plan.costs.total)}` : 'Land earlier or sleep partway');
      b.setAttribute('aria-pressed', active);
      b.addEventListener('click', () => { change(set); document.querySelector('.result').scrollIntoView({ block: 'start' }); });
      return el('td', {}, b);
    })));
  }
  $('compare').replaceChildren(
    el('thead', {}, el('tr', {}, el('th', { textContent: 'Way in', scope: 'col' }), el('th', { textContent: 'Leave the night of the wedding', scope: 'col' }), el('th', { textContent: 'Stay, leave Sunday', scope: 'col' }))),
    el('tbody', {}, ...rows));
}

// --- Flights ---
const ALIASES = { sfo: 'SFO', 'san francisco': 'SFO', nyc: 'NYC', 'new york': 'NYC', jfk: 'NYC', lga: 'NYC', ewr: 'NYC' };
const lookups = new Map(); // origin -> {fares} | {error} | 'loading'
function fares() {
  const box = $('fares'), who = origin.trim();
  if (!who) return box.replaceChildren(el('p', { className: 'fine', textContent: 'Enter where you’re flying from to compare Vancouver and Victoria fares.' }));
  const got = lookups.get(who.toLowerCase());
  const known = got?.fares ?? FARE_BENCHMARKS[ALIASES[who.toLowerCase()]];
  const lines = Object.entries(AIRPORTS).map(([code, a]) => {
    const f = known?.[code];
    const day = TRIP.days.findIndex((d) => d.key === settings.landDay), home = { sat: 20, sun: 20, mon: 21 }[settings.leave];
    const link = el('a', { href: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${who} to ${code} on 2027-06-${TRIP.firstDate + day} through 2027-06-${home}`)}`, target: '_blank', rel: 'noopener noreferrer', textContent: 'Search these dates' });
    const price = f ? (f.low === f.high ? `about US$${f.low}` : `US$${f.low} to $${f.high}`) : got === 'loading' ? 'looking' : 'no figure yet';
    const src = f ? el('small', {}, `${f.note}. `, f.url ? el('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Source' }) : '', ' ') : null;
    return el('div', {}, el('strong', { textContent: `${a.name}: ` }), `${price} round trip`.replace(/(looking|no figure yet) round trip/, '$1'), el('br'), src, link);
  });
  const note = got === 'loading' ? 'Searching the web. This can take a minute.' : got?.error;
  box.replaceChildren(...lines, note ? el('p', { className: 'fine', textContent: note }) : '');
}
$('flightForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  origin = $('origin').value.trim();
  try { localStorage.setItem('origin', origin); } catch { /* fine */ }
  const key = origin.toLowerCase();
  if (!origin || lookups.get(key) === 'loading' || lookups.get(key)?.fares) return fares();
  lookups.set(key, 'loading'); fares();
  try {
    const res = await fetch('api/flights', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    lookups.set(key, { fares: data.fares });
  } catch (e) { lookups.set(key, { error: e.message || 'Fare lookup failed. Use the search links.' }); }
  fares();
});

// --- Controls ---
$('controls').addEventListener('submit', (e) => e.preventDefault());
$('controls').addEventListener('change', (e) => { if (e.target.name && e.target.value && e.target.checkValidity()) change({ [e.target.name]: e.target.value }); });
$('inSail').addEventListener('change', (e) => change({ inSail: e.target.value }));
$('outSail').addEventListener('change', (e) => change({ outSail: e.target.value }));
addEventListener('hashchange', () => { settings = fromUrl(); render(); });

// --- Chat ---
const talk = []; // {role, text}
let busy = false;

/** Minimal, safe rendering: paragraphs, "- " lists, **bold**, and https links. */
function rich(text) {
  const inline = (s) => s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\)|https:\/\/[^\s)]+)/g).filter(Boolean).map((t) => {
    let m;
    if ((m = t.match(/^\*\*(.+)\*\*$/))) return el('strong', { textContent: m[1] });
    if ((m = t.match(/^\[(.+)\]\((https:.+)\)$/))) return el('a', { textContent: m[1], href: m[2], target: '_blank', rel: 'noopener noreferrer' });
    if (/^https:/.test(t)) return el('a', { textContent: new URL(t).hostname, href: t, target: '_blank', rel: 'noopener noreferrer' });
    return t;
  });
  const out = []; let list = null;
  for (const line of text.split('\n')) {
    if (/^\s*[-*] /.test(line)) { if (!list) out.push(list = el('ul')); list.append(el('li', {}, ...inline(line.replace(/^\s*[-*] /, '')))); }
    else { list = null; if (line.trim()) out.push(el('p', {}, ...inline(line))); }
  }
  return out;
}
const bubble = (role, ...kids) => { const b = el('div', { className: `msg ${role}` }, ...kids); $('log').append(b); $('log').scrollTop = 1e9; return b; };

async function ask(question) {
  if (busy || !question.trim()) return;
  busy = true; $('ask').querySelector('button').disabled = true; $('starters').hidden = true;
  talk.push({ role: 'user', text: question.trim() });
  bubble('user', el('p', { textContent: question.trim() }));
  const box = bubble('assistant', el('p', { className: 'status', textContent: 'Thinking' }));
  let text = '', status = 'Thinking', failed = null; const plans = [];
  const paint = () => {
    const log = $('log'), pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    box.replaceChildren(...rich(text), ...(status ? [el('p', { className: 'status', textContent: status })] : []),
      ...plans.map((p) => { const b = el('button', { type: 'button', className: 'load', textContent: `Load: ${p.label}` }); b.addEventListener('click', () => { change(p.settings); document.querySelector('.result').scrollIntoView({ block: 'start' }); }); return b; }));
    if (pinned) log.scrollTop = 1e9;
  };
  try {
    const res = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ history: talk, settings, origin }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The chat is not answering right now.');
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '', finished = false;
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += value; let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const type = chunk.match(/^event: (.+)$/m)?.[1], data = JSON.parse(chunk.match(/^data: (.+)$/m)?.[1] ?? '{}');
        if (type === 'text') { text += data.text; status = null; }
        else if (type === 'status') { if (text && !text.endsWith('\n')) text += '\n'; status = data.text; }
        else if (type === 'plan') plans.push(data);
        else if (type === 'error') { failed = data.text; finished = true; }
        else if (type === 'done') finished = true;
        paint();
      }
    }
    if (!finished) failed = 'The connection dropped before the answer finished. Ask again.';
  } catch (e) { failed = e.message || 'Could not reach the server.'; }
  status = null; paint();
  if (failed) { if (!text) box.remove(); bubble('error', el('p', { textContent: failed })); }
  if (text.trim()) talk.push({ role: 'assistant', text }); else talk.pop();
  busy = false; $('ask').querySelector('button').disabled = false;
}
$('ask').addEventListener('submit', (e) => { e.preventDefault(); const q = $('question').value; if (!busy && q.trim()) { $('question').value = ''; ask(q); } });
$('question').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); } });
const STARTERS = ['What’s the least stressful way to do this?', 'I can only take one day off work', 'Is leaving the night of the wedding a bad idea?'];
$('starters').replaceChildren(...STARTERS.map((q) => { const b = el('button', { type: 'button', textContent: q }); b.addEventListener('click', () => ask(q)); return b; }));
new IntersectionObserver(([e]) => document.querySelector('.jump').classList.toggle('away', e.isIntersecting)).observe($('chat'));

fetch('api/status').then((r) => r.json()).then(({ chat, site }) => {
  if (site) {
    const names = site.names.split(' & ');
    $('siteLink').append(...names.flatMap((n, i) => (i ? [' ', el('span', { className: 'amp', textContent: '&' }), ' ', n] : [n])));
    $('siteLink').href = site.url; $('siteLink').hidden = false;
  }
  if (chat) return;
  $('starters').hidden = true; $('question').disabled = true; $('ask').querySelector('button').disabled = true;
  $('question').placeholder = 'Not available yet';
  bubble('assistant', el('p', { textContent: 'The chat isn’t switched on yet. Everything else on this page works without it.' }));
}).catch(() => {});

// --- Static text ---
$('timetable').replaceChildren(...Object.entries(TIMETABLES).map(([k, t]) => el('option', { value: k, textContent: t.label })));
$('notes').replaceChildren(...NOTES.map((n) => el('li', { textContent: n })));
$('sources').append('Sources: ', ...Object.values(TIMETABLES).flatMap((t) => [el('a', { href: t.url, target: '_blank', rel: 'noopener noreferrer', textContent: `${t.label} timetable` }), ', ']),
  el('a', { href: FARES.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'BC Ferries fares' }), ', ', el('a', { href: 'https://saturna.ca/about-2/', target: '_blank', rel: 'noopener noreferrer', textContent: 'Saturna Lodge rates' }), '.');
$('origin').value = origin;
render();

// Jump within the page without replacing the settings kept in the URL hash.
for (const a of document.querySelectorAll('a[href^="#"]')) a.addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelector(a.getAttribute('href')).scrollIntoView();
});
