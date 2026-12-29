// Turns a traveller's settings into a timed itinerary. Pure functions, no DOM,
// so the page and the chat's tools compute identical answers.
import { TRIP, TIMETABLES, MAIN_CROSSING, ALLOW, FARES, COSTS, AIRPORTS } from './data.js';

const DAY = 1440;
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const clock = (abs) => {
  const m = ((Math.round(abs) % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
export const dayOf = (abs) => Math.floor(abs / DAY);
export const when = (abs) => `${TRIP.days[dayOf(abs)]?.short.split(' ')[0] ?? ''} ${clock(abs)}`;
export const hours = (min) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

export const DEFAULTS = {
  airport: 'YYJ', landDay: 'fri', landTime: '13:00', midpoint: 'none', route: 'auto',
  inSail: null, leave: 'sun', outSail: null, transport: 'foot', party: 1,
  ceremony: TRIP.ceremonyDefault, timetable: 'summer2025',
};

const CHOICES = {
  airport: ['YVR', 'YYJ'], landDay: ['thu', 'fri', 'sat'], midpoint: ['none', 'sidney', 'tsawwassen'],
  route: ['auto', 'direct', 'swartz'], leave: ['sat', 'sun', 'mon'], transport: ['foot', 'car'],
  timetable: Object.keys(TIMETABLES),
};
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Fill defaults and throw on anything invalid. Input may come from a URL or the model. */
export function normalize(input = {}) {
  const out = { ...DEFAULTS };
  for (const [k, v] of Object.entries(input ?? {})) {
    if (!(k in DEFAULTS) || v === undefined || v === '') continue;
    if (CHOICES[k]) {
      if (!CHOICES[k].includes(v)) throw new Error(`${k} must be one of ${CHOICES[k].join(', ')}`);
      out[k] = v;
    } else if (k === 'landTime' || k === 'ceremony') {
      if (typeof v !== 'string' || !TIME.test(v)) throw new Error(`${k} must be a 24-hour HH:MM time`);
      out[k] = v;
    } else if (k === 'party') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 8) throw new Error('party must be 1 to 8');
      out[k] = n;
    } else {
      if (v !== null && (typeof v !== 'string' || !/^(direct|swartz)@\d\d:\d\d$/.test(v))) throw new Error(`${k} must look like swartz@09:10`);
      out[k] = v;
    }
  }
  if (out.airport === 'YYJ') {
    if (out.midpoint === 'tsawwassen') out.midpoint = 'sidney';
    out.route = 'auto';
  }
  // Sleeping in Sidney means the Tsawwassen crossing is already done.
  if (out.midpoint === 'sidney') out.route = 'auto';
  return out;
}

const sailings = (table, leg, day) =>
  (table[leg][TRIP.days[day].key] ?? []).map((x) => ({ ...x, dep: day * DAY + toMin(x.depart), arr: day * DAY + toMin(x.arrive) }));
const crossings = (day) =>
  MAIN_CROSSING.departures.map((d) => ({ dep: day * DAY + toMin(d), arr: day * DAY + toMin(d) + MAIN_CROSSING.minutes, how: 'non-stop' }));

const leg = (x, from, to) => ({ from, to, dep: x.dep, arr: x.arr, how: x.how });
const option = (route, legs) => {
  const m = legs[0].dep % DAY;
  const id = `${route}@${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { id, route, legs, dep: legs[0].dep, arr: legs.at(-1).arr };
};

/** Ways across to Saturna on one day, starting from Swartz Bay or Tsawwassen. */
export function inboundOptions(table, start, day, route = 'auto') {
  const last = sailings(table, 'swbToPst', day);
  if (start === 'SWB') return last.map((x) => option('swartz', [leg(x, 'Swartz Bay', 'Saturna')]));
  const out = [];
  if (route !== 'swartz') for (const x of sailings(table, 'tsaToPst', day)) out.push(option('direct', [leg(x, 'Tsawwassen', 'Saturna')]));
  if (route !== 'direct') for (const c of crossings(day)) {
    const next = last.find((x) => x.dep >= c.arr + ALLOW.connection);
    if (next) out.push(option('swartz', [leg(c, 'Tsawwassen', 'Swartz Bay'), leg(next, 'Swartz Bay', 'Saturna')]));
  }
  return out.sort((a, b) => a.dep - b.dep);
}

/** Ways off Saturna on one day, ending at Swartz Bay or Tsawwassen. */
export function outboundOptions(table, end, day) {
  const first = sailings(table, 'pstToSwb', day);
  if (end === 'SWB') return first.map((x) => option('swartz', [leg(x, 'Saturna', 'Swartz Bay')]));
  const out = sailings(table, 'pstToTsa', day).map((x) => option('direct', [leg(x, 'Saturna', 'Tsawwassen')]));
  for (const x of first) {
    const c = crossings(day).find((y) => y.dep >= x.arr + ALLOW.connection);
    if (c) out.push(option('swartz', [leg(x, 'Saturna', 'Swartz Bay'), leg(c, 'Swartz Bay', 'Tsawwassen')]));
  }
  return out.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
}

const soonest = (opts) => [...opts].sort((a, b) => a.arr - b.arr || b.dep - a.dep)[0];
const LEG_KEY = { 'Swartz Bay>Saturna': 'swbToPst', 'Tsawwassen>Saturna': 'tsaToPst', 'Saturna>Swartz Bay': 'pstToSwb', 'Saturna>Tsawwassen': 'pstToTsa' };

/** How far the nearest sailing in the other timetable is from this one. */
function crossCheck(l, timetable) {
  const key = LEG_KEY[`${l.from}>${l.to}`];
  if (!key) return null;
  const other = Object.keys(TIMETABLES).find((k) => k !== timetable);
  const near = sailings(TIMETABLES[other], key, dayOf(l.dep)).sort((a, b) => Math.abs(a.dep - l.dep) - Math.abs(b.dep - l.dep))[0];
  if (!near) return { label: TIMETABLES[other].inText, gap: null, other: null };
  return { label: TIMETABLES[other].inText, gap: near.dep - l.dep, other: clock(near.dep) };
}

export function planTrip(input) {
  const s = normalize(input);
  const table = TIMETABLES[s.timetable];
  const wed = TRIP.weddingDay;
  const landDay = TRIP.days.findIndex((d) => d.key === s.landDay);
  const leaveDay = TRIP.days.findIndex((d) => d.key === s.leave);
  const land = landDay * DAY + toMin(s.landTime);
  const ceremony = wed * DAY + toMin(s.ceremony);
  const events = [], warnings = [], nights = [];
  const fail = (reason) => ({ ok: false, settings: s, reason, events, warnings, nights, inOptions: [], outOptions: [] });
  const add = (type, start, end, title, extra = {}) => { if (end > start) events.push({ type, start, end, title, ...extra }); };
  const wait = (from, to, where) => add('wait', from, to, `Wait at ${where}`);
  const checkin = ALLOW.checkin[s.transport];
  const ferries = (opt) => opt.legs.forEach((l, i) => {
    if (i) wait(opt.legs[i - 1].arr, l.dep, l.from);
    add('ferry', l.dep, l.arr, `Ferry, ${l.from} to ${l.to}`, { from: l.from, to: l.to, how: l.how, check: crossCheck(l, s.timetable) });
  });

  if (s.midpoint !== 'none' && landDay >= wed) return fail('Landing on the wedding day leaves no night to break the journey. Land by Friday, or go straight through.');

  // --- Getting there ---
  let ready = land + ALLOW.exitAirport[s.airport] + (s.transport === 'car' ? ALLOW.rentalPickup : 0);
  add('airport', land, ready, `Land at ${s.airport}`, { sub: s.transport === 'car' ? 'Bags, customs and rental car' : 'Bags and customs' });
  const start = s.airport === 'YYJ' ? 'SWB' : 'TSA';
  const toPort = s.airport === 'YYJ' ? ALLOW.yyjToSwb[s.transport] : ALLOW.yvrToTsa[s.transport];
  const portName = start === 'SWB' ? 'Swartz Bay' : 'Tsawwassen';
  const usable = (opts, from, deadline) => opts.filter((o) => o.dep >= from && (deadline === null || o.arr <= deadline));
  const mustArrive = (day) => (day === wed ? ceremony - ALLOW.arriveBeforeCeremony : null);

  let inbound, inOptions, crossedTsa = false, midNight = null;
  if (s.midpoint === 'none') {
    const atPort = ready + toPort;
    const all = inboundOptions(table, start, landDay, s.route).filter((o) => o.dep >= atPort + checkin);
    if (!all.length) return fail(`No ferry to Saturna is left on ${TRIP.days[landDay].long} by the time you reach ${portName} (about ${clock(atPort)}). Land earlier, or sleep partway.`);
    inOptions = all;
    inbound = all.find((o) => o.id === s.inSail) ?? soonest(all);
    add('road', ready, atPort, `${s.airport} to ${portName}`, { sub: s.transport === 'car' ? 'Drive' : 'Taxi or rideshare' });
    wait(atPort, inbound.dep, portName);
  } else {
    let lodge, bedtimeFrom, morningStart, toMorningPort;
    if (s.midpoint === 'sidney') {
      lodge = 'Sidney'; morningStart = 'SWB'; toMorningPort = ALLOW.swbToHotel;
      if (s.airport === 'YYJ') {
        bedtimeFrom = ready + ALLOW.yyjToHotel;
        add('road', ready, bedtimeFrom, 'YYJ to Sidney', { sub: s.transport === 'car' ? 'Drive' : 'Taxi or bus' });
      } else {
        const atPort = ready + toPort;
        const c = crossings(landDay).find((x) => x.dep >= atPort + checkin);
        if (!c) return fail(`You would reach Tsawwassen about ${clock(atPort)}, after the last ferry to Swartz Bay. Sleep near Tsawwassen instead.`);
        crossedTsa = true;
        add('road', ready, atPort, 'YVR to Tsawwassen', { sub: s.transport === 'car' ? 'Drive' : 'Taxi or rideshare' });
        wait(atPort, c.dep, 'Tsawwassen');
        ferries(option('swartz', [leg(c, 'Tsawwassen', 'Swartz Bay')]));
        bedtimeFrom = c.arr + ALLOW.swbToHotel;
        add('road', c.arr, bedtimeFrom, 'Swartz Bay to Sidney');
      }
    } else {
      lodge = 'Tsawwassen'; morningStart = 'TSA'; toMorningPort = ALLOW.tsaToHotel;
      bedtimeFrom = ready + ALLOW.yvrToHotel;
      add('road', ready, bedtimeFrom, 'YVR to a Tsawwassen hotel');
    }
    const day = landDay + 1;
    inOptions = inboundOptions(table, morningStart, day, s.route);
    if (!inOptions.length) return fail('No sailing matches that route on the second day.');
    const good = usable(inOptions, 0, mustArrive(day));
    const relaxed = good.filter((o) => o.dep % DAY >= 8 * 60);
    inbound = inOptions.find((o) => o.id === s.inSail) ?? soonest(relaxed) ?? good.at(-1) ?? inOptions[0];
    const leaveHotel = inbound.dep - checkin - toMorningPort;
    midNight = { place: lodge, day: landDay, from: bedtimeFrom, until: leaveHotel };
    add('road', leaveHotel, inbound.dep - checkin, `${lodge} to ${morningStart === 'SWB' ? 'Swartz Bay' : 'Tsawwassen'} terminal`);
    wait(inbound.dep - checkin, inbound.dep, morningStart === 'SWB' ? 'Swartz Bay' : 'Tsawwassen');
  }
  ferries(inbound);
  const onSaturna = inbound.arr + ALLOW.saturnaRide;
  add('road', inbound.arr, onSaturna, 'Lyall Harbour to your lodging or the venue');

  const buffer = ceremony - onSaturna;
  if (buffer < 0) warnings.push({ level: 'bad', text: `You reach Saturna at ${when(inbound.arr)}, after a ${clock(ceremony)} ceremony has started.` });
  else if (buffer < ALLOW.arriveBeforeCeremony) warnings.push({ level: 'bad', text: `Only ${hours(buffer)} between reaching the venue and the ceremony. One late ferry and you miss it.` });
  else if (dayOf(inbound.arr) === wed) {
    const backup = inboundOptions(table, s.midpoint === 'none' ? start : s.midpoint === 'sidney' ? 'SWB' : 'TSA', wed, s.route)
      .some((o) => o.dep > inbound.dep && o.arr + ALLOW.saturnaRide <= ceremony);
    if (!backup) warnings.push({ level: 'care', text: 'You arrive on the wedding day with no later ferry that would still make the ceremony.' });
  }

  // --- Going home ---
  const end = s.airport === 'YYJ' ? 'SWB' : 'TSA';
  let outbound, outOptions, homePort, tsaMorning = null, afterNight = null;
  if (leaveDay === wed) {
    outOptions = [...outboundOptions(table, 'SWB', wed), ...(end === 'TSA' ? outboundOptions(table, 'TSA', wed).filter((o) => o.route === 'direct') : [])]
      .filter((o) => o.dep >= ceremony + 120);
    if (!outOptions.length) return fail(`No ferry leaves Saturna more than two hours after a ${clock(ceremony)} ceremony. Stay the night.`);
    outbound = outOptions.find((o) => o.id === s.outSail) ?? outOptions.filter((o) => o.route === 'swartz').at(-1) ?? outOptions.at(-1);
  } else {
    outOptions = outboundOptions(table, end, leaveDay);
    outbound = outOptions.find((o) => o.id === s.outSail) ?? soonest(outOptions.filter((o) => o.dep % DAY >= 8 * 60)) ?? outOptions[0];
  }
  const leaveVenue = outbound.dep - checkin - ALLOW.saturnaRide;
  const partyEnd = leaveDay === wed ? leaveVenue : wed * DAY + 23 * 60 + 30;
  add('wedding', ceremony, Math.max(partyEnd, ceremony + 30), 'Wedding');
  add('road', leaveVenue, leaveVenue + ALLOW.saturnaRide, 'To Lyall Harbour');
  wait(leaveVenue + ALLOW.saturnaRide, outbound.dep, 'Lyall Harbour');
  ferries(outbound);

  let atAirport;
  const portToAirport = s.airport === 'YYJ' ? ALLOW.yyjToSwb[s.transport] : ALLOW.yvrToTsa[s.transport];
  if (leaveDay === wed) {
    const lateDirect = outbound.route === 'direct'; // straight to Tsawwassen that night
    const hotel = outbound.arr + (lateDirect ? ALLOW.tsaToHotel : ALLOW.swbToHotel);
    add('road', outbound.arr, hotel, lateDirect ? 'Terminal to a Tsawwassen hotel' : 'Swartz Bay to Sidney');
    let leaveHotel;
    if (s.airport === 'YVR' && !lateDirect) {
      tsaMorning = crossings(wed + 1).find((c) => c.dep >= (wed + 1) * DAY + 9 * 60);
      leaveHotel = tsaMorning.dep - checkin - ALLOW.swbToHotel;
      add('road', leaveHotel, tsaMorning.dep - checkin, 'Sidney to Swartz Bay');
      wait(tsaMorning.dep - checkin, tsaMorning.dep, 'Swartz Bay');
      ferries(option('swartz', [leg(tsaMorning, 'Swartz Bay', 'Tsawwassen')]));
      homePort = tsaMorning.arr;
    } else {
      leaveHotel = (wed + 1) * DAY + 8 * 60 + 30;
      homePort = leaveHotel;
    }
    afterNight = { place: lateDirect ? 'Tsawwassen' : 'Sidney', day: wed, from: hotel, until: leaveHotel };
    atAirport = homePort + (s.airport === 'YYJ' ? ALLOW.yyjToHotel : lateDirect ? ALLOW.yvrToHotel : portToAirport);
  } else {
    homePort = outbound.arr;
    atAirport = homePort + portToAirport;
  }
  add('road', homePort, atAirport, `To ${s.airport}`);
  const earliestFlight = atAirport + ALLOW.beforeFlight;
  if (dayOf(earliestFlight) > dayOf(homePort) || earliestFlight % DAY > 21 * 60) warnings.push({ level: 'care', text: `You reach ${s.airport} at ${when(atAirport)}. Few flights leave after that, so expect another night near the airport.` });

  // --- Nights ---
  if (midNight) nights.push(midNight);
  const firstSaturnaNight = dayOf(inbound.arr);
  for (let d = firstSaturnaNight; d < leaveDay; d++) {
    const from = d === wed ? partyEnd : d === firstSaturnaNight ? onSaturna : d * DAY + 1260;
    const until = d + 1 === leaveDay ? leaveVenue : (d + 1) * DAY + 9 * 60;
    nights.push({ place: 'Saturna', day: d, from, until });
  }
  if (afterNight) nights.push(afterNight);
  for (const n of nights) {
    n.bed = Math.max(n.from + 30, n.day * DAY + 22 * 60 + 30);
    n.wake = Math.min(n.until - 45, (n.day + 1) * DAY + 8 * 60);
    n.sleep = Math.max(0, n.wake - n.bed);
    add('sleep', n.bed, n.wake, `Sleep, ${n.place}`, { place: n.place });
    if (n.sleep < 360) warnings.push({ level: 'care', text: `Short night in ${n.place}: about ${hours(n.sleep)} of sleep on ${TRIP.days[n.day].long.split(' ')[0]}.` });
  }
  events.sort((a, b) => a.start - b.start);

  const shaky = events.filter((e) => e.check && (e.check.gap === null || Math.abs(e.check.gap) > 30));
  for (const e of shaky) warnings.push({ level: 'info', text: `The ${when(e.start)} ${e.from} to ${e.to} sailing ${e.check.other ? `is ${e.check.other} in` : 'does not exist in'} the ${e.check.label} timetable. Do not book flights around it yet.` });

  // --- The rest of the weekend ---
  const by = TRIP.dinner.day * DAY + toMin(TRIP.dinner.by);
  const dinner = onSaturna <= by ? 'Yes' : dayOf(onSaturna) === TRIP.dinner.day ? 'Late' : 'No';
  const { day: bd, from, until } = TRIP.brunch;
  const brunch = leaveVenue < bd * DAY + toMin(from) ? 'No' : leaveVenue < bd * DAY + toMin(until) ? 'Cut short' : 'Yes';

  // --- Totals ---
  const inTransit = onSaturna - land - (midNight ? midNight.until - midNight.from : 0);
  const outTransit = atAirport - leaveVenue - (afterNight ? afterNight.until - afterNight.from : 0);
  const costs = costOf(s, { inbound, outbound, crossedTsa, tsaMorning, nights });
  return {
    ok: true, settings: s, events, warnings, nights, inbound, outbound, inOptions, outOptions,
    arriveSaturna: inbound.arr, dinner, brunch, onSaturna, ceremony, buffer, atAirport, earliestFlight,
    inTransit, outTransit, transit: inTransit + outTransit,
    shortestNight: nights.length ? Math.min(...nights.map((n) => n.sleep)) : null,
    costs, summary: summarise(s, { inbound, nights, outbound, earliestFlight }),
  };
}

function costOf(s, { inbound, outbound, crossedTsa, tsaMorning, nights }) {
  const car = s.transport === 'car' ? 1 : 0;
  const fare = (f, fuel = FARES.fuel) => (f.adult * s.party + f.car * car) * fuel;
  const lines = [];
  const push = (label, amount, kind) => { if (amount) lines.push({ label, amount: Math.round(amount), kind }); };
  if (crossedTsa) push('Tsawwassen to Swartz Bay', fare(FARES.tsaSwb), 'fare');
  const from = inbound.legs[0].from;
  if (from === 'Swartz Bay') push('Swartz Bay to Saturna, return fare', fare(FARES.swbPstReturn, 1), 'fare');
  else push(inbound.route === 'direct' ? 'Tsawwassen to Saturna' : 'Tsawwassen to Saturna, thru fare', fare(inbound.route === 'direct' ? FARES.tsaPstDirect : FARES.tsaPstThru), 'fare');
  if (outbound.legs.at(-1).to === 'Tsawwassen') push('Saturna to Tsawwassen', fare(FARES.pstTsa), 'fare');
  if (tsaMorning) push('Swartz Bay to Tsawwassen', fare(FARES.tsaSwb), 'fare');
  if (!car) push('Taxis to and from the ferry', 2 * (s.airport === 'YYJ' ? COSTS.yyjSwbTaxi : COSTS.yvrTsaTaxi) * Math.ceil(s.party / 4), 'estimate');
  const rooms = Math.ceil(s.party / 2);
  const sat = nights.filter((n) => n.place === 'Saturna').length;
  const mid = nights.length - sat;
  push(`${sat} night${sat > 1 ? 's' : ''} on Saturna${rooms > 1 ? `, ${rooms} rooms` : ''}`, sat && (sat * COSTS.saturnaRoom + COSTS.saturnaCleaning) * rooms, 'estimate');
  push(`${mid} night${mid > 1 ? 's' : ''} in ${[...new Set(nights.filter((n) => n.place !== 'Saturna').map((n) => n.place))].join(' and ')}${rooms > 1 ? `, ${rooms} rooms` : ''}`, mid * COSTS.midpointRoom * rooms, 'estimate');
  return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
}

// "Sleep in Sidney, then two nights on Saturna."
function sleeps(nights) {
  const runs = [];
  for (const n of nights) { const r = runs.at(-1); if (r?.place === n.place) r.n++; else runs.push({ place: n.place, n: 1 }); }
  const count = (n) => ['', 'one night', 'two nights', 'three nights', 'four nights'][n];
  const text = runs.map((r) => `${count(r.n)} ${r.place === 'Saturna' ? 'on' : 'in'} ${r.place}`).join(', then ');
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

function summarise(s, { inbound, nights, outbound, earliestFlight }) {
  const via = s.airport === 'YYJ' || inbound.legs.length > 1 || s.midpoint === 'sidney' ? 'via Swartz Bay' : 'on the direct Gulf Islands boat';
  return `Land at ${AIRPORTS[s.airport].name} ${when(toMin(s.landTime) + DAY * TRIP.days.findIndex((d) => d.key === s.landDay))}, reach Saturna ${when(inbound.arr)} ${via}. ${sleeps(nights)} Leave Saturna ${when(outbound.dep)}; fly from ${when(earliestFlight)}.`;
}

/** The decision grid: each way in against each way out, for both airports. */
export function comparePlans(input) {
  const base = { ...normalize(input), inSail: null, outSail: null, route: 'auto' };
  const ways = [
    { key: 'fri-none', label: 'Friday, straight through', set: { landDay: 'fri', midpoint: 'none' } },
    { key: 'fri-mid', label: 'Friday, sleep in Sidney', set: { landDay: 'fri', midpoint: 'sidney' } },
    { key: 'sat-none', label: 'Saturday, straight through', set: { landDay: 'sat', midpoint: 'none' } },
  ];
  return ['YVR', 'YYJ'].flatMap((airport) => ways.map((w) => ({
    airport, ...w,
    cells: ['sat', 'sun'].map((leave) => ({ leave, plan: planTrip({ ...base, airport, ...w.set, leave }) })),
  })));
}

/** Compact, readable version of a plan for the chat model. */
export function describePlan(p) {
  if (!p.ok) return { possible: false, reason: p.reason };
  return {
    possible: true, summary: p.summary, settings: p.settings,
    timeline: p.events.map((e) => `${when(e.start)} to ${when(e.end)}: ${e.title}${e.how ? ` (${e.how})` : ''}`),
    hoursInTransit: { there: hours(p.inTransit), back: hours(p.outTransit) },
    nights: p.nights.map((n) => `${n.place}, about ${hours(n.sleep)} sleep`),
    timeBeforeCeremony: p.buffer < 0 ? 'arrives after it starts' : hours(p.buffer),
    fridayDinner: p.dinner, sundayBrunch: p.brunch,
    earliestFlightHome: when(p.earliestFlight),
    costCAD: { total: p.costs.total, lines: p.costs.lines.map((l) => `${l.label}: ${l.amount}${l.kind === 'estimate' ? ' (rough estimate)' : ''}`) },
    warnings: p.warnings.map((w) => w.text),
    otherSailings: { inbound: p.inOptions.map((o) => `${o.id} arrives ${when(o.arr)}`), outbound: p.outOptions.map((o) => `${o.id} arrives ${when(o.arr)}`) },
  };
}
