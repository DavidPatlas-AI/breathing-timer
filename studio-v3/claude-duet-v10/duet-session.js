/* Claude Duet v10 session.
 * Listen first (mic cadence, finger hold, or keyboard taps), then hand the
 * rate to the Edge Coach. Finger-down keeps the inhale open until holdUp —
 * a pointerleave must not call holdUp. No storage. The microphone does not
 * decide inhale versus exhale; a held finger does, because the person marked it.
 */
(function (g) {
  "use strict";

  function median(a) {
    const s = a.slice().sort((x, y) => x - y), i = Math.floor(s.length / 2);
    return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
  }
  function cv(a) {
    if (a.length < 2) return 0;
    const m = a.reduce((x, y) => x + y, 0) / a.length;
    if (m <= 1e-9) return 0;
    let s = 0;
    for (const x of a) s += (x - m) ** 2;
    return Math.sqrt(s / a.length) / m;
  }

  function createStage1Session(opts = {}) {
    const BL = opts.BreathListen || g.BreathListen;
    const SC = opts.ShazamCore || g.ShazamCore;
    if (!BL || !SC) throw new Error("BreathListen and ShazamCore required");
    const maxSec = opts.maxSec || 600;

    let phase = "idle", input = null, goal = "slower";
    let listener = null, learner = null, demo = null, coach = null;
    let taps = [], origin = null, guideAt = null, lastT = 0;
    let exp = 0.32, flow = 0, cue = null, lastListen = null;
    let stopReason = null, lastCycleStart = null, lastPh = null;
    let fingerDown = false, holdAnchor = null, pressAt = null, prevTick = null, ownsInhale = false;
    /* chosenGoal is what the person picked. goal can flip to "stay" for this
       practice only (floor hold, or "הישאר בקצב שלי") and must not leak forward.
       A preset lasts until this practice ends. */
    let chosenGoal = "slower";
    let calmTarget = null, calmRatio = null, calmId = null;

    function tapIntervals() {
      const iv = [];
      for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
      return iv;
    }
    function tapPattern() {
      const iv = tapIntervals().slice(-4);
      if (iv.length < 3) return null;
      const period = median(iv);
      if (cv(iv) > 0.28 || period < 3 || period > 15) return null;
      return { period, rate: Math.round(600 / period) / 10 };
    }
    function learnedPattern() {
      if (input !== "tap" || !learner) return null;
      const pat = learner.pattern();
      return pat && pat.ready ? pat : null;
    }
    function detectedRate() {
      if (lastListen && Number.isFinite(lastListen.rate)) return lastListen.rate;
      const learned = learnedPattern();
      if (learned) return learned.rate;
      const p = tapPattern();
      return p ? p.rate : null;
    }

    function snapshot() {
      const st = coach ? coach.state() : null;
      const tap = tapPattern();
      const learned = learnedPattern();
      return {
        phase, input, goal,
        listenMode: input === "tap" ? ((tap || learned) ? "follow" : "listening") : (lastListen ? lastListen.mode : null),
        ambient: lastListen ? lastListen.ambient : null,
        suggestTap: phase === "listen" && input === "mic" && !!(lastListen && lastListen.suggestTap),
        breaths: input === "tap" ? Math.max(tapIntervals().length, learner ? learner.cycles().length : 0) : (lastListen ? lastListen.breaths : 0),
        rate: phase === "guide" && st ? st.rate : detectedRate(),
        detectedRate: detectedRate(),
        confidence: lastListen ? lastListen.confidence : (tap ? 1 : 0),
        expansion: Math.round(exp * 1000) / 1000,
        flow, cue,
        guideRate: st ? st.rate : null,
        targetRate: st ? st.target : null,
        edge: st ? st.edge : null,
        holding: st ? st.holding : false,
        fingerDown,
        calmTarget, calmRatio, calmId, chosenGoal,
        inhaleSec: lastPh ? lastPh.inhaleSec : null,
        exhaleSec: lastPh ? lastPh.exhaleSec : null,
        progress: lastPh ? lastPh.progress : null,
        cyclePhase: lastListen && Number.isFinite(lastListen.cyclePhase) ? lastListen.cyclePhase : null,
        ready: phase === "guide" || !!(lastListen && lastListen.ready) || !!tap || !!learned,
        source: input === "mic" ? "acoustic-cadence" : input === "tap" ? "tap" : input === "demo" ? "demo" : null,
        /* Mic follow does not know inhale from exhale. The guide's words are a cue. */
        phaseKnown: phase === "guide" || input === "tap" || input === "demo",
        stopReason,
        elapsed: origin == null ? 0 : Math.max(0, lastT - origin)
      };
    }

    function halt() {
      phase = "idle"; input = null; coach = null; demo = null; listener = null; learner = null;
      taps = []; guideAt = null; lastListen = null; lastPh = null; lastCycleStart = null;
      exp = 0.32; flow = 0; cue = null; fingerDown = false; holdAnchor = null; pressAt = null; prevTick = null; ownsInhale = false;
    }
    function guard(t) {
      if (!Number.isFinite(t)) return false;
      lastT = t;
      if (origin == null) origin = t;
      if ((phase === "listen" || phase === "guide") && t - origin > maxSec) {
        stopReason = "max-time";
        halt();
        return false;
      }
      return phase !== "idle";
    }
    function beginGuide(rate, ratio, t) {
      if (phase !== "listen" || !Number.isFinite(rate)) return;
      if (input === "mic" && exp > 0.22) return;
      let plan = chosenGoal === "stay"
        ? SC.planTarget({ rate }, "stay")
        : SC.planTarget({ rate }, "slower", calmTarget != null ? { targetRate: calmTarget } : {});
      /* planTarget's slower profile never goes under 6/min, so a heard pace
         below that floor would be guided upward. Hold it for this practice only. */
      if (chosenGoal !== "stay" && plan.targetRate >= plan.startRate - 0.001) {
        goal = "stay";
        plan = SC.planTarget({ rate }, "stay");
      } else {
        goal = chosenGoal;
      }
      const ratioArg = calmRatio != null ? calmRatio : (ratio || 1.3);
      coach = SC.createCoach({
        startRate: plan.startRate,
        targetRate: plan.targetRate,
        startRatio: Math.min(3, Math.max(0.8, ratioArg)),
        targetRatio: Math.min(3, Math.max(0.8, ratioArg)),
        cyclesPerStep: 3
      });
      guideAt = t;
      phase = "guide";
      lastPh = null;
    }

    function start(which, cfg) {
      cfg = cfg || {};
      if (!["mic", "tap", "demo"].includes(which)) throw new Error("unknown input");
      halt();
      stopReason = null;
      origin = null;
      phase = "listen";
      input = which;
      if (cfg.goal === "stay" || cfg.goal === "slower") chosenGoal = cfg.goal;
      goal = chosenGoal;
      learner = SC.createRhythmLearner({ cycles: 3 });
      if (which === "mic") listener = BL.createBreathListener();
      if (which === "demo") {
        const r0 = cfg.rate || 13;
        demo = SC.createDemoBreather({
          rate: r0,
          ratio: cfg.ratio || 1.3,
          jitter: cfg.jitter == null ? 0.03 : cfg.jitter,
          comfortMin: r0 * 0.72,
          comfortMax: r0 * 1.25,
          seed: cfg.seed || 5
        });
      }
      return snapshot();
    }
    function stop() {
      if (phase !== "idle") stopReason = "stopped";
      halt();
      calmTarget = null;
      calmRatio = null;
      calmId = null;
      goal = chosenGoal;
      return snapshot();
    }
    function setGoal(g) {
      if (phase === "guide") return snapshot();
      if (g === "stay" || g === "slower") { chosenGoal = g; goal = g; }
      return snapshot();
    }
    function setCalm(target, ratio, id) {
      if (phase === "guide") return snapshot();
      calmTarget = Number.isFinite(target) ? target : null;
      calmRatio = Number.isFinite(ratio) ? ratio : null;
      calmId = calmTarget != null && typeof id === "string" ? id : null;
      if (calmTarget != null) { chosenGoal = "slower"; goal = "slower"; }
      return snapshot();
    }
    function useTap() {
      if (phase === "guide") return snapshot();
      input = "tap";
      phase = "listen";
      listener = null;
      lastListen = null;
      demo = null;
      taps = [];
      fingerDown = false;
      holdAnchor = null;
      pressAt = null;
      ownsInhale = false;
      return snapshot();
    }
    function easeToward(t, target, tau) {
      const dt = prevTick == null ? 0.05 : Math.min(0.5, Math.max(0, t - prevTick));
      exp += (target - exp) * (1 - Math.exp(-Math.max(dt, 1e-3) / tau));
    }
    function holdDown(t) {
      if (input !== "tap") return snapshot();
      if (!guard(t)) return snapshot();
      const prev = holdAnchor;
      fingerDown = true;
      pressAt = t;
      let sealed = false;
      let adoptedAt = null;
      ownsInhale = false;
      if (learner) {
        const claimed = learner.openInhale
          ? learner.openInhale(t)
          : { ok: learner.mark("in", t), t, adopted: false };
        ownsInhale = !!(claimed && claimed.ok && !claimed.adopted);
        sealed = !!(claimed && claimed.sealed);
        if (claimed && claimed.adopted && Number.isFinite(claimed.t)) adoptedAt = claimed.t;
      }
      if (adoptedAt != null) {
        holdAnchor = adoptedAt;
      } else if (ownsInhale) {
        if (phase === "guide" && coach && prev != null && !sealed) {
          const period = t - prev;
          if (period >= 3 && period <= 15) coach.reportCycle(period, t - guideAt);
        }
        holdAnchor = t;
      }
      exp = Math.max(exp, 0.74);
      cue = "in";
      flow = 1;
      if (phase === "listen" && learner) {
        const pat = learner.pattern();
        if (pat.ready && Number.isFinite(pat.rate)) beginGuide(pat.rate, pat.ratio || 1.3, t);
      }
      return snapshot();
    }
    function abandonHold() {
      if (!fingerDown) return snapshot();
      fingerDown = false;
      const dropped = ownsInhale && learner && learner.dropTrailingIn && learner.dropTrailingIn();
      if (dropped) holdAnchor = null;
      ownsInhale = false;
      pressAt = null;
      if (phase !== "guide") { cue = "out"; flow = -1; }
      return snapshot();
    }
    function holdUp(t) {
      if (!fingerDown) return snapshot();
      if (input !== "tap") { fingerDown = false; ownsInhale = false; pressAt = null; return snapshot(); }
      if (!guard(t)) { fingerDown = false; ownsInhale = false; pressAt = null; return snapshot(); }
      fingerDown = false;
      ownsInhale = false;
      if (learner && pressAt != null && t - pressAt >= 0.35) learner.mark("out", t);
      pressAt = null;
      if (phase !== "guide") { cue = "out"; flow = -1; }
      return snapshot();
    }
    function pushFrame(frame) {
      if (input !== "mic" || !listener || !frame) return snapshot();
      if (!guard(frame.t)) return snapshot();
      const st = listener.push(frame);
      lastListen = st;
      if (phase === "listen") {
        exp = st.expansion;
        flow = st.flow;
        cue = null;
        if (st.ready) beginGuide(st.rate, 1.3, frame.t);
      } else if (phase === "guide" && coach && st.newBreath && Number.isFinite(st.lastInterval)) {
        coach.reportCycle(st.lastInterval, frame.t - guideAt);
      }
      return snapshot();
    }
    function tap(t) {
      if (input !== "tap") return snapshot();
      if (!guard(t)) return snapshot();
      const prev = taps[taps.length - 1];
      if (prev != null && t - prev < 0.8) return snapshot();
      taps.push(t);
      const pat = tapPattern();
      if (phase === "listen") {
        exp = 0.05;
        cue = "in";
        if (pat) beginGuide(pat.rate, 1.3, t);
      } else if (phase === "guide" && coach && prev != null) {
        const gap = t - prev;
        if (gap >= 3 && gap <= 15) coach.reportCycle(gap, t - guideAt);
      }
      return snapshot();
    }
    function tick(t) {
      if (!guard(t)) return snapshot();
      if (input === "demo" && demo && learner) {
        demo.tick(t).forEach(m => learner.mark(m.kind, m.t));
        if (phase === "guide" && coach) demo.setFollow(coach.state().rate);
        const pat = learner.pattern();
        if (phase === "listen" && pat.ready) beginGuide(pat.rate, (pat.exhale && pat.inhale) ? pat.exhale / pat.inhale : 1.3, t);
        const c = learner.lastCycle();
        if (phase === "guide" && coach && c && c.start !== lastCycleStart) {
          lastCycleStart = c.start;
          coach.reportCycle(c.period, t - guideAt);
        }
        if (phase === "listen") {
          const m = learner.marks().at(-1);
          if (!m) exp = 0.32;
          else if (m.kind === "in") exp = Math.min(1, (t - m.t) / 2.2);
          else exp = Math.max(0, 1 - (t - m.t) / 3.2);
          cue = m ? m.kind : null;
          flow = cue === "in" ? 1 : cue === "out" ? -1 : 0;
        }
      }
      if (input === "tap" && fingerDown) {
        easeToward(t, 1, 0.07);
        if (phase !== "guide") { cue = "in"; flow = 1; }
      } else if (input === "tap" && phase === "listen" && holdAnchor != null) {
        easeToward(t, 0.1, 0.16);
        cue = "out";
        flow = -1;
      } else if (input === "tap" && phase === "listen" && taps.length) {
        const pat = tapPattern();
        const period = pat ? pat.period : 5;
        const u = (t - taps[taps.length - 1]) / period;
        const frac = Math.max(0, Math.min(u, 1));
        exp = 0.5 - 0.5 * Math.cos(2 * Math.PI * frac);
        cue = frac < 0.45 ? "in" : "out";
        flow = frac < 0.5 ? 1 : -1;
      }
      if (phase === "guide" && coach) {
        const ph = coach.phaseAt(Math.max(0, t - guideAt));
        lastPh = ph;
        if (fingerDown) {
          cue = "in";
          flow = 1;
        } else {
          exp = ph.expansion;
          cue = ph.phase;
          flow = ph.phase === "in" ? 1 : -1;
        }
      }
      prevTick = t;
      return snapshot();
    }
    function hard(t) {
      if (coach && Number.isFinite(t)) coach.hard(Math.max(0, t - (guideAt || t)));
      return snapshot();
    }
    function stay(t) {
      /* This practice only. The next one returns to chosenGoal. */
      goal = "stay";
      if (!coach) return snapshot();
      const rate = coach.state().rate;
      coach = SC.createCoach({ startRate: rate, targetRate: rate, startRatio: 1.3, cyclesPerStep: 3 });
      guideAt = Number.isFinite(t) ? t : lastT;
      lastPh = null;
      return snapshot();
    }

    return { start, stop, setGoal, setCalm, useTap, pushFrame, tap, holdDown, holdUp, abandonHold, tick, hard, stay, state: snapshot };
  }

  const createDuetSession = createStage1Session;
  g.DuetSession = { createDuetSession, createStage1Session };
  g.Stage1 = { createStage1Session };
  if (typeof module !== "undefined" && module.exports) module.exports = { createDuetSession, createStage1Session };
})(typeof globalThis !== "undefined" ? globalThis : this);
