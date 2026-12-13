import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BREATH,
  bandEnergy,
  bandEnergyFromDecibels,
  breathsPerMinute,
  createBreathEngine,
  createTapPace,
} from "./breath-engine.js";

const SAMPLE_RATE = 48000;
const FFT = BREATH.fftSize;
const DT = 10;

function simulate(engine, totalMs, energyAt) {
  let last = null;
  for (let t = 0; t <= totalMs; t += DT) last = engine.push(t, energyAt(t));
  return last;
}

function pulse(start, duration, level, baseline = 0.02) {
  return (t) => (t >= start && t < start + duration ? level : baseline);
}

function tone(bin, mag, length = FFT / 2) {
  const bins = new Float32Array(length);
  if (bin >= 0 && bin < bins.length) bins[bin] = mag;
  return bins;
}

test("breath band is broadband turbulent airflow, 350–2800 Hz at fftSize 2048", () => {
  assert.equal(BREATH.fftSize, 2048);
  assert.equal(BREATH.bandMinHz, 350);
  assert.equal(BREATH.bandMaxHz, 2800);
  assert.equal(BREATH.attackMs, 100);
  assert.equal(BREATH.releaseMs, 320);
  assert.equal(BREATH.clickMaxMs, 150);
  assert.equal(BREATH.minBreathMs, 350);
});

test("band energy hears 400–2800 Hz airflow and ignores rumble and hiss", () => {
  const mid = tone(Math.round(1800 / (SAMPLE_RATE / FFT)), 1);
  const low = tone(Math.round(150 / (SAMPLE_RATE / FFT)), 1);
  const high = tone(Math.round(5000 / (SAMPLE_RATE / FFT)), 1);
  const inBand = bandEnergy(mid, SAMPLE_RATE, FFT);
  assert.ok(inBand > 0.05, `expected in-band energy, got ${inBand}`);
  assert.equal(bandEnergy(low, SAMPLE_RATE, FFT), 0);
  assert.equal(bandEnergy(high, SAMPLE_RATE, FFT), 0);

  const full = new Float32Array(FFT / 2);
  for (let hz = 400; hz <= 2800; hz += 25) {
    full[Math.round(hz / (SAMPLE_RATE / FFT))] = 0.8;
  }
  const loud = bandEnergy(full, SAMPLE_RATE, FFT);
  assert.ok(loud > 0.2, `close-range band energy should be strong, got ${loud}`);
});

test("decibel spectra from AnalyserNode convert inside the same band", () => {
  const bins = new Float32Array(FFT / 2);
  bins.fill(-100);
  const bin = Math.round(1200 / (SAMPLE_RATE / FFT));
  bins[bin] = 0;
  const fullScale = bandEnergyFromDecibels(bins, SAMPLE_RATE, FFT);
  assert.ok(fullScale > 0.02);
  bins[bin] = -80;
  const quiet = bandEnergyFromDecibels(bins, SAMPLE_RATE, FFT);
  assert.ok(quiet < fullScale / 50);
});

test("quiet baseline calibrates a floor and does not invent breaths", () => {
  const engine = createBreathEngine();
  const last = simulate(engine, 5000, (t) => 0.02 + Math.sin(t / 37) * 0.002);
  assert.equal(last.breathCount, 0);
  assert.equal(last.rejectedClicks, 0);
  assert.equal(last.bpm, null);
  assert.ok(last.floor < 0.04, `floor should sit on the quiet baseline, got ${last.floor}`);
  assert.ok(last.floor > 0.01);
  assert.equal(last.calibrating, false);
});

test("close-range loud breath in the airflow band is counted and is not a click", () => {
  const engine = createBreathEngine();
  const spectrum = new Float32Array(FFT / 2);
  for (let hz = 400; hz <= 2800; hz += 20) {
    spectrum[Math.round(hz / (SAMPLE_RATE / FFT))] = 1;
  }
  const loud = bandEnergy(spectrum, SAMPLE_RATE, FFT);
  assert.ok(loud > 0.4);
  const last = simulate(engine, 3200, (t) => {
    if (t < 1100) return 0.02;
    if (t < 2000) return loud;
    return 0.02;
  });
  assert.equal(last.breathCount, 1);
  assert.equal(last.rejectedClicks, 0);
  assert.equal(last.phase === "exhale" || last.breathCount === 1, true);
});

test("saturated close-range breath is never rejected as clipping or an impulse", () => {
  const engine = createBreathEngine();
  const last = simulate(engine, 3200, pulse(1200, 900, 1));
  assert.equal(last.breathCount, 1);
  assert.equal(last.rejectedClicks, 0);
});

test("soft breath above the noise floor is counted on normal sensitivity", () => {
  const engine = createBreathEngine();
  const last = simulate(engine, 3400, pulse(1200, 1000, 0.12, 0.04));
  assert.equal(last.breathCount, 1);
  assert.equal(last.rejectedClicks, 0);
});

test("high sensitivity counts a quieter breath that normal sensitivity leaves alone", () => {
  const shape = pulse(1200, 1000, 0.058, 0.04);
  const normal = simulate(createBreathEngine({ sensitivity: "normal" }), 3400, shape);
  const boosted = simulate(createBreathEngine({ sensitivity: "high" }), 3400, shape);
  assert.equal(normal.breathCount, 0);
  assert.equal(boosted.breathCount, 1);
  assert.equal(boosted.rejectedClicks, 0);
});

test("a sharp click under 150ms is rejected even when it is loud", () => {
  const engine = createBreathEngine();
  const last = simulate(engine, 2500, pulse(1200, 80, 0.98));
  assert.equal(last.breathCount, 0);
  assert.equal(last.rejectedClicks, 1);
});

test("a 200ms blip is not a breath and is not labeled a click", () => {
  const engine = createBreathEngine();
  const last = simulate(engine, 2600, pulse(1200, 200, 0.9));
  assert.equal(last.breathCount, 0);
  assert.equal(last.rejectedClicks, 0);
  assert.equal(last.ignoredShort, 1);
});

test("breaths per minute needs two measured cycles", () => {
  assert.equal(breathsPerMinute([]), null);
  assert.equal(breathsPerMinute([5000]), null);
  assert.equal(breathsPerMinute([5000, 5000]), 12);
  assert.equal(breathsPerMinute([4000, 5000, 4500]), 13.3);

  const engine = createBreathEngine();
  const starts = [1200, 6200, 11200];
  const last = simulate(engine, 13000, (t) => {
    if (starts.some((start) => t >= start && t < start + 800)) return 0.8;
    return 0.02;
  });
  assert.equal(last.breathCount, 3);
  assert.equal(last.intervals.length, 2);
  assert.ok(Math.abs(last.bpm - 12) < 0.6, `expected ~12 bpm, got ${last.bpm}`);
});

test("switching to high sensitivity does not wipe the noise floor", () => {
  const engine = createBreathEngine();
  simulate(engine, 1500, () => 0.02);
  const before = engine.push(1510, 0.02).floor;
  engine.setSensitivity("high");
  const after = engine.push(1520, 0.02);
  assert.equal(after.sensitivity, "high");
  assert.ok(Math.abs(after.floor - before) < 0.01);
});

test("tap pace uses the same two-cycle rule", () => {
  const pace = createTapPace();
  assert.equal(pace.tap(0).bpm, null);
  assert.equal(pace.tap(5000).bpm, null);
  const third = pace.tap(10000);
  assert.equal(third.count, 3);
  assert.equal(third.bpm, 12);
});
