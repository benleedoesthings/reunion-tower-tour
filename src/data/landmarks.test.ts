import { describe, expect, it } from 'vitest';
import {
  LANDMARKS,
  bearingToCardinal,
  computeBearingDegrees,
  computeDistanceFeet,
  formatDistance,
} from './landmarks';

describe('Dallas landmarks dataset & navigation helpers', () => {
  it('computes cardinal compass bearings accurately from Reunion Tower', () => {
    expect(computeBearingDegrees(0, -100)).toBeCloseTo(0, 4); // North
    expect(computeBearingDegrees(100, 0)).toBeCloseTo(90, 4); // East
    expect(computeBearingDegrees(0, 100)).toBeCloseTo(180, 4); // South
    expect(computeBearingDegrees(-100, 0)).toBeCloseTo(270, 4); // West

    expect(bearingToCardinal(0)).toBe('N');
    expect(bearingToCardinal(48)).toBe('NE');
    expect(bearingToCardinal(90)).toBe('E');
    expect(bearingToCardinal(270)).toBe('W');
    expect(bearingToCardinal(355)).toBe('N');
  });

  it('positions key Dallas icons in their authentic compass quadrants', () => {
    const byId = new Map(LANDMARKS.map((l) => [l.id, l]));

    const boa = byId.get('bank-of-america')!;
    expect(bearingToCardinal(computeBearingDegrees(boa.x, boa.z))).toBe('NE');

    const dealey = byId.get('dealey-plaza')!;
    expect(bearingToCardinal(computeBearingDegrees(dealey.x, dealey.z))).toBe('N');

    const bridge = byId.get('margaret-hunt-hill')!;
    const bridgeCardinal = bearingToCardinal(computeBearingDegrees(bridge.x, bridge.z));
    expect(['W', 'NW']).toContain(bridgeCardinal);

    const omni = byId.get('omni-dallas')!;
    expect(bearingToCardinal(computeBearingDegrees(omni.x, omni.z))).toBe('SE');
  });

  it('computes and formats distances in feet and miles cleanly', () => {
    expect(computeDistanceFeet(100, 0)).toBeCloseTo(328.084, 2);
    expect(formatDistance(100, 0)).toBe('328 ft');
    expect(formatDistance(600, 0)).toMatch(/mi$/);
  });
});
