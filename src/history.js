export const STORAGE_KEY = "shazam-neshimot.v1";

export const ACHIEVEMENTS = [
  { id: "first", title: "נשימה ראשונה" },
  { id: "streak3", title: "3 ימים ברצף" },
  { id: "streak7", title: "7 ימים ברצף" },
  { id: "ten", title: "10 תרגולים" },
  { id: "hour", title: "60 דקות" },
];

export function emptyState() {
  return {
    consent: true,
    chime: false,
    voice: false,
    vibrate: false,
    airflow: true,
    breathSound: true,
    breathPad: false,
    reducedMotion: false,
    reducedChoice: "",
    lineHidden: false,
    night: false,
    largeText: false,
    ambience: "off",
    onboarded: false,
    favorites: [],
    sensitivityDb: 6,
    sessions: [],
    cautions: {},
    hintDismissed: false,
  };
}

export function loadState(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return {
      ...emptyState(),
      ...parsed,
      consent: parsed.consent !== false,
      airflow: parsed.airflow !== false,
      breathSound: parsed.breathSound !== false,
      breathPad: parsed.breathPad === true,
      reducedMotion: parsed.reducedMotion === true,
      reducedChoice: parsed.reducedChoice === "on" || parsed.reducedChoice === "off" ? parsed.reducedChoice : "",
      lineHidden: parsed.lineHidden === true,
      night: parsed.night === true,
      largeText: parsed.largeText === true,
      ambience: parsed.ambience === "ocean" || parsed.ambience === "rain" ? parsed.ambience : "off",
      onboarded: parsed.onboarded === true,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      sensitivityDb: Number.isFinite(parsed.sensitivityDb) ? Math.min(12, Math.max(3, parsed.sensitivityDb)) : 6,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      cautions: parsed.cautions && typeof parsed.cautions === "object" ? parsed.cautions : {},
    };
  } catch {
    return emptyState();
  }
}

export function saveState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}

/** Breaths that belong to this session. A guide never inherits an earlier listen count. */
export function sessionBreaths(kind, counts = {}) {
  if (kind === "guide") return counts.cycles || 0;
  if (kind === "tap") return counts.tapCount || 0;
  return counts.listenBreaths || 0;
}

export function rememberSession(state, session) {
  if (!state.consent) return { state, saved: null };
  const saved = {
    id: session.id || `s-${session.startedAt}`,
    protocolId: session.protocolId || "",
    protocolLabel: session.protocolLabel || "",
    startedAt: session.startedAt,
    durationSec: Math.max(0, Math.round(session.durationSec || 0)),
    cycles: session.cycles || 0,
    breaths: session.breaths || 0,
    bpmBefore: session.bpmBefore ?? null,
    bpmPracticed: session.bpmPracticed ?? null,
    feelingBefore: session.feelingBefore ?? null,
    feelingAfter: session.feelingAfter ?? null,
    endedBy: session.endedBy || "stop",
    breathIntervals: Array.isArray(session.breathIntervals)
      ? session.breathIntervals.filter((value) => Number(value) > 0).slice(0, 80)
      : [],
  };
  return { state: { ...state, sessions: [...state.sessions, saved] }, saved };
}

export function updateSession(state, id, patch) {
  return {
    ...state,
    sessions: state.sessions.map((session) => (session.id === id ? { ...session, ...patch } : session)),
  };
}

export function clearHistory(state) {
  return { ...state, sessions: [], cautions: {} };
}

export function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function streak(sessions, now) {
  const days = new Set(sessions.map((session) => dayKey(new Date(session.startedAt))));
  const today = dayKey(now);
  let cursor = days.has(today) ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : addDays(now, -1);
  if (!days.has(dayKey(cursor))) return 0;
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

const DAY_LETTERS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];

export function weeklyMinutes(sessions, now) {
  const start = addDays(now, -6);
  const buckets = [];
  for (let i = 0; i < 7; i += 1) {
    const day = addDays(start, i);
    const key = dayKey(day);
    const seconds = sessions
      .filter((session) => dayKey(new Date(session.startedAt)) === key)
      .reduce((sum, session) => sum + (Number(session.durationSec) || 0), 0);
    buckets.push({
      key,
      label: DAY_LETTERS[day.getDay()],
      minutes: Math.round((seconds / 60) * 10) / 10,
    });
  }
  return buckets;
}

export function achievementStatus(sessions, now = new Date()) {
  const run = streak(sessions, now);
  const minutes = sessions.reduce((sum, session) => sum + (Number(session.durationSec) || 0), 0) / 60;
  const earned = {
    first: sessions.length >= 1,
    streak3: run >= 3,
    streak7: run >= 7,
    ten: sessions.length >= 10,
    hour: minutes >= 60,
  };
  return ACHIEVEMENTS.map((item) => ({ ...item, earned: Boolean(earned[item.id]) }));
}

export function sessionsToJson(sessions) {
  return JSON.stringify(sessions, null, 2);
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
  return text;
}

export function sessionsToCsv(sessions) {
  const header = ["id", "protocol", "startedAt", "durationSec", "cycles", "breaths", "bpmBefore", "bpmPracticed", "feelingBefore", "feelingAfter", "endedBy"];
  const lines = [header.join(",")];
  sessions.forEach((session) => {
    lines.push(
      [
        session.id,
        session.protocolLabel,
        session.startedAt,
        session.durationSec,
        session.cycles,
        session.breaths,
        session.bpmBefore,
        session.bpmPracticed,
        session.feelingBefore,
        session.feelingAfter,
        session.endedBy,
      ]
        .map(csvCell)
        .join(","),
    );
  });
  return lines.join("\n");
}
