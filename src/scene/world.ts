import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type TimeOfDay = 'day' | 'sunset' | 'night';

interface AtmospherePreset {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  skyBottom: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunPos: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  nightFactor: number;
  starsOpacity: number;
}

const PRESETS: Record<TimeOfDay, AtmospherePreset> = {
  day: {
    skyTop: new THREE.Color(0x5288c4),
    skyHorizon: new THREE.Color(0xdbe8f2),
    skyBottom: new THREE.Color(0xd5cfc4),
    fogColor: new THREE.Color(0xd7e3ec),
    fogDensity: 0.00028,
    sunPos: new THREE.Vector3(340, 480, 260),
    sunColor: new THREE.Color(0xfff5e4),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color(0xc8e0ff),
    hemiGround: new THREE.Color(0xb8ab98),
    hemiIntensity: 1.05,
    exposure: 1.05,
    bloomStrength: 0.06,
    bloomThreshold: 0.96,
    nightFactor: 0.0,
    starsOpacity: 0.0,
  },
  sunset: {
    skyTop: new THREE.Color(0x1f2d56),
    skyHorizon: new THREE.Color(0xe88855),
    skyBottom: new THREE.Color(0x5b444c),
    fogColor: new THREE.Color(0xc97b5d),
    fogDensity: 0.00036,
    sunPos: new THREE.Vector3(-560, 125, -180),
    sunColor: new THREE.Color(0xff9a52),
    sunIntensity: 2.05,
    hemiSky: new THREE.Color(0xffb485),
    hemiGround: new THREE.Color(0x3a3245),
    hemiIntensity: 0.78,
    exposure: 1.02,
    bloomStrength: 0.36,
    bloomThreshold: 0.85,
    nightFactor: 0.52,
    starsOpacity: 0.25,
  },
  night: {
    skyTop: new THREE.Color(0x050914),
    skyHorizon: new THREE.Color(0x142038),
    skyBottom: new THREE.Color(0x090d18),
    fogColor: new THREE.Color(0x0d1629),
    fogDensity: 0.00038,
    sunPos: new THREE.Vector3(-240, 360, -280),
    sunColor: new THREE.Color(0x7ca2e0),
    sunIntensity: 0.58,
    hemiSky: new THREE.Color(0x2d4370),
    hemiGround: new THREE.Color(0x131722),
    hemiIntensity: 0.52,
    exposure: 1.08,
    bloomStrength: 0.64,
    bloomThreshold: 0.78,
    nightFactor: 1.0,
    starsOpacity: 0.92,
  },
};

export interface WorldContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  setTimeOfDay: (mode: TimeOfDay, immediate?: boolean) => void;
  getTimeOfDay: () => TimeOfDay;
  getNightFactor: () => number;
  resize: (width: number, height: number) => void;
  update: (deltaSec: number) => void;
  render: () => void;
}

export function createWorld(canvas: HTMLCanvasElement): WorldContext {
  const scene = new THREE.Scene();

  const width = canvas.clientWidth || window.innerWidth;
  const height = canvas.clientHeight || window.innerHeight;

  const camera = new THREE.PerspectiveCamera(50, width / height, 0.4, 9000);
  camera.position.set(165, 130, 195);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = PRESETS.day.exposure;

  // Exponential distance fog for atmospheric depth across the Texas horizon
  const fog = new THREE.FogExp2(PRESETS.day.fogColor.getHex(), PRESETS.day.fogDensity);
  scene.fog = fog;

  // --- Lights ---
  const hemiLight = new THREE.HemisphereLight(
    PRESETS.day.hemiSky,
    PRESETS.day.hemiGround,
    PRESETS.day.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(PRESETS.day.sunColor, PRESETS.day.sunIntensity);
  sunLight.position.copy(PRESETS.day.sunPos);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 2200;
  const shadowExtent = 780;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Subtle cool rim fill light so dark architectural facets retain silhouette readability
  const fillLight = new THREE.DirectionalLight(0x9ab8e0, 0.32);
  fillLight.position.set(-280, 180, -320);
  scene.add(fillLight);

  // --- Custom Procedural Sky Gradient Dome ---
  const skyUniforms = {
    uTopColor: { value: PRESETS.day.skyTop.clone() },
    uHorizonColor: { value: PRESETS.day.skyHorizon.clone() },
    uBottomColor: { value: PRESETS.day.skyBottom.clone() },
    uSunDir: { value: PRESETS.day.sunPos.clone().normalize() },
    uSunGlowColor: { value: new THREE.Color(0xffdfa8) },
    uSunGlowStrength: { value: 0.35 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          col = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.55));
        } else {
          col = mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.45));
        }
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunGlowColor * pow(sunAmt, 24.0) * uSunGlowStrength;
        col += uSunGlowColor * pow(sunAmt, 160.0) * (uSunGlowStrength * 1.4);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(5800, 32, 20), skyMat);
  scene.add(skyDome);

  // --- Subtle Night Starfield ---
  const starCount = 650;
  const starPositions = new Float32Array(starCount * 3);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.12 + rand() * 0.88); // Upper hemisphere above horizon
    const r = 4800;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi);
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6f0ff,
    size: 14,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeom, starMat);
  scene.add(stars);

  // --- Post-Processing Bloom Pipeline ---
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    PRESETS.day.bloomStrength,
    0.55,
    PRESETS.day.bloomThreshold
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // --- Smooth Time-of-Day Interpolation State ---
  let activeMode: TimeOfDay = 'day';
  let currentNightFactor = 0.0;
  const currentSunPos = PRESETS.day.sunPos.clone();

  const applyImmediate = (mode: TimeOfDay) => {
    const p = PRESETS[mode];
    skyUniforms.uTopColor.value.copy(p.skyTop);
    skyUniforms.uHorizonColor.value.copy(p.skyHorizon);
    skyUniforms.uBottomColor.value.copy(p.skyBottom);
    currentSunPos.copy(p.sunPos);
    skyUniforms.uSunDir.value.copy(currentSunPos).normalize();
    skyUniforms.uSunGlowStrength.value = mode === 'sunset' ? 0.72 : mode === 'day' ? 0.35 : 0.08;
    skyUniforms.uSunGlowColor.value.copy(p.sunColor);

    fog.color.copy(p.fogColor);
    fog.density = p.fogDensity;

    sunLight.position.copy(currentSunPos);
    sunLight.color.copy(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    hemiLight.color.copy(p.hemiSky);
    hemiLight.groundColor.copy(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    renderer.toneMappingExposure = p.exposure;
    bloomPass.strength = p.bloomStrength;
    bloomPass.threshold = p.bloomThreshold;
    starMat.opacity = p.starsOpacity;
    currentNightFactor = p.nightFactor;
  };

  return {
    scene,
    camera,
    renderer,

    setTimeOfDay(mode: TimeOfDay, immediate = false) {
      activeMode = mode;
      if (immediate) {
        applyImmediate(mode);
      }
    },

    getTimeOfDay() {
      return activeMode;
    },

    getNightFactor() {
      return currentNightFactor;
    },

    resize(w: number, h: number) {
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
    },

    update(deltaSec: number) {
      const p = PRESETS[activeMode];
      const alpha = 1 - Math.exp(-deltaSec * 3.4);

      skyUniforms.uTopColor.value.lerp(p.skyTop, alpha);
      skyUniforms.uHorizonColor.value.lerp(p.skyHorizon, alpha);
      skyUniforms.uBottomColor.value.lerp(p.skyBottom, alpha);
      currentSunPos.lerp(p.sunPos, alpha);
      skyUniforms.uSunDir.value.copy(currentSunPos).normalize();
      skyUniforms.uSunGlowColor.value.lerp(p.sunColor, alpha);
      const targetGlow = activeMode === 'sunset' ? 0.72 : activeMode === 'day' ? 0.35 : 0.08;
      skyUniforms.uSunGlowStrength.value += (targetGlow - skyUniforms.uSunGlowStrength.value) * alpha;

      fog.color.lerp(p.fogColor, alpha);
      fog.density += (p.fogDensity - fog.density) * alpha;

      sunLight.position.copy(currentSunPos);
      sunLight.color.lerp(p.sunColor, alpha);
      sunLight.intensity += (p.sunIntensity - sunLight.intensity) * alpha;

      hemiLight.color.lerp(p.hemiSky, alpha);
      hemiLight.groundColor.lerp(p.hemiGround, alpha);
      hemiLight.intensity += (p.hemiIntensity - hemiLight.intensity) * alpha;

      renderer.toneMappingExposure += (p.exposure - renderer.toneMappingExposure) * alpha;
      bloomPass.strength += (p.bloomStrength - bloomPass.strength) * alpha;
      bloomPass.threshold += (p.bloomThreshold - bloomPass.threshold) * alpha;
      starMat.opacity += (p.starsOpacity - starMat.opacity) * alpha;
      currentNightFactor += (p.nightFactor - currentNightFactor) * alpha;
    },

    render() {
      composer.render();
    },
  };
}
