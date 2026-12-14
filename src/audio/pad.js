/** Soft chords that open on the inhale and settle on the exhale. */
export const PAD_CHORDS = [
  [220, 277.2, 329.6],
  [196, 246.9, 293.7],
  [174.6, 220, 261.6],
  [196, 246.9, 329.6],
];

export function padPose({ expansion = 0, phase = "exhale", enabled = true, silenced = false, cycle = 0, gainCap = 0.045 } = {}) {
  const e = Math.min(1, Math.max(0, Number(expansion) || 0));
  const open = phase === "inhale" || phase === "in" || phase === "inhale2";
  const audible = enabled && !silenced && (phase !== "hold" && phase !== "holdAfter");
  const gain = audible ? Math.min(gainCap, (open ? 0.02 : 0.012) + (open ? 0.025 : 0.01) * e) : 0;
  const frequency = open ? 420 + 900 * e : 280 + 220 * e;
  const chord = PAD_CHORDS[Math.abs(Math.floor(cycle)) % PAD_CHORDS.length];
  return { gain, frequency, chord, audible };
}

/**
 * A quiet chord on the shared AudioContext.
 * Created only after a user gesture, and silent while the speaker mic is listening.
 */
export function createBreathPad(ctx) {
  const voices = PAD_CHORDS[0].map(() => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 500;
    filter.Q.value = 0.4;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    return { osc, gain, filter };
  });
  let started = false;
  let silenced = false;

  function start() {
    if (started || ctx.state === "closed") return;
    started = true;
    voices.forEach((voice) => voice.osc.start());
  }

  return {
    update(params = {}) {
      if (!ctx || ctx.state === "closed") return null;
      const pose = padPose({ ...params, silenced });
      start();
      const t = ctx.currentTime || 0;
      voices.forEach((voice, index) => {
        const freq = pose.chord[index] * (pose.frequency / 500);
        voice.osc.frequency.setTargetAtTime(freq, t, 0.2);
        voice.filter.frequency.setTargetAtTime(pose.frequency, t, 0.2);
        voice.gain.gain.setTargetAtTime(pose.gain / voices.length, t, 0.18);
      });
      return pose;
    },
    silence() {
      silenced = true;
      if (!ctx || ctx.state === "closed") return;
      const t = ctx.currentTime || 0;
      voices.forEach((voice) => {
        voice.gain.gain.cancelScheduledValues(t);
        voice.gain.gain.setValueAtTime(0, t);
      });
    },
    resume() {
      silenced = false;
    },
  };
}
