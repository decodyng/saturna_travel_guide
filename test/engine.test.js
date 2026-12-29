import test from 'node:test';
import assert from 'node:assert/strict';
import { planTrip, comparePlans, normalize, when, inboundOptions } from '../public/engine.js';
import { TIMETABLES, TRIP } from '../public/data.js';

const ferries = (p) => p.events.filter((e) => e.type === 'ferry').map((e) => `${when(e.start)} ${e.from}>${e.to}`);

test('June 19, 2027 is a Saturday', () => assert.equal(new Date(TRIP.weddingDate + 'T12:00:00Z').getUTCDay(), 6));

test('thru connections reproduce the pairs BC Ferries prints', () => {
  const at = (day, id) => when(inboundOptions(TIMETABLES.summer2025, 'TSA', day).find((x) => x.id === id).arr);
  assert.equal(at(1, 'swartz@07:00'), 'Fri 10:20 am');
  assert.equal(at(1, 'swartz@13:00'), 'Fri 4:40 pm');
  assert.equal(at(1, 'direct@19:05'), 'Fri 9:30 pm');
  assert.equal(at(2, 'direct@10:50'), 'Sat 1:03 pm');
  assert.equal(at(2, 'swartz@15:00'), 'Sat 7:53 pm');
});

test('Victoria, Friday 1 pm, straight through makes the 3:30 boat and the dinner', () => {
  const p = planTrip({ airport: 'YYJ', landDay: 'fri', landTime: '13:00' });
  assert.deepEqual(ferries(p)[0], 'Fri 3:30 pm Swartz Bay>Saturna');
  assert.deepEqual(p.nights.map((n) => n.place), ['Saturna', 'Saturna']);
  assert.deepEqual([p.dinner, p.brunch], ['Yes', 'Cut short']);
});

test('sleeping in Sidney reaches the wedding on Saturday, and leaving that night works', () => {
  const p = planTrip({ airport: 'YVR', landDay: 'fri', landTime: '14:00', midpoint: 'sidney', leave: 'sat' });
  assert.deepEqual(ferries(p), ['Fri 5:00 pm Tsawwassen>Swartz Bay', 'Sat 10:30 am Swartz Bay>Saturna', 'Sat 8:00 pm Saturna>Swartz Bay', 'Sun 9:00 am Swartz Bay>Tsawwassen']);
  assert.deepEqual(p.nights.map((n) => n.place), ['Sidney', 'Sidney']);
  assert.ok(p.buffer > 90);
  assert.deepEqual([p.dinner, p.brunch], ['No', 'No']);
});

test('the couple’s suggested 10 am Saturday arrival exists in the current timetable', () => {
  const p = planTrip({ landDay: 'fri', midpoint: 'sidney', timetable: 'current2027' });
  assert.equal(when(p.arriveSaturna), 'Sat 9:45 am');
});

test('the late Saturday boat to Tsawwassen is offered but never the default', () => {
  const base = { airport: 'YVR', leave: 'sat' };
  assert.equal(planTrip(base).outbound.route, 'swartz');
  const p = planTrip({ ...base, outSail: 'direct@20:00' });
  assert.equal(ferries(p).at(-1), 'Sat 8:00 pm Saturna>Tsawwassen');
  assert.equal(p.nights.at(-1).place, 'Tsawwassen');
  assert.ok(!planTrip({ ...base, timetable: 'current2027' }).outOptions.some((o) => o.route === 'direct'));
});

test('landing Saturday at noon misses a 3 pm ceremony and says so', () => {
  const p = planTrip({ airport: 'YYJ', landDay: 'sat', landTime: '12:00' });
  assert.ok(p.buffer < 0);
  assert.ok(p.warnings.some((w) => w.level === 'bad'));
});

test('impossible trips explain themselves', () => {
  assert.equal(planTrip({ landDay: 'fri', landTime: '23:00' }).ok, false);
  assert.equal(planTrip({ landDay: 'sat', midpoint: 'sidney' }).ok, false);
});

test('events never overlap and always run forward, for every combination', () => {
  for (const airport of ['YVR', 'YYJ']) for (const landDay of ['thu', 'fri', 'sat']) for (const landTime of ['00:15', '08:00', '12:30', '17:00', '21:00', '23:45'])
    for (const midpoint of ['none', 'sidney', 'tsawwassen']) for (const route of ['auto', 'direct', 'swartz']) for (const leave of ['sat', 'sun', 'mon'])
      for (const timetable of Object.keys(TIMETABLES)) for (const transport of ['foot', 'car']) for (const ceremony of ['11:00', '15:00', '18:00']) {
        const p = planTrip({ airport, landDay, landTime, midpoint, route, leave, timetable, transport, ceremony });
        if (!p.ok) { assert.ok(p.reason); continue; }
        if (p.buffer < 0) continue; // arriving mid-wedding overlaps by definition
        const tag = JSON.stringify(p.settings);
        for (let i = 1; i < p.events.length; i++) assert.ok(p.events[i].start >= p.events[i - 1].end, `${tag}\n${p.events[i - 1].title} / ${p.events[i].title}`);
        assert.ok(p.costs.total > 0 && Number.isFinite(p.transit), tag);
      }
});

test('normalize rejects junk', () => {
  assert.throws(() => normalize({ airport: 'LAX' }));
  assert.throws(() => normalize({ landTime: '25:00' }));
  assert.throws(() => normalize({ inSail: '<script>' }));
  assert.equal(normalize({ airport: 'YYJ', midpoint: 'tsawwassen' }).midpoint, 'sidney');
});

test('grid covers both airports', () => assert.equal(comparePlans({}).length, 6));
