/* Optional calm targets for Stage 1. Practice cues, not a prescription.
 * Rates stay inside the Edge Coach window (4–20 / min). 4-7-8 and box
 * breathing are named as the familiar patterns; the coach uses a long
 * exhale or an even rhythm near 6/min rather than a cycle under 4/min.
 */
(function (g) {
  "use strict";
  const PRESETS = [
    { id: "coherent", label: "קוהרנטית 6/דקה", rate: 6, ratio: 1, blurb: "שאיפה ונשיפה שוות, בערך עשר שניות למחזור." },
    { id: "relax478", label: "הרגעה 4-7-8", rate: 6, ratio: 2, blurb: "שאיפה קצרה ונשיפה ארוכה. העצירה באמצע היא רמז לתרגול, לא מדידה." },
    { id: "box", label: "קופסה 4-4-4-4", rate: 6, ratio: 1, blurb: "ארבעה חלקים שווים. רמז לקצב, לא מדידה." },
    { id: "sleep", label: "לפני שינה", rate: 5, ratio: 1.6, blurb: "קצב איטי יותר, עם נשיפה ארוכה." }
  ];
  function byId(id) { return PRESETS.find(p => p.id === id) || null; }
  const api = { PRESETS, byId };
  g.CalmPresets = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
