/** Envelope for the Duet v9.1 filtered-noise breath. Time is milliseconds. */
export const BREATH_PEAK_GAIN = 0.12;
export const SUB_PEAK_GAIN = 0.03;

export function clamp01(value) {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

/** Inhale 900–1400 Hz. Exhale, and any other phase, 450–800 Hz. */
export function breathFilterHz(phase, expansion) {
  const e = clamp01(expansion);
  if (phase === "inhale" || phase === "in") return 900 + 500 * e;
  return 450 + 350 * e;
}

export function createBreathEnvelope() {
  let prevE = 0;
  let prevSec = null;
  let silenced = false;

  return {
    step({ expansion = 0, phase = "inhale", timeMs = 0, enabled = true, gainScale = 1 } = {}) {
      const e = clamp01(expansion);
      const sec = timeMs / 1000;
      const dt = prevSec == null ? 0.016 : Math.max(0.016, sec - prevSec);
      const speed = Math.min(1, (Math.abs(e - prevE) / dt) * 1.6);
      prevE = e;
      prevSec = sec;
      const held = phase === "hold" || phase === "holdAfter";
      const audible = enabled && !silenced && !held;
      const scale = Math.min(1, Math.max(0, Number(gainScale)));
      const gain = audible ? BREATH_PEAK_GAIN * speed * (Number.isFinite(scale) ? scale : 1) : 0;
      const subGain = audible ? Math.min(SUB_PEAK_GAIN, SUB_PEAK_GAIN * speed) : 0;
      return {
        gain,
        subGain,
        frequency: breathFilterHz(phase, e),
        subFrequency: 70 + 20 * e,
        speed: audible ? speed : 0,
      };
    },
    silence() {
      silenced = true;
      prevE = 0;
      return { gain: 0, subGain: 0, speed: 0 };
    },
    resume() {
      silenced = false;
    },
  };
}

/**
 * Brown-ish noise through a bandpass, plus a very quiet sine body.
 * The graph is created on the shared AudioContext inside a user gesture.
 */
export function createBreathTone(ctx) {
  const envelope = createBreathEnvelope();
  const rate = ctx.sampleRate || 48000;
  const buffer = ctx.createBuffer(1, rate * 2, rate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < data.length; i += 1) {
    brown = 0.97 * brown + 0.03 * (Math.random() * 2 - 1);
    data[i] = brown * 4;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.7;
  filter.frequency.value = 700;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(ctx.destination);

  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.value = 80;
  const subGain = ctx.createGain();
  subGain.gain.value = 0;
  sub.connect(subGain).connect(ctx.destination);

  let started = false;
  function start() {
    if (started || ctx.state === "closed") return;
    started = true;
    source.start();
    sub.start();
  }

  return {
    update(params) {
      if (!ctx || ctx.state === "closed") return;
      start();
      const pose = envelope.step(params);
      const t = ctx.currentTime || 0;
      gain.gain.setTargetAtTime(pose.gain, t, 0.12);
      filter.frequency.setTargetAtTime(pose.frequency, t, 0.15);
      sub.frequency.setTargetAtTime(pose.subFrequency, t, 0.15);
      subGain.gain.setTargetAtTime(Math.min(SUB_PEAK_GAIN, pose.subGain), t, 0.12);
      return pose;
    },
    silence() {
      const pose = envelope.silence();
      if (!ctx || ctx.state === "closed") return pose;
      const t = ctx.currentTime || 0;
      gain.gain.cancelScheduledValues(t);
      subGain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(0, t);
      subGain.gain.setValueAtTime(0, t);
      return pose;
    },
    resume() {
      envelope.resume();
    },
  };
}
