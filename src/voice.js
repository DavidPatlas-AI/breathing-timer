export function isIos(nav = typeof navigator === "undefined" ? { userAgent: "", platform: "", maxTouchPoints: 0 } : navigator) {
  const ua = nav.userAgent || "";
  return /iPad|iPhone|iPod/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
}

export function vibrateSupported(nav = typeof navigator === "undefined" ? {} : navigator) {
  return typeof nav.vibrate === "function" && !isIos(nav);
}

export function hebrewVoice(synth) {
  if (!synth?.getVoices) return null;
  return synth.getVoices().find((voice) => /^(he|iw)([-_]|$)/i.test(voice.lang || "")) || null;
}

/** Returns true when a Hebrew utterance was queued. Otherwise the caller should chime. */
export function speakHebrew(text, synth, Utterance = globalThis.SpeechSynthesisUtterance) {
  const voice = hebrewVoice(synth);
  if (!voice || typeof synth?.speak !== "function" || typeof Utterance !== "function") return false;
  const utterance = new Utterance(text);
  utterance.lang = "he-IL";
  utterance.voice = voice;
  utterance.rate = 0.92;
  if (typeof synth.cancel === "function") synth.cancel();
  synth.speak(utterance);
  return true;
}

export function stopSpeech(synth) {
  if (typeof synth?.cancel === "function") synth.cancel();
}
