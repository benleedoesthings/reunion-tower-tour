export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface GeodesicData {
  /** Exterior LED light-node positions on the geodesic sphere (exact count: 259) */
  nodes: Vec3[];
  /** Unit normals corresponding to each LED node */
  normals: Vec3[];
  /** Deduplicated strut endpoint index pairs referencing `nodes` */
  edges: [number, number][];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function scale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

/**
 * Rotates a unit vector so that vertex 0 of the standard icosahedron sits
 * exactly at the north pole (0, 1, 0), giving clean 5-fold vertical symmetry
 * around Reunion Tower's central vertical axis.
 */
function rotateToNorthPole(v: Vec3): Vec3 {
  // In a standard icosahedron with vertex (0, 1, phi) normalized:
  // Rotate around X by +atan(1/phi) so (0, phi, 1) -> (0, 1, 0)
  const phi = (1 + Math.sqrt(5)) / 2;
  const angle = Math.atan2(1, phi);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  return {
    x: v.x,
    y: v.y * cosA + v.z * sinA,
    z: -v.y * sinA + v.z * cosA,
  };
}

/**
 * Generates Reunion Tower's signature geodesic dome geometry:
 * - Starts from a frequency-5 icosahedral geodesic sphere (10 * 5^2 + 2 = 252 vertices)
 *   aligned with a pole at the apex (0, +R, 0) and a clean open base around the 4 shafts.
 * - Clips the 6 lowest polar-cap vertices below the shaft collar (`ny < -0.90`), leaving 246 vertices.
 * - Adds a 13-node lower structural collar ring at `ny = -0.84` around the shaft entry,
 *   reaching Reunion Tower's authentic total of **259 exterior LED light nodes** and full triangulation.
 */
export function buildReunionGeodesic(radius = 18): GeodesicData {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts: Vec3[] = [
    { x: -1, y: phi, z: 0 },
    { x: 1, y: phi, z: 0 },
    { x: -1, y: -phi, z: 0 },
    { x: 1, y: -phi, z: 0 },
    { x: 0, y: -1, z: phi },
    { x: 0, y: 1, z: phi },
    { x: 0, y: -1, z: -phi },
    { x: 0, y: 1, z: -phi },
    { x: phi, y: 0, z: -1 },
    { x: phi, y: 0, z: 1 },
    { x: -phi, y: 0, z: -1 },
    { x: -phi, y: 0, z: 1 },
  ].map((v) => normalize(rotateToNorthPole(v)));

  const faces: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  // Re-orient so the highest vertex sits exactly at (0, +1, 0)
  let topIndex = 0;
  for (let i = 1; i < rawVerts.length; i++) {
    if (rawVerts[i].y > rawVerts[topIndex].y) topIndex = i;
  }
  const topV = rawVerts[topIndex];
  // Build an orthonormal basis rotating topV -> (0, 1, 0)
  const up = topV;
  const ref = Math.abs(up.x) < 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
  const right = normalize({
    x: up.y * ref.z - up.z * ref.y,
    y: up.z * ref.x - up.x * ref.z,
    z: up.x * ref.y - up.y * ref.x,
  });
  const forward = normalize({
    x: right.y * up.z - right.z * up.y,
    y: right.z * up.x - right.x * up.z,
    z: right.x * up.y - right.y * up.x,
  });

  const baseVerts = rawVerts.map((v) => ({
    x: v.x * right.x + v.y * right.y + v.z * right.z,
    y: v.x * up.x + v.y * up.y + v.z * up.z,
    z: v.x * forward.x + v.y * forward.y + v.z * forward.z,
  }));

  const freq = 5;
  const vertexMap = new Map<string, number>();
  const unitVerts: Vec3[] = [];
  const edgeSet = new Set<string>();
  const fullEdges: [number, number][] = [];

  const getOrAddVertex = (v: Vec3): number => {
    const n = normalize(v);
    const key = `${Math.round(n.x * 1e4)},${Math.round(n.y * 1e4)},${Math.round(n.z * 1e4)}`;
    const existing = vertexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = unitVerts.length;
    unitVerts.push(n);
    vertexMap.set(key, idx);
    return idx;
  };

  const addEdge = (a: number, b: number, targetEdges: [number, number][], set: Set<string>) => {
    if (a === b) return;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = `${lo}:${hi}`;
    if (!set.has(key)) {
      set.add(key);
      targetEdges.push([lo, hi]);
    }
  };

  for (const [ia, ib, ic] of faces) {
    const va = baseVerts[ia];
    const vb = baseVerts[ib];
    const vc = baseVerts[ic];

    // Grid of subdivided barycentric indices on the face
    const grid: number[][] = [];
    for (let row = 0; row <= freq; row++) {
      const line: number[] = [];
      for (let col = 0; col <= freq - row; col++) {
        const wA = (freq - row - col) / freq;
        const wB = col / freq;
        const wC = row / freq;
        const p = {
          x: va.x * wA + vb.x * wB + vc.x * wC,
          y: va.y * wA + vb.y * wB + vc.y * wC,
          z: va.z * wA + vb.z * wB + vc.z * wC,
        };
        line.push(getOrAddVertex(p));
      }
      grid.push(line);
    }

    for (let row = 0; row < freq; row++) {
      for (let col = 0; col < freq - row; col++) {
        const p00 = grid[row][col];
        const p01 = grid[row][col + 1];
        const p10 = grid[row + 1][col];
        addEdge(p00, p01, fullEdges, edgeSet);
        addEdge(p01, p10, fullEdges, edgeSet);
        addEdge(p10, p00, fullEdges, edgeSet);

        if (col + 1 < freq - row) {
          const p11 = grid[row + 1][col + 1];
          addEdge(p01, p11, fullEdges, edgeSet);
          addEdge(p11, p10, fullEdges, edgeSet);
        }
      }
    }
  }

  // Filter out the bottom 16 vertices (south pole + ring 1 [5] + ring 2 [10])
  // so the open bottom ring clears the 4 concrete elevator shafts cleanly (r >= 9.9 m)
  const sortedByY = unitVerts
    .map((v, idx) => ({ idx, y: v.y }))
    .sort((a, b) => a.y - b.y);
  const clippedSet = new Set<number>(sortedByY.slice(0, 16).map((item) => item.idx));

  const oldToNew = new Map<number, number>();
  const normals: Vec3[] = [];
  for (let i = 0; i < unitVerts.length; i++) {
    if (!clippedSet.has(i)) {
      oldToNew.set(i, normals.length);
      normals.push(unitVerts[i]);
    }
  }

  const finalEdgeSet = new Set<string>();
  const edges: [number, number][] = [];
  for (const [a, b] of fullEdges) {
    const na = oldToNew.get(a);
    const nb = oldToNew.get(b);
    if (na !== undefined && nb !== undefined) {
      addEdge(na, nb, edges, finalEdgeSet);
    }
  }

  // Identify the 15 lower rim vertices (ring 3) directly above the shaft opening
  const lowerRimIndices = normals
    .map((v, idx) => ({ idx, y: v.y }))
    .sort((a, b) => a.y - b.y)
    .slice(0, 15)
    .map((item) => item.idx);

  // Add a 23-node lower structural collar ring at ny = -0.86 (r ≈ 9.95 m)
  // Total exterior LED light nodes = 236 + 23 = 259 (exact Reunion Tower count)
  const collarCount = 23;
  const collarNy = -0.86;
  const collarRingRadius = Math.sqrt(1 - collarNy * collarNy);
  const collarStartIdx = normals.length;

  for (let i = 0; i < collarCount; i++) {
    const theta = (i / collarCount) * Math.PI * 2;
    const n = normalize({
      x: Math.cos(theta) * collarRingRadius,
      y: collarNy,
      z: Math.sin(theta) * collarRingRadius,
    });
    normals.push(n);
  }

  // Connect adjacent collar nodes and triangulate up to nearest two lower-rim nodes
  for (let i = 0; i < collarCount; i++) {
    const cur = collarStartIdx + i;
    const next = collarStartIdx + ((i + 1) % collarCount);
    addEdge(cur, next, edges, finalEdgeSet);

    const cn = normals[cur];
    const nearestRim = lowerRimIndices
      .map((rimIdx) => {
        const rn = normals[rimIdx];
        const d2 = (rn.x - cn.x) ** 2 + (rn.y - cn.y) ** 2 + (rn.z - cn.z) ** 2;
        return { rimIdx, d2 };
      })
      .sort((a, b) => a.d2 - b.d2)
      .slice(0, 2);

    for (const { rimIdx } of nearestRim) {
      addEdge(cur, rimIdx, edges, finalEdgeSet);
    }
  }

  const nodes = normals.map((n) => scale(n, radius));
  return { nodes, normals, edges };
}
