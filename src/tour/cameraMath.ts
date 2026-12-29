export const DEFAULT_FOV = 56;
export const MIN_ZOOM = 1.0;
export const MAX_ZOOM = 4.2;
export const GEODECK_MIN_PITCH = -Math.PI * 0.34;
export const GEODECK_MAX_PITCH = Math.PI * 0.28;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Returns the shortest signed angular difference (in radians) in (-PI, PI]
 * from angle `from` to angle `to`.
 */
export function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Computes a world-space standing position on the circular 360° GeO-Deck walkway.
 * `deckAngle` is in radians around +X/+Z where 0 = East (+X), -PI/2 = North (-Z).
 */
export function computeGeoDeckPosition(
  deckAngle: number,
  radius: number,
  eyeY: number
): { x: number; y: number; z: number } {
  return {
    x: Math.cos(deckAngle) * radius,
    y: eyeY,
    z: Math.sin(deckAngle) * radius,
  };
}

/**
 * Returns the optimal GeO-Deck polar angle (facing outward directly toward `(targetX, targetZ)`).
 */
export function computeOptimalDeckAngle(targetX: number, targetZ: number): number {
  return Math.atan2(targetZ, targetX);
}

/**
 * Computes yaw (compass bearing in radians where 0 = North -Z, PI/2 = East +X)
 * and pitch (radians where 0 = level horizon, negative = looking down) from `from` to `to`.
 */
export function computeLookAnglesToTarget(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number }
): { yaw: number; pitch: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const horiz = Math.hypot(dx, dz) || 1e-6;
  const yaw = Math.atan2(dx, -dz);
  const pitch = clamp(Math.atan2(dy, horiz), GEODECK_MIN_PITCH, GEODECK_MAX_PITCH);
  return { yaw, pitch };
}

/**
 * Applies pointer/touch drag deltas (in CSS pixels) to GeO-Deck yaw and pitch.
 * Positive dx moves the scene right (yaw decreases); positive dy moves the scene
 * down (pitch increases), matching natural touch/panorama dragging on both axes.
 */
export function applyGeoDeckDragDelta(
  yaw: number,
  pitch: number,
  dx: number,
  dy: number,
  zoom: number
): { yaw: number; pitch: number } {
  const sens = 0.0036 / Math.sqrt(clamp(zoom, MIN_ZOOM, MAX_ZOOM));
  return {
    yaw: yaw - dx * sens,
    pitch: clamp(pitch + dy * sens, GEODECK_MIN_PITCH, GEODECK_MAX_PITCH),
  };
}

/**
 * Converts a compass yaw (0 = North -Z, +PI/2 = East +X) into the matching
 * outward GeO-Deck polar angle (0 = East +X, -PI/2 = North -Z).
 */
export function yawToDeckAngle(yaw: number): number {
  return yaw - Math.PI / 2;
}

/**
 * Converts a GeO-Deck polar angle into compass bearing in degrees [0, 360).
 */
export function yawToBearingDegrees(yaw: number): number {
  const deg = (yaw * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/**
 * Converts a telescope zoom multiplier (1.0x - 4.2x) to vertical camera FOV in degrees.
 */
export function zoomLevelToFov(zoom: number): number {
  const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  return DEFAULT_FOV / z;
}

/**
 * Computes smoothly eased elevator cabin altitude in meters for progress in [0, 1].
 */
export function elevatorProgressToAltitudeY(
  progress: number,
  minY: number,
  maxY: number
): number {
  const eased = easeInOutCubic(progress);
  return minY + (maxY - minY) * eased;
}
