# Reunion Tower Dallas — 3D Virtual Tour

An interactive 3D architectural diorama of **Reunion Tower ("The Ball")** and Downtown Dallas, built with **TypeScript, Three.js, and Vite**.

## Features

- **Complete 3D Reunion Tower Model (561 ft / 171 m)**:
  - Stepped circular base plaza, glass entrance pavilion, and landscaped grounds.
  - Four concrete shafts (central core + 3 outer glass-fronted elevator shafts with horizontal spandrel mullions) and animated glass elevator cabins.
  - Open-air 360° **GeO-Deck (470 ft)** with glass balustrade, 4 mounted sightseeing telescopes, and indoor Halo screen displays, plus the revolving 503 ft restaurant level and upper dome floor.
  - Mathematically generated aluminum geodesic sphere featuring **259 programmable LED light nodes** and 5 animated light show presets (`Classic 1978 Gold`, `Texas Sunset`, `Lone Star Pulse`, `Dallas Spiral`, `Skyline Aurora`).
- **Low-Poly Dallas Cityscape Diorama**:
  - 12 recognizable Dallas landmarks positioned at true compass bearings and heights: Bank of America Plaza (green neon outline), Renaissance Tower (X-crown), Fountain Place, Comerica Bank Tower, JPMorgan Chase ("Keyhole") Tower, Omni Dallas Hotel, Hyatt Regency Dallas, Dealey Plaza & Sixth Floor Museum, Margaret Hunt Hill Bridge, Trinity River & Floodway, Union Station, and Kay Bailey Hutchison Convention Center.
  - ~420 instanced procedural city blocks with night window lighting, freeway traffic streams, and daytime clouds.
- **Interactive Tour Controls**:
  - `1` **Exterior Model** — 360° orbit with `Full Tower`, `Geodesic Ball`, and `Skyline Profile` presets.
  - `2` **Ride Elevator** — Scenic ascent up the NE glass shaft from plaza level to the 470 ft GeO-Deck.
  - `3` **GeO-Deck (470 ft)** — Drag to look 360°, walk around the deck (`A`/`D` or compass strip), zoom with the optical **Telescope (`1.0×`–`4.2×`)**, and click floating landmark pins for Halo-inspired info cards.
  - **Guided Tour** — 5-chapter curated tour through daylight, sunset, and Dallas at night.

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm test` — Run Vitest unit tests (geodesic dome geometry, landmark bearings, camera math)
- `npm run build` — Type-check with TypeScript and build production bundle
