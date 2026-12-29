// A stand-in for the Messages API that replays scripted turns as real SSE.
import http from 'node:http';

export function fakeAnthropic(script) {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const body = JSON.parse(raw); seen.push(body);
    const turn = typeof script === 'function' ? script(body, seen.length) : script[seen.length - 1];
    if (turn.status) { res.writeHead(turn.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'x', message: 'x' } })); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    turn.content.forEach((b, index) => {
      if (b.type === 'text') {
        send('content_block_start', { index, content_block: { type: 'text', text: '' } });
        for (const w of b.text.match(/\S+\s*/g)) send('content_block_delta', { index, delta: { type: 'text_delta', text: w } });
      } else {
        send('content_block_start', { index, content_block: { ...b, input: {} } });
        send('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } });
      }
      send('content_block_stop', { index });
    });
    send('message_delta', { delta: { stop_reason: turn.stop, stop_sequence: null }, usage: { output_tokens: 9 } });
    send('message_stop', {}); res.end();
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, seen, url: `http://127.0.0.1:${server.address().port}` })));
}

const best = { airport: 'YYJ', landDay: 'fri', landTime: '17:00', midpoint: 'sidney', leave: 'sun' };
export const demo = [
  { stop: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'compute_plans', input: { plans: [best, { ...best, airport: 'YVR' }, { ...best, landTime: 'noon' }] } }] },
  { stop: 'tool_use', content: [{ type: 'tool_use', id: 't2', name: 'show_plan', input: { label: 'Victoria, sleep in Sidney', settings: best } }] },
  { stop: 'end_turn', content: [{ type: 'text', text: '**Fly into Victoria on Friday and sleep in Sidney.** You get a full night, then the 10:30 am boat.\n\n- Reach Saturna Sat 1:03 pm\n- [Timetable](https://www.bcferries.com/x)\n\nWhere are you flying from?' }] },
];

if (process.argv[1] === import.meta.filename) {
  const f = await fakeAnthropic((_b, n) => demo[(n - 1) % 3]);
  process.env.ANTHROPIC_API_KEY = 'fake'; process.env.ANTHROPIC_BASE_URL = f.url; process.env.PORT ||= '8788';
  await import('../server.js');
}
