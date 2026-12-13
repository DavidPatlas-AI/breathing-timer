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
