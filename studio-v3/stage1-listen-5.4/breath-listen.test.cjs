// node breath-listen.test.cjs
const fs = require("fs");
const path = require("path");
const BL = require("./breath-listen.js");
const I = require("./intelligence.js");
const SC = require("./shazam-core.js");
const { createStage1Session } = require("./stage1-session.js");

const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

function replay(kind, opts) {
  const L = BL.createBreathListener();
  let last = null, peaks = 0, prev = 0, maxE = 0;
  const early = [];
  for (const f of BL.synthFrames(kind, opts)) {
    last = L.push(f);
    if (last.expansion > maxE) maxE = last.expansion;
    if (prev < 0.72 && last.expansion >= 0.72) peaks++;
    prev = last.expansion;
    if (f.t <= 4) early.push(last);
  }
  return { last, peaks, maxE, early: early[early.length - 1] };
}

function legacyOpened(kind) {
  return BL.synthFrames(kind).some(f => BL.legacyRmsExpansion(f.breath) > 0.8);
}

// --- the old failure -------------------------------------------------------
{
  const clicks = BL.synthFrames("clicks", { seconds: 36 });
  const old = I.signalWindow51(clicks.map(f => ({ t: f.t, v: Math.min(1, f.breath) })));
  check("old estimator calls a 5s click metronome a 12/min breath", old.ok === true && old.rate === 12);
  check("a single loud sample used to open the lungs fully", legacyOpened("spikes") && legacyOpened("clicks"));
}

// --- noise must not become breaths ----------------------------------------
{
  const s = replay("spikes");
  check("ambient spikes are not breaths", s.last.breaths === 0 && s.last.mode !== "follow" && s.last.ready === false);
  check("spikes do not move the lungs", s.peaks === 0 && s.maxE < 0.4);
  check("no cadence eventually offers tap", s.last.suggestTap === true && s.last.mode === "fallback");
  check("clicks are marked as background noise", s.last.ambient === "moderate");
}
{
  const s = replay("clicks");
  check("metronome clicks are not a breath rate", s.last.mode !== "follow" && s.last.rate == null && s.last.breaths === 0 && s.peaks === 0);
  check("clicks offer tap instead of a false rhythm", s.last.suggestTap === true);
}
{
  const s = replay("loud");
  check("continuous high-band noise falls back to tap", s.last.mode === "fallback" && s.last.ambient === "loud" && s.last.suggestTap === true && s.last.breaths === 0 && s.peaks === 0);
}
{
  const s = replay("irregular");
  check("irregular bursts are not a cadence", s.last.mode !== "follow" && s.last.breaths === 0 && s.peaks === 0);
}
{
  const s = replay("quiet");
  check("silence is not a breath", s.last.mode !== "follow" && s.last.breaths === 0);
}

// --- real cadences ---------------------------------------------------------
{
  const s = replay("breath");
  check("a 12/min breath is detected", s.last.mode === "follow" && s.last.ready && Math.abs(s.last.rate - 12) <= 0.6);
  check("lungs open once per breath, not on the room", s.peaks >= 3 && s.peaks <= 6);
  check("clean breath reads as a quiet room", s.last.ambient === "quiet" && s.last.suggestTap === false);
  check("the first seconds do not declare a breath", s.early.breaths === 0 && s.early.mode !== "follow" && s.early.expansion < 0.45);
}
{
  const s = replay("breath-spikes");
  check("breath plus spikes still reads about 12/min", s.last.mode === "follow" && s.last.ready && Math.abs(s.last.rate - 12) <= 1.2);
  check("spikes on top of a breath do not add lung opens", s.peaks >= 2 && s.peaks <= 6);
  check("spikes are labelled, and tap is not forced while the cadence holds", s.last.ambient === "moderate" && s.last.suggestTap === false);
}
{
  const s = replay("double");
  check("inhale and exhale humps count as one breath, not two", s.last.mode === "follow" && Math.abs(s.last.rate - 12) <= 0.8 && s.last.rate < 18);
}
{
  const s = replay("double", { bpm: 8, seconds: 56 });
  check("a slow double hump stays one breath, not two", s.last.mode === "follow" && Math.abs(s.last.rate - 8) <= 1 && s.last.rate < 12);
}
{
  const times = [];
  let at = 1, long = false;
  while (at < 48) { times.push(at); at += long ? 6 : 4; long = !long; }
  const frames = [];
  for (let t = 0; t <= 48; t = Math.round((t + 0.1) * 1000) / 1000) {
    let breath = 0.004;
    for (const c of times) {
      const d = Math.abs(t - c);
      if (d < 0.85) breath += 0.05 * (0.5 + 0.5 * Math.cos(Math.PI * d / 0.85));
    }
    frames.push({ t, breath, high: 0.001, broad: breath });
  }
  const L = BL.createBreathListener();
  let last = null;
  for (const f of frames) last = L.push(f);
  check("uneven single breaths are not folded to half rate", last.rate == null || last.rate > 9);
}
{
  const L = BL.createBreathListener();
  let reports = 0;
  for (const f of BL.synthFrames("breath", { seconds: 90, bpm: 12 })) {
    if (L.push(f).newBreath) reports++;
  }
  check("breath reports keep coming after the gap list is trimmed", reports >= 14);
}
{
  const L = BL.createBreathListener();
  const first = BL.synthFrames("double", { bpm: 12, seconds: 24 });
  const quiet = [];
  for (let t = 24.1; t < 30; t = Math.round((t + 0.1) * 1000) / 1000) quiet.push({ t, breath: 0.004, high: 0.001, broad: 0.004 });
  const second = BL.synthFrames("double", { bpm: 12, seconds: 28 }).map(f => ({ ...f, t: Math.round((f.t + 30) * 1000) / 1000 }));
  const intervals = [];
  let last = null;
  for (const f of first.concat(quiet, second)) {
    last = L.push(f);
    if (f.t >= 30 && last.newBreath && last.lastInterval != null) intervals.push(last.lastInterval);
  }
  check("after a dropout, reported breaths stay one cycle long", last.mode === "follow" && Math.abs(last.rate - 12) <= 1 && intervals.length >= 2 && intervals.every(x => x > 3.5 && x < 6.5));
}
{
  const s = replay("breath", { bpm: 10, seconds: 40, amp: 0.00008, floor: 0.000006 });
  check("detection does not depend on microphone gain", s.last.mode === "follow" && Math.abs(s.last.rate - 10) <= 0.8);
}
{
  const s = replay("breath", { bpm: 8, seconds: 48 });
  check("an 8/min breath is not doubled or dropped", s.last.mode === "follow" && Math.abs(s.last.rate - 8) <= 0.8);
}

// --- spectrum bands --------------------------------------------------------
{
  const n = 1024, sr = 48000, fft = 2048;
  const db = () => new Array(n).fill(-100);
  const low = db(); low[2] = 0;
  const mid = db(); mid[13] = 0;
  const hi = db(); hi[85] = 0;
  const a = BL.bandsFromSpectrum(low, sr, fft);
  const b = BL.bandsFromSpectrum(mid, sr, fft);
  const c = BL.bandsFromSpectrum(hi, sr, fft);
  check("rumble below 80 Hz stays out of the breath band", a.breath < b.breath * 0.25);
  check("120–900 Hz lands in the breath band", b.breath > c.breath * 3 && b.breath > a.breath * 3);
  check("speech-range energy lands in the high band", c.high > b.high * 3);
}

// --- bad input -------------------------------------------------------------
{
  const L = BL.createBreathListener();
  let threw = false;
  try { L.push(null); L.push({ t: "x", breath: 1 }); L.push({ t: 1, breath: NaN }); }
  catch (e) { threw = true; }
  const st = L.push({ t: 1, breath: -4, high: -1 });
  check("bad frames do not throw", !threw && st && st.breaths === 0);
}

// --- session: listen, then Edge Coach --------------------------------------
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic");
  let last;
  for (const f of BL.synthFrames("breath", { seconds: 36 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  check("a real cadence starts the coach toward a slower pace", last.phase === "guide" && last.targetRate < 12 && last.targetRate >= 7);
  check("guide source stays the acoustic cadence", last.source === "acoustic-cadence");
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic");
  let last;
  for (const f of BL.synthFrames("spikes", { seconds: 36 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  check("spikes never start guidance", last.phase === "listen" && last.suggestTap === true && last.breaths === 0 && last.expansion < 0.4);
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic", { goal: "stay" });
  let last;
  for (const f of BL.synthFrames("breath", { seconds: 36 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  check("stay keeps the heard pace as the target", last.phase === "guide" && last.targetRate === last.guideRate);
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("tap");
  let last;
  for (let i = 0; i < 5; i++) last = s.tap(i * 5);
  check("four steady taps learn 12/min and start guidance", last.phase === "guide" && Math.abs(last.detectedRate - 12) < 0.2 && last.targetRate < 12);
  const before = last.guideRate;
  const breaths = last.breaths;
  last = s.hard(20);
  check("hard records the edge and eases back up", last.edge && last.edge.reason === "user-hard" && last.guideRate > before);
  const bounced = s.tap(20.2);
  check("a bounce quicker than 0.8s is ignored", bounced.breaths === breaths);
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("demo", { rate: 14, seed: 4, jitter: 0.02 });
  let last;
  for (let t = 0; t <= 40; t += 0.05) last = s.tick(t);
  check("demo breather reaches guidance below its start", last.phase === "guide" && last.source === "demo" && last.targetRate < 14);
  last = s.stop();
  check("stop returns to idle and drops the coach", last.phase === "idle" && last.guideRate == null && last.stopReason === "stopped");
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC, maxSec: 600 });
  s.start("mic");
  s.pushFrame({ t: 0, breath: 0.01, high: 0, broad: 0.01 });
  const last = s.tick(601);
  check("a session stops at 10 minutes", last.phase === "idle" && last.stopReason === "max-time");
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic");
  let last;
  for (const f of BL.synthFrames("breath", { bpm: 5, seconds: 70 })) {
    s.pushFrame(f);
    last = s.tick(f.t);
  }
  check("a pace already under 6/min is held instead of sped up", last.phase === "guide" && last.goal === "stay" && last.targetRate <= last.detectedRate + 0.05);
}
{
  const s = createStage1Session({ BreathListen: BL, ShazamCore: SC });
  s.start("mic");
  s.useTap();
  const last = s.tap(3);
  check("fallback switches to taps", last.input === "tap" && last.phase === "listen");
}

const failed = results.filter(r => !r.ok);
const out = {
  suite: "breath-listen + stage1 session",
  file: "studio-v3/stage1-listen-5.4/breath-listen.test.cjs",
  at: new Date().toISOString(),
  passed: results.length - failed.length,
  failed: failed.length,
  total: results.length,
  checks: results
};
fs.writeFileSync(path.join(__dirname, "TEST-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
