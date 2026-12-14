/** Hebrew counts that agree with the noun. Never "1 שניות". */
export function hebrewSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "";
  const nearest = Math.round(n * 10) / 10;
  if (Math.abs(nearest - 1) < 0.05) return "שנייה אחת";
  if (Math.abs(nearest - 2) < 0.05) return "שתי שניות";
  const text = Number.isInteger(nearest) ? String(nearest) : String(nearest);
  return `${text} שניות`;
}

export function hebrewMinutes(value) {
  const n = Math.round(Number(value) || 0);
  if (n === 1) return "דקה אחת";
  if (n === 2) return "שתי דקות";
  return `${n} דקות`;
}

export function hebrewDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes <= 0) return hebrewSeconds(rest);
  if (rest === 0) return hebrewMinutes(minutes);
  return `${hebrewMinutes(minutes)} ו־${hebrewSeconds(rest)}`;
}

/** One leaf per breath. A longer period grows a longer leaf. */
export function breathLeaves(intervals) {
  const rows = (intervals || [])
    .map((item) => {
      if (Array.isArray(item)) return { period: Number(item[0]) || 0, inStep: Boolean(item[1]) };
      return { period: Number(item) || 0, inStep: true };
    })
    .filter((row) => row.period > 0);
  if (!rows.length) return [];
  const lo = Math.min(...rows.map((row) => row.period));
  const hi = Math.max(...rows.map((row) => row.period));
  const width = Math.min(0.5, (Math.PI / rows.length) * 0.9);
  return rows.map((row, index) => ({
    angle: -Math.PI / 2 + (index / rows.length) * Math.PI * 2,
    length: 26 + 48 * (hi > lo ? (row.period - lo) / (hi - lo) : 0.6),
    width,
    inStep: row.inStep,
  }));
}

export function printCaption({ name = "", durationSec = 0, date = new Date() } = {}) {
  const when = date instanceof Date ? date : new Date(date);
  const dateText = Number.isNaN(when.getTime())
    ? ""
    : when.toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric" });
  return {
    name: name || "תרגול",
    duration: hebrewDuration(durationSec),
    date: dateText,
  };
}

/** Start-of-round pace versus end-of-round pace. Hidden until three rounds. */
export function trendMath(sessions) {
  const note = "מדד תרגול אישי, לא מדד רפואי";
  const finiteRate = (value) => value != null && value !== "" && Number.isFinite(Number(value));
  const rows = (sessions || []).filter(
    (session) => finiteRate(session?.bpmBefore) && finiteRate(session?.bpmPracticed),
  );
  if (rows.length < 3) return { show: false, note, start: null, end: null, points: [] };
  const points = rows.slice(-12).map((session) => ({
    start: Number(session.bpmBefore),
    end: Number(session.bpmPracticed),
  }));
  const avg = (key) => points.reduce((sum, row) => sum + row[key], 0) / points.length;
  return {
    show: true,
    note,
    start: Math.round(avg("start") * 10) / 10,
    end: Math.round(avg("end") * 10) / 10,
    points,
  };
}

export function trendSvg(points) {
  if (!points?.length) return "";
  const all = points.flatMap((row) => [row.start, row.end]);
  const lo = Math.min(...all) - 0.5;
  const hi = Math.max(...all) + 0.5;
  const span = hi - lo || 1;
  const xAt = (index) => (points.length === 1 ? 150 : 8 + (index / (points.length - 1)) * 284);
  const yAt = (value) => 8 + ((hi - value) / span) * 74;
  const line = (key, color) => {
    const coords = points.map((row, index) => `${xAt(index).toFixed(1)},${yAt(row[key]).toFixed(1)}`).join(" ");
    return `<polyline fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/>`;
  };
  return `${line("start", "#0077C8")}${line("end", "#00A9B5")}`;
}

/** Bright fingerprint. The centre holds the pace at the end of the round. */
export function paintBreathPrint(ctx, width, height, { intervals = [], endPace = null, caption = {} } = {}) {
  if (!ctx) return;
  const leaves = breathLeaves(intervals);
  ctx.clearRect(0, 0, width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#f3f8fc");
  sky.addColorStop(1, "#e5f4f8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height * 0.46;
  const scale = Math.min(width, height) / 440;
  const r0 = 54 * scale;
  ctx.save();
  leaves.forEach((leaf) => {
    const r1 = r0 + leaf.length * scale;
    const mid = r0 + leaf.length * scale * 0.55;
    const at = (radius, delta = 0) => [
      cx + radius * Math.cos(leaf.angle + delta),
      cy + radius * Math.sin(leaf.angle + delta),
    ];
    ctx.beginPath();
    ctx.moveTo(...at(r0));
    ctx.quadraticCurveTo(...at(mid, -leaf.width), ...at(r1));
    ctx.quadraticCurveTo(...at(mid, leaf.width), ...at(r0));
    ctx.closePath();
    ctx.fillStyle = leaf.inStep ? "#e45b8d" : "rgba(228, 91, 141, 0.35)";
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(cx, cy, r0 * 0.72, 0, Math.PI * 2);
  ctx.fillStyle = "#0f2537";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(28 * scale)}px Heebo, sans-serif`;
  ctx.fillText(endPace == null || !Number.isFinite(Number(endPace)) ? "–" : String(Math.round(Number(endPace) * 10) / 10), cx, cy);
  ctx.restore();
  ctx.fillStyle = "#0f2537";
  ctx.textAlign = "center";
  ctx.font = `600 ${Math.round(22 * scale)}px Heebo, sans-serif`;
  ctx.fillText(caption.name || "", cx, height * 0.78);
  ctx.fillStyle = "#4a6375";
  ctx.font = `400 ${Math.round(16 * scale)}px Heebo, sans-serif`;
  ctx.fillText([caption.duration, caption.date].filter(Boolean).join(" · "), cx, height * 0.84);
}
