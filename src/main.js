import "./style.css";
import { createBreathEngine, createTapPace } from "./dsp/breath-engine.js";
import { createFeatureDetector, sensitivityRise } from "./dsp/mic-features.js";
import { createMicSession, startMicPipeline, unlockAudioContext } from "./audio/mic-pipeline.js";
import { createAmbience } from "./audio/ambience.js";
import { createBreathTone } from "./audio/breath-sound.js";
import { CHIME_FREQ, playChime, playSessionBell } from "./audio/chime.js";
import {
  activePreset,
  chimeForTransition,
  cycleLength,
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
import { mountLungs } from "./scene/lungs-stage.js";
import { ONBOARDING, calmScore, dailyRecommendation, reminderIcs } from "./practice.js";
import { isIos, speakHebrew, stopSpeech, vibrateSupported } from "./voice.js";

const app = document.querySelector("#app");
const stage = mountLungs(document.querySelector("#lungs-stage"));
const waveCanvas = document.querySelector("#breath-wave");
const wave = Array.from({ length: 160 }, () => 0.16);
const FEELINGS = ["😣", "😕", "😐", "🙂", "😄"];
const VIEWS = ["home", "exercises", "history", "settings", "listen", "tap", "guide", "summary", "diagnostics"];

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
}

function ensureTone() {
  const ctx = gestureAudio();
  if (!ctx) return null;
  if (!breathTone) breathTone = createBreathTone(ctx);
  if (!ambience) ambience = createAmbience(ctx);
  return ctx;
}

function silenceBreath() {
  breathTone?.silence();
}

function applyAmbience() {
  if (mode === "listen" || mode === "diagnostics" || document.hidden) {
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
  const live = mode === "listen" || mode === "tap" || (mode === "guide" && guiding);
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
  if (safetyHold || still) releaseSafetyHold();
  silenceBreath();
  if ((mode === "listen" || mode === "diagnostics") && name !== mode) stopMic();
  if (name !== "guide") guiding = false;
  mode = name;
  app.dataset.screen = name;
  for (const id of VIEWS) {
    const view = $(`view-${id}`);
    if (view) view.hidden = id !== name;
  }
  syncChrome();
  if (name === "home") renderHomeExtras();
  if (name === "history") renderHistory();
  if (name === "settings") renderSettings();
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
  show("listen");
  silenceBreath();
  ambience?.stop();
  featureDet.calibrate(performance.now());
  featureDet.setRiseDb(store.sensitivityDb || 6);
  const ctx = gestureAudio();
  if (!ctx) {
    if (attempt.isCurrent()) startGuidedFrom("mic-denied");
    return;
  }
  try {
    const next = await startMicPipeline({
      audioContext: ctx,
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
  } catch {
    if (attempt.isCurrent() && mode === "listen") startGuidedFrom("mic-denied");
  }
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

function openTap() {
  stopMic();
  taps.reset();
  tapLevel = 0;
  tapTarget = 0;
  listenStartedAt = performance.now();
  tapCount = 0;
  $("tap-status").textContent = "הקש בכל נשיפה, בקצב שלך";
  $("tap-bpm").textContent = "";
  $("tap-to-guide").hidden = true;
  show("tap");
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
  $("custom-readout").textContent = `שאיפה ${pace.inhale.toFixed(1)} שנ׳ · נשיפה ${pace.exhale.toFixed(1)} שנ׳`;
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
  if (store.chime || store.voice || store.breathSound !== false || (store.ambience && store.ambience !== "off")) gestureAudio();
  ensureTone();
  breathTone?.resume();
  applyAmbience();
  guiding = true;
  still = false;
  guideStartedAt = performance.now();
  lastGuidePhase = null;
  cyclesDone = 0;
  $("guide-setup").hidden = true;
  $("ring-wrap").hidden = false;
  $("stop-guide").hidden = false;
  $("pace-copy").textContent = guidePreset.label;
  syncChrome();
}

function practicedBpm(preset) {
  if (preset.custom) return paceFromBpm(customBpm, customRatio).bpm;
  if (preset.progressive) return null;
  const cycle = cycleLength(preset);
  return cycle > 0 ? Math.round((60 / cycle) * 10) / 10 : null;
}

function openSummary(record) {
  const result = rememberSession(store, record);
  store = result.state;
  persist();
  openRecordId = result.saved?.id || null;
  const minutes = Math.floor(record.durationSec / 60);
  const seconds = record.durationSec % 60;
  $("summary-protocol").textContent = record.protocolLabel || "תרגול חופשי";
  $("summary-duration").textContent = `משך: ${minutes}:${String(seconds).padStart(2, "0")}`;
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

function finishGuide(endedBy) {
  silenceBreath();
  ambience?.stop();
  if (endedBy === "complete" && audioCtx && (store.breathSound !== false || store.chime)) playSessionBell(audioCtx);
  const elapsed = Math.max(0, Math.round((performance.now() - guideStartedAt) / 1000));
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
  guiding = false;
  still = true;
  stopMic();
  stopSpeech(window.speechSynthesis);
  silenceBreath();
  ambience?.stop();
  if (audioCtx && typeof audioCtx.suspend === "function") void audioCtx.suspend();
  if (wasGuiding) {
    const elapsed = Math.max(0, Math.round((performance.now() - guideStartedAt) / 1000));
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
  }
  safetyHold = true;
  $("safety-dialog").showModal();
}

function renderGuide(now) {
  const elapsed = (now - guideStartedAt) / 1000;
  const preset = currentPreset(elapsed);
  const frame = guideFrame(elapsed, preset);
  if (lastGuidePhase && lastGuidePhase !== "inhale" && frame.phase === "inhale") cyclesDone += 1;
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
    const spoken = store.voice && speakHebrew(voiceCue(frame.phase), window.speechSynthesis);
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
  return frame.inhaleAmount;
}

function paintLungs(amount, phase, progress, immediate = false) {
  stage.setBreath({
    amount,
    phase,
    progress,
    airflow: store.airflow !== false,
    immediate,
  });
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
  let inhale = idleBreath(now);

  if (mode === "listen") {
    inhale = micLive ? latestEnergy : idleBreath(now) * 0.35;
    pushWave(micLive ? 0.08 + latestEnergy * 0.9 : 0.1);
    paintLungs(inhale, "listen", inhale, false);
  } else if (mode === "tap") {
    tapLevel += (tapTarget - tapLevel) * (1 - Math.exp(-dt / 160));
    tapTarget *= Math.exp(-dt / 520);
    inhale = tapLevel;
    pushWave(0.1 + tapLevel * 0.85);
    paintLungs(inhale, "listen", inhale, false);
  } else if (mode === "guide" && guiding) {
    inhale = renderGuide(now);
    pushWave(0.1 + inhale * 0.75);
    paintLungs(inhale, breathPhase, breathProgress, true);
    if (store.breathSound !== false && breathTone && !document.hidden) {
      breathTone.update({ expansion: inhale, phase: breathPhase, timeMs: now, enabled: true });
    } else {
      silenceBreath();
    }
  } else {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    inhale = reduced ? 0.35 : idleBreath(now);
    pushWave(0.12 + inhale * 0.32);
    paintLungs(inhale, "idle", inhale, false);
  }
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
  PROTOCOLS.forEach((protocol) => {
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
          const clock = `${when.getDate()}.${when.getMonth() + 1} · ${item.durationSec < 60 ? `${item.durationSec} שנ׳` : `${Math.round(item.durationSec / 60)} דק׳`}`;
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
  gestureAudio();
  void beginListen();
});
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
$("tap-breath").addEventListener("click", () => {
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
});

$("start-together").addEventListener("click", startGuide);
$("summary-again").addEventListener("click", () => {
  openGuide();
});
$("summary-finish").addEventListener("click", () => show("home"));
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
