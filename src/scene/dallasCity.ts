import * as THREE from 'three';
import { LANDMARKS, type Landmark } from '../data/landmarks';

export interface DallasCityRig {
  group: THREE.Group;
  setNightFactor: (nightFactor: number) => void;
  update: (elapsedSec: number, deltaSec: number) => void;
}

interface TrafficAgent {
  lane: 'i35n' | 'i35s' | 'i30e' | 'i30w';
  progress: number;
  speed: number;
  offset: number;
  isTail: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a subtle procedural architectural window-band emissive texture
 * so procedural diorama buildings remain clean & matte by day, and glow softly at night.
 */
function createWindowEmissiveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const rng = mulberry32(421978);
    const cols = 8;
    const rows = 24;
    const padX = 3;
    const padY = 4;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    for (let r = 1; r < rows - 1; r++) {
      const floorLitBias = rng() > 0.25 ? 0.55 : 0.15;
      for (let c = 0; c < cols; c++) {
        if (rng() < floorLitBias) {
          const warmth = rng();
          ctx.fillStyle =
            warmth > 0.35
              ? `rgba(255, 220, 155, ${0.45 + rng() * 0.55})`
              : `rgba(175, 220, 255, ${0.4 + rng() * 0.45})`;
          ctx.fillRect(
            c * cellW + padX,
            r * cellH + padY,
            cellW - padX * 2,
            cellH - padY * 1.6
          );
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a subtle street-grid ground texture for the architectural diorama plinth.
 */
function createDioramaGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ddd7cb';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(130, 122, 110, 0.22)';
    ctx.lineWidth = 2;
    const step = 32;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the minimalist architectural diorama of Downtown Dallas surrounding Reunion Tower.
 */
export function createDallasCity(): DallasCityRig {
  const group = new THREE.Group();
  group.name = 'DallasDiorama';

  const windowTex = createWindowEmissiveTexture();
  const groundTex = createDioramaGroundTexture();

  // Dynamic night-glow material references updated smoothly on time-of-day transitions
  const nightGlowMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    dayIntensity: number;
    nightIntensity: number;
  }> = [];

  const registerGlow = (
    mat: THREE.MeshStandardMaterial,
    dayIntensity: number,
    nightIntensity: number
  ) => {
    mat.emissiveIntensity = dayIntensity;
    nightGlowMaterials.push({ mat, dayIntensity, nightIntensity });
    return mat;
  };

  // =========================================================================
  // 1. ARCHITECTURAL DIORAMA PLINTH & HORIZON SKIRT
  // =========================================================================
  const plinthRadius = 1480;
  const plinthTopMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    color: 0xe6e0d5,
    roughness: 0.94,
    metalness: 0.02,
  });

  const plinthSideMat = new THREE.MeshStandardMaterial({
    color: 0xbcb5a8,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });

  // Main raised architectural model base disc
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(plinthRadius, plinthRadius + 30, 26, 72),
    [plinthSideMat, plinthTopMat, plinthSideMat]
  );
  plinth.position.y = -13.05;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Subtle brass bezel rim encircling the circular architectural diorama
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(plinthRadius + 2, 3.2, 8, 96),
    new THREE.MeshStandardMaterial({
      color: 0x9c8b6d,
      roughness: 0.55,
      metalness: 0.45,
    })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = -0.8;
  group.add(rimRing);

  // Vast subtle prairie horizon plane beneath the diorama so views from 470 ft stretch seamlessly
  const horizonMat = new THREE.MeshStandardMaterial({
    color: 0xd3cec4,
    roughness: 1.0,
    metalness: 0.0,
  });
  const horizonPlane = new THREE.Mesh(new THREE.CircleGeometry(6500, 48), horizonMat);
  horizonPlane.rotation.x = -Math.PI / 2;
  horizonPlane.position.y = -26.2;
  group.add(horizonPlane);

  // =========================================================================
  // 2. TRINITY RIVER, FLOODWAY LEVEE GREENBELT & HIGHWAYS
  // =========================================================================
  const greenbeltMat = new THREE.MeshStandardMaterial({
    color: 0x8ea386,
    roughness: 0.95,
    flatShading: true,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x4d8799,
    roughness: 0.24,
    metalness: 0.28,
  });

  // Wide NW-SE Trinity floodway corridor west of Reunion Tower
  const floodwayGroup = new THREE.Group();
  floodwayGroup.position.set(-465, 0.14, 0);
  floodwayGroup.rotation.y = 0.34; // Angles NW-to-SE matching Dallas geography

  const leveeGrass = new THREE.Mesh(new THREE.PlaneGeometry(260, 2650), greenbeltMat);
  leveeGrass.rotation.x = -Math.PI / 2;
  leveeGrass.receiveShadow = true;
  floodwayGroup.add(leveeGrass);

  const riverRibbon = new THREE.Mesh(new THREE.PlaneGeometry(54, 2650), waterMat);
  riverRibbon.rotation.x = -Math.PI / 2;
  riverRibbon.position.y = 0.08;
  floodwayGroup.add(riverRibbon);

  // Subtle earthen levee embankments bordering the greenbelt
  const leveeSlopeMat = new THREE.MeshStandardMaterial({
    color: 0x7e9476,
    roughness: 0.96,
    flatShading: true,
  });
  for (const side of [-1, 1]) {
    const berm = new THREE.Mesh(new THREE.BoxGeometry(16, 2.4, 2650), leveeSlopeMat);
    berm.position.set(side * 134, 1.0, 0);
    berm.receiveShadow = true;
    floodwayGroup.add(berm);
  }
  group.add(floodwayGroup);

  // Roadway & Highway Ribbons (I-35E Stemmons Freeway, I-30 Mixmaster, Commerce St Bridge)
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x7c7d80,
    roughness: 0.9,
    metalness: 0.05,
  });

  // I-35E running N-S just west of Reunion Tower
  const i35 = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 2600), roadMat);
  i35.position.set(-135, 0.7, -40);
  i35.rotation.y = 0.08;
  i35.receiveShadow = true;
  group.add(i35);

  // I-30 running E-W south of Reunion Tower & spanning the Trinity River
  const i30 = new THREE.Mesh(new THREE.BoxGeometry(2650, 2.2, 24), roadMat);
  i30.position.set(0, 1.8, 225);
  i30.rotation.y = -0.05;
  i30.receiveShadow = true;
  group.add(i30);

  // Commerce St / Reunion Blvd connector spanning west over the Trinity River
  const commerceBridge = new THREE.Mesh(new THREE.BoxGeometry(820, 2.0, 14), roadMat);
  commerceBridge.position.set(-390, 2.4, -120);
  commerceBridge.rotation.y = -0.09;
  commerceBridge.castShadow = true;
  group.add(commerceBridge);

  // =========================================================================
  // 3. BESPOKE LOW-POLY HERO LANDMARKS
  // =========================================================================
  const landmarkById = new Map<string, Landmark>(LANDMARKS.map((l) => [l.id, l]));

  // Shared hero materials
  const glassDarkMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d5f,
      emissive: new THREE.Color(0xffd79a),
      emissiveMap: windowTex,
      roughness: 0.25,
      metalness: 0.48,
      flatShading: true,
    }),
    0.04,
    0.72
  );

  const glassEmeraldMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0x2f6c60,
      emissive: new THREE.Color(0xa6f2d8),
      emissiveMap: windowTex,
      roughness: 0.2,
      metalness: 0.55,
      flatShading: true,
    }),
    0.05,
    0.65
  );

  const graniteWarmMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0xb99c8c,
      emissive: new THREE.Color(0xffdba8),
      emissiveMap: windowTex,
      roughness: 0.65,
      metalness: 0.12,
      flatShading: true,
    }),
    0.03,
    0.62
  );

  const limestoneMat = new THREE.MeshStandardMaterial({
    color: 0xe2dbce,
    roughness: 0.85,
    metalness: 0.05,
    flatShading: true,
  });

  // --- (A) HYATT REGENCY DALLAS (adjacent mirrored monolith) ---
  {
    const lm = landmarkById.get('hyatt-regency')!;
    const hyatt = new THREE.Group();
    hyatt.position.set(lm.x, 0, lm.z);
    hyatt.rotation.y = -0.35;

    const hyattGlassMat = registerGlow(
      new THREE.MeshStandardMaterial({
        color: 0x627e96,
        emissive: new THREE.Color(0xffd99e),
        emissiveMap: windowTex,
        roughness: 0.18,
        metalness: 0.62,
        flatShading: true,
      }),
      0.04,
      0.7
    );

    // Stepped signature silhouette of Hyatt Regency Dallas
    const wingA = new THREE.Mesh(new THREE.BoxGeometry(58, 85, 22), hyattGlassMat);
    wingA.position.set(0, 42.5, 0);
    wingA.castShadow = true;
    wingA.receiveShadow = true;
    hyatt.add(wingA);

    const wingB = new THREE.Mesh(new THREE.BoxGeometry(36, 62, 26), hyattGlassMat);
    wingB.position.set(16, 31, 14);
    wingB.castShadow = true;
    hyatt.add(wingB);

    const podium = new THREE.Mesh(new THREE.BoxGeometry(74, 14, 46), limestoneMat);
    podium.position.set(4, 7, 6);
    podium.castShadow = true;
    podium.receiveShadow = true;
    hyatt.add(podium);

    group.add(hyatt);
  }

  // --- (B) UNION STATION (1916 Beaux-Arts terminal) ---
  {
    const lm = landmarkById.get('union-station')!;
    const station = new THREE.Group();
    station.position.set(lm.x, 0, lm.z);
    station.rotation.y = -0.35;

    const body = new THREE.Mesh(new THREE.BoxGeometry(62, 19, 28), limestoneMat);
    body.position.y = 9.5;
    body.castShadow = true;
    body.receiveShadow = true;
    station.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(54, 4.5, 22), new THREE.MeshStandardMaterial({
      color: 0x738077,
      roughness: 0.8,
      flatShading: true,
    }));
    roof.position.y = 21;
    station.add(roof);

    group.add(station);
  }

  // --- (C) BANK OF AMERICA PLAZA (281 m, iconic emerald green neon outline) ---
  const boaGreenMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0x1bf27b,
      emissive: new THREE.Color(0x14ff72),
      roughness: 0.25,
      toneMapped: false,
    }),
    0.35,
    2.4
  );
  {
    const lm = landmarkById.get('bank-of-america')!;
    const boa = new THREE.Group();
    boa.position.set(lm.x, 0, lm.z);
    boa.rotation.y = -0.44;

    // Three stepped tiers recreating BoA Plaza's famous silhouette
    const tiers: Array<{ w: number; h: number; d: number; y: number }> = [
      { w: 54, h: 175, d: 38, y: 87.5 },
      { w: 42, h: 235, d: 34, y: 117.5 },
      { w: 28, h: 281, d: 28, y: 140.5 },
    ];

    for (const t of tiers) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), glassDarkMat);
      box.position.y = t.y;
      box.castShadow = true;
      box.receiveShadow = true;
      boa.add(box);

      // Glowing green perimeter corner & roof edges
      const edgeThick = 1.15;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const vStrip = new THREE.Mesh(
            new THREE.BoxGeometry(edgeThick, t.h + 0.6, edgeThick),
            boaGreenMat
          );
          vStrip.position.set((sx * t.w) / 2, t.y, (sz * t.d) / 2);
          boa.add(vStrip);
        }
      }
      // Top horizontal green frame around each setback
      const hFront = new THREE.Mesh(new THREE.BoxGeometry(t.w + 1, edgeThick, edgeThick), boaGreenMat);
      hFront.position.set(0, t.h, t.d / 2);
      boa.add(hFront);
      const hBack = hFront.clone();
      hBack.position.z = -t.d / 2;
      boa.add(hBack);
      const hLeft = new THREE.Mesh(new THREE.BoxGeometry(edgeThick, edgeThick, t.d + 1), boaGreenMat);
      hLeft.position.set(-t.w / 2, t.h, 0);
      boa.add(hLeft);
      const hRight = hLeft.clone();
      hRight.position.x = t.w / 2;
      boa.add(hRight);
    }

    group.add(boa);
  }

  // --- (D) RENAISSANCE TOWER (270 m, dark X-braced tower + illuminated spires) ---
  const renGlowMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0xe6f0ff,
      emissive: new THREE.Color(0x8ec5ff),
      roughness: 0.25,
      toneMapped: false,
    }),
    0.22,
    2.0
  );
  {
    const lm = landmarkById.get('renaissance-tower')!;
    const ren = new THREE.Group();
    ren.position.set(lm.x, 0, lm.z);
    ren.rotation.y = -0.44;

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(44, 218, 44), glassDarkMat);
    shaft.position.y = 109;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    ren.add(shaft);

    // Signature illuminated double-X crown & central spire reaching 270 m
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(36, 10, 36), limestoneMat);
    crownBase.position.y = 223;
    ren.add(crownBase);

    const centralSpire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 46, 4), renGlowMat);
    centralSpire.position.y = 247;
    ren.add(centralSpire);

    for (const sx of [-14, 14]) {
      for (const sz of [-14, 14]) {
        const cornerSpire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 22, 4), renGlowMat);
        cornerSpire.position.set(sx, 236, sz);
        ren.add(cornerSpire);
      }
    }

    // Exterior diagonal X-light accent on two primary faces
    for (const rotY of [0, Math.PI / 2]) {
      for (const tilt of [-0.21, 0.21]) {
        const xBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 205, 45.2), renGlowMat);
        xBar.position.y = 109;
        xBar.rotation.y = rotY;
        xBar.rotation.z = tilt;
        ren.add(xBar);
      }
    }

    group.add(ren);
  }

  // --- (E) FOUNTAIN PLACE (219 m, dramatic faceted emerald glass prism) ---
  {
    const lm = landmarkById.get('fountain-place')!;
    const fp = new THREE.Group();
    fp.position.set(lm.x, 0, lm.z);
    fp.rotation.y = -0.35;

    // Lower diamond-oriented shaft + dramatically beveled upper prism
    const lowerPrism = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 152, 4), glassEmeraldMat);
    lowerPrism.position.y = 76;
    lowerPrism.castShadow = true;
    lowerPrism.receiveShadow = true;
    fp.add(lowerPrism);

    const slopedCrown = new THREE.Mesh(new THREE.ConeGeometry(28, 67, 4), glassEmeraldMat);
    slopedCrown.position.set(4, 185.5, 0);
    slopedCrown.scale.set(0.95, 1, 0.72);
    slopedCrown.castShadow = true;
    fp.add(slopedCrown);

    // Subtle crisp turquoise rooftop edge accent
    const edgeAccent = registerGlow(
      new THREE.MeshStandardMaterial({
        color: 0x52ffd2,
        emissive: new THREE.Color(0x30e8b8),
        roughness: 0.25,
      }),
      0.1,
      1.2
    );
    const crownCap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 68, 1.5), edgeAccent);
    crownCap.position.set(4, 185, 0);
    crownCap.rotation.z = 0.28;
    fp.add(crownCap);

    group.add(fp);
  }

  // --- (F) COMERICA BANK TOWER (240 m, stepped granite + vaulted barrel crown) ---
  {
    const lm = landmarkById.get('comerica-tower')!;
    const comerica = new THREE.Group();
    comerica.position.set(lm.x, 0, lm.z);
    comerica.rotation.y = -0.44;

    const baseTier = new THREE.Mesh(new THREE.BoxGeometry(48, 150, 48), graniteWarmMat);
    baseTier.position.y = 75;
    baseTier.castShadow = true;
    comerica.add(baseTier);

    const midTier = new THREE.Mesh(new THREE.BoxGeometry(38, 66, 38), graniteWarmMat);
    midTier.position.y = 183;
    midTier.castShadow = true;
    comerica.add(midTier);

    const barrelCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(17, 17, 36, 12, 1, false, 0, Math.PI),
      graniteWarmMat
    );
    barrelCrown.rotation.z = Math.PI / 2;
    barrelCrown.rotation.y = Math.PI / 2;
    barrelCrown.position.y = 216;
    barrelCrown.castShadow = true;
    comerica.add(barrelCrown);

    group.add(comerica);
  }

  // --- (G) JPMORGAN CHASE TOWER (225 m, signature "Keyhole" circular opening) ---
  const keyholeGlowMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: new THREE.Color(0xffdfa0),
      roughness: 0.3,
      toneMapped: false,
    }),
    0.1,
    1.8
  );
  {
    const lm = landmarkById.get('chase-tower')!;
    const chase = new THREE.Group();
    chase.position.set(lm.x, 0, lm.z);
    chase.rotation.y = -0.44;

    const stoneMat = registerGlow(
      new THREE.MeshStandardMaterial({
        color: 0xcfd4d9,
        emissive: new THREE.Color(0xffe1b0),
        emissiveMap: windowTex,
        roughness: 0.62,
        metalness: 0.16,
        flatShading: true,
      }),
      0.03,
      0.6
    );

    // Main body below the keyhole (y = 0 to 156 m)
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(50, 156, 30), stoneMat);
    lowerBody.position.y = 78;
    lowerBody.castShadow = true;
    chase.add(lowerBody);

    // Left & right side piers framing the iconic circular keyhole (y = 156 to 206 m)
    const pierL = new THREE.Mesh(new THREE.BoxGeometry(13, 50, 30), stoneMat);
    pierL.position.set(-18.5, 181, 0);
    pierL.castShadow = true;
    chase.add(pierL);

    const pierR = pierL.clone();
    pierR.position.x = 18.5;
    chase.add(pierR);

    // Top bridge crown above the keyhole (y = 206 to 225 m)
    const topArch = new THREE.Mesh(new THREE.BoxGeometry(50, 19, 30), stoneMat);
    topArch.position.y = 215.5;
    topArch.castShadow = true;
    chase.add(topArch);

    // Glowing torus outlining the signature keyhole aperture
    const keyholeRing = new THREE.Mesh(new THREE.TorusGeometry(13.5, 1.4, 8, 24), keyholeGlowMat);
    keyholeRing.position.set(0, 181, 0);
    chase.add(keyholeRing);

    group.add(chase);
  }

  // --- (H) OMNI DALLAS HOTEL (92 m curved glass slab with animated LED stripes) ---
  const omniRibbonMats: THREE.MeshStandardMaterial[] = [];
  {
    const lm = landmarkById.get('omni-dallas')!;
    const omni = new THREE.Group();
    omni.position.set(lm.x, 0, lm.z);
    omni.rotation.y = 0.72;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(118, 92, 24), glassDarkMat);
    slab.position.y = 46;
    slab.castShadow = true;
    slab.receiveShadow = true;
    omni.add(slab);

    // 6 horizontal glowing LED ribbon stripes wrapped around the Omni facade
    for (let r = 0; r < 6; r++) {
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0x62b8ff,
        emissive: new THREE.Color(0x3ba4ff),
        emissiveIntensity: 0.25,
        roughness: 0.25,
        toneMapped: false,
      });
      omniRibbonMats.push(ribbonMat);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(120, 1.35, 25.2), ribbonMat);
      ribbon.position.y = 18 + r * 13.5;
      omni.add(ribbon);
    }

    group.add(omni);
  }

  // --- (I) DEALEY PLAZA & SIXTH FLOOR MUSEUM (Historic red-brick + grassy knoll) ---
  {
    const lm = landmarkById.get('dealey-plaza')!;
    const dealey = new THREE.Group();
    dealey.position.set(lm.x, 0, lm.z);

    // Grassy plaza park lawn
    const plazaLawn = new THREE.Mesh(new THREE.BoxGeometry(118, 0.6, 86), greenbeltMat);
    plazaLawn.position.set(-14, 0.3, 18);
    plazaLawn.receiveShadow = true;
    dealey.add(plazaLawn);

    // Red-brick Texas School Book Depository (7 stories)
    const brickMat = registerGlow(
      new THREE.MeshStandardMaterial({
        color: 0xa45443,
        emissive: new THREE.Color(0xffcf94),
        emissiveMap: windowTex,
        roughness: 0.88,
        flatShading: true,
      }),
      0.02,
      0.42
    );
    const depository = new THREE.Mesh(new THREE.BoxGeometry(34, 28, 30), brickMat);
    depository.position.set(22, 14, -22);
    depository.castShadow = true;
    depository.receiveShadow = true;
    dealey.add(depository);

    // Iconic white concrete Dealey Plaza pergola colonnade
    const pergola = new THREE.Mesh(new THREE.BoxGeometry(44, 5.2, 6.5), limestoneMat);
    pergola.position.set(-28, 2.6, -12);
    pergola.rotation.y = 0.16;
    pergola.castShadow = true;
    dealey.add(pergola);

    group.add(dealey);
  }

  // --- (J) MARGARET HUNT HILL BRIDGE (Calatrava 122 m white parabolic arch & cables) ---
  const bridgeArchMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0xf4f6f9,
      emissive: new THREE.Color(0xdcebff),
      roughness: 0.35,
      metalness: 0.25,
    }),
    0.05,
    0.85
  );
  {
    const lm = landmarkById.get('margaret-hunt-hill')!;
    const bridge = new THREE.Group();
    bridge.position.set(lm.x, 0, lm.z);
    bridge.rotation.y = 0.22; // Spans cleanly across the Trinity River floodway

    const spanLen = 420;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(spanLen, 3.2, 24), limestoneMat);
    deck.position.y = 14;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    // Support piers
    for (const px of [-170, -90, 90, 170]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(4.5, 14, 18), limestoneMat);
      pier.position.set(px, 7, 0);
      bridge.add(pier);
    }

    // Parabolic 122 m signature white arch via TubeGeometry
    const archPoints: THREE.Vector3[] = [];
    const archSpan = 340;
    const archHeight = 122;
    const samples = 28;
    for (let i = 0; i <= samples; i++) {
      const u = (i / samples) * 2 - 1; // [-1, 1]
      const x = u * (archSpan / 2);
      const y = 14 + archHeight * (1 - u * u);
      archPoints.push(new THREE.Vector3(x, y, 0));
    }
    const archCurve = new THREE.CatmullRomCurve3(archPoints);
    const archGeom = new THREE.TubeGeometry(archCurve, 40, 2.8, 8, false);
    const archMesh = new THREE.Mesh(archGeom, bridgeArchMat);
    archMesh.castShadow = true;
    bridge.add(archMesh);

    // Sweeping harp of white twisted stay-cables connecting arch crest to deck edges
    const cableCount = 30;
    const cableUnit = new THREE.CylinderGeometry(0.28, 0.28, 1.0, 4);
    const cableMesh = new THREE.InstancedMesh(cableUnit, bridgeArchMat, cableCount);
    const up = new THREE.Vector3(0, 1, 0);
    const pTop = new THREE.Vector3();
    const pBot = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const m4 = new THREE.Matrix4();

    for (let i = 0; i < cableCount; i++) {
      const t = 0.16 + (i / (cableCount - 1)) * 0.68;
      archCurve.getPoint(t, pTop);
      const deckX = (t - 0.5) * spanLen * 0.82;
      const deckZ = i % 2 === 0 ? 10.5 : -10.5;
      pBot.set(deckX, 15.2, deckZ);

      mid.addVectors(pTop, pBot).multiplyScalar(0.5);
      dir.subVectors(pTop, pBot);
      const len = dir.length();
      dir.normalize();
      quat.setFromUnitVectors(up, dir);
      m4.compose(mid, quat, new THREE.Vector3(1, len, 1));
      cableMesh.setMatrixAt(i, m4);
    }
    cableMesh.instanceMatrix.needsUpdate = true;
    bridge.add(cableMesh);

    group.add(bridge);
  }

  // --- (K) KAY BAILEY HUTCHISON CONVENTION CENTER ---
  {
    const lm = landmarkById.get('convention-center')!;
    const cc = new THREE.Group();
    cc.position.set(lm.x, 0, lm.z);
    cc.rotation.y = -0.44;

    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(195, 24, 115), limestoneMat);
    mainHall.position.y = 12;
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    cc.add(mainHall);

    const roofTruss = new THREE.Mesh(new THREE.BoxGeometry(170, 9, 88), new THREE.MeshStandardMaterial({
      color: 0xc5bfb3,
      roughness: 0.85,
      flatShading: true,
    }));
    roofTruss.position.y = 28.5;
    cc.add(roofTruss);

    group.add(cc);
  }

  // =========================================================================
  // 4. PROCEDURAL ARCHITECTURAL DIORAMA CITY BLOCKS (~420 INSTANCED BUILDINGS)
  // =========================================================================
  const rng = mulberry32(19780415); // Reunion Tower opening date seed!

  interface BlockSpec {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    color: THREE.Color;
  }

  const exclusionZones: Array<{ x: number; z: number; r: number }> = [
    { x: 0, z: 0, r: 62 }, // Reunion Tower plaza
    ...LANDMARKS.map((l) => ({
      x: l.x,
      z: l.z,
      r: l.id === 'convention-center' ? 135 : l.id === 'dealey-plaza' ? 88 : 58,
    })),
  ];

  const isInFloodwayOrHighway = (x: number, z: number): boolean => {
    // Rotate into floodway local coordinates to check distance from Trinity River
    const dx = x + 465;
    const dz = z;
    const cosF = Math.cos(-0.34);
    const sinF = Math.sin(-0.34);
    const localX = dx * cosF - dz * sinF;
    if (Math.abs(localX) < 165) return true;
    // Avoid I-35E & I-30 lanes
    if (Math.abs(x + 135 - z * 0.08) < 34) return true;
    if (Math.abs(z - 225 - x * 0.05) < 34) return true;
    return false;
  };

  const paletteDay = [
    0xe6e1d7, // warm travertine
    0xdad5cb, // studio concrete
    0xcfd4d9, // cool limestone
    0xc4cdd4, // pale slate glass
    0xd3c7bc, // muted sandstone
    0xb7c2cb, // architectural steel-blue
  ];

  const blocks: BlockSpec[] = [];
  const targetCount = 420;
  let attempts = 0;

  while (blocks.length < targetCount && attempts < 3600) {
    attempts++;

    // Sample uniformly inside the circular diorama plinth (r = 85..1340 m)
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 1300;
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;

    if (isInFloodwayOrHighway(x, z)) continue;

    let blocked = false;
    for (const ex of exclusionZones) {
      if (Math.hypot(x - ex.x, z - ex.z) < ex.r) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Height distribution matching Dallas urban geography:
    // Tallest around Downtown Core (NE), medium in Uptown/Arts (N/NE), low in Oak Cliff (W) & Cedars (S)
    const distFromDowntownCore = Math.hypot(x - 520, z + 330);
    const distFromUptown = Math.hypot(x - 280, z + 780);

    let maxH = 26;
    if (x < -480) {
      // Oak Cliff / West Dallas across Trinity River - crisp miniature low-rises
      maxH = 22;
    } else if (distFromDowntownCore < 380) {
      maxH = 148 * (1 - distFromDowntownCore / 460) + 38;
    } else if (distFromUptown < 360) {
      maxH = 96 * (1 - distFromUptown / 460) + 26;
    } else if (z > 240) {
      maxH = 34;
    } else {
      maxH = 52;
    }

    const h = Math.max(10, (0.3 + rng() * 0.7) * maxH);
    const w = 18 + rng() * (h > 85 ? 24 : 30);
    const d = 18 + rng() * (h > 85 ? 24 : 30);

    // Check mild spacing against recently placed tall blocks so downtown stays crisp
    let overlaps = false;
    for (let i = Math.max(0, blocks.length - 80); i < blocks.length; i++) {
      const b = blocks[i];
      if (Math.hypot(x - b.x, z - b.z) < (w + b.w) * 0.56) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    // Match Dallas's signature 25°-tilted downtown street grid east of the Trinity River
    const gridRot = x > -250 && z < 230 ? -0.44 : 0.0;
    const baseHex = paletteDay[Math.floor(rng() * paletteDay.length)];
    const color = new THREE.Color(baseHex);
    color.offsetHSL(0, 0, (rng() - 0.5) * 0.06);

    blocks.push({ x, z, w, h, d, rotY: gridRot, color });
  }

  const cityBlockMat = registerGlow(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffd79c),
      emissiveMap: windowTex,
      roughness: 0.78,
      metalness: 0.1,
      flatShading: true,
    }),
    0.02,
    0.58
  );

  const cityBlocksMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    cityBlockMat,
    blocks.length
  );
  cityBlocksMesh.castShadow = true;
  cityBlocksMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    dummy.position.set(b.x, b.h / 2, b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    cityBlocksMesh.setMatrixAt(i, dummy.matrix);
    cityBlocksMesh.setColorAt(i, b.color);
  }
  cityBlocksMesh.instanceMatrix.needsUpdate = true;
  if (cityBlocksMesh.instanceColor) cityBlocksMesh.instanceColor.needsUpdate = true;
  group.add(cityBlocksMesh);

  // =========================================================================
  // 5. INSTANCED LOW-POLY TREES (TRINITY GREENBELT, DEALEY PLAZA & PARKS)
  // =========================================================================
  const treeCount = 190;
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0x73916e,
    roughness: 0.92,
    flatShading: true,
  });
  const treeMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(4.2, 0), treeMat, treeCount);
  treeMesh.castShadow = false;
  treeMesh.receiveShadow = true;

  const treeColorScratch = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    let tx = 0;
    let tz = 0;
    if (i < 130) {
      // Cluster along the Trinity River greenbelt levees
      const along = (rng() - 0.5) * 2100;
      const across = (rng() > 0.5 ? 1 : -1) * (45 + rng() * 78);
      const cosF = Math.cos(0.34);
      const sinF = Math.sin(0.34);
      tx = -465 + across * cosF + along * sinF;
      tz = -across * sinF + along * cosF;
    } else {
      // Scatter in parks around Dealey Plaza and West End / Oak Cliff
      const ang = rng() * Math.PI * 2;
      const r = 120 + rng() * 900;
      tx = Math.cos(ang) * r;
      tz = Math.sin(ang) * r;
    }
    const sc = 0.7 + rng() * 0.9;
    dummy.position.set(tx, 3.6 * sc, tz);
    dummy.rotation.set(0, rng() * Math.PI, 0);
    dummy.scale.set(sc, sc * 1.25, sc);
    dummy.updateMatrix();
    treeMesh.setMatrixAt(i, dummy.matrix);
    treeColorScratch.setHex(0x6e8c68).offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
    treeMesh.setColorAt(i, treeColorScratch);
  }
  treeMesh.instanceMatrix.needsUpdate = true;
  if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
  group.add(treeMesh);

  // =========================================================================
  // 6. MINIATURE ANIMATED FREEWAY TRAFFIC LIGHTS (I-35E & I-30)
  // =========================================================================
  const trafficCount = 110;
  const trafficAgents: TrafficAgent[] = [];
  const lanes: TrafficAgent['lane'][] = ['i35n', 'i35s', 'i30e', 'i30w'];
  for (let i = 0; i < trafficCount; i++) {
    const lane = lanes[i % lanes.length];
    trafficAgents.push({
      lane,
      progress: rng(),
      speed: 0.025 + rng() * 0.022,
      offset: (rng() - 0.5) * 7.5,
      isTail: i % 2 === 1,
    });
  }

  const trafficMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const trafficMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.6, 1.1, 4.8),
    trafficMat,
    trafficCount
  );
  const headColor = new THREE.Color(0xfff1cc);
  const tailColor = new THREE.Color(0xff4c4c);
  for (let i = 0; i < trafficCount; i++) {
    trafficMesh.setColorAt(i, trafficAgents[i].isTail ? tailColor : headColor);
  }
  if (trafficMesh.instanceColor) trafficMesh.instanceColor.needsUpdate = true;
  group.add(trafficMesh);

  // =========================================================================
  // 7. HIGH-ALTITUDE MINIMALIST ARCHITECTURAL CLOUDS
  // =========================================================================
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
    flatShading: true,
  });
  const clouds: Array<{ mesh: THREE.Group; speed: number; radius: number; angle: number; y: number }> = [];
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(26 + rng() * 26, 0),
        cloudMat
      );
      puff.position.set((p - 1.2) * 28, (rng() - 0.5) * 10, (rng() - 0.5) * 18);
      puff.scale.set(1.5, 0.52, 1.0);
      c.add(puff);
    }
    const radius = 580 + rng() * 1450;
    const angle = (i / 16) * Math.PI * 2 + rng() * 0.4;
    const y = 390 + rng() * 130;
    c.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    cloudGroup.add(c);
    clouds.push({ mesh: c, speed: 0.004 + rng() * 0.004, radius, angle, y });
  }
  group.add(cloudGroup);

  // =========================================================================
  // DYNAMIC UPDATE
  // =========================================================================
  let nightFactor = 0;

  return {
    group,

    setNightFactor(nf: number) {
      nightFactor = Math.max(0, Math.min(1, nf));
      for (const entry of nightGlowMaterials) {
        entry.mat.emissiveIntensity =
          entry.dayIntensity + (entry.nightIntensity - entry.dayIntensity) * nightFactor;
      }
      // Clouds dissolve cleanly at night so the starry Texas sky stays crisp
      const cloudAlpha = Math.max(0, 0.7 * (1 - nightFactor * 1.45));
      cloudMat.opacity = cloudAlpha;
      cloudGroup.visible = cloudAlpha > 0.01;
      // Traffic light dots pop warmly at dusk/night and stay subtle in daylight
      trafficMat.color.setScalar(0.55 + nightFactor * 1.15);
    },

    update(elapsedSec: number, deltaSec: number) {
      // Animate Omni Dallas Hotel's subtle LED facade ribbons
      const omniBase = 0.14 + nightFactor * 1.55;
      for (let i = 0; i < omniRibbonMats.length; i++) {
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 1.5 - i * 0.85);
        omniRibbonMats[i].emissive.setHSL(0.56 + 0.08 * wave, 0.82, 0.56);
        omniRibbonMats[i].emissiveIntensity = omniBase * (0.65 + 0.45 * wave);
      }

      // Advance miniature freeway traffic along I-35E and I-30
      for (let i = 0; i < trafficAgents.length; i++) {
        const a = trafficAgents[i];
        a.progress = (a.progress + a.speed * deltaSec) % 1;
        const span = 2200;
        const posAlong = (a.progress - 0.5) * span;

        if (a.lane === 'i35n' || a.lane === 'i35s') {
          const z = a.lane === 'i35n' ? -posAlong : posAlong;
          const x = -135 + z * 0.08 + (a.lane === 'i35n' ? 5.5 : -5.5) + a.offset * 0.25;
          dummy.position.set(x, 2.2, z);
          dummy.rotation.set(0, 0.08, 0);
        } else {
          const x = a.lane === 'i30e' ? posAlong : -posAlong;
          const z = 225 + x * 0.05 + (a.lane === 'i30e' ? 5.5 : -5.5) + a.offset * 0.25;
          dummy.position.set(x, 3.6, z);
          dummy.rotation.set(0, Math.PI / 2 - 0.05, 0);
        }
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trafficMesh.setMatrixAt(i, dummy.matrix);
      }
      trafficMesh.instanceMatrix.needsUpdate = true;

      // Gently drift high-altitude clouds
      for (const c of clouds) {
        c.angle += c.speed * deltaSec;
        c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
        c.mesh.rotation.y = -c.angle;
      }
    },
  };
}
