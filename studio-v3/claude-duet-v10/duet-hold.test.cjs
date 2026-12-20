// node duet-hold.test.cjs
const fs = require("fs");
const path = require("path");
require("./shazam-core.js");
require("./breath-listen.js");
const { createDuetSession } = require("./duet-session.js");

const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

{
  const s = createDuetSession();
  s.start("tap");
  let st = s.holdDown(0);
  check("finger down opens the inhale immediately", st.fingerDown === true && st.expansion >= 0.74 && st.cue === "in");
  st = s.tick(0.25);
  check("the inhale keeps opening while the finger is down", st.fingerDown === true && st.expansion > 0.85);
  st = s.tick(1.1);
  check("a gap with no release does not cut the inhale", st.fingerDown === true && st.expansion > 0.9);
  st = s.holdUp(2);
  check("only the lift ends the inhale", st.fingerDown === false && st.cue === "out");
  st = s.tick(2.7);
  check("after the lift the lungs soften", st.expansion < 0.5 && st.phase === "listen");
  for (let i = 1; i < 4; i++) {
    s.holdDown(i * 5);
    s.holdUp(i * 5 + 2);
  }
  st = s.state();
  check("steady holds reach the Edge Coach", st.phase === "guide" && st.targetRate < 12 && st.targetRate >= 6);
  check("held rhythm is about 12 per minute", Math.abs(st.detectedRate - 12) < 0.8);
  const before = st.guideRate;
  st = s.hard(18);
  check("hard marks the edge and eases off", st.edge && st.edge.reason === "user-hard" && st.guideRate >= before);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(1);
  const stuck = s.holdUp(1.1);
  check("a twitch shorter than a breath does not count as exhale", stuck.breaths === 0 && stuck.fingerDown === false);
}

{
  const L = global.ShazamCore.createRhythmLearner();
  L.mark("in", 0);
  L.mark("out", 2);
  check("an inhale at the exhale's instant is rejected", L.mark("in", 2) === false);
  L.reset();
  L.mark("in", 0);
  check("an open inhale can be dropped", L.dropTrailingIn() === true && L.marks().length === 0);
  check("a dropped exhale is left in place", L.mark("out", 1) === true && L.dropTrailingIn() === false && L.marks().length === 1);
  L.reset();
  L.mark("in", 0);
  L.dropTrailingIn();
  check("the replacement inhale is kept", L.mark("in", 2) === true && L.mark("out", 4) === true);
  L.mark("in", 7);
  const cycle = L.cycles()[0];
  check("the recovered breath is a five second cycle", cycle && Math.abs(cycle.period - 5) < 0.01);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.tick(2);
  const dropped = s.abandonHold();
  check("a missed release does not invent an exhale", dropped.fingerDown === false && dropped.cue === "out" && dropped.breaths === 0);
  let st = s.holdDown(2);
  check("the new inhale opens at that same moment", st.fingerDown === true && st.expansion >= 0.74);
  s.holdUp(4);
  for (let i = 1; i < 4; i++) {
    s.holdDown(2 + i * 5);
    s.holdUp(4 + i * 5);
  }
  st = s.state();
  check("the recovered holds reach about 12 per minute", st.phase === "guide" && Math.abs(st.detectedRate - 12) < 0.8);
}

{
  const L = global.ShazamCore.createRhythmLearner();
  L.mark("in", 0);
  L.mark("out", 2);
  L.mark("in", 5);
  check("a finished breath is not dropped", L.dropTrailingIn() === false && L.cycles().length === 1 && Math.abs(L.cycles()[0].period - 5) < 0.01);
  const again = L.openInhale(5);
  check("a press at the same instant keeps that inhale", again.adopted === true && again.t === 5 && L.cycles().length === 1);
  const later = L.openInhale(12);
  const periods = L.cycles().map(c => c.period);
  check("a later press keeps the five second breath", later.ok === true && later.sealed === true && periods.length === 1 && Math.abs(periods[0] - 5) < 0.01);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.holdUp(2);
  s.holdDown(5);
  check("one held breath is counted", s.state().breaths >= 1);
  const kept = s.abandonHold();
  check("a missed release keeps the breath it already closed", kept.fingerDown === false && kept.breaths >= 1);
  s.holdDown(12);
  s.holdUp(14);
  check("the next press does not stretch that breath away", s.state().breaths >= 1);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.holdUp(2);
  s.holdDown(5);
  s.holdUp(5.2);
  const adopted = s.holdDown(5.5);
  check("a press that cannot mark still keeps the open breath", adopted.fingerDown === true && adopted.breaths >= 1);
  const missed = s.abandonHold();
  check("abandoning that press leaves the counted breath", missed.breaths >= 1 && missed.fingerDown === false);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.holdUp(0.2);
  s.holdDown(0.5);
  const twitch = s.holdUp(0.65);
  s.holdDown(4);
  check("two short taps do not close a breath", twitch.breaths === 0 && s.state().breaths === 0);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.holdUp(0.1);
  s.holdDown(0.5);
  s.holdUp(2);
  s.holdDown(5);
  check("a real hold after an adopted inhale still counts", s.state().breaths >= 1);
}

{
  const s = createDuetSession();
  s.start("tap");
  s.holdDown(0);
  s.holdUp(2);
  for (let i = 1; i <= 3; i++) {
    s.holdDown(i * 5);
    s.holdUp(i * 5 + 2);
  }
  const startRate = s.state().guideRate;
  check("guidance has started at the heard pace", s.state().phase === "guide" && startRate === 12);
  s.holdDown(20);
  s.holdUp(20.15);
  s.holdDown(20.65);
  s.holdUp(22);
  s.holdDown(25);
  s.holdUp(27);
  s.holdDown(30);
  const st = s.state();
  check("a brief re-press still counts as the full breath", st.phase === "guide" && st.guideRate < startRate && !st.edge);
}

const failed = results.filter(r => !r.ok);
const out = { suite: "duet-hold", passed: results.length - failed.length, failed: failed.length, total: results.length, checks: results };
fs.writeFileSync(path.join(__dirname, "HOLD-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
