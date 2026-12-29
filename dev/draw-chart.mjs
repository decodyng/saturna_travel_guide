// Draws the page's backdrop and torn paper edges into public/. Run: node dev/draw-chart.mjs
// Everything here is generated: decorative, not a real chart.
import fs from 'node:fs';
import { LAND } from '../public/map.js';

let seed = 1859;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const f = (n) => n.toFixed(1);
const W = 1600, H = 1000, KX = 2667, KY = 4059, WEST = -123.62, NORTH = 48.925;
const xy = ([lon, lat]) => [(lon - WEST) * KX, (NORTH - lat) * KY];
const EXTRA = {
  prevost: [[-123.41, 48.845], [-123.375, 48.832], [-123.355, 48.815], [-123.375, 48.812], [-123.4, 48.828]],
  portland: [[-123.385, 48.735], [-123.36, 48.735], [-123.355, 48.72], [-123.375, 48.715]],
  moresby: [[-123.33, 48.727], [-123.3, 48.72], [-123.305, 48.705], [-123.33, 48.712]],
  tumbo: [[-123.08, 48.803], [-123.045, 48.797], [-123.05, 48.793], [-123.08, 48.797]],
};

// Roughen a coast by midpoint displacement.
function rough(pts, depth = 5, amp = 0.16) {
  let p = pts.map(xy);
  for (let k = 0; k < depth; k++) {
    p = p.flatMap((a, i) => {
      const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], t = (rnd() - 0.5) * 2 * amp;
      return [a, [(a[0] + b[0]) / 2 - dy * t, (a[1] + b[1]) / 2 + dx * t]];
    });
  }
  return p;
}
const inside = ([x, y], poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const coasts = Object.fromEntries(Object.entries({ ...LAND, ...EXTRA }).map(([k, v]) => [k, rough(v)]));
const all = Object.values(coasts);
const onLand = (p) => all.some((c) => inside(p, c));
const toCoast = ([x, y]) => { let m = 1e9; for (const c of all) for (let i = 0; i < c.length; i += 3) m = Math.min(m, (c[i][0] - x) ** 2 + (c[i][1] - y) ** 2); return Math.sqrt(m); };

const NAMES = [
  ['SALTSPRING ISLAND', -123.535, 48.875, 48, 30, 15], ['SATURNA', -123.165, 48.779, 4, 24, 13], ['GALIANO I.', -123.44, 48.921, 21, 19, 9],
  ['MAYNE I.', -123.3, 48.8425, -4, 17, 5], ['PENDER I.', -123.275, 48.785, 27, 18, 6],
  ['TRINCOMALI CHANNEL', -123.505, 48.914, 31, 15, 8], ['BOUNDARY PASS', -123.15, 48.735, 8, 19, 12], ['SWANSON CHANNEL', -123.36, 48.795, 60, 15, 7],
  ['Active Pass', -123.345, 48.866, -28, 15, 1], ['Tumbo I.', -123.05, 48.808, 6, 14, 1], ['Prevost I.', -123.405, 48.853, 30, 14, 1],
  ['Lyall Hr.', -123.233, 48.80, -12, 14, 1], ['Moresby I.', -123.297, 48.728, 10, 14, 1], ['Portland I.', -123.385, 48.742, 0, 14, 1], ['Plumper Sd.', -123.232, 48.781, 48, 14, 1],
];
const nearName = ([x, y]) => NAMES.some(([t, lon, lat, rot, size, sp]) => {
  const [nx, ny] = xy([lon, lat]), a = (rot * Math.PI) / 180, dx = x - nx, dy = y - ny;
  const u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a), len = t.length * (size * 0.62 + sp);
  return u > -14 && u < len + 10 && v > -size - 4 && v < 14;
});

// Hachured hills: rings of short strokes running downhill.
let hatch = '';
for (const [k, c] of Object.entries(coasts)) {
  if (k === 'mainland') continue;
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  const x0 = Math.max(-20, Math.min(...xs)), x1 = Math.min(W + 20, Math.max(...xs)), y0 = Math.max(-20, Math.min(...ys)), y1 = Math.min(H + 20, Math.max(...ys));
  const hills = [], want = Math.max(1, Math.min(9, Math.round(((x1 - x0) * (y1 - y0)) / 26000)));
  for (let t = 0; t < 600 && hills.length < want; t++) {
    const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
    if (!inside(p, c) || hills.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 88)) continue;
    const d = toCoast(p); if (d < 14) continue;
    hills.push([...p, Math.min(62, d * 0.95), rnd() * Math.PI, 0.5 + rnd() * 0.3]);
  }
  for (const [cx, cy, R, tilt, squash] of hills) for (let r = 7; r < R; r += 8) {
    const n = Math.round(r * 1.15 + 9);
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.13 + (r / R) * 0.22) continue;
      const a = ((i + rnd() * 0.5) / n) * 2 * Math.PI, wob = 1 + 0.12 * Math.sin(a * 3 + tilt * 5), l = 5 + rnd() * 5;
      const at = (q) => { const x = Math.cos(a) * q * wob, y = Math.sin(a) * q * squash * wob; return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]; };
      const p = at(r), q = at(r + l);
      if (inside(q, c)) hatch += `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`;
    }
  }
}

// Soundings: deeper further from shore, crowded near it.
const marks = []; let soundings = '';
for (let t = 0; t < 26000 && marks.length < 620; t++) {
  const p = [rnd() * W, rnd() * H]; if (onLand(p) || nearName(p)) continue;
  const d = toCoast(p); if (d < 11) continue;
  const gap = 21 + d * 0.22; if (marks.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < gap)) continue;
  marks.push(p);
  const deep = Math.max(2, Math.round(3 + d * (0.35 + rnd() * 0.45)));
  soundings += `<text x="${f(p[0])}" y="${f(p[1])}" transform="rotate(-8 ${f(p[0])} ${f(p[1])})">${deep}</text>`;
  if (deep > 38 && rnd() < 0.5) soundings += `<text class="q" x="${f(p[0] + 4)}" y="${f(p[1] + 11)}">${'msr'[Math.floor(rnd() * 3)]}</text>`;
}

let rose = '';
for (let i = 0; i < 180; i++) { const a = (i * Math.PI) / 90, r = i % 5 ? 150 : i % 15 ? 143 : 134; rose += `M${f(1560 + 158 * Math.cos(a))} ${f(-10 + 158 * Math.sin(a))}L${f(1560 + r * Math.cos(a))} ${f(-10 + r * Math.sin(a))}`; }

const line = (p) => 'M' + p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
const names = NAMES.map(([t, lon, lat, rot, size, sp]) => { const [x, y] = xy([lon, lat]); return `<text x="${f(x)}" y="${f(y)}" font-size="${size}" letter-spacing="${sp}" transform="rotate(${rot} ${f(x)} ${f(y)})">${t}</text>`; }).join('');
fs.writeFileSync(new URL('../public/chart.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><style>text{font-family:"Hoefler Text","Iowan Old Style",Georgia,"Times New Roman",serif;font-style:italic;fill:#f3e6cc}.s{font-size:12.5px}.q{font-size:9px}</style><g fill="none" stroke="#f3e6cc" stroke-linejoin="round"><path stroke-width="1.3" d="${all.map(line).join('')}"/><path stroke-width=".75" opacity=".72" d="${hatch}"/><path stroke-width=".9" d="${rose}"/><circle cx="1560" cy="-10" r="158"/></g><g class="s">${soundings}</g><g>${names}</g></svg>`);

// Torn paper: a cream rip with navy inside it. Tiles vertically.
const TH = 1300, STEP = 5, N = TH / STEP;
function rip(slow, fast) {
  const waves = Array.from({ length: 7 }, (_, i) => [i + 1, rnd() * 6.3, slow / (1 + i * 0.55)]);
  return Array.from({ length: N }, (_, i) => waves.reduce((s, [k, ph, a]) => s + a * Math.sin((k * 2 * Math.PI * i) / N + ph), 0) + (rnd() - 0.5) * fast);
}
for (const side of ['left', 'right']) {
  const outer = rip(3.4, 3), thick = rip(1.3, 2.2), X = (x) => f(side === 'left' ? x : 64 - x);
  const o = outer.map((v) => 20 + v), i = o.map((v, k) => v + Math.max(2.5, 8 + thick[k])); o.push(o[0]); i.push(i[0]);
  const path = (xs) => `M${X(64)} 0` + xs.map((x, k) => `L${X(x)} ${k * STEP}`).join('') + `L${X(64)} ${TH}Z`;
  fs.writeFileSync(new URL(`../public/torn-${side}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="${TH}" viewBox="0 0 64 ${TH}"><path fill="#f4e4c1" d="${path(o)}"/><path fill="#272c3f" d="${path(i)}"/></svg>`);
}
