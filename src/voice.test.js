import assert from "node:assert/strict";
import { test } from "node:test";
import { hebrewVoice, isIos, speakHebrew, vibrateSupported } from "./voice.js";

test("Hebrew speech is used only when a he-IL voice exists", () => {
  const spoken = [];
  class Utterance {
    constructor(text) {
      this.text = text;
    }
  }
  const synth = {
    getVoices: () => [{ lang: "en-US" }, { lang: "he-IL", name: "Carmit" }],
    cancel() {},
    speak(utterance) {
      spoken.push(utterance);
    },
  };
  assert.equal(hebrewVoice(synth).lang, "he-IL");
  assert.equal(speakHebrew("שאיפה", synth, Utterance), true);
  assert.equal(spoken[0].text, "שאיפה");
  assert.equal(spoken[0].lang, "he-IL");
  const englishOnly = { getVoices: () => [{ lang: "en-US" }], speak() {} };
  assert.equal(speakHebrew("נשיפה", englishOnly, Utterance), false);
  assert.equal(speakHebrew("החזק", null, Utterance), false);
});

test("vibration is hidden where iOS Safari cannot vibrate", () => {
  const iphone = { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5, vibrate() {} };
  const ipad = { userAgent: "Mozilla", platform: "MacIntel", maxTouchPoints: 5, vibrate() {} };
  const desktop = { userAgent: "Chrome", platform: "Linux", maxTouchPoints: 0, vibrate() {} };
  assert.equal(isIos(iphone), true);
  assert.equal(isIos(ipad), true);
  assert.equal(vibrateSupported(iphone), false);
  assert.equal(vibrateSupported(ipad), false);
  assert.equal(vibrateSupported(desktop), true);
  assert.equal(vibrateSupported({ userAgent: "Chrome", platform: "Linux", maxTouchPoints: 0 }), false);
});
