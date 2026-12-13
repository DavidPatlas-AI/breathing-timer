import "./style.css";
import { createBreathEngine, createTapPace } from "./dsp/breath-engine.js";
import { createMicSession, startMicPipeline, unlockAudioContext } from "./audio/mic-pipeline.js";
import { CHIME_FREQ, playChime } from "./audio/chime.js";
import { GUIDE_CYCLES, PRESETS, chimeForTransition, guideFrame, idleBreath, paceSentence, phaseLabel } from "./guide.js";
import { mountLungs } from "./scene/lungs-stage.js";

const app = document.querySelector("#app");
const stage = mountLungs(document.querySelector("#lungs-stage"));
const waveCanvas = document.querySelector("#breath-wave");
const wave = Array.from({ length: 160 }, () => 0.16);

const engine = createBreathEngine();
const taps = createTapPace();
const micSession = createMicSession();

let audioCtx = null;
let micLive = false;
let mode = "home";
let guiding = false;
let guidePreset = PRESETS.relax;
let guideStartedAt = 0;
let lastGuidePhase = null;
let silentMs = 0;
let lastAudioAt = 0;
let measuredBpm = null;
let tapLevel = 0;
let tapTarget = 0;
let latestEnergy = 0;
let lastNow = 0;

const $ = (id) => document.getElementById(id);

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function gestureAudio() {
  if (!audioCtx) audioCtx = unlockAudioContext();
  else if (typeof audioCtx.resume === "function") void audioCtx.resume();
  return audioCtx;
}

function show(name) {
  mode = name;
  app.dataset.screen = name;
  for (const id of ["home", "listen", "tap", "guide"]) {
    $(`view-${id}`).hidden = id !== name;
  }
}

function pushWave(value) {
  wave.push(clamp(value, 0, 1));
  if (wave.length > 160) wave.shift();
}

function drawWave() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = waveCanvas.clientWidth || 300;
  const height = waveCanvas.clientHeight || 56;
  const pixelW = Math.floor(width * dpr);
  const pixelH = Math.floor(height * dpr);
  if (waveCanvas.width !== pixelW || waveCanvas.height !== pixelH) {
    waveCanvas.width = pixelW;
    waveCanvas.height = pixelH;
  }
  const ctx = waveCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  ctx.moveTo(0, height * 0.78);
  ctx.lineTo(width, height * 0.78);
  ctx.strokeStyle = "#e3eef6";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  wave.forEach((value, index) => {
    const x = (index / (wave.length - 1)) * width;
    const y = height * 0.78 - value * (height * 0.62);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#00a9b5";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

function listenCopy(snap) {
  if (snap.phase === "exhale") return "נשיפה מזוהה";
  if (snap.hearing) return "שומע נשימה...";
  if (snap.breathCount > 0 && snap.bpm == null) return "מחשב קצב...";
  return "שומע נשימה...";
}

function updateListen(snap) {
  $("phase-label").textContent = listenCopy(snap);
  if (snap.bpm != null) {
    measuredBpm = snap.bpm;
    $("bpm-readout").hidden = false;
    $("bpm-num").textContent = String(Math.round(snap.bpm));
    $("go-guide").hidden = false;
  }
  const now = performance.now();
  const dt = lastAudioAt ? now - lastAudioAt : 16;
  lastAudioAt = now;
  if (snap.nearSilent) silentMs += dt;
  else {
    silentMs = 0;
    $("silence-hint").hidden = true;
    $("hint-tap").hidden = true;
  }
  if (silentMs >= 6000) {
    $("silence-hint").hidden = false;
    $("hint-tap").hidden = false;
  }
}

function stopMic() {
  micSession.stop();
  micLive = false;
}

async function beginListen() {
  const attempt = micSession.start();
  micLive = false;
  engine.reset();
  silentMs = 0;
  lastAudioAt = 0;
  measuredBpm = null;
  latestEnergy = 0;
  $("bpm-readout").hidden = true;
  $("go-guide").hidden = true;
  $("silence-hint").hidden = true;
  $("hint-tap").hidden = true;
  $("phase-label").textContent = "שומע נשימה...";
  show("listen");
  const ctx = gestureAudio();
  if (!ctx) {
    if (attempt.isCurrent()) revealMicHelp();
    return;
  }
  try {
    const next = await startMicPipeline({
      audioContext: ctx,
      isCancelled: () => !attempt.isCurrent(),
      onFrame(energy) {
        if (mode !== "listen" || !attempt.isCurrent()) return;
        const snap = engine.push(performance.now(), energy);
        const floor = snap.floor ?? 0;
        const span = Math.max(floor * 3.4, 0.03);
        latestEnergy = clamp((snap.envelope - floor * 0.8) / span, 0, 1);
        updateListen(snap);
      },
    });
    if (!attempt.claim(next) || mode !== "listen") {
      if (attempt.isCurrent()) stopMic();
      return;
    }
    micLive = true;
  } catch {
    if (attempt.isCurrent() && mode === "listen") revealMicHelp();
  }
}

function revealMicHelp() {
  $("phase-label").textContent = "שומע נשימה...";
  $("silence-hint").hidden = false;
  $("hint-tap").hidden = false;
}

function openTap() {
  stopMic();
  taps.reset();
  tapLevel = 0;
  tapTarget = 0;
  $("tap-status").textContent = "הקש בכל נשיפה, בקצב שלך";
  $("tap-bpm").textContent = "";
  $("tap-to-guide").hidden = true;
  show("tap");
}

function openGuide() {
  stopMic();
  guiding = false;
  lastGuidePhase = null;
  $("summary").hidden = true;
  $("start-together").hidden = false;
  $("ring-wrap").hidden = true;
  $("pace-copy").textContent = paceSentence(measuredBpm);
  show("guide");
}

function setPreset(id) {
  guidePreset = PRESETS[id] || PRESETS.relax;
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(chip.dataset.preset === guidePreset.id));
  });
  if (guiding) {
    guideStartedAt = performance.now();
    lastGuidePhase = null;
  }
}

function startGuide() {
  guiding = true;
  guideStartedAt = performance.now();
  lastGuidePhase = null;
  $("summary").hidden = true;
  $("start-together").hidden = true;
  $("ring-wrap").hidden = false;
}

function stopGuide() {
  guiding = false;
  $("start-together").hidden = false;
  $("ring-wrap").hidden = true;
  $("summary").hidden = true;
}

const RING = 2 * Math.PI * 52;

function renderGuide(now) {
  const frame = guideFrame((now - guideStartedAt) / 1000, guidePreset);
  if (frame.cycleIndex >= GUIDE_CYCLES) {
    guiding = false;
    $("summary").hidden = false;
    $("ring-wrap").hidden = true;
    $("start-together").hidden = true;
    return 0;
  }
  const ring = $("ring-progress");
  ring.style.strokeDasharray = `${RING}`;
  ring.style.strokeDashoffset = `${RING * (1 - Math.min(1, frame.progress))}`;
  $("ring-label").textContent = phaseLabel(frame.phase);
  const cue = chimeForTransition(lastGuidePhase, frame);
  if (cue && $("chime").checked) playChime(audioCtx, CHIME_FREQ[cue]);
  lastGuidePhase = frame.phase;
  return frame.inhaleAmount;
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(48, lastNow ? now - lastNow : 16);
  lastNow = now;
  let inhale = idleBreath(now);

  if (mode === "listen") {
    inhale = micLive ? latestEnergy : idleBreath(now) * 0.35;
    pushWave(micLive ? 0.08 + latestEnergy * 0.9 : 0.1);
    stage.setInhale(inhale, false);
  } else if (mode === "tap") {
    tapLevel += (tapTarget - tapLevel) * (1 - Math.exp(-dt / 160));
    tapTarget *= Math.exp(-dt / 520);
    inhale = tapLevel;
    pushWave(0.1 + tapLevel * 0.85);
    stage.setInhale(inhale, false);
  } else if (mode === "guide" && guiding) {
    inhale = renderGuide(now);
    pushWave(0.1 + inhale * 0.75);
    stage.setInhale(inhale, true);
  } else {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    inhale = reduced ? 0.35 : idleBreath(now);
    pushWave(0.12 + inhale * 0.32);
    stage.setInhale(inhale, false);
  }
  drawWave();
}

$("cta-listen").addEventListener("click", () => {
  gestureAudio();
  void beginListen();
});

$("cta-tap").addEventListener("click", openTap);
$("hint-tap").addEventListener("click", openTap);
$("stop-listen").addEventListener("click", () => {
  stopMic();
  show("home");
});
$("stop-tap").addEventListener("click", () => show("home"));

$("sensitivity").addEventListener("click", () => {
  const next = engine.getSensitivity() === "high" ? "normal" : "high";
  engine.setSensitivity(next);
  const high = next === "high";
  $("sensitivity").textContent = high ? "רגישות: גבוהה" : "רגישות: רגילה";
  $("sensitivity").setAttribute("aria-pressed", String(high));
});

$("go-guide").addEventListener("click", openGuide);
$("tap-to-guide").addEventListener("click", openGuide);

$("tap-breath").addEventListener("click", () => {
  tapTarget = 1;
  const result = taps.tap(performance.now());
  if (result.bpm == null) {
    $("tap-status").textContent = result.count > 1 ? "מחשב קצב..." : "שומע נשימה...";
    $("tap-bpm").textContent = "";
    return;
  }
  measuredBpm = result.bpm;
  $("tap-status").textContent = "נשיפה מזוהה";
  $("tap-bpm").innerHTML = `<span class="bpm-num">${Math.round(result.bpm)}</span><span class="bpm-unit">נשימות בדקה</span>`;
  $("tap-to-guide").hidden = false;
});

$("start-together").addEventListener("click", () => {
  if ($("chime").checked) gestureAudio();
  startGuide();
});
$("summary-again").addEventListener("click", startGuide);
$("summary-finish").addEventListener("click", () => {
  stopGuide();
  show("home");
});
$("stop-guide").addEventListener("click", stopGuide);

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => setPreset(chip.dataset.preset));
});

$("chime").addEventListener("change", () => {
  if ($("chime").checked) gestureAudio();
});

$("privacy-open").addEventListener("click", () => $("privacy-dialog").showModal());
$("privacy-close").addEventListener("click", () => $("privacy-dialog").close());
$("privacy-dialog").addEventListener("click", (event) => {
  if (event.target === $("privacy-dialog")) $("privacy-dialog").close();
});

requestAnimationFrame(tick);
