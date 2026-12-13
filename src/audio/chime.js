/** Soft sine blips for inhale / exhale edges. Silent unless the user opted in. */
export function playChime(ctx, frequency) {
  if (!ctx || ctx.state === "closed" || !frequency) return;
  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.035, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + 0.36);
}

export const CHIME_FREQ = {
  inhale: 494,
  hold: 330,
  exhale: 370,
};
