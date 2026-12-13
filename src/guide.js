export const PRESETS = {
  relax: { id: "relax", label: "רגיעה 4-6", inhale: 4, hold: 0, exhale: 6 },
  balance: { id: "balance", label: "איזון 5.5-5.5", inhale: 5.5, hold: 0, exhale: 5.5 },
  sleep: { id: "sleep", label: "שינה 4-7-8", inhale: 4, hold: 7, exhale: 8 },
};

export const GUIDE_CYCLES = 5;

function smoother(progress) {
  const x = Math.min(1, Math.max(0, progress));
  return x * x * (3 - 2 * x);
}

export function guideFrame(elapsedSec, preset) {
  const inhale = preset.inhale;
  const hold = preset.hold;
  const exhale = preset.exhale;
  const cycle = inhale + hold + exhale;
  const safe = ((elapsedSec % cycle) + cycle) % cycle;
  let phase;
  let progress;
  let inhaleAmount;
  if (safe < inhale) {
    phase = "inhale";
    progress = safe / inhale;
    inhaleAmount = smoother(progress);
  } else if (safe < inhale + hold) {
    phase = "hold";
    progress = hold > 0 ? (safe - inhale) / hold : 1;
    inhaleAmount = 1;
  } else {
    phase = "exhale";
    progress = (safe - inhale - hold) / exhale;
    inhaleAmount = 1 - smoother(progress);
  }
  return {
    phase,
    progress,
    inhaleAmount,
    cycleIndex: Math.floor(Math.max(0, elapsedSec) / cycle),
    cycle,
  };
}

/**
 * Which chime, if any, should play for this frame.
 * The sample that completes the round is also the next inhale; it must stay silent.
 */
export function chimeForTransition(previousPhase, frame, cycleLimit = GUIDE_CYCLES) {
  if (!frame || frame.cycleIndex >= cycleLimit) return null;
  if (!previousPhase || previousPhase === frame.phase) return null;
  if (frame.phase === "inhale" || frame.phase === "exhale") return frame.phase;
  return null;
}

export function phaseLabel(phase) {
  if (phase === "inhale") return "שאיפה";
  if (phase === "hold") return "החזקה";
  return "נשיפה";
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
