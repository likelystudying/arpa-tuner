// The two drawings: the harp, and the ñandutí lace that fills as you tune.
import { colorOf } from './harp.js';

const f = (n) => n.toFixed(1);
export const HARP = { w: 360, h: 290 };

function geometry(n) {
  const x0 = 44, x1 = 324;
  return Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    const x = x0 + (x1 - x0) * u;
    const top = 30 + 74 * Math.sin(Math.min(1, u * 1.12) * Math.PI * 0.62) - 34 * u ** 3;
    const bottom = 272 - 158 * u ** 1.12;
    return { x, top, bottom };
  });
}

export function harpSVG(strings, cfg) {
  const g = geometry(strings.length);
  const a = g[0], z = g.at(-1);
  const neck = g.map((p) => `L${f(p.x)} ${f(p.top - 6)}`).join('');
  const board = g.map((p) => `L${f(p.x)} ${f(p.bottom + 4)}`).join('');
  const lines = strings.map((s, i) => {
    const p = g[i];
    return `<line class="s ${colorOf(s, cfg) || 'plain'}" data-i="${i}" x1="${f(p.x)}" x2="${f(p.x)}" y1="${f(p.top)}" y2="${f(p.bottom)}"/>`;
  }).join('');
  return `<svg viewBox="0 0 ${HARP.w} ${HARP.h}" aria-hidden="true">
    <path class="wood" d="M22 ${f(a.bottom + 6)}L22 18"/>
    <path class="wood" d="M22 20 ${neck} L${f(z.x + 14)} ${f(z.top - 4)}"/>
    <path class="board" d="M14 ${f(a.bottom + 10)} L${f(a.x)} ${f(a.bottom + 4)}${board} L${f(z.x + 16)} ${f(z.bottom - 6)} L${f(z.x + 20)} ${f(z.bottom + 28)} L60 ${HARP.h - 2} L14 ${HARP.h - 2}Z"/>
    ${lines}
    <g class="mark"><line class="halo"/><line class="now"/><path class="pin" d="M0 0l-11 -17h22z"/></g>
  </svg>`;
}

export function moveMark(svg, n, i) {
  const p = geometry(n)[i];
  for (const l of svg.querySelectorAll('.mark line')) {
    for (const [k, v] of Object.entries({ x1: p.x, x2: p.x, y1: p.top, y2: p.bottom })) l.setAttribute(k, f(v));
  }
  svg.querySelector('.pin').setAttribute('transform', `translate(${f(p.x)} ${f(p.top - 4)})`);
}

// Which string is under a touch.
export function stringAt(svg, n, ev) {
  const b = svg.getBoundingClientRect();
  const k = Math.min(b.width / HARP.w, b.height / HARP.h);
  const x = (ev.clientX - b.left - (b.width - HARP.w * k) / 2) / k;
  return Math.max(0, Math.min(n - 1, Math.round(((x - 44) / 280) * (n - 1))));
}

const THREADS = ['#c4125b', '#e88a00', '#0a8f8a', '#6a2fa0', '#d9302c', '#1769c2', '#3c8f1f'];

export function laceSVG(n, filled) {
  const C = 160, pt = (r, a) => `${f(C + r * Math.cos(a))} ${f(C + r * Math.sin(a))}`;
  const step = (2 * Math.PI) / n;
  let spokes = '', web = '';
  for (let i = 0; i < n; i++) {
    const a = i * step - Math.PI / 2, h = step * 0.42;
    spokes += `<path d="M${pt(20, a)}L${pt(150, a)}"/>`;
    if (!filled[i]) continue;
    const c = THREADS[i % THREADS.length];
    const rungs = [54, 64, 74, 84].map((r) => `M${pt(r, a - h)}L${pt(r + 4, a)}L${pt(r, a + h)}`).join('');
    web += `<g style="color:${c}"><path class="fill" d="M${pt(24, a)}L${pt(48, a - h)}L${pt(48, a + h)}Z"/>
      <path class="thread" d="${rungs}"/>
      <path class="fill" d="M${pt(94, a)}L${pt(118, a - h)}Q${pt(134, a)} ${pt(118, a + h)}Z"/>
      <path class="thread" d="M${pt(122, a - h)}Q${pt(162, a)} ${pt(122, a + h)}"/></g>`;
  }
  return `<svg viewBox="0 0 320 320" aria-hidden="true"><g class="spokes">${spokes}
    <circle cx="160" cy="160" r="20"/><circle cx="160" cy="160" r="50"/><circle cx="160" cy="160" r="90"/><circle cx="160" cy="160" r="150"/></g>${web}</svg>`;
}

// The dial: 50 cents either side of the right note, green in the middle.
const CX = 180, CY = 232, R = 200, SPAN = 48; // SPAN: degrees for 50 cents
const at = (cents, r) => {
  const a = ((cents / 50) * SPAN * Math.PI) / 180;
  return `${f(CX + r * Math.sin(a))} ${f(CY - r * Math.cos(a))}`;
};
const band = (a, b, r1, r2) => {
  const s = a < b ? 1 : 0;
  return `M${at(a, r1)}A${r1} ${r1} 0 0 ${s} ${at(b, r1)}L${at(b, r2)}A${r2} ${r2} 0 0 ${1 - s} ${at(a, r2)}Z`;
};

export function dialSVG(t) {
  let ticks = '', nums = '';
  for (let c = -50; c <= 50; c += 10) {
    ticks += `M${at(c, 184)}L${at(c, 200)}`;
    const [x, y] = at(c, 213).split(' ');
    nums += `<text x="${x}" y="${(+y + 5).toFixed(1)}">${c < 0 ? '−' + -c : c}</text>`;
  }
  return `<svg viewBox="0 0 360 188" aria-hidden="true">
    <path class="track" d="${band(-50, 50, 184, 200)}"/><path class="zone"/><path class="tick" d="${ticks}"/>
    <g class="nums">${nums}</g>
    <g class="reading"><path class="wedge"/><path class="rim"/><path class="needle"/></g>
    <text class="note" x="180" y="148"></text><text class="cents" x="180" y="176"></text>
    <text class="lab" x="64" y="151">${t.heard1}</text><text class="val now-hz" x="64" y="177"></text>
    <text class="lab" x="296" y="151">${t.goal}</text><text class="val goal-hz" x="296" y="177"></text>
  </svg>`;
}

export function setZone(dial, tol) { dial.querySelector('.zone').setAttribute('d', band(-tol, tol, 184, 200)); }

export function moveNeedle(dial, cents) {
  const g = dial.querySelector('.reading');
  g.style.display = cents === null ? 'none' : '';
  if (cents === null) return;
  const c = Math.max(-50, Math.min(50, cents)); // rests at the end when far off
  g.querySelector('.wedge').setAttribute('d', band(0, c, 150, 184));
  g.querySelector('.rim').setAttribute('d', band(0, c, 184, 200));
  g.querySelector('.needle').setAttribute('d', `M${at(c, 148)}L${at(c, 200)}`);
}
