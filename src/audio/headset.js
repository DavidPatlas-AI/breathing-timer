export const HEADSET_LABEL = /airpods|headset|headphone|bluetooth|אוזנ/i;

export function pickHeadsetInput(devices) {
  return (devices || []).find((device) => device?.kind === "audioinput" && HEADSET_LABEL.test(device.label || "")) || null;
}

export function pickHeadsetOutput(devices) {
  return (devices || []).find((device) => device?.kind === "audiooutput" && HEADSET_LABEL.test(device.label || "")) || null;
}

/** Device id for headphone output. An empty string is the phone speaker. */
export function headsetSinkId(devices, active) {
  if (!active) return "";
  return pickHeadsetOutput(devices)?.deviceId || "";
}

export function describeMic(label) {
  const text = String(label || "").trim();
  if (HEADSET_LABEL.test(text)) return `אוזניות: ${text}`;
  if (!text) return "מיקרופון ברירת המחדל";
  return `מיקרופון: ${text}`;
}

/** Playback stays quiet so a headset mic at the mouth does not hear the guide. */
export function echoSafeGain(expansion) {
  const amount = Math.min(1, Math.max(0, Number(expansion) || 0));
  return Math.min(0.04, 0.012 + 0.028 * amount);
}

/** The person sped up, so the guide should join and calm the pace. */
export function breathSpedUp(rates) {
  const values = (rates || []).filter((rate) => Number.isFinite(rate));
  if (values.length < 2) return false;
  const first = values[0];
  const latest = values[values.length - 1];
  return latest >= first + 1.5 || latest >= 16;
}
