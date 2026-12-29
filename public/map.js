// A hand-simplified chart. Coordinates are lon,lat; shapes are approximate.
const W = 330, H = 440, WEST = -123.68, NORTH = 49.235, SCALE = 625, SQUASH = 0.657;
const xy = ([lon, lat]) => [((lon - WEST) * SQUASH * SCALE).toFixed(1), ((NORTH - lat) * SCALE).toFixed(1)];
const P = {
  YVR: [-123.18, 49.194], TSA: [-123.131, 49.007], SWB: [-123.41, 48.689], YYJ: [-123.43, 48.645],
  SID: [-123.395, 48.65], PST: [-123.202, 48.798],
};
export const LAND = {
  vancouverIsland: [[-123.72, 48.96], [-123.66, 48.88], [-123.61, 48.79], [-123.56, 48.71], [-123.52, 48.60], [-123.475, 48.63], [-123.465, 48.68], [-123.41, 48.694], [-123.39, 48.66], [-123.385, 48.60], [-123.35, 48.52], [-123.72, 48.52]],
  mainland: [[-123.27, 49.3], [-123.25, 49.262], [-123.2, 49.225], [-123.205, 49.15], [-123.17, 49.1], [-123.1, 49.06], [-123.085, 49.03], [-123.09, 48.975], [-123.03, 48.975], [-123.02, 49.03], [-122.86, 49.06], [-122.8, 49.3]],
  galiano: [[-123.6, 49.005], [-123.56, 49.008], [-123.45, 48.945], [-123.36, 48.898], [-123.305, 48.878], [-123.335, 48.872], [-123.38, 48.878], [-123.46, 48.922], [-123.55, 48.97]],
  mayne: [[-123.325, 48.852], [-123.3, 48.86], [-123.26, 48.857], [-123.235, 48.845], [-123.25, 48.831], [-123.29, 48.826], [-123.31, 48.836]],
  pender: [[-123.325, 48.806], [-123.285, 48.8], [-123.235, 48.775], [-123.17, 48.747], [-123.19, 48.735], [-123.24, 48.75], [-123.285, 48.765], [-123.31, 48.782]],
  saturna: [[-123.2, 48.803], [-123.155, 48.8], [-123.1, 48.793], [-123.045, 48.785], [-123.06, 48.773], [-123.12, 48.765], [-123.17, 48.757], [-123.2, 48.768], [-123.19, 48.782]],
  saltSpring: [[-123.58, 48.94], [-123.49, 48.892], [-123.44, 48.855], [-123.405, 48.8], [-123.385, 48.76], [-123.43, 48.742], [-123.475, 48.765], [-123.54, 48.75], [-123.555, 48.8], [-123.57, 48.86]],
};
const LANES = {
  main: [P.TSA, [-123.2, 48.945], [-123.275, 48.878], [-123.305, 48.868], [-123.345, 48.862], [-123.365, 48.83], [-123.352, 48.77], [-123.375, 48.72], P.SWB],
  gulf: [P.TSA, [-123.2, 48.945], [-123.275, 48.878], [-123.305, 48.868], [-123.345, 48.858], [-123.35, 48.825], [-123.3, 48.815], [-123.23, 48.806], P.PST],
  swartz: [P.SWB, [-123.375, 48.72], [-123.348, 48.77], [-123.345, 48.81], [-123.3, 48.815], [-123.23, 48.806], P.PST],
};
const NAMES = [['Mainland', [-123.02, 49.14], 'isle'], ['Galiano', [-123.53, 49.018], 'isle'], ['Mayne', [-123.232, 48.862], 'isle'], ['Pender', [-123.265, 48.735], 'isle'], ['Salt Spring', [-123.545, 48.83], 'isle'], ['Strait of Georgia', [-123.47, 49.09], 'water'], ['Haro Strait', [-123.29, 48.66], 'water']];
const d = (pts) => 'M' + pts.map((p) => xy(p).join(' ')).join('L');
const text = (label, at, cls, dx = 0, dy = 0, anchor = 'start') => { const [x, y] = xy(at); return `<text class="${cls}" x="${+x + dx}" y="${+y + dy}" text-anchor="${anchor}">${label}</text>`; };

export function drawMap(svg, plan) {
  const on = [], stays = new Set(plan.nights.map((n) => n.place));
  for (const e of plan.events) if (e.type === 'ferry') {
    const pair = [e.from, e.to].sort().join();
    const key = pair === 'Swartz Bay,Tsawwassen' ? 'main' : pair === 'Saturna,Tsawwassen' ? 'gulf' : 'swartz';
    if (!on.includes(key)) on.push(key);
  }
  const yvr = plan.settings.airport === 'YVR';
  const drives = yvr ? [[P.YVR, [-123.1, 49.13], [-123.075, 49.04], P.TSA]] : [[P.YYJ, [-123.415, 48.665], P.SWB]];
  if (stays.has('Sidney') && yvr) drives.push([P.SWB, P.SID]);
  const land = Object.values(LAND).map((p) => d(p) + 'Z');
  const port = (k, stay) => { const [x, y] = xy(P[k]); return `<circle class="port${stay ? ' stay' : ''}" cx="${x}" cy="${y}" r="4.5"/>`; };
  const title = svg.querySelector('title').outerHTML;
  svg.innerHTML = `${title}<g>${land.map((p) => `<path class="shoal" d="${p}"/>`).join('')}${land.map((p) => `<path class="land" d="${p}"/>`).join('')}</g>
    ${Object.values(LANES).map((l) => `<path class="lane" d="${d(l)}"/>`).join('')}
    ${NAMES.map(([n, at, c]) => text(n, at, c)).join('')}
    ${on.map((k) => `<path class="on" d="${d(LANES[k])}"/>`).join('')}
    ${drives.map((p) => `<path class="on drive" d="${d(p)}"/>`).join('')}
    ${port('TSA', stays.has('Tsawwassen'))}${port('SWB')}${port('PST', stays.has('Saturna'))}${port(yvr ? 'YVR' : 'YYJ')}${stays.has('Sidney') ? port('SID', true) : ''}
    ${text('Tsawwassen', P.TSA, 'port-name', -8, 4, 'end')}${text('Swartz Bay', P.SWB, 'port-name', -8, -4, 'end')}${text('Saturna', P.PST, 'port-name', 10, 15)}
    ${yvr ? text('YVR', P.YVR, 'port-name', -8, 4, 'end') : text('YYJ', P.YYJ, 'port-name', -8, 5, 'end')}${stays.has('Sidney') ? text('Sidney', P.SID, 'port-name', 8, 5) : ''}`;
}
