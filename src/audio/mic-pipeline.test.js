import assert from "node:assert/strict";
import { test } from "node:test";
import { MIC_CONSTRAINTS, unlockAudioContext } from "./mic-pipeline.js";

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
