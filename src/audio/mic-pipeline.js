import { BREATH, bandEnergyFromDecibels } from "../dsp/breath-engine.js";

/** Explicit constraints. iOS Safari otherwise strips breath as wind noise. */
export const MIC_CONSTRAINTS = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  },
};

/**
 * Construct and resume an AudioContext. Call this synchronously inside the
 * button click handler — before any await — or iOS Safari leaves it suspended.
 * `webkitAudioContext` covers older iOS.
 */
export function unlockAudioContext(win = window) {
  const AudioCtx = win.AudioContext || win.webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  if (typeof ctx.resume === "function") void ctx.resume();
  return ctx;
}

/**
 * Tracks the in-flight microphone request separately from the live pipeline.
 * Stop or a second listen can happen while getUserMedia is still pending;
 * the stream that arrives later must still have its tracks stopped.
 */
export function createMicSession() {
  let generation = 0;
  let current = null;

  function stopCurrent() {
    current?.stop();
    current = null;
  }

  return {
    stop() {
      generation += 1;
      stopCurrent();
    },
    start() {
      generation += 1;
      stopCurrent();
      const token = generation;
      return {
        isCurrent: () => token === generation,
        claim(pipeline) {
          if (token !== generation) {
            pipeline?.stop();
            return false;
          }
          current = pipeline;
          return true;
        },
      };
    },
  };
}

function releaseStream(stream) {
  stream?.getTracks?.().forEach((track) => track.stop());
}

export async function startMicPipeline({ audioContext, onFrame, isCancelled, mediaDevices }) {
  if (!audioContext) throw new Error("missing-audio-context");
  if (audioContext.state === "suspended" && typeof audioContext.resume === "function") {
    void audioContext.resume();
  }
  const devices = mediaDevices ?? navigator.mediaDevices;
  const stream = await devices.getUserMedia(MIC_CONSTRAINTS);
  if (isCancelled?.()) {
    releaseStream(stream);
    return { stop() {} };
  }
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = BREATH.fftSize;
  analyser.smoothingTimeConstant = 0.12;
  source.connect(analyser);
  const bins = new Float32Array(analyser.frequencyBinCount);
  let running = true;
  let raf = 0;

  const loop = () => {
    if (!running) return;
    analyser.getFloatFrequencyData(bins);
    const energy = bandEnergyFromDecibels(bins, audioContext.sampleRate || 48000, analyser.fftSize);
    onFrame(energy);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      try {
        source.disconnect();
      } catch {
        /* already disconnected */
      }
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}
