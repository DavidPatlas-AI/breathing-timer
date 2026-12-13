/** The GLB is Y-up. The larynx centerline leans toward -Z, so -Z is the front. */
export const FRONT_YAW = Math.PI;
export const RETURN_DELAY_MS = 2500;
export const YAW_LIMIT = 0.9;
export const ZOOM_MIN = 0.82;
export const ZOOM_MAX = 1.35;

export function clampZoom(value) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

/**
 * Camera sits on the model's +Z axis, level with its center, so the trachea
 * is vertical and the lungs are left/right symmetric. No three-quarter offset.
 */
export function frontCamera(center, height, fovDeg = 30) {
  const dist = (height * 0.58) / Math.tan((fovDeg * Math.PI) / 360);
  return {
    position: [center[0], center[1], center[2] + dist],
    target: [center[0], center[1], center[2]],
  };
}

export function createViewRig(options = {}) {
  const reducedMotion = typeof options.reducedMotion === "function"
    ? options.reducedMotion
    : () => Boolean(options.reducedMotion);
  let offset = 0;
  let target = 0;
  let zoom = 1;
  let targetZoom = 1;
  let interacting = false;
  let idleSince = null;

  return {
    begin() {
      interacting = true;
      idleSince = null;
    },
    end(time) {
      interacting = false;
      idleSince = time;
    },
    drag(delta) {
      target = Math.min(YAW_LIMIT, Math.max(-YAW_LIMIT, target + delta));
    },
    pinch(value) {
      targetZoom = clampZoom(value);
    },
    zoom() {
      return targetZoom;
    },
    step(time) {
      if (!interacting && idleSince != null && time - idleSince >= RETURN_DELAY_MS) {
        target = 0;
        targetZoom = 1;
        if (reducedMotion()) {
          offset = 0;
          zoom = 1;
        }
      }
      const follow = reducedMotion() ? 1 : 0.08;
      offset += (target - offset) * follow;
      zoom += (targetZoom - zoom) * follow;
      if (target === 0 && Math.abs(offset) < 0.0008) offset = 0;
      if (targetZoom === 1 && Math.abs(zoom - 1) < 0.0008) zoom = 1;
      return { yaw: FRONT_YAW + offset, offset, zoom };
    },
  };
}
