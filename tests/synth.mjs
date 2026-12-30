// Plucked-string stand-in: decaying partials, slight inharmonicity, sharp attack.
export function pluck(freq, secs, rate = 48000, { amp = 0.2, rollOff = 0, B = 0.00003, seed = 1 } = {}) {
  const x = new Float32Array(Math.round(secs * rate));
  const life = Math.max(0.12, 1.4 * (200 / freq) ** 0.7);
  for (let h = 1; h <= 14; h++) {
    const f = freq * h * Math.sqrt(1 + B * h * h);
    if (f > rate / 2.2) break;
    // rollOff imitates a phone microphone that barely hears deep bass.
    const mic = rollOff ? (f / rollOff) ** 2 / (1 + (f / rollOff) ** 2) : 1;
    const a = (amp * mic) / h ** 1.3;
    let ph = h * seed;
    for (let i = 0; i < x.length; i++) {
      const t = i / rate;
      const bend = 1 + 0.004 * Math.exp(-t / 0.03);
      ph += (2 * Math.PI * f * bend) / rate;
      x[i] += a * Math.sin(ph) * Math.exp((-t * h ** 0.6) / life) * Math.min(1, t / 0.002);
    }
  }
  return x;
}
export function noise(x, level) {
  let s = 12345;
  for (let i = 0; i < x.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    x[i] += level * (s / 0x3fffffff - 1);
  }
  return x;
}
export const cents = (f, c) => f * 2 ** (c / 1200);
export function join(...parts) {
  const x = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { x.set(p, o); o += p.length; }
  return x;
}
export function mix(a, b, at = 0) {
  const x = Float32Array.from(a);
  for (let i = 0; i < b.length && i + at < x.length; i++) x[i + at] += b[i];
  return x;
}
