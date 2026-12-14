/** Belly breath from the axis perpendicular to the screen (accelerationIncludingGravity.z). */
export const BELLY_BAND = { lowHz: 0.05, highHz: 0.7 };

function alpha(dt, hz) {
  const tau = 1 / (2 * Math.PI * hz);
  return 1 - Math.exp(-Math.min(0.25, Math.max(0, dt)) / tau);
}

/**
 * Still-calibration, then a 0.05–0.7 Hz band-pass.
 * A breath is counted when the filtered signal stays on one side of the gate.
 */
export function createBellyDetector({ calibrationSec = 2 } = {}) {
  let t0 = null;
  let lastT = null;
  let fast = null;
  let slow = null;
  let calibrated = false;
  const calAbs = [];
  let threshold = 0.02;
  let phase = "settle";
  let highSince = null;
  let lowSince = null;
  let breaths = 0;
  let lastInhaleAt = null;
  const inhaleAt = [];
  let peak = 0.04;
  let expansion = 0.35;
  let band = 0;

  function bpm() {
    if (inhaleAt.length < 2) return null;
    const span = inhaleAt[inhaleAt.length - 1] - inhaleAt[0];
    if (!(span > 0)) return null;
    return Math.round(((inhaleAt.length - 1) * 60 * 10) / span) / 10;
  }

  function snapshot(event = null) {
    return { calibrated, phase, breaths, expansion, bpm: bpm(), event, band };
  }

  return {
    feed(timeSec, z) {
      if (!Number.isFinite(timeSec) || !Number.isFinite(z)) return snapshot();
      if (t0 == null) {
        t0 = timeSec;
        lastT = timeSec;
        fast = z;
        slow = z;
        return snapshot();
      }
      const dt = timeSec - lastT;
      if (!(dt > 0)) return snapshot();
      lastT = timeSec;
      fast += alpha(dt, BELLY_BAND.highHz) * (z - fast);
      slow += alpha(dt, BELLY_BAND.lowHz) * (fast - slow);
      band = fast - slow;
      const elapsed = timeSec - t0;
      if (!calibrated) {
        calAbs.push(Math.abs(band));
        if (elapsed >= calibrationSec) {
          calibrated = true;
          const sorted = calAbs.slice().sort((a, b) => a - b);
          const p90 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] || 0;
          threshold = Math.max(0.02, p90 * 3);
        }
        expansion = 0.35;
        phase = "settle";
        return snapshot();
      }
      peak = Math.max(threshold * 1.5, Math.abs(band), peak * 0.998);
      expansion = Math.min(1, Math.max(0, (band / peak + 1) / 2));
      const gate = Math.max(threshold, peak * 0.28);
      let event = null;
      if (band > gate) {
        lowSince = null;
        if (highSince == null) highSince = timeSec;
        if (phase !== "inhale" && timeSec - highSince >= 0.28) {
          if (lastInhaleAt == null || timeSec - lastInhaleAt >= 0.9) {
            phase = "inhale";
            breaths += 1;
            lastInhaleAt = timeSec;
            inhaleAt.push(timeSec);
            event = "inhale";
          }
        }
      } else if (band < -gate) {
        highSince = null;
        if (lowSince == null) lowSince = timeSec;
        if (phase !== "exhale" && timeSec - lowSince >= 0.28) {
          phase = "exhale";
          event = "exhale";
        }
      } else {
        highSince = null;
        lowSince = null;
      }
      return snapshot(event);
    },
  };
}

/** Motion counts only while the belly session is live and the rest sheet is closed. */
export function bellySampleCounts({ live, resting } = {}) {
  return Boolean(live) && !resting;
}

/** Detected breaths only. Cycles the guide adds after it joins are not a second set. */
export function bellyBreathTotal(sensorBreaths) {
  return Math.max(0, Math.round(Number(sensorBreaths) || 0));
}

/** Headset calm follows the microphone. A leftover belly reading must not set that pace. */
export function calmStartBpm(kind, { bellyBpm, heardBpm, fallback = 10 } = {}) {
  const picked = kind === "belly" ? bellyBpm : heardBpm;
  const value = Number(picked);
  if (Number.isFinite(value) && value > 0) return value;
  const backup = Number(fallback);
  return Number.isFinite(backup) && backup > 0 ? backup : 10;
}

/** After the phone joins, ease the guide toward a calmer pace. Never below 6. */
export function followPace(startBpm, breathsWithYou) {
  const start = Math.min(20, Math.max(6, Number(startBpm) || 10));
  const eased = start - Math.max(0, Number(breathsWithYou) || 0) * 0.4;
  return Math.round(Math.max(6, eased) * 10) / 10;
}
