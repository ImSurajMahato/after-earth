# Architecture & Known Limitations — AFTER EARTH: Citadel Protocol

## Directory Structure

```
after-earth/
├── index.html            # Minimal AAA UI shell (Menu, HUD, Compass, Map, Character, Garage, Saves, Settings)
├── styles.css            # Cinematic dark-slate UI styling
├── game.js               # Core engine loop, player physics, camera controller, combat, abilities, UI wiring
├── server.js             # Static HTTP server + optional accounts/leaderboard API (Node.js)
├── assets/               # Megascan-style PBR textures (albedo/normal/roughness/emissive), foliage alpha cards, moon PBR, hero portrait & menu key art
├── js/
│   ├── worldData.js      # Single source of truth: terrainHeight, river, road graph, bridges, waterfalls, POIs, city buildings
│   ├── util.js           # Deterministic PRNG, math, noise/FBM, angle helpers, A* GPS road pathfinder
│   ├── textures.js       # Anisotropic PBR texture bank, procedural normal/signage/face generators, dynamic PMREM Sky IBL
│   ├── world.js          # Atmospheric Rayleigh/Mie sky + FBM clouds, cratered 3D Moon, valley/snow peaks, river shader, waterfalls, arch bridges, traffic lights, glass skyscrapers, garage, clinic, fuel station, Research Citadel, alpha-card flora, birds, dynamic weather
│   ├── characters.js     # Sculpted hooded tactical protagonist rig, physics cape, slung modular rifle, civilians, Dr. Elena Lin, OM-8 & Sentinel drones
│   ├── vehicles.js       # APEX GT-R, ATLAS X4, STRIDER R9 sculpted meshes + weight/suspension/gear/drift physics + traffic car builder
│   ├── ai.js             # Lane-graph autonomous traffic obeying traffic lights + sidewalk pedestrian AI reacting to rain/gunfire/night
│   ├── missions.js       # Original vertical-slice story mission ("Reach the Research Facility") & Sentinel patrol spawns
│   ├── map.js            # Baked satellite terrain canvas, circular rotating minimap, interactive zoom/pan full map with A* GPS route
│   ├── audio.js          # Procedural spatial Web Audio (RPM engine, tire screech, wind, river, rain, thunder, footsteps, rifle, EMP, ambient score)
│   ├── save.js           # 3-slot localStorage persistence + optional server sync
│   └── net.js            # Optional remote accounts/leaderboard client
├── UNREAL_MIGRATION.md   # UE5 C++/Blueprint/Nanite/Lumen/World Partition/Chaos migration guide
└── README.md             # Installation, controls, features & roadmap
```

## Key Architectural Decisions

1. **Single Source of Truth (`js/worldData.js`)**: Terrain height, river carving, bridge arch elevations, road graph nodes/edges, building plots, and POIs are exported from one pure JS module so physics collisions, rendered geometry, autonomous traffic lanes, A* GPS routing, and the satellite minimap never drift out of sync.
2. **Real PBR + Dynamic Sky IBL (`js/textures.js`)**: All surfaces use tiled 512px normal/roughness/albedo maps with anisotropic filtering. Glass skyscrapers include a dedicated night emissive window mask paired with smooth low-roughness glass panes reflecting a dynamic `PMREMGenerator` sky environment updated as time-of-day shifts.
3. **Zero-Dependency Runtime**: Uses bundled `./lib/three.module.js` (Three.js r160, MIT) and native Web Audio/Canvas/DOM APIs — works both via `node server.js` and as a static site (e.g., GitHub Pages).
4. **Performance Scalability**: Presets (`Low`, `Medium`, `High`, `Ultra`) adjust pixel ratio, shadow map size (off / 1024 / 2048 / 4096), and instanced pine tree density. Ambient traffic cars intentionally skip dynamic `SpotLight` nodes to keep WebGL fragment shader light counts fast.

## Multiplayer Readiness (Not Yet Implemented)

Multiplayer networking is **not implemented** in this vertical slice. However, simulation data is structured to support a future server-authoritative WebSocket / Colyseus / UE5 Dedicated Server architecture:
- Player state, vehicles, and mission progress serialize to compact JSON via `buildSaveData()`.
- All entity positions and road graphs are deterministic from `mulberry32` + `worldData.js`.
- Required future work for real multiplayer: authoritative tick server, entity interpolation/snapshot delta compression, client-side prediction & reconciliation for vehicles/characters, server-side combat validation, and session matchmaking/anti-cheat.

## Known Limitations

- **Procedural/Kitbashed 3D Character & Vehicles**: While heavily upgraded with sculpted Lathe/Extrude silhouettes, PBR normal maps, layered hair locks, face textures, and cape vertex simulation, browser-side procedural geometry cannot match multi-million-poly MetaHuman facial rigging or scanned vehicle interiors. Blender-authored `.glb` assets can be dropped directly into `characters.js` / `vehicles.js` as the next visual milestone.
- **No Skeletal Skinning / IK Foot Placement**: Procedural hierarchical joints animate cleanly without foot sliding on level roads, but steep mountain rocks lack full terrain raycast foot-IK.
- **No Interior Building Access Outside Research Citadel & Meridian Garage**: Skyscrapers, apartments, clinic, and café feature detailed exteriors/awnings/canopies; only the Research Citadel lobby and Meridian Auto Garage bay are fully enterable.
- **No Voice-Acted Dialogue Audio**: Story dialogue uses clean subtitle bars and radio beeps (synthesized Web Audio).
- **Audio Autoplay & Pointer Lock**: Browsers require a user click before starting Web Audio; mouse look supports pointer lock (double-click canvas) with click-and-drag fallback inside sandboxed iframes.
