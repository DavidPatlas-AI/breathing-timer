/** Time-of-day suggestion. Morning focus, afternoon reset, night sleep. */
export function dailyRecommendation(date) {
  const hour = date.getHours();
  if (hour < 11) {
    return { id: "balance", title: "תרגיל הבוקר", detail: "איזון קצר לריכוז", preset: "balance" };
  }
  if (hour < 18) {
    return { id: "relax", title: "איפוס אחר הצהריים", detail: "רגיעה 4-6", preset: "relax" };
  }
  return { id: "winddown", title: "המלצת הלילה", detail: "שינה הדרגתית", preset: "winddown" };
}

/** A simple practice score. Not a medical measure. */
export function calmScore({ streak = 0, feelingBefore = null, feelingAfter = null, weekSessions = 0 } = {}) {
  const streakPart = Math.min(40, streak * 8);
  let feelingPart = 0;
  if (feelingBefore != null && feelingAfter != null) {
    feelingPart = Math.min(30, Math.max(0, (feelingAfter - feelingBefore) * 10 + 10));
  }
  const consistency = Math.min(30, weekSessions * 6);
  return Math.round(streakPart + feelingPart + consistency);
}

export function reminderIcs({ hour = 21, minute = 0 } = {}) {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Shazam Neshimot//HE",
    "BEGIN:VEVENT",
    "UID:shazam-neshimot-daily@local",
    `DTSTART:20260101T${hh}${mm}00`,
    "RRULE:FREQ=DAILY",
    "SUMMARY:שזם נשימות",
    "DESCRIPTION:תזכורת לתרגול נשימה קצר. הכל נשאר במכשיר.",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export const GOALS = [
  { id: "all", label: "הכל" },
  { id: "calm", label: "הרגעה" },
  { id: "focus", label: "ריכוז" },
  { id: "sleep", label: "שינה" },
  { id: "favorites", label: "מועדפים" },
];

export function protocolsForGoal(protocols, goal, favorites = []) {
  const list = protocols || [];
  if (goal === "favorites") return list.filter((item) => favorites.includes(item.id));
  if (!goal || goal === "all") return list;
  return list.filter((item) => item.goal === goal || item.custom);
}

export const ONBOARDING = [
  { title: "שזם נשימות", body: "תרגול נשימה קצר עם מודל ריאות. זה כלי להרגעה, לא מכשיר רפואי." },
  { title: "בלי ידיים", body: "אפשר להניח את הטלפון על הבטן. הוא מרגיש את הנשימה, ואחרי שתי נשימות נושם איתך ומאט. אם אין חיישן, חוזרים להחזיק בזמן השאיפה." },
  { title: "עם אוזניות", body: "«לנשום עם אוזניות» משתמש במיקרופון שקרוב לפה. הקול והמוזיקה יוצאים לאוזניות, ואם הנשימה מואצת התרגול מרגיע." },
  { title: "איך להחזיק", body: "בלי אוזניות, נשפו בעדינות אל הקצה התחתון, שם המיקרופון." },
  { title: "אם לא מרגישים טוב", body: "כפתור «איני מרגיש/ה טוב» עוצר הכל מיד. שובים, נושמים כרגיל, ובחירום 101." },
  { title: "הכל נשאר כאן", body: "אין שרת ואין העלאה. להתקנה: שיתוף ← הוסף למסך הבית." },
];
