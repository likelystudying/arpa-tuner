// The harp: which note each string should have, and how to describe it.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
// Major keys by number of sharps (+) or flats (-).
export const KEYS = { C: 0, G: 1, D: 2, A: 3, F: -1, Bb: -2, Eb: -3, Ab: -4 };

export const DEFAULTS = { key: 'F', n: 36, low: 'F1', red: 'C', blue: 'F', a4: 440, voice: 0 };
export const LIMITS = { n: [20, 47], a4: [430, 450], octave: [1, 4] };

export function accidental(letter, key) {
  const k = KEYS[key];
  if (k > 0 && SHARPS.slice(0, k).includes(letter)) return 1;
  if (k < 0 && FLATS.slice(0, -k).includes(letter)) return -1;
  return 0;
}

export function buildStrings({ key, n, low, a4 }) {
  let li = LETTERS.indexOf(low[0]);
  let octave = Number(low.slice(1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const letter = LETTERS[li];
    const acc = accidental(letter, key);
    const midi = 12 * (octave + 1) + PC[letter] + acc;
    out.push({ letter, acc, octave, midi, freq: a4 * 2 ** ((midi - 69) / 12) });
    if (++li === 7) { li = 0; octave++; }
  }
  return out;
}

// Nearest possible "longest string" to a pitch that was heard.
export function nearestLow(freq, key, a4) {
  let best = null;
  for (let o = LIMITS.octave[0]; o <= LIMITS.octave[1]; o++) {
    for (const s of buildStrings({ key, n: 7, low: `C${o}`, a4 })) {
      const off = Math.abs(1200 * Math.log2(freq / s.freq));
      if (!best || off < best.off) best = { off, low: s.letter + s.octave };
    }
  }
  return best.low;
}

export function colorOf(s, cfg) {
  if (s.letter === cfg.red) return 'red';
  if (s.letter === cfg.blue) return 'blue';
  return null;
}

// Where a string sits relative to the closest coloured string.
export function locate(strings, i, cfg) {
  const c = colorOf(strings[i], cfg);
  if (c) return { kind: 'is', color: c };
  for (let k = 1; i - k >= 0; k++) {
    const p = colorOf(strings[i - k], cfg);
    if (p) return { kind: 'after', color: p, k };
  }
  for (let k = 1; i + k < strings.length; k++) {
    const p = colorOf(strings[i + k], cfg);
    if (p) return { kind: 'before', color: p, k };
  }
  return { kind: 'none' };
}

const clamp = (v, [a, b]) => Math.min(b, Math.max(a, v));

export function cleanConfig(raw) {
  const c = { ...DEFAULTS };
  if (raw.key in KEYS) c.key = raw.key;
  if (Number.isFinite(+raw.n) && raw.n) c.n = clamp(Math.round(+raw.n), LIMITS.n);
  if (/^[A-G][1-4]$/.test(raw.low || '')) c.low = raw.low;
  for (const col of ['red', 'blue']) {
    if (LETTERS.includes(raw[col]) || raw[col] === '-') c[col] = raw[col];
  }
  if (Number.isFinite(+raw.a4) && raw.a4) c.a4 = clamp(Math.round(+raw.a4), LIMITS.a4);
  c.voice = +raw.voice ? 1 : 0;
  return c;
}
