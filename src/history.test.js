import assert from "node:assert/strict";
import { test } from "node:test";
import {
  achievementStatus,
  clearHistory,
  dayKey,
  emptyState,
  loadState,
  rememberSession,
  sessionBreaths,
  saveState,
  sessionsToCsv,
  sessionsToJson,
  streak,
  weeklyMinutes,
} from "./history.js";

function memory() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const session = (day, extra = {}) => ({
  startedAt: new Date(2026, 11, day, 9, 0, 0).toISOString(),
  durationSec: 120,
  protocolId: "relax",
  protocolLabel: "רגיעה 4-6",
  cycles: 4,
  breaths: 4,
  ...extra,
});

test("history stays on the device and consent defaults to on", () => {
  const storage = memory();
  assert.equal(loadState(storage).consent, true);
  assert.equal(loadState(storage).airflow, true);
  assert.equal(loadState(storage).sessions.length, 0);
  saveState(storage, { ...emptyState(), airflow: false });
  assert.equal(loadState(storage).airflow, false);
  const saved = saveState(storage, { ...emptyState(), consent: false, chime: true });
  assert.equal(loadState(storage).consent, false);
  assert.equal(saved.chime, true);
  const blocked = rememberSession(loadState(storage), session(13));
  assert.equal(blocked.saved, null);
  assert.equal(blocked.state.sessions.length, 0);
});

test("streak, weekly minutes, and achievements use local days", () => {
  const now = new Date(2026, 11, 13, 18, 0, 0);
  const days = [13, 12, 11].map((day) => session(day));
  assert.equal(streak(days, now), 3);
  assert.equal(streak([session(12), session(11)], now), 2);
  assert.equal(streak([session(10)], now), 0);
  const week = weeklyMinutes([session(13, { durationSec: 90 }), session(13, { durationSec: 30 }), session(7)], now);
  assert.equal(week.length, 7);
  assert.equal(week[6].key, dayKey(now));
  assert.equal(week[6].minutes, 2);
  assert.equal(week[0].key, dayKey(new Date(2026, 11, 7)));
  const first = achievementStatus([session(13)], now);
  assert.equal(first.find((item) => item.id === "first").earned, true);
  assert.equal(first.find((item) => item.id === "ten").earned, false);
  const ten = achievementStatus(Array.from({ length: 10 }, (_, i) => session(13, { durationSec: 360, id: `n${i}` })), now);
  assert.equal(ten.find((item) => item.id === "ten").earned, true);
  assert.equal(ten.find((item) => item.id === "hour").earned, true);
  const titles = first.map((item) => item.title);
  assert.deepEqual(titles, ["נשימה ראשונה", "3 ימים ברצף", "7 ימים ברצף", "10 תרגולים", "60 דקות"]);
  const run = [];
  for (let day = 7; day <= 13; day += 1) run.push(session(day));
  assert.equal(achievementStatus(run, now).find((item) => item.id === "streak7").earned, true);
});

test("a guided summary counts its own cycles, and a safety stop keeps taps", () => {
  assert.equal(sessionBreaths("guide", { cycles: 2, listenBreaths: 9, tapCount: 4, eyesTaps: 6 }), 2);
  assert.equal(sessionBreaths("guide", { cycles: 0, listenBreaths: 6 }), 0);
  assert.equal(sessionBreaths("tap", { tapCount: 5, listenBreaths: 0 }), 5);
  assert.equal(sessionBreaths("listen", { listenBreaths: 3, tapCount: 5 }), 3);
});

test("export and delete round-trip the on-device log", () => {
  let state = emptyState();
  state = rememberSession(state, session(13, { protocolLabel: 'רגיעה, "עדין"', feelingBefore: 2, feelingAfter: 4, bpmBefore: 16, bpmPracticed: 6 })).state;
  const json = sessionsToJson(state.sessions);
  assert.equal(JSON.parse(json)[0].bpmBefore, 16);
  const csv = sessionsToCsv(state.sessions);
  assert.match(csv, /bpmBefore,bpmPracticed/);
  assert.match(csv, /"רגיעה, ""עדין"""/);
  const cleared = clearHistory(state);
  assert.equal(cleared.sessions.length, 0);
  assert.equal(cleared.consent, true);
  assert.equal(sessionsToJson(cleared.sessions), "[]");
  assert.equal(sessionsToCsv(cleared.sessions).trim(), "id,protocol,startedAt,durationSec,cycles,breaths,bpmBefore,bpmPracticed,feelingBefore,feelingAfter,endedBy");
});
