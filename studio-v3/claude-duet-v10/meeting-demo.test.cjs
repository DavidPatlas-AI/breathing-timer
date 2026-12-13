const fs = require("fs");
const path = require("path");
const SC = require("./shazam-core.js");
const { createMeetingDemo, BADGE } = require("./meeting-demo.js");

const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

const demo = createMeetingDemo({ ShazamCore: SC });
const at = t => demo.sample(t);

{
  const a = at(0), b = at(6), c = at(11.9);
  check("0–12 is listening at 16", a.stage === "listen" && b.stage === "listen" && c.stage === "listen");
  check("listening label", b.label === "מקשיב לקצב שלך");
  check("listening rate is 16", a.rate === 16 && b.rate === 16 && b.coachRate === 16);
}
{
  const a = at(12), b = at(16), c = at(21.9);
  check("12–22 breathes together", a.stage === "together" && b.stage === "together" && c.stage === "together");
  check("together label", b.label === "נושם איתך יחד");
  check("together stays on the detected 16", b.rate === 16 && b.coachRate === 16);
}
{
  const a = at(22), b = at(30), c = at(33.5), d = at(40), e = at(44.9);
  check("22–45 is the slow-down", [a, b, c, d, e].every(x => x.stage === "slow"));
  check("slow label", b.label === "מאט איתך בהדרגה");
  check("rate eases from 16 toward 11", a.rate === 16 && b.rate < 16 && b.rate > 11 && Math.abs(c.rate - 11) < 0.15);
  check("rate then eases from 11 toward 7", d.rate < 11 && d.rate > 7 && e.rate < d.rate && e.rate >= 7);
}
{
  const before = at(27.9), mid = at(28), later = at(38.9), end = at(39);
  check("Edge Coach holds 16 until the first waypoint", before.coachRate === 16);
  check("Edge Coach steps 16 to 11", mid.coachRate === 11);
  check("Edge Coach holds 11 until the second waypoint", later.coachRate === 11);
  check("Edge Coach steps 11 to 7", end.coachRate === 7);
}
{
  const rates = [];
  for (let t = 22; t <= 45; t += 0.5) rates.push(at(t).rate);
  let down = true;
  for (let i = 1; i < rates.length; i++) if (rates[i] > rates[i - 1] + 0.05) down = false;
  check("slow-down rate never climbs", down && rates[0] === 16 && rates[rates.length - 1] === 7);
}
{
  const done = at(45);
  check("45s ends the showcase", done.done === true && done.stage === "done");
  check("summary is 16 to 7 in 45 seconds", done.summary && done.summary.startRate === 16 && done.summary.endRate === 7 && done.summary.durationSec === 45);
  check("summary coach is at 7", done.coachRate === 7 && done.summary.coachRate === 7);
}
{
  const frames = [0, 6, 16, 30, 45].map(at);
  check("badge always says simulation", frames.every(f => f.badge === BADGE && f.badge === "מצב הדגמה (סימולציה)"));
  check("demo never claims to be the live microphone", frames.every(f => f.liveMic === false && f.source === "simulation"));
}
{
  const a = at(0.2), b = at(1.1);
  check("lungs move during the fast opening", Math.abs(a.expansion - b.expansion) > 0.05);
  const early = at(2), late = at(42);
  check("expansion stays inside 0..1", [early, late].every(f => f.expansion >= 0 && f.expansion <= 1));
}
{
  let threw = false;
  try { createMeetingDemo({ ShazamCore: null }); }
  catch (e) { threw = true; }
  check("demo refuses to run without the Edge Coach", threw);
}

const failed = results.filter(r => !r.ok);
const out = { suite: "meeting-demo", passed: results.length - failed.length, failed: failed.length, total: results.length, checks: results };
fs.writeFileSync(path.join(__dirname, "DEMO-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
