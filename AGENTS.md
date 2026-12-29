# AGENTS.md

Guidance for AI coding agents working on **Reunion Tower Dallas - 3D Virtual Tour**. This file complements [README.md](README.md) with architecture, commands, invariants, and conventions.

## Project Overview

A 100% client-side, procedural 3D architectural diorama of Reunion Tower ("The Ball") and Downtown Dallas built with **TypeScript 7**, **Three.js 0.188+**, **Vite 8 (Rolldown + Oxc)**, **Vitest 5**, and **Vanilla CSS**. There is no backend, no external CDN, and no map-tile API dependency.

### Architecture & File Map

- `index.html` - App shell, `<canvas id="scene-canvas">`, HUD overlay markup, `<link>` to `src/styles.css` in `<head>` (prevents FOUC), and inline SVG favicon.
- `src/main.ts` - Bootstraps the world, tower, city, camera controller, and HUD; syncs `--app-height` and renderer size to `window.visualViewport`; drives the `requestAnimationFrame` loop.
- `src/styles.css` - Frosted-glass HUD styling, safe-area insets, `100dvh`/`--app-height` viewport sizing, and responsive mobile layout (`<= 760px` and `<= 520px`).
- `src/data/landmarks.ts` - Strongly typed `LANDMARKS` dataset (12 Dallas icons) plus pure bearing/distance helpers (`computeBearingDegrees`, `bearingToCardinal`, `computeDistanceFeet`, `formatDistance`).
- `src/scene/geodesic.ts` - Pure frequency-5 icosahedral geodesic generator producing Reunion Tower's exact **259** exterior LED nodes, unit normals, and deduplicated strut edges with an open bottom collar for the 4 concrete shafts.
- `src/scene/reunionTower.ts` - Complete 561 ft (171 m) 3D tower model: base plaza, 4 shafts (1 central core + 3 glass-fronted elevator shafts), 3 animated glass elevator cabins, 470 ft GeO-Deck (Halo screens, 360-degree walkway, 4 telescopes), rotating 503 ft restaurant level, upper floor, and instanced 259-LED geodesic sphere.
- `src/scene/ledShows.ts` - 5 procedural LED light show programs (`classic-gold`, `texas-sunset`, `lone-star`, `dallas-blue`, `aurora`).
- `src/scene/dallasCity.ts` - Circular diorama plinth, Trinity River floodway, I-35E & I-30 highways with instanced traffic lights, 12 bespoke low-poly hero landmarks, ~420 deterministic instanced city blocks (`mulberry32` seeded PRNG), ~190 trees, and daytime clouds.
- `src/scene/world.ts` - `WebGLRenderer` (`ACESFilmicToneMapping`, `PCFShadowMap`), custom GLSL sky dome, starfield, smooth `day` / `sunset` / `night` atmosphere transitions, and `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`.
- `src/tour/cameraMath.ts` - Pure math helpers for GeO-Deck ring positioning, shortest-arc yaw interpolation, reversed vertical drag (`applyGeoDeckDragDelta`), FOV telescope zoom clamping, and elevator altitude easing.
- `src/tour/cameraController.ts` - Camera state machine for `exterior` (standard `OrbitControls`), `elevator` (ascent/descent with clamped look-around), `geodeck` (360-degree drag, 2-finger pinch zoom, circular walk, landmark targeting), and manual 5-chapter Guided Tour (`GUIDED_CHAPTERS`).
- `src/ui/hud.ts` - HUD event wiring, live telemetry, 3D-to-2D projected landmark pins bounded to rendered HUD chrome, telescope reticle, and Halo-inspired landmark info cards.

### Scene Coordinate & Scale Invariants

- **Scale**: `1 Three.js unit = 1 meter`.
- **Origin `(0, 0, 0)`**: Center of Reunion Tower's base plaza at ground level.
- **Axes**: `-Z` = North (`0 deg`), `+X` = East (`90 deg`), `+Z` = South (`180 deg`), `-X` = West (`270 deg`).
- **Key elevations**: Plaza `0 m`, GeO-Deck floor `143.2 m` (`470 ft`), GeO-Deck eye `145.1 m`, Restaurant floor `153.3 m` (`503 ft`), Geodesic sphere center `151.5 m` (radius `19.5 m`), Apex `171.0 m` (`561 ft`).

## Build, Lint, and Test Commands

**Package manager**: Use **pnpm** exclusively (`pnpm-lock.yaml`). Do not run `npm install` or commit `package-lock.json`.

```bash
# Install dependencies
pnpm install

# Start Vite dev server on http://localhost:5173
pnpm dev

# Lint with oxlint
pnpm lint
pnpm lint:fix

# Run Vitest unit test suite (single run)
pnpm test

# Type-check with TypeScript 7 and build production bundle with Vite 8
pnpm build

# Preview production build locally
pnpm preview
```

Always run `pnpm lint`, `pnpm test`, and `pnpm build` before considering a change complete.

## Code Style Guidelines

- **TypeScript 7 strictness**: `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, and `types: ["vite/client"]`. Keep all modules strictly typed with no `any` escapes unless interfacing with untyped internals.
- **Keep math pure and testable**: Put geometric, bearing, projection, and camera math in pure functions (`src/scene/geodesic.ts`, `src/data/landmarks.ts`, `src/tour/cameraMath.ts`) without DOM or WebGL dependencies so Vitest can test them directly in Node.
- **Three.js (r188+) conventions**:
  - Import addons from `three/addons/...` (never `three/examples/jsm/...`).
  - Use `THREE.PCFShadowMap` (never removed `THREE.PCFSoftShadowMap`).
  - Avoid deprecated APIs (`THREE.Clock`, `Matrix3.scale/rotate/translate`, `Object3D.DEFAULT_MATRIX_*`, `LightProbe`).
  - Use `THREE.InstancedMesh` for repeated geometry (LEDs, struts, city blocks, trees, traffic, mullions) to keep draw calls low and performance smooth on mobile.
- **Vite 8 / Rolldown**: Configure chunking with `build.rolldownOptions.output.codeSplitting` (never deprecated `rollupOptions` or `manualChunks`).
- **CSS & Mobile Viewport**:
  - Use Vanilla CSS in `src/styles.css` (loaded in `index.html` `<head>`). Do not introduce Tailwind unless explicitly requested.
  - Size the root container with `position: fixed`, `100dvh`, and `var(--app-height, 100dvh)` synced to `window.visualViewport`. Never revert `.viewport` to `100vh`.
  - Respect `env(safe-area-inset-top/bottom)` on floating HUD bars and keep all 4 mode buttons visible on a single row at `390px` width.
- **Input Direction Contract**:
  - `exterior` mode uses standard Three.js `OrbitControls` vertical drag.
  - `elevator` and `geodeck` modes use reversed vertical swipe (`applyGeoDeckDragDelta`: dragging up moves the scene up / pitches camera down; dragging down pitches camera up).
- **Copy style**: Avoid em dashes (`—`) in UI copy, comments, and docs (author preference; use hyphens `-`, colons `:`, or periods instead).

## Testing Instructions

Unit tests live alongside source modules and run via Vitest (`pnpm test`):

- `src/scene/geodesic.test.ts` - Verifies exact 259 LED node count, sphere radius tolerance, unit normals, deduplicated edges, and bottom shaft-entry clearance (`ny > -0.88`).
- `src/data/landmarks.test.ts` - Verifies compass bearings, 8-point cardinal labels, authentic Dallas landmark quadrants, and distance formatting.
- `src/tour/cameraMath.test.ts` - Verifies GeO-Deck ring positioning, shortest-arc yaw wrap, landmark alignment, telescope FOV clamping, elevator easing, and reversed vertical drag behavior.

When changing UI layout, lighting, or 3D geometry:
1. Add or update unit tests for any new pure math or data logic.
2. Run `pnpm lint`, `pnpm test`, and `pnpm build`.
3. Verify visually in a browser at both desktop (`1280x800`) and mobile (`390x664`) viewports, checking for zero console/WebGL errors, clean HUD bounds, and smooth mode transitions (`Exterior`, `Elevator`, `GeO-Deck`, `Guided Tour`).

## Security Considerations

- **No external runtime dependencies**: Keep all geometry, textures, shaders, and icons procedural or inline. Do not load external scripts, fonts, or unverified CDN assets.
- **DOM safety**: Never inject untrusted or user-supplied strings via `innerHTML`. In `src/ui/hud.ts`, landmark pin markup only interpolates static compile-time constants from `src/data/landmarks.ts`; prefer `textContent` and DOM element creation for any new dynamic UI.
- **No secrets in repo**: This is a static client-side app and requires no API keys or tokens. Never commit `.env` files, credentials, or auth tokens.
- **Dependency hygiene**: Keep `pnpm-lock.yaml` clean and audited (`pnpm audit`); avoid adding unnecessary runtime packages.
