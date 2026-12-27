# AFTER EARTH — Citadel Protocol

An original, realistic 3D open-world action-adventure **vertical slice** built with **WebGL2 / Three.js r160**, featuring PBR megascan-style textures, dynamic volumetric sky & weather, a detailed valley + modern city district, articulated protagonist with physics cape, 3 drivable vehicles with suspension physics, live traffic & pedestrian AI, interactive A* GPS world map, 3-slot saves, and a complete original story mission.

> **Engine Scope**: This environment runs WebGL2/Node.js rather than Unreal Engine 5. See [`UNREAL_MIGRATION.md`](./UNREAL_MIGRATION.md) for the honest engine scope note and full UE5 C++/Nanite/Lumen/World Partition/Chaos migration path. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for system design, multiplayer readiness, and known limitations.

## Vertical Slice Features
- **Breathtaking Valley & City District**: Spawn on Overlook Ridge looking across terraced waterfalls, a GLSL turquoise river, drifting mist, snow-capped alpine peaks, cratered 3D Moon, soaring birds, and the glowing **Research Citadel** connected to Vanguard City via sweeping steel arch bridges.
- **Modern District POIs**: Glass curtain-wall skyscrapers (with night window emissives), **Meridian Auto Garage** (drive-in repair/repaint/summon bay), **Helios Fuel Station**, **Aegis Medical Clinic**, **Solaris Café Plaza**, parking deck, and accessible **Research Citadel Lobby** with animated sliding doors & holographic Signal Core.
- **Realistic Original Protagonist**: Hooded black tactical jacket with cordura normal map, brushed gunmetal shoulder/chest/knee armor, glowing back core & wrist telemetry, sculpted bearded face texture, layered hair locks, flowing wind/velocity-simulated cape, and slung modular rifle (`KAEL VANCE`, `MIRA SATO`, `DEV RAO` presets + live customization).
- **3 Functional Vehicles**: `APEX GT-R` (Sports Coupe), `ATLAS X4` (Tactical SUV), and `STRIDER R9` (Urban Sedan) with weight/gear/suspension pitch & roll, handbrake drift, headlights (`L`), brake lights, amber indicators (`Z`/`X`), fuel, and collision damage.
- **Traffic & Pedestrian AI**: Autonomous right-hand lane traffic obeying animated 3D traffic light gantries + braking for players/cars; sidewalk pedestrians reacting to rain, gunfire, and night routines.
- **Dynamic Weather & Day/Night**: `Sunrise`, `Morning`, `Afternoon`, `Golden Sunset`, `Night`, plus `Sunny`, `Cloudy`, `Fog`, `Rain`, `Heavy Rain`, and `Thunderstorm` with slanted rain streaks, lightning flashes, wet-road specular reflections, and windshield droplets in cockpit view.
- **Story Mission & Activities**: Complete **"Reach the Research Facility"** multi-stage mission featuring 3 rogue Sentinel drones, EMP combat, Dr. Elena Lin dialogue, plus 3 hidden Signal Shards.
- **Interactive World Map & 3-Slot Saves**: Rotating circular satellite minimap + full zoom/pan World Map (`M`) with A* road-graph GPS routing, plus 3 persistent save slots (`localStorage`).
- **Scalable Performance**: `Low`, `Medium`, `High`, and `Ultra` presets + live FPS/draw-call toggle in Settings.

## Installation & Run

```bash
npm install
npm start
# Open http://localhost:3000
```

Works statically too (e.g., GitHub Pages) with zero required backend — local 3-slot saves work offline automatically.

## Controls
| Key | Action |
| --- | --- |
| `WASD` / Arrows | Move / Drive |
| `Shift` | Sprint |
| `C` | Crouch |
| `Space` | Jump (on foot) / Handbrake Drift (driving) |
| Mouse / Drag | Orbit Camera (double-click canvas for Pointer Lock) |
| `RMB` / `LMB` | Aim / Fire Rifle |
| `R` | Reload |
| `V` | Cycle Camera (`TPP` / `TPP Wide` / `FPP` Cockpit) |
| `F` | Enter / Exit Vehicle |
| `L` / `Z` / `X` / `H` | Headlights / Left Indicator / Right Indicator / Horn |
| `E` | Interact (Garage, Clinic, Research Core) |
| `1` / `2` / `3` / `4` | Kinetic Dash / Medkit Stim / EMP Pulse / Recon Scan |
| `M` | Interactive World Map (Click to set GPS waypoint) |
| `Esc` | Pause Menu |

## License & Original IP
Three.js r160 is MIT licensed. All characters, vehicles, story, UI, textures, and procedural audio in this version are 100% original — all legacy placeholder copyrighted names have been removed.
