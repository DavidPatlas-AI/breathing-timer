import assert from "node:assert/strict";
import test from "node:test";
import { breathLeaves, hebrewDuration, hebrewMinutes, hebrewSeconds, printCaption, trendMath } from "./session-art.js";

test("hebrew wording agrees with one and two", () => {
  assert.equal(hebrewSeconds(1), "שנייה אחת");
  assert.equal(hebrewSeconds(2), "שתי שניות");
  assert.equal(hebrewSeconds(5), "5 שניות");
  assert.equal(hebrewMinutes(1), "דקה אחת");
  assert.equal(hebrewMinutes(2), "שתי דקות");
  assert.equal(hebrewMinutes(5), "5 דקות");
  assert.equal(hebrewDuration(1), "שנייה אחת");
  assert.equal(hebrewDuration(90), "דקה אחת ו־30 שניות");
  for (const phrase of [hebrewSeconds(1), hebrewSeconds(2), hebrewMinutes(1), hebrewDuration(61)]) {
    assert.equal(/1 שניות|2 שניות|1 דקות/.test(phrase), false);
  }
});

test("a slower breath grows a longer leaf", () => {
  const leaves = breathLeaves([4, 10, 6]);
  assert.equal(leaves.length, 3);
  assert.ok(leaves[1].length > leaves[0].length);
  assert.ok(leaves[1].length > leaves[2].length);
  assert.equal(breathLeaves([]).length, 0);
});

test("the fingerprint caption carries the exercise name, duration and date", () => {
  const caption = printCaption({
    name: "אנחה מחזורית",
    durationSec: 120,
    date: new Date(2026, 11, 14),
  });
  assert.equal(caption.name, "אנחה מחזורית");
  assert.equal(caption.duration, "שתי דקות");
  assert.match(caption.date, /2026/);
});

test("the trend needs three rounds and compares the start with the end", () => {
  const hidden = trendMath([
    { bpmBefore: 14, bpmPracticed: 10 },
    { bpmBefore: 12, bpmPracticed: 9 },
  ]);
  assert.equal(hidden.show, false);
  const shown = trendMath([
    { bpmBefore: 16, bpmPracticed: 10 },
    { bpmBefore: 14, bpmPracticed: 8 },
    { bpmBefore: 12, bpmPracticed: 6 },
    { bpmBefore: null, bpmPracticed: 6 },
  ]);
  assert.equal(shown.show, true);
  assert.equal(shown.start, 14);
  assert.equal(shown.end, 8);
  assert.match(shown.note, /לא מדד רפואי/);
  assert.equal(shown.points.length, 3);
});
