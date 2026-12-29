import * as THREE from 'three';
import {
  bearingToCardinal,
  computeBearingDegrees,
  formatDistance,
  type Landmark,
} from '../data/landmarks';
import type { LedShowId } from '../scene/ledShows';
import type { TimeOfDay } from '../scene/world';
import {
  GUIDED_CHAPTERS,
  type CameraController,
  type ExteriorPreset,
  type TelemetrySnapshot,
  type TourMode,
} from '../tour/cameraController';
import { GEODECK_PHYSICS, isSegmentOccludedByCircle } from '../tour/walkPhysics';

interface HudOptions {
  landmarks: readonly Landmark[];
  camera: THREE.PerspectiveCamera;
  controller: CameraController;
  onTimeOfDayChange: (mode: TimeOfDay) => void;
  onLedShowChange: (show: LedShowId) => void;
}

export interface HudController {
  syncModeUI: (mode: TourMode) => void;
  syncTimeOfDayUI: (mode: TimeOfDay) => void;
  syncLedShowUI: (show: LedShowId) => void;
  showLandmarkCard: (landmark: Landmark | null) => void;
  syncGuidedUI: (active: boolean, chapterIndex: number) => void;
  updateFrame: (telemetry: TelemetrySnapshot) => void;
}

export function createHud(options: HudOptions): HudController {
  const { landmarks, camera, controller, onTimeOfDayChange, onLedShowChange } = options;

  // Query DOM elements
  const telemetryMode = document.getElementById('telemetry-mode')!;
  const telemetryAlt = document.getElementById('telemetry-alt')!;
  const telemetryHdg = document.getElementById('telemetry-hdg')!;

  const todButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tod]'));
  const ledSelect = document.getElementById('led-show-select') as HTMLSelectElement;

  const modeExteriorBtn = document.getElementById('mode-exterior') as HTMLButtonElement;
  const modeElevatorBtn = document.getElementById('mode-elevator') as HTMLButtonElement;
  const modeGeodeckBtn = document.getElementById('mode-geodeck') as HTMLButtonElement;
  const modeGuidedBtn = document.getElementById('mode-guided') as HTMLButtonElement;

  const exteriorSubbar = document.getElementById('exterior-subbar')!;
  const geodeckSubbar = document.getElementById('geodeck-subbar')!;
  const presetButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-preset]'));
  const compassButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-bearing]'));

  const walkLeftBtn = document.getElementById('btn-walk-left')!;
  const walkRightBtn = document.getElementById('btn-walk-right')!;
  const telescopeBtn = document.getElementById('btn-telescope')!;
  const zoomBadge = document.getElementById('zoom-badge')!;
  const togglePinsBtn = document.getElementById('btn-toggle-pins')!;
  const togglePadBtn = document.getElementById('btn-toggle-pad')!;
  const rideDownBtn = document.getElementById('btn-ride-down')!;

  const doorPrompt = document.getElementById('door-prompt')!;
  const doorPromptLabel = document.getElementById('door-prompt-label')!;
  const touchJoystick = document.getElementById('touch-joystick')!;
  const joystickKnob = document.getElementById('joystick-knob')!;

  const elevatorBanner = document.getElementById('elevator-banner')!;
  const elevatorTitle = document.getElementById('elevator-title')!;
  const elevatorAltReadout = document.getElementById('elevator-alt-readout')!;
  const elevatorProgressBar = document.getElementById('elevator-progress-bar')!;
  const elevatorSkipBtn = document.getElementById('btn-elevator-skip')!;

  const guidedBanner = document.getElementById('guided-banner')!;
  const guidedStepLabel = document.getElementById('guided-step-label')!;
  const guidedTitle = document.getElementById('guided-title')!;
  const guidedCaption = document.getElementById('guided-caption')!;
  const guidedPrevBtn = document.getElementById('btn-guided-prev')!;
  const guidedNextBtn = document.getElementById('btn-guided-next')!;
  const guidedCloseBtn = document.getElementById('btn-guided-close')!;

  const landmarkCard = document.getElementById('landmark-card')!;
  const landmarkCategory = document.getElementById('landmark-category')!;
  const landmarkName = document.getElementById('landmark-name')!;
  const landmarkSubtitle = document.getElementById('landmark-subtitle')!;
  const landmarkHeight = document.getElementById('landmark-height')!;
  const landmarkDistance = document.getElementById('landmark-distance')!;
  const landmarkYear = document.getElementById('landmark-year')!;
  const landmarkDesc = document.getElementById('landmark-desc')!;
  const landmarkCloseBtn = document.getElementById('btn-landmark-close')!;
  const landmarkTelescopeBtn = document.getElementById('btn-landmark-telescope')!;
  const landmarkResetZoomBtn = document.getElementById('btn-landmark-reset-zoom')!;

  const telescopeReticle = document.getElementById('telescope-reticle')!;
  const reticleZoomLabel = document.getElementById('reticle-zoom-label')!;

  const pinsLayer = document.getElementById('landmark-pins-layer')!;
  const viewportEl = document.getElementById('app-viewport');
  const hudTop = document.querySelector<HTMLElement>('.hud-top');
  const hudBottom = document.querySelector<HTMLElement>('.hud-bottom');

  // State
  let pinsVisible = true;
  let selectedLandmark: Landmark | null = null;
  let currentMode: TourMode = 'exterior';
  // Show virtual joystick automatically on touch/narrow screens, or when user toggles Pad
  let padEnabled =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 760;

  // Build projected 3D landmark pin DOM elements
  const pinElements = new Map<string, HTMLButtonElement>();
  for (const lm of landmarks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'landmark-pin';
    btn.id = `pin-${lm.id}`;
    btn.innerHTML = `<span class="pin-dot"></span><span>${lm.name}</span><span class="pin-dist mono">${formatDistance(lm.x, lm.z)}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      controller.focusLandmark(lm, true);
    });
    pinsLayer.appendChild(btn);
    pinElements.set(lm.id, btn);
  }

  // --- Wire UI Event Listeners ---
  for (const btn of todButtons) {
    btn.addEventListener('click', () => {
      const tod = btn.dataset.tod as TimeOfDay;
      onTimeOfDayChange(tod);
    });
  }

  ledSelect.addEventListener('change', () => {
    onLedShowChange(ledSelect.value as LedShowId);
  });

  modeExteriorBtn.addEventListener('click', () => controller.enterExterior('full'));
  modeElevatorBtn.addEventListener('click', () => controller.startElevatorRide('up'));
  modeGeodeckBtn.addEventListener('click', () => controller.enterGeoDeck());
  modeGuidedBtn.addEventListener('click', () => {
    if (modeGuidedBtn.classList.contains('active')) {
      controller.stopGuidedTour();
    } else {
      controller.startGuidedTour();
    }
  });

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset as ExteriorPreset;
      for (const b of presetButtons) b.classList.toggle('active', b === btn);
      controller.enterExterior(preset);
    });
  }

  for (const btn of compassButtons) {
    btn.addEventListener('click', () => {
      const deg = Number(btn.dataset.bearing);
      controller.setGeoDeckBearing(deg);
    });
  }

  walkLeftBtn.addEventListener('click', () => controller.stepAroundDeck(-Math.PI / 6));
  walkRightBtn.addEventListener('click', () => controller.stepAroundDeck(Math.PI / 6));
  telescopeBtn.addEventListener('click', () => controller.toggleTelescope());
  rideDownBtn.addEventListener('click', () => controller.startElevatorRide('down'));

  togglePinsBtn.addEventListener('click', () => {
    pinsVisible = !pinsVisible;
    togglePinsBtn.classList.toggle('active', pinsVisible);
  });

  const syncPadVisibility = () => {
    const show = padEnabled && (currentMode === 'geodeck' || currentMode === 'elevator');
    touchJoystick.classList.toggle('hidden', !show);
    togglePadBtn.classList.toggle('active', padEnabled);
  };

  togglePadBtn.addEventListener('click', () => {
    padEnabled = !padEnabled;
    if (!padEnabled) controller.setVirtualMoveInput(0, 0);
    syncPadVisibility();
  });

  doorPrompt.addEventListener('click', (e) => {
    e.stopPropagation();
    controller.toggleDoor();
  });

  // Multi-touch safe virtual analog joystick
  let joyPointerId: number | null = null;
  let joyOriginX = 0;
  let joyOriginY = 0;
  const maxJoyRadius = 32;

  const resetJoystick = () => {
    joyPointerId = null;
    joystickKnob.style.transform = 'translate3d(0, 0, 0)';
    controller.setVirtualMoveInput(0, 0);
  };

  touchJoystick.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    const rect = touchJoystick.getBoundingClientRect();
    joyOriginX = rect.left + rect.width / 2;
    joyOriginY = rect.top + rect.height / 2 - 6;
    touchJoystick.setPointerCapture(e.pointerId);
    const dx = e.clientX - joyOriginX;
    const dy = e.clientY - joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxJoyRadius);
    const nx = dist > 0 ? (dx / dist) * clamped : 0;
    const ny = dist > 0 ? (dy / dist) * clamped : 0;
    joystickKnob.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
    controller.setVirtualMoveInput(-ny / maxJoyRadius, nx / maxJoyRadius);
  });

  touchJoystick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    const dx = e.clientX - joyOriginX;
    const dy = e.clientY - joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxJoyRadius);
    const nx = dist > 0 ? (dx / dist) * clamped : 0;
    const ny = dist > 0 ? (dy / dist) * clamped : 0;
    joystickKnob.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
    controller.setVirtualMoveInput(-ny / maxJoyRadius, nx / maxJoyRadius);
  });

  const endJoy = (e: PointerEvent) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    if (touchJoystick.hasPointerCapture(e.pointerId)) {
      touchJoystick.releasePointerCapture(e.pointerId);
    }
    resetJoystick();
  };
  touchJoystick.addEventListener('pointerup', endJoy);
  touchJoystick.addEventListener('pointercancel', endJoy);

  elevatorSkipBtn.addEventListener('click', () => controller.enterGeoDeck());

  guidedPrevBtn.addEventListener('click', () => controller.prevGuidedChapter());
  guidedNextBtn.addEventListener('click', () => controller.nextGuidedChapter());
  guidedCloseBtn.addEventListener('click', () => controller.stopGuidedTour());

  landmarkCloseBtn.addEventListener('click', () => showLandmarkCard(null));
  landmarkTelescopeBtn.addEventListener('click', () => {
    if (selectedLandmark) {
      controller.focusLandmark(selectedLandmark, true);
    }
  });
  landmarkResetZoomBtn.addEventListener('click', () => controller.setZoom(1.0));

  // Helpers
  const showLandmarkCard = (lm: Landmark | null) => {
    selectedLandmark = lm;
    for (const [id, el] of pinElements) {
      el.classList.toggle('selected', lm !== null && id === lm.id);
    }

    if (!lm) {
      landmarkCard.classList.add('hidden');
      return;
    }

    const bearing = computeBearingDegrees(lm.x, lm.z);
    landmarkCategory.textContent = lm.category.toUpperCase();
    landmarkName.textContent = lm.name;
    landmarkSubtitle.textContent = lm.subtitle;
    landmarkHeight.textContent = lm.heightLabel;
    landmarkDistance.textContent = `${formatDistance(lm.x, lm.z)} · ${bearingToCardinal(bearing)}`;
    landmarkYear.textContent = lm.yearBuilt;
    landmarkDesc.textContent = lm.description;
    landmarkCard.classList.remove('hidden');
  };

  const syncModeUI = (mode: TourMode) => {
    currentMode = mode;
    modeExteriorBtn.classList.toggle('active', mode === 'exterior');
    modeElevatorBtn.classList.toggle('active', mode === 'elevator');
    modeGeodeckBtn.classList.toggle('active', mode === 'geodeck');

    exteriorSubbar.classList.toggle('hidden', mode !== 'exterior');
    geodeckSubbar.classList.toggle('hidden', mode !== 'geodeck');
    elevatorBanner.classList.toggle('hidden', mode !== 'elevator');

    if (mode !== 'geodeck') {
      telescopeReticle.classList.remove('visible');
      doorPrompt.classList.add('hidden');
    }
    resetJoystick();
    syncPadVisibility();
  };

  const syncTimeOfDayUI = (mode: TimeOfDay) => {
    for (const btn of todButtons) {
      btn.classList.toggle('active', btn.dataset.tod === mode);
    }
  };

  const syncLedShowUI = (show: LedShowId) => {
    ledSelect.value = show;
  };

  const syncGuidedUI = (active: boolean, chapterIndex: number) => {
    modeGuidedBtn.classList.toggle('active', active);
    guidedBanner.classList.toggle('hidden', !active);
    if (active) {
      const ch = GUIDED_CHAPTERS[chapterIndex];
      guidedStepLabel.textContent = `CHAPTER ${chapterIndex + 1} / ${GUIDED_CHAPTERS.length}`;
      guidedTitle.textContent = ch.title;
      guidedCaption.textContent = ch.caption;
      guidedNextBtn.textContent =
        chapterIndex + 1 === GUIDED_CHAPTERS.length ? 'Restart Tour' : 'Next Stop';
    }
  };

  // Scratch vectors for 3D->2D pin projection
  const worldPos = new THREE.Vector3();
  const camToTarget = new THREE.Vector3();
  const camDir = new THREE.Vector3();

  const updateFrame = (telemetry: TelemetrySnapshot) => {
    // Telemetry readouts
    telemetryMode.textContent =
      telemetry.zone === 'exterior'
        ? 'EXTERIOR'
        : telemetry.zone === 'elevator'
          ? 'ELEVATOR'
          : telemetry.zone === 'outdoor'
            ? 'GEO-DECK · OUT'
            : 'GEO-DECK · IN';
    telemetryAlt.textContent = `${telemetry.altitudeFeet} FT`;
    const degRounded = Math.round(telemetry.bearingDegrees)
      .toString()
      .padStart(3, '0');
    telemetryHdg.textContent = `${degRounded}° ${bearingToCardinal(telemetry.bearingDegrees)}`;

    // Elevator progress bar (driven by true eased altitude so telemetry and bar stay 100% synced)
    if (telemetry.mode === 'elevator') {
      elevatorTitle.textContent =
        telemetry.elevatorDirection === 'up'
          ? 'Ascending Northeast Glass Shaft'
          : 'Descending to Reunion Plaza';
      const displayAlt = Math.max(0, Math.min(470, telemetry.altitudeFeet));
      elevatorAltReadout.textContent = `${displayAlt} FT / 470 FT`;
      elevatorProgressBar.style.width = `${Math.round((displayAlt / 470) * 100)}%`;
    }

    // Proximity glass door prompt
    if (telemetry.mode === 'geodeck' && telemetry.nearDoor) {
      doorPromptLabel.textContent = telemetry.doorOpen
        ? 'Tap door to close'
        : 'Tap door to open';
      doorPrompt.classList.remove('hidden');
    } else {
      doorPrompt.classList.add('hidden');
    }

    // GeO-Deck compass highlight & telescope reticle
    if (telemetry.mode === 'geodeck') {
      zoomBadge.textContent = `${telemetry.zoomLevel.toFixed(1)}×`;
      telescopeBtn.classList.toggle('active', telemetry.zoomLevel > 1.35);

      const showReticle = telemetry.zoomLevel > 1.45;
      telescopeReticle.classList.toggle('visible', showReticle);
      if (showReticle) {
        reticleZoomLabel.textContent = `${telemetry.zoomLevel.toFixed(1)}× OPTIC`;
      }

      // Highlight nearest compass button
      let closestBtn: HTMLButtonElement | null = null;
      let closestDiff = Infinity;
      for (const btn of compassButtons) {
        const b = Number(btn.dataset.bearing);
        let diff = Math.abs(telemetry.bearingDegrees - b);
        if (diff > 180) diff = 360 - diff;
        if (diff < closestDiff) {
          closestDiff = diff;
          closestBtn = btn;
        }
      }
      for (const btn of compassButtons) {
        btn.classList.toggle('active', btn === closestBtn && closestDiff < 28);
      }
    }

    // Project 3D landmarks into screen-space pins (shown on GeO-Deck)
    const shouldRenderPins = pinsVisible && currentMode === 'geodeck';
    const vw = viewportEl?.clientWidth || window.innerWidth;
    const vh = viewportEl?.clientHeight || window.innerHeight;
    const topBound = hudTop ? hudTop.getBoundingClientRect().bottom + 12 : 92;
    const bottomBound = hudBottom ? hudBottom.getBoundingClientRect().top - 8 : vh - 125;
    camera.getWorldDirection(camDir);

    for (const lm of landmarks) {
      const el = pinElements.get(lm.id)!;
      if (!shouldRenderPins) {
        el.style.display = 'none';
        continue;
      }

      // Hide pins occluded by the solid central GeO-Deck core cylinder
      if (
        isSegmentOccludedByCircle(
          camera.position.x,
          camera.position.z,
          lm.x,
          lm.z,
          GEODECK_PHYSICS.coreRadius
        )
      ) {
        el.style.display = 'none';
        continue;
      }

      worldPos.set(lm.x, lm.pinHeightMeters, lm.z);
      camToTarget.subVectors(worldPos, camera.position).normalize();

      // Cull landmarks behind the camera or far outside horizontal view cone
      if (camDir.dot(camToTarget) < 0.25) {
        el.style.display = 'none';
        continue;
      }

      worldPos.project(camera);
      if (worldPos.z < -1 || worldPos.z > 1) {
        el.style.display = 'none';
        continue;
      }

      const sx = (worldPos.x * 0.5 + 0.5) * vw;
      const sy = (-worldPos.y * 0.5 + 0.5) * vh;

      // Avoid overlapping top/bottom HUD chrome on any viewport size
      if (sx < 40 || sx > vw - 40 || sy < topBound || sy > bottomBound) {
        el.style.display = 'none';
        continue;
      }

      el.style.display = 'inline-flex';
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  };

  syncModeUI('exterior');

  return {
    syncModeUI,
    syncTimeOfDayUI,
    syncLedShowUI,
    showLandmarkCard,
    syncGuidedUI,
    updateFrame,
  };
}
