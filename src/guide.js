export const GUIDE_CYCLES = 5;

export const PROTOCOLS = [
  {
    id: "relax",
    label: "רגיעה 4-6",
    detail: "שאיפה 4 · נשיפה 6",
    level: "green",
    goal: "calm",
    inhale: 4,
    hold: 0,
    exhale: 6,
    holdAfter: 0,
    minutes: 2,
  },
  {
    id: "balance",
    label: "איזון 5.5-5.5",
    detail: "שאיפה 5.5 · נשיפה 5.5",
    level: "green",
    goal: "focus",
    inhale: 5.5,
    hold: 0,
    exhale: 5.5,
    holdAfter: 0,
    minutes: 2,
  },
  {
    id: "box",
    label: "קופסה 4-4-4-4",
    detail: "שאיפה, החזקה, נשיפה, החזקה",
    level: "green",
    goal: "focus",
    inhale: 4,
    hold: 4,
    exhale: 4,
    holdAfter: 4,
    minutes: 2,
  },
  {
    id: "winddown",
    label: "שינה הדרגתית",
    detail: "מ־4-6 אל 4-8",
    level: "green",
    goal: "sleep",
    progressive: true,
    inhale: 4,
    hold: 0,
    exhale: 6,
    holdAfter: 0,
    minutes: 5,
  },
  {
    id: "custom",
    label: "קצב שלי",
    detail: "בחירת קצב לפי דקה",
    level: "green",
    goal: "calm",
    custom: true,
    inhale: 5,
    hold: 0,
    exhale: 5,
    holdAfter: 0,
    minutes: 2,
  },
  {
    id: "sigh",
    label: "אנחה מחזורית",
    detail: "שאיפה, עוד שאיפה קטנה, נשיפה ארוכה",
    level: "green",
    goal: "calm",
    inhale: 2,
    inhale2: 1,
    hold: 0,
    exhale: 6,
    holdAfter: 0,
    minutes: 5,
  },
  {
    id: "sleep",
    label: "שינה 4-7-8",
    detail: "שאיפה 4 · החזקה 7 · נשיפה 8",
    level: "yellow",
    goal: "sleep",
    inhale: 4,
    hold: 7,
    exhale: 8,
    holdAfter: 0,
    minutes: 2,
  },
  {
    id: "anxiety",
    label: "איפוס רגוע",
    detail: "4-4-8 · שתי דקות",
    level: "yellow",
    goal: "calm",
    inhale: 4,
    hold: 4,
    exhale: 8,
    holdAfter: 0,
    minutes: 2,
  },
];

export const PRESETS = {
  relax: PROTOCOLS.find((item) => item.id === "relax"),
  balance: PROTOCOLS.find((item) => item.id === "balance"),
  sleep: PROTOCOLS.find((item) => item.id === "sleep"),
};

export const DURATIONS = [1, 2, 5];

function smoother(progress) {
  const x = Math.min(1, Math.max(0, progress));
  return x * x * (3 - 2 * x);
}

export function cycleLength(preset) {
  return (preset.inhale || 0) + (preset.inhale2 || 0) + (preset.hold || 0) + (preset.exhale || 0) + (preset.holdAfter || 0);
}

/** Elapsed practice time, with a pause frozen in place. */
export function elapsedMinusPause(nowMs, startedAt, pausedAt, pausedMs = 0) {
  const frozen = pausedAt ? Math.max(0, nowMs - pausedAt) : 0;
  return Math.max(0, nowMs - startedAt - (Number(pausedMs) || 0) - frozen);
}

export function guideFrame(elapsedSec, preset) {
  const inhale = preset.inhale || 0;
  const inhale2 = preset.inhale2 || 0;
  const hold = preset.hold || 0;
  const exhale = preset.exhale || 0;
  const holdAfter = preset.holdAfter || 0;
  const cycle = cycleLength(preset) || 1;
  const safe = ((elapsedSec % cycle) + cycle) % cycle;
  const inhaleEnd = inhale;
  const topEnd = inhaleEnd + inhale2;
  const holdEnd = topEnd + hold;
  const exhaleEnd = holdEnd + exhale;
  let phase;
  let progress;
  let inhaleAmount;
  if (safe < inhaleEnd || (inhale <= 0 && inhale2 <= 0)) {
    phase = "inhale";
    progress = inhale > 0 ? safe / inhale : 1;
    const eased = smoother(progress);
    inhaleAmount = inhale2 > 0 ? 0.8 * eased : eased;
  } else if (safe < topEnd) {
    phase = "inhale2";
    progress = inhale2 > 0 ? (safe - inhaleEnd) / inhale2 : 1;
    inhaleAmount = 0.8 + 0.2 * smoother(progress);
  } else if (safe < holdEnd) {
    phase = "hold";
    progress = hold > 0 ? (safe - topEnd) / hold : 1;
    inhaleAmount = 1;
  } else if (holdAfter <= 0 || safe < exhaleEnd) {
    phase = "exhale";
    progress = exhale > 0 ? (safe - holdEnd) / exhale : 1;
    inhaleAmount = 1 - smoother(Math.min(1, Math.max(0, progress)));
  } else {
    phase = "holdAfter";
    progress = holdAfter > 0 ? (safe - exhaleEnd) / holdAfter : 1;
    inhaleAmount = 0;
  }
  return {
    phase,
    progress,
    inhaleAmount,
    cycleIndex: Math.floor(Math.max(0, elapsedSec) / cycle),
    cycle,
  };
}

export function paceFromBpm(bpm, exhaleToInhale = 1) {
  const safeBpm = Math.min(10, Math.max(3, Number(bpm) || 3));
  const ratio = Math.min(2, Math.max(1, Number(exhaleToInhale) || 1));
  const cycle = 60 / safeBpm;
  const inhale = cycle / (1 + ratio);
  const exhale = cycle - inhale;
  return {
    bpm: safeBpm,
    ratio,
    inhale,
    hold: 0,
    exhale,
    holdAfter: 0,
    cycle,
  };
}

export function activePreset(protocol, elapsedSec, durationSec, custom = {}) {
  if (protocol.custom) {
    const pace = paceFromBpm(custom.bpm ?? 6, custom.ratio ?? 1);
    return { ...protocol, ...pace };
  }
  if (protocol.progressive) {
    const span = durationSec > 0 ? durationSec : 1;
    const t = Math.min(1, Math.max(0, elapsedSec / span));
    return { ...protocol, inhale: 4, hold: 0, exhale: 6 + 2 * t, holdAfter: 0 };
  }
  return protocol;
}

/**
 * Which chime, if any, should play for this frame.
 * The sample that completes a fixed round is also the next inhale; it must stay silent.
 */
export function chimeForTransition(previousPhase, frame, cycleLimit = GUIDE_CYCLES) {
  if (!frame || frame.cycleIndex >= cycleLimit) return null;
  if (!previousPhase || previousPhase === frame.phase) return null;
  if (frame.phase === "inhale2") return "inhale";
  if (frame.phase === "inhale" || frame.phase === "exhale") return frame.phase;
  return null;
}

export function phaseLabel(phase) {
  if (phase === "inhale") return "שאיפה";
  if (phase === "inhale2") return "ועוד שאיפה קטנה";
  if (phase === "hold" || phase === "holdAfter") return "החזקה";
  return "נשיפה";
}

export function voiceCue(phase) {
  if (phase === "inhale") return "שאיפה";
  if (phase === "inhale2") return "ועוד שאיפה קטנה";
  if (phase === "hold" || phase === "holdAfter") return "החזק";
  if (phase === "exhale") return "נשיפה";
  return "";
}

/** Warm, non-medical description of a measured pace. */
export function paceSentence(bpm) {
  if (bpm == null || !Number.isFinite(bpm)) return "עוד רגע נכיר את הקצב שלך.";
  const n = Math.round(bpm);
  if (n <= 10) return `הקצב שלך איטי ורגוע, בערך ${n} נשימות בדקה.`;
  if (n <= 16) return `הקצב שלך יציב ונעים, בערך ${n} נשימות בדקה.`;
  return `הקצב שלך ערני, בערך ${n} נשימות בדקה. נתכוונן יחד לקצב רגוע יותר.`;
}

export function idleBreath(timeMs) {
  const period = 5200;
  const phase = (timeMs % period) / period;
  const wave = phase < 0.42 ? phase / 0.42 : 1 - (phase - 0.42) / 0.58;
  return smoother(Math.min(1, Math.max(0, wave)));
}

export function greeting(date) {
  const hour = date.getHours();
  if (hour < 5 || hour >= 22) return "לילה טוב";
  if (hour < 12) return "בוקר טוב";
  if (hour < 17) return "צהריים טובים";
  return "ערב טוב";
}

export function needsCaution(protocol, seen = {}) {
  return protocol?.level === "yellow" && !seen[protocol.id];
}

export function protocolById(id) {
  return PROTOCOLS.find((item) => item.id === id) || PROTOCOLS[0];
}
