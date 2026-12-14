/**
 * How a practice starts. Listening is the only path that asks for the microphone.
 * Tiles, the home guided button, and a denied mic all stay in guided mode.
 */
export function launchPlan(source) {
  if (source === "listen") return { mode: "listen", requestMic: true, start: false, arm: false, note: "" };
  if (source === "mic-denied") {
    return {
      mode: "guide",
      requestMic: false,
      start: true,
      arm: false,
      preset: "relax",
      note: "נמשיך בתרגול מודרך, בלי מיקרופון.",
    };
  }
  if (source === "tile") {
    return {
      mode: "guide",
      requestMic: false,
      start: false,
      arm: true,
      note: "תרגול מודרך בלי מיקרופון. בחרו דקה אחת, שתי דקות או 5 דקות.",
    };
  }
  return { mode: "guide", requestMic: false, start: false, arm: false, note: "" };
}
