import assert from "node:assert/strict";
import test from "node:test";
import { PARTICLE_COUNT, particlePose, sampleAirway } from "./airflow.js";

test("the airway runs from above the larynx down into both lungs", () => {
  const mouth = sampleAirway(1, 0);
  const deepRight = sampleAirway(1, 1);
  const deepLeft = sampleAirway(-1, 1);
  assert.ok(mouth[1] > 1);
  assert.ok(deepRight[1] < mouth[1]);
  assert.ok(deepLeft[1] < mouth[1]);
  assert.ok(deepRight[0] > 0.2);
  assert.ok(deepLeft[0] < -0.2);
});

test("inhale carries particles down the airway and exhale brings them back up", () => {
  const early = particlePose({ phase: "inhale", progress: 0.04, index: 0, count: 10 });
  const late = particlePose({ phase: "inhale", progress: 0.98, index: 0, count: 10 });
  const other = particlePose({ phase: "inhale", progress: 0.98, index: 1, count: 10 });
  const mid = particlePose({ phase: "inhale", progress: 0.5, index: 0, count: 10 });
  assert.ok(early.point[1] > 0.85);
  assert.ok(mid.t > 0.56);
  assert.ok(mid.point[0] > 0.35);
  assert.ok(mid.point[1] < 0.05);
  assert.ok(late.point[1] < early.point[1]);
  assert.ok(late.point[0] > 0);
  assert.ok(other.point[0] < 0);
  assert.ok(late.t > early.t);

  const full = particlePose({ phase: "exhale", progress: 0, index: 0, count: 10 });
  const leaving = particlePose({ phase: "exhale", progress: 0.9, index: 0, count: 10 });
  assert.ok(full.point[1] < leaving.point[1]);
  assert.ok(leaving.warmth > early.warmth);
  assert.ok(leaving.alpha < early.alpha);
});

test("hold phases park particles so progress does not move them", () => {
  const a = particlePose({ phase: "hold", progress: 0.1, index: 4, count: 12 });
  const b = particlePose({ phase: "hold", progress: 0.9, index: 4, count: 12 });
  const after = particlePose({ phase: "holdAfter", progress: 0.2, index: 4, count: 12 });
  assert.deepEqual(a.point, b.point);
  assert.deepEqual(a.point, after.point);
  assert.equal(a.paused, true);
  assert.equal(b.t, a.t);
});

test("live breath energy moves the same stream farther down the airway", () => {
  const quiet = particlePose({ phase: "listen", progress: 0.15, index: 1, count: 8 });
  const strong = particlePose({ phase: "listen", progress: 0.9, index: 1, count: 8 });
  assert.ok(strong.t > quiet.t);
  assert.ok(strong.point[1] < quiet.point[1]);
});

test("the cloud stays in the single-draw budget", () => {
  assert.ok(PARTICLE_COUNT >= 150 && PARTICLE_COUNT <= 300);
});
