/** Soft ocean or rain from filtered noise. No sample files. */
export function createAmbience(ctx) {
  const rate = ctx.sampleRate || 48000;
  const buffer = ctx.createBuffer(1, rate * 2, rate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < data.length; i += 1) {
    brown = 0.98 * brown + 0.02 * (Math.random() * 2 - 1);
    data[i] = brown * 3;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 400;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(ctx.destination);
  let started = false;
  let mode = "off";

  function apply(next) {
    mode = next === "ocean" || next === "rain" ? next : "off";
    const t = ctx.currentTime || 0;
    if (mode === "off") {
      gain.gain.setTargetAtTime(0, t, 0.2);
      return;
    }
    if (!started && ctx.state !== "closed") {
      started = true;
      source.start();
    }
    filter.type = mode === "rain" ? "highpass" : "lowpass";
    filter.frequency.setTargetAtTime(mode === "rain" ? 1800 : 420, t, 0.2);
    gain.gain.setTargetAtTime(0.035, t, 0.25);
  }

  return {
    set(next) {
      if (!ctx || ctx.state === "closed") return;
      apply(next);
    },
    stop() {
      if (!ctx || ctx.state === "closed") return;
      const t = ctx.currentTime || 0;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(0, t);
      mode = "off";
    },
  };
}