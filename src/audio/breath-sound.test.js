import assert from "node:assert/strict";
import test from "node:test";
import { SUB_PEAK_GAIN, breathFilterHz, createBreathEnvelope } from "./breath-sound.js";

test("inhale filter rises from 900 to 1400 and exhale stays lower", () => {
  assert.equal(breathFilterHz("inhale", 0), 900);
  assert.equal(breathFilterHz("inhale", 1), 1400);
  assert.equal(breathFilterHz("exhale", 0), 450);
  assert.equal(breathFilterHz("exhale", 1), 800);
  assert.equal(breathFilterHz("hold", 1), 800);
});

test("gain is silent on holds and at a turn, and swells while the lungs move", () => {
  const env = createBreathEnvelope();
  const hold = env.step({ expansion: 0.8, phase: "hold", timeMs: 0, enabled: true });
  assert.equal(hold.gain, 0);
  assert.equal(hold.subGain, 0);

  const moving = createBreathEnvelope();
  moving.step({ expansion: 0, phase: "inhale", timeMs: 0, enabled: true });
  const mid = moving.step({ expansion: 0.5, phase: "inhale", timeMs: 500, enabled: true });
  assert.ok(mid.gain > 0.05);
  assert.ok(mid.gain <= 0.12);
  assert.ok(mid.frequency > 900 && mid.frequency < 1400);
  assert.ok(mid.subGain <= SUB_PEAK_GAIN);

  const turn = moving.step({ expansion: 0.5, phase: "inhale", timeMs: 1000, enabled: true });
  assert.equal(turn.gain, 0);
  assert.equal(turn.speed, 0);
});

test("exhale uses the lower band and stop silences the envelope", () => {
  const env = createBreathEnvelope();
  env.step({ expansion: 0.2, phase: "exhale", timeMs: 0, enabled: true });
  const out = env.step({ expansion: 0.8, phase: "exhale", timeMs: 400, enabled: true });
  assert.ok(out.frequency >= 450 && out.frequency <= 800);
  assert.ok(out.gain > 0);
  const stopped = env.silence();
  assert.equal(stopped.gain, 0);
  const after = env.step({ expansion: 0, phase: "exhale", timeMs: 800, enabled: true });
  assert.equal(after.gain, 0);
  env.resume();
  env.step({ expansion: 0, phase: "exhale", timeMs: 900, enabled: true });
  const again = env.step({ expansion: 0.4, phase: "exhale", timeMs: 1200, enabled: true });
  assert.ok(again.gain > 0);
});
