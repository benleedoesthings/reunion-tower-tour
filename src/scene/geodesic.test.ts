import { describe, expect, it } from 'vitest';
import { buildReunionGeodesic } from './geodesic';

describe('buildReunionGeodesic', () => {
  it('generates Reunion Tower’s exact 259 exterior LED light nodes', () => {
    const geo = buildReunionGeodesic(19.5);
    expect(geo.nodes.length).toBe(259);
    expect(geo.normals.length).toBe(259);
  });

  it('places every node accurately on the target sphere radius with unit normals', () => {
    const radius = 19.5;
    const geo = buildReunionGeodesic(radius);

    for (let i = 0; i < geo.nodes.length; i++) {
      const p = geo.nodes[i];
      const n = geo.normals[i];
      const r = Math.hypot(p.x, p.y, p.z);
      const nLen = Math.hypot(n.x, n.y, n.z);

      expect(r).toBeCloseTo(radius, 4);
      expect(nLen).toBeCloseTo(1, 5);
    }
  });

  it('has valid deduplicated edges and an open bottom collar for shaft entry', () => {
    const geo = buildReunionGeodesic(19.5);
    expect(geo.edges.length).toBeGreaterThan(600);

    const seen = new Set<string>();
    for (const [a, b] of geo.edges) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(geo.nodes.length);
      expect(b).toBeLessThan(geo.nodes.length);
      expect(a).not.toBe(b);
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }

    // No vertex should intrude into the concrete elevator shaft zone (ny < -0.88)
    const minNormalY = Math.min(...geo.normals.map((n) => n.y));
    expect(minNormalY).toBeGreaterThan(-0.88);
  });
});
