import { bandEnergyFromDecibels, breathsPerMinute } from "./breath-engine.js";

export const FEATURE = {
  riseDb: 6,
  minEventMs: 250,
  calibrationMs: 2000,
  silentDbfs: -85,
  silentRetryMs: 2000,
  speechFlatness: 0.4,
};

export function dbfsFromSamples(samples) {
  if (!samples?.length) return { rms: 0, dbfs: -160, peak: 0, peakDbfs: -160 };
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = Number(samples[i]) || 0;
    sum += value * value;
    const mag = Math.abs(value);
    if (mag > peak) peak = mag;
  }
  const rms = Math.sqrt(sum / samples.length);
  const db = (amp) => 20 * Math.log10(Math.max(amp, 1e-8));
  return { rms, dbfs: db(rms), peak, peakDbfs: db(peak) };
}

/** Geometric mean over arithmetic mean. Noise is near 1, a tone is near 0. */
export function spectralFlatness(linearMags) {
  const vals = [];
  for (let i = 0; i < linearMags.length; i += 1) {
    const mag = Number(linearMags[i]) || 0;
    if (mag > 1e-12) vals.push(mag);
  }
  if (vals.length < 4) return 1;
  let logSum = 0;
  let sum = 0;
  for (const value of vals) {
    logSum += Math.log(value);
    sum += value;
  }
  const geo = Math.exp(logSum / vals.length);
  const arith = sum / vals.length;
  return arith > 0 ? geo / arith : 0;
}

export function dbRise(value, floor) {
  const level = Math.max(0, Number(value) || 0);
  const base = Math.max(0, Number(floor) || 0);
  if (!(base > 0)) return level > 0 ? 60 : 0;
  return 20 * Math.log10(Math.max(level, 1e-12) / base);
}

export function bandLevels(dbBins, sampleRate, fftSize = 2048) {
  return {
    low: bandEnergyFromDecibels(dbBins, sampleRate, fftSize, 80, 350),
    mid: bandEnergyFromDecibels(dbBins, sampleRate, fftSize, 350, 2800),
    high: bandEnergyFromDecibels(dbBins, sampleRate, fftSize, 2800, 8000),
  };
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[index];
}

/**
 * Accepts a breath when any strong feature stays ≥ riseDb above its floor
 * for at least 250 ms. Close wind (80–350 Hz) counts. A tonal burst without
 * that wind is treated as speech and ignored.
 */
export function createFeatureDetector(options = {}) {
  let riseDb = options.riseDb ?? FEATURE.riseDb;
  let started = null;
  let calibrated = false;
  const lows = [];
  const mids = [];
  const rmses = [];
  let floorLow = 0.001;
  let floorMid = 0.001;
  let floorRms = 0.001;
  let aboveSince = null;
  let breathCount = 0;
  let hearing = false;
  let phase = "listening";
  let lastEvent = "exhale";
  let lastBreathAt = null;
  const intervals = [];

  function snapshot(timeMs, features, decision) {
    return {
      timeMs,
      ...features,
      floorLow,
      floorMid,
      floorRms,
      riseDb,
      calibrated,
      hearing,
      breathCount,
      phase,
      decision,
      bpm: breathsPerMinute(intervals),
      intervals: intervals.slice(),
      nearSilent: (features.rmsDbfs ?? -160) < -45 && !hearing,
    };
  }

  return {
    setRiseDb(next) {
      riseDb = Math.min(12, Math.max(3, Number(next) || FEATURE.riseDb));
    },
    getRiseDb: () => riseDb,
    calibrate(now = 0) {
      started = now;
      calibrated = false;
      lows.length = 0;
      mids.length = 0;
      rmses.length = 0;
      aboveSince = null;
      hearing = false;
      phase = "listening";
      breathCount = 0;
      lastBreathAt = null;
      lastEvent = "exhale";
      intervals.length = 0;
    },
    push(timeMs, features) {
      const low = Math.max(0, features.low || 0);
      const mid = Math.max(0, features.mid || 0);
      const rms = Math.max(0, features.rms || 0);
      const flatness = features.flatness ?? 1;
      if (started == null) started = timeMs;
      if (!calibrated) {
        lows.push(low);
        mids.push(mid);
        rmses.push(rms);
        floorLow = Math.max(1e-6, percentile(lows, 0.5));
        floorMid = Math.max(1e-6, percentile(mids, 0.5));
        floorRms = Math.max(1e-6, percentile(rmses, 0.5));
        if (timeMs - started >= FEATURE.calibrationMs) calibrated = true;
        return snapshot(timeMs, features, "calibrating");
      }

      const lowDb = dbRise(low, floorLow);
      const midDb = dbRise(mid, floorMid);
      const rmsDb = dbRise(rms, floorRms);
      const wind = lowDb >= riseDb;
      const noisy = flatness >= FEATURE.speechFlatness && (midDb >= riseDb || rmsDb >= riseDb);
      const speech = flatness < FEATURE.speechFlatness && !wind;
      const strong = (wind || noisy) && !speech;

      if (strong) {
        if (aboveSince == null) aboveSince = timeMs;
        if (!hearing && timeMs - aboveSince >= FEATURE.minEventMs) {
          hearing = true;
          breathCount += 1;
          if (lastBreathAt != null) {
            const gap = timeMs - lastBreathAt;
            if (gap > 250 && gap < 20000) intervals.push(gap);
          }
          lastBreathAt = timeMs;
          if (wind && lowDb > midDb + 3) phase = "exhale";
          else {
            phase = lastEvent === "inhale" ? "exhale" : "inhale";
            lastEvent = phase;
          }
        }
      } else {
        aboveSince = null;
        if (hearing) {
          hearing = false;
          phase = "listening";
        }
        floorLow = floorLow * 0.98 + low * 0.02;
        floorMid = floorMid * 0.98 + mid * 0.02;
        floorRms = floorRms * 0.98 + rms * 0.02;
      }

      const decision = !calibrated ? "calibrating" : speech && (midDb >= riseDb) ? "speech" : hearing ? phase : "quiet";
      return snapshot(timeMs, features, decision);
    },
  };
}

/** High never raises a custom threshold. Normal never lowers one. */
export function sensitivityRise(current, mode) {
  const value = Math.min(12, Math.max(3, Number(current) || FEATURE.riseDb));
  return mode === "high" ? Math.min(value, 4) : Math.max(value, 6);
}

export function shouldRetrySilentStream({ dbfs, elapsedMs, retried }) {
  return !retried && elapsedMs >= FEATURE.silentRetryMs && dbfs < FEATURE.silentDbfs;
}
