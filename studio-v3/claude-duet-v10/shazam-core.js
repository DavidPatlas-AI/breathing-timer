/* BREATH OS — Shazam Edge Coach core.
 * Pure logic, no DOM. Works as a classic <script> (window.ShazamCore) and in Node (module.exports).
 * Research prototype: rhythm comes from the user's own marks (or a demo simulator, or an experimental
 * audio-envelope rate). Nothing here is a physiological or clinical measurement.
 */
(function (g) {
  "use strict";

  const LIMITS = { minRate: 4, maxRate: 20, minPeriod: 3, maxPeriod: 15 };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const median = a => { const s = [...a].sort((x, y) => x - y), i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const cv = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))) / m; };
  const round1 = x => Math.round(x * 10) / 10;

  /* ---------- 1. Rhythm learner: from inhale/exhale marks to a personal pattern ---------- */
  function createRhythmLearner(opts = {}) {
    const need = opts.cycles || 3;
    let marks = [];
    function reset() { marks = []; }
    function mark(kind, t) {
      if (!["in", "out"].includes(kind) || !Number.isFinite(t) || t < 0) return false;
      const last = marks[marks.length - 1];
      if (last && (t <= last.t || kind === last.kind || t - last.t < 0.35)) return false;
      if (last && t - last.t > 15) marks = []; // long gap: start over
      marks.push({ kind, t });
      if (marks.length > 40) marks = marks.slice(-40);
      return true;
    }
    function cycles() {
      const out = [];
      for (let i = 0; i + 2 < marks.length; i++) {
        const [a, b, c] = marks.slice(i, i + 3);
        if (a.kind === "in" && b.kind === "out" && c.kind === "in") {
          const period = c.t - a.t, inhale = b.t - a.t;
          if (period >= LIMITS.minPeriod && period <= LIMITS.maxPeriod && inhale >= 0.5 && period - inhale >= 0.5)
            out.push({ start: a.t, period, inhale, exhale: period - inhale });
        }
      }
      return out;
    }
    /* Pattern of the most recent `need` valid cycles. Returns null until enough, consistent data exists. */
    function pattern() {
      const cs = cycles().slice(-Math.max(need, 3));
      if (cs.length < need) return { ready: false, cycles: cs.length, need };
      const periods = cs.map(c => c.period), inhales = cs.map(c => c.inhale), exhales = cs.map(c => c.exhale);
      const period = median(periods), inhale = median(inhales), exhale = median(exhales);
      const stability = clamp(1 - cv(periods) * 2.5, 0, 1); // 1 = very steady
      return {
        ready: stability >= 0.35,
        cycles: cs.length, need,
        period: round1(period), rate: round1(60 / period),
        inhale: round1(inhale), exhale: round1(exhale),
        ratio: round1(exhale / inhale),          // exhale : inhale
        stability: Math.round(stability * 100) / 100,
        quality: stability >= 0.75 ? "steady" : stability >= 0.5 ? "variable" : stability >= 0.35 ? "irregular" : "unusable"
      };
    }
    function lastCycle() { const c = cycles(); return c[c.length - 1] || null; }
    function trailingInClosesCycle() {
      if (marks.length < 3) return false;
      const [a, b, c] = marks.slice(-3);
      if (a.kind !== "in" || b.kind !== "out" || c.kind !== "in") return false;
      const period = c.t - a.t, inhale = b.t - a.t;
      return period >= LIMITS.minPeriod && period <= LIMITS.maxPeriod && inhale >= 0.5 && period - inhale >= 0.5;
    }
    /* Drop only an inhale that has not already closed a breath. */
    function dropTrailingIn() {
      const last = marks[marks.length - 1];
      if (!last || last.kind !== "in" || trailingInClosesCycle()) return false;
      marks.pop();
      return true;
    }
    /* Record an inhale. An older open inhale that already closed a breath stays;
       a later press continues after a seal too short to count as its own breath. */
    function openInhale(t) {
      if (!Number.isFinite(t) || t < 0) return { ok: false, t };
      if (mark("in", t)) return { ok: true, t, adopted: false };
      const last = marks[marks.length - 1];
      if (!last || last.kind !== "in") return { ok: false, t };
      if (!(t > last.t)) return { ok: true, t: last.t, adopted: true };
      if (t - last.t > 15) {
        marks = [{ kind: "in", t }];
        return { ok: true, t, adopted: false };
      }
      const seal = last.t + 0.35;
      if (t - seal < 0.35) return { ok: true, t: last.t, adopted: true };
      marks.push({ kind: "out", t: seal });
      marks.push({ kind: "in", t });
      if (marks.length > 40) marks = marks.slice(-40);
      return { ok: true, t, adopted: false, sealed: true };
    }
    return { mark, pattern, cycles, lastCycle, reset, dropTrailingIn, openInhale, count: () => marks.length, marks: () => marks.slice() };
  }

  /* ---------- 2. Goals: practice profiles (not medical prescriptions) ---------- */
  const GOALS = {
    stay:   { id: "stay",   label: "להישאר בקצב שלי",   dir: 0 },
    slower: { id: "slower", label: "להאט בהדרגה",       dir: -1 },
    faster: { id: "faster", label: "להאיץ בהדרגה",      dir: +1 }
  };
  // Profiles echo the original 2022 idea (smoker → swimmer → wind player). Each is only a target pace + ratio.
  const PROFILES = [
    { id: "calm",    label: "ערב רגוע",        rate: 6,  ratio: 1.6, note: "נשיפה ארוכה, קצב איטי" },
    { id: "focus",   label: "ריכוז בעבודה",     rate: 8,  ratio: 1.2, note: "יציב ושקט" },
    { id: "swimmer", label: "כמו שחיין",       rate: 7,  ratio: 1.8, note: "שאיפה קצרה, נשיפה ארוכה" },
    { id: "wind",    label: "נגן כלי נשיפה",    rate: 5,  ratio: 2.5, note: "נשיפה ארוכה ומבוקרת" },
    { id: "wake",    label: "בוקר עירני",       rate: 14, ratio: 1.0, note: "האצה עדינה לפעילות" }
  ];

  function planTarget(pattern, goal, opts = {}) {
    const start = clamp(pattern.rate, LIMITS.minRate, LIMITS.maxRate);
    let target;
    if (Number.isFinite(opts.targetRate)) target = opts.targetRate;
    else if (goal === "slower") target = Math.max(start * 0.7, 6);
    else if (goal === "faster") target = Math.min(start * 1.3, 16);
    else target = start;
    target = clamp(round1(target), LIMITS.minRate, LIMITS.maxRate);
    // never ask for more than ~40% change in one session
    target = clamp(target, round1(start * 0.6), round1(start * 1.4));
    return { startRate: round1(start), targetRate: target };
  }

  /* ---------- 3. Coach: guides pace step by step and finds the user's edge ---------- */
  /*
   * The guide advances one small step (stepBpm) only after the user kept up for `cyclesPerStep` cycles.
   * If the user falls behind twice in a row, or presses "hard", the coach steps back and records the edge:
   * the pace at which the user stopped keeping up. It then holds there (no forcing past the edge).
   */
  function createCoach(cfg) {
    const o = Object.assign({ stepBpm: 0.5, cyclesPerStep: 3, followTol: 0.12, maxMinutes: 10 }, cfg);
    if (!Number.isFinite(o.startRate) || !Number.isFinite(o.targetRate)) throw new Error("startRate and targetRate required");
    let rate = clamp(o.startRate, LIMITS.minRate, LIMITS.maxRate);
    let ratio = clamp(o.startRatio || 1.3, 0.8, 3);
    const targetRatio = clamp(o.targetRatio || ratio, 0.8, 3);
    const dir = Math.sign(o.targetRate - rate);
    let phaseAcc = 0;          // continuous cycle count (integrated so rate changes are smooth)
    let lastT = null;
    let goodRun = 0, missRun = 0;
    let edge = null;           // {rate, at}
    let holding = false;       // true after edge found: stays at the last comfortable pace
    const log = [];            // {t, rate, follow}
    let cycleIndex = 0;

    function advanceClock(t) {
      if (lastT === null) lastT = t;
      const dt = clamp(t - lastT, 0, 1);
      lastT = t;
      phaseAcc += dt * rate / 60;
      const idx = Math.floor(phaseAcc);
      const newCycle = idx > cycleIndex;
      cycleIndex = idx;
      return newCycle;
    }
    function phaseAt(t) {
      const newCycle = advanceClock(t);
      const frac = phaseAcc - Math.floor(phaseAcc);
      const inFrac = 1 / (1 + ratio);
      const inside = frac < inFrac;
      const f = inside ? frac / inFrac : (frac - inFrac) / (1 - inFrac);
      const ease = (1 - Math.cos(Math.PI * f)) / 2;
      const period = 60 / rate;
      return {
        phase: inside ? "in" : "out",
        expansion: inside ? ease : 1 - ease,
        progress: f,
        remaining: inside ? (1 - f) * period * inFrac : (1 - f) * period * (1 - inFrac),
        inhaleSec: round1(period * inFrac), exhaleSec: round1(period * (1 - inFrac)),
        rate: round1(rate), cycle: cycleIndex, newCycle
      };
    }
    function done() { return dir === 0 ? false : (dir < 0 ? rate <= o.targetRate + 1e-9 : rate >= o.targetRate - 1e-9); }
    function stepToward() {
      if (holding || done()) return false;
      const next = rate + dir * o.stepBpm;
      rate = dir < 0 ? Math.max(next, o.targetRate) : Math.min(next, o.targetRate);
      // ratio eases toward target alongside pace
      ratio += (targetRatio - ratio) * 0.25;
      return true;
    }
    function stepBack(reason, t) {
      const prev = rate;
      if (dir !== 0) rate = clamp(rate - dir * o.stepBpm, LIMITS.minRate, LIMITS.maxRate);
      if (!edge) edge = { rate: round1(prev), at: t, reason };
      holding = true;
      goodRun = 0; missRun = 0;
      return round1(rate);
    }
    /* Report the user's completed cycle period (seconds) — from marks, simulator or audio rate. */
    function reportCycle(userPeriod, t) {
      const guidePeriod = 60 / rate;
      if (!Number.isFinite(userPeriod) || userPeriod <= 0) return { follow: null, action: "none" };
      const err = Math.abs(userPeriod - guidePeriod) / guidePeriod;
      const follow = err <= o.followTol;
      log.push({ t, rate: round1(rate), userRate: round1(60 / userPeriod), follow });
      let action = "hold";
      if (follow) {
        goodRun++; missRun = 0;
        if (goodRun >= o.cyclesPerStep) { goodRun = 0; if (stepToward()) action = "step"; }
      } else {
        missRun++; goodRun = 0;
        if (missRun >= 2) { stepBack("fell-behind", t); action = "edge"; }
      }
      return { follow, err: Math.round(err * 100) / 100, action, rate: round1(rate) };
    }
    function hard(t) { stepBack("user-hard", t); return round1(rate); }
    function release() { holding = false; } // user explicitly asks to try again past the edge
    function summary(totalSec) {
      return {
        startRate: round1(o.startRate), endRate: round1(rate), targetRate: round1(o.targetRate),
        reachedTarget: done(), edge, steps: log.filter((x, i) => i > 0 && x.rate !== log[i - 1].rate).length,
        cyclesFollowed: log.filter(x => x.follow).length, cyclesTotal: log.length,
        minutes: round1((totalSec || 0) / 60)
      };
    }
    return {
      phaseAt, reportCycle, hard, release, summary,
      state: () => ({ rate: round1(rate), ratio: round1(ratio), target: o.targetRate, dir, edge, holding, done: done(), goodRun, missRun }),
      log: () => log.slice(),
      maxSeconds: o.maxMinutes * 60
    };
  }

  /* ---------- 4. Demo breather: a simulated person with a comfort edge ---------- */
  function createDemoBreather(cfg = {}) {
    const o = Object.assign({ rate: 13, ratio: 1.3, jitter: 0.06, comfortMin: 7.5, comfortMax: 17, seed: 7 }, cfg);
    let s = o.seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    let next = 0, phase = "out", followRate = null;
    function setFollow(r) { followRate = r; }
    // Returns marks to emit up to time t.
    function tick(t) {
      const out = [];
      while (t >= next) {
        phase = phase === "in" ? "out" : "in";
        out.push({ kind: phase, t: next });
        let r = followRate == null ? o.rate : followRate;
        // beyond comfort the simulated person drifts back toward their natural pace
        if (r < o.comfortMin) r = o.comfortMin + (o.rate - o.comfortMin) * 0.35;
        if (r > o.comfortMax) r = o.comfortMax - (o.comfortMax - o.rate) * 0.35;
        const period = (60 / r) * (1 + (rnd() * 2 - 1) * o.jitter);
        const inFrac = 1 / (1 + o.ratio);
        next += phase === "in" ? period * inFrac : period * (1 - inFrac);
      }
      return out;
    }
    return { tick, setFollow };
  }

  /* ---------- 5. Session record (stored locally only with consent) ---------- */
  function makeRecord(pattern, summary, extra = {}) {
    return {
      v: "edge-1", at: new Date().toISOString(),
      source: extra.source || "manual",
      pattern: pattern && { rate: pattern.rate, inhale: pattern.inhale, exhale: pattern.exhale, ratio: pattern.ratio, stability: pattern.stability },
      goal: extra.goal || "stay", profile: extra.profile || null,
      summary, feel: extra.feel || null
    };
  }

  const api = { LIMITS, GOALS, PROFILES, createRhythmLearner, planTarget, createCoach, createDemoBreather, makeRecord, _util: { median, cv } };
  g.ShazamCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
