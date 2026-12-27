# Architecture & Known Limitations — SURVIVOR SPARK

## Directory Structure

```
after-earth/
├── index.html            # Minimal AAA UI shell (Menu, HUD, Spark Pill, Boss Bar, Quick Bar, Store, Missions/Worlds, Map, Character, Garage, Saves, Settings)
├── styles.css            # Cinematic dark-slate UI styling, difficulty badges, floating damage popups, tab controls
├── game.js               # Core engine loop, player physics, dodge roll, spring-arm camera collision, combat/crits/muzzle flash, Spark economy, store/world/mission wiring
├── server.js             # Static HTTP server + optional accounts/leaderboard API (Node.js)
├── assets/               # Megascan-style PBR textures (albedo/normal/roughness/emissive), foliage alpha cards, moon PBR, hero portrait & menu key art
├── js/
│   ├── worldData.js      # Single source of truth: expanded 960m world bounds, outer highway loop, river bridges, waterfalls, POIs, city buildings
│   ├── worlds.js         # 10 playable world themes (sky, fog, terrain vertex palettes, water/lava shader colors, gravity, weather, moon scale)
│   ├── store.js          # Spark currency catalog: 4 upgradeable weapons (Lv.1-5), 6 outfits, 6 level-gated powers, 2 vehicle mods
│   ├── util.js           # Deterministic PRNG, math, noise/FBM, angle helpers, A* GPS road pathfinder
│   ├── textures.js       # Anisotropic PBR texture bank, procedural normal/signage/face generators, dynamic PMREM Sky IBL
│   ├── world.js          # Sky/FBM clouds, 3D Moon, 2000×2000m terrain, water/lava shader, themed waterfalls, rock/boulder colliders, arch bridges, traffic lights, city buildings, Research Citadel, pine/crimson flora, rain/lightning
│   ├── characters.js     # Articulated protagonist rig (sprint/turn/dodge/recoil/hit-flash/death-collapse), civilians, Dr. Elena Lin, compact OM-8 drone, Sentinel drones, Shamblers, Runners, Armored Brutes & Titan Bosses
│   ├── vehicles.js       # APEX GT-R, ATLAS X4, STRIDER R9 sculpted meshes + weight/suspension/gear/drift physics + traffic car builder
│   ├── ai.js             # Lane-graph autonomous traffic obeying traffic lights + sidewalk pedestrian AI
│   ├── missions.js       # 10 GTA-style missions across Easy/Medium/Hard/Extreme spanning all 10 worlds (races, deliveries, zombie purges, heists, bosses)
│   ├── map.js            # Baked satellite terrain canvas (MAP_SPAN=760), circular rotating minimap, zoom/pan full map with A* GPS route
│   ├── audio.js          # Procedural spatial Web Audio (RPM engine, tire screech, wind, river, rain, thunder, footsteps, gunshots, hits, kills, EMP, ambient score)
│   ├── save.js           # 3-slot localStorage persistence (`survivor_spark_slot_*`, auto day/night default) + optional server sync
│   └── net.js            # Optional remote accounts/leaderboard client
├── UNREAL_MIGRATION.md   # UE5 C++/Blueprint/Nanite/Lumen/World Partition/Chaos migration guide
└── README.md             # Installation, controls, features & roadmap
```

## Key Architectural Decisions

1. **Single Source of Truth (`js/worldData.js`)**: Terrain height, river carving, steel arch bridges (including the western outer-highway river crossings), road graph nodes/edges, building plots, and 11 POIs are exported from one pure JS module so physics collisions, rendered geometry, autonomous traffic lanes, A* GPS routing, and the satellite minimap stay synced.
2. **Solid Rock & Spring-Arm Camera Collision**: Every ground-level `cliffSpecs` rock and all `260` instanced canyon boulders push solid entries into `world.colliders`. Player/enemy movement uses 2-pass `collideXZ`, while `updateCamera()` performs a 10-step spring-arm sweep from the player toward the desired camera point so the camera pulls forward instead of clipping inside or behind stone.
3. **Multi-World Theme Switching (`js/worlds.js` + `world.applyWorldTheme()`)**: Switching worlds instantaneously repaints terrain vertex colors, swaps GLSL water/lava shader colors and emissive glow, tints or hides waterfalls, adjusts moon/planet color and scale, toggles pine forests, and applies per-world gravity and default weather while maintaining smooth day/night cycles.
4. **Zero-Dependency Runtime**: Uses bundled `./lib/three.module.js` (Three.js r160, MIT) and native Web Audio/Canvas/DOM APIs — works both via `node server.js` and as a static site (e.g., GitHub Pages).
5. **Performance Scalability**: Presets (`Low`, `Medium`, `High`, `Ultra`) adjust pixel ratio, shadow map size (off / 512–4096), and instanced pine tree density. Software WebGL renderers (SwiftShader/llvmpipe) automatically cap DPR and shadow resolution, and `loop()` pauses rendering behind opaque modals/menu.

## Multiplayer Readiness (Not Yet Implemented)

Multiplayer networking is **not implemented**. However, simulation state is structured to support a future server-authoritative WebSocket / Colyseus / UE5 Dedicated Server architecture:
- Player state, Spark wallet, weapon levels, outfits, powers, vehicles, world ID, and mission progress serialize cleanly via `buildSaveData()`.
- All entity positions and road graphs are deterministic from `mulberry32` + `worldData.js`.
- Future work required for live multiplayer: authoritative tick server, entity interpolation/delta compression, client-side prediction & reconciliation, server-side Spark/combat validation (anti-cheat), and session matchmaking.

## Known Limitations

- **Procedural/Kitbashed 3D Character, Enemies & Vehicles**: Browser-side procedural geometry cannot match multi-million-poly MetaHuman rigs or bespoke scanned zombies/vehicles; Blender-authored `.glb` assets can replace rigs in `characters.js` / `vehicles.js` as a next step.
- **No Skeletal Skinning / IK Foot Placement**: Procedural hierarchical joints animate running, dodge rolling, weapon recoil, zombie shambling, and death collapses cleanly on roads, but steep mountain rocks lack full raycast foot-IK.
- **Shared World Geometry Across 10 Universes**: The 10 worlds share the expanded Valley/Citadel/Highway layout and transform biome palettes, sky/fog, water/lava shaders, waterfalls, gravity, weather, and foliage — distinct alien terrain heightmaps per world are a future milestone.
- **No Interior Building Access Outside Research Citadel & Meridian Garage**: Other city buildings remain exterior-only.
- **No Voice-Acted Dialogue Audio**: Story dialogue uses subtitle bars and synthesized radio cues.
- **Pointer Lock & Audio Autoplay**: Browsers require a user gesture before Web Audio starts; mouse look works via pointer lock (double-click canvas) with click-and-drag fallback and quick-click shooting.
