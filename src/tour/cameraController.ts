import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  yawToDeckAngle,
  zoomLevelToFov,
} from './cameraMath';

export type TourMode = 'exterior' | 'elevator' | 'geodeck';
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
  durationSec: number;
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
    durationSec: 8,
  },
  {
    id: 'ascent',
    title: 'The Glass Elevator Ascent',
    caption:
      'Step inside the northeast exterior glass shaft as we glide 470 feet up toward the GeO-Deck with Downtown Dallas rising outside.',
    mode: 'elevator',
    timeOfDay: 'day',
    durationSec: 9.5,
  },
  {
    id: 'skyline',
    title: 'Downtown Skyline Overlook',
    caption:
      'From the open-air 360° GeO-Deck, Bank of America Plaza (921 ft), Renaissance Tower, and Fountain Place frame the northeast skyline.',
    mode: 'geodeck',
    landmarkId: 'bank-of-america',
    timeOfDay: 'sunset',
    ledShow: 'texas-sunset',
    durationSec: 9,
  },
  {
    id: 'west-vista',
    title: 'Trinity River & Calatrava’s Arch',
    caption:
      'Circling west around the deck reveals Dealey Plaza below and the sweeping white parabolic arch of the Margaret Hunt Hill Bridge.',
    mode: 'geodeck',
    landmarkId: 'margaret-hunt-hill',
    timeOfDay: 'sunset',
    ledShow: 'texas-sunset',
    durationSec: 9,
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
    durationSec: 10,
  },
];

export interface TelemetrySnapshot {
  mode: TourMode;
  altitudeFeet: number;
  bearingDegrees: number;
  zoomLevel: number;
  elevatorProgress: number;
  elevatorDirection: 'up' | 'down';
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

  // Elevator state
  private elevatorProgress = 0;
  private elevatorDirection: 'up' | 'down' = 'up';
  private elevatorDurationSec = 8.2;
  private elevatorRunning = false;
  private elevatorYawOffset = 0;
  private targetElevatorYawOffset = 0;
  private elevatorPitchOffset = 0;
  private targetElevatorPitchOffset = 0;

  // GeO-Deck state (standing on circular open-air ring at 470 ft)
  private deckAngle = -Math.PI / 4; // Initial position facing NE Downtown skyline
  private targetDeckAngle = -Math.PI / 4;
  private yaw = Math.PI / 4; // Compass yaw: 0 = N, PI/4 = NE, PI/2 = E
  private targetYaw = Math.PI / 4;
  private pitch = -0.06;
  private targetPitch = -0.06;
  private zoom = 1.0;
  private targetZoom = 1.0;

  // Drag, pinch-zoom & keyboard interaction state on GeO-Deck and Elevator
  private activePointers = new Map<number, { x: number; y: number }>();
  private lastPinchDist: number | null = null;
  private keysHeld = new Set<string>();

  // Guided Tour state
  private guidedActive = false;
  private guidedChapterIdx = 0;
  private guidedElapsed = 0;

  // Reusable scratch vectors
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();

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

    this.bindInputs();
  }

  private getPinchDistance(): number | null {
    if (this.activePointers.size < 2) return null;
    const pts = Array.from(this.activePointers.values());
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  private bindInputs(): void {
    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'geodeck' && this.mode !== 'elevator') return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
          // Keep standing position smoothly on the outward-facing side of the GeO-Deck ring
          this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
        } else if (this.activePointers.size === 2) {
          const newDist = this.getPinchDistance();
          if (newDist !== null && this.lastPinchDist !== null && this.lastPinchDist > 0) {
            this.setZoom(this.targetZoom * (newDist / this.lastPinchDist));
          }
          this.lastPinchDist = newDist;
        }
      } else if (this.mode === 'elevator' && this.activePointers.size === 1) {
        const next = applyGeoDeckDragDelta(
          this.targetElevatorYawOffset,
          this.targetElevatorPitchOffset,
          dx,
          dy,
          1.0
        );
        this.targetElevatorYawOffset = clamp(next.yaw, -Math.PI * 0.34, Math.PI * 0.34);
        this.targetElevatorPitchOffset = clamp(next.pitch, GEODECK_MIN_PITCH, GEODECK_MAX_PITCH);
      }
    });

    const releasePointer = (e: PointerEvent) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.delete(e.pointerId);
      if (this.domElement.hasPointerCapture(e.pointerId)) {
        this.domElement.releasePointerCapture(e.pointerId);
      }
      this.lastPinchDist = null;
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
      if (e.key === 'Escape' && this.guidedActive) this.stopGuidedTour();
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.code);
    });
  }

  public getMode(): TourMode {
    return this.mode;
  }

  public enterExterior(preset: ExteriorPreset = 'full', fromGuided = false): void {
    if (!fromGuided && this.guidedActive) this.stopGuidedTour();
    const prevMode = this.mode;
    this.mode = 'exterior';
    this.orbit.enabled = true;
    this.elevatorRunning = false;
    this.activePointers.clear();
    this.lastPinchDist = null;
    this.targetZoom = 1.0;

    this.extStartPos.copy(this.camera.position);
    this.extStartTarget.copy(this.orbit.target);

    if (preset === 'full') {
      this.extEndPos.set(-158, 126, 188);
      this.extEndTarget.set(22, 92, -16);
    } else if (preset === 'ball') {
      this.extEndPos.set(-54, 166, 54);
      this.extEndTarget.set(0, TOWER_SPECS.sphereCenterY, 0);
    } else {
      // Wide Dallas skyline silhouette framing Reunion Tower in foreground + Downtown behind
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
    this.activePointers.clear();
    this.lastPinchDist = null;
    this.targetZoom = 1.0;

    this.elevatorDirection = direction;
    this.elevatorProgress = direction === 'up' ? 0 : 1;
    this.elevatorRunning = true;
    this.elevatorYawOffset = 0;
    this.targetElevatorYawOffset = 0;
    this.elevatorPitchOffset = 0;
    this.targetElevatorPitchOffset = 0;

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
    this.activePointers.clear();
    this.lastPinchDist = null;
    this.tower.setHeroElevatorY(TOWER_SPECS.elevatorMaxY);

    if (initialBearingDeg !== undefined) {
      const yawRad = (initialBearingDeg * Math.PI) / 180;
      this.targetYaw = yawRad;
      this.yaw = yawRad;
      this.targetDeckAngle = yawToDeckAngle(yawRad);
      this.deckAngle = this.targetDeckAngle;
      this.targetPitch = -0.1;
      this.pitch = -0.1;
    } else {
      // Default facing NE directly over the Downtown Dallas skyline
      this.targetYaw = 0.88; // ~50° NE
      this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
      this.targetPitch = -0.09;
    }

    this.callbacks.onModeChange('geodeck');
  }

  public setGeoDeckBearing(bearingDegrees: number): void {
    if (this.mode !== 'geodeck') {
      this.enterGeoDeck(bearingDegrees);
      return;
    }
    const targetYawRad = (bearingDegrees * Math.PI) / 180;
    this.targetYaw = this.yaw + shortestAngleDelta(this.yaw, targetYawRad);
    this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
    // Gently level pitch downward over the cityscape so low-lying landmarks (rivers, bridges, plazas) stay framed
    this.targetPitch = -0.12;
  }

  public stepAroundDeck(deltaRadians: number): void {
    if (this.mode !== 'geodeck') return;
    this.targetYaw += deltaRadians;
    this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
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
      this.tower.setHeroElevatorY(TOWER_SPECS.elevatorMaxY);
      this.callbacks.onModeChange('geodeck');
    }

    const optDeckAng = computeOptimalDeckAngle(landmark.x, landmark.z);
    const camPos = computeGeoDeckPosition(
      optDeckAng,
      TOWER_SPECS.geodeckWalkRadius,
      TOWER_SPECS.geodeckEyeY
    );
    const { yaw, pitch } = computeLookAnglesToTarget(camPos, {
      x: landmark.x,
      y: landmark.pinHeightMeters,
      z: landmark.z,
    });

    this.targetYaw = this.yaw + shortestAngleDelta(this.yaw, yaw);
    this.targetDeckAngle =
      this.deckAngle + shortestAngleDelta(this.deckAngle, optDeckAng);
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
    this.guidedElapsed = 0;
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

  public update(deltaSec: number): TelemetrySnapshot {
    const dt = Math.min(deltaSec, 0.1);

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
        // Gentle architectural turntable rotation during guided exterior chapters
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
          // Smoothly step out onto the 470 ft GeO-Deck facing the Downtown skyline
          this.enterGeoDeck(50, this.guidedActive);
        } else if (this.elevatorDirection === 'down' && this.elevatorProgress <= 0) {
          this.elevatorRunning = false;
          this.enterExterior('full', this.guidedActive);
        }
      }

      this.tower.getHeroElevatorCameraPose(this.tmpPos, this.tmpLook);
      this.camera.position.copy(this.tmpPos);

      const smooth = 1 - Math.exp(-dt * 8.5);
      this.elevatorYawOffset += (this.targetElevatorYawOffset - this.elevatorYawOffset) * smooth;
      this.elevatorPitchOffset +=
        (this.targetElevatorPitchOffset - this.elevatorPitchOffset) * smooth;

      const baseAngles = computeLookAnglesToTarget(this.tmpPos, this.tmpLook);
      const elevYaw = baseAngles.yaw + this.elevatorYawOffset;
      const elevPitch = clamp(
        baseAngles.pitch + this.elevatorPitchOffset,
        GEODECK_MIN_PITCH,
        GEODECK_MAX_PITCH
      );
      const cosP = Math.cos(elevPitch);
      this.tmpLook.set(
        this.tmpPos.x + Math.sin(elevYaw) * cosP * 100,
        this.tmpPos.y + Math.sin(elevPitch) * 100,
        this.tmpPos.z - Math.cos(elevYaw) * cosP * 100
      );
      this.camera.lookAt(this.tmpLook);
    } else if (this.mode === 'geodeck') {
      // Keyboard circular walking & pitch control
      const walkSpeed = 0.65 / Math.sqrt(this.zoom);
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
        this.targetYaw -= walkSpeed * dt;
        this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
      }
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
        this.targetYaw += walkSpeed * dt;
        this.targetDeckAngle = yawToDeckAngle(this.targetYaw);
      }
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
        this.targetPitch = clamp(
          this.targetPitch + walkSpeed * 0.65 * dt,
          GEODECK_MIN_PITCH,
          GEODECK_MAX_PITCH
        );
      }
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
        this.targetPitch = clamp(
          this.targetPitch - walkSpeed * 0.65 * dt,
          GEODECK_MIN_PITCH,
          GEODECK_MAX_PITCH
        );
      }

      const smooth = 1 - Math.exp(-dt * 8.5);
      this.yaw += shortestAngleDelta(this.yaw, this.targetYaw) * smooth;
      this.deckAngle += shortestAngleDelta(this.deckAngle, this.targetDeckAngle) * smooth;
      this.pitch += (this.targetPitch - this.pitch) * smooth;

      const stand = computeGeoDeckPosition(
        this.deckAngle,
        TOWER_SPECS.geodeckWalkRadius,
        TOWER_SPECS.geodeckEyeY
      );
      this.camera.position.set(stand.x, stand.y, stand.z);

      const cosP = Math.cos(this.pitch);
      const lookDirX = Math.sin(this.yaw) * cosP;
      const lookDirY = Math.sin(this.pitch);
      const lookDirZ = -Math.cos(this.yaw) * cosP;

      this.tmpLook.set(
        stand.x + lookDirX * 100,
        stand.y + lookDirY * 100,
        stand.z + lookDirZ * 100
      );
      this.camera.lookAt(this.tmpLook);
    }

    // Advance guided tour timer
    if (this.guidedActive) {
      const ch = GUIDED_CHAPTERS[this.guidedChapterIdx];
      this.guidedElapsed += dt;
      if (this.guidedElapsed >= ch.durationSec) {
        if (this.guidedChapterIdx + 1 < GUIDED_CHAPTERS.length) {
          this.goToGuidedChapter(this.guidedChapterIdx + 1);
        } else {
          this.stopGuidedTour();
        }
      }
    }

    // Compute live telemetry readout
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    const liveBearing = yawToBearingDegrees(Math.atan2(camDir.x, -camDir.z));
    const altitudeFeet = Math.max(0, Math.round(this.camera.position.y * METERS_TO_FEET));

    return {
      mode: this.mode,
      altitudeFeet,
      bearingDegrees: liveBearing,
      zoomLevel: this.zoom,
      elevatorProgress: this.elevatorProgress,
      elevatorDirection: this.elevatorDirection,
      isGuidedActive: this.guidedActive,
      guidedChapterIndex: this.guidedChapterIdx,
    };
  }
}
