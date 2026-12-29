import * as THREE from 'three';
import { buildReunionGeodesic, type GeodesicData } from './geodesic';
import { evaluateLedColor, type LedShowId } from './ledShows';
import { GEODECK_PHYSICS } from '../tour/walkPhysics';

export const TOWER_SPECS = {
  totalHeight: 171.0, // 561 ft
  geodeckFloorY: 143.2, // 470 ft (Indoor Disk)
  geodeckOutdoorFloorY: 142.75, // 3 steps down from Indoor Disk
  geodeckCeilingY: 147.2,
  geodeckCoreRadius: GEODECK_PHYSICS.coreRadius, // 7.0 m
  geodeckGlassRadius: GEODECK_PHYSICS.glassRadius, // 13.0 m
  geodeckOuterRadius: GEODECK_PHYSICS.outerRadius, // 17.2 m
  geodeckDoorAngle: -0.22, // Just east of NE skyline view, near "Dallas Texas / Y'ALL!" neon
  geodeckEyeY: GEODECK_PHYSICS.indoorEyeY,
  geodeckWalkRadius: 15.6, // Outer disk overlook radius for exterior/landmark targeting
  restaurantFloorY: 153.3, // 503 ft
  upperFloorY: 160.5, // ~527 ft
  sphereCenterY: 151.5,
  sphereRadius: 19.5, // apex = 151.5 + 19.5 = 171.0 m
  heroElevatorAngle: -Math.PI / 4, // Facing NE directly toward Downtown Dallas skyline
  elevatorTrackRadius: 6.2,
  elevatorMinY: 12.2, // Cleanly above lobby pavilion roof to avoid any clipping on launch
  elevatorMaxY: 143.2,
} as const;

export interface ReunionTowerRig {
  group: THREE.Group;
  geodesic: GeodesicData;
  setLedShow: (showId: LedShowId) => void;
  setHeroElevatorY: (y: number) => void;
  setNightFactor: (nightFactor: number) => void;
  setInteriorLightsActive: (active: boolean) => void;
  toggleDoor: () => boolean;
  setDoorOpen: (open: boolean) => void;
  isDoorOpen: () => boolean;
  getDoorOpenRatio: () => number;
  getDoorInteractables: () => THREE.Object3D[];
  getDoorWorldPosition: (outPos: THREE.Vector3) => THREE.Vector3;
  getHeroElevatorWorldPosition: (localX: number, localZ: number, outPos: THREE.Vector3) => THREE.Vector3;
  getHeroElevatorBaseYaw: () => number;
  update: (elapsedSec: number, deltaSec: number) => void;
}

/**
 * Generates the dark charcoal carpet texture with crisp abstract Dallas street-map lines
 * inspired by the GeO-Deck indoor floor.
 */
function createStreetMapCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b1f27';
    ctx.fillRect(0, 0, size, size);

    // Subtle geometric carpet blocks
    ctx.fillStyle = '#232833';
    for (let i = 0; i < 18; i++) {
      const bx = (i * 97) % size;
      const by = (i * 151) % size;
      ctx.fillRect(bx, by, 54 + (i % 4) * 18, 42 + (i % 3) * 16);
    }

    // Crisp abstract white/silver street grid & diagonal arterials
    ctx.strokeStyle = 'rgba(220, 224, 232, 0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      const p = i * 54;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p + 18, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p - 14);
      ctx.stroke();
    }

    // Bold primary map arteries
    ctx.strokeStyle = 'rgba(240, 242, 246, 0.78)';
    ctx.lineWidth = 4;
    const diagonals: Array<[number, number, number, number]> = [
      [0, 120, size, 390],
      [80, 0, 410, size],
      [0, 420, size, 170],
      [290, 0, 190, size],
    ];
    for (const [x1, y1, x2, y2] of diagonals) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates the glowing pink-violet cursive "Dallas Texas" neon sign
 * with sans-serif "Y'ALL!" centered directly underneath.
 */
function createNeonDallasSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Outer neon bloom pass
    ctx.shadowColor = '#ff38b8';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#ffd1f3';
    ctx.font = 'italic 700 84px Georgia, "Times New Roman", serif';
    ctx.fillText('Dallas', 256, 98);
    ctx.fillText('Texas', 256, 184);

    // Crisp inner hot core
    ctx.shadowColor = '#ff66cc';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#fff0fb';
    ctx.fillText('Dallas', 256, 98);
    ctx.fillText('Texas', 256, 184);

    // Sans-serif "Y'ALL!" centered directly below
    ctx.shadowColor = '#ff38b8';
    ctx.shadowBlur = 18;
    ctx.font = '800 44px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffebf8';
    ctx.fillText("Y'ALL!", 256, 258);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a stylized glowing console UI texture for the indoor Halo touchscreens.
 */
function createHaloScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 192);
    grad.addColorStop(0, '#0f2744');
    grad.addColorStop(0.5, '#194570');
    grad.addColorStop(1, '#102b48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 192);

    // Map panels & circular radar accents
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const x = 18 + i * 122;
      ctx.strokeRect(x, 18, 108, 156);
      ctx.fillStyle = 'rgba(84, 188, 255, 0.16)';
      ctx.fillRect(x + 8, 28, 92, 82);
      ctx.fillStyle = 'rgba(240, 248, 255, 0.72)';
      ctx.fillRect(x + 12, 122, 68, 8);
      ctx.fillStyle = 'rgba(180, 224, 255, 0.5)';
      ctx.fillRect(x + 12, 138, 84, 6);
      ctx.fillRect(x + 12, 152, 54, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a glowing red EXIT sign texture.
 */
function createExitSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#9aa0aa';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = '#e02424';
    ctx.font = '800 72px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Constructs a complete 3D architectural model of Reunion Tower:
 * - Stepped circular base plaza & glass entrance pavilion
 * - 4 concrete shafts (1 central core + 3 outer glass-fronted elevator shafts)
 * - 3 animated black elevator cabins with protruding front glass window slits
 * - Walkable concentric GeO-Deck modeled after real night photos:
 *   - Inner core disk (r = 7.0 m) with 3D pink/green backlit triangular relief panels
 *   - Indoor disk (r = 7.0..13.0 m) with street-map carpet, Halo consoles, benches, "Dallas Texas / Y'ALL!" neon
 *   - Tappable swinging glass door with green badge sensor and 3 concrete steps
 *   - Covered open-air outer disk (r = 13.0..17.2 m) with concrete parapet and pedestal binoculars
 * - Revolving 503 ft restaurant level & upper dome floor
 * - Full open-air aluminum geodesic sphere with 259 programmable LED nodes
 */
export function createReunionTower(): ReunionTowerRig {
  const group = new THREE.Group();
  group.name = 'ReunionTower';

  // --- Shared Architectural Materials ---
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

  const deckConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x8f8e8c,
    roughness: 0.9,
    metalness: 0.04,
  });

  const whiteWallMat = new THREE.MeshStandardMaterial({
    color: 0xeef0f4,
    roughness: 0.72,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.35,
    metalness: 0.72,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.45,
    metalness: 0.65,
  });

  const blackBoxMat = new THREE.MeshStandardMaterial({
    color: 0x101319,
    roughness: 0.52,
    metalness: 0.48,
    side: THREE.DoubleSide,
  });

  const shaftGlassMat = new THREE.MeshStandardMaterial({
    color: 0x5c7c98,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
  });

  const clearCurtainGlassMat = new THREE.MeshStandardMaterial({
    color: 0x9ec4e0,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const interiorWarmMat = new THREE.MeshStandardMaterial({
    color: 0x263242,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.15,
    roughness: 0.28,
    metalness: 0.35,
  });

  const elevatorIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x1c232d,
    emissive: new THREE.Color(0xd8aa54),
    emissiveIntensity: 1.0,
    roughness: 0.3,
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
  // 2. FOUR CONCRETE SHAFTS & BLACK ELEVATOR CABINS WITH GLASS SLITS
  // =========================================================================
  const shaftHeight = TOWER_SPECS.geodeckFloorY;

  const centralCore = new THREE.Mesh(
    new THREE.CylinderGeometry(3.25, 3.45, shaftHeight, 18),
    concreteMat
  );
  centralCore.position.y = shaftHeight / 2;
  centralCore.castShadow = true;
  centralCore.receiveShadow = true;
  group.add(centralCore);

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

  const shaftAngles = [
    TOWER_SPECS.heroElevatorAngle,
    TOWER_SPECS.heroElevatorAngle + (2 * Math.PI) / 3,
    TOWER_SPECS.heroElevatorAngle + (4 * Math.PI) / 3,
  ];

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

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, shaftHeight, 3.6), concreteTrimMat);
    backWall.position.set(3.6, shaftHeight / 2, 0);
    backWall.castShadow = true;
    shaftGroup.add(backWall);

    const outerGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(3.15, shaftHeight - 10),
      shaftGlassMat
    );
    outerGlass.position.set(8.05, (shaftHeight + 10) / 2, 0);
    outerGlass.rotation.y = Math.PI / 2;
    shaftGroup.add(outerGlass);

    const railGeom = new THREE.BoxGeometry(0.16, shaftHeight - 8, 0.16);
    const railL = new THREE.Mesh(railGeom, darkMetalMat);
    railL.position.set(5.2, shaftHeight / 2, -1.42);
    shaftGroup.add(railL);
    const railR = new THREE.Mesh(railGeom, darkMetalMat);
    railR.position.set(5.2, shaftHeight / 2, 1.42);
    shaftGroup.add(railR);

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

    // Black elevator cabin with protruding glass slit window poking out (+X)
    const cabin = buildBlackElevatorCabin(
      blackBoxMat,
      aluminumMat,
      clearCurtainGlassMat,
      elevatorIndicatorMat
    );
    cabin.position.set(TOWER_SPECS.elevatorTrackRadius, TOWER_SPECS.elevatorMinY, 0);
    shaftGroup.add(cabin);
    elevatorCabins.push(cabin);

    group.add(shaftGroup);
  }

  mullionMesh.instanceMatrix.needsUpdate = true;
  group.add(mullionMesh);

  // =========================================================================
  // 3. WALKABLE CONCENTRIC GEO-DECK (MODELED AFTER REFERENCE NIGHT PHOTOS)
  // =========================================================================
  const indoorY = TOWER_SPECS.geodeckFloorY; // 143.2 m
  const outdoorY = TOWER_SPECS.geodeckOutdoorFloorY; // 142.75 m
  const ceilingY = TOWER_SPECS.geodeckCeilingY; // 147.2 m
  const coreR = TOWER_SPECS.geodeckCoreRadius; // 7.0 m
  const glassR = TOWER_SPECS.geodeckGlassRadius; // 13.0 m
  const outerR = TOWER_SPECS.geodeckOuterRadius; // 17.2 m
  const doorAngle = TOWER_SPECS.geodeckDoorAngle;
  const doorHalfAng = GEODECK_PHYSICS.doorHalfAngleRad;
  const indoorHeight = ceilingY - indoorY;

  const geodeckGroup = new THREE.Group();
  geodeckGroup.name = 'GeODeck';

  // Main structural lower slab supporting the entire concentric deck
  const lowerSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR + 0.35, outerR - 1.2, 2.2, 64),
    concreteMat
  );
  lowerSlab.position.y = outdoorY - 1.1;
  lowerSlab.castShadow = true;
  lowerSlab.receiveShadow = true;
  geodeckGroup.add(lowerSlab);

  // Raised Indoor Disk plinth so the indoor floor sits 0.45 m above the outer deck
  const indoorPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(glassR + 0.12, glassR + 0.12, indoorY - outdoorY, 56),
    deckConcreteMat
  );
  indoorPlinth.position.y = outdoorY + (indoorY - outdoorY) / 2;
  indoorPlinth.receiveShadow = true;
  geodeckGroup.add(indoorPlinth);

  // --- (A) Indoor Disk: Street-Map Carpet, White Ceiling, Tracks & Downlights ---
  const carpetTex = createStreetMapCarpetTexture();
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.02,
  });
  const carpetRing = new THREE.Mesh(
    new THREE.RingGeometry(coreR - 0.05, glassR + 0.05, 64),
    carpetMat
  );
  carpetRing.rotation.x = -Math.PI / 2;
  carpetRing.position.y = indoorY + 0.02;
  carpetRing.receiveShadow = true;
  geodeckGroup.add(carpetRing);

  // Curved matte-white indoor ceiling
  const indoorCeiling = new THREE.Mesh(
    new THREE.RingGeometry(coreR - 0.05, glassR + 0.2, 64),
    whiteWallMat
  );
  indoorCeiling.rotation.x = Math.PI / 2;
  indoorCeiling.position.y = ceilingY;
  geodeckGroup.add(indoorCeiling);

  // Dual concentric dark recessed ceiling track rings (Photo 1 & 2)
  for (const trackR of [8.2, 8.55, 11.95]) {
    const track = new THREE.Mesh(
      new THREE.TorusGeometry(trackR, 0.045, 6, 64),
      blackBoxMat
    );
    track.rotation.x = Math.PI / 2;
    track.position.y = ceilingY - 0.03;
    geodeckGroup.add(track);
  }

  // Warm recessed ceiling downlights
  const downlightMat = new THREE.MeshBasicMaterial({ color: 0xffefc9 });
  const downlightCount = 24;
  const downlightMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10),
    downlightMat,
    downlightCount
  );
  for (let i = 0; i < downlightCount; i++) {
    const a = (i / downlightCount) * Math.PI * 2;
    const r = i % 2 === 0 ? 9.4 : 10.9;
    dummy.position.set(Math.cos(a) * r, ceilingY - 0.02, Math.sin(a) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    downlightMesh.setMatrixAt(i, dummy.matrix);
  }
  downlightMesh.instanceMatrix.needsUpdate = true;
  geodeckGroup.add(downlightMesh);

  // --- (B) Smaller Inner Disk (Core Wall r = 7.0 m with 3D Pink/Green Origami Reliefs) ---
  const coreWall = new THREE.Mesh(
    new THREE.CylinderGeometry(coreR, coreR, indoorHeight, 48, 1, true),
    whiteWallMat
  );
  coreWall.position.y = indoorY + indoorHeight / 2;
  geodeckGroup.add(coreWall);

  // Solid dark inner core cap for exterior framing
  const coreCap = new THREE.Mesh(
    new THREE.CylinderGeometry(coreR - 0.1, coreR - 0.1, indoorHeight, 32),
    concreteTrimMat
  );
  coreCap.position.y = indoorY + indoorHeight / 2;
  geodeckGroup.add(coreCap);

  // 3D geometric triangular relief panels backlit in magenta/pink & emerald green (Photo 2)
  const reliefPinkMat = new THREE.MeshStandardMaterial({
    color: 0xf7e8f3,
    emissive: new THREE.Color(0xff3da8),
    emissiveIntensity: 0.72,
    roughness: 0.35,
    flatShading: true,
  });
  const reliefGreenMat = new THREE.MeshStandardMaterial({
    color: 0xe6f8ee,
    emissive: new THREE.Color(0x16e86c),
    emissiveIntensity: 0.65,
    roughness: 0.35,
    flatShading: true,
  });

  const triGeom = new THREE.ConeGeometry(0.42, 0.24, 3);
  const pinkTriangles = new THREE.InstancedMesh(triGeom, reliefPinkMat, 110);
  const greenTriangles = new THREE.InstancedMesh(triGeom, reliefGreenMat, 70);
  const quat = new THREE.Quaternion();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const normalVec = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const scaleVec = new THREE.Vector3();

  // Deterministic pseudo-random helper for balanced relief wall clusters
  let rSeed = 20261229;
  const rand = () => {
    rSeed = (rSeed * 1664525 + 1013904223) >>> 0;
    return rSeed / 4294967296;
  };

  let pIdx = 0;
  let gIdx = 0;
  const clusterAngles = [-0.55, 0.15, 1.0, 1.95, 2.85, -1.65, -2.55];
  for (let c = 0; c < clusterAngles.length; c++) {
    const isGreen = c % 2 === 1;
    const targetMesh = isGreen ? greenTriangles : pinkTriangles;
    const count = isGreen ? 23 : 27;
    const baseAng = clusterAngles[c];
    for (let i = 0; i < count; i++) {
      const idx = isGreen ? gIdx : pIdx;
      if (idx >= targetMesh.count) break;
      const a = baseAng + (rand() - 0.5) * 0.62;
      const y = indoorY + 0.6 + rand() * (indoorHeight - 1.15);
      normalVec.set(Math.cos(a), 0, Math.sin(a));
      quat.setFromUnitVectors(upAxis, normalVec);
      quat.multiply(
        new THREE.Quaternion().setFromAxisAngle(upAxis, rand() * Math.PI * 2)
      );
      const sc = 0.6 + rand() * 1.15;
      scaleVec.set(sc, 0.8 + rand() * 1.1, sc);
      mat4.compose(
        new THREE.Vector3(normalVec.x * (coreR + 0.04), y, normalVec.z * (coreR + 0.04)),
        quat,
        scaleVec
      );
      targetMesh.setMatrixAt(idx, mat4);
      if (isGreen) gIdx++;
      else pIdx++;
    }
  }
  pinkTriangles.count = pIdx;
  greenTriangles.count = gIdx;
  pinkTriangles.instanceMatrix.needsUpdate = true;
  greenTriangles.instanceMatrix.needsUpdate = true;
  geodeckGroup.add(pinkTriangles);
  geodeckGroup.add(greenTriangles);

  // Recessed white core exit/elevator doors + red EXIT signs (Photo 2)
  const exitTex = createExitSignTexture('EXIT');
  const exitSignMat = new THREE.MeshBasicMaterial({ map: exitTex });
  for (const exitAng of [TOWER_SPECS.heroElevatorAngle, TOWER_SPECS.heroElevatorAngle + (2 * Math.PI) / 3, TOWER_SPECS.heroElevatorAngle + (4 * Math.PI) / 3]) {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(Math.cos(exitAng) * (coreR + 0.06), indoorY, Math.sin(exitAng) * (coreR + 0.06));
    doorGroup.rotation.y = -exitAng + Math.PI / 2;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.14), concreteTrimMat);
    frame.position.y = 1.18;
    doorGroup.add(frame);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 2.2, 0.18), whiteWallMat);
    leaf.position.y = 1.12;
    doorGroup.add(leaf);

    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.24), aluminumMat);
    pushBar.position.set(0, 1.02, 0.04);
    doorGroup.add(pushBar);

    const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.1), exitSignMat);
    exitSign.position.set(0, indoorHeight - 0.52, 0.2);
    doorGroup.add(exitSign);

    geodeckGroup.add(doorGroup);
  }

  // --- (C) Indoor Furniture: Curved Lounge Benches & Slanted Halo Consoles (Photo 1) ---
  const benchMat = new THREE.MeshStandardMaterial({
    color: 0x3f434e,
    roughness: 0.85,
  });
  const haloTex = createHaloScreenTexture();
  const haloDisplayMat = new THREE.MeshStandardMaterial({
    map: haloTex,
    emissiveMap: haloTex,
    emissive: new THREE.Color(0x52b8ff),
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });

  // Curved lounge seating arcs around the inner core
  const benchArcs = [-1.15, 0.65, 2.35, -2.25];
  for (const bAng of benchArcs) {
    const bench = new THREE.Group();
    bench.position.set(Math.cos(bAng) * 9.0, indoorY, Math.sin(bAng) * 9.0);
    bench.rotation.y = -bAng + Math.PI / 2;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 0.82), benchMat);
    seat.position.y = 0.24;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.58, 0.2), benchMat);
    back.position.set(0, 0.62, -0.32);
    bench.add(back);

    geodeckGroup.add(bench);
  }

  // Slanted Halo interactive touchscreen consoles lining the panoramic window wall (skipping doorway!)
  const consoleAngles = [-0.95, -0.72, -1.55, -1.78, -2.4, 0.35, 0.62, 1.35, 1.62, 2.45];
  for (const cAng of consoleAngles) {
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(
      Math.cos(cAng) * (glassR - 0.88),
      indoorY,
      Math.sin(cAng) * (glassR - 0.88)
    );
    consoleGroup.rotation.y = -cAng - Math.PI / 2;

    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.92, 0.32), blackBoxMat);
    stand.position.y = 0.46;
    consoleGroup.add(stand);

    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 0.08), blackBoxMat);
    screenBezel.position.set(0, 1.05, 0.08);
    screenBezel.rotation.x = -0.68;
    consoleGroup.add(screenBezel);

    const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.62), haloDisplayMat);
    screenFace.position.set(0, 1.08, 0.13);
    screenFace.rotation.x = -0.68;
    consoleGroup.add(screenFace);

    geodeckGroup.add(consoleGroup);
  }

  // Glowing pink-violet "Dallas Texas" + sans-serif "Y'ALL!" neon sign near the glass door (Photo 1 & 4)
  const neonTex = createNeonDallasSignTexture();
  const neonMat = new THREE.MeshBasicMaterial({
    map: neonTex,
    transparent: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const neonAng = doorAngle - 0.3;
  const neonSign = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.48), neonMat);
  neonSign.position.set(
    Math.cos(neonAng) * (glassR - 0.35),
    indoorY + 2.45,
    Math.sin(neonAng) * (glassR - 0.35)
  );
  neonSign.lookAt(0, indoorY + 2.45, 0);
  geodeckGroup.add(neonSign);

  // --- (D) Curved Floor-to-Ceiling Glass Partition Wall with Doorway Gap ---
  const wallStart = doorAngle + doorHalfAng;
  const wallThetaLen = Math.PI * 2 - doorHalfAng * 2;
  const curtainGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(glassR, glassR, indoorHeight, 56, 1, true, wallStart, wallThetaLen),
    clearCurtainGlassMat
  );
  // Align CylinderGeometry theta=0 (+Z) with our polar angle convention (cos(a), 0, sin(a))
  curtainGlass.rotation.y = Math.PI / 2;
  // Re-compute properly using a custom rotated group to avoid axis confusion
  geodeckGroup.remove(curtainGlass);

  // Build exact polar-aligned curved glass panels & dark mullions around r = glassR
  const panelSegments = 28;
  const segStep = wallThetaLen / panelSegments;
  for (let i = 0; i < panelSegments; i++) {
    const aMid = wallStart + (i + 0.5) * segStep;
    const chordW = 2 * glassR * Math.sin(segStep / 2);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(chordW, indoorHeight), clearCurtainGlassMat);
    panel.position.set(Math.cos(aMid) * glassR, indoorY + indoorHeight / 2, Math.sin(aMid) * glassR);
    panel.lookAt(0, indoorY + indoorHeight / 2, 0);
    geodeckGroup.add(panel);

    // Slim dark vertical window mullion
    const aMullion = wallStart + i * segStep;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, indoorHeight, 0.14), blackBoxMat);
    mullion.position.set(
      Math.cos(aMullion) * glassR,
      indoorY + indoorHeight / 2,
      Math.sin(aMullion) * glassR
    );
    mullion.rotation.y = -aMullion;
    geodeckGroup.add(mullion);
  }
  // End mullion framing the door jamb
  const endMullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, indoorHeight, 0.14), blackBoxMat);
  endMullion.position.set(
    Math.cos(wallStart + wallThetaLen) * glassR,
    indoorY + indoorHeight / 2,
    Math.sin(wallStart + wallThetaLen) * glassR
  );
  endMullion.rotation.y = -(wallStart + wallThetaLen);
  geodeckGroup.add(endMullion);

  // --- (E) Interactive Tappable Glass Door, Badge Sensor & 3 Concrete Steps (Photos 3 & 4) ---
  const doorRoot = new THREE.Group();
  doorRoot.name = 'GeODeckOutdoorDoor';
  doorRoot.position.set(Math.cos(doorAngle) * glassR, indoorY, Math.sin(doorAngle) * glassR);
  // Local +Z faces outward toward the Outer Disk; local +X runs right along the wall tangent
  doorRoot.lookAt(Math.cos(doorAngle) * (glassR + 10), indoorY, Math.sin(doorAngle) * (glassR + 10));

  const doorOpenWidth = 2 * glassR * Math.sin(doorHalfAng); // ~2.13 m total jamb span
  const doorLeafWidth = 1.48;
  const doorHeight = 2.48;

  // White aluminum fixed door frame jambs & transom header
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.32, indoorHeight, 0.2), whiteWallMat);
  leftJamb.position.set(-doorOpenWidth / 2 + 0.16, indoorHeight / 2, 0);
  doorRoot.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.36, indoorHeight, 0.2), whiteWallMat);
  rightJamb.position.set(doorOpenWidth / 2 - 0.18, indoorHeight / 2, 0);
  doorRoot.add(rightJamb);

  const headerTransom = new THREE.Mesh(
    new THREE.BoxGeometry(doorOpenWidth, indoorHeight - doorHeight, 0.2),
    whiteWallMat
  );
  headerTransom.position.set(0, doorHeight + (indoorHeight - doorHeight) / 2, 0);
  doorRoot.add(headerTransom);

  // Glowing green keycard badge sensor on the right jamb (Photo 3)
  const sensorBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.08), blackBoxMat);
  sensorBody.position.set(doorOpenWidth / 2 - 0.18, 1.24, -0.11);
  doorRoot.add(sensorBody);

  const sensorLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.04, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x22ff7a })
  );
  sensorLed.position.set(doorOpenWidth / 2 - 0.18, 1.33, -0.11);
  doorRoot.add(sensorLed);

  // Red "<EXIT" sign on outer ceiling directly above the door (Photo 4)
  const outerExitTex = createExitSignTexture('< EXIT');
  const outerExitSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.3, 0.1),
    new THREE.MeshBasicMaterial({ map: outerExitTex })
  );
  outerExitSign.position.set(0, doorHeight + 0.45, 1.35);
  doorRoot.add(outerExitSign);

  // Swinging Door Leaf Pivot hinged on the left edge
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-doorLeafWidth / 2, 0, 0);

  const frameStileL = new THREE.Mesh(new THREE.BoxGeometry(0.1, doorHeight, 0.1), whiteWallMat);
  frameStileL.position.set(0.05, doorHeight / 2, 0);
  doorPivot.add(frameStileL);

  const frameStileR = new THREE.Mesh(new THREE.BoxGeometry(0.1, doorHeight, 0.1), whiteWallMat);
  frameStileR.position.set(doorLeafWidth - 0.05, doorHeight / 2, 0);
  doorPivot.add(frameStileR);

  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorLeafWidth, 0.12, 0.1), whiteWallMat);
  frameTop.position.set(doorLeafWidth / 2, doorHeight - 0.06, 0);
  doorPivot.add(frameTop);

  const frameBottom = new THREE.Mesh(new THREE.BoxGeometry(doorLeafWidth, 0.16, 0.1), whiteWallMat);
  frameBottom.position.set(doorLeafWidth / 2, 0.08, 0);
  doorPivot.add(frameBottom);

  const midCrossbar = new THREE.Mesh(new THREE.BoxGeometry(doorLeafWidth, 0.08, 0.11), whiteWallMat);
  midCrossbar.position.set(doorLeafWidth / 2, 1.08, 0);
  doorPivot.add(midCrossbar);

  const doorGlassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(doorLeafWidth - 0.2, doorHeight - 0.28),
    clearCurtainGlassMat
  );
  doorGlassPane.position.set(doorLeafWidth / 2, doorHeight / 2, 0);
  doorPivot.add(doorGlassPane);

  // Silver curved pull handles on both sides
  const handleMat = aluminumMat;
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.12), handleMat);
    handle.position.set(doorLeafWidth - 0.22, 1.12, side * 0.08);
    doorPivot.add(handle);
  }

  // Slightly padded invisible hitbox for reliable touch tapping and clicking
  const doorHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(doorLeafWidth + 0.18, doorHeight + 0.1, 0.36),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  doorHitbox.position.set(doorLeafWidth / 2, doorHeight / 2, 0);
  doorHitbox.userData = { interactive: 'geodeck-door' };
  doorPivot.add(doorHitbox);

  doorRoot.add(doorPivot);

  // 3 Concrete Steps descending 0.45 m outward from r = 13.0 to r = 14.2 (Photo 4)
  const stepCount = 3;
  const stepDrop = (indoorY - outdoorY) / stepCount;
  const stepDepth = 0.4;
  for (let s = 0; s < stepCount; s++) {
    const stepH = indoorY - outdoorY - s * stepDrop;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(doorOpenWidth + 0.1, stepH, stepDepth),
      deckConcreteMat
    );
    step.position.set(0, - (indoorY - outdoorY) + stepH / 2, stepDepth / 2 + s * stepDepth);
    step.receiveShadow = true;
    doorRoot.add(step);
  }

  // Side stair handrails
  for (const sx of [-doorOpenWidth / 2 + 0.06, doorOpenWidth / 2 - 0.06]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.3), aluminumMat);
    rail.position.set(sx, 0.72, 0.65);
    rail.rotation.x = 0.33;
    doorRoot.add(rail);
  }

  geodeckGroup.add(doorRoot);

  // --- (F) Covered Open-Air Outer Disk (r = 13.0..17.2 m, Photo 4) ---
  const outerFloor = new THREE.Mesh(
    new THREE.RingGeometry(glassR - 0.05, outerR, 64),
    deckConcreteMat
  );
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.position.y = outdoorY + 0.02;
  outerFloor.receiveShadow = true;
  geodeckGroup.add(outerFloor);

  // Raw concrete soffit ceiling overhang matching Photo 4
  const outerCeiling = new THREE.Mesh(
    new THREE.RingGeometry(glassR - 0.1, outerR + 0.05, 64),
    deckConcreteMat
  );
  outerCeiling.rotation.x = Math.PI / 2;
  outerCeiling.position.y = ceilingY - 0.15;
  geodeckGroup.add(outerCeiling);

  // Waist-high light concrete parapet wall (open upper viewing bays!)
  const parapetH = 1.08;
  const parapetWall = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR - 0.12, outerR - 0.12, parapetH, 64, 1, true),
    concreteMat
  );
  parapetWall.material = concreteMat.clone();
  parapetWall.material.side = THREE.DoubleSide;
  parapetWall.position.y = outdoorY + parapetH / 2;
  geodeckGroup.add(parapetWall);

  // Brushed top cap rail on the parapet
  const parapetCap = new THREE.Mesh(
    new THREE.TorusGeometry(outerR - 0.12, 0.09, 8, 64),
    aluminumMat
  );
  parapetCap.rotation.x = Math.PI / 2;
  parapetCap.position.y = outdoorY + parapetH;
  geodeckGroup.add(parapetCap);

  // Perimeter structural fence mullions connecting parapet up to soffit ceiling
  const fenceCount = 36;
  const fenceH = ceilingY - 0.15 - (outdoorY + parapetH);
  const fenceMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.055, fenceH, 0.055),
    aluminumMat,
    fenceCount
  );
  for (let i = 0; i < fenceCount; i++) {
    const a = (i / fenceCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(a) * (outerR - 0.14),
      outdoorY + parapetH + fenceH / 2,
      Math.sin(a) * (outerR - 0.14)
    );
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fenceMesh.setMatrixAt(i, dummy.matrix);
  }
  fenceMesh.instanceMatrix.needsUpdate = true;
  geodeckGroup.add(fenceMesh);

  // 6 Mounted Pedestal Binoculars along the outer viewing rail (Photo 4)
  const scopeAngles = [-0.75, 0.25, 1.15, 2.2, -2.55, -1.65];
  for (const ang of scopeAngles) {
    const scope = buildDeckTelescope(aluminumMat, darkMetalMat);
    scope.position.set(Math.cos(ang) * (outerR - 0.85), outdoorY, Math.sin(ang) * (outerR - 0.85));
    scope.rotation.y = -ang;
    geodeckGroup.add(scope);
  }

  // Stainless trash bin near the outdoor steps (Photo 4 detail)
  const binAngle = doorAngle + 0.16;
  const bin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.92, 14),
    aluminumMat
  );
  bin.position.set(
    Math.cos(binAngle) * (glassR + 0.55),
    outdoorY + 0.46,
    Math.sin(binAngle) * (glassR + 0.55)
  );
  geodeckGroup.add(bin);

  // Lightweight Interior Atmosphere Lights (enabled only when inside GeO-Deck mode)
  const interiorLights = new THREE.Group();
  interiorLights.visible = false;

  const corePinkLight = new THREE.PointLight(0xff42b4, 24, 16, 1.5);
  corePinkLight.position.set(Math.cos(-0.55) * 8.6, indoorY + 2.4, Math.sin(-0.55) * 8.6);
  interiorLights.add(corePinkLight);

  const coreGreenLight = new THREE.PointLight(0x1ce874, 20, 15, 1.5);
  coreGreenLight.position.set(Math.cos(0.25) * 8.6, indoorY + 2.4, Math.sin(0.25) * 8.6);
  interiorLights.add(coreGreenLight);

  const indoorFillBlue = new THREE.PointLight(0x7ca8ff, 22, 24, 1.4);
  indoorFillBlue.position.set(Math.cos(-1.0) * 10.2, ceilingY - 0.5, Math.sin(-1.0) * 10.2);
  interiorLights.add(indoorFillBlue);

  const doorWarmLight = new THREE.PointLight(0xffdca8, 18, 12, 1.6);
  doorWarmLight.position.set(
    Math.cos(doorAngle) * (glassR + 1.2),
    outdoorY + 2.8,
    Math.sin(doorAngle) * (glassR + 1.2)
  );
  interiorLights.add(doorWarmLight);

  geodeckGroup.add(interiorLights);
  group.add(geodeckGroup);

  // --- Level 2: Revolving Restaurant Floor (503 ft / y = 153.3 m) ---
  const restaurantFloorSlab = new THREE.Mesh(
    new THREE.CylinderGeometry(16.6, 17.0, 1.5, 48),
    concreteMat
  );
  restaurantFloorSlab.position.y = TOWER_SPECS.geodeckCeilingY + 0.75;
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

  // Slightly slimmer struts for airy sightlines from the Outer Disk (Photo 4)
  const strutUnitGeom = new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6);
  const strutMesh = new THREE.InstancedMesh(strutUnitGeom, aluminumMat, geodesic.edges.length);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();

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

  const discGeom = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 10);
  const discMesh = new THREE.InstancedMesh(discGeom, aluminumMat, geodesic.nodes.length);

  const ledGeom = new THREE.SphereGeometry(0.35, 10, 8);
  const ledMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const ledMesh = new THREE.InstancedMesh(ledGeom, ledMat, geodesic.nodes.length);

  const nodePos = new THREE.Vector3();
  for (let i = 0; i < geodesic.nodes.length; i++) {
    const n = geodesic.normals[i];
    const p = geodesic.nodes[i];
    normalVec.set(n.x, n.y, n.z);
    quat.setFromUnitVectors(upAxis, normalVec);

    nodePos.set(p.x, p.y, p.z);
    mat4.compose(nodePos, quat, new THREE.Vector3(1, 1, 1));
    discMesh.setMatrixAt(i, mat4);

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
  let doorOpen = false;
  let doorOpenRatio = 0.0;
  const colorScratch = new THREE.Color();
  const doorInteractables: THREE.Object3D[] = [doorHitbox];

  const updateLeds = (elapsedSec: number) => {
    const intensity = 0.55 + nightFactor * 1.45;
    for (let i = 0; i < geodesic.normals.length; i++) {
      evaluateLedColor(currentShow, geodesic.normals[i], i, elapsedSec, intensity, colorScratch);
      ledMesh.setColorAt(i, colorScratch);
    }
    if (ledMesh.instanceColor) {
      ledMesh.instanceColor.needsUpdate = true;
    }
  };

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
      haloDisplayMat.emissiveIntensity = 0.5 + nightFactor * 0.65;
      reliefPinkMat.emissiveIntensity = 0.38 + nightFactor * 0.72;
      reliefGreenMat.emissiveIntensity = 0.35 + nightFactor * 0.65;
    },

    setInteriorLightsActive(active: boolean) {
      interiorLights.visible = active;
    },

    toggleDoor() {
      doorOpen = !doorOpen;
      return doorOpen;
    },

    setDoorOpen(open: boolean) {
      doorOpen = open;
    },

    isDoorOpen() {
      return doorOpen;
    },

    getDoorOpenRatio() {
      return doorOpenRatio;
    },

    getDoorInteractables() {
      return doorInteractables;
    },

    getDoorWorldPosition(outPos: THREE.Vector3) {
      return outPos.set(
        Math.cos(doorAngle) * glassR,
        indoorY + 1.25,
        Math.sin(doorAngle) * glassR
      );
    },

    getHeroElevatorWorldPosition(localX: number, localZ: number, outPos: THREE.Vector3) {
      const ang = TOWER_SPECS.heroElevatorAngle;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const r = TOWER_SPECS.elevatorTrackRadius + localX;
      // Rotate local (r, localZ) by shaft orientation (local +X = (cosA, 0, sinA), local +Z = (-sinA, 0, cosA))
      const wx = r * cosA - localZ * sinA;
      const wz = r * sinA + localZ * cosA;
      return outPos.set(wx, heroElevatorY + 1.65, wz);
    },

    getHeroElevatorBaseYaw() {
      // Compass yaw (0 = -Z North, PI/2 = +X East) aligned along heroElevatorAngle (-PI/4 = NE)
      return TOWER_SPECS.heroElevatorAngle + Math.PI / 2;
    },

    update(elapsedSec: number, deltaSec: number) {
      rotatingRestaurantGroup.rotation.y += deltaSec * 0.08;

      const span = TOWER_SPECS.elevatorMaxY - TOWER_SPECS.elevatorMinY;
      const t1 = 0.5 + 0.5 * Math.sin(elapsedSec * 0.11);
      const t2 = 0.5 + 0.5 * Math.sin(elapsedSec * 0.09 + 2.4);
      elevatorCabins[1].position.y = TOWER_SPECS.elevatorMinY + t1 * span;
      elevatorCabins[2].position.y = TOWER_SPECS.elevatorMinY + t2 * span;

      // Smoothly swing the outdoor glass door (~95 deg outward open)
      const targetRatio = doorOpen ? 1.0 : 0.0;
      doorOpenRatio += (targetRatio - doorOpenRatio) * (1 - Math.exp(-deltaSec * 7.5));
      doorPivot.rotation.y = doorOpenRatio * 1.65;

      updateLeds(elapsedSec);
    },
  };
}

/**
 * Builds the black elevator cabin with a protruding narrow glass window slit on +X
 * so players can walk around inside the dark box and step into the window alcove.
 */
function buildBlackElevatorCabin(
  blackBoxMat: THREE.Material,
  aluminumMat: THREE.Material,
  glassMat: THREE.Material,
  indicatorMat: THREE.Material
): THREE.Group {
  const cabin = new THREE.Group();
  const h = 3.0;

  // Floor & ceiling plates
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.7), blackBoxMat);
  floor.position.set(-0.15, -0.11, 0);
  cabin.add(floor);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.7), blackBoxMat);
  ceiling.position.set(-0.15, h + 0.11, 0);
  cabin.add(ceiling);

  // Subtle recessed LED ceiling light strip
  const lightStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xe6efff })
  );
  lightStrip.position.set(-0.35, h - 0.02, 0);
  cabin.add(lightStrip);

  // Enclosed black back wall (-X) and side walls (-Z, +Z)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 2.7), blackBoxMat);
  backWall.position.set(-1.5, h / 2, 0);
  cabin.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, h, 0.16), blackBoxMat);
  leftWall.position.set(-0.15, h / 2, -1.32);
  cabin.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, h, 0.16), blackBoxMat);
  rightWall.position.set(-0.15, h / 2, 1.32);
  cabin.add(rightWall);

  // Glowing floor button/indicator panel on the interior right wall
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 0.06), indicatorMat);
  panel.position.set(0.35, 1.38, 1.2);
  cabin.add(panel);

  // Interior brushed handrails on left/right walls
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.06, 0.06), aluminumMat);
    rail.position.set(-0.2, 0.98, side * 1.15);
    cabin.add(rail);
  }

  // Front black steel flanks framing the protruding glass slit opening (|z| <= 0.62)
  const frontX = 1.25;
  const slitHalfW = 0.62;
  const flankW = 1.32 - slitHalfW;

  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, flankW), blackBoxMat);
  frontLeft.position.set(frontX, h / 2, -(slitHalfW + flankW / 2));
  cabin.add(frontLeft);

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, flankW), blackBoxMat);
  frontRight.position.set(frontX, h / 2, slitHalfW + flankW / 2);
  cabin.add(frontRight);

  // Transom lintel & low sill around the slit
  const sillH = 0.36;
  const headerH = 0.34;
  const frontSill = new THREE.Mesh(new THREE.BoxGeometry(0.18, sillH, slitHalfW * 2), blackBoxMat);
  frontSill.position.set(frontX, sillH / 2, 0);
  cabin.add(frontSill);

  const frontHeader = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, headerH, slitHalfW * 2),
    blackBoxMat
  );
  frontHeader.position.set(frontX, h - headerH / 2, 0);
  cabin.add(frontHeader);

  // Protruding glass window slit bay poking 0.56 m outward toward the shaft glass
  const bayDepth = 0.56;
  const bayH = h - sillH - headerH;
  const bayMidY = sillH + bayH / 2;
  const bayX = frontX + bayDepth;

  const bayFloor = new THREE.Mesh(new THREE.BoxGeometry(bayDepth, 0.14, slitHalfW * 2 + 0.12), blackBoxMat);
  bayFloor.position.set(frontX + bayDepth / 2, sillH - 0.05, 0);
  cabin.add(bayFloor);

  const bayRoof = new THREE.Mesh(new THREE.BoxGeometry(bayDepth, 0.14, slitHalfW * 2 + 0.12), blackBoxMat);
  bayRoof.position.set(frontX + bayDepth / 2, h - headerH + 0.05, 0);
  cabin.add(bayRoof);

  // Slim aluminum corner mullions & clear glass panes for the protruding slit
  for (const sz of [-slitHalfW, slitHalfW]) {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.08, bayH, 0.08), aluminumMat);
    corner.position.set(bayX, bayMidY, sz);
    cabin.add(corner);

    const sidePane = new THREE.Mesh(new THREE.PlaneGeometry(bayDepth, bayH), glassMat);
    sidePane.position.set(frontX + bayDepth / 2, bayMidY, sz);
    cabin.add(sidePane);
  }

  const frontPane = new THREE.Mesh(new THREE.PlaneGeometry(slitHalfW * 2, bayH), glassMat);
  frontPane.position.set(bayX, bayMidY, 0);
  frontPane.rotation.y = Math.PI / 2;
  cabin.add(frontPane);

  // Horizontal safety bar inside the slit window
  const slitBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, slitHalfW * 2), aluminumMat);
  slitBar.position.set(bayX - 0.08, 1.02, 0);
  cabin.add(slitBar);

  return cabin;
}

function buildDeckTelescope(
  aluminumMat: THREE.Material,
  darkMetalMat: THREE.Material
): THREE.Group {
  const scope = new THREE.Group();

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.17, 1.25, 8), darkMetalMat);
  pedestal.position.y = 0.625;
  scope.add(pedestal);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.72, 10), aluminumMat);
  barrel.rotation.z = Math.PI / 2 - 0.12;
  barrel.position.set(0.12, 1.32, 0);
  scope.add(barrel);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.16, 8), darkMetalMat);
  visor.rotation.z = Math.PI / 2 - 0.12;
  visor.position.set(-0.26, 1.36, 0);
  scope.add(visor);

  return scope;
}
