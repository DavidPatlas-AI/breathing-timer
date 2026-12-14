import assert from "node:assert/strict";
import test from "node:test";
import { breathSpedUp, describeMic, echoSafeGain, headsetSinkId, pickHeadsetInput, pickHeadsetOutput } from "./headset.js";

const devices = [
  { kind: "audioinput", deviceId: "built-in", label: "iPhone Microphone" },
  { kind: "audioinput", deviceId: "pods", label: "AirPods Pro" },
  { kind: "audiooutput", deviceId: "speaker", label: "Speaker" },
  { kind: "audiooutput", deviceId: "buds", label: "Bluetooth Headphones" },
];

test("a headset input is preferred when its label matches", () => {
  assert.equal(pickHeadsetInput(devices)?.deviceId, "pods");
  assert.equal(pickHeadsetOutput(devices)?.deviceId, "buds");
  assert.equal(pickHeadsetInput([{ kind: "audioinput", deviceId: "mic", label: "מיקרופון אוזניות" }])?.deviceId, "mic");
  assert.equal(pickHeadsetInput([{ kind: "audioinput", label: "MacBook Microphone" }]), null);
});

test("headphone output returns to the speaker when listening stops", () => {
  assert.equal(headsetSinkId(devices, true), "buds");
  assert.equal(headsetSinkId(devices, false), "");
  assert.equal(headsetSinkId([{ kind: "audiooutput", deviceId: "speaker", label: "Speaker" }], true), "");
});

test("the diagnostics line names the microphone in use", () => {
  assert.match(describeMic("AirPods"), /אוזניות/);
  assert.match(describeMic(""), /ברירת המחדל/);
  assert.match(describeMic("Built-in"), /מיקרופון/);
});

test("headset playback stays quiet enough to limit echo", () => {
  assert.ok(echoSafeGain(0) <= 0.02);
  assert.ok(echoSafeGain(1) <= 0.04);
  assert.ok(echoSafeGain(4) <= 0.04);
});

test("a faster breath asks the guide to calm down", () => {
  assert.equal(breathSpedUp([10]), false);
  assert.equal(breathSpedUp([10, 12]), true);
  assert.equal(breathSpedUp([18, 17]), true);
  assert.equal(breathSpedUp([8, 9]), false);
});
