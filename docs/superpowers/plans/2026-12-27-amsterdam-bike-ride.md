# Amsterdam bike ride implementation plan

**Goal:** One dive from the globe into the office, a walk through the front door, then a free bike ride through Amsterdam.

**Architecture:** All street logic uses flat map coordinates (u along the canals, v across them). One function bends the map into the curved canal belt, so collision stays simple. A `Director` runs three phases, `dive` (time), `walk` (scroll) and `ride` (keys and scroll), and writes the camera and avatar once per frame. The city is generated and merged per street block and per material.

**Tech stack:** The current React 18, react-three-fiber 8, drei 9 and three 0.146. No new runtime dependency. Tests use `node --test`.

**Spec:** [2026-12-27-amsterdam-bike-ride-design.md](../specs/2026-12-27-amsterdam-bike-ride-design.md)

**Execution:** in one session, by the author of the plan. The user approved the build with the design. Commits wait for the user.

## Constraints

- No models, textures or code of the NYC game. Third-party assets are CC0 or CC BY, and the site credits them.
- After the dive the camera never zooms out.
- 1 unit is 1 metre. The street is y = 0, the water is y = -1.5.

## Files

| File | Job |
|---|---|
| `src/components/3D/ride/map.js` | Street plan, bend, inverse bend, height, free area, stops |
| `src/components/3D/ride/physics.js` | Bike speed, steering, collision |
| `src/components/3D/ride/journey.js` | Shared state, input, phase changes, walk tracks |
| `src/components/3D/Director.jsx` | Avatar, bike and camera for each phase |
| `src/components/3D/city/*` | Materials, houses, streets, trees, boats, tram, people, street objects |
| `src/components/3D/Home.jsx` | House shell around the office, door |
| `src/components/3D/Sky.jsx`, `Planet.jsx` | Photographed sky, sun, haze, globe for the dive |
| `src/components/2D/RideHud.jsx` | Skip, hints, speed, prompts at the stops, panels |
| `public/textures`, `public/models/street` | CC0 assets from Poly Haven |

Removed: `Assendelft.jsx`, `Amsterdam.jsx`, `City.jsx`, `Tulips.jsx`, `AvatarEffects.jsx`, `timeline.js`, `ScrollManager.jsx`, `amsterdam-FINAL.glb`.

## Tasks

- [x] **1. Map and physics.** Tests: bend and inverse bend agree. The quay is free, the canal and the houses are not. A bridge is free and higher than the street. A bike at full speed into a canal edge at any angle stays in the free area. A long frame (1 s) does not pass through a wall. All stops are in the free area and connect to the start.
- [x] **2. Assets and materials.**
- [x] **3. City.** Houses, streets, bridges, water, trees, boats, tram, people, street objects.
- [x] **4. Home, dive, walk, door, bike.**
- [x] **5. Ride, HUD, stops, menu, credits.**
- [x] **6. Checks.** Unit tests, build, lint, and screenshots of each phase in a real browser with a frame time.

## Review focus

- A tab that loses focus while a key is down: the bike must stop.
- An open panel or menu: keys and scroll must not move the bike.
- Scrolling fast through the whole walk, then back.
- A window resize and a narrow window.
- Reduced motion: no dive.
