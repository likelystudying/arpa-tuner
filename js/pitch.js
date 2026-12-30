// Pitch detection. The app always knows which string it expects, so it only
// looks near that note. This avoids the octave errors of a general tuner.

// Similarity (-1..1) between the signal and itself shifted by `lag` samples.
function similarity(x, lag) {
  let r = 0, m = 0;
  for (let i = 0, n = x.length - lag; i < n; i++) {
    const a = x[i], b = x[i + lag];
    r += a * b;
    m += a * a + b * b;
  }
  return m > 0 ? (2 * r) / m : 0;
}

function peakNear(x, from, to) {
  let best = -1, at = -1;
  const v = [];
  for (let l = from; l <= to; l++) {
    const s = similarity(x, l);
    v.push(s);
    if (s > best) { best = s; at = l; }
  }
  const k = at - from;
  if (k <= 0 || k >= v.length - 1) return null; // no real peak inside the range
  const [a, b, c] = [v[k - 1], v[k], v[k + 1]];
  const d = a - 2 * b + c;
  return { lag: at + (d ? (0.5 * (a - c)) / d : 0), clarity: b };
}

export const RANGE = 350; // cents either side of the wanted note

// Pitch close to `target` Hz, or null.
export function pitchNear(x, rate, target) {
  const T = rate / target;
  const w = 2 ** (RANGE / 1200);
  const p = peakNear(x, Math.max(2, Math.floor(T / w) - 1), Math.ceil(T * w) + 1);
  if (!p || p.clarity < 0.8) return null;
  // A note 2 or 3 times higher also repeats at this lag. Reject it.
  for (const d of [2, 3]) {
    if (similarity(x, Math.round(p.lag / d)) > 0.93 * p.clarity && p.lag / d > 6) return null;
  }
  // Measure across more and more periods for sub-cent precision.
  let period = p.lag;
  for (let k = 2; k * period < x.length / 2; k *= 2) {
    const c = Math.round(k * period);
    const q = peakNear(x, c - 3, c + 3);
    if (!q || q.clarity < 0.7) break;
    period = q.lag / k;
  }
  const freq = rate / period;
  return { freq, cents: 1200 * Math.log2(freq / target), clarity: p.clarity };
}

// Pitch anywhere on a harp, for setup and for noticing a wrong string.
export function pitchAny(x, rate, min = 30, max = 4000) {
  const hi = Math.min(Math.ceil(rate / min), x.length >> 1);
  const v = new Float32Array(hi + 1);
  let i = 1, top = 0;
  for (let l = 1; l <= hi; l++) v[l] = similarity(x, l);
  while (i < hi && v[i] > 0) i++; // leave the peak at zero shift
  const peaks = [];
  for (i = Math.max(i, Math.floor(rate / max)); i < hi; i++) {
    if (v[i] > 0.5 && v[i] >= v[i - 1] && v[i] > v[i + 1]) {
      peaks.push(i);
      if (v[i] > top) top = v[i];
    }
  }
  if (top < 0.85) return null;
  const first = peaks.find((l) => v[l] > 0.92 * top);
  const near = pitchNear(x, rate, rate / first);
  return near ? near.freq : rate / first;
}

export function rms(x, from = 0) {
  let s = 0;
  for (let i = from; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / (x.length - from));
}
