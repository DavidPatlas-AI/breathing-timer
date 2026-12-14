import { pickHeadsetInput } from "./headset.js";
import { BREATH, bandEnergyFromDecibels } from "../dsp/breath-engine.js";
import { bandLevels, dbfsFromSamples, shouldRetrySilentStream, spectralFlatness } from "../dsp/mic-features.js";

/** Explicit constraints. iOS Safari otherwise strips breath as wind noise. */
export const MIC_CONSTRAINTS = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  },
};

/** Used once if the detailed constraints come back as a silent track. */
export const SIMPLE_MIC_CONSTRAINTS = { audio: true };

let audioSessionEpoch = 0;
let audioSessionBaseline = null;
let audioSessionBaselineSet = false;

/** Safari 16.4+ can keep the mic alive beside playback. */
export function setPlayAndRecord(audioSession) {
  if (!audioSession || typeof audioSession !== "object") return () => {};
  const epoch = ++audioSessionEpoch;
  const previous = audioSession.type;
  try {
    audioSession.type = "play-and-record";
  } catch {
    if (epoch === audioSessionEpoch) audioSessionEpoch -= 1;
    return () => {};
  }
  if (!audioSessionBaselineSet) {
    audioSessionBaseline = previous;
    audioSessionBaselineSet = true;
  }
  return () => {
    if (epoch !== audioSessionEpoch) return;
    try {
      audioSession.type = audioSessionBaseline;
    } catch {
      /* leave the session as the page found it */
    }
    audioSessionBaseline = null;
    audioSessionBaselineSet = false;
  };
}

/**
 * Analyser plus a silent gain into the destination. WebKit may skip a graph
 * that nothing pulls.
 */
export function buildMonitorGraph(audioContext, stream) {
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.12;
  const sink = audioContext.createGain();
  sink.gain.value = 0;
  source.connect(analyser);
  if (audioContext.destination && typeof sink.connect === "function") {
    source.connect(sink);
    sink.connect(audioContext.destination);
  }
  return { source, analyser, sink };
}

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

export async function startMicPipeline({
  audioContext,
  onFrame,
  onSample,
  isCancelled,
  mediaDevices,
  audioSession,
  constraints = MIC_CONSTRAINTS,
  preferHeadset = false,
}) {
  if (!audioContext) throw new Error("missing-audio-context");
  const restoreSession = setPlayAndRecord(audioSession ?? globalThis.navigator?.audioSession);
  if (audioContext.state === "suspended" && typeof audioContext.resume === "function") {
    void audioContext.resume();
  }
  const devices = mediaDevices ?? navigator.mediaDevices;
  let retried = constraints === SIMPLE_MIC_CONSTRAINTS;
  let stream;
  try {
    stream = await devices.getUserMedia(constraints);
  } catch (error) {
    restoreSession();
    throw error;
  }
  if (isCancelled?.()) {
    releaseStream(stream);
    restoreSession();
    return { stop() {} };
  }
  if (preferHeadset && typeof devices.enumerateDevices === "function") {
    try {
      const picked = pickHeadsetInput(await devices.enumerateDevices());
      const currentId = stream.getTracks?.()[0]?.getSettings?.().deviceId;
      if (picked?.deviceId && picked.deviceId !== currentId) {
        const audio = constraints?.audio && typeof constraints.audio === "object" ? { ...constraints.audio } : { ...MIC_CONSTRAINTS.audio };
        audio.deviceId = { exact: picked.deviceId };
        const next = await devices.getUserMedia({ audio });
        if (isCancelled?.()) {
          releaseStream(stream);
          releaseStream(next);
          restoreSession();
          return { stop() {} };
        }
        releaseStream(stream);
        stream = next;
      }
    } catch {
      /* keep the microphone that already opened */
    }
  }
  if (isCancelled?.()) {
    releaseStream(stream);
    restoreSession();
    return { stop() {} };
  }
  if (typeof audioContext.resume === "function") void audioContext.resume();

  let graph = buildMonitorGraph(audioContext, stream);
  let track = stream.getTracks()[0];
  const bins = new Float32Array(graph.analyser.frequencyBinCount || 1024);
  const time = new Float32Array(graph.analyser.fftSize || 2048);
  let running = true;
  let raf = 0;
  let heardAt = null;
  let retrying = false;
  let replacing = false;
  let trackLost = null;

  const detachTrack = () => {
    if (track && trackLost) {
      track.removeEventListener?.("mute", trackLost);
      track.removeEventListener?.("ended", trackLost);
    }
    trackLost = null;
  };

  const stopGraph = () => {
    try {
      graph.source.disconnect();
    } catch {
      /* already disconnected */
    }
    detachTrack();
    releaseStream(stream);
  };

  const attachTrack = (nextTrack) => {
    detachTrack();
    track = nextTrack;
    if (!track) return;
    trackLost = () => {
      if (!running || replacing) return;
      onSample?.({ lost: true, muted: track.muted === true, ended: track.readyState === "ended" });
    };
    track.addEventListener?.("mute", trackLost);
    track.addEventListener?.("ended", trackLost);
  };
  attachTrack(track);

  const loop = () => {
    if (!running) return;
    if (typeof graph.analyser.getFloatFrequencyData === "function") graph.analyser.getFloatFrequencyData(bins);
    if (typeof graph.analyser.getFloatTimeDomainData === "function") graph.analyser.getFloatTimeDomainData(time);
    const sampleRate = audioContext.sampleRate || 48000;
    const levels = bandLevels(bins, sampleRate, graph.analyser.fftSize || BREATH.fftSize);
    const level = dbfsFromSamples(time);
    const energy = bandEnergyFromDecibels(bins, sampleRate, graph.analyser.fftSize || BREATH.fftSize);
    const linear = new Float32Array(bins.length);
    for (let i = 0; i < bins.length; i += 1) {
      const db = Number(bins[i]);
      linear[i] = Number.isFinite(db) ? 10 ** (Math.max(db, -100) / 20) : 0;
    }
    const flatness = spectralFlatness(linear);
    if (heardAt == null) heardAt = performance.now();
    const detail = {
      ...levels,
      ...level,
      energy,
      flatness,
      settings: track?.getSettings?.() || {},
      state: audioContext.state,
      sampleRate,
      muted: track?.muted === true,
      label: track?.label || "",
    };
    onFrame?.(energy, detail);
    onSample?.(detail);
    if (!retrying && shouldRetrySilentStream({ dbfs: level.dbfs, elapsedMs: performance.now() - heardAt, retried })) {
      retrying = true;
      retried = true;
      void (async () => {
        replacing = true;
        stopGraph();
        try {
          if (isCancelled?.() || !running) return;
          stream = await devices.getUserMedia(SIMPLE_MIC_CONSTRAINTS);
          if (isCancelled?.() || !running) {
            releaseStream(stream);
            return;
          }
          if (typeof audioContext.resume === "function") void audioContext.resume();
          graph = buildMonitorGraph(audioContext, stream);
          attachTrack(stream.getTracks()[0]);
          heardAt = performance.now();
        } catch {
          onSample?.({ lost: true, muted: true, ended: false });
        } finally {
          replacing = false;
          retrying = false;
        }
      })();
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    stream,
    label: stream.getTracks?.()[0]?.label || "",
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      stopGraph();
      restoreSession();
    },
  };
}
