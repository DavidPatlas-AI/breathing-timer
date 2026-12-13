import assert from "node:assert/strict";
import { test } from "node:test";
import { GUIDE_CYCLES, PRESETS, chimeForTransition, guideFrame, paceSentence, phaseLabel } from "./guide.js";

test("calm presets match the published timings", () => {
  assert.deepEqual(
    [PRESETS.relax.inhale, PRESETS.relax.hold, PRESETS.relax.exhale],
    [4, 0, 6],
  );
  assert.equal(PRESETS.balance.inhale, 5.5);
  assert.equal(PRESETS.balance.exhale, 5.5);
  assert.deepEqual(
    [PRESETS.sleep.inhale, PRESETS.sleep.hold, PRESETS.sleep.exhale],
    [4, 7, 8],
  );
});

test("guide frame expands on inhale, rests on hold, and relaxes on exhale", () => {
  const start = guideFrame(0, PRESETS.relax);
  assert.equal(start.phase, "inhale");
  assert.ok(start.inhaleAmount < 0.05);
  const midIn = guideFrame(2, PRESETS.relax);
  assert.equal(midIn.phase, "inhale");
  assert.ok(midIn.inhaleAmount > 0.4);
  const exhale = guideFrame(4.2, PRESETS.relax);
  assert.equal(exhale.phase, "exhale");
  assert.ok(exhale.inhaleAmount > 0.7);
  const end = guideFrame(9.9, PRESETS.relax);
  assert.equal(end.phase, "exhale");
  assert.ok(end.inhaleAmount < 0.15);
  assert.equal(guideFrame(10, PRESETS.relax).cycleIndex, 1);
  const held = guideFrame(5, PRESETS.sleep);
  assert.equal(held.phase, "hold");
  assert.equal(held.inhaleAmount, 1);
  assert.equal(phaseLabel("inhale"), "שאיפה");
  assert.equal(phaseLabel("hold"), "החזקה");
  assert.equal(phaseLabel("exhale"), "נשיפה");
});

test("finishing a round does not chime the next inhale", () => {
  const cycle = PRESETS.relax.inhale + PRESETS.relax.hold + PRESETS.relax.exhale;
  const boundary = guideFrame(cycle * GUIDE_CYCLES, PRESETS.relax);
  assert.equal(boundary.cycleIndex, GUIDE_CYCLES);
  assert.equal(boundary.phase, "inhale");
  assert.equal(chimeForTransition("exhale", boundary), null);
  const nextRound = guideFrame(cycle, PRESETS.relax);
  assert.equal(nextRound.cycleIndex, 1);
  assert.equal(chimeForTransition("exhale", nextRound), "inhale");
  assert.equal(chimeForTransition("inhale", guideFrame(cycle + PRESETS.relax.inhale, PRESETS.relax)), "exhale");
  assert.equal(chimeForTransition(null, guideFrame(0, PRESETS.relax)), null);
});

test("pace copy stays descriptive and avoids medical claims", () => {
  assert.match(paceSentence(8), /איטי ורגוע/);
  assert.match(paceSentence(14), /יציב/);
  assert.match(paceSentence(20), /ערני/);
  assert.equal(paceSentence(null).includes("אבח"), false);
  for (const sentence of [paceSentence(8), paceSentence(14), paceSentence(22)]) {
    assert.equal(/רפואי|אבחנ|טיפול|לחץ דם|חמצן/.test(sentence), false);
  }
});
