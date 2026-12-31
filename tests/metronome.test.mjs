import test from 'node:test';
import assert from 'node:assert/strict';
import { Metronome, Tapper } from '../js/metronome.js';

const fake = () => ({ currentTime: 0 });
function setup(o = {}) {
  let hidden = false;
  const m = new Metronome(() => hidden), ctx = fake(), log = [];
  Object.assign(m, o);
  m.click = (t, b) => log.push([t, b]);
  m.start(ctx); clearInterval(m.timer);
  const run = (secs, step) => { for (const end = ctx.currentTime + secs; ctx.currentTime < end;) { ctx.currentTime += step(); m.tick(); } };
  return { m, ctx, log, run, hide: (v) => { hidden = v; } };
}
const gaps = (log) => log.slice(1).map((x, i) => x[0] - log[i][0]);

test('beats are evenly spaced even with uneven timers', () => {
  const { log, run } = setup({ bpm: 97, beats: 4 });
  run(60, () => 0.02 + Math.random() * 0.07);
  assert.ok(gaps(log).every((g) => Math.abs(g - 60 / 97) < 1e-6));
  assert.deepEqual(log.slice(0, 6).map((x) => x[1]), [0, 1, 2, 3, 0, 1]);
});
test('stays steady in a hidden tab with one-second timers', () => {
  const { log, run, hide } = setup({ bpm: 180 });
  run(2, () => 0.025); hide(true); run(20, () => (1.05));
  // the switch itself queues further ahead at once in the app
  assert.ok(gaps(log).slice(8).every((g) => Math.abs(g - 1 / 3) < 1e-6));
});
test('after a long pause it does not rush', () => {
  const { log, run, ctx } = setup({ bpm: 120 });
  run(2, () => 0.025); const n = log.length; ctx.currentTime += 60; run(1, () => 0.025);
  assert.ok(log.length - n <= 4);
});
test('changing the count starts again from one', () => {
  const { m, log, run } = setup({ bpm: 120, beats: 4 });
  run(1.2, () => 0.025); m.setBeats(3); const n = log.length; run(2.5, () => 0.025);
  assert.deepEqual(log.slice(n, n + 4).map((x) => x[1]), [0, 1, 2, 0]);
});
test('tapping sets the speed', () => {
  const t = new Tapper();
  assert.equal(t.tap(0), null);
  assert.equal(t.tap(500), 120);
  assert.equal(t.tap(1020), 118);
  assert.equal(t.tap(9000), null); // long gap: new count
  assert.equal(t.tap(9050), 220);
});
