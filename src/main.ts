import './styles.css';
import { LANDMARKS } from './data/landmarks';
import { createDallasCity } from './scene/dallasCity';
import type { LedShowId } from './scene/ledShows';
import { createReunionTower } from './scene/reunionTower';
import { createWorld, type TimeOfDay } from './scene/world';
import { CameraController } from './tour/cameraController';
import { createHud } from './ui/hud';

function bootstrap(): void {
  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Could not locate #scene-canvas element');
  }

  const world = createWorld(canvas);
  const tower = createReunionTower();
  const city = createDallasCity();

  world.scene.add(tower.group);
  world.scene.add(city.group);

  let hud: ReturnType<typeof createHud> | null = null;

  const setTimeOfDay = (mode: TimeOfDay) => {
    world.setTimeOfDay(mode);
    hud?.syncTimeOfDayUI(mode);
  };

  const setLedShow = (show: LedShowId) => {
    tower.setLedShow(show);
    hud?.syncLedShowUI(show);
  };

  const controller = new CameraController(world.camera, canvas, tower, LANDMARKS, {
    onModeChange: (mode) => hud?.syncModeUI(mode),
    onRequestTimeOfDay: setTimeOfDay,
    onRequestLedShow: setLedShow,
    onSelectLandmark: (lm) => hud?.showLandmarkCard(lm),
    onGuidedStateChange: (active, idx) => hud?.syncGuidedUI(active, idx),
  });

  hud = createHud({
    landmarks: LANDMARKS,
    camera: world.camera,
    controller,
    onTimeOfDayChange: setTimeOfDay,
    onLedShowChange: setLedShow,
  });

  // Initialize cleanly to Day with Classic 1978 Gold LEDs
  world.setTimeOfDay('day', true);
  tower.setLedShow('classic-gold');

  // Responsive viewport resize
  const handleResize = () => {
    world.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', handleResize);

  // Main animation loop
  let prevTime = performance.now();
  let elapsedSec = 0;

  const tick = (now: number) => {
    const deltaSec = Math.min((now - prevTime) / 1000, 0.1);
    prevTime = now;
    elapsedSec += deltaSec;

    world.update(deltaSec);
    const nightFactor = world.getNightFactor();
    tower.setNightFactor(nightFactor);
    city.setNightFactor(nightFactor);

    tower.update(elapsedSec, deltaSec);
    city.update(elapsedSec, deltaSec);

    const telemetry = controller.update(deltaSec);
    world.render();
    hud?.updateFrame(telemetry);

    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}

bootstrap();
