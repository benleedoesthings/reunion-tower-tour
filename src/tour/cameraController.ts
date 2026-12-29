import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Landmark } from '../data/landmarks';
import { METERS_TO_FEET } from '../data/landmarks';
import { TOWER_SPECS, type ReunionTowerRig } from '../scene/reunionTower';
import type { TimeOfDay } from '../scene/world';
import type { LedShowId } from '../scene/ledShows';
import {
  DEFAULT_FOV,
  GEODECK_MAX_PITCH,
  GEODECK_MIN_PITCH,
  MAX_ZOOM,
  MIN_ZOOM,
  applyGeoDeckDragDelta,
  clamp,
  computeGeoDeckPosition,
  computeLookAnglesToTarget,
  computeOptimalDeckAngle,
  easeInOutCubic,
  elevatorProgressToAltitudeY,
  shortestAngleDelta,
  yawToBearingDegrees,
  zoomLevelToFov,
} from './cameraMath';
import {
  GEODECK_PHYSICS,
  computeGeoDeckEyeY,
  computeRelativeMoveDelta,
  resolveElevatorMovement,
  resolveGeoDeckMovement,
} from './walkPhysics';

export type TourMode = 'exterior' | 'elevator' | 'geodeck';
export type TourZone = 'exterior' | 'elevator' | 'indoor' | 'outdoor';
export type ExteriorPreset = 'full' | 'ball' | 'skyline';

export interface GuidedChapter {
  id: string;
  title: string;
  caption: string;
  mode: TourMode;
  exteriorPreset?: ExteriorPreset;
  landmarkId?: string;
  timeOfDay?: TimeOfDay;
  ledShow?: LedShowId;
}

export const GUIDED_CHAPTERS: readonly GuidedChapter[] = [
  {
    id: 'welcome',
    title: 'Welcome to "The Ball"',
    caption:
      'Completed in 1978, Reunion Tower rises 561 feet above Dallas. Four concrete shafts support a three-story geodesic sphere wrapped in 259 programmable LEDs.',
    mode: 'exterior',
    exteriorPreset: 'full',
    timeOfDay: 'day',
    ledShow: 'classic-gold',
  },
  {
    id: 'ascent',
    title: 'The Black Glass-Slit Elevator',
    caption:
      'Walk around inside the enclosed black cabin with WASD and peek through the protruding glass window slit as Downtown Dallas rises outside.',
    mode: 'elevator',
    timeOfDay: 'night',
  },
  {
    id: 'skyline',
    title: 'Downtown Skyline Overlook',
    caption:
      'From the open-air GeO-Deck outer ring, Bank of America Plaza (921 ft), Renaissance Tower, and Fountain Place frame the northeast skyline.',
    mode: 'geodeck',
    landmarkId: 'bank-of-america',
    timeOfDay: 'sunset',
    ledShow: 'texas-sunset',
  },
  {
    id: 'west-vista',
    title: 'Trinity River & Calatrava’s Arch',
    caption:
      'Walk west around the deck to reveal Dealey Plaza below and the sweeping white parabolic arch of the Margaret Hunt Hill Bridge.',
    mode: 'geodeck',
    landmarkId: 'margaret-hunt-hill',
    timeOfDay: 'sunset',
    ledShow: 'texas-sunset',
  },
  {
    id: 'night-show',
    title: 'Dallas After Dark · 259 LEDs',
    caption:
      'At night, Reunion Tower’s 259 LED fixtures come alive across the skyline alongside Bank of America Plaza’s green glow and the Omni Hotel.',
    mode: 'exterior',
    exteriorPreset: 'ball',
    timeOfDay: 'night',
    ledShow: 'aurora',
  },
];

export interface TelemetrySnapshot {
  mode: TourMode;
  zone: TourZone;
  altitudeFeet: number;
  bearingDegrees: number;
  zoomLevel: number;
  elevatorProgress: number;
  elevatorDirection: 'up' | 'down';
  nearDoor: boolean;
  doorOpen: boolean;
  isGuidedActive: boolean;
  guidedChapterIndex: number;
}

interface CameraControllerCallbacks {
  onModeChange: (mode: TourMode) => void;
  onRequestTimeOfDay: (mode: TimeOfDay) => void;
  onRequestLedShow: (show: LedShowId) => void;
  onSelectLandmark: (landmark: Landmark | null) => void;
  onGuidedStateChange: (active: boolean, chapterIndex: number) => void;
}

export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly tower: ReunionTowerRig;
  private readonly landmarks: readonly Landmark[];
  private readonly callbacks: CameraControllerCallbacks;
  private readonly orbit: OrbitControls;

  private mode: TourMode = 'exterior';

  // Exterior camera preset lerp state
  private extTransitionActive = false;
  private extTransitionT = 0;
  private extStartPos = new THREE.Vector3();
  private extEndPos = new THREE.Vector3();
  private extStartTarget = new THREE.Vector3();
  private extEndTarget = new THREE.Vector3();

  // Elevator open-world state (cabin-local XZ + world-relative look angles)
  private elevatorProgress = 0;
  private elevatorDirection: 'up' | 'down' = 'up';
  private elevatorDurationSec = 10.5;
  private elevatorRunning = false;
  private elevatorLocalX = -0.25;
  private elevatorLocalZ = 0;
  private elevatorYaw = 0;
  private targetElevatorYaw = 0;
  private elevatorPitch = -0.02;
  private targetElevatorPitch = -0.02;

  // GeO-Deck open-world state (free 2D coordinates across Indoor & Outer concentric rings)
  private playerX = 0;
  private playerZ = 0;
  private targetPlayerX: number | null = null;
  private targetPlayerZ: number | null = null;
  private yaw = Math.PI / 4; // Compass yaw: 0 = N (-Z), PI/2 = E (+X)
  private targetYaw = Math.PI / 4;
  private pitch = -0.05;
  private targetPitch = -0.05;
  private zoom = 1.0;
  private targetZoom = 1.0;

  // Drag, pinch-zoom, tap-to-open-door & virtual joystick input state
  private activePointers = new Map<
    number,
    { x: number; y: number; startX: number; startY: number; startTime: number }
  >();
  private lastPinchDist: number | null = null;
  private keysHeld = new Set<string>();
  private virtualForward = 0;
  private virtualStrafe = 0;

  // Guided Tour state
  private guidedActive = false;
  private guidedChapterIdx = 0;

  // Reusable scratch objects
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpDoorPos = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly camDirScratch = new THREE.Vector3();

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    tower: ReunionTowerRig,
    landmarks: readonly Landmark[],
    callbacks: CameraControllerCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.tower = tower;
    this.landmarks = landmarks;
    this.callbacks = callbacks;

    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.065;
    this.orbit.minDistance = 42;
    this.orbit.maxDistance = 820;
    this.orbit.minPolarAngle = 0.08;
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.03;
    this.orbit.target.set(22, 92, -16);
    this.camera.position.set(-158, 126, 188);
    this.orbit.addEventListener('start', () => {
      this.extTransitionActive = false;
    });
    this.orbit.update();

    // Default GeO-Deck spawn inside the carpeted Indoor Disk facing the neon sign & glass door
    const spawnAng = TOWER_SPECS.geodeckDoorAngle - 0.34;
    this.playerX = Math.cos(spawnAng) * 9.8;
    this.playerZ = Math.sin(spawnAng) * 9.8;

    this.bindInputs();
  }

  private getPinchDistance(): number | null {
    if (this.activePointers.size < 2) return null;
    const pts = Array.from(this.activePointers.values());
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  private tryTapInteractDoor(clientX: number, clientY: number): void {
    if (this.mode !== 'geodeck') return;
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.tower.getDoorInteractables(), false);
    if (hits.length > 0 && hits[0].distance <= GEODECK_PHYSICS.doorRayMaxDistance) {
      this.tower.toggleDoor();
    }
  }

  private bindInputs(): void {
    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'geodeck' && this.mode !== 'elevator') return;
      this.activePointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
      });
      this.domElement.setPointerCapture(e.pointerId);
      if (this.mode === 'geodeck' && this.activePointers.size === 2) {
        this.lastPinchDist = this.getPinchDistance();
      }
    });

    this.domElement.addEventListener('pointermove', (e) => {
      if (this.mode !== 'geodeck' && this.mode !== 'elevator') return;
      const prev = this.activePointers.get(e.pointerId);
      if (!prev) return;

      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this.mode === 'geodeck') {
        if (this.activePointers.size === 1) {
          const next = applyGeoDeckDragDelta(this.targetYaw, this.targetPitch, dx, dy, this.zoom);
          this.targetYaw = next.yaw;
          this.targetPitch = next.pitch;
        } else if (this.activePointers.size === 2) {
          const newDist = this.getPinchDistance();
          if (newDist !== null && this.lastPinchDist !== null && this.lastPinchDist > 0) {
            this.setZoom(this.targetZoom * (newDist / this.lastPinchDist));
          }
          this.lastPinchDist = newDist;
        }
      } else if (this.mode === 'elevator' && this.activePointers.size === 1) {
        const next = applyGeoDeckDragDelta(
          this.targetElevatorYaw,
          this.targetElevatorPitch,
          dx,
          dy,
          1.0
        );
        this.targetElevatorYaw = next.yaw;
        this.targetElevatorPitch = next.pitch;
      }
    });

    const releasePointer = (e: PointerEvent) => {
      const entry = this.activePointers.get(e.pointerId);
      if (!entry) return;
      const wasSingleTap =
        this.activePointers.size === 1 &&
        Math.hypot(e.clientX - entry.startX, e.clientY - entry.startY) < 10 &&
        performance.now() - entry.startTime < 350;

      this.activePointers.delete(e.pointerId);
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
      this.lastPinchDist = null;

      if (wasSingleTap) {
        this.tryTapInteractDoor(e.clientX, e.clientY);
      }
    };
    this.domElement.addEventListener('pointerup', releasePointer);
    this.domElement.addEventListener('pointercancel', releasePointer);

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'geodeck') return;
        e.preventDefault();
        const delta = -Math.sign(e.deltaY) * 0.32;
        this.setZoom(this.targetZoom + delta);
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      this.keysHeld.add(e.code);
      if (e.key === '1') this.enterExterior('full');
      if (e.key === '2') this.startElevatorRide('up');
      if (e.key === '3') this.enterGeoDeck();
      if ((e.key === 'e' || e.key === 'E') && this.mode === 'geodeck' && this.isNearDoor()) {
        this.tower.toggleDoor();
      }
      if (e.key === 'Escape' && this.guidedActive) this.stopGuidedTour();
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.code);
    });
  }

  public getMode(): TourMode {
    return this.mode;
  }

  public setVirtualMoveInput(forward: number, strafe: number): void {
    this.virtualForward = clamp(forward, -1, 1);
    this.virtualStrafe = clamp(strafe, -1, 1);
  }

  public toggleDoor(): boolean {
    return this.tower.toggleDoor();
  }

  private isNearDoor(): boolean {
    this.tower.getDoorWorldPosition(this.tmpDoorPos);
    const dist = Math.hypot(this.playerX - this.tmpDoorPos.x, this.playerZ - this.tmpDoorPos.z);
    return dist <= GEODECK_PHYSICS.doorInteractRadius;
  }

  private clearActiveInputs(): void {
    this.activePointers.clear();
    this.lastPinchDist = null;
    this.virtualForward = 0;
    this.virtualStrafe = 0;
  }

  public enterExterior(preset: ExteriorPreset = 'full', fromGuided = false): void {
    if (!fromGuided && this.guidedActive) this.stopGuidedTour();
    const prevMode = this.mode;
    this.mode = 'exterior';
    this.orbit.enabled = true;
    this.elevatorRunning = false;
    this.tower.setInteriorLightsActive(false);
    this.clearActiveInputs();
    this.targetZoom = 1.0;
    this.callbacks.onSelectLandmark(null);

    this.extStartPos.copy(this.camera.position);
    this.extStartTarget.copy(this.orbit.target);

    if (preset === 'full') {
      this.extEndPos.set(-158, 126, 188);
      this.extEndTarget.set(22, 92, -16);
    } else if (preset === 'ball') {
      this.extEndPos.set(-54, 166, 54);
      this.extEndTarget.set(0, TOWER_SPECS.sphereCenterY, 0);
    } else {
      this.extEndPos.set(-220, 145, 250);
      this.extEndTarget.set(110, 105, -70);
    }

    this.extTransitionT = 0;
    this.extTransitionActive = true;

    if (prevMode !== 'exterior') {
      this.callbacks.onModeChange('exterior');
    }
  }

  public startElevatorRide(direction: 'up' | 'down' = 'up', fromGuided = false): void {
    if (!fromGuided && this.guidedActive) this.stopGuidedTour();
    this.mode = 'elevator';
    this.orbit.enabled = false;
    this.extTransitionActive = false;
    this.tower.setInteriorLightsActive(false);
    this.clearActiveInputs();
    this.targetZoom = 1.0;

    this.elevatorDirection = direction;
    this.elevatorProgress = direction === 'up' ? 0 : 1;
    this.elevatorRunning = true;

    // Start near the center of the black cabin facing the protruding NE window slit
    this.elevatorLocalX = -0.35;
    this.elevatorLocalZ = 0;
    const baseYaw = this.tower.getHeroElevatorBaseYaw();
    this.elevatorYaw = baseYaw;
    this.targetElevatorYaw = baseYaw;
    this.elevatorPitch = -0.02;
    this.targetElevatorPitch = -0.02;

    const initialY = elevatorProgressToAltitudeY(
      this.elevatorProgress,
      TOWER_SPECS.elevatorMinY,
      TOWER_SPECS.elevatorMaxY
    );
    this.tower.setHeroElevatorY(initialY);
    this.callbacks.onSelectLandmark(null);
    this.callbacks.onModeChange('elevator');
  }

  public enterGeoDeck(initialBearingDeg?: number, fromGuided = false): void {
    if (!fromGuided && this.guidedActive) this.stopGuidedTour();
    this.mode = 'geodeck';
    this.orbit.enabled = false;
    this.extTransitionActive = false;
    this.elevatorRunning = false;
    this.tower.setInteriorLightsActive(true);
    this.clearActiveInputs();
    this.tower.setHeroElevatorY(TOWER_SPECS.elevatorMaxY);
    this.targetPlayerX = null;
    this.targetPlayerZ = null;
    this.targetZoom = 1.0;

    if (initialBearingDeg !== undefined) {
      const yawRad = (initialBearingDeg * Math.PI) / 180;
      const deckAng = yawRad - Math.PI / 2;
      this.playerX = Math.cos(deckAng) * 9.8;
      this.playerZ = Math.sin(deckAng) * 9.8;
      this.yaw = yawRad;
      this.targetYaw = yawRad;
      this.pitch = -0.04;
      this.targetPitch = -0.04;
    } else {
      // Spawn inside the carpeted Indoor Disk looking directly at the glass door,
      // "Dallas Texas / Y'ALL!" neon sign, Halo consoles, and skyline view
      const spawnAng = TOWER_SPECS.geodeckDoorAngle - 0.36;
      this.playerX = Math.cos(spawnAng) * 9.5;
      this.playerZ = Math.sin(spawnAng) * 9.5;
      const doorX = Math.cos(TOWER_SPECS.geodeckDoorAngle) * TOWER_SPECS.geodeckGlassRadius;
      const doorZ = Math.sin(TOWER_SPECS.geodeckDoorAngle) * TOWER_SPECS.geodeckGlassRadius;
      const look = computeLookAnglesToTarget(
        { x: this.playerX, y: GEODECK_PHYSICS.indoorEyeY, z: this.playerZ },
        { x: doorX, y: TOWER_SPECS.geodeckFloorY + 1.5, z: doorZ }
      );
      this.yaw = look.yaw;
      this.targetYaw = look.yaw;
      this.pitch = -0.02;
      this.targetPitch = -0.02;
    }

    this.callbacks.onModeChange('geodeck');
  }

  public setGeoDeckBearing(bearingDegrees: number): void {
    if (this.mode !== 'geodeck') {
      this.enterGeoDeck(bearingDegrees);
      return;
    }
    const targetYawRad = (bearingDegrees * Math.PI) / 180;
    const deckAng = targetYawRad - Math.PI / 2;
    const currentR = Math.hypot(this.playerX, this.playerZ);
    // Keep the player in whichever concentric ring (Indoor or Outer) they are currently exploring
    const targetR = currentR > TOWER_SPECS.geodeckGlassRadius ? TOWER_SPECS.geodeckWalkRadius : 10.6;
    this.targetPlayerX = Math.cos(deckAng) * targetR;
    this.targetPlayerZ = Math.sin(deckAng) * targetR;
    this.targetYaw = this.yaw + shortestAngleDelta(this.yaw, targetYawRad);
    this.targetPitch = currentR > TOWER_SPECS.geodeckGlassRadius ? -0.1 : -0.04;
  }

  public stepAroundDeck(deltaRadians: number): void {
    if (this.mode !== 'geodeck') return;
    const currentAng = Math.atan2(this.playerZ, this.playerX);
    const currentR = Math.hypot(this.playerX, this.playerZ);
    const nextAng = currentAng + deltaRadians;
    this.targetPlayerX = Math.cos(nextAng) * currentR;
    this.targetPlayerZ = Math.sin(nextAng) * currentR;
    this.targetYaw += deltaRadians;
  }

  public setZoom(zoomLevel: number): void {
    this.targetZoom = clamp(zoomLevel, MIN_ZOOM, MAX_ZOOM);
  }

  public toggleTelescope(): void {
    if (this.mode !== 'geodeck') {
      this.enterGeoDeck();
    }
    this.setZoom(this.targetZoom > 1.6 ? 1.0 : 2.8);
  }

  public focusLandmark(landmark: Landmark, withZoom = true, fromGuided = false): void {
    if (!fromGuided && this.guidedActive) this.stopGuidedTour();
    if (this.mode !== 'geodeck') {
      this.mode = 'geodeck';
      this.orbit.enabled = false;
      this.extTransitionActive = false;
      this.elevatorRunning = false;
      this.tower.setInteriorLightsActive(true);
      this.tower.setHeroElevatorY(TOWER_SPECS.elevatorMaxY);
      this.callbacks.onModeChange('geodeck');
    }

    const optDeckAng = computeOptimalDeckAngle(landmark.x, landmark.z);
    const targetPos = computeGeoDeckPosition(
      optDeckAng,
      TOWER_SPECS.geodeckWalkRadius,
      GEODECK_PHYSICS.outdoorEyeY
    );
    const { yaw, pitch } = computeLookAnglesToTarget(targetPos, {
      x: landmark.x,
      y: landmark.pinHeightMeters,
      z: landmark.z,
    });

    // Smoothly step onto the Outer Disk facing the chosen landmark
    this.targetPlayerX = targetPos.x;
    this.targetPlayerZ = targetPos.z;
    this.targetYaw = this.yaw + shortestAngleDelta(this.yaw, yaw);
    this.targetPitch = pitch;
    this.targetZoom = withZoom ? clamp(landmark.recommendedZoom, MIN_ZOOM, MAX_ZOOM) : 1.0;

    this.callbacks.onSelectLandmark(landmark);
  }

  // --- Guided Tour ---
  public startGuidedTour(): void {
    this.guidedActive = true;
    this.goToGuidedChapter(0);
  }

  public stopGuidedTour(): void {
    if (!this.guidedActive) return;
    this.guidedActive = false;
    this.callbacks.onGuidedStateChange(false, this.guidedChapterIdx);
  }

  public nextGuidedChapter(): void {
    if (!this.guidedActive) {
      this.startGuidedTour();
      return;
    }
    const next = (this.guidedChapterIdx + 1) % GUIDED_CHAPTERS.length;
    this.goToGuidedChapter(next);
  }

  public prevGuidedChapter(): void {
    if (!this.guidedActive) return;
    const prev = (this.guidedChapterIdx - 1 + GUIDED_CHAPTERS.length) % GUIDED_CHAPTERS.length;
    this.goToGuidedChapter(prev);
  }

  private goToGuidedChapter(idx: number): void {
    this.guidedChapterIdx = idx;
    const ch = GUIDED_CHAPTERS[idx];

    if (ch.timeOfDay) this.callbacks.onRequestTimeOfDay(ch.timeOfDay);
    if (ch.ledShow) this.callbacks.onRequestLedShow(ch.ledShow);

    if (ch.mode === 'exterior') {
      this.callbacks.onSelectLandmark(null);
      this.enterExterior(ch.exteriorPreset ?? 'full', true);
    } else if (ch.mode === 'elevator') {
      this.startElevatorRide('up', true);
    } else if (ch.mode === 'geodeck') {
      const lm = ch.landmarkId ? this.landmarks.find((l) => l.id === ch.landmarkId) : undefined;
      if (lm) {
        this.focusLandmark(lm, true, true);
      } else {
        this.enterGeoDeck(undefined, true);
      }
    }

    this.callbacks.onGuidedStateChange(true, idx);
  }

  private readMoveAndLookInputs(): {
    fwdInput: number;
    strInput: number;
    yawInput: number;
    pitchInput: number;
  } {
    let fwdInput = this.virtualForward;
    let strInput = this.virtualStrafe;
    if (this.keysHeld.has('KeyW')) fwdInput += 1;
    if (this.keysHeld.has('KeyS')) fwdInput -= 1;
    if (this.keysHeld.has('KeyD')) strInput += 1;
    if (this.keysHeld.has('KeyA')) strInput -= 1;

    let yawInput = 0;
    let pitchInput = 0;
    if (this.keysHeld.has('ArrowRight')) yawInput += 1;
    if (this.keysHeld.has('ArrowLeft')) yawInput -= 1;
    if (this.keysHeld.has('ArrowUp')) pitchInput += 1;
    if (this.keysHeld.has('ArrowDown')) pitchInput -= 1;

    return { fwdInput, strInput, yawInput, pitchInput };
  }

  public update(deltaSec: number): TelemetrySnapshot {
    const dt = Math.min(deltaSec, 0.1);
    const { fwdInput, strInput, yawInput, pitchInput } = this.readMoveAndLookInputs();

    // Smooth camera FOV transitions
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-dt * 8));
    const desiredFov = this.mode === 'geodeck' ? zoomLevelToFov(this.zoom) : DEFAULT_FOV;
    if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
      this.camera.fov += (desiredFov - this.camera.fov) * (1 - Math.exp(-dt * 9));
      this.camera.updateProjectionMatrix();
    }

    if (this.mode === 'exterior') {
      if (this.extTransitionActive) {
        this.extTransitionT = Math.min(1, this.extTransitionT + dt * 1.15);
        const e = easeInOutCubic(this.extTransitionT);
        this.camera.position.lerpVectors(this.extStartPos, this.extEndPos, e);
        this.orbit.target.lerpVectors(this.extStartTarget, this.extEndTarget, e);
        if (this.extTransitionT >= 1) {
          this.extTransitionActive = false;
        }
      }
      if (this.guidedActive && !this.extTransitionActive) {
        const offset = this.camera.position.clone().sub(this.orbit.target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * 0.18);
        this.camera.position.copy(this.orbit.target).add(offset);
      }
      this.orbit.update();
    } else if (this.mode === 'elevator') {
      if (this.elevatorRunning) {
        const dirSign = this.elevatorDirection === 'up' ? 1 : -1;
        this.elevatorProgress = clamp(
          this.elevatorProgress + (dirSign * dt) / this.elevatorDurationSec,
          0,
          1
        );
        const y = elevatorProgressToAltitudeY(
          this.elevatorProgress,
          TOWER_SPECS.elevatorMinY,
          TOWER_SPECS.elevatorMaxY
        );
        this.tower.setHeroElevatorY(y);

        if (this.elevatorDirection === 'up' && this.elevatorProgress >= 1) {
          this.elevatorRunning = false;
          this.enterGeoDeck(undefined, this.guidedActive);
        } else if (this.elevatorDirection === 'down' && this.elevatorProgress <= 0) {
          this.elevatorRunning = false;
          this.enterExterior('full', this.guidedActive);
        }
      }

      // Arrow keys rotate 360 deg inside the black elevator box
      const lookSpeed = 1.65;
      if (yawInput !== 0) this.targetElevatorYaw += yawInput * lookSpeed * dt;
      if (pitchInput !== 0) {
        this.targetElevatorPitch = clamp(
          this.targetElevatorPitch + pitchInput * lookSpeed * 0.72 * dt,
          GEODECK_MIN_PITCH,
          GEODECK_MAX_PITCH
        );
      }

      const smooth = 1 - Math.exp(-dt * 10);
      this.elevatorYaw += shortestAngleDelta(this.elevatorYaw, this.targetElevatorYaw) * smooth;
      this.elevatorPitch += (this.targetElevatorPitch - this.elevatorPitch) * smooth;

      // WASD / virtual joystick moves inside the black cabin + protruding glass slit alcove
      if (Math.abs(fwdInput) > 0.01 || Math.abs(strInput) > 0.01) {
        const worldDelta = computeRelativeMoveDelta(this.elevatorYaw, fwdInput, strInput, 1.9, dt);
        // Transform world displacement into cabin-local (local +X along heroElevatorAngle)
        const ang = TOWER_SPECS.heroElevatorAngle;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const localDx = worldDelta.x * cosA + worldDelta.z * sinA;
        const localDz = -worldDelta.x * sinA + worldDelta.z * cosA;
        const resolved = resolveElevatorMovement(
          this.elevatorLocalX,
          this.elevatorLocalZ,
          localDx,
          localDz
        );
        this.elevatorLocalX = resolved.x;
        this.elevatorLocalZ = resolved.z;
      }

      this.tower.getHeroElevatorWorldPosition(
        this.elevatorLocalX,
        this.elevatorLocalZ,
        this.tmpPos
      );
      this.camera.position.copy(this.tmpPos);

      const cosP = Math.cos(this.elevatorPitch);
      this.tmpLook.set(
        this.tmpPos.x + Math.sin(this.elevatorYaw) * cosP * 100,
        this.tmpPos.y + Math.sin(this.elevatorPitch) * 100,
        this.tmpPos.z - Math.cos(this.elevatorYaw) * cosP * 100
      );
      this.camera.lookAt(this.tmpLook);
    } else if (this.mode === 'geodeck') {
      // Arrow keys rotate camera smoothly
      const lookSpeed = 1.6 / Math.sqrt(this.zoom);
      if (yawInput !== 0) this.targetYaw += yawInput * lookSpeed * dt;
      if (pitchInput !== 0) {
        this.targetPitch = clamp(
          this.targetPitch + pitchInput * lookSpeed * 0.72 * dt,
          GEODECK_MIN_PITCH,
          GEODECK_MAX_PITCH
        );
      }

      // WASD / virtual joystick cancels any pending shortcut glide and walks freely
      const hasWalkInput = Math.abs(fwdInput) > 0.01 || Math.abs(strInput) > 0.01;
      if (hasWalkInput) {
        this.targetPlayerX = null;
        this.targetPlayerZ = null;
        const walkSpeed = 5.4 / Math.sqrt(Math.max(1, this.zoom * 0.7));
        const delta = computeRelativeMoveDelta(this.yaw, fwdInput, strInput, walkSpeed, dt);
        const resolved = resolveGeoDeckMovement(
          this.playerX,
          this.playerZ,
          delta.x,
          delta.z,
          TOWER_SPECS.geodeckDoorAngle,
          this.tower.getDoorOpenRatio()
        );
        this.playerX = resolved.x;
        this.playerZ = resolved.z;
      } else if (this.targetPlayerX !== null && this.targetPlayerZ !== null) {
        const lerpAlpha = 1 - Math.exp(-dt * 6.5);
        this.playerX += (this.targetPlayerX - this.playerX) * lerpAlpha;
        this.playerZ += (this.targetPlayerZ - this.playerZ) * lerpAlpha;
        if (Math.hypot(this.targetPlayerX - this.playerX, this.targetPlayerZ - this.playerZ) < 0.04) {
          this.playerX = this.targetPlayerX;
          this.playerZ = this.targetPlayerZ;
          this.targetPlayerX = null;
          this.targetPlayerZ = null;
        }
      }

      const smooth = 1 - Math.exp(-dt * 9.5);
      this.yaw += shortestAngleDelta(this.yaw, this.targetYaw) * smooth;
      this.pitch += (this.targetPitch - this.pitch) * smooth;

      const r = Math.hypot(this.playerX, this.playerZ);
      const eyeY = computeGeoDeckEyeY(r);
      this.camera.position.set(this.playerX, eyeY, this.playerZ);

      const cosP = Math.cos(this.pitch);
      this.tmpLook.set(
        this.playerX + Math.sin(this.yaw) * cosP * 100,
        eyeY + Math.sin(this.pitch) * 100,
        this.playerZ - Math.cos(this.yaw) * cosP * 100
      );
      this.camera.lookAt(this.tmpLook);
    }

    // Compute live telemetry readout
    this.camera.getWorldDirection(this.camDirScratch);
    const liveBearing = yawToBearingDegrees(Math.atan2(this.camDirScratch.x, -this.camDirScratch.z));
    const altitudeFeet = Math.max(0, Math.round(this.camera.position.y * METERS_TO_FEET));

    let zone: TourZone = 'exterior';
    if (this.mode === 'elevator') {
      zone = 'elevator';
    } else if (this.mode === 'geodeck') {
      const playerR = Math.hypot(this.playerX, this.playerZ);
      zone = playerR > TOWER_SPECS.geodeckGlassRadius ? 'outdoor' : 'indoor';
    }

    return {
      mode: this.mode,
      zone,
      altitudeFeet,
      bearingDegrees: liveBearing,
      zoomLevel: this.zoom,
      elevatorProgress: this.elevatorProgress,
      elevatorDirection: this.elevatorDirection,
      nearDoor: this.mode === 'geodeck' && this.isNearDoor(),
      doorOpen: this.tower.isDoorOpen(),
      isGuidedActive: this.guidedActive,
      guidedChapterIndex: this.guidedChapterIdx,
    };
  }
}
