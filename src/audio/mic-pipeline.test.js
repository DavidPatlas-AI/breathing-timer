import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MIC_CONSTRAINTS,
  SIMPLE_MIC_CONSTRAINTS,
  buildMonitorGraph,
  createMicSession,
  setPlayAndRecord,
  startMicPipeline,
  unlockAudioContext,
} from "./mic-pipeline.js";

test("getUserMedia constraints disable the iOS filters that erase breath", () => {
  assert.deepEqual(MIC_CONSTRAINTS, {
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
  });
});

test("AudioContext is constructed and resumed synchronously in the gesture", () => {
  const calls = [];
  class FakeAudioContext {
    constructor() {
      calls.push("new");
      this.state = "suspended";
    }
    resume() {
      calls.push("resume");
      this.state = "running";
      return Promise.resolve();
    }
  }
  const ctx = unlockAudioContext({ AudioContext: FakeAudioContext });
  assert.deepEqual(calls, ["new", "resume"]);
  assert.equal(ctx.state, "running");
});

test("stopping while the mic prompt is open stops the stream that arrives later", () => {
  const session = createMicSession();
  const attempt = session.start();
  session.stop();
  const stopped = [];
  const kept = attempt.claim({ stop: () => stopped.push("late") });
  assert.equal(kept, false);
  assert.deepEqual(stopped, ["late"]);
});

test("a second listen drops the previous stream, including one still starting", () => {
  const session = createMicSession();
  const first = session.start();
  const stopped = [];
  assert.equal(first.claim({ stop: () => stopped.push("first") }), true);
  const second = session.start();
  assert.deepEqual(stopped, ["first"]);
  const late = session.start();
  assert.equal(second.claim({ stop: () => stopped.push("second") }), false);
  assert.equal(late.claim({ stop: () => stopped.push("late") }), true);
  session.stop();
  assert.deepEqual(stopped, ["first", "second", "late"]);
});

test("a cancelled listen releases the microphone before analysis starts", async () => {
  const stopped = [];
  const frames = [];
  const handle = await startMicPipeline({
    audioContext: { state: "running" },
    mediaDevices: {
      getUserMedia: async () => ({
        getTracks: () => [{ stop: () => stopped.push("track") }],
      }),
    },
    isCancelled: () => true,
    onFrame: (energy) => frames.push(energy),
  });
  handle.stop();
  assert.deepEqual(stopped, ["track"]);
  assert.deepEqual(frames, []);
});

test("the monitor graph is pulled by a silent gain into the destination", () => {
  const connected = [];
  const gain = { value: 1 };
  const analyser = { fftSize: 0, smoothingTimeConstant: 0 };
  const source = { connect(node) { connected.push(node); } };
  const sink = { gain, connect(node) { connected.push(["sink", node]); } };
  const ctx = {
    destination: { id: "dest" },
    createMediaStreamSource: () => source,
    createAnalyser: () => analyser,
    createGain: () => sink,
  };
  const graph = buildMonitorGraph(ctx, {});
  assert.equal(graph.sink.gain.value, 0);
  assert.equal(analyser.fftSize, 2048);
  assert.ok(connected.includes(analyser));
  assert.ok(connected.includes(sink));
});

test("play-and-record is set before capture and restored after", () => {
  const session = { type: "auto" };
  const restore = setPlayAndRecord(session);
  assert.equal(session.type, "play-and-record");
  restore();
  assert.equal(session.type, "auto");
  assert.deepEqual(SIMPLE_MIC_CONSTRAINTS, { audio: true });
});

test("a failed play-and-record attempt does not pin an old baseline", () => {
  const box = { value: "auto", fail: false };
  const session = {
    get type() {
      return box.value;
    },
    set type(next) {
      if (box.fail && next === "play-and-record") throw new Error("blocked");
      box.value = next;
    },
  };
  const restore = setPlayAndRecord(session);
  restore();
  assert.equal(session.type, "auto");
  session.type = "playback";
  box.fail = true;
  const failed = setPlayAndRecord(session);
  failed();
  assert.equal(session.type, "playback");
  box.fail = false;
  session.type = "ambient";
  const next = setPlayAndRecord(session);
  assert.equal(session.type, "play-and-record");
  next();
  assert.equal(session.type, "ambient");
});

test("a stale capture does not restore over a newer play-and-record session", () => {
  const session = { type: "auto" };
  const restoreOld = setPlayAndRecord(session);
  const restoreNew = setPlayAndRecord(session);
  restoreOld();
  assert.equal(session.type, "play-and-record");
  restoreNew();
  assert.equal(session.type, "auto");
});

test("a denied microphone restores the audio session", async () => {
  const session = { type: "auto" };
  await assert.rejects(
    () => startMicPipeline({
      audioContext: { state: "running" },
      audioSession: session,
      mediaDevices: {
        getUserMedia: async () => {
          throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
        },
      },
    }),
    /denied/,
  );
  assert.equal(session.type, "auto");
});

test("replacing a silent track does not report the microphone as ended", async () => {
  const losses = [];
  const calls = [];
  let now = 1000;
  const realNow = performance.now.bind(performance);
  const realRaf = globalThis.requestAnimationFrame;
  const realCancel = globalThis.cancelAnimationFrame;
  let scheduled = null;
  performance.now = () => now;
  globalThis.requestAnimationFrame = (fn) => {
    scheduled = fn;
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {
    scheduled = null;
  };
  const makeTrack = () => {
    const listeners = [];
    return {
      readyState: "live",
      muted: false,
      label: "mic",
      getSettings: () => ({ echoCancellation: false }),
      addEventListener(type, fn) {
        if (type === "ended") listeners.push(fn);
      },
      removeEventListener(type, fn) {
        if (type !== "ended") return;
        const index = listeners.indexOf(fn);
        if (index >= 0) listeners.splice(index, 1);
      },
      stop() {
        this.readyState = "ended";
        listeners.slice().forEach((fn) => fn());
      },
    };
  };
  const analyser = {
    fftSize: 32,
    frequencyBinCount: 16,
    smoothingTimeConstant: 0,
    getFloatFrequencyData(bins) { bins.fill(-160); },
    getFloatTimeDomainData(samples) { samples.fill(0); },
  };
  try {
    const handle = await startMicPipeline({
      audioContext: {
        state: "running",
        sampleRate: 48000,
        destination: {},
        resume() {},
        createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
        createAnalyser: () => analyser,
        createGain: () => ({ gain: { value: 1 }, connect() {} }),
      },
      mediaDevices: {
        getUserMedia: async () => {
          calls.push("open");
          return { getTracks: () => [makeTrack()] };
        },
      },
      onSample(detail) {
        if (detail?.lost) losses.push(detail.ended);
      },
    });
    scheduled?.();
    now = 4000;
    const pending = scheduled?.();
    await Promise.resolve();
    await Promise.resolve();
    handle.stop();
    assert.equal(typeof pending, "undefined");
    assert.deepEqual(losses, []);
    assert.equal(calls.length, 2);
  } finally {
    performance.now = realNow;
    globalThis.requestAnimationFrame = realRaf;
    globalThis.cancelAnimationFrame = realCancel;
  }
});

test("headset mode switches to an AirPods input and keeps echo cancellation off", async () => {
  const calls = [];
  const realRaf = globalThis.requestAnimationFrame;
  const realCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  const streamFor = (id, label) => ({
    getTracks: () => [
      {
        label,
        stop() {},
        getSettings: () => ({ deviceId: id, echoCancellation: false }),
      },
    ],
  });
  const handle = await startMicPipeline({
    audioContext: {
      state: "running",
      destination: {},
      resume() {},
      createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
      createAnalyser: () => ({ fftSize: 2048, smoothingTimeConstant: 0, frequencyBinCount: 8 }),
      createGain: () => ({ gain: { value: 1 }, connect() {} }),
    },
    preferHeadset: true,
    mediaDevices: {
      async getUserMedia(constraints) {
        calls.push(constraints);
        const id = constraints.audio?.deviceId?.exact || "built-in";
        return streamFor(id, id === "pods" ? "AirPods" : "iPhone Microphone");
      },
      async enumerateDevices() {
        return [
          { kind: "audioinput", deviceId: "built-in", label: "iPhone Microphone" },
          { kind: "audioinput", deviceId: "pods", label: "AirPods" },
        ];
      },
    },
    isCancelled: () => false,
  });
  handle.stop();
  globalThis.requestAnimationFrame = realRaf;
  globalThis.cancelAnimationFrame = realCancel;
  assert.equal(calls.length, 2);
  assert.equal(calls[1].audio.deviceId.exact, "pods");
  assert.equal(calls[1].audio.echoCancellation, false);
});

test("webkitAudioContext is used when AudioContext is missing", () => {
  const calls = [];
  class FakeWebkit {
    constructor() {
      calls.push("webkit");
    }
    resume() {
      calls.push("resume");
    }
  }
  const ctx = unlockAudioContext({ webkitAudioContext: FakeWebkit });
  assert.ok(ctx);
  assert.deepEqual(calls, ["webkit", "resume"]);
});
