import assert from "node:assert/strict";
import test from "node:test";
import { PROTOCOLS } from "./guide.js";
import { calmScore, dailyRecommendation, protocolsForGoal, reminderIcs } from "./practice.js";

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

test("exercises filter by goal and by favorites", () => {
  assert.equal(dailyRecommendation(new Date(2026, 5, 1, 8)).title, "תרגיל הבוקר");
  const calm = protocolsForGoal(PROTOCOLS, "calm");
  assert.ok(calm.some((item) => item.id === "sigh"));
  assert.equal(calm.some((item) => item.id === "sleep"), false);
  const favorites = protocolsForGoal(PROTOCOLS, "favorites", ["box"]);
  assert.deepEqual(favorites.map((item) => item.id), ["box"]);
});

test("a reminder is a local calendar file", () => {
  const ics = reminderIcs({ hour: 21, minute: 30 });
  assert.match(ics, /RRULE:FREQ=DAILY/);
  assert.match(ics, /T213000/);
  assert.match(ics, /שזם נשימות/);
});
