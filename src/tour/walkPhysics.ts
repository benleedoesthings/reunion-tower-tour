import { shortestAngleDelta } from './cameraMath';

export const PLAYER_RADIUS = 0.42;

export const ELEVATOR_BOUNDS = {
  minX: -1.15,
  maxX: 0.95,
  minZ: -1.05,
  maxZ: 1.05,
  slitMaxX: 1.48,
  slitHalfWidthZ: 0.42,
} as const;

export const GEODECK_PHYSICS = {
  coreRadius: 7.0,
  glassRadius: 13.0,
  outerRadius: 17.2,
  stepOuterRadius: 14.2,
  indoorEyeY: 144.88,
  outdoorEyeY: 144.43,
  doorHalfAngleRad: 0.082, // ~1.06 m half-width opening at r = 13.0 m
  doorOpenThreshold: 0.58,
  doorInteractRadius: 4.5,
  doorRayMaxDistance: 10.0,
} as const;

export interface Vec2 {
  x: number;
  z: number;
}

/**
 * Converts WASD or virtual joystick input into world-space horizontal displacement
 * relative to the player's current compass yaw (0 = -Z North, PI/2 = +X East).
 * Diagonal input is normalized so diagonal movement is not faster than cardinal movement.
 */
export function computeRelativeMoveDelta(
  yaw: number,
  forwardInput: number,
  strafeInput: number,
  speed: number,
  dt: number
): Vec2 {
  let fwd = forwardInput;
  let str = strafeInput;
  const mag = Math.hypot(fwd, str);
  if (mag > 1) {
    fwd /= mag;
    str /= mag;
  }

  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Forward vector = (sinY, -cosY), Right vector = (cosY, sinY)
  const dx = (sinY * fwd + cosY * str) * speed * dt;
  const dz = (-cosY * fwd + sinY * str) * speed * dt;
  return { x: dx, z: dz };
}

/**
 * Resolves movement inside the black elevator cabin's T-shaped footprint:
 * main rectangular interior plus a protruding front glass window slit alcove on +X.
 */
export function resolveElevatorMovement(
  localX: number,
  localZ: number,
  dx: number,
  dz: number
): Vec2 {
  const b = ELEVATOR_BOUNDS;
  let nx = localX + dx;
  let nz = localZ + dz;

  // Clamp outer bounding box including back/sides/slit front
  if (nx < b.minX) nx = b.minX;
  if (nx > b.slitMaxX) nx = b.slitMaxX;
  if (nz < b.minZ) nz = b.minZ;
  if (nz > b.maxZ) nz = b.maxZ;

  // Enforce the two front steel shoulders flanking the protruding window slit
  if (nx > b.maxX && Math.abs(nz) > b.slitHalfWidthZ) {
    const cameFromInsideSlit = localX > b.maxX && Math.abs(localZ) <= b.slitHalfWidthZ;
    if (cameFromInsideSlit) {
      // Sliding into the slit side jambs keeps player inside the alcove width
      nz = nz < 0 ? -b.slitHalfWidthZ : b.slitHalfWidthZ;
    } else {
      // Walking toward the front steel wall slides along x = maxX
      nx = b.maxX;
    }
  }

  return { x: nx, z: nz };
}

/**
 * Resolves 2D horizontal movement across the concentric GeO-Deck floor plan:
 * - Blocks the central core cylinder (`r < coreRadius + PLAYER_RADIUS`).
 * - Blocks the outer parapet (`r > outerRadius - PLAYER_RADIUS`).
 * - Blocks crossing the glass curtain wall at `r = glassRadius` unless aligned
 *   with the doorway angular opening AND the swinging glass door is open enough.
 */
export function resolveGeoDeckMovement(
  x: number,
  z: number,
  dx: number,
  dz: number,
  doorAngle: number,
  doorOpenRatio: number
): Vec2 {
  const p = GEODECK_PHYSICS;
  const minR = p.coreRadius + PLAYER_RADIUS;
  const maxR = p.outerRadius - 0.12 - PLAYER_RADIUS; // Parapet sits at r = 17.08 m
  const glassInnerMax = p.glassRadius - PLAYER_RADIUS;
  const glassOuterMin = p.glassRadius + PLAYER_RADIUS;

  const prevR = Math.hypot(x, z);
  const wasIndoor = prevR <= p.glassRadius;

  let nx = x + dx;
  let nz = z + dz;
  let nr = Math.hypot(nx, nz);

  if (nr < 1e-6) {
    return { x: Math.cos(doorAngle) * minR, z: Math.sin(doorAngle) * minR };
  }

  // Clamp core and outer parapet
  if (nr < minR) {
    const scale = minR / nr;
    nx *= scale;
    nz *= scale;
    nr = minR;
  } else if (nr > maxR) {
    const scale = maxR / nr;
    nx *= scale;
    nz *= scale;
    nr = maxR;
  }

  // Determine whether the glass partition wall at r = glassRadius allows crossing
  const angle = Math.atan2(nz, nx);
  const angleDiff = Math.abs(shortestAngleDelta(doorAngle, angle));
  const doorPassable =
    doorOpenRatio >= p.doorOpenThreshold && angleDiff <= p.doorHalfAngleRad * 0.88;

  if (!doorPassable) {
    if (wasIndoor && nr > glassInnerMax) {
      const scale = glassInnerMax / nr;
      nx *= scale;
      nz *= scale;
    } else if (!wasIndoor && nr < glassOuterMin) {
      const scale = glassOuterMin / nr;
      nx *= scale;
      nz *= scale;
    }
  } else {
    // Inside the open doorway: gently keep player centered within the door jamb width
    const prevAngleDiff = Math.abs(shortestAngleDelta(doorAngle, Math.atan2(z, x)));
    const inThreshold = nr > glassInnerMax && nr < glassOuterMin;
    if (inThreshold && prevAngleDiff > p.doorHalfAngleRad * 0.88) {
      if (wasIndoor) {
        const scale = glassInnerMax / nr;
        nx *= scale;
        nz *= scale;
      } else {
        const scale = glassOuterMin / nr;
        nx *= scale;
        nz *= scale;
      }
    }
  }

  return { x: nx, z: nz };
}

/**
 * Computes player eye Y elevation across the Indoor Disk, 3 concrete steps,
 * and the lower Outer Disk (`0.45 m` drop across `r = 13.0..14.2 m`).
 */
export function computeGeoDeckEyeY(radius: number): number {
  const p = GEODECK_PHYSICS;
  if (radius <= p.glassRadius) return p.indoorEyeY;
  if (radius >= p.stepOuterRadius) return p.outdoorEyeY;
  const t = (radius - p.glassRadius) / (p.stepOuterRadius - p.glassRadius);
  return p.indoorEyeY + (p.outdoorEyeY - p.indoorEyeY) * t;
}

/**
 * Returns true if the 2D line segment from `(ax, az)` to `(bx, bz)` intersects
 * the circle centered at `(0, 0)` with the given `radius` (e.g., central tower core).
 */
export function isSegmentOccludedByCircle(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radius: number
): boolean {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) {
    return Math.hypot(ax, az) < radius;
  }
  const t = Math.max(0, Math.min(1, -(ax * abx + az * abz) / lenSq));
  const closestX = ax + abx * t;
  const closestZ = az + abz * t;
  return closestX * closestX + closestZ * closestZ < radius * radius;
}
