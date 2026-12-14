import assert from "node:assert/strict";
import { test } from "node:test";
import {
  elapsedMinusPause,
  GUIDE_CYCLES,
  PRESETS,
  PROTOCOLS,
  activePreset,
  chimeForTransition,
  greeting,
  guideFrame,
  needsCaution,
  paceFromBpm,
  paceSentence,
  phaseLabel,
  voiceCue,
} from "./guide.js";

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

test("box breathing holds after the inhale and again after the exhale", () => {
  const box = PROTOCOLS.find((item) => item.id === "box");
  assert.deepEqual([box.inhale, box.hold, box.exhale, box.holdAfter], [4, 4, 4, 4]);
  assert.equal(box.level, "green");
  assert.equal(guideFrame(2, box).phase, "inhale");
  assert.equal(guideFrame(5, box).phase, "hold");
  assert.equal(guideFrame(5, box).inhaleAmount, 1);
  assert.equal(guideFrame(9, box).phase, "exhale");
  const empty = guideFrame(13, box);
  assert.equal(empty.phase, "holdAfter");
  assert.equal(empty.inhaleAmount, 0);
  assert.equal(guideFrame(16, box).cycleIndex, 1);
  assert.equal(phaseLabel("holdAfter"), "החזקה");
  assert.equal(voiceCue("inhale"), "שאיפה");
  assert.equal(voiceCue("hold"), "החזק");
  assert.equal(voiceCue("holdAfter"), "החזק");
  assert.equal(voiceCue("exhale"), "נשיפה");
});

test("custom pace converts BPM and exhale ratio into inhale and exhale seconds", () => {
  const even = paceFromBpm(6, 1);
  assert.ok(Math.abs(even.inhale - 5) < 1e-9);
  assert.ok(Math.abs(even.exhale - 5) < 1e-9);
  assert.equal(even.hold, 0);
  const longer = paceFromBpm(6, 2);
  assert.ok(Math.abs(longer.inhale - 10 / 3) < 1e-9);
  assert.ok(Math.abs(longer.exhale - 20 / 3) < 1e-9);
  const slow = paceFromBpm(3, 1);
  assert.ok(Math.abs(slow.inhale - 10) < 1e-9);
  assert.ok(Math.abs(slow.exhale - 10) < 1e-9);
  const clamped = paceFromBpm(1, 9);
  assert.equal(clamped.bpm, 3);
  assert.equal(clamped.ratio, 2);
  const fast = paceFromBpm(40, 0.2);
  assert.equal(fast.bpm, 10);
  assert.equal(fast.ratio, 1);
  const custom = activePreset(PROTOCOLS.find((item) => item.id === "custom"), 0, 120, { bpm: 6, ratio: 2 });
  assert.ok(Math.abs(custom.inhale - 10 / 3) < 1e-9);
});

test("sleep wind-down lengthens the exhale and yellow protocols are the only cautions", () => {
  const wind = PROTOCOLS.find((item) => item.id === "winddown");
  assert.equal(activePreset(wind, 0, 300).exhale, 6);
  assert.ok(Math.abs(activePreset(wind, 150, 300).exhale - 7) < 1e-9);
  assert.ok(Math.abs(activePreset(wind, 300, 300).exhale - 8) < 1e-9);
  assert.equal(wind.hold, 0);
  const anxiety = PROTOCOLS.find((item) => item.id === "anxiety");
  assert.equal(anxiety.minutes, 2);
  assert.deepEqual([anxiety.inhale, anxiety.hold, anxiety.exhale], [4, 4, 8]);
  assert.equal(needsCaution(anxiety, {}), true);
  assert.equal(needsCaution(anxiety, { anxiety: true }), false);
  assert.equal(needsCaution(PRESETS.relax, {}), false);
  assert.equal(needsCaution(PROTOCOLS.find((item) => item.id === "box"), {}), false);
  assert.equal(PROTOCOLS.some((item) => /wim|hof|הוף/i.test(`${item.id} ${item.label}`)), false);
  assert.ok(PROTOCOLS.every((item) => (item.hold || 0) <= 8 && (item.holdAfter || 0) <= 8));
});

test("cyclic sigh inhales twice and then exhales for a long time", () => {
  const sigh = PROTOCOLS.find((item) => item.id === "sigh");
  assert.equal(sigh.label, "אנחה מחזורית");
  assert.equal(sigh.minutes, 5);
  assert.equal(sigh.level, "green");
  assert.equal(needsCaution(sigh, {}), false);
  assert.equal(/אגחה|אוניברסיט|מחקר|סטנפורד/.test(`${sigh.label} ${sigh.detail}`), false);
  assert.equal(guideFrame(1, sigh).phase, "inhale");
  assert.ok(guideFrame(1, sigh).inhaleAmount < 0.8);
  const top = guideFrame(2.5, sigh);
  assert.equal(top.phase, "inhale2");
  assert.ok(top.inhaleAmount > 0.85);
  assert.equal(phaseLabel("inhale2"), "ועוד שאיפה קטנה");
  assert.equal(voiceCue("inhale2"), "ועוד שאיפה קטנה");
  assert.equal(guideFrame(4, sigh).phase, "exhale");
  assert.equal(elapsedMinusPause(5000, 1000, null, 0), 4000);
  assert.equal(elapsedMinusPause(5000, 1000, 4000, 500), 2500);
});

test("greeting follows the local hour", () => {
  assert.equal(greeting(new Date(2026, 0, 1, 8)), "בוקר טוב");
  assert.equal(greeting(new Date(2026, 0, 1, 13)), "צהריים טובים");
  assert.equal(greeting(new Date(2026, 0, 1, 19)), "ערב טוב");
  assert.equal(greeting(new Date(2026, 0, 1, 23)), "לילה טוב");
});
