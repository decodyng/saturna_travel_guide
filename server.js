import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { makeClaude, ClaudeProblem } from './claude.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 8787);
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT || 200); // Claude requests per UTC day, all visitors
const CACHE_FILE = process.env.FARE_CACHE || '';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const CSP = "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// Kept out of the code because the repo is public. Shown as a link in the page's menu.
const SITE = /^https:\/\//.test(process.env.WEDDING_SITE_URL ?? '') ? { url: process.env.WEDDING_SITE_URL, names: process.env.WEDDING_NAMES || 'Wedding site' } : null;

const claude = makeClaude();
const files = new Map();
for (const f of await fs.readdir(ROOT)) if (TYPES[path.extname(f)]) files.set(`/${f}`, f);

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

// --- Spending guards: 15 requests per 10 minutes per visitor, plus a daily cap ---
const visitors = new Map();
let day = '', used = 0;
function spend(req) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; visitors.clear(); }
  if (used >= DAILY_LIMIT) throw new HttpError(429, 'The chat has reached its limit for today. The planner still works.');
  const who = req.headers['x-real-ip'] || req.socket.remoteAddress;
  const now = Date.now();
  const recent = (visitors.get(who) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 15) throw new HttpError(429, 'That is a lot of questions at once. Try again in a few minutes.');
  visitors.set(who, [...recent, now]);
  used++;
}

async function body(req) {
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Send JSON');
  let size = 0; const parts = [];
  for await (const c of req) { size += c.length; if (size > 64_000) throw new HttpError(413, 'Too large'); parts.push(c); }
  try { return JSON.parse(Buffer.concat(parts).toString()); } catch { throw new HttpError(400, 'Bad JSON'); }
}

const json = (res, status, data) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };

function explain(err) {
  if (err instanceof ClaudeProblem || err instanceof HttpError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return 'The chat\'s API key is not working. Let Cody know.';
  if (err instanceof Anthropic.RateLimitError) return 'Claude is busy. Try again in a minute.';
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach Claude. Try again in a minute.';
  return 'Something went wrong with that answer. Try again.';
}

export function readHistory(input) {
  if (!Array.isArray(input) || !input.length) throw new HttpError(400, 'No message');
  let h = input.slice(-17).map((m) => {
    if ((m?.role !== 'user' && m?.role !== 'assistant') || typeof m.text !== 'string' || !m.text.trim()) throw new HttpError(400, 'Bad message');
    return { role: m.role, text: m.text.slice(0, m.role === 'user' ? 2000 : 6000) };
  });
  while (h.length && h[0].role !== 'user') h = h.slice(1);
  if (h.at(-1)?.role !== 'user') throw new HttpError(400, 'The last message must be yours');
  return h;
}

async function chat(req, res) {
  if (!claude) throw new HttpError(503, 'The chat is not switched on yet. The planner still works.');
  const input = await body(req);
  const history = readHistory(input.history);
  spend(req);
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  const send = (event, data) => { if (!res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  try {
    await claude.chat({ history, settings: input.settings, origin: String(input.origin ?? '').slice(0, 40), send, signal: abort.signal });
    send('done', {});
  } catch (err) {
    if (!abort.signal.aborted) { console.error('chat:', err.status ?? '', err.message); send('error', { text: explain(err) }); }
  }
  res.end();
}

const WEEK = 7 * 864e5;
let fares = {};
if (CACHE_FILE) try { fares = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8')); } catch { /* first run */ }
const pending = new Map();
async function flights(req, res) {
  const origin = String((await body(req)).origin ?? '').trim();
  if (!/^[\p{L} .,'()-]{3,40}$/u.test(origin)) throw new HttpError(400, 'Enter a city or airport code');
  const key = origin.toLowerCase();
  const hit = fares[key];
  if (hit && Date.now() - hit.at < WEEK) return json(res, 200, hit);
  if (!claude) throw new HttpError(503, 'Fare lookup is not switched on yet. Use the flight search links.');
  if (!pending.has(key)) {
    spend(req);
    pending.set(key, claude.flights(origin).then((f) => (fares[key] = { fares: f, at: Date.now() })).finally(() => pending.delete(key)));
  }
  let out;
  try { out = await pending.get(key); } catch (err) { console.error('flights:', err.status ?? '', err.message); throw new HttpError(502, explain(err)); }
  if (CACHE_FILE) await fs.writeFile(CACHE_FILE, JSON.stringify(fares)).catch((e) => console.error('fare cache:', e.message));
  json(res, 200, out);
}

export const server = http.createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
  res.setHeader('content-security-policy', CSP);
  try {
    // Accept the public prefix too, so local URLs match production.
    const url = new URL(req.url, 'http://x').pathname.replace(/^\/saturna_guide(?=\/|$)/, '') || '/';
    if (req.method === 'POST' && url === '/api/chat') return await chat(req, res);
    if (req.method === 'POST' && url === '/api/flights') return await flights(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Not allowed');
    if (url === '/api/status') return json(res, 200, { chat: Boolean(claude), site: SITE });
    const file = files.get(url === '/' ? '/index.html' : url);
    if (!file) throw new HttpError(404, 'Not found');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : await fs.readFile(path.join(ROOT, file)));
  } catch (err) {
    if (!(err instanceof HttpError)) console.error(err);
    if (!res.headersSent) json(res, err.status ?? 500, { error: err instanceof HttpError ? err.message : 'Something went wrong' });
    else res.end();
  }
});
if (process.env.NODE_ENV !== 'test') server.listen(PORT, '127.0.0.1', () => console.log(`Saturna guide on http://localhost:${PORT}/saturna_guide/ (chat ${claude ? 'on' : 'off'})`));
