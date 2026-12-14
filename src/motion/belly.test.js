import assert from "node:assert/strict";
import test from "node:test";
import { BELLY_BAND, bellyBreathTotal, bellySampleCounts, calmStartBpm, createBellyDetector, followPace } from "./belly.js";

function series(seconds, fn, dt = 0.05) {
  const out = [];
  for (let t = 0; t <= seconds + 1e-9; t += dt) out.push([Number(t.toFixed(4)), fn(t)]);
  return out;
}

function run(samples) {
  const detector = createBellyDetector();
  let last = null;
  for (const [t, z] of samples) last = detector.feed(t, z);
  return last;
}

function stillThen(seconds, fn) {
  const still = series(2.2, () => 9.81);
  const live = series(seconds, (t) => fn(t)).map(([t, z]) => [t + 2.2, z]);
  return still.concat(live);
}

test("the belly band sits between a slow drift and a fast wobble", () => {
  assert.equal(BELLY_BAND.lowHz, 0.05);
  assert.equal(BELLY_BAND.highHz, 0.7);
});

test("a still phone produces no breaths", () => {
  const last = run(series(12, (t) => 9.81 + 0.001 * Math.sin(t)));
  assert.equal(last.calibrated, true);
  assert.equal(last.breaths, 0);
  assert.equal(last.bpm, null);
});

test("a slow belly rise is counted, and a faster one is counted more often", () => {
  const slow = run(stillThen(28, (t) => 9.81 + 0.4 * Math.sin(2 * Math.PI * 0.12 * t)));
  const fast = run(stillThen(16, (t) => 9.81 + 0.4 * Math.sin(2 * Math.PI * 0.45 * t)));
  assert.ok(slow.breaths >= 2, `slow breaths ${slow.breaths}`);
  assert.ok(slow.bpm > 5 && slow.bpm < 11, `slow bpm ${slow.bpm}`);
  assert.ok(fast.breaths > slow.breaths, `fast ${fast.breaths} slow ${slow.breaths}`);
  assert.ok(fast.bpm > 18 && fast.bpm < 36, `fast bpm ${fast.bpm}`);
});

test("high-frequency noise does not invent extra breaths", () => {
  const slow = run(stillThen(24, (t) => 9.81 + 0.4 * Math.sin(2 * Math.PI * 0.12 * t)));
  const noisy = run(
    stillThen(24, (t) => 9.81 + 0.4 * Math.sin(2 * Math.PI * 0.12 * t) + 0.4 * Math.sin(2 * Math.PI * 8 * t)),
  );
  assert.ok(noisy.breaths >= 2, `noisy breaths ${noisy.breaths}`);
  assert.ok(Math.abs(noisy.breaths - slow.breaths) <= 2, `noisy ${noisy.breaths} slow ${slow.breaths}`);
});

test("a belly summary counts each sensor breath once", () => {
  assert.equal(bellyBreathTotal(5), 5);
  assert.equal(bellyBreathTotal(5), 5);
  assert.ok(bellyBreathTotal(5) < 5 + 5);
  assert.equal(bellyBreathTotal(0), 0);
  assert.equal(bellySampleCounts({ live: true, resting: false }), true);
  assert.equal(bellySampleCounts({ live: true, resting: true }), false);
  assert.equal(bellySampleCounts({ live: false, resting: false }), false);
});

test("headset calm starts from the heard pace", () => {
  assert.equal(calmStartBpm("headset", { bellyBpm: 6, heardBpm: 18 }), 18);
  assert.equal(calmStartBpm("belly", { bellyBpm: 11, heardBpm: 18 }), 11);
  assert.equal(calmStartBpm("headset", { bellyBpm: 6 }), 10);
});

test("the guide slows toward six breaths a minute", () => {
  assert.equal(followPace(12, 0), 12);
  assert.equal(followPace(12, 5), 10);
  assert.equal(followPace(12, 30), 6);
  assert.equal(followPace(4, 0), 6);
});
