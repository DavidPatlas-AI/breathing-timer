/* A 3-minute practice ring stored only in localStorage.
 * The ring fills at 180 seconds. A new calendar day starts again at zero.
 */
(function (g) {
  "use strict";
  const KEY = "bos55-today-v1";
  const GOAL = 180;

  function dayKey(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function read(storage, date) {
    const today = dayKey(date || new Date());
    let parsed = null;
    try { parsed = JSON.parse(storage.getItem(KEY) || "null"); }
    catch (e) { parsed = null; }
    const seconds = parsed && parsed.date === today && Number.isFinite(parsed.seconds) ? Math.max(0, parsed.seconds) : 0;
    return { date: today, seconds, goal: GOAL, fraction: Math.min(1, seconds / GOAL) };
  }

  function write(storage, seconds, date) {
    const today = dayKey(date || new Date());
    const safe = Math.max(0, Math.round(seconds));
    const row = { date: today, seconds: safe };
    storage.setItem(KEY, JSON.stringify(row));
    return { date: today, seconds: safe, goal: GOAL, fraction: Math.min(1, safe / GOAL) };
  }

  function add(storage, seconds, date) {
    const cur = read(storage, date);
    if (!Number.isFinite(seconds) || seconds <= 0) return cur;
    return write(storage, cur.seconds + seconds, date);
  }

  function reset(storage, date) {
    return write(storage, 0, date);
  }

  /* grantedAt is the session elapsed when the microphone was actually allowed.
     Null means the prompt never succeeded, so none of that wait is practice. */
  function credit(elapsed, grantedAt) {
    if (grantedAt == null || !Number.isFinite(grantedAt) || !Number.isFinite(elapsed)) return 0;
    return Math.max(0, elapsed - grantedAt);
  }

  const api = { KEY, GOAL, dayKey, read, add, reset, credit };
  g.TodayRing = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
