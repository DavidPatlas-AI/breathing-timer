const fs = require("fs");
const path = require("path");
const Today = require("./today.js");
const Presets = require("./calm-presets.js");
const BL = require("./breath-listen.js");
const SC = require("./shazam-core.js");
const { createStage1Session } = require("./stage1-session.js");

const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

function memory() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v))
  };
}

{
  const s = memory();
  const day = new Date(2026, 11, 13, 9, 0, 0);
  const next = new Date(2026, 11, 14, 9, 0, 0);
  check("empty day is zero", Today.read(s, day).seconds === 0 && Today.read(s, day).fraction === 0);
  const a = Today.add(s, 60, day);
  check("a minute fills a third of the 3-minute ring", a.seconds === 60 && Math.abs(a.fraction - 1 / 3) < 0.001);
  const b = Today.add(s, 200, day);
  check("the ring caps its fraction at 1 and keeps the seconds", b.seconds === 260 && b.fraction === 1);
  check("a new day starts over", Today.read(s, next).seconds === 0);
  check("reset clears today", Today.reset(s, day).seconds === 0 && Today.read(s, day).seconds === 0);
  check("storage key is local", Today.KEY === "bos55-today-v1");
  check("a denied microphone adds no practice", Today.credit(8, null) === 0);
  check("practice is counted from the moment the mic is allowed", Today.credit(12, 5) === 7);
  check("an immediate grant counts the whole session", Today.credit(9, 0) === 9);
}

{
  const labels = Presets.PRESETS.map(p => p.label);
  check("four calm presets", labels.join("|") === "קוהרנטית 6/דקה|הרגעה 4-7-8|קופסה 4-4-4-4|לפני שינה");
  check("preset rates stay inside 4–20", Presets.PRESETS.every(p => p.rate >= 4 && p.rate <= 20));
}

{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.setCalm(Presets.byId("coherent").rate, Presets.byId("coherent").ratio);
  s.start("mic");
  let last;
  for (const f of BL.synthFrames("breath", { seconds: 36, bpm: 12 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  check("a chosen calm target is handed to the Edge Coach", last.phase === "guide" && last.calmTarget === 6 && last.targetRate < 12 && last.targetRate >= 7);
  check("the coach does not jump the whole way in one clamp", last.targetRate > 6);
}

{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  const relax = Presets.byId("relax478");
  const box = Presets.byId("box");
  s.setCalm(relax.rate, relax.ratio, relax.id);
  check("relax is selected by its own id", s.state().calmId === "relax478" && s.state().calmTarget === 6);
  s.setCalm(box.rate, box.ratio, box.id);
  check("box replaces relax even though both are 6 a minute", s.state().calmId === "box" && s.state().calmTarget === 6);
  s.stop();
  check("stopping clears the preset", s.state().calmId == null && s.state().calmTarget == null && s.state().chosenGoal === "slower");
}

{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic");
  let last;
  for (const f of BL.synthFrames("breath", { seconds: 36, bpm: 12 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  last = s.stay(40);
  check("staying with the heard pace is only this practice", last.goal === "stay" && last.chosenGoal === "slower");
  s.stop();
  check("stop returns to the chosen slower goal", s.state().goal === "slower" && s.state().calmTarget == null);
  s.start("mic");
  check("the next practice starts from the chosen goal", s.state().goal === "slower" && s.state().chosenGoal === "slower");
}

const failed = results.filter(r => !r.ok);
const out = { suite: "today + presets", passed: results.length - failed.length, failed: failed.length, total: results.length, checks: results };
fs.writeFileSync(path.join(__dirname, "TODAY-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
