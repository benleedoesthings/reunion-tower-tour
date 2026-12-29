export type LandmarkId =
  | 'hyatt-regency'
  | 'union-station'
  | 'bank-of-america'
  | 'renaissance-tower'
  | 'fountain-place'
  | 'comerica-tower'
  | 'chase-tower'
  | 'omni-dallas'
  | 'dealey-plaza'
  | 'margaret-hunt-hill'
  | 'trinity-river'
  | 'convention-center';

export interface Landmark {
  id: LandmarkId;
  name: string;
  subtitle: string;
  /** World X in meters from Reunion Tower (+East, -West) */
  x: number;
  /** World Z in meters from Reunion Tower (+South, -North) */
  z: number;
  /** Height in meters (scene units) */
  heightMeters: number;
  /** Real-world height label */
  heightLabel: string;
  yearBuilt: string;
  category: 'Skyscraper' | 'Historic' | 'Bridge & River' | 'Civic & Hospitality';
  description: string;
  /** Vertical offset above ground where the 3D pin & telescope aim point sit */
  pinHeightMeters: number;
  /** Suggested telescope zoom multiplier (1.0 - 4.2) */
  recommendedZoom: number;
}

export const METERS_TO_FEET = 3.28084;

export const LANDMARKS: readonly Landmark[] = [
  {
    id: 'bank-of-america',
    name: 'Bank of America Plaza',
    subtitle: 'Tallest Skyscraper in Dallas',
    x: 365,
    z: -260,
    heightMeters: 281,
    heightLabel: '921 ft · 72 floors',
    yearBuilt: '1985',
    category: 'Skyscraper',
    description:
      'Known locally as the "Green Building," its stepped silhouette is traced in over two miles of programmable argon and LED lighting that dominates the northeast skyline.',
    pinHeightMeters: 265,
    recommendedZoom: 2.2,
  },
  {
    id: 'renaissance-tower',
    name: 'Renaissance Tower',
    subtitle: 'The Double-X Crown Icon',
    x: 470,
    z: -225,
    heightMeters: 270,
    heightLabel: '886 ft · 56 floors',
    yearBuilt: '1974',
    category: 'Skyscraper',
    description:
      'Dallas’s second-tallest tower, distinguished by its dark reflective facade, exterior structural X-bracing, and five illuminated rooftop spires.',
    pinHeightMeters: 252,
    recommendedZoom: 2.4,
  },
  {
    id: 'fountain-place',
    name: 'Fountain Place',
    subtitle: 'Sculptural Emerald Glass Prism',
    x: 455,
    z: -510,
    heightMeters: 219,
    heightLabel: '720 ft · 60 floors',
    yearBuilt: '1986',
    category: 'Skyscraper',
    description:
      'Designed by I.M. Pei’s firm, this faceted emerald-green prism shifts shape from every vantage point around the GeO-Deck thanks to its dramatic beveled slopes.',
    pinHeightMeters: 210,
    recommendedZoom: 2.8,
  },
  {
    id: 'comerica-tower',
    name: 'Comerica Bank Tower',
    subtitle: 'Vaulted Granite Skyscraper',
    x: 680,
    z: -290,
    heightMeters: 240,
    heightLabel: '787 ft · 60 floors',
    yearBuilt: '1987',
    category: 'Skyscraper',
    description:
      'A postmodern landmark by Philip Johnson and John Burgee featuring stepped red-granite setbacks crowned by an arched barrel-vault roofline.',
    pinHeightMeters: 230,
    recommendedZoom: 3.0,
  },
  {
    id: 'chase-tower',
    name: 'JPMorgan Chase Tower',
    subtitle: 'The "Keyhole" Building',
    x: 700,
    z: -510,
    heightMeters: 225,
    heightLabel: '738 ft · 55 floors',
    yearBuilt: '1987',
    category: 'Skyscraper',
    description:
      'Instantly recognizable across the Dallas skyline for the seven-story circular "keyhole" opening carved directly through its upper curved stone facade.',
    pinHeightMeters: 215,
    recommendedZoom: 3.3,
  },
  {
    id: 'dealey-plaza',
    name: 'Dealey Plaza & Sixth Floor',
    subtitle: 'National Historic Landmark District',
    x: 45,
    z: -310,
    heightMeters: 28,
    heightLabel: '92 ft · 7 floors',
    yearBuilt: '1901 / 1940',
    category: 'Historic',
    description:
      'Site of the 1963 Kennedy assassination and the historic red-brick Texas School Book Depository, visible directly north beneath the GeO-Deck beside the grassy knoll.',
    pinHeightMeters: 42,
    recommendedZoom: 2.8,
  },
  {
    id: 'margaret-hunt-hill',
    name: 'Margaret Hunt Hill Bridge',
    subtitle: 'Calatrava’s White Arch Span',
    x: -620,
    z: -370,
    heightMeters: 122,
    heightLabel: '400 ft arch · 1,870 ft span',
    yearBuilt: '2012',
    category: 'Bridge & River',
    description:
      'Designed by Santiago Calatrava, this gleaming white parabolic steel arch and 58 twisted stay-cables soar over the Trinity River floodway to the west-northwest.',
    pinHeightMeters: 118,
    recommendedZoom: 3.0,
  },
  {
    id: 'trinity-river',
    name: 'Trinity River & Floodway',
    subtitle: 'Greenbelt & Levee Corridor',
    x: -430,
    z: 80,
    heightMeters: 8,
    heightLabel: '300+ yd greenway corridor',
    yearBuilt: 'Natural / 1930s Levees',
    category: 'Bridge & River',
    description:
      'The wide manicured levee corridor of the Trinity River sweeps along downtown’s western flank, separating the central skyline from historic Oak Cliff.',
    pinHeightMeters: 24,
    recommendedZoom: 1.8,
  },
  {
    id: 'omni-dallas',
    name: 'Omni Dallas Hotel',
    subtitle: 'Illuminated Curved Glass Slab',
    x: 195,
    z: 145,
    heightMeters: 92,
    heightLabel: '302 ft · 23 floors',
    yearBuilt: '2011',
    category: 'Civic & Hospitality',
    description:
      'Standing just southeast of Reunion Tower, its sweeping curved facade carries horizontal bands of programmable LED lighting that converse with The Ball at night.',
    pinHeightMeters: 94,
    recommendedZoom: 2.0,
  },
  {
    id: 'hyatt-regency',
    name: 'Hyatt Regency Dallas',
    subtitle: 'Mirrored Companion at Reunion',
    x: 78,
    z: 22,
    heightMeters: 85,
    heightLabel: '279 ft · 28 floors',
    yearBuilt: '1978',
    category: 'Civic & Hospitality',
    description:
      'Built alongside Reunion Tower by Welton Becket & Associates, this stepped mirrored-glass monolith anchors the base of the Reunion complex.',
    pinHeightMeters: 88,
    recommendedZoom: 1.4,
  },
  {
    id: 'union-station',
    name: 'Eddie Bernice Johnson Union Station',
    subtitle: 'Beaux-Arts Rail Terminal',
    x: 52,
    z: -115,
    heightMeters: 22,
    heightLabel: '72 ft · Beaux-Arts hall',
    yearBuilt: '1916',
    category: 'Historic',
    description:
      'Restored as part of the 1978 Reunion redevelopment, this classical limestone train terminal links downtown Dallas with DART, TRE, and Amtrak.',
    pinHeightMeters: 30,
    recommendedZoom: 2.2,
  },
  {
    id: 'convention-center',
    name: 'Kay Bailey Hutchison Center',
    subtitle: 'Downtown Convention Complex',
    x: 345,
    z: 245,
    heightMeters: 34,
    heightLabel: '1M+ sq ft exhibition hall',
    yearBuilt: '1957 / 2002',
    category: 'Civic & Hospitality',
    description:
      'Sprawling civic convention hall anchoring the southeast quadrant of downtown Dallas beside Pioneer Plaza and the Omni Hotel.',
    pinHeightMeters: 44,
    recommendedZoom: 2.1,
  },
];

/**
 * Computes compass bearing in degrees [0, 360) from Reunion Tower (0, 0)
 * where -Z is North (0 deg), +X is East (90 deg), +Z is South (180 deg), -X is West (270 deg).
 */
export function computeBearingDegrees(x: number, z: number): number {
  const rad = Math.atan2(x, -z);
  const deg = (rad * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

/**
 * Converts a compass bearing in degrees [0, 360) to an 8-point cardinal abbreviation.
 */
export function bearingToCardinal(bearingDegrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const normalized = ((bearingDegrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return dirs[index];
}

/**
 * Computes straight-line horizontal distance in feet from Reunion Tower (0, 0).
 */
export function computeDistanceFeet(x: number, z: number): number {
  return Math.hypot(x, z) * METERS_TO_FEET;
}

/**
 * Formats horizontal distance in human-readable feet or miles.
 */
export function formatDistance(x: number, z: number): string {
  const feet = computeDistanceFeet(x, z);
  if (feet < 1000) {
    return `${Math.round(feet)} ft`;
  }
  const miles = feet / 5280;
  return `${miles.toFixed(2)} mi`;
}
