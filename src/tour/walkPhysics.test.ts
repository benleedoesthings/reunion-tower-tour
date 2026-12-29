import { describe, expect, it } from 'vitest';
import {
  ELEVATOR_BOUNDS,
  GEODECK_PHYSICS,
  PLAYER_RADIUS,
  computeGeoDeckEyeY,
  computeRelativeMoveDelta,
  isSegmentOccludedByCircle,
  resolveElevatorMovement,
  resolveGeoDeckMovement,
} from './walkPhysics';

describe('computeRelativeMoveDelta', () => {
  it('moves forward/backward/strafe relative to North (yaw = 0) and East (yaw = PI/2)', () => {
    const northFwd = computeRelativeMoveDelta(0, 1, 0, 5, 1);
    expect(northFwd.x).toBeCloseTo(0, 5);
    expect(northFwd.z).toBeCloseTo(-5, 5);

    const northRight = computeRelativeMoveDelta(0, 0, 1, 5, 1);
    expect(northRight.x).toBeCloseTo(5, 5);
    expect(northRight.z).toBeCloseTo(0, 5);

    const eastFwd = computeRelativeMoveDelta(Math.PI / 2, 1, 0, 4, 1);
    expect(eastFwd.x).toBeCloseTo(4, 5);
    expect(eastFwd.z).toBeCloseTo(0, 5);

    const eastLeft = computeRelativeMoveDelta(Math.PI / 2, 0, -1, 4, 1);
    expect(eastLeft.x).toBeCloseTo(0, 5);
    expect(eastLeft.z).toBeCloseTo(-4, 5);
  });

  it('normalizes diagonal movement speed to prevent faster diagonal walking', () => {
    const diag = computeRelativeMoveDelta(Math.PI / 4, 1, 1, 6, 1);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(6, 5);
  });
});

describe('resolveElevatorMovement', () => {
  it('allows walking into the protruding window slit alcove while clamping outer walls', () => {
    const inSlit = resolveElevatorMovement(0.8, 0, 0.5, 0);
    expect(inSlit.x).toBeCloseTo(1.3, 5);
    expect(inSlit.z).toBeCloseTo(0, 5);

    const clampedFront = resolveElevatorMovement(1.2, 0, 1.0, 0);
    expect(clampedFront.x).toBeCloseTo(ELEVATOR_BOUNDS.slitMaxX, 5);

    const clampedBack = resolveElevatorMovement(-0.5, 0, -2.0, 0);
    expect(clampedBack.x).toBeCloseTo(ELEVATOR_BOUNDS.minX, 5);
  });

  it('blocks walking through the front steel shoulders beside the window slit', () => {
    const hitShoulder = resolveElevatorMovement(0.7, 0.75, 0.5, 0);
    expect(hitShoulder.x).toBeCloseTo(ELEVATOR_BOUNDS.maxX, 5);

    const slideInsideSlit = resolveElevatorMovement(1.25, 0.2, 0, 0.5);
    expect(slideInsideSlit.z).toBeCloseTo(ELEVATOR_BOUNDS.slitHalfWidthZ, 5);
    expect(slideInsideSlit.x).toBeCloseTo(1.25, 5);
  });
});

describe('resolveGeoDeckMovement', () => {
  const doorAngle = 0; // East (+X)

  it('enforces the inner core wall and outer parapet boundaries', () => {
    const inner = resolveGeoDeckMovement(8.0, 0, -2.0, 0, doorAngle, 0);
    expect(Math.hypot(inner.x, inner.z)).toBeCloseTo(
      GEODECK_PHYSICS.coreRadius + PLAYER_RADIUS,
      4
    );

    const outer = resolveGeoDeckMovement(16.0, 0, 3.0, 0, doorAngle, 0);
    expect(Math.hypot(outer.x, outer.z)).toBeCloseTo(
      GEODECK_PHYSICS.outerRadius - 0.12 - PLAYER_RADIUS,
      4
    );
  });

  it('blocks crossing the glass curtain wall when the door is closed or off-angle', () => {
    const blockedClosed = resolveGeoDeckMovement(12.2, 0, 1.5, 0, doorAngle, 0.1);
    expect(Math.hypot(blockedClosed.x, blockedClosed.z)).toBeCloseTo(
      GEODECK_PHYSICS.glassRadius - PLAYER_RADIUS,
      4
    );

    const blockedOffAngle = resolveGeoDeckMovement(0, 12.2, 0, 1.5, doorAngle, 1.0);
    expect(Math.hypot(blockedOffAngle.x, blockedOffAngle.z)).toBeCloseTo(
      GEODECK_PHYSICS.glassRadius - PLAYER_RADIUS,
      4
    );

    const blockedOutside = resolveGeoDeckMovement(13.8, 0, -1.5, 0, doorAngle, 0.0);
    expect(Math.hypot(blockedOutside.x, blockedOutside.z)).toBeCloseTo(
      GEODECK_PHYSICS.glassRadius + PLAYER_RADIUS,
      4
    );
  });

  it('allows walking smoothly through the doorway when the door is open', () => {
    const steppedOut = resolveGeoDeckMovement(12.4, 0, 1.4, 0, doorAngle, 1.0);
    expect(steppedOut.x).toBeCloseTo(13.8, 4);

    const steppedIn = resolveGeoDeckMovement(13.8, 0, -1.4, 0, doorAngle, 1.0);
    expect(steppedIn.x).toBeCloseTo(12.4, 4);
  });
});

describe('computeGeoDeckEyeY & isSegmentOccludedByCircle', () => {
  it('smoothly ramps eye elevation down 0.45 m across the 3 concrete steps', () => {
    expect(computeGeoDeckEyeY(10.0)).toBeCloseTo(GEODECK_PHYSICS.indoorEyeY, 5);
    expect(computeGeoDeckEyeY(13.6)).toBeCloseTo(
      (GEODECK_PHYSICS.indoorEyeY + GEODECK_PHYSICS.outdoorEyeY) / 2,
      5
    );
    expect(computeGeoDeckEyeY(15.5)).toBeCloseTo(GEODECK_PHYSICS.outdoorEyeY, 5);
  });

  it('detects when the central tower core occludes a landmark sightline', () => {
    // Opposite side of the tower core -> occluded
    expect(isSegmentOccludedByCircle(-10, 0, 300, 0, 7.0)).toBe(true);
    // Same side facing outward -> not occluded
    expect(isSegmentOccludedByCircle(10, 0, 300, 0, 7.0)).toBe(false);
    // Grazing past core edge -> occluded
    expect(isSegmentOccludedByCircle(-10, 5, 100, 5, 7.0)).toBe(true);
  });
});
