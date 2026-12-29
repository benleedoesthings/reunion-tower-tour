import * as THREE from 'three';
import { buildReunionGeodesic, type GeodesicData } from './geodesic';
import { evaluateLedColor, type LedShowId } from './ledShows';

export const TOWER_SPECS = {
  totalHeight: 171.0, // 561 ft
  geodeckFloorY: 143.2, // 470 ft
  geodeckEyeY: 145.1, // ~476 ft
  geodeckWalkRadius: 18.8, // Positioned at the outer panoramic viewing rail for unobstructed 360° city views
  restaurantFloorY: 153.3, // 503 ft
  upperFloorY: 160.5, // ~527 ft
  sphereCenterY: 151.5,
  sphereRadius: 19.5, // apex = 151.5 + 19.5 = 171.0 m
  heroElevatorAngle: -Math.PI / 4, // Facing NE directly toward Downtown Dallas skyline
  elevatorTrackRadius: 6.35,
  elevatorMinY: 12.2, // Cleanly above lobby pavilion roof to avoid any clipping on launch
  elevatorMaxY: 143.8,
} as const;

export interface ReunionTowerRig {
  group: THREE.Group;
  geodesic: GeodesicData;
  setLedShow: (showId: LedShowId) => void;
  setHeroElevatorY: (y: number) => void;
  setNightFactor: (nightFactor: number) => void;
  update: (elapsedSec: number, deltaSec: number) => void;
  getHeroElevatorCameraPose: (outPos: THREE.Vector3, outLook: THREE.Vector3) => void;
}

/**
 * Constructs a complete minimalist architectural diorama 3D model of Reunion Tower:
 * - Stepped circular travertine/concrete base plaza & glass entrance pavilion
 * - 4 poured-in-place concrete shafts (1 central core + 3 outer glass-fronted elevator shafts)
 * - 3 animated glass elevator cabins (including the rideable NE skyline cabin)
 * - GeO-Deck (470 ft) indoor rotunda with glowing Halo displays + 360° open-air walkway & 4 telescopes
 * - Revolving 503 ft restaurant level & upper dome floor
 * - Full open-air aluminum geodesic sphere with 259 programmable LED nodes
 */
export function createReunionTower(): ReunionTowerRig {
  const group = new THREE.Group();
  group.name = 'ReunionTower';

  // --- Shared Architectural Diorama Materials ---
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xe6e1d8,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });

  const concreteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd1cac0,
    roughness: 0.82,
    metalness: 0.08,
    flatShading: true,
  });

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.35,
    metalness: 0.72,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x333c4a,
    roughness: 0.45,
    metalness: 0.65,
  });

  const shaftGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c98,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  const deckGlassMat = new THREE.MeshStandardMaterial({
    color: 0x7ea6c4,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });

  const interiorWarmMat = new THREE.MeshStandardMaterial({
    color: 0x263242,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.15,
    roughness: 0.28,
    metalness: 0.35,
  });

  const haloScreenMat = new THREE.MeshStandardMaterial({
    color: 0x4cc4ff,
    emissive: new THREE.Color(0x3baef5),
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // =========================================================================
  // 1. BASE PLAZA & LOBBY PAVILION (y = 0 to 11 m)
  // =========================================================================
  const plazaGroup = new THREE.Group();

  const plinthLower = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 1.8, 32), concreteTrimMat);
  plinthLower.position.y = 0.9;
  plinthLower.receiveShadow = true;
  plinthLower.castShadow = true;
  plinthLower.name = 'TowerPlazaBase';
  plazaGroup.add(plinthLower);

  const plinthUpper = new THREE.Mesh(new THREE.CylinderGeometry(21, 22.5, 2.2, 32), concreteMat);
  plinthUpper.position.y = 2.9;
  plinthUpper.receiveShadow = true;
  plinthUpper.castShadow = true;
  plazaGroup.add(plinthUpper);

  // Entrance glass rotunda
  const lobbyGlass = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 6.2, 24), shaftGlassMat);
  lobbyGlass.position.y = 7.1;
  plazaGroup.add(lobbyGlass);

  const lobbyRoof = new THREE.Mesh(new THREE.CylinderGeometry(15.6, 15.2, 1.4, 24), concreteMat);
  lobbyRoof.position.y = 10.6;
  lobbyRoof.castShadow = true;
  lobbyRoof.receiveShadow = true;
  plazaGroup.add(lobbyRoof);

  // Connecting skywalk/concourse toward Hyatt Regency Dallas (+X direction)
  const concourse = new THREE.Mesh(new THREE.BoxGeometry(46, 5.4, 10), concreteMat);
  concourse.position.set(34, 4.7, 10);
  concourse.rotation.y = -0.26;
  concourse.castShadow = true;
  concourse.receiveShadow = true;
  plazaGroup.add(concourse);

  // Decorative plaza low-poly trees around base
  const treeFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x6c8c69,
    roughness: 0.9,
    flatShading: true,
  });
  const treeTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b5645,
    roughness: 0.95,
    flatShading: true,
  });
  const treeAngles = [0.6, 1.25, 1.9, 2.55, 3.2, 3.85, 4.5, 5.15];
  for (const ang of treeAngles) {
    const r = 24.5;
    const tx = Math.cos(ang) * r;
    const tz = Math.sin(ang) * r;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.4, 6), treeTrunkMat);
    trunk.position.set(tx, 2.9, tz);
    trunk.castShadow = true;
    plazaGroup.add(trunk);

    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), treeFoliageMat);
    crown.position.set(tx, 5.3, tz);
    crown.scale.set(1, 1.25, 1);
    crown.castShadow = true;
    plazaGroup.add(crown);
  }

  group.add(plazaGroup);

  // =========================================================================
  // 2. FOUR CONCRETE SHAFTS & GLASS ELEVATOR WELLS (y = 0 to 143.2 m)
  // =========================================================================
  const shaftHeight = TOWER_SPECS.geodeckFloorY;

  // Central cylindrical core (houses 837 stairs & mechanical)
  const centralCore = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 3.45, shaftHeight, 18),
    concreteMat
  );
  centralCore.position.y = shaftHeight / 2;
  centralCore.castShadow = true;
  centralCore.receiveShadow = true;
  group.add(centralCore);

  // Subtle horizontal concrete collar bands on the central core
  const bandGeom = new THREE.CylinderGeometry(3.48, 3.48, 0.55, 18);
  const bandCount = 12;
  const bandMesh = new THREE.InstancedMesh(bandGeom, concreteTrimMat, bandCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bandCount; i++) {
    dummy.position.set(0, 14 + i * 11, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bandMesh.setMatrixAt(i, dummy.matrix);
  }
  bandMesh.instanceMatrix.needsUpdate = true;
  group.add(bandMesh);

  // 3 Outer Rectangular Elevator Shafts at 120° spacing
  const shaftAngles = [
    TOWER_SPECS.heroElevatorAngle,
    TOWER_SPECS.heroElevatorAngle + (2 * Math.PI) / 3,
    TOWER_SPECS.heroElevatorAngle + (4 * Math.PI) / 3,
  ];

  // Collect mullion transforms for all 3 shafts into one InstancedMesh
  const mullionHeightStep = 6.0;
  const mullionsPerShaft = Math.floor((shaftHeight - 12) / mullionHeightStep);
  const mullionGeom = new THREE.BoxGeometry(0.24, 0.34, 3.25);
  const mullionMesh = new THREE.InstancedMesh(
    mullionGeom,
    darkMetalMat,
    mullionsPerShaft * shaftAngles.length
  );
  let mullionIdx = 0;

  const elevatorCabins: THREE.Group[] = [];

  for (let s = 0; s < shaftAngles.length; s++) {
    const ang = shaftAngles[s];
    const shaftGroup = new THREE.Group();
    shaftGroup.rotation.y = -ang; // local +X points radially outward along (cos(ang), 0, sin(ang))

    // Left and right concrete side walls of the elevator shaft
    const sideWallGeom = new THREE.BoxGeometry(4.4, shaftHeight, 0.85);
    const leftWall = new THREE.Mesh(sideWallGeom, concreteMat);
    leftWall.position.set(5.9, shaftHeight / 2, -1.95);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    shaftGroup.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeom, concreteMat);
    rightWall.position.set(5.9, shaftHeight / 2, 1.95);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    shaftGroup.add(rightWall);

    // Inner back wall connecting shaft to central core
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, shaftHeight, 3.6), concreteTrimMat);
    backWall.position.set(3.6, shaftHeight / 2, 0);
    backWall.castShadow = true;
    shaftGroup.add(backWall);

    // Outward panoramic glass wall
    const outerGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(3.15, shaftHeight - 10),
      shaftGlassMat
    );
    outerGlass.position.set(8.05, (shaftHeight + 10) / 2, 0);
    outerGlass.rotation.y = Math.PI / 2;
    shaftGroup.add(outerGlass);

    // Subtle interior guide rails
    const railGeom = new THREE.BoxGeometry(0.16, shaftHeight - 8, 0.16);
    const railL = new THREE.Mesh(railGeom, darkMetalMat);
    railL.position.set(5.2, shaftHeight / 2, -1.42);
    shaftGroup.add(railL);
    const railR = new THREE.Mesh(railGeom, darkMetalMat);
    railR.position.set(5.2, shaftHeight / 2, 1.42);
    shaftGroup.add(railR);

    // Add horizontal spandrel mullions across the outward glass face
    for (let m = 0; m < mullionsPerShaft; m++) {
      const my = 12 + m * mullionHeightStep;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      dummy.position.set(cosA * 8.1, my, sinA * 8.1);
      dummy.rotation.set(0, -ang, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mullionMesh.setMatrixAt(mullionIdx++, dummy.matrix);
    }

    // Build glass elevator cabin inside this shaft
    const cabin = buildElevatorCabin(aluminumMat, darkMetalMat, interiorWarmMat);
    cabin.position.set(TOWER_SPECS.elevatorTrackRadius, TOWER_SPECS.elevatorMinY, 0);
    shaftGroup.add(cabin);
    elevatorCabins.push(cabin);

    group.add(shaftGroup);
  }

  mullionMesh.instanceMatrix.needsUpdate = true;
  group.add(mullionMesh);

  // =========================================================================
  // 3. UPPER THREE FLOORS INSIDE THE SPHERE (y = 143.2 m to 166.5 m)
  // =========================================================================

  // --- Level 1: GeO-Deck (470 ft / y = 143.2 m) ---
  const geodeckSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(16.6, 15.2, 2.2, 48),
    concreteMat
  );
  geodeckSlab.position.y = TOWER_SPECS.geodeckFloorY - 1.1;
  geodeckSlab.castShadow = true;
  geodeckSlab.receiveShadow = true;
  group.add(geodeckSlab);

  // Clean walkway paving ring with subtle concentric inlay
  const walkwayMat = new THREE.MeshStandardMaterial({
    color: 0xc8c2b7,
    roughness: 0.88,
    metalness: 0.05,
  });
  const walkwayRing = new THREE.Mesh(
    new THREE.RingGeometry(11.4, 16.4, 48),
    walkwayMat
  );
  walkwayRing.rotation.x = -Math.PI / 2;
  walkwayRing.position.y = TOWER_SPECS.geodeckFloorY + 0.03;
  walkwayRing.receiveShadow = true;
  group.add(walkwayRing);

  // Inner GeO-Deck rotunda (glass + warm core + glowing "Halo" touchscreen arcs)
  const indoorCore = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 8.2, 7.6, 24),
    concreteTrimMat
  );
  indoorCore.position.y = TOWER_SPECS.geodeckFloorY + 3.8;
  group.add(indoorCore);

  const indoorGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(11.4, 11.4, 7.4, 36, 1, true),
    interiorWarmMat
  );
  indoorGlass.position.y = TOWER_SPECS.geodeckFloorY + 3.7;
  group.add(indoorGlass);

  // Stylized glowing "Halo" interactive screen arcs visible inside the GeO-Deck glass
  for (let h = 0; h < 2; h++) {
    const haloArc = new THREE.Mesh(
      new THREE.CylinderGeometry(10.6, 10.6, 1.5, 20, 1, true, h * Math.PI + 0.35, 2.2),
      haloScreenMat
    );
    haloArc.position.y = TOWER_SPECS.geodeckFloorY + 2.3;
    group.add(haloArc);
  }

  // Outdoor 360° glass safety balustrade & brushed aluminum handrail
  const railingHeight = 1.25;
  const railingGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(16.32, 16.32, railingHeight, 48, 1, true),
    deckGlassMat
  );
  railingGlass.position.y = TOWER_SPECS.geodeckFloorY + railingHeight / 2;
  group.add(railingGlass);

  const topHandrail = new THREE.Mesh(
    new THREE.TorusGeometry(16.32, 0.08, 8, 64),
    aluminumMat
  );
  topHandrail.rotation.x = Math.PI / 2;
  topHandrail.position.y = TOWER_SPECS.geodeckFloorY + railingHeight;
  group.add(topHandrail);

  // Railing vertical stanchions (InstancedMesh)
  const stanchionCount = 24;
  const stanchionMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.055, 0.055, railingHeight, 6),
    aluminumMat,
    stanchionCount
  );
  for (let i = 0; i < stanchionCount; i++) {
    const ang = (i / stanchionCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(ang) * 16.32,
      TOWER_SPECS.geodeckFloorY + railingHeight / 2,
      Math.sin(ang) * 16.32
    );
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stanchionMesh.setMatrixAt(i, dummy.matrix);
  }
  stanchionMesh.instanceMatrix.needsUpdate = true;
  group.add(stanchionMesh);

  // 4 Mounted Low-Poly Sightseeing Telescopes on the GeO-Deck walkway
  const telescopeAngles = [-Math.PI / 4, -Math.PI / 2 - 0.15, Math.PI * 0.85, Math.PI / 4];
  for (const ang of telescopeAngles) {
    const scope = buildDeckTelescope(aluminumMat, darkMetalMat);
    scope.position.set(Math.cos(ang) * 15.65, TOWER_SPECS.geodeckFloorY, Math.sin(ang) * 15.65);
    scope.rotation.y = -ang;
    group.add(scope);
  }

  // --- Level 2: Revolving Restaurant Floor (503 ft / y = 153.3 m) ---
  const restaurantFloorSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(16.4, 16.6, 1.5, 40),
    concreteMat
  );
  restaurantFloorSlab.position.y = TOWER_SPECS.geodeckFloorY + 8.0;
  restaurantFloorSlab.castShadow = true;
  group.add(restaurantFloorSlab);

  const rotatingRestaurantGroup = new THREE.Group();
  rotatingRestaurantGroup.position.y = TOWER_SPECS.restaurantFloorY;

  const restaurantGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(15.6, 15.8, 5.4, 36),
    interiorWarmMat
  );
  restaurantGlass.position.y = 1.9;
  rotatingRestaurantGroup.add(restaurantGlass);

  // Subtle vertical mullions around the revolving floor so rotation is subtly readable
  const restMullionCount = 18;
  const restMullions = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 5.5, 0.28),
    aluminumMat,
    restMullionCount
  );
  for (let i = 0; i < restMullionCount; i++) {
    const a = (i / restMullionCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 15.75, 1.9, Math.sin(a) * 15.75);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    restMullions.setMatrixAt(i, dummy.matrix);
  }
  restMullions.instanceMatrix.needsUpdate = true;
  rotatingRestaurantGroup.add(restMullions);
  group.add(rotatingRestaurantGroup);

  // --- Level 3: Upper Event / Dome Cap Level (y = 160.5 m) ---
  const upperSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 15.4, 1.4, 36),
    concreteMat
  );
  upperSlab.position.y = TOWER_SPECS.upperFloorY - 1.2;
  group.add(upperSlab);

  const upperDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(11.6, 13.4, 4.8, 32),
    interiorWarmMat
  );
  upperDrum.position.y = TOWER_SPECS.upperFloorY + 1.8;
  group.add(upperDrum);

  const crownCap = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 11.4, 2.2, 24),
    concreteTrimMat
  );
  crownCap.position.y = TOWER_SPECS.upperFloorY + 5.3;
  group.add(crownCap);

  // =========================================================================
  // 4. OPEN-AIR GEODESIC SPHERE ("THE BALL") & 259 LED LIGHT NODES
  // =========================================================================
  const geodesic = buildReunionGeodesic(TOWER_SPECS.sphereRadius);
  const sphereGroup = new THREE.Group();
  sphereGroup.position.y = TOWER_SPECS.sphereCenterY;
  sphereGroup.name = 'GeodesicSphere';

  // Instanced aluminum struts
  const strutUnitGeom = new THREE.CylinderGeometry(0.13, 0.13, 1.0, 6);
  const strutMesh = new THREE.InstancedMesh(strutUnitGeom, aluminumMat, geodesic.edges.length);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();

  for (let i = 0; i < geodesic.edges.length; i++) {
    const [ia, ib] = geodesic.edges[i];
    const na = geodesic.nodes[ia];
    const nb = geodesic.nodes[ib];
    pA.set(na.x, na.y, na.z);
    pB.set(nb.x, nb.y, nb.z);
    mid.addVectors(pA, pB).multiplyScalar(0.5);
    dir.subVectors(pB, pA);
    const len = dir.length();
    dir.normalize();
    quat.setFromUnitVectors(upAxis, dir);
    scaleVec.set(1, len, 1);
    mat4.compose(mid, quat, scaleVec);
    strutMesh.setMatrixAt(i, mat4);
  }
  strutMesh.instanceMatrix.needsUpdate = true;
  sphereGroup.add(strutMesh);

  // Instanced circular aluminum node backing discs (259 intersections)
  const discGeom = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 10);
  const discMesh = new THREE.InstancedMesh(discGeom, aluminumMat, geodesic.nodes.length);

  // Instanced 259 glowing LED light bulbs (colorable per-instance!)
  const ledGeom = new THREE.SphereGeometry(0.38, 10, 8);
  const ledMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false, // Allows bright night bloom on active LEDs
  });
  const ledMesh = new THREE.InstancedMesh(ledGeom, ledMat, geodesic.nodes.length);

  const normalVec = new THREE.Vector3();
  const nodePos = new THREE.Vector3();

  for (let i = 0; i < geodesic.nodes.length; i++) {
    const n = geodesic.normals[i];
    const p = geodesic.nodes[i];
    normalVec.set(n.x, n.y, n.z);
    quat.setFromUnitVectors(upAxis, normalVec);

    // Backing disc flush on geodesic intersection
    nodePos.set(p.x, p.y, p.z);
    mat4.compose(nodePos, quat, new THREE.Vector3(1, 1, 1));
    discMesh.setMatrixAt(i, mat4);

    // LED fixture perched cleanly on the outer center of the disc
    nodePos.set(p.x + n.x * 0.18, p.y + n.y * 0.18, p.z + n.z * 0.18);
    mat4.compose(nodePos, quat, new THREE.Vector3(1, 1, 1));
    ledMesh.setMatrixAt(i, mat4);
  }
  discMesh.instanceMatrix.needsUpdate = true;
  ledMesh.instanceMatrix.needsUpdate = true;

  sphereGroup.add(discMesh);
  sphereGroup.add(ledMesh);
  group.add(sphereGroup);

  // =========================================================================
  // DYNAMIC STATE & ANIMATION
  // =========================================================================
  let currentShow: LedShowId = 'classic-gold';
  let nightFactor = 0.0;
  let heroElevatorY: number = TOWER_SPECS.elevatorMinY;
  const colorScratch = new THREE.Color();

  const updateLeds = (elapsedSec: number) => {
    // Keep LEDs softly glowing during daytime (architectural accent) and radiant at sunset/night
    const intensity = 0.55 + nightFactor * 1.45;
    for (let i = 0; i < geodesic.normals.length; i++) {
      evaluateLedColor(currentShow, geodesic.normals[i], i, elapsedSec, intensity, colorScratch);
      ledMesh.setColorAt(i, colorScratch);
    }
    if (ledMesh.instanceColor) {
      ledMesh.instanceColor.needsUpdate = true;
    }
  };

  // Initialize colors immediately
  updateLeds(0);

  return {
    group,
    geodesic,

    setLedShow(showId: LedShowId) {
      currentShow = showId;
    },

    setHeroElevatorY(y: number) {
      heroElevatorY = Math.max(TOWER_SPECS.elevatorMinY, Math.min(TOWER_SPECS.elevatorMaxY, y));
      elevatorCabins[0].position.y = heroElevatorY;
    },

    setNightFactor(nf: number) {
      nightFactor = Math.max(0, Math.min(1, nf));
      interiorWarmMat.emissiveIntensity = 0.14 + nightFactor * 1.15;
      haloScreenMat.emissiveIntensity = 0.5 + nightFactor * 0.85;
    },

    update(elapsedSec: number, deltaSec: number) {
      // Gentle revolution of the 503 ft restaurant level
      rotatingRestaurantGroup.rotation.y += deltaSec * 0.08;

      // Ambient movement on the two background glass elevator cabins
      const span = TOWER_SPECS.elevatorMaxY - TOWER_SPECS.elevatorMinY;
      const t1 = 0.5 + 0.5 * Math.sin(elapsedSec * 0.11);
      const t2 = 0.5 + 0.5 * Math.sin(elapsedSec * 0.09 + 2.4);
      elevatorCabins[1].position.y = TOWER_SPECS.elevatorMinY + t1 * span;
      elevatorCabins[2].position.y = TOWER_SPECS.elevatorMinY + t2 * span;

      // Animate all 259 LEDs
      updateLeds(elapsedSec);
    },

    getHeroElevatorCameraPose(outPos: THREE.Vector3, outLook: THREE.Vector3) {
      const ang = TOWER_SPECS.heroElevatorAngle;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      // Stand right at the panoramic outer glass window facing Downtown Dallas with unobstructed framing
      const camR = TOWER_SPECS.elevatorTrackRadius + 2.05;
      outPos.set(cosA * camR, heroElevatorY + 1.55, sinA * camR);
      outLook.set(cosA * (camR + 75), heroElevatorY + 6.0, sinA * (camR + 75));
    },
  };
}

function buildElevatorCabin(
  aluminumMat: THREE.Material,
  darkMetalMat: THREE.Material,
  warmMat: THREE.Material
): THREE.Group {
  const cabin = new THREE.Group();

  // Floor & ceiling plates
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.5), darkMetalMat);
  cabin.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 2.5), darkMetalMat);
  ceiling.position.y = 3.1;
  cabin.add(ceiling);

  // Subtle backlit ceiling panel
  const lightPanel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.7), warmMat);
  lightPanel.position.y = 2.94;
  cabin.add(lightPanel);

  // Slim corner frames so panoramic front view stays wide open
  const postGeom = new THREE.BoxGeometry(0.14, 3.0, 0.14);
  const offsets: [number, number][] = [
    [-1.18, -1.14],
    [-1.18, 1.14],
    [1.18, -1.14],
    [1.18, 1.14],
  ];
  for (const [px, pz] of offsets) {
    const post = new THREE.Mesh(postGeom, aluminumMat);
    post.position.set(px, 1.55, pz);
    cabin.add(post);
  }

  // Interior waist-high handrail across the panoramic window
  const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.3), aluminumMat);
  handrail.position.set(1.12, 1.05, 0);
  cabin.add(handrail);

  // Back interior wall
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 2.35), darkMetalMat);
  backPanel.position.set(-1.22, 1.55, 0);
  cabin.add(backPanel);

  return cabin;
}

function buildDeckTelescope(
  aluminumMat: THREE.Material,
  darkMetalMat: THREE.Material
): THREE.Group {
  const scope = new THREE.Group();

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 1.25, 8), darkMetalMat);
  pedestal.position.y = 0.625;
  scope.add(pedestal);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.72, 10), aluminumMat);
  barrel.rotation.z = Math.PI / 2 - 0.12;
  barrel.position.set(0.12, 1.32, 0);
  scope.add(barrel);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 8), darkMetalMat);
  visor.rotation.z = Math.PI / 2 - 0.12;
  visor.position.set(-0.26, 1.36, 0);
  scope.add(visor);

  return scope;
}
