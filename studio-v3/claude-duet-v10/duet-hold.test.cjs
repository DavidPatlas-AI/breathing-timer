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

const failed = results.filter(r => !r.ok);
const out = { suite: "duet-hold", passed: results.length - failed.length, failed: failed.length, total: results.length, checks: results };
fs.writeFileSync(path.join(__dirname, "HOLD-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
