import "./style.css";
import { createBreathEngine, createTapPace } from "./dsp/breath-engine.js";
import { createFeatureDetector, sensitivityRise } from "./dsp/mic-features.js";
import { createMicSession, startMicPipeline, unlockAudioContext } from "./audio/mic-pipeline.js";
import { createAmbience } from "./audio/ambience.js";
import { createBreathTone } from "./audio/breath-sound.js";
import { breathSpedUp, describeMic, echoSafeGain, headsetSinkId } from "./audio/headset.js";
import { createBreathPad } from "./audio/pad.js";
import { CHIME_FREQ, playChime, playSessionBell } from "./audio/chime.js";
import {
  activePreset,
  chimeForTransition,
  cycleLength,
  elapsedMinusPause,
  greeting,
  guideFrame,
  idleBreath,
  needsCaution,
  paceFromBpm,
  paceSentence,
  phaseLabel,
  protocolById,
  PROTOCOLS,
  voiceCue,
} from "./guide.js";
import {
  achievementStatus,
  clearHistory,
  loadState,
  rememberSession,
  sessionBreaths,
  saveState,
  sessionsToCsv,
  sessionsToJson,
  streak,
  updateSession,
  weeklyMinutes,
} from "./history.js";
import { launchPlan } from "./launch.js";
import { bellyBreathTotal, bellySampleCounts, calmStartBpm, createBellyDetector, followPace } from "./motion/belly.js";
import { mountLungs } from "./scene/lungs-stage.js";
import { ONBOARDING, calmScore, dailyRecommendation, protocolsForGoal, reminderIcs } from "./practice.js";
import { hebrewDuration, hebrewMinutes, hebrewSeconds, paintBreathPrint, printCaption, trendMath, trendSvg } from "./session-art.js";
import { isIos, speakHebrew, stopSpeech, vibrateSupported } from "./voice.js";

const app = document.querySelector("#app");
const stage = mountLungs(document.querySelector("#lungs-stage"));
const waveCanvas = document.querySelector("#breath-wave");
const wave = Array.from({ length: 160 }, () => 0.16);
const FEELINGS = ["😣", "😕", "😐", "🙂", "😄"];
const VIEWS = ["home", "exercises", "history", "settings", "listen", "tap", "guide", "summary", "diagnostics", "belly"];

const engine = createBreathEngine();
const taps = createTapPace();
const micSession = createMicSession();
const storage = browserStorage();

let store = loadState(storage);
let audioCtx = null;
let micLive = false;
let mode = "home";
let guiding = false;
let still = false;
let safetyHold = false;
let guidePreset = protocolById("relax");
let guideMinutes = 2;
let customBpm = 6;
let customRatio = 1.5;
let guideStartedAt = 0;
let listenStartedAt = 0;
let lastGuidePhase = null;
let cyclesDone = 0;
let silentMs = 0;
let lastAudioAt = 0;
let measuredBpm = null;
let tapLevel = 0;
let tapTarget = 0;
let latestEnergy = 0;
let lastNow = 0;
let lastSnap = null;
let feelingBefore = null;
let tapCount = 0;
let openRecordId = null;
let pendingCaution = null;
let pendingGuideSource = null;
let breathTone = null;
let ambience = null;
let diagText = "";
let micMuted = false;
const featureDet = createFeatureDetector();
let armGuide = false;
let breathPhase = "idle";
let breathProgress = 0;
let breathPad = null;
let headsetMode = false;
let headsetCalm = false;
let headsetRates = [];
let micLabel = "";
let guidePausedAt = null;
let guidePausedMs = 0;
let pausedInhale = 0.35;
let breathIntervals = [];
let cycleStartedAt = 0;
let goalFilter = "all";
let belly = null;
let bellyLive = false;
let bellyJoined = false;
let bellySnap = null;
let bellySamples = 0;
let bellyStarted = 0;
let bellyTimer = 0;
let togetherBpm = 10;
let togetherStep = 0;
let togetherStarted = 0;
let togetherPhase = null;
let lineUser = [];
let lineGuide = [];
let lineAt = 0;
let eyesOn = false;
let eyesTaps = 0;
let tapHolding = false;
let audioSinkTicket = 0;
let audioSinkChain = Promise.resolve();
let summaryRecord = null;

const $ = (id) => document.getElementById(id);

function browserStorage() {
  try {
    const probe = "__shazam_probe";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    const mem = new Map();
    return {
      getItem: (key) => (mem.has(key) ? mem.get(key) : null),
      setItem: (key, value) => mem.set(key, String(value)),
      removeItem: (key) => mem.delete(key),
    };
  }
}

function persist() {
  saveState(storage, store);
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function gestureAudio() {
  if (!audioCtx) audioCtx = unlockAudioContext();
  else if (typeof audioCtx.resume === "function") void audioCtx.resume();
  return audioCtx;
}

function applyChromeTheme() {
  document.documentElement.classList.toggle("night", store.night === true);
  document.documentElement.classList.toggle("large-text", store.largeText === true);
  document.documentElement.classList.toggle("reduced", motionReduced());
  document.querySelector(".stage-card")?.classList.toggle("line-hidden", store.lineHidden === true);
  const toggle = $("line-toggle");
  if (toggle) {
    toggle.textContent = store.lineHidden ? "הצג קו" : "הסתר קו";
    toggle.setAttribute("aria-pressed", String(store.lineHidden === true));
  }
}

function motionReduced() {
  if (store.reducedChoice === "on" || store.reducedMotion === true) return true;
  if (store.reducedChoice === "off") return false;
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

function ensureTone() {
  const ctx = gestureAudio();
  if (!ctx) return null;
  if (!breathTone) breathTone = createBreathTone(ctx);
  if (!breathPad) breathPad = createBreathPad(ctx);
  if (!ambience) ambience = createAmbience(ctx);
  return ctx;
}

function silenceBreath() {
  breathTone?.silence();
  breathPad?.silence();
}

function speakerListening() {
  return mode === "listen" && !headsetMode;
}

function applyAmbience() {
  if (speakerListening() || mode === "diagnostics" || document.hidden || guidePausedAt) {
    ambience?.stop();
    return;
  }
  if (store.ambience && store.ambience !== "off") {
    ambience?.set(store.ambience);
  } else {
    ambience?.stop();
  }
}

function syncChrome() {
  const live = mode === "listen" || mode === "tap" || (mode === "guide" && guiding) || (mode === "belly" && bellyLive);
  $("safety-open").hidden = !live;
  $("tabbar").hidden = live;
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.setAttribute("aria-current", tab.dataset.tab === mode ? "page" : "false");
  });
}

function releaseSafetyHold() {
  if (!safetyHold && !still) return;
  safetyHold = false;
  still = false;
  if (audioCtx && typeof audioCtx.resume === "function") void audioCtx.resume();
}

function show(name) {
  const leavingListen = mode === "listen" && name !== "listen";
  if (safetyHold || still) releaseSafetyHold();
  silenceBreath();
  if ((mode === "listen" || mode === "diagnostics") && name !== mode) stopMic();
  if (name !== "guide") {
    guiding = false;
    guidePausedAt = null;
  }
  if (name !== "belly") stopBelly();
  if (name !== "listen") headsetMode = false;
  if (leavingListen) void restoreDefaultSink();
  if (name !== "guide" && name !== "belly" && name !== "tap") setEyes(false);
  mode = name;
  app.dataset.screen = name;
  for (const id of VIEWS) {
    const view = $(`view-${id}`);
    if (view) view.hidden = id !== name;
  }
  syncChrome();
  if (name === "home") renderHomeExtras();
  if (name === "exercises") renderExercises();
  if (name === "history") renderHistory();
  if (name === "settings") renderSettings();
  applyChromeTheme();
  if (name !== "listen" && name !== "diagnostics") {
    $("mic-tips").hidden = true;
    $("cal-hint").hidden = true;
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
  if (snap.phase === "inhale" || snap.hearing) return "שומע נשימה...";
  if (snap.breathCount > 0 && snap.bpm == null) return "מחשב קצב...";
  return "שומע נשימה...";
}

function updateListen(snap) {
  lastSnap = snap;
  $("phase-label").textContent = listenCopy(snap);
  if (!snap.calibrated) {
    measuredBpm = null;
    $("bpm-readout").hidden = true;
    $("go-guide").hidden = true;
  } else if (snap.bpm != null) {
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
  $("cal-hint").hidden = snap.calibrated !== false;
  const deadMic = typeof snap.rmsDbfs === "number" && snap.rmsDbfs < -80;
  $("mic-tips").hidden = !(snap.calibrated && (deadMic || micMuted));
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
  if (safetyHold || still) return;
  const attempt = micSession.start();
  micLive = false;
  engine.reset();
  silentMs = 0;
  lastAudioAt = 0;
  measuredBpm = null;
  latestEnergy = 0;
  lastSnap = null;
  listenStartedAt = performance.now();
  $("bpm-readout").hidden = true;
  $("go-guide").hidden = true;
  $("silence-hint").hidden = true;
  $("hint-tap").hidden = true;
  $("phase-label").textContent = "שומע נשימה...";
  micMuted = false;
  headsetRates = [];
  headsetCalm = false;
  resetTogether(10);
  const keepHeadset = headsetMode;
  show("listen");
  headsetMode = keepHeadset;
  $("headset-note").hidden = !headsetMode;
  silenceBreath();
  ambience?.stop();
  featureDet.calibrate(performance.now());
  featureDet.setRiseDb(store.sensitivityDb || 6);
  const ctx = gestureAudio();
  if (!ctx) {
    if (attempt.isCurrent() && mode === "listen") startGuidedFrom("mic-denied");
    return;
  }
  try {
    const next = await startMicPipeline({
      audioContext: ctx,
      preferHeadset: headsetMode,
      isCancelled: () => !attempt.isCurrent(),
      onFrame(energy, detail) {
        if (mode !== "listen" || !attempt.isCurrent() || !detail) return;
        const snap = featureDet.push(performance.now(), {
          low: detail.low,
          mid: detail.mid,
          high: detail.high,
          rms: detail.rms,
          flatness: detail.flatness,
          rmsDbfs: detail.dbfs,
        });
        const combined = (detail.low || 0) + (detail.mid || 0);
        engine.push(performance.now(), combined);
        latestEnergy = clamp(combined * 12, 0, 1);
        micMuted = detail.muted === true;
        if (detail.label) micLabel = detail.label;
        if (headsetMode && snap.bpm != null) {
          headsetRates.push(snap.bpm);
          if (headsetRates.length > 6) headsetRates.shift();
          if (breathSpedUp(headsetRates) && !headsetCalm) beginHeadsetCalm(snap.bpm);
        }
        updateListen(snap);
      },
      onSample(detail) {
        if (!detail?.lost || mode !== "listen" || !attempt.isCurrent()) return;
        micMuted = detail.muted === true || detail.ended === true;
        if (detail.ended && document.visibilityState === "visible" && !safetyHold && !still) void beginListen();
        else $("mic-tips").hidden = false;
      },
    });
    if (!attempt.claim(next) || mode !== "listen") {
      if (attempt.isCurrent()) stopMic();
      return;
    }
    micLive = true;
    micLabel = next.label || micLabel;
    $("mic-used").textContent = describeMic(micLabel);
    if (headsetMode) {
      ensureTone();
      breathTone?.resume();
      breathPad?.resume();
      void routeHeadsetOutput(ctx);
    }
  } catch {
    if (attempt.isCurrent() && mode === "listen") startGuidedFrom("mic-denied");
  }
}

function enqueueSink(task) {
  audioSinkChain = audioSinkChain.then(task, task);
  return audioSinkChain;
}

async function routeHeadsetOutput(ctx) {
  if (!headsetMode || mode !== "listen" || typeof ctx?.setSinkId !== "function" || !navigator.mediaDevices?.enumerateDevices) return;
  const ticket = ++audioSinkTicket;
  let outputs = [];
  try {
    outputs = await navigator.mediaDevices.enumerateDevices();
  } catch {
    return;
  }
  const sinkId = headsetSinkId(outputs, ticket === audioSinkTicket && headsetMode && mode === "listen");
  if (!sinkId) return;
  await enqueueSink(async () => {
    if (ticket !== audioSinkTicket || !headsetMode || mode !== "listen") return;
    try {
      await ctx.setSinkId(sinkId);
    } catch {
      /* the phone may already be playing into connected headphones */
    }
  });
}

function restoreDefaultSink() {
  const ctx = audioCtx;
  audioSinkTicket += 1;
  if (!ctx || typeof ctx.setSinkId !== "function") return Promise.resolve();
  return enqueueSink(async () => {
    try {
      await ctx.setSinkId("");
    } catch {
      /* the default speaker is already selected */
    }
  });
}

function resetTogether(bpm = 10) {
  togetherBpm = Number.isFinite(bpm) ? bpm : 10;
  togetherStep = 0;
  togetherStarted = 0;
  togetherPhase = null;
}

function beginHeadsetCalm(bpm) {
  headsetCalm = true;
  resetTogether(calmStartBpm("headset", { heardBpm: bpm, fallback: 10 }));
}

function revealMicHelp() {
  $("phase-label").textContent = "שומע נשימה...";
  $("silence-hint").hidden = false;
  $("hint-tap").hidden = false;
}

function startGuidedFrom(source) {
  const plan = launchPlan(source);
  if (plan.requestMic) {
    gestureAudio();
    void beginListen();
    return;
  }
  armGuide = Boolean(plan.arm);
  if (plan.preset) guidePreset = protocolById(plan.preset);
  openGuide({ keepArm: armGuide });
  if (plan.note) $("pace-copy").textContent = plan.note;
  if (plan.start) {
    startGuide();
    if (plan.note) $("pace-copy").textContent = plan.note;
  }
}

function openTap(message) {
  stopMic();
  taps.reset();
  tapLevel = 0;
  tapTarget = 0;
  tapHolding = false;
  listenStartedAt = performance.now();
  tapCount = 0;
  breathIntervals = [];
  $("tap-status").textContent = message || "החזיקו בזמן השאיפה";
  $("tap-bpm").textContent = "";
  $("tap-to-guide").hidden = true;
  show("tap");
}

function stopBelly() {
  bellyLive = false;
  window.removeEventListener("devicemotion", onBellyMotion);
  if (bellyTimer) clearTimeout(bellyTimer);
  bellyTimer = 0;
}

function openBelly() {
  stopMic();
  stopBelly();
  headsetMode = false;
  bellyLive = false;
  bellyJoined = false;
  bellySnap = null;
  bellySamples = 0;
  $("belly-intro").hidden = false;
  $("belly-live").hidden = true;
  $("belly-status").textContent = "מכיילים. הישארו בשקט.";
  show("belly");
}

function fallbackToHold(message) {
  stopBelly();
  openTap(message || "בלי חיישן תנועה ממשיכים בהחזקה. החזיקו בזמן השאיפה.");
}

function onBellyMotion(event) {
  if (!bellySampleCounts({ live: bellyLive, resting: still || safetyHold })) return;
  const z = event.accelerationIncludingGravity?.z;
  if (!belly || !Number.isFinite(z)) return;
  bellySamples += 1;
  bellySnap = belly.feed(performance.now() / 1000, z);
  if (bellySnap.event === "inhale" && bellySnap.breaths >= 2) {
    const previous = breathIntervals.at(-1);
    if (bellySnap.bpm) breathIntervals.push(60 / bellySnap.bpm);
    else if (previous) breathIntervals.push(previous);
  }
}

async function startBelly() {
  gestureAudio();
  const Motion = window.DeviceMotionEvent;
  if (!Motion) {
    fallbackToHold();
    return;
  }
  if (typeof Motion.requestPermission === "function") {
    try {
      const result = await Motion.requestPermission();
      if (result !== "granted") {
        fallbackToHold("בלי אישור לחיישן ממשיכים בהחזקה. החזיקו בזמן השאיפה.");
        return;
      }
    } catch {
      fallbackToHold("בלי אישור לחיישן ממשיכים בהחזקה. החזיקו בזמן השאיפה.");
      return;
    }
  }
  belly = createBellyDetector();
  bellyLive = true;
  bellyJoined = false;
  bellySamples = 0;
  bellyStarted = performance.now();
  bellySnap = null;
  breathIntervals = [];
  togetherStep = 0;
  togetherPhase = null;
  $("belly-intro").hidden = true;
  $("belly-live").hidden = false;
  $("belly-status").textContent = "מכיילים. הישארו בשקט.";
  show("belly");
  bellyLive = true;
  syncChrome();
  window.addEventListener("devicemotion", onBellyMotion);
  bellyTimer = window.setTimeout(() => {
    if (bellyLive && bellySamples === 0) fallbackToHold();
  }, 2500);
}

function setEyes(on) {
  eyesOn = Boolean(on) && (guiding || bellyLive || mode === "tap" || headsetMode);
  $("eyes-overlay").hidden = !eyesOn;
  if (eyesOn) {
    ensureTone();
    speakHebrew("עוצמים עיניים. אני כאן", window.speechSynthesis);
  }
}

function bellySessionRecord(endedBy) {
  const elapsed = Math.max(0, Math.round((performance.now() - (bellyStarted || performance.now())) / 1000));
  const breaths = bellyBreathTotal(bellySnap?.breaths);
  return {
    elapsed,
    breaths,
    record: {
      protocolId: "belly",
      protocolLabel: "הטלפון על הבטן",
      startedAt: new Date(Date.now() - Math.max(elapsed, 1) * 1000).toISOString(),
      durationSec: Math.max(elapsed, 1),
      cycles: breaths,
      breaths,
      breathIntervals: breathIntervals.slice(),
      bpmBefore: togetherBpm,
      bpmPracticed: followPace(togetherBpm, togetherStep),
      feelingBefore: null,
      feelingAfter: null,
      endedBy,
    },
  };
}

function finishBelly(endedBy = "stop") {
  const { breaths, record } = bellySessionRecord(endedBy);
  stopBelly();
  silenceBreath();
  if (breaths <= 0) {
    show("home");
    return;
  }
  openSummary(record);
}

function joinBelly(now) {
  bellyJoined = true;
  togetherBpm = bellySnap?.bpm || 10;
  togetherStep = 0;
  togetherStarted = now;
  togetherPhase = null;
  cycleStartedAt = now;
  $("belly-status").textContent = "נושם איתך, ומאט בעדינות.";
  ensureTone();
  breathTone?.resume();
  if (store.breathPad) breathPad?.resume();
}

function openGuide(options = {}) {
  stopMic();
  guiding = false;
  lastGuidePhase = null;
  lastSnap = null;
  if (!options.keepArm) armGuide = false;
  $("guide-setup").hidden = false;
  $("ring-wrap").hidden = true;
  $("stop-guide").hidden = true;
  $("pace-copy").textContent = paceSentence(measuredBpm);
  applyPreset(guidePreset);
  show("guide");
}

function applyPreset(next) {
  guidePreset = next;
  guideMinutes = next.minutes || guideMinutes;
  document.querySelectorAll("[data-preset]").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(chip.dataset.preset === next.id));
  });
  document.querySelectorAll("[data-minutes]").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(Number(chip.dataset.minutes) === guideMinutes));
  });
  $("custom-pace").hidden = !next.custom;
  renderCustomReadout();
  if (guiding) {
    guideStartedAt = performance.now();
    lastGuidePhase = null;
    cyclesDone = 0;
  }
}

function choosePreset(id) {
  const next = protocolById(id);
  if (needsCaution(next, store.cautions)) {
    pendingCaution = next;
    pendingGuideSource = null;
    $("caution-dialog").showModal();
    return;
  }
  applyPreset(next);
}

function renderCustomReadout() {
  const pace = paceFromBpm(customBpm, customRatio);
  $("bpm-pick").textContent = String(pace.bpm);
  $("ratio-pick").textContent = String(pace.ratio);
  $("custom-readout").textContent = `שאיפה ${hebrewSeconds(pace.inhale)} · נשיפה ${hebrewSeconds(pace.exhale)}`;
}

function currentPreset(elapsed) {
  return activePreset(guidePreset, elapsed, guideMinutes * 60, { bpm: customBpm, ratio: customRatio });
}

function startGuide() {
  if (needsCaution(guidePreset, store.cautions)) {
    pendingCaution = guidePreset;
    pendingGuideSource = "start";
    $("caution-dialog").showModal();
    return;
  }
  armGuide = false;
  if (store.chime || store.voice || store.breathSound !== false || store.breathPad || (store.ambience && store.ambience !== "off")) gestureAudio();
  ensureTone();
  breathTone?.resume();
  if (store.breathPad) breathPad?.resume();
  applyAmbience();
  guiding = true;
  still = false;
  guidePausedAt = null;
  guidePausedMs = 0;
  guideStartedAt = performance.now();
  cycleStartedAt = guideStartedAt;
  lastGuidePhase = null;
  cyclesDone = 0;
  breathIntervals = [];
  eyesTaps = 0;
  $("eyes-overlay").dataset.taps = "0";
  $("guide-setup").hidden = true;
  $("ring-wrap").hidden = false;
  $("stop-guide").hidden = false;
  $("pause-guide").hidden = false;
  $("pause-guide").textContent = "להשהות";
  $("eyes-open").hidden = false;
  $("pace-copy").textContent = guidePreset.label;
  syncChrome();
}

function practicedBpm(preset) {
  if (preset.custom) return paceFromBpm(customBpm, customRatio).bpm;
  if (preset.progressive) return null;
  const cycle = cycleLength(preset);
  return cycle > 0 ? Math.round((60 / cycle) * 10) / 10 : null;
}

function paintSummaryPrint(record) {
  summaryRecord = record;
  const intervals = record.breathIntervals || [];
  const caption = printCaption({
    name: record.protocolLabel || "תרגול",
    durationSec: record.durationSec || 0,
    date: record.startedAt ? new Date(record.startedAt) : new Date(),
  });
  const showPrint = intervals.length > 0;
  $("breath-print").hidden = !showPrint;
  if (!showPrint) return;
  const canvas = $("print-canvas");
  paintBreathPrint(canvas.getContext("2d"), canvas.width, canvas.height, {
    intervals,
    endPace: record.bpmPracticed ?? record.bpmBefore,
    caption,
  });
  $("print-caption").textContent = `${caption.name} · ${caption.duration} · ${caption.date}`;
}

function openSummary(record) {
  const result = rememberSession(store, record);
  store = result.state;
  persist();
  openRecordId = result.saved?.id || null;
  const minutes = Math.floor(record.durationSec / 60);
  const seconds = record.durationSec % 60;
  $("summary-protocol").textContent = record.protocolLabel || "תרגול חופשי";
  $("summary-duration").textContent = `משך: ${hebrewDuration(record.durationSec)} (${minutes}:${String(seconds).padStart(2, "0")})`;
  paintSummaryPrint(record);
  $("summary-cycles").textContent = `מחזורים: ${record.cycles} · נשימות: ${record.breaths}`;
  const bits = [];
  if (record.bpmBefore != null) bits.push(`לפני: ${Math.round(record.bpmBefore)} נשימות בדקה`);
  if (record.bpmPracticed != null) bits.push(`בזמן התרגול: ${record.bpmPracticed} נשימות בדקה`);
  else if (record.progressive) bits.push("בזמן התרגול הנשיפה התארכה מ־4-6 אל 4-8");
  $("summary-bpm").textContent = bits.join(" · ");
  $("summary-saved").textContent = result.saved
    ? "הסיכום נשמר במכשיר."
    : "הסיכום לא נשמר — שמירת ההיסטוריה כבויה.";
  paintFeelings($("feeling-after"), record.feelingAfter, (value) => {
    if (!openRecordId) return;
    store = updateSession(store, openRecordId, { feelingAfter: value });
    persist();
  });
  show("summary");
}

function guideElapsedSec(now = performance.now()) {
  if (!guideStartedAt) return 0;
  return Math.max(0, Math.round(elapsedMinusPause(now, guideStartedAt, guidePausedAt, guidePausedMs) / 1000));
}

function finishGuide(endedBy) {
  silenceBreath();
  ambience?.stop();
  if (endedBy === "complete" && audioCtx && (store.breathSound !== false || store.chime)) playSessionBell(audioCtx);
  const elapsed = guideElapsedSec();
  const preset = currentPreset(elapsed);
  guiding = false;
  stopSpeech(window.speechSynthesis);
  openSummary({
    protocolId: guidePreset.id,
    protocolLabel: guidePreset.label,
    startedAt: new Date(Date.now() - elapsed * 1000).toISOString(),
    durationSec: elapsed,
    cycles: cyclesDone,
    breaths: sessionBreaths("guide", { cycles: cyclesDone }),
    breathIntervals,
    bpmBefore: measuredBpm,
    bpmPracticed: practicedBpm(preset),
    progressive: Boolean(guidePreset.progressive),
    feelingBefore,
    feelingAfter: null,
    endedBy,
  });
}

function finishListen(kind) {
  const elapsed = Math.max(0, Math.round((performance.now() - listenStartedAt) / 1000));
  const breaths = sessionBreaths(kind, { tapCount, listenBreaths: lastSnap?.breathCount || 0 });
  stopMic();
  if (breaths <= 0 && measuredBpm == null) {
    show("home");
    return;
  }
  openSummary({
    protocolId: kind,
    protocolLabel: kind === "tap" ? "הקשה בקצב" : "הקשבה",
    startedAt: new Date(Date.now() - elapsed * 1000).toISOString(),
    durationSec: elapsed,
    cycles: breaths,
    breaths,
    bpmBefore: measuredBpm,
    bpmPracticed: measuredBpm,
    feelingBefore: null,
    feelingAfter: null,
    endedBy: "stop",
  });
}

function openSafety() {
  const wasGuiding = guiding;
  const wasListening = mode === "listen" || mode === "tap";
  const wasBelly = mode === "belly" && bellyLive;
  guiding = false;
  still = true;
  stopMic();
  if (headsetMode) void restoreDefaultSink();
  stopSpeech(window.speechSynthesis);
  silenceBreath();
  ambience?.stop();
  if (audioCtx && typeof audioCtx.suspend === "function") void audioCtx.suspend();
  if (wasGuiding) {
    const elapsed = guideElapsedSec();
    if (elapsed > 0) {
      const preset = currentPreset(elapsed);
      const result = rememberSession(store, {
        protocolId: guidePreset.id,
        protocolLabel: guidePreset.label,
        startedAt: new Date(Date.now() - elapsed * 1000).toISOString(),
        durationSec: elapsed,
        cycles: cyclesDone,
        breaths: cyclesDone,
        bpmBefore: measuredBpm,
        bpmPracticed: practicedBpm(preset),
        feelingBefore,
        feelingAfter: null,
        endedBy: "safety",
      });
      store = result.state;
      persist();
    }
  } else if (wasListening) {
    const elapsed = Math.max(0, Math.round((performance.now() - listenStartedAt) / 1000));
    const breaths = sessionBreaths(mode, { tapCount, listenBreaths: lastSnap?.breathCount || 0 });
    if (breaths > 0) {
      const result = rememberSession(store, {
        protocolId: mode,
        protocolLabel: mode === "tap" ? "הקשה בקצב" : "הקשבה",
        startedAt: new Date(Date.now() - elapsed * 1000).toISOString(),
        durationSec: elapsed,
        cycles: breaths,
        breaths,
        bpmBefore: measuredBpm,
        bpmPracticed: null,
        endedBy: "safety",
      });
      store = result.state;
      persist();
    }
  } else if (wasBelly) {
    const { elapsed, breaths, record } = bellySessionRecord("safety");
    if (breaths > 0 && elapsed > 0) {
      const result = rememberSession(store, record);
      store = result.state;
      persist();
    }
    stopBelly();
  }
  safetyHold = true;
  $("safety-dialog").showModal();
}

function renderGuide(now) {
  if (guidePausedAt) return pausedInhale;
  const elapsed = elapsedMinusPause(now, guideStartedAt, guidePausedAt, guidePausedMs) / 1000;
  const preset = currentPreset(elapsed);
  const frame = guideFrame(elapsed, preset);
  if (lastGuidePhase && lastGuidePhase !== "inhale" && frame.phase === "inhale") {
    cyclesDone += 1;
    breathIntervals.push(frame.cycle || preset.cycle || cycleLength(preset));
  }
  if (elapsed >= guideMinutes * 60) {
    finishGuide("complete");
    return 0;
  }
  const ring = $("ring-progress");
  const RING = 2 * Math.PI * 52;
  ring.style.strokeDasharray = `${RING}`;
  ring.style.strokeDashoffset = `${RING * (1 - Math.min(1, frame.progress))}`;
  $("ring-label").textContent = phaseLabel(frame.phase);
  if (lastGuidePhase && lastGuidePhase !== frame.phase) {
    const cue = voiceCue(frame.phase);
    const spoken = (store.voice || eyesOn) && cue && speakHebrew(cue, window.speechSynthesis);
    const edge = chimeForTransition(lastGuidePhase, frame, Number.POSITIVE_INFINITY);
    const freq = edge ? CHIME_FREQ[edge] : CHIME_FREQ.hold;
    if (!spoken && (store.chime || store.voice) && (edge || frame.phase === "hold" || frame.phase === "holdAfter")) {
      playChime(audioCtx, freq);
    }
    if (store.vibrate && vibrateSupported() && typeof navigator.vibrate === "function") {
      navigator.vibrate(frame.phase === "inhale" ? 18 : 10);
    }
  }
  lastGuidePhase = frame.phase;
  breathPhase = frame.phase;
  breathProgress = frame.progress;
  pausedInhale = frame.inhaleAmount;
  if (eyesOn) $("eyes-phase").textContent = phaseLabel(frame.phase);
  return frame.inhaleAmount;
}

function renderTogether(now) {
  if (guidePausedAt) return pausedInhale;
  const preset = {
    inhale: (60 / togetherBpm) * 0.4,
    exhale: (60 / togetherBpm) * 0.6,
    hold: 0,
    holdAfter: 0,
  };
  const elapsed = (now - togetherStarted) / 1000;
  const frame = guideFrame(elapsed, preset);
  if (togetherPhase && togetherPhase !== "inhale" && frame.phase === "inhale") {
    togetherStep += 1;
    const kind = mode === "belly" ? "belly" : "headset";
    togetherBpm = followPace(
      calmStartBpm(kind, {
        bellyBpm: bellySnap?.bpm,
        heardBpm: lastSnap?.bpm ?? headsetRates.at(-1),
        fallback: togetherBpm,
      }),
      togetherStep,
    );
    togetherStarted = now;
  }
  if (togetherPhase && togetherPhase !== frame.phase && (eyesOn || headsetMode)) {
    const cue = voiceCue(frame.phase);
    if (cue) speakHebrew(cue, window.speechSynthesis);
    if (eyesOn) $("eyes-phase").textContent = phaseLabel(frame.phase);
  }
  togetherPhase = frame.phase;
  breathPhase = frame.phase;
  pausedInhale = frame.inhaleAmount;
  return frame.inhaleAmount;
}

function paintLungs(amount, phase, progress, immediate = false) {
  stage.setBreath({
    amount,
    phase,
    progress,
    airflow: store.airflow !== false && !motionReduced(),
    immediate: immediate || motionReduced(),
  });
}

function pushLines(user, guide) {
  const now = performance.now();
  if (now - lineAt < 50) return;
  lineAt = now;
  lineUser.push(user);
  lineGuide.push(guide);
  if (lineUser.length > 300) {
    lineUser.shift();
    lineGuide.shift();
  }
}

function drawLiveLine() {
  const canvas = $("live-line");
  if (!canvas || store.lineHidden) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth || 300;
  const height = canvas.clientHeight || 52;
  const pixelW = Math.floor(width * dpr);
  const pixelH = Math.floor(height * dpr);
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const stroke = (series, color, widthPx) => {
    if (series.length < 2) return;
    ctx.beginPath();
    series.forEach((value, index) => {
      const x = (index / (series.length - 1)) * width;
      const y = height - 6 - Math.min(1, Math.max(0, value)) * (height - 12);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  };
  stroke(lineGuide, "rgba(15, 37, 55, 0.55)", 4.5);
  stroke(lineGuide, "#ffffff", 2);
  stroke(lineUser, "#e45b8d", 2.6);
}

function playPracticeAudio(inhale, phase, now, { quiet = false, forcePad = false } = {}) {
  if (document.hidden || guidePausedAt || speakerListening()) {
    silenceBreath();
    return;
  }
  if (store.breathSound !== false && breathTone) {
    breathTone.update({
      expansion: inhale,
      phase,
      timeMs: now,
      enabled: true,
      gainScale: quiet ? 0.28 : 1,
    });
  } else breathTone?.silence();
  if ((store.breathPad || forcePad) && breathPad) {
    breathPad.update({
      expansion: inhale,
      phase,
      cycle: cyclesDone + togetherStep,
      enabled: true,
      gainCap: quiet ? echoSafeGain(inhale) : 0.045,
    });
  } else breathPad?.silence();
}

function glowEyes(amount) {
  const glow = $("eyes-glow");
  if (!glow || !eyesOn) return;
  glow.style.opacity = (0.15 + 0.7 * amount).toFixed(3);
  glow.style.transform = `scale(${(0.72 + 0.28 * amount).toFixed(3)})`;
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(48, lastNow ? now - lastNow : 16);
  lastNow = now;
  if (still) {
    paintLungs(0, "hold", 0, true);
    pushWave(0.08);
    drawWave();
    return;
  }
  let inhale = motionReduced() ? 0.35 : idleBreath(now);
  let guideLine = inhale;

  if (mode === "listen") {
    inhale = micLive ? latestEnergy : (motionReduced() ? 0.35 : idleBreath(now) * 0.35);
    guideLine = inhale;
    if (headsetMode && headsetCalm && !guidePausedAt) {
      if (!togetherStarted) togetherStarted = now;
      guideLine = renderTogether(now);
      playPracticeAudio(guideLine, breathPhase, now, { quiet: true, forcePad: true });
      if (store.voice || eyesOn) {
        /* voice cues are spoken inside renderTogether when the phase changes */
      }
    } else if (headsetMode) {
      playPracticeAudio(inhale, inhale > 0.55 ? "inhale" : "exhale", now, { quiet: true, forcePad: false });
    } else silenceBreath();
    pushWave(micLive ? 0.08 + latestEnergy * 0.9 : 0.1);
    paintLungs(inhale, "listen", inhale, motionReduced());
  } else if (mode === "tap") {
    tapLevel += (tapTarget - tapLevel) * (1 - Math.exp(-dt / 160));
    if (!tapHolding) tapTarget *= Math.exp(-dt / 520);
    inhale = tapLevel;
    guideLine = inhale;
    pushWave(0.1 + tapLevel * 0.85);
    paintLungs(inhale, "listen", inhale, false);
  } else if (mode === "belly" && bellyLive) {
    const user = bellySnap?.calibrated ? bellySnap.expansion : 0.35;
    if (bellyTimer && bellySamples > 0) {
      clearTimeout(bellyTimer);
      bellyTimer = 0;
    }
    if (bellySnap?.calibrated && !bellyJoined && bellySnap.breaths >= 2) joinBelly(now);
    if (!bellySnap?.calibrated) $("belly-status").textContent = "מכיילים. הישארו בשקט.";
    guideLine = bellyJoined ? renderTogether(now) : user;
    inhale = user;
    pushWave(0.1 + user * 0.8);
    paintLungs(inhale, breathPhase || "inhale", inhale, false);
    playPracticeAudio(guideLine, breathPhase || "inhale", now, { quiet: false, forcePad: false });
  } else if (mode === "guide" && guiding) {
    inhale = renderGuide(now);
    guideLine = inhale;
    pushWave(0.1 + inhale * 0.75);
    paintLungs(inhale, breathPhase, breathProgress, true);
    playPracticeAudio(inhale, breathPhase, now);
  } else {
    inhale = motionReduced() ? 0.35 : idleBreath(now);
    guideLine = inhale;
    pushWave(0.12 + inhale * 0.32);
    paintLungs(inhale, "idle", inhale, motionReduced());
  }
  pushLines(inhale, guideLine);
  drawLiveLine();
  glowEyes(inhale);
  drawWave();
}

function paintFeelings(root, selected, onPick) {
  root.innerHTML = "";
  FEELINGS.forEach((emoji, index) => {
    const value = index + 1;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "feel";
    button.textContent = emoji;
    button.setAttribute("aria-label", `הרגשה ${value} מתוך 5`);
    button.setAttribute("aria-pressed", String(selected === value));
    button.addEventListener("click", () => {
      onPick(value);
      paintFeelings(root, value, onPick);
    });
    root.appendChild(button);
  });
}

function renderExercises() {
  const grid = $("exercise-grid");
  grid.innerHTML = "";
  const protocols = protocolsForGoal(PROTOCOLS, goalFilter, store.favorites);
  if (!protocols.length) {
    grid.innerHTML = `<p class="hint">אין כאן תרגילים עדיין. סמנו כוכב על תרגיל שאהבתם.</p>`;
    return;
  }
  protocols.forEach((protocol) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tile";
    button.dataset.preset = protocol.id;
    button.innerHTML = `<span class="dot ${protocol.level}" aria-hidden="true"></span><span class="tile-title">${protocol.label}</span><span class="tile-detail">${protocol.detail}</span>`;
    button.addEventListener("click", () => {
      measuredBpm = null;
      if (needsCaution(protocol, store.cautions)) {
        pendingCaution = protocol;
        pendingGuideSource = "tile";
        $("caution-dialog").showModal();
        return;
      }
      applyPreset(protocol);
      startGuidedFrom("tile");
    });
    const row = document.createElement("div");
    row.className = "tile-row";
    const star = document.createElement("button");
    star.type = "button";
    star.className = "star";
    const favorite = store.favorites.includes(protocol.id);
    star.textContent = favorite ? "★" : "☆";
    star.setAttribute("aria-label", `מועדף ${protocol.label}`);
    star.setAttribute("aria-pressed", String(favorite));
    star.addEventListener("click", () => {
      const has = store.favorites.includes(protocol.id);
      const favorites = has ? store.favorites.filter((id) => id !== protocol.id) : [...store.favorites, protocol.id];
      store = { ...store, favorites };
      persist();
      renderExercises();
    });
    row.append(button, star);
    grid.appendChild(row);
  });
}

function renderHistory() {
  const now = new Date();
  const sessions = store.sessions;
  $("streak-num").textContent = String(streak(sessions, now));
  const cutoff = now.getTime() - 6 * 86400000;
  const weekCount = sessions.filter((item) => new Date(item.startedAt).getTime() >= cutoff).length;
  const latest = sessions.at(-1);
  $("score-num").textContent = String(calmScore({
    streak: streak(sessions, now),
    feelingBefore: latest?.feelingBefore ?? null,
    feelingAfter: latest?.feelingAfter ?? null,
    weekSessions: weekCount,
  }));
  const week = weeklyMinutes(sessions, now);
  const total = week.reduce((sum, day) => sum + day.minutes, 0);
  $("minutes-num").textContent = total > 0 && total < 10 ? String(Math.round(total * 10) / 10) : String(Math.round(total));
  const max = Math.max(1, ...week.map((day) => day.minutes));
  $("week-chart").innerHTML = week
    .map(
      (day) =>
        `<div class="week-col"><div class="week-bar" style="height:${Math.round(8 + (day.minutes / max) * 64)}px"></div><span>${day.label}</span></div>`,
    )
    .join("");
  $("badges").innerHTML = achievementStatus(sessions, now)
    .map((item) => `<li class="${item.earned ? "on" : ""}">${item.title}</li>`)
    .join("");
  $("session-log").innerHTML = sessions.length
    ? [...sessions]
        .reverse()
        .slice(0, 20)
        .map((item) => {
          const when = new Date(item.startedAt);
          const clock = `${when.getDate()}.${when.getMonth() + 1} · ${item.durationSec < 60 ? hebrewSeconds(item.durationSec) : hebrewMinutes(Math.max(1, Math.round(item.durationSec / 60)))}`;
          return `<li><strong>${item.protocolLabel || "תרגול"}</strong><span>${clock}</span></li>`;
        })
        .join("")
    : `<li class="empty">עדיין אין תרגולים שמורים</li>`;
}

function renderSettings() {
  $("consent").checked = store.consent !== false;
  $("chime").checked = Boolean(store.chime);
  $("voice").checked = Boolean(store.voice);
  $("vibrate").checked = Boolean(store.vibrate);
  $("airflow").checked = store.airflow !== false;
  $("breath-sound").checked = store.breathSound !== false;
  $("breath-pad").checked = store.breathPad === true;
  $("reduced-motion").checked = motionReduced();
  $("night").checked = store.night === true;
  $("large-text").checked = store.largeText === true;
  $("ambience").value = store.ambience || "off";
  $("vibrate-row").hidden = !vibrateSupported();
  stage.setAirflow(store.airflow !== false);
  applyChromeTheme();
}

function download(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}

function renderHomeExtras() {
  const rec = dailyRecommendation(new Date());
  $("recommend-title").textContent = rec.title;
  $("recommend-detail").textContent = rec.detail;
  $("recommend-start").dataset.preset = rec.preset;
  const last = store.sessions.at(-1);
  const known = last && PROTOCOLS.some((item) => item.id === last.protocolId);
  $("continue-last").hidden = !known;
  if (known) $("continue-last").dataset.preset = last.protocolId;
  const trend = trendMath(store.sessions);
  $("trend-card").hidden = !trend.show;
  if (trend.show) {
    $("trend-svg").innerHTML = trendSvg(trend.points);
    $("trend-copy").textContent = `בתחילת הסבב בערך ${trend.start} נשימות בדקה, ובסופו בערך ${trend.end}. ${trend.note}`;
  }
}

function paintShareCard(canvas, record) {
  const ctx = canvas.getContext("2d");
  canvas.width = 720;
  canvas.height = 960;
  ctx.fillStyle = "#f3f8fc";
  ctx.fillRect(0, 0, 720, 960);
  ctx.fillStyle = "#0077c8";
  ctx.font = "700 54px Heebo, sans-serif";
  ctx.direction = "rtl";
  ctx.fillText("שזם נשימות", 640, 180);
  ctx.fillStyle = "#0f2537";
  ctx.font = "500 36px Heebo, sans-serif";
  ctx.fillText(record.protocolLabel || "תרגול", 640, 280);
  ctx.fillStyle = "#4a6375";
  ctx.font = "400 28px Heebo, sans-serif";
  const minutes = Math.floor((record.durationSec || 0) / 60);
  const seconds = (record.durationSec || 0) % 60;
  ctx.fillText(`משך ${minutes}:${String(seconds).padStart(2, "0")}`, 640, 360);
  ctx.fillText(`נשימות ${record.breaths || 0}`, 640, 420);
  ctx.fillText("תרגול והרגעה. לא נשמר מידע אישי.", 640, 860);
}

let onboardIndex = 0;
function renderOnboard() {
  const card = ONBOARDING[onboardIndex];
  $("onboard-step").textContent = `${onboardIndex + 1} / ${ONBOARDING.length}`;
  $("onboard-title").textContent = card.title;
  $("onboard-body").textContent = card.body;
  $("onboard-back").hidden = onboardIndex === 0;
  $("onboard-next").textContent = onboardIndex === ONBOARDING.length - 1 ? "בואו נתחיל" : "הבא";
}
function openOnboard() {
  onboardIndex = 0;
  renderOnboard();
  if (!$("onboard-dialog").open) $("onboard-dialog").showModal();
}
function finishOnboard() {
  if (store.onboarded) return;
  store = { ...store, onboarded: true };
  persist();
}
function closeOnboard() {
  finishOnboard();
  closeDialog($("onboard-dialog"));
}

function renderDiag(detail, snap) {
  const settings = detail.settings || {};
  const db = Number(detail.dbfs);
  const bar = Number.isFinite(db) ? Math.max(0, Math.min(100, (db + 80) * 1.25)) : 0;
  $("diag-bar").style.width = `${bar}%`;
  diagText = [
    `permission: ${detail.permission || "unknown"}`,
    `audio: ${detail.state || ""} ${detail.sampleRate || ""}`,
    `echoCancellation: ${settings.echoCancellation}`,
    `noiseSuppression: ${settings.noiseSuppression}`,
    `autoGainControl: ${settings.autoGainControl}`,
    `sampleRate: ${settings.sampleRate || detail.sampleRate || ""}`,
    `device: ${settings.deviceId || ""} ${detail.label || ""}`,
    describeMic(detail.label || micLabel),
    `rms: ${Number.isFinite(db) ? db.toFixed(1) : ""} dBFS`,
    `peak: ${Number.isFinite(detail.peakDbfs) ? Number(detail.peakDbfs).toFixed(1) : ""} dBFS`,
    `low 80-350: ${(detail.low || 0).toFixed(5)}`,
    `mid 350-2800: ${(detail.mid || 0).toFixed(5)}`,
    `high 2800-8000: ${(detail.high || 0).toFixed(5)}`,
    `flatness: ${Number(detail.flatness || 0).toFixed(2)}`,
    `floor mid: ${snap?.floorMid ?? ""}`,
    `decision: ${snap?.decision || ""}`,
    `breaths: ${snap?.breathCount ?? 0}`,
  ].join("\n");
  $("diag-readout").textContent = diagText;
}

async function beginDiagnostics() {
  const attempt = micSession.start();
  show("diagnostics");
  silenceBreath();
  ambience?.stop();
  const ctx = gestureAudio();
  if (!ctx) {
    $("diag-readout").textContent = "אין AudioContext בדפדפן הזה.";
    return;
  }
  let permission = "unknown";
  try {
    const status = await navigator.permissions?.query?.({ name: "microphone" });
    permission = status?.state || permission;
  } catch {
    permission = "unavailable";
  }
  featureDet.calibrate(performance.now());
  try {
    const next = await startMicPipeline({
      audioContext: ctx,
      isCancelled: () => !attempt.isCurrent(),
      onSample(detail) {
        if (!attempt.isCurrent() || mode !== "diagnostics" || detail?.lost) return;
        const snap = featureDet.push(performance.now(), {
          low: detail.low,
          mid: detail.mid,
          high: detail.high,
          rms: detail.rms,
          flatness: detail.flatness,
          rmsDbfs: detail.dbfs,
        });
        renderDiag({ ...detail, permission }, snap);
      },
    });
    if (!attempt.claim(next) || mode !== "diagnostics") return;
  } catch (error) {
    if (attempt.isCurrent()) $("diag-readout").textContent = `לא הצלחנו לפתוח מיקרופון.\n${error?.name || "error"}`;
  }
}

$("greeting").textContent = `${greeting(new Date())} 👋`;
renderExercises();
paintFeelings($("feeling-before"), null, (value) => {
  feelingBefore = value;
});
renderSettings();
renderHomeExtras();
applyChromeTheme();
$("sensitivity-range").value = String(store.sensitivityDb || 6);
$("sensitivity-db").textContent = String(store.sensitivityDb || 6);
featureDet.setRiseDb(store.sensitivityDb || 6);
if (!store.onboarded) openOnboard();
if (isIos() && !store.hintDismissed && !window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone) {
  $("install-hint").hidden = false;
}

$("cta-listen").addEventListener("click", () => {
  headsetMode = false;
  gestureAudio();
  void beginListen();
});
$("cta-headset").addEventListener("click", () => {
  headsetMode = true;
  gestureAudio();
  void beginListen();
});
$("cta-belly").addEventListener("click", openBelly);
$("tips-belly").addEventListener("click", openBelly);
$("belly-start").addEventListener("click", () => {
  void startBelly();
});
$("belly-cancel").addEventListener("click", () => show("home"));
$("belly-stop").addEventListener("click", () => finishBelly("stop"));
$("cta-guide").addEventListener("click", () => startGuidedFrom("home"));
$("recommend-start").addEventListener("click", () => {
  measuredBpm = null;
  applyPreset(protocolById($("recommend-start").dataset.preset || "relax"));
  startGuidedFrom("home");
});
$("continue-last").addEventListener("click", () => {
  const id = $("continue-last").dataset.preset;
  if (!id || !protocolById(id).id) return;
  measuredBpm = null;
  applyPreset(protocolById(id));
  startGuidedFrom("home");
});
$("help-open").addEventListener("click", openOnboard);
$("open-help").addEventListener("click", openOnboard);
$("cta-tap").addEventListener("click", openTap);
$("hint-tap").addEventListener("click", openTap);
$("stop-listen").addEventListener("click", () => finishListen("listen"));
$("stop-tap").addEventListener("click", () => finishListen("tap"));

$("sensitivity-range").addEventListener("input", () => {
  const value = Number($("sensitivity-range").value);
  store = { ...store, sensitivityDb: value };
  persist();
  featureDet.setRiseDb(value);
  $("sensitivity-db").textContent = String(value);
});
$("calibrate-mic").addEventListener("click", () => {
  featureDet.calibrate(performance.now());
  measuredBpm = null;
  $("bpm-readout").hidden = true;
  $("go-guide").hidden = true;
});
$("sensitivity").addEventListener("click", () => {
  const next = engine.getSensitivity() === "high" ? "normal" : "high";
  engine.setSensitivity(next);
  const rise = sensitivityRise(featureDet.getRiseDb(), next);
  featureDet.setRiseDb(rise);
  const applied = featureDet.getRiseDb();
  store = { ...store, sensitivityDb: applied };
  persist();
  $("sensitivity-range").value = String(applied);
  $("sensitivity-db").textContent = String(applied);
  const high = next === "high";
  $("sensitivity").textContent = high ? "רגישות: גבוהה" : "רגישות: רגילה";
  $("sensitivity").setAttribute("aria-pressed", String(high));
});

$("go-guide").addEventListener("click", openGuide);
$("tap-to-guide").addEventListener("click", openGuide);
function countTap() {
  tapTarget = 1;
  const result = taps.tap(performance.now());
  tapCount = result.count;
  if (result.bpm == null) {
    $("tap-status").textContent = result.count > 1 ? "מחשב קצב..." : "שומע נשימה...";
    $("tap-bpm").textContent = "";
    return;
  }
  measuredBpm = result.bpm;
  $("tap-status").textContent = "נשיפה מזוהה";
  $("tap-bpm").innerHTML = `<span class="bpm-num">${Math.round(result.bpm)}</span><span class="bpm-unit">נשימות בדקה</span>`;
  $("tap-to-guide").hidden = false;
}
$("tap-breath").addEventListener("pointerdown", (event) => {
  tapHolding = true;
  tapTarget = 1;
  event.currentTarget.setPointerCapture?.(event.pointerId);
});
$("tap-breath").addEventListener("pointerup", () => {
  tapHolding = false;
  countTap();
});
$("tap-breath").addEventListener("pointercancel", () => {
  tapHolding = false;
});

$("start-together").addEventListener("click", startGuide);
$("summary-again").addEventListener("click", () => {
  openGuide();
});
$("summary-finish").addEventListener("click", () => show("home"));
$("pause-guide").addEventListener("click", () => {
  if (!guiding) return;
  if (!guidePausedAt) {
    guidePausedAt = performance.now();
    silenceBreath();
    stopSpeech(window.speechSynthesis);
    applyAmbience();
    $("pause-guide").textContent = "להמשיך";
    return;
  }
  guidePausedMs += performance.now() - guidePausedAt;
  guidePausedAt = null;
  $("pause-guide").textContent = "להשהות";
  breathTone?.resume();
  if (store.breathPad) breathPad?.resume();
  applyAmbience();
});
$("eyes-open").addEventListener("click", () => setEyes(true));
$("eyes-back").addEventListener("pointerdown", (event) => event.stopPropagation());
$("eyes-back").addEventListener("click", () => setEyes(false));
$("eyes-overlay").addEventListener("pointerdown", (event) => {
  if (event.target.closest("button")) return;
  eyesTaps += 1;
  $("eyes-overlay").dataset.taps = String(eyesTaps);
  if (mode === "tap") countTap();
  else tapTarget = 1;
});
$("line-toggle").addEventListener("pointerdown", (event) => event.stopPropagation());
$("line-toggle").addEventListener("click", (event) => {
  event.stopPropagation();
  store = { ...store, lineHidden: !store.lineHidden };
  persist();
  applyChromeTheme();
});
document.querySelectorAll("[data-goal]").forEach((chip) => {
  chip.addEventListener("click", () => {
    goalFilter = chip.dataset.goal || "all";
    document.querySelectorAll("[data-goal]").forEach((item) => {
      item.setAttribute("aria-pressed", String(item === chip));
    });
    renderExercises();
  });
});
$("print-open").addEventListener("click", () => {
  if (!summaryRecord) return;
  const canvas = $("print-large");
  const caption = printCaption({
    name: summaryRecord.protocolLabel,
    durationSec: summaryRecord.durationSec,
    date: summaryRecord.startedAt ? new Date(summaryRecord.startedAt) : new Date(),
  });
  paintBreathPrint(canvas.getContext("2d"), canvas.width, canvas.height, {
    intervals: summaryRecord.breathIntervals || [],
    endPace: summaryRecord.bpmPracticed ?? summaryRecord.bpmBefore,
    caption,
  });
  $("print-meta").textContent = `${caption.name} · ${caption.duration} · ${caption.date}`;
  $("print-dialog").showModal();
});
$("print-close").addEventListener("click", () => closeDialog($("print-dialog")));
$("print-share").addEventListener("click", async () => {
  if (!summaryRecord) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const caption = printCaption({
    name: summaryRecord.protocolLabel,
    durationSec: summaryRecord.durationSec,
    date: summaryRecord.startedAt ? new Date(summaryRecord.startedAt) : new Date(),
  });
  paintBreathPrint(canvas.getContext("2d"), 1080, 1350, {
    intervals: summaryRecord.breathIntervals || [],
    endPace: summaryRecord.bpmPracticed ?? summaryRecord.bpmBefore,
    caption,
  });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return;
  const file = new File([blob], "tviyat-neshima.png", { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "טביעת נשימה" });
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "tviyat-neshima.png";
  link.click();
  URL.revokeObjectURL(url);
});
$("stop-guide").addEventListener("click", () => {
  if (!guiding) {
    show("home");
    return;
  }
  finishGuide("stop");
});

document.querySelectorAll("#view-guide [data-preset]").forEach((chip) => {
  chip.addEventListener("click", () => choosePreset(chip.dataset.preset));
});
document.querySelectorAll("[data-minutes]").forEach((chip) => {
  chip.addEventListener("click", () => {
    guideMinutes = Number(chip.dataset.minutes);
    document.querySelectorAll("[data-minutes]").forEach((item) => {
      item.setAttribute("aria-pressed", String(Number(item.dataset.minutes) === guideMinutes));
    });
    if (armGuide && !guiding) startGuide();
  });
});

$("bpm-range").addEventListener("input", () => {
  customBpm = Number($("bpm-range").value);
  renderCustomReadout();
});
$("ratio-range").addEventListener("input", () => {
  customRatio = Number($("ratio-range").value);
  renderCustomReadout();
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => show(tab.dataset.tab));
});

function bindToggle(id, key) {
  $(id).addEventListener("change", () => {
    store = { ...store, [key]: $(id).checked };
    persist();
    if ((key === "chime" || key === "voice") && $(id).checked) gestureAudio();
  });
}
bindToggle("consent", "consent");
bindToggle("chime", "chime");
bindToggle("voice", "voice");
bindToggle("vibrate", "vibrate");
bindToggle("airflow", "airflow");
$("airflow").addEventListener("change", () => stage.setAirflow($("airflow").checked));
bindToggle("breath-sound", "breathSound");
bindToggle("breath-pad", "breathPad");
$("breath-pad").addEventListener("change", () => {
  if ($("breath-pad").checked) {
    ensureTone();
    breathPad?.resume();
  } else breathPad?.silence();
});
$("reduced-motion").addEventListener("change", () => {
  const on = $("reduced-motion").checked;
  store = { ...store, reducedMotion: on, reducedChoice: on ? "on" : "off" };
  persist();
  applyChromeTheme();
  stage.setAirflow(store.airflow !== false && !motionReduced());
});
$("breath-sound").addEventListener("change", () => {
  if (!$("breath-sound").checked) silenceBreath();
  else breathTone?.resume();
});
bindToggle("night", "night");
$("night").addEventListener("change", applyChromeTheme);
bindToggle("large-text", "largeText");
$("large-text").addEventListener("change", applyChromeTheme);
$("ambience").addEventListener("change", () => {
  store = { ...store, ambience: $("ambience").value };
  persist();
  if (store.ambience !== "off") ensureTone();
  applyAmbience();
});

$("export-json").addEventListener("click", () => {
  download("shazam-neshimot.json", sessionsToJson(store.sessions), "application/json");
});
$("export-csv").addEventListener("click", () => {
  download("shazam-neshimot.csv", sessionsToCsv(store.sessions), "text/csv");
});
$("delete-open").addEventListener("click", () => $("delete-dialog").showModal());
$("delete-cancel").addEventListener("click", () => closeDialog($("delete-dialog")));
$("delete-confirm").addEventListener("click", () => {
  store = clearHistory(store);
  persist();
  closeDialog($("delete-dialog"));
  renderHistory();
});

function focusHome() {
  const target = $("cta-listen");
  if (target && !target.hidden) target.focus();
}

function dismissSafety() {
  if (!safetyHold) return;
  show("home");
  focusHome();
}

function closeSafetySheet() {
  const dialog = $("safety-dialog");
  const pending = safetyHold;
  if (dialog.open) dialog.close();
  dismissSafety();
  if (pending) setTimeout(focusHome, 0);
}

$("safety-open").addEventListener("click", openSafety);
$("safety-close").addEventListener("click", closeSafetySheet);
$("safety-dialog").addEventListener("close", () => {
  const pending = safetyHold;
  dismissSafety();
  if (pending) setTimeout(focusHome, 0);
});
$("caution-ok").addEventListener("click", () => {
  if (pendingCaution) {
    store = { ...store, cautions: { ...store.cautions, [pendingCaution.id]: true } };
    persist();
    applyPreset(pendingCaution);
    const source = pendingGuideSource;
    pendingCaution = null;
    pendingGuideSource = null;
    if (source === "start") startGuide();
    else if (source) startGuidedFrom(source);
    else if (mode !== "guide") openGuide();
  }
  closeDialog($("caution-dialog"));
});
$("caution-no").addEventListener("click", () => {
  pendingCaution = null;
  pendingGuideSource = null;
  armGuide = false;
  closeDialog($("caution-dialog"));
});
$("caution-dialog").addEventListener("close", () => {
  if (!pendingCaution && pendingGuideSource == null) return;
  pendingCaution = null;
  pendingGuideSource = null;
  armGuide = false;
});
$("install-dismiss").addEventListener("click", () => {
  store = { ...store, hintDismissed: true };
  persist();
  $("install-hint").hidden = true;
});
$("privacy-open").addEventListener("click", () => $("privacy-dialog").showModal());
$("about-privacy").addEventListener("click", () => $("privacy-dialog").showModal());
$("privacy-close").addEventListener("click", () => closeDialog($("privacy-dialog")));
["privacy-dialog", "safety-dialog", "caution-dialog", "delete-dialog"].forEach((id) => {
  $(id).addEventListener("click", (event) => {
    if (event.target !== $(id)) return;
    if (id === "safety-dialog") closeSafetySheet();
    else closeDialog($(id));
  });
});

$("onboard-next").addEventListener("click", () => {
  if (onboardIndex >= ONBOARDING.length - 1) closeOnboard();
  else {
    onboardIndex += 1;
    renderOnboard();
  }
});
$("onboard-back").addEventListener("click", () => {
  onboardIndex = Math.max(0, onboardIndex - 1);
  renderOnboard();
});
$("onboard-skip").addEventListener("click", closeOnboard);
$("onboard-dialog").addEventListener("close", finishOnboard);
let swipeX = null;
$("onboard-dialog").addEventListener("pointerdown", (event) => {
  swipeX = event.clientX;
});
$("onboard-dialog").addEventListener("pointerup", (event) => {
  if (swipeX == null) return;
  const dx = event.clientX - swipeX;
  swipeX = null;
  if (dx < -48 && onboardIndex < ONBOARDING.length - 1) {
    onboardIndex += 1;
    renderOnboard();
  } else if (dx > 48 && onboardIndex > 0) {
    onboardIndex -= 1;
    renderOnboard();
  }
});
$("open-diagnostics").addEventListener("click", () => {
  void beginDiagnostics();
});
$("diag-start").addEventListener("click", () => {
  void beginDiagnostics();
});
$("diag-back").addEventListener("click", () => show("settings"));
$("diag-copy").addEventListener("click", async () => {
  const text = diagText || $("diag-readout").textContent || "";
  try {
    await navigator.clipboard?.writeText(text);
    $("diag-copy").textContent = "הועתק";
  } catch {
    $("diag-readout").textContent = text;
  }
});
$("save-ics").addEventListener("click", () => {
  download("shazam-neshimot.ics", reminderIcs({ hour: 21, minute: 0 }), "text/calendar");
});
$("enable-notify").addEventListener("click", async () => {
  if (!("Notification" in window)) return;
  try {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      new Notification("שזם נשימות", { body: "תזכורת לתרגול קצר. הכל נשאר במכשיר." });
    }
  } catch {
    /* notifications are optional */
  }
});
$("summary-share").addEventListener("click", () => {
  const canvas = document.createElement("canvas");
  paintShareCard(canvas, {
    protocolLabel: $("summary-protocol").textContent,
    durationSec: 0,
    breaths: 0,
  });
  const match = ($("summary-duration").textContent || "").match(/(\d+):(\d+)/);
  const breaths = Number(($("summary-cycles").textContent || "").match(/נשימות: (\d+)/)?.[1] || 0);
  paintShareCard(canvas, {
    protocolLabel: $("summary-protocol").textContent,
    durationSec: match ? Number(match[1]) * 60 + Number(match[2]) : 0,
    breaths,
  });
  canvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], "shazam-neshimot.png", { type: "image/png" });
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: "שזם נשימות" });
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shazam-neshimot.png";
    link.click();
    URL.revokeObjectURL(url);
  });
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    silenceBreath();
    ambience?.stop();
    return;
  }
  if (safetyHold || still) return;
  breathTone?.resume();
  if (mode === "listen") void beginListen();
  if (mode === "guide" && guiding) applyAmbience();
});
document.addEventListener("pagehide", () => {
  silenceBreath();
  ambience?.stop();
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

requestAnimationFrame(tick);
