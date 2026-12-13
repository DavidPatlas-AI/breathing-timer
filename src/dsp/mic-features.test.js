import assert from "node:assert/strict";
import test from "node:test";
import {
  createFeatureDetector,
  dbfsFromSamples,
  sensitivityRise,
  shouldRetrySilentStream,
  spectralFlatness,
} from "./mic-features.js";

function quiet(t) {
  return { t, low: 0.001, mid: 0.001, high: 0.0004, rms: 0.001, flatness: 0.8, rmsDbfs: -60 };
}

function settle(det) {
  let snap;
  for (let t = 0; t <= 2000; t += 50) snap = det.push(t, quiet(t));
  assert.equal(snap.calibrated, true);
  assert.equal(snap.breathCount, 0);
  return snap;
}

test("spectral flatness is high for noise and low for a tone", () => {
  const noise = Array.from({ length: 32 }, () => 0.2 + Math.random() * 0.05);
  const tone = Array.from({ length: 32 }, (_, i) => (i === 8 ? 1 : 0.002));
  assert.ok(spectralFlatness(noise) > 0.7);
  assert.ok(spectralFlatness(tone) < 0.25);
});

test("close-range wind and a soft noisy breath count, speech and a click do not", () => {
  const wind = createFeatureDetector();
  settle(wind);
  let snap;
  for (let t = 2100; t <= 2500; t += 50) {
    snap = wind.push(t, { low: 0.02, mid: 0.0012, high: 0.0004, rms: 0.015, flatness: 0.75, rmsDbfs: -28 });
  }
  assert.ok(snap.breathCount >= 1);
  assert.equal(snap.phase, "exhale");

  const soft = createFeatureDetector();
  settle(soft);
  for (let t = 2100; t <= 2500; t += 50) {
    snap = soft.push(t, { low: 0.0011, mid: 0.008, high: 0.001, rms: 0.006, flatness: 0.7, rmsDbfs: -36 });
  }
  assert.ok(snap.breathCount >= 1);

  const speech = createFeatureDetector();
  settle(speech);
  for (let t = 2100; t <= 2600; t += 50) {
    snap = speech.push(t, { low: 0.001, mid: 0.02, high: 0.0005, rms: 0.01, flatness: 0.12, rmsDbfs: -30 });
  }
  assert.equal(snap.breathCount, 0);
  assert.equal(snap.decision, "speech");

  const click = createFeatureDetector();
  settle(click);
  snap = click.push(2100, { low: 0.03, mid: 0.02, high: 0.01, rms: 0.02, flatness: 0.8, rmsDbfs: -24 });
  snap = click.push(2180, quiet(2180));
  assert.equal(snap.breathCount, 0);
});

test("calibrate clears breaths counted in an earlier pass", () => {
  const det = createFeatureDetector();
  settle(det);
  let snap;
  for (let t = 2100; t <= 2500; t += 50) {
    snap = det.push(t, { low: 0.02, mid: 0.0012, high: 0.0004, rms: 0.015, flatness: 0.75, rmsDbfs: -28 });
  }
  assert.ok(snap.breathCount >= 1);
  det.calibrate(3000);
  snap = det.push(3100, quiet(3100));
  assert.equal(snap.breathCount, 0);
  assert.equal(snap.bpm, null);
  assert.equal(snap.calibrated, false);
});

test("a softer rise counts only when the sensitivity threshold is lowered", () => {
  const mild = { low: 0.001, mid: 0.0017, high: 0.0004, rms: 0.0016, flatness: 0.8, rmsDbfs: -40 };
  const run = (rise) => {
    const det = createFeatureDetector();
    settle(det);
    det.setRiseDb(rise);
    let snap;
    for (let t = 2100; t <= 2500; t += 50) snap = det.push(t, mild);
    return snap.breathCount;
  };
  assert.equal(run(6), 0);
  assert.ok(run(4) >= 1);
});

test("high sensitivity never raises a custom threshold", () => {
  assert.equal(sensitivityRise(3, "high"), 3);
  assert.equal(sensitivityRise(8, "high"), 4);
  assert.equal(sensitivityRise(4, "normal"), 6);
  assert.equal(sensitivityRise(9, "normal"), 9);
});

test("a silent live track is retried once", () => {
  assert.equal(shouldRetrySilentStream({ dbfs: -90, elapsedMs: 2000, retried: false }), true);
  assert.equal(shouldRetrySilentStream({ dbfs: -40, elapsedMs: 2000, retried: false }), false);
  assert.equal(shouldRetrySilentStream({ dbfs: -90, elapsedMs: 2000, retried: true }), false);
  assert.equal(shouldRetrySilentStream({ dbfs: -90, elapsedMs: 500, retried: false }), false);
});

test("time-domain RMS is reported in dBFS", () => {
  const quiet = dbfsFromSamples(new Float32Array(128));
  assert.ok(quiet.dbfs < -100);
  const loud = dbfsFromSamples(Float32Array.from({ length: 128 }, () => 0.25));
  assert.ok(loud.dbfs > -20);
  assert.ok(loud.peak >= 0.25);
});
