import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { VerticalInvertedOrbitControls } from './cameraController';
import {
  DEFAULT_FOV,
  GEODECK_MAX_PITCH,
  GEODECK_MIN_PITCH,
  MAX_ZOOM,
  MIN_ZOOM,
  applyGeoDeckDragDelta,
  computeGeoDeckPosition,
  computeOptimalDeckAngle,
  elevatorProgressToAltitudeY,
  shortestAngleDelta,
  zoomLevelToFov,
} from './cameraMath';

describe('cameraMath', () => {
  it('places GeO-Deck observer accurately on the circular observation ring', () => {
    const pos = computeGeoDeckPosition(Math.PI / 3, 14.8, 145.0);
    expect(Math.hypot(pos.x, pos.z)).toBeCloseTo(14.8, 5);
    expect(pos.y).toBe(145.0);
  });

  it('computes shortest-arc angular deltas across the +/-PI wrap boundary', () => {
    const delta = shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1);
    expect(delta).toBeCloseTo(0.2, 5);

    const reverse = shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1);
    expect(reverse).toBeCloseTo(-0.2, 5);
  });

  it('aligns the GeO-Deck walkway angle directly toward a target landmark', () => {
    const angNE = computeOptimalDeckAngle(300, -300);
    expect(angNE).toBeCloseTo(-Math.PI / 4, 5);
  });

  it('clamps telescope zoom FOV safely within [MIN_ZOOM, MAX_ZOOM]', () => {
    expect(zoomLevelToFov(0.2)).toBeCloseTo(DEFAULT_FOV / MIN_ZOOM, 5);
    expect(zoomLevelToFov(2.0)).toBeCloseTo(DEFAULT_FOV / 2.0, 5);
    expect(zoomLevelToFov(99)).toBeCloseTo(DEFAULT_FOV / MAX_ZOOM, 5);
  });

  it('interpolates elevator altitude monotonically from minY to maxY', () => {
    const y0 = elevatorProgressToAltitudeY(0, 5.5, 143.8);
    const yMid = elevatorProgressToAltitudeY(0.5, 5.5, 143.8);
    const y1 = elevatorProgressToAltitudeY(1, 5.5, 143.8);

    expect(y0).toBeCloseTo(5.5, 5);
    expect(yMid).toBeCloseTo((5.5 + 143.8) / 2, 4);
    expect(y1).toBeCloseTo(143.8, 5);
  });

  it('reverses vertical drag pitch while preserving horizontal yaw and zoom damping', () => {
    const swipeUp = applyGeoDeckDragDelta(0, 0, 0, -50, 1);
    expect(swipeUp.pitch).toBeLessThan(0);

    const swipeDown = applyGeoDeckDragDelta(0, 0, 0, 50, 1);
    expect(swipeDown.pitch).toBeGreaterThan(0);

    const swipeRight = applyGeoDeckDragDelta(0, 0, 50, 0, 1);
    expect(swipeRight.yaw).toBeLessThan(0);

    const zoomedDown = applyGeoDeckDragDelta(0, 0, 0, 50, 4);
    expect(zoomedDown.pitch).toBeCloseTo(swipeDown.pitch / 2, 5);

    expect(applyGeoDeckDragDelta(0, 0, 0, -5000, 1).pitch).toBe(GEODECK_MIN_PITCH);
    expect(applyGeoDeckDragDelta(0, 0, 0, 5000, 1).pitch).toBe(GEODECK_MAX_PITCH);
  });
});

describe('VerticalInvertedOrbitControls', () => {
  it('inverts vertical orbit delta while leaving horizontal orbit unchanged', () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 100, 200);
    const orbit = new VerticalInvertedOrbitControls(camera, null);
    orbit.enableDamping = false;
    orbit.target.set(0, 90, 0);
    orbit.update();

    const phiBefore = orbit.getPolarAngle();
    const thetaBefore = orbit.getAzimuthalAngle();

    orbit._rotateUp(0.2);
    orbit.update();
    expect(orbit.getPolarAngle()).toBeGreaterThan(phiBefore);

    const internal = orbit as unknown as { _rotateLeft: (a: number) => void };
    internal._rotateLeft(0.2);
    orbit.update();
    expect(orbit.getAzimuthalAngle()).toBeLessThan(thetaBefore);
  });
});
