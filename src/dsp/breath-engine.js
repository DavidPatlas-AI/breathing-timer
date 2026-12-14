/**
 * Breath-airflow detector for close-range phone microphones.
 *
 * iPhone Safari treats breath as wind when noiseSuppression is left on, and a
 * narrow 120–900 Hz band misses turbulent airflow. This engine measures
 * broadband energy in 350–2800 Hz, tracks a fast noise floor, and accepts any
 * sustained swell from 350 ms to 6 s. Only percussive spikes shorter than
 * 150 ms are ignored — loudness itself is never a reason to reject a breath.
 */

export const BREATH = {
  bandMinHz: 350,
  bandMaxHz: 2800,
  fftSize: 2048,
  attackMs: 100,
  releaseMs: 320,
  clickMaxMs: 150,
  minBreathMs: 350,
  maxBreathMs: 6000,
  calibrationMs: 1000,
  releaseHoldMs: 90,
};

export const SENSITIVITY = {
  normal: { onsetRatio: 1.85, releaseRatio: 1.22, minDelta: 0.02 },
  high: { onsetRatio: 1.32, releaseRatio: 1.1, minDelta: 0.008 },
};

export function bandEdges(sampleRate, fftSize, minHz = BREATH.bandMinHz, maxHz = BREATH.bandMaxHz) {
  const binHz = sampleRate / fftSize;
  const count = Math.floor(fftSize / 2);
  const i0 = Math.max(0, Math.ceil(minHz / binHz));
  const i1 = Math.min(count - 1, Math.floor(maxHz / binHz));
  return { i0, i1, binHz, count };
}

/** RMS magnitude inside the breath-airflow band. Out-of-band bins are ignored. */
export function bandEnergy(magnitudes, sampleRate, fftSize, minHz, maxHz) {
  if (!magnitudes || sampleRate <= 0 || fftSize <= 0) return 0;
  const { i0, i1 } = bandEdges(sampleRate, fftSize, minHz, maxHz);
  if (i1 < i0) return 0;
  let sum = 0;
  let n = 0;
  for (let i = i0; i <= i1; i += 1) {
    const mag = Number(magnitudes[i]) || 0;
    sum += mag * mag;
    n += 1;
  }
  if (!n) return 0;
  return Math.sqrt(sum / n);
}

/** AnalyserNode getFloatFrequencyData values are decibels (typically -100..0). */
export function bandEnergyFromDecibels(dbBins, sampleRate, fftSize, minHz, maxHz) {
  if (!dbBins || sampleRate <= 0 || fftSize <= 0) return 0;
  const { i0, i1 } = bandEdges(sampleRate, fftSize, minHz, maxHz);
  if (i1 < i0) return 0;
  let sum = 0;
  let n = 0;
  for (let i = i0; i <= i1; i += 1) {
    const db = Number(dbBins[i]);
    const mag = Number.isFinite(db) ? 10 ** (Math.max(db, -100) / 20) : 0;
    sum += mag * mag;
    n += 1;
  }
  if (!n) return 0;
  return Math.sqrt(sum / n);
}

/** Breaths per minute from respiratory-cycle intervals. Needs two full cycles. */
export function breathsPerMinute(intervalsMs) {
  if (!intervalsMs || intervalsMs.length < 2) return null;
  const recent = intervalsMs.slice(-6).filter((n) => Number.isFinite(n) && n > 0);
  if (recent.length < 2) return null;
  const avg = recent.reduce((sum, n) => sum + n, 0) / recent.length;
  if (!(avg > 0)) return null;
  return Math.round((60000 / avg) * 10) / 10;
}

export function createTapPace() {
  const taps = [];
  return {
    tap(timeMs) {
      taps.push(timeMs);
      const intervals = [];
      for (let i = 1; i < taps.length; i += 1) intervals.push(taps[i] - taps[i - 1]);
      return {
        count: taps.length,
        intervals,
        bpm: breathsPerMinute(intervals),
      };
    },
    reset() {
      taps.length = 0;
    },
  };
}

function smoothToward(current, target, dtMs, tauMs) {
  const alpha = 1 - Math.exp(-dtMs / Math.max(1, tauMs));
  return current + alpha * (target - current);
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[index];
}

export function createBreathEngine(options = {}) {
  let sensitivity = options.sensitivity === "high" ? "high" : "normal";
  let envelope = 0;
  let floor = null;
  let lastT = null;
  let startedAt = null;
  let calibrated = false;
  const calib = [];
  let inSwell = false;
  let swellStart = null;
  let candidateStart = null;
  let belowSince = null;
  let breathCount = 0;
  let rejectedClicks = 0;
  let ignoredShort = 0;
  const intervals = [];
  let lastBreathStart = null;
  let exhaleUntil = -Infinity;

  function limits() {
    return SENSITIVITY[sensitivity];
  }

  function onsetLevel() {
    const { onsetRatio, minDelta } = limits();
    const base = floor ?? 0;
    return Math.max(base * onsetRatio, base + minDelta);
  }

  function releaseLevel() {
    const { releaseRatio, minDelta } = limits();
    const base = floor ?? 0;
    return Math.max(base * releaseRatio, base + minDelta * 0.45);
  }

  function updateFloor(energy, dtMs) {
    if (floor == null) {
      floor = energy;
      return;
    }
    if (inSwell) return;
    if (energy < floor) {
      floor = smoothToward(floor, energy, dtMs, 180);
      return;
    }
    floor = smoothToward(floor, energy, dtMs, BREATH.calibrationMs);
  }

  function finishSwell(endTime) {
    const start = swellStart;
    const dur = endTime - start;
    inSwell = false;
    swellStart = null;
    candidateStart = null;
    belowSince = null;
    if (dur < BREATH.clickMaxMs) {
      rejectedClicks += 1;
      return;
    }
    if (dur < BREATH.minBreathMs) {
      ignoredShort += 1;
      return;
    }
    breathCount += 1;
    if (lastBreathStart != null) {
      const interval = start - lastBreathStart;
      if (interval > 250 && interval < 20000) intervals.push(interval);
    }
    lastBreathStart = start;
    exhaleUntil = endTime + 700;
  }

  function snapshot(timeMs, energy) {
    const bpm = breathsPerMinute(intervals);
    const on = floor == null ? Infinity : onsetLevel();
    const hearing = inSwell || energy >= on || envelope >= on;
    let phase = "listening";
    if (!inSwell && timeMs < exhaleUntil) phase = "exhale";
    else if (hearing) phase = "hearing";
    else if (breathCount > 0 && bpm == null) phase = "computing";
    const quietBand = (floor ?? energy) * 1.18 + 0.008;
    return {
      timeMs,
      energy,
      envelope,
      floor,
      calibrating: !calibrated,
      hearing,
      inSwell,
      phase,
      breathCount,
      rejectedClicks,
      ignoredShort,
      intervals: intervals.slice(),
      bpm,
      nearSilent: energy < quietBand && envelope < quietBand,
      sensitivity,
    };
  }

  function push(timeMs, energy) {
    const value = Number.isFinite(energy) ? Math.max(0, energy) : 0;
    if (startedAt == null) startedAt = timeMs;
    const dt = lastT == null ? 16.7 : Math.max(1, Math.min(80, timeMs - lastT));
    lastT = timeMs;
    const rising = value > envelope;
    envelope = smoothToward(envelope, value, dt, rising ? BREATH.attackMs : BREATH.releaseMs);

    if (!calibrated) {
      calib.push(value);
      floor = percentile(calib, 0.25);
      if (timeMs - startedAt >= BREATH.calibrationMs) calibrated = true;
      return snapshot(timeMs, value);
    }

    updateFloor(value, dt);
    const on = onsetLevel();
    const rel = releaseLevel();

    if (!inSwell) {
      if (value >= on) {
        if (candidateStart == null) candidateStart = timeMs;
        // Envelope confirms it is a swell, not a one-sample spike.
        // Duration is measured from the raw onset so a loud breath is not shortened.
        if (envelope >= on * 0.5) {
          inSwell = true;
          swellStart = candidateStart;
          belowSince = null;
        }
      } else {
        candidateStart = null;
      }
    } else if (value < rel) {
      if (belowSince == null) belowSince = timeMs;
      if (timeMs - belowSince >= BREATH.releaseHoldMs) finishSwell(belowSince);
    } else {
      belowSince = null;
      if (timeMs - swellStart > BREATH.maxBreathMs) {
        // A tone that never falls is a new room level, not a breath.
        floor = smoothToward(floor, value, dt, 350);
        if (value < onsetLevel()) {
          inSwell = false;
          swellStart = null;
          candidateStart = null;
          belowSince = null;
        }
      }
    }

    return snapshot(timeMs, value);
  }

  return {
    push,
    setSensitivity(next) {
      sensitivity = next === "high" ? "high" : "normal";
    },
    getSensitivity: () => sensitivity,
    reset() {
      envelope = 0;
      floor = null;
      lastT = null;
      startedAt = null;
      calibrated = false;
      calib.length = 0;
      inSwell = false;
      swellStart = null;
      candidateStart = null;
      belowSince = null;
      breathCount = 0;
      rejectedClicks = 0;
      ignoredShort = 0;
      intervals.length = 0;
      lastBreathStart = null;
      exhaleUntil = -Infinity;
    },
  };
}
