import * as THREE from 'three';
import type { Vec3 } from './geodesic';

export type LedShowId =
  | 'classic-gold'
  | 'texas-sunset'
  | 'lone-star'
  | 'dallas-blue'
  | 'aurora';

export interface LedShowPreset {
  id: LedShowId;
  label: string;
  description: string;
}

export const LED_SHOWS: readonly LedShowPreset[] = [
  {
    id: 'classic-gold',
    label: 'Classic 1978 Gold',
    description: 'Warm golden incandescent shimmer honoring Reunion Tower’s 1978 debut.',
  },
  {
    id: 'texas-sunset',
    label: 'Texas Sunset',
    description: 'Sweeping vertical bands of coral, amber, and twilight rose.',
  },
  {
    id: 'lone-star',
    label: 'Lone Star Pulse',
    description: 'Expanding Texas red, white, and blue rings pulsing pole to pole.',
  },
  {
    id: 'dallas-blue',
    label: 'Dallas Spiral',
    description: 'Rotating royal blue, ice cyan, and silver helical ribbons.',
  },
  {
    id: 'aurora',
    label: 'Skyline Aurora',
    description: 'Fluid emerald, teal, and gold waves echoing the Dallas night skyline.',
  },
];

const tmpColorA = new THREE.Color();
const tmpColorB = new THREE.Color();
const tmpColorC = new THREE.Color();

/**
 * Evaluates a color for a single geodesic LED node given its unit sphere normal,
 * node index, elapsed time in seconds, brightness scalar, and selected show preset.
 */
export function evaluateLedColor(
  showId: LedShowId,
  normal: Vec3,
  index: number,
  timeSec: number,
  intensity: number,
  outColor: THREE.Color
): THREE.Color {
  const azimuth = Math.atan2(normal.z, normal.x); // [-PI, PI]
  const elevation = normal.y; // [-1, 1]

  switch (showId) {
    case 'classic-gold': {
      const shimmer = 0.8 + 0.2 * Math.sin(timeSec * 2.2 + index * 1.37 + azimuth * 2.0);
      tmpColorA.setRGB(1.0, 0.78, 0.34);
      tmpColorB.setRGB(1.0, 0.93, 0.72);
      outColor.copy(tmpColorA).lerp(tmpColorB, shimmer * 0.55);
      outColor.multiplyScalar(intensity * (0.85 + 0.35 * shimmer));
      return outColor;
    }

    case 'texas-sunset': {
      const wave = 0.5 + 0.5 * Math.sin(elevation * 3.1 - timeSec * 1.45 + Math.sin(azimuth * 2) * 0.35);
      tmpColorA.setRGB(1.0, 0.32, 0.38); // coral-crimson
      tmpColorB.setRGB(1.0, 0.68, 0.22); // amber-gold
      tmpColorC.setRGB(0.95, 0.28, 0.62); // dusk rose
      if (wave < 0.5) {
        outColor.copy(tmpColorC).lerp(tmpColorA, wave * 2);
      } else {
        outColor.copy(tmpColorA).lerp(tmpColorB, (wave - 0.5) * 2);
      }
      outColor.multiplyScalar(intensity * 1.15);
      return outColor;
    }

    case 'lone-star': {
      const phase = ((elevation * 1.6 - timeSec * 0.9) % 3 + 3) % 3;
      tmpColorA.setRGB(0.96, 0.2, 0.24); // red
      tmpColorB.setRGB(0.98, 0.98, 1.0); // white
      tmpColorC.setRGB(0.14, 0.44, 0.98); // blue
      if (phase < 1) {
        outColor.copy(tmpColorA).lerp(tmpColorB, smoothPulse(phase));
      } else if (phase < 2) {
        outColor.copy(tmpColorB).lerp(tmpColorC, smoothPulse(phase - 1));
      } else {
        outColor.copy(tmpColorC).lerp(tmpColorA, smoothPulse(phase - 2));
      }
      const sparkle = 0.88 + 0.12 * Math.sin(timeSec * 4.5 + index * 2.1);
      outColor.multiplyScalar(intensity * 1.18 * sparkle);
      return outColor;
    }

    case 'dallas-blue': {
      const spiral = 0.5 + 0.5 * Math.sin(azimuth * 3.0 + elevation * 4.5 - timeSec * 2.1);
      tmpColorA.setRGB(0.08, 0.34, 0.96); // royal blue
      tmpColorB.setRGB(0.32, 0.82, 1.0); // ice cyan
      tmpColorC.setRGB(0.94, 0.96, 1.0); // silver white
      if (spiral < 0.65) {
        outColor.copy(tmpColorA).lerp(tmpColorB, spiral / 0.65);
      } else {
        outColor.copy(tmpColorB).lerp(tmpColorC, (spiral - 0.65) / 0.35);
      }
      outColor.multiplyScalar(intensity * 1.15);
      return outColor;
    }

    case 'aurora': {
      const band = 0.5 + 0.5 * Math.sin(azimuth * 2.0 - elevation * 2.6 + timeSec * 1.3);
      const ripple = 0.5 + 0.5 * Math.cos(elevation * 4.2 + timeSec * 1.8);
      tmpColorA.setRGB(0.12, 0.92, 0.56); // Dallas emerald
      tmpColorB.setRGB(0.16, 0.72, 0.95); // clear cyan
      tmpColorC.setRGB(1.0, 0.82, 0.36); // warm gold highlight
      outColor.copy(tmpColorA).lerp(tmpColorB, band);
      outColor.lerp(tmpColorC, ripple * 0.32);
      outColor.multiplyScalar(intensity * 1.15);
      return outColor;
    }
  }
}

function smoothPulse(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
