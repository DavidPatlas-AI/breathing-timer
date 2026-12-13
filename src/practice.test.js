import assert from "node:assert/strict";
import test from "node:test";
import { calmScore, dailyRecommendation, reminderIcs } from "./practice.js";

test("the daily suggestion follows the local hour", () => {
  assert.equal(dailyRecommendation(new Date(2026, 5, 1, 8)).preset, "balance");
  assert.equal(dailyRecommendation(new Date(2026, 5, 1, 15)).preset, "relax");
  assert.equal(dailyRecommendation(new Date(2026, 5, 1, 21)).preset, "winddown");
});

test("the calm score stays a plain practice number", () => {
  assert.equal(calmScore({ streak: 0, weekSessions: 0 }), 0);
  const score = calmScore({ streak: 3, feelingBefore: 2, feelingAfter: 4, weekSessions: 4 });
  assert.ok(score > 40 && score <= 100);
});

test("a reminder is a local calendar file", () => {
  const ics = reminderIcs({ hour: 21, minute: 30 });
  assert.match(ics, /RRULE:FREQ=DAILY/);
  assert.match(ics, /T213000/);
  assert.match(ics, /שזם נשימות/);
});
