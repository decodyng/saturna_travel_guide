import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fakeAnthropic, demo } from '../dev/fake-anthropic.js';

let turns = [], n = 0;
const fake = await fakeAnthropic(() => turns[n++]);
process.env.WEDDING_SITE_URL = 'https://example.com/qa'; process.env.WEDDING_NAMES = 'A & B';
process.env.NODE_ENV = 'test'; process.env.ANTHROPIC_API_KEY = 'fake'; process.env.ANTHROPIC_BASE_URL = fake.url;
const { server } = await import('../server.js');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); server.closeAllConnections(); fake.server.close(); fake.server.closeAllConnections(); });

const run = (t) => { turns = t; n = 0; fake.seen.length = 0; };
const post = (path, data, ip = '1.1.1.1') => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: JSON.stringify(data) });
const events = (text) => text.trim().split('\n\n').map((c) => ({ type: c.match(/^event: (.+)$/m)[1], ...JSON.parse(c.match(/^data: (.+)$/m)[1]) }));
const hello = { history: [{ role: 'user', text: 'Help' }], settings: {}, origin: 'Chicago' };

test('chat runs tools, offers a plan, and streams the answer', async () => {
  run(demo);
  const got = events(await (await post('/api/chat', hello)).text());
  assert.equal(got.find((e) => e.type === 'plan').settings.midpoint, 'sidney');
  assert.match(got.filter((e) => e.type === 'text').map((e) => e.text).join(''), /Fly into Victoria on Friday/);
  assert.equal(got.at(-1).type, 'done');
  const first = fake.seen[0];
  assert.match(first.messages[0].content, /Chicago/);
  assert.ok(!JSON.stringify(first.system).includes('Chicago'), 'guest details stay out of the cached prompt');
  const results = JSON.parse(fake.seen[1].messages.at(-1).content[0].content);
  assert.equal(results[0].possible, true);
  assert.equal(results[2].possible, false, 'a bad time is reported back, not thrown');
});

test('refusals and API failures become readable errors', async () => {
  run([{ stop: 'refusal', content: [] }]);
  assert.match(events(await (await post('/api/chat', hello)).text()).at(-1).text, /declined/);
  run([{ status: 401 }]);
  assert.match(events(await (await post('/api/chat', hello)).text()).at(-1).text, /API key/);
});

test('fares are cleaned and cached', async () => {
  run([{ stop: 'tool_use', content: [{ type: 'tool_use', id: 'f', name: 'report_fares', input: { YVR: { low: 380, high: 300, note: 'Kayak', url: 'javascript:alert(1)' }, YYJ: { low: null, high: null, note: '', url: null } } }] }, { stop: 'end_turn', content: [{ type: 'text', text: 'ok' }] }]);
  const a = await (await post('/api/flights', { origin: 'Chicago' })).json();
  assert.deepEqual(a.fares, { YVR: { low: 300, high: 380, note: 'Kayak', url: null }, YYJ: null });
  await post('/api/flights', { origin: 'chicago' });
  assert.equal(fake.seen.length, 2, 'second lookup came from cache');
});

test('bad input is refused before it costs anything', async () => {
  run([]);
  assert.equal((await post('/api/chat', { history: [] })).status, 400);
  assert.equal((await post('/api/chat', { history: [{ role: 'system', text: 'x' }] })).status, 400);
  assert.equal((await post('/api/flights', { origin: '<b>' })).status, 400);
  assert.equal((await fetch(base + '/../server.js')).status, 404);
  assert.equal((await fetch(base + '/saturna_guide/')).status, 200);
  assert.equal(fake.seen.length, 0);
});

test('the wedding link comes from settings, not the code', async () => {
  assert.deepEqual(await (await fetch(base + '/api/status')).json(), { chat: true, site: { url: 'https://example.com/qa', names: 'A & B' } });
});

test('one visitor cannot flood the chat', async () => {
  run(Array(20).fill({ stop: 'end_turn', content: [{ type: 'text', text: 'hi' }] }));
  const codes = [];
  for (let i = 0; i < 16; i++) { const r = await post('/api/chat', hello, '9.9.9.9'); codes.push(r.status); await r.text(); }
  assert.deepEqual([codes[14], codes[15]], [200, 429]);
});
