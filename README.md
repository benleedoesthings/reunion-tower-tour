# Reunion Tower Dallas — 3D Virtual Tour 🔮

An interactive 3D diorama of **Reunion Tower ("The Ball")** and Downtown Dallas, built with **TypeScript, Three.js, and Vite**.

## Origin Story

The author was standing in line to tour the Reunion Tower. And standing. And standing. At some point, the line had moved roughly four feet.

So he did what any rational adult would do: he pulled out his phone and prompted an AI to build the tower instead. By the time he reached the front of the line, the virtual one was done. The 561-foot tower, 259 LED nodes, and a whole skyline were finished before he got to the elevator.

(The real elevator is still slower than the one in this repo.)

Yes, this README was AI-generated too. The author is extremely lazy. The code was written by a robot, and the documentation about the code was written by a robot. The author's contributions were:

1. Typing "make it funnier"
2. Nodding
3. Standing in line

## A Deep Reflection

Today, a person in a queue, holding a glowing rectangle, described a landmark. A machine turned that description into a mathematically generated geodesic sphere, 12 skyline landmarks at their true compass bearings, and animated glass elevators. It did this in less time than it takes to get a pretzel at a ballpark. A few years ago, this would have taken a team, a budget, and a long series of meetings. Now it takes a bored person and a bad line. We are living through a transformation in how humans make things, and it raises the oldest question of all: what does it mean to create?

Anyway, it's a big ball on a stick. 🔮

## Features

- **Complete 3D Reunion Tower Model (561 ft / 171 m)**:
  - Stepped circular base plaza, glass entrance pavilion, and landscaped grounds. Fancy lobby, zero waiting.
  - Four concrete shafts (a central core plus 3 glass-fronted elevator shafts) and animated glass elevator cabins that arrive when you press the button.
  - Open-air 360° **GeO-Deck (470 ft)** with glass balustrade, 4 sightseeing telescopes, and Halo screen displays. Also the revolving 503 ft restaurant level and the upper dome floor.
  - A mathematically generated aluminum geodesic sphere with **259 programmable LED light nodes** and 5 light show presets (`Classic 1978 Gold`, `Texas Sunset`, `Lone Star Pulse`, `Dallas Spiral`, `Skyline Aurora`). Disco ball energy, but make it Texas.
- **Low-Poly Dallas Cityscape Diorama**:
  - 12 recognizable landmarks at true compass bearings and heights: Bank of America Plaza (green neon outline), Renaissance Tower, Fountain Place, Comerica Bank Tower, JPMorgan Chase ("Keyhole") Tower, Omni Dallas Hotel, Hyatt Regency Dallas, Dealey Plaza & Sixth Floor Museum, Margaret Hunt Hill Bridge, Trinity River & Floodway, Union Station, and Kay Bailey Hutchison Convention Center.
  - ~420 instanced procedural city blocks with night window lighting, freeway traffic streams, and daytime clouds. The traffic is the only thing here that moves faster than the tour line.
- **Interactive Tour Controls**:
  - `1` **Exterior Model**: 360° orbit with `Full Tower`, `Geodesic Ball`, and `Skyline Profile` presets.
  - `2` **Ride Elevator**: Scenic ascent up the NE glass shaft to the 470 ft GeO-Deck. No small talk with strangers required.
  - `3` **GeO-Deck (470 ft)**: Drag to look 360°, walk around the deck (`A`/`D` or compass strip), zoom with the **Telescope (`1.0×`–`4.2×`)**, and click landmark pins for info cards.
  - **Guided Tour**: 5-chapter curated tour through daylight, sunset, and Dallas at night. Tour guide not included, which is fine, because you don't have to wait for one.

## Getting Started

```bash
npm install
npm run dev
```

(Yes, that's `npm`. And he forgot to ask AI to use `pnpm` instead of `npm` this time. Next time.)

## Scripts

- `npm run dev`: Start the Vite dev server
- `npm test`: Run Vitest unit tests
- `npm run build`: Type-check with TypeScript and build the production bundle

## Disclaimer

Not affiliated with the real Reunion Tower. Please still go visit it and bring a phone with a lot of battery, in case you need to build another one.
