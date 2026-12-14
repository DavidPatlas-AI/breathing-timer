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

/** End-of-session bell from Duet v9.1: 528 then 792, staggered by 180 ms. */
export function playSessionBell(ctx) {
  if (!ctx || ctx.state === "closed") return;
  const start = ctx.currentTime || 0;
  [528, 792].forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, start);
    const t0 = start + index * 0.18;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.07, t0 + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0005, t0 + 2.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 2.45);
  });
}
