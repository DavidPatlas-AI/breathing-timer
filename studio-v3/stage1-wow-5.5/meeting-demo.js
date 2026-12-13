/* 45-second meeting showcase. Clearly a simulation.
 *  0–12s  listening at ~16 breaths/min
 * 12–22s  breathing together at that rate
 * 22–45s  Edge Coach waypoints 16 → 11 → 7, eased for the lungs
 * The coach itself steps 5 bpm at a time (16, then 11, then 7) when the
 * simulated person keeps up. The picture eases between those waypoints.
 */
(function (g) {
  "use strict";

  const DURATION = 45;
  const START = 16;
  const MID = 11;
  const END = 7;
  const BADGE = "מצב הדגמה (סימולציה)";

  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function round1(x) { return Math.round(x * 10) / 10; }
  function ease(u) {
    const x = clamp(u, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function showcaseRate(t) {
    if (t <= 22) return START;
    if (t < 33.5) return START + (MID - START) * ease((t - 22) / 11.5);
    return MID + (END - MID) * ease((t - 33.5) / 11.5);
  }

  function stageAt(t) {
    if (t < 12) return { id: "listen", label: "מקשיב לקצב שלך" };
    if (t < 22) return { id: "together", label: "נושם איתך יחד" };
    return { id: "slow", label: "מאט איתך בהדרגה" };
  }

  function breathEase(t) {
    const step = 0.05;
    let phase = 0;
    const n = Math.max(0, Math.floor(t / step));
    for (let i = 0; i < n; i++) {
      const mid = Math.min(DURATION, (i + 0.5) * step);
      phase += step * showcaseRate(mid) / 60;
    }
    const rem = t - n * step;
    if (rem > 1e-6) phase += rem * showcaseRate(Math.min(DURATION, t)) / 60;
    const frac = phase - Math.floor(phase);
    const inFrac = 0.42;
    const inside = frac < inFrac;
    const f = inside ? frac / inFrac : (frac - inFrac) / (1 - inFrac);
    const soft = (1 - Math.cos(Math.PI * f)) / 2;
    return inside ? soft : 1 - soft;
  }

  function makeCoach(SC) {
    return SC.createCoach({
      startRate: START,
      targetRate: END,
      stepBpm: 5,
      cyclesPerStep: 1,
      startRatio: 1.2,
      followTol: 0.35,
      maxMinutes: 1
    });
  }

  function coachAt(SC, t) {
    const coach = makeCoach(SC);
    if (t >= 28) coach.reportCycle(60 / START, 28);
    if (t >= 39) coach.reportCycle(60 / coach.state().rate, 39);
    return coach;
  }

  function createMeetingDemo(opts) {
    const SC = opts && Object.prototype.hasOwnProperty.call(opts, "ShazamCore") ? opts.ShazamCore : g.ShazamCore;
    if (!SC || typeof SC.createCoach !== "function") throw new Error("ShazamCore required");

    function sample(t) {
      const time = Math.max(0, Number(t) || 0);
      const shownT = Math.min(time, DURATION);
      const done = time >= DURATION - 1e-6;
      const stage = stageAt(Math.min(shownT, DURATION - 0.001));
      const rate = done ? END : round1(showcaseRate(shownT));
      const coach = coachAt(SC, shownT);
      const coachRate = coach.state().rate;
      const expansion = breathEase(shownT);
      const prev = breathEase(Math.max(0, shownT - 0.05));
      const flow = expansion > prev + 0.008 ? 1 : expansion < prev - 0.008 ? -1 : 0;
      const summary = done ? {
        startRate: START,
        endRate: END,
        durationSec: DURATION,
        coachRate: coachRate,
        badge: BADGE
      } : null;
      return {
        t: round1(shownT),
        stage: done ? "done" : stage.id,
        label: stage.label,
        rate,
        coachRate,
        expansion: Math.round(expansion * 1000) / 1000,
        flow,
        badge: BADGE,
        source: "simulation",
        liveMic: false,
        done,
        summary
      };
    }

    return { sample, duration: DURATION };
  }

  const api = { createMeetingDemo, BADGE, DURATION, START, MID, END, showcaseRate };
  g.MeetingDemo = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
