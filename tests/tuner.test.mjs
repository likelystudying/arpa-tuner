import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStrings, cleanConfig, locate, nearestLow, DEFAULTS } from '../js/harp.js';
import { Listener, windowFor } from '../js/listener.js';
import { pitchAny } from '../js/pitch.js';
import { pluck, noise, cents, join, mix } from './synth.mjs';

const R = 48000;
const HARP = { key: 'F', n: 36, low: 'F1', red: 'C', blue: 'F', a4: 440, voice: 0 };
const silence = (s) => new Float32Array(s * R);
// Plays audio through a Listener the way the app does, every 40 ms.
function run(audio, freq, l = new Listener(freq)) {
  const out = [], N = windowFor(freq);
  for (let end = N; end <= audio.length; end += 0.04 * R) {
    const w = audio.subarray(end - N, end);
    const r = l.feed(w, audio.subarray(Math.max(0, end - 8192), end), R, end / R);
    if (r) out.push({ ...r, t: end / R });
    if (r?.state === 'done') break;
  }
  return out;
}
const play = (f, o = {}) => noise(join(silence(0.4), pluck(f, 2, R, { rollOff: 120, ...o })), 0.0006);
const all = buildStrings({ ...HARP, n: 40 });

test('string notes', () => {
  const s = buildStrings(HARP);
  assert.equal(s.length, 36);
  assert.equal(s[0].letter + s[0].octave, 'F1');
  assert.equal(s[35].letter + s[35].octave, 'F6');
  assert.equal(s[3].acc, -1); // B flat in F major
  assert.equal(Math.round(buildStrings({ ...HARP, key: 'C', low: 'A4' })[0].freq), 440);
});

test('default harp', () => {
  const s = buildStrings(DEFAULTS);
  assert.equal(s.length, 38);
  assert.equal(s[0].letter + s[0].octave, 'A1');
  assert.equal(s[0].freq, 55.25); // 442 / 8
  assert.equal(s[37].letter + s[37].octave, 'C7');
});

test('every string reads the right offset within 1.5 cents', () => {
  let worst = 0;
  for (const s of all) for (const off of [-120, -30, -8, 0, 8, 30, 120]) {
    const r = run(play(cents(s.freq, off), { B: 0 }), s.freq);
    assert.ok(r.length, `heard ${s.letter}${s.octave} at ${off}`);
    const err = Math.abs(r.at(-1).cents - off);
    worst = Math.max(worst, err);
    assert.ok(err < 1.5, `${s.letter}${s.octave} ${off}: error ${err.toFixed(2)}`);
  }
  console.log('worst error, cents:', worst.toFixed(2));
});

test('every string finishes when in tune, and never when 12 cents off', () => {
  for (const s of all) {
    assert.equal(run(play(s.freq), s.freq).at(-1)?.state, 'done', s.letter + s.octave);
    for (const off of [-12, 12]) {
      const r = run(play(cents(s.freq, off)), s.freq);
      assert.ok(!r.some((x) => x.state === 'done'), `${s.letter}${s.octave} ${off}`);
    }
  }
});

test('an octave away is never accepted', () => {
  for (const s of all) for (const m of [0.5, 2, 3]) {
    if (s.freq * m > 3500) continue;
    const r = run(play(s.freq * m, { rollOff: 60 }), s.freq);
    assert.ok(!r.some((x) => ['good', 'done'].includes(x.state)), `${s.letter}${s.octave} x${m}`);
  }
});

test('previous string still ringing is not judged as the next one', () => {
  for (let i = 0; i < all.length - 1; i++) {
    const l = new Listener(all[i + 1].freq);
    const ringing = noise(pluck(all[i].freq, 3, R, { rollOff: 120 }).subarray(R * 0.6), 0.0006);
    assert.equal(run(ringing, all[i + 1].freq, l).length, 0, `string ${i + 2}`);
  }
});

test('works while the neighbour rings quietly', () => {
  let ok = 0;
  for (let i = 1; i < all.length; i++) {
    const a = play(all[i].freq);
    const b = pluck(all[i - 1].freq, 2.4, R, { amp: 0.02, rollOff: 120, seed: 2 });
    if (run(mix(a, b), all[i].freq).at(-1)?.state === 'done') ok++;
  }
  assert.ok(ok >= all.length - 3, `${ok} of ${all.length - 1}`);
});

test('silence and hiss say nothing', () => {
  for (const s of [all[0], all[15], all[35]]) {
    assert.equal(run(noise(silence(3), 0.004), s.freq).length, 0);
  }
});

test('setup finds the longest string', () => {
  for (const s of all.slice(0, 12)) {
    const f = pitchAny(play(cents(s.freq, 20)).subarray(R * 0.7, R * 0.7 + 8192), R);
    assert.equal(nearestLow(f, 'F', 440), s.letter + s.octave);
  }
});

test('locator and config', () => {
  const s = buildStrings(HARP);
  assert.deepEqual(locate(s, 0, HARP), { kind: 'is', color: 'blue' });
  assert.deepEqual(locate(s, 6, HARP), { kind: 'after', color: 'red', k: 2 });
  assert.deepEqual(cleanConfig({ n: '999', key: 'x', low: 'Z9', a4: 'q' }), { ...DEFAULTS, n: 47 });
});
