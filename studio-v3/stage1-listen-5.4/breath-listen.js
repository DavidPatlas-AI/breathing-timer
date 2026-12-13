/* BREATH OS 5.4 — local breath-cadence listener.
 *
 * Why the previous microphone path opened the lungs on room noise
 * ----------------------------------------------------------------
 * 5.3 and the Edge Coach take the microphone's broadband RMS (every frequency
 * at once) about 10 times a second. The Edge Coach then draws the lungs from
 * the latest sample alone: expansion = min(1, rms * 25). A clap, a voice
 * syllable or a dish is a short RMS spike, so the lungs open and close with
 * the room instead of with the breath. signalWindow51 / estimateEnvelope only
 * ask "is this RMS series periodic?" on a 16–30 s window. They abstain when
 * unsure (they never invent inhale vs exhale), but they do not remove impulses
 * before the correlation, they do not separate breath-band energy from speech
 * and rumble, and they are not what moves the lungs while listening.
 *
 * What this module does instead (still 100% local, no audio retained)
 * --------------------------------------------------------------------
 * 1. Spectral bands, not broadband RMS. The page sums FFT bins:
 *    breath 120–900 Hz (airflow turbulence), high 1600–4500 Hz (speech / hiss
 *    / clicks), and ignores sub-80 Hz rumble. This file only sees those
 *    numbers, so the same math runs in Node on synthetic bands.
 * 2. A short median filter drops impulses narrower than ~0.4 s. Breath humps
 *    last about a second or more, so they stay.
 * 3. Adaptive noise floor: 20th percentile of the recent breath band, and the
 *    whole window is scaled by its own 90th percentile so phone gain does not
 *    matter.
 * 4. Cadence check: a breath is counted only when autocorrelation of the
 *    cleaned band AND the gaps between humps agree on one period in 4–20 / min.
 *    Two humps per breath (inhale and exhale both audible) are folded into one
 *    cycle. Until that agreement exists the lungs hold a resting expansion.
 * 5. If the high band dominates, or no cadence appears, the result says
 *    suggestTap so the UI can switch to finger taps. Audio never claims to
 *    know inhale from exhale; expansion follows the locked cycle, not each spike.
 *
 * Research prototype. Not a medical measurement.
 */
(function (g) {
  "use strict";

  const LIMITS = { minRate: 4, maxRate: 20, minPeriod: 3, maxPeriod: 15 };

  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function mean(a) { let s = 0; for (const x of a) s += x; return s / a.length; }
  function percentile(values, p) {
    if (!values.length) return 0;
    const a = values.slice().sort((x, y) => x - y);
    const i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    if (lo === hi) return a[lo];
    return a[lo] * (hi - i) + a[hi] * (i - lo);
  }
  function cv(a) {
    if (a.length < 2) return 0;
    const m = mean(a);
    if (m <= 1e-9) return 0;
    let s = 0;
    for (const x of a) s += (x - m) ** 2;
    return Math.sqrt(s / a.length) / m;
  }
  function round1(x) { return Math.round(x * 10) / 10; }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pearson(v, lag) {
    const n = v.length - lag;
    if (n < 12) return 0;
    let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
    for (let i = 0; i < n; i++) {
      const x = v[i], y = v[i + lag];
      sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
    }
    const den = Math.sqrt(Math.max(0, xx - sx * sx / n) * Math.max(0, yy - sy * sy / n));
    if (den < 1e-8) return 0;
    return (xy - sx * sy / n) / den;
  }

  /* Sum analyser FFT bins (dB, from getFloatFrequencyData) into band RMS. */
  function bandsFromSpectrum(db, sampleRate, fftSize) {
    const n = db.length;
    const hz = sampleRate / fftSize;
    function rms(f0, f1) {
      const i0 = Math.max(1, Math.ceil(f0 / hz));
      const i1 = Math.min(n - 1, Math.floor(f1 / hz));
      if (i1 < i0) return 0;
      let p = 0, c = 0;
      for (let i = i0; i <= i1; i++) {
        const d = db[i];
        if (!Number.isFinite(d)) continue;
        const amp = Math.pow(10, clamp(d, -100, 0) / 20);
        p += amp * amp;
        c++;
      }
      return c ? Math.sqrt(p / c) : 0;
    }
    return { breath: rms(120, 900), high: rms(1600, 4500), broad: rms(80, 4500) };
  }

  function hump(t, period, center, width, amp) {
    let d = Math.abs((t % period) - center);
    const half = width / 2;
    if (d > half) return 0;
    return amp * (0.5 + 0.5 * Math.cos(Math.PI * d / half));
  }

  /**
   * Synthetic band frames for tests and the self-check. `kind`:
   * breath, spikes, breath-spikes, clicks, loud, irregular, double, quiet.
   * Levels are arbitrary; the listener normalizes.
   */
  function synthFrames(kind, opts = {}) {
    const seconds = opts.seconds == null ? 36 : opts.seconds;
    const dt = opts.dt || 0.1;
    const bpm = opts.bpm || 12;
    const period = 60 / bpm;
    const amp = opts.amp == null ? 0.05 : opts.amp;
    const floor = opts.floor == null ? 0.004 : opts.floor;
    const rnd = mulberry32(opts.seed == null ? 7 : opts.seed);
    const frames = [];
    const spikes = [];
    if (kind === "spikes" || kind === "breath-spikes") {
      const n = opts.spikeCount == null ? 28 : opts.spikeCount;
      for (let i = 0; i < n; i++) spikes.push(0.4 + rnd() * (seconds - 0.8));
    }
    if (kind === "clicks") {
      for (let t = 0.8; t < seconds; t += period) spikes.push(t);
    }
    function spikeAt(t) {
      for (const s of spikes) if (Math.abs(t - s) <= 0.05) return 0.22 + amp;
      return 0;
    }
    for (let t = 0; t <= seconds + 1e-9; t = Math.round((t + dt) * 1000) / 1000) {
      let breath = floor, high = floor * 0.25;
      if (kind === "breath" || kind === "breath-spikes") {
        breath = floor + hump(t, period, period * 0.38, 1.7, amp);
        high = floor * 0.3;
      } else if (kind === "double") {
        breath = floor + hump(t, period, period * 0.22, 0.95, amp * 0.75) + hump(t, period, period * 0.62, 1.15, amp);
        high = floor * 0.35;
      } else if (kind === "loud") {
        breath = floor + rnd() * amp;
        high = amp * 2.4 + rnd() * amp;
      } else if (kind === "irregular") {
        const centers = opts.centers || [1.2, 3.1, 9.4, 12.2, 18.6, 21.1, 29.5, 33.2];
        for (const c of centers) breath += hump(t, seconds + 5, c, 1.3, amp);
        high = floor * 0.4;
      } else if (kind === "quiet") {
        breath = floor;
        high = floor * 0.2;
      }
      breath += spikeAt(t);
      if (kind === "clicks") high += spikeAt(t) * 0.8;
      const broad = breath + high * 0.5;
      frames.push({ t, breath, high, broad });
    }
    return frames;
  }

  function createBreathListener(opts = {}) {
    const o = {
      medianSec: 0.45,
      floorSec: 12,
      corrEvery: 0.4,
      impulseMax: 0.34,
      minHump: 0.4,
      refractory: 1.15,
      cvMax: 0.28,
      corrMin: 0.66,
      agree: 0.2,
      lockHold: 3,
      boredSec: 22,
      loudAfter: 6
    };
    Object.assign(o, opts);

    let series = [];
    let env = 0;
    let inBump = false, bumpStart = 0, bumpMax = 0;
    let lastBump = -1e9;
    const intervals = [];
    let breaths = 0, impulses = 0, lastInterval = null, newBreath = false;
    let phase = 0, expansion = 0.32, locked = null, lockBad = 0;
    let lastCorrAt = -1, corr = null, ambient = "calibrating", covered = 0;
    let lastT = null;

    function reset() {
      series = []; env = 0; inBump = false; intervals.length = 0;
      delete intervals._seq; delete intervals._counted; delete intervals._acc; delete intervals._lastStart;
      breaths = 0; impulses = 0; lastInterval = null; newBreath = false;
      phase = 0; expansion = 0.32; locked = null; lockBad = 0;
      lastCorrAt = -1; corr = null; ambient = "calibrating"; covered = 0; lastT = null; lastBump = -1e9;
    }

    function medianAround(t) {
      const xs = [];
      for (let i = series.length - 1; i >= 0; i--) {
        if (t - series[i].t > o.medianSec) break;
        xs.push(series[i].raw);
      }
      return percentile(xs, 0.5);
    }

    function windowValues(key, sec, t) {
      const xs = [];
      for (let i = series.length - 1; i >= 0; i--) {
        if (t - series[i].t > sec) break;
        xs.push(series[i][key]);
      }
      return xs;
    }

    function resample(t0, t1, step) {
      const n = Math.floor((t1 - t0) / step + 1e-6);
      if (n < 16) return [];
      const out = new Array(n);
      let i = 0;
      for (let k = 0; k < n; k++) {
        const t = t0 + k * step;
        while (i + 1 < series.length && series[i + 1].t < t) i++;
        const a = series[i], b = series[Math.min(i + 1, series.length - 1)];
        if (!a) { out[k] = 0; continue; }
        if (!b || b.t <= a.t) out[k] = a.filtered;
        else out[k] = a.filtered + (b.filtered - a.filtered) * clamp((t - a.t) / (b.t - a.t), 0, 1);
      }
      return out;
    }

    function periodFromCorr(raw, step) {
      /* One floor and one peak for the whole window. Per-sample scaling
         drifts when a spike briefly changes the peak, and that drift looks
         like a false rhythm. */
      const floor = percentile(raw, 0.2);
      const span = percentile(raw, 0.9) - floor;
      if (span < 1e-8) return null;
      const v = raw.map(x => clamp((x - floor) / span, 0, 2));
      const maxLag = Math.min(Math.round(LIMITS.maxPeriod / step), Math.floor(v.length * 0.62));
      const minLag = Math.round(LIMITS.minPeriod / step);
      if (maxLag <= minLag + 2) return null;
      let sd = 0, m = mean(v);
      for (const x of v) sd += (x - m) ** 2;
      if (Math.sqrt(sd / v.length) < 0.05) return null;
      const c = [];
      for (let k = minLag - 1; k <= maxLag + 1; k++) c[k] = pearson(v, k);
      const peaks = [];
      for (let k = minLag; k <= maxLag; k++) {
        if (c[k] >= o.corrMin && c[k] >= c[k - 1] && c[k] > c[k + 1]) peaks.push({ lag: k, score: c[k], period: k * step });
      }
      if (!peaks.length) return null;
      let best = peaks[0].score;
      for (const p of peaks) if (p.score > best) best = p.score;
      /* Shortest lag near the best score is the fundamental, so a 10 s echo of a 5 s breath does not win. */
      let chosen = null;
      for (const p of peaks) {
        if (p.score < best - 0.08) continue;
        if (!chosen || p.lag < chosen.lag) chosen = p;
      }
      return chosen ? { lag: chosen.lag, score: chosen.score, period: chosen.period, peaks } : null;
    }

    function periodFromIntervals(iv) {
      if (iv.length < 3) return null;
      const recent = iv.slice(-6);
      const c = cv(recent), m = percentile(recent, 0.5);
      if (c > o.cvMax) return null;
      /* Alternating gaps can be one breath with two humps, or two uneven
         breaths. Fold only when the short gap is too brief to be a breath on
         its own (under 3 s). If both gaps are long enough to be breaths,
         do not pick a rate: halving or doubling would both be a guess. */
      if (recent.length >= 4) {
        const odds = [], evens = [];
        recent.forEach((g, i) => (i % 2 ? evens : odds).push(g));
        if (odds.length >= 2 && evens.length >= 2 && cv(odds) <= o.cvMax && cv(evens) <= o.cvMax) {
          const a = percentile(odds, 0.5), b = percentile(evens, 0.5);
          const sum = a + b, short = Math.min(a, b);
          const rel = Math.abs(a - b) / Math.max(a, b, 1e-6);
          if (rel >= 0.25 && short < LIMITS.minPeriod && sum >= LIMITS.minPeriod && sum <= LIMITS.maxPeriod) return sum;
          if (rel >= 0.25 && short >= LIMITS.minPeriod) return null;
        }
      }
      if (m >= LIMITS.minPeriod && m <= LIMITS.maxPeriod) return m;
      /* Half-gaps shorter than one legal breath (a quicker double hump). */
      if (m >= 1.35 && m * 2 <= LIMITS.maxPeriod && m * 2 >= LIMITS.minPeriod) return m * 2;
      return null;
    }

    function refreshCorr(t) {
      const t1 = series[series.length - 1].t;
      const t0 = Math.max(series[0].t, t1 - 36);
      const v = resample(t0, t1, 0.1);
      corr = periodFromCorr(v, 0.1);
      const breath = windowValues("raw", 8, t);
      const high = windowValues("high", 8, t);
      const highShare = percentile(high, 0.5) / (percentile(breath, 0.5) + 1e-6);
      /* An isolated sample much louder than both neighbors is a click, not a breath hump. */
      let spikes = 0;
      for (let i = 1; i < series.length - 1; i++) {
        if (t - series[i].t > 8) continue;
        const s = series[i], neigh = Math.max(series[i - 1].raw, series[i + 1].raw);
        if (s.raw > neigh * 3 && s.raw > s.filtered * 3 && s.raw > neigh + 1e-5) spikes++;
      }
      if (covered < 2.2) ambient = "calibrating";
      else if (highShare > 1.15) ambient = "loud";
      else if (spikes >= 1 || highShare > 0.7) ambient = "moderate";
      else ambient = "quiet";
    }

    function renormalize(t) {
      const xs = windowValues("filtered", o.floorSec, t);
      const scale = Math.max(percentile(xs, 0.9), 1e-8);
      const floor = percentile(xs, 0.2);
      for (let i = series.length - 1; i >= 0; i--) {
        if (t - series[i].t > o.floorSec) break;
        series[i].norm = clamp((series[i].filtered - floor) / (scale - floor + 1e-8), 0, 3);
      }
    }

    function push(frame) {
      newBreath = false;
      if (!frame || !Number.isFinite(frame.t) || !Number.isFinite(frame.breath)) {
        return snapshot("invalid");
      }
      const t = frame.t;
      const dt = lastT == null ? 0.1 : clamp(t - lastT, 0, 0.5);
      lastT = t;
      const raw = Math.max(0, frame.breath);
      const high = Math.max(0, Number.isFinite(frame.high) ? frame.high : 0);
      series.push({ t, raw, high, filtered: raw, norm: 0 });
      while (series.length && t - series[0].t > 40) series.shift();
      covered = series[series.length - 1].t - series[0].t;

      const filtered = medianAround(t);
      series[series.length - 1].filtered = filtered;
      const tau = filtered > env ? 0.12 : 0.28;
      env += (filtered - env) * (1 - Math.exp(-Math.max(dt, 1e-3) / tau));
      renormalize(t);
      const norm = series[series.length - 1].norm;

      /* Hump tracker on the normalized, median-filtered band. */
      if (!inBump && norm > 0.55 && t - lastBump >= o.refractory) {
        inBump = true; bumpStart = t; bumpMax = norm;
      } else if (inBump) {
        if (norm > bumpMax) bumpMax = norm;
        if (norm < 0.32) {
          inBump = false;
          const dur = t - bumpStart;
          lastBump = bumpStart;
          if (dur < o.impulseMax || bumpMax < 0.5) impulses++;
          else if (dur >= o.minHump) {
            if (intervals.length || breaths >= 0) {
              const prev = intervals._lastStart;
              if (Number.isFinite(prev)) {
                intervals.push(bumpStart - prev);
                intervals._seq = (intervals._seq || 0) + 1;
              }
              intervals._lastStart = bumpStart;
              if (intervals.length > 12) intervals.splice(0, intervals.length - 12);
            }
          }
        }
      }

      if (t - lastCorrAt >= o.corrEvery) { lastCorrAt = t; refreshCorr(t); }

      const pInt = periodFromIntervals(intervals);
      let candidate = null;
      if (corr && pInt && covered >= Math.max(12, pInt * 2.15)) {
        let near = null;
        for (const p of corr.peaks) {
          const rel = Math.abs(p.period - pInt) / pInt;
          if (rel <= o.agree && (!near || p.score > near.score)) near = p;
        }
        if (near) candidate = { period: (near.period + pInt) / 2, score: near.score };
      }
      if (candidate) { locked = candidate; lockBad = 0; }
      else if (locked) {
        lockBad += dt;
        if (lockBad > o.lockHold) {
          locked = null;
          /* A half-gap saved before the dropout must not pair with the next one. */
          intervals._acc = 0;
          intervals._counted = intervals._seq || 0;
        }
      }

      /* Count a breath when a new gap, or a pair of half-gaps, matches the
         locked period. `_seq` keeps growing after the array is trimmed to 12,
         so later breaths still reach the coach. */
      if (locked && (intervals._seq || 0) > (intervals._counted || 0)) {
        const gap = intervals[intervals.length - 1];
        intervals._counted = intervals._seq;
        let matched = null;
        if (Math.abs(gap - locked.period) / locked.period <= 0.3) {
          intervals._acc = 0;
          matched = gap;
        } else {
          const acc = (intervals._acc || 0) + gap;
          if (Math.abs(acc - locked.period) / locked.period <= 0.3) {
            intervals._acc = 0;
            matched = acc;
          } else if (acc > locked.period * 1.35) intervals._acc = gap < locked.period ? gap : 0;
          else intervals._acc = acc;
        }
        if (matched != null) {
          breaths++;
          lastInterval = matched;
          newBreath = true;
          /* Nudge the oscillator so the hump sits in the second half of the cycle. */
          const target = 0.7;
          let err = target - ((phase % 1) + 1) % 1;
          if (err > 0.5) err -= 1;
          if (err < -0.5) err += 1;
          phase += err * 0.25;
        }
      }

      const follow = !!locked;
      if (follow) phase += dt / locked.period;
      const ang = ((phase % 1) + 1) % 1;
      const desired = follow ? 0.5 - 0.5 * Math.cos(2 * Math.PI * ang) : 0.32;
      const alpha = 1 - Math.exp(-Math.max(dt, 1e-3) / 0.22);
      expansion += (desired - expansion) * alpha;

      const tooLoud = ambient === "loud" && covered >= o.loudAfter && !follow;
      const bored = covered >= o.boredSec && !follow;
      const suggestTap = tooLoud || bored;
      let mode = "listening";
      if (covered < 2.2) mode = "calibrating";
      else if (follow) mode = "follow";
      else if (suggestTap) mode = "fallback";

      const ready = follow && covered >= Math.max(16, locked.period * 2.5) && (locked.score || 0) >= o.corrMin;
      return snapshot(mode, { suggestTap, ready, follow });
    }

    function snapshot(mode, extra = {}) {
      const follow = !!extra.follow && locked;
      const de = expansion - (snapshot._prevExp == null ? expansion : snapshot._prevExp);
      snapshot._prevExp = expansion;
      return {
        mode: mode || "listening",
        ambient,
        confidence: follow ? clamp(locked.score, 0, 1) : 0,
        rate: follow ? round1(60 / locked.period) : null,
        period: follow ? round1(locked.period) : null,
        breaths,
        impulses,
        expansion: Math.round(expansion * 1000) / 1000,
        cyclePhase: round1((((phase % 1) + 1) % 1) * 100) / 100,
        flow: de > 0.02 ? 1 : de < -0.02 ? -1 : 0,
        suggestTap: !!extra.suggestTap,
        ready: !!extra.ready,
        newBreath,
        lastInterval: lastInterval == null ? null : round1(lastInterval),
        score: corr ? round1(corr.score * 100) / 100 : 0,
        covered: round1(covered),
        source: "acoustic-cadence",
        phaseKnown: false
      };
    }

    return { push, reset, limits: LIMITS };
  }

  /**
   * What the Edge Coach used to do with one broadband RMS sample.
   * Kept so tests can show a spike still drives that mapping to a full open.
   */
  function legacyRmsExpansion(rms) {
    return Math.min(1, Math.max(0, rms) * 25);
  }

  const api = { createBreathListener, bandsFromSpectrum, synthFrames, legacyRmsExpansion, LIMITS };
  g.BreathListen = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
