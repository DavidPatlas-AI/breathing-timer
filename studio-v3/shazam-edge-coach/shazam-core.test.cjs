// node shazam-core.test.cjs
const C = require("./shazam-core.js");
const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

// learner: steady 12 bpm, inhale 2s exhale 3s
{
  const L = C.createRhythmLearner();
  let t = 0;
  for (let i = 0; i < 5; i++) { L.mark("in", t); L.mark("out", t + 2); t += 5; }
  L.mark("in", t);
  const p = L.pattern();
  check("learner ready on steady rhythm", p.ready && p.rate === 12 && p.inhale === 2 && p.exhale === 3 && p.ratio === 1.5);
  check("learner quality steady", p.quality === "steady");
}
{
  const L = C.createRhythmLearner();
  L.mark("in", 0); L.mark("out", 2);
  check("learner waits for data", L.pattern().ready === false);
  check("rejects duplicate kind", L.mark("out", 3) === false);
  check("rejects bounce < 0.35s", L.mark("in", 2.1) === false);
  check("rejects non-finite", L.mark("in", NaN) === false);
}
{
  const L = C.createRhythmLearner();
  const periods = [3.2, 9, 4, 11, 3.5];
  let t = 0;
  for (const p of periods) { L.mark("in", t); L.mark("out", t + p * 0.4); t += p; }
  L.mark("in", t);
  const p = L.pattern();
  check("erratic rhythm not ready", p.ready === false);
}
{
  const L = C.createRhythmLearner();
  L.mark("in", 0); L.mark("out", 2); L.mark("in", 30);
  check("long gap resets", L.count() === 1);
}

// planTarget
{
  const p = { rate: 15 };
  const s = C.planTarget(p, "slower");
  check("slower target below start, within 40%", s.targetRate < 15 && s.targetRate >= 9);
  const f = C.planTarget({ rate: 10 }, "faster");
  check("faster target above start", f.targetRate > 10 && f.targetRate <= 14);
  const st = C.planTarget({ rate: 11 }, "stay");
  check("stay keeps pace", st.targetRate === 11);
  const lim = C.planTarget({ rate: 30 }, "stay");
  check("clamped to safe max", lim.startRate === 20);
  const prof = C.planTarget({ rate: 14 }, "slower", { targetRate: 5 });
  check("profile target capped by 40% rule", prof.targetRate >= 8.4);
}

// coach phase continuity
{
  const k = C.createCoach({ startRate: 12, targetRate: 12, startRatio: 1.5 });
  let prev = null, jump = 0;
  for (let t = 0; t < 30; t += 0.05) { const ph = k.phaseAt(t); if (prev !== null) jump = Math.max(jump, Math.abs(ph.expansion - prev)); prev = ph.expansion; }
  check("expansion is smooth", jump < 0.08);
  const k2 = C.createCoach({ startRate: 12, targetRate: 12, startRatio: 1.5 });
  let cycles = 0; for (let t = 0; t <= 60.1; t += 0.05) if (k2.phaseAt(t).newCycle) cycles++;
  check("12 bpm gives 12 cycles/min", cycles === 12);
}

// coach stepping and edge
{
  const k = C.createCoach({ startRate: 12, targetRate: 9, stepBpm: 0.5, cyclesPerStep: 3 });
  let t = 0;
  for (let i = 0; i < 3; i++) { t += 5; k.reportCycle(60 / k.state().rate, t); }
  check("steps after 3 followed cycles", k.state().rate === 11.5);
  for (let i = 0; i < 30; i++) { t += 5; k.reportCycle(60 / k.state().rate, t); }
  check("reaches target and stops there", k.state().rate === 9 && k.state().done);
}
{
  const k = C.createCoach({ startRate: 12, targetRate: 8, stepBpm: 0.5, cyclesPerStep: 2 });
  let t = 0;
  // user follows down to 10, then cannot go lower (keeps breathing at 10.5)
  for (let i = 0; i < 40; i++) {
    t += 5;
    const g = k.state().rate;
    const user = g >= 10 ? g : 11;
    k.reportCycle(60 / user, t);
  }
  const s = k.state();
  check("edge found where user fell behind", s.edge && s.edge.rate === 9.5 && s.edge.reason === "fell-behind");
  check("coach holds just above the edge", s.holding && s.rate === 10);
}
{
  const k = C.createCoach({ startRate: 10, targetRate: 13 });
  const r = k.hard(3);
  check("hard button steps back and records edge", r === 9.5 && k.state().edge.reason === "user-hard");
  k.release();
  check("release allows trying again", k.state().holding === false);
}
{
  let threw = false; try { C.createCoach({}); } catch (e) { threw = true; }
  check("coach validates config", threw);
}

// demo breather follows within comfort and drifts outside
{
  const d = C.createDemoBreather({ rate: 12, jitter: 0, comfortMin: 8 });
  d.setFollow(10);
  const marks = d.tick(60);
  const ins = marks.filter(m => m.kind === "in").map(m => m.t);
  const per = (ins[ins.length - 1] - ins[1]) / (ins.length - 2);
  check("demo follows guide inside comfort", Math.abs(per - 6) < 0.3);
  const d2 = C.createDemoBreather({ rate: 12, jitter: 0, comfortMin: 8 });
  d2.setFollow(5);
  const ins2 = d2.tick(60).filter(m => m.kind === "in").map(m => m.t);
  const per2 = (ins2[ins2.length - 1] - ins2[1]) / (ins2.length - 2);
  check("demo cannot follow beyond its edge", per2 < 60 / 5 * 0.8);
}

// end-to-end: demo + learner + coach finds the demo's edge
{
  const d = C.createDemoBreather({ rate: 14, jitter: 0.03, comfortMin: 9 });
  const L = C.createRhythmLearner();
  let t = 0;
  for (; t < 40; t += 0.1) d.tick(t).forEach(m => L.mark(m.kind, m.t));
  const p = L.pattern();
  const plan = C.planTarget(p, "slower", { targetRate: 6 });
  const k = C.createCoach({ startRate: plan.startRate, targetRate: plan.targetRate, cyclesPerStep: 2 });
  let lastCycleStart = L.lastCycle() && L.lastCycle().start;
  for (; t < 400; t += 0.1) {
    k.phaseAt(t);
    d.setFollow(k.state().rate);
    d.tick(t).forEach(m => L.mark(m.kind, m.t));
    const c = L.lastCycle();
    if (c && c.start !== lastCycleStart) { lastCycleStart = c.start; k.reportCycle(c.period, t); }
  }
  const s = k.state();
  check("e2e learns ~14 bpm", Math.abs(p.rate - 14) < 1.2);
  check("e2e finds edge near comfort limit", s.edge && s.edge.rate <= 10.5 && s.edge.rate >= 8);
  const sum = k.summary(t);
  check("summary has edge + steps", sum.edge && sum.steps > 0 && sum.minutes > 0);
  const rec = C.makeRecord(p, sum, { source: "demo", goal: "slower" });
  check("record holds no raw marks", !("marks" in rec) && rec.pattern.rate === p.rate);
}

const passed = results.filter(r => r.ok).length;
console.table(results);
console.log(`${passed}/${results.length} passed`);
require("fs").writeFileSync(__dirname + "/core-test-results.json", JSON.stringify({ passed, total: results.length, results }, null, 1));
if (passed !== results.length) process.exitCode = 1;
