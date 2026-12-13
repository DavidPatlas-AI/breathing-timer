/** One Points cloud. Sized for a 60fps iPhone 12 frame. */
export const PARTICLE_COUNT = 220;

/** Model space, inlet (above the larynx) toward the carina. Sampled from trachea_larynx. */
const TRACHEA = [
  [0.04, 1.16, -0.2],
  [0.05, 0.97, -0.24],
  [0.037, 0.91, -0.3],
  [0.034, 0.84, -0.26],
  [0.031, 0.7, -0.27],
  [0.028, 0.56, -0.2],
  [0.036, 0.45, -0.14],
  [0.04, 0.32, -0.06],
];

/** Right bronchus into the hilum, then fading through that lung. */
const RIGHT = [
  [0.04, 0.32, -0.06],
  [0.26, 0.1, 0.0],
  [0.46, -0.12, 0.03],
  [0.6, -0.36, 0.04],
  [0.72, -0.62, 0.03],
];

/** Left bronchus, mirrored through the measured left hilum. */
const LEFT = [
  [0.04, 0.32, -0.06],
  [-0.24, 0.1, 0.0],
  [-0.44, -0.12, 0.03],
  [-0.58, -0.36, 0.04],
  [-0.7, -0.62, 0.03],
];

const SPLIT = 0.24;

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

/** Leading edge reaches the bronchi by the middle of the breath and the lungs by the end. */
function flowHead(progress) {
  const p = clamp01(progress);
  return clamp01(1 - Math.pow(1 - p, 2.15));
}

function pointAlong(points, t) {
  const spans = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const dz = points[i][2] - points[i - 1][2];
    const length = Math.hypot(dx, dy, dz);
    spans.push(length);
    total += length;
  }
  let remain = clamp01(t) * total;
  for (let i = 0; i < spans.length; i += 1) {
    if (remain <= spans[i] || i === spans.length - 1) {
      const u = spans[i] ? remain / spans[i] : 0;
      const a = points[i];
      const b = points[i + 1];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    }
    remain -= spans[i];
  }
  return points[points.length - 1];
}

/** `side` is 1 (right) or -1 (left). `t` is 0 at the larynx and 1 deep in the lung. */
export function sampleAirway(side, t) {
  const along = clamp01(t);
  if (along <= SPLIT) return pointAlong(TRACHEA, along / SPLIT);
  const branch = side < 0 ? LEFT : RIGHT;
  return pointAlong(branch, (along - SPLIT) / (1 - SPLIT));
}

/**
 * Maps a breath phase onto one particle.
 * Inhale travels down the airway. Exhale travels back up, warmer and fainter.
 * Hold parks the particle: progress does not move it.
 */
export function particlePose({ phase, progress, index, count }) {
  const slot = (index + 0.5) / count;
  const p = clamp01(progress);
  const side = index % 2 === 0 ? 1 : -1;
  const paused = phase === "hold" || phase === "holdAfter";
  let head = flowHead(p);
  let warmth = 0.08;
  if (phase === "exhale") {
    head = flowHead(1 - p);
    warmth = 0.72;
  } else if (paused) {
    head = slot;
    warmth = 0.2;
  } else if (phase === "idle") {
    head *= 0.42;
  } else if (phase === "listen" && p > 0.55) {
    warmth = 0.4;
  }
  const raw = paused ? slot : head - slot * 0.7;
  const visible = paused || raw > 0.02;
  const t = paused ? slot : clamp01(raw);
  const point = sampleAirway(side, t);
  const depthFade = t > 0.94 ? Math.max(0.2, 1 - (t - 0.94) / 0.1) : 1;
  let alpha = visible ? (0.62 + 0.34 * head) * depthFade : 0;
  if (phase === "exhale") alpha *= 0.82;
  if (phase === "idle") alpha *= 0.4;
  if (paused) alpha = 0.36 * depthFade;
  return { point, t, alpha, warmth, paused, side };
}
