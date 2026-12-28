# Architecture & Known Limitations — SURVIVOR SPARK

## Directory Structure

```
after-earth/
├── index.html            # Loading -> Login -> Clean Main Menu -> Battleground HUD + Shared AAA Dashboard shell
├── styles.css            # Cinematic dark-slate UI, transparent-center 360° customizer, 4-col Store, Photo Mode bar
├── game.js               # Core engine loop, charStage turntable, spherical 360° aim, full-auto fire, grenades, Base/Skills/Achievements, Photo Mode, QA hooks
├── server.js             # Static HTTP server + optional accounts/leaderboard API (Node.js)
├── assets/               # PBR textures, foliage cards, moon PBR, loading_bg.jpg, customizer_bg.jpg, store_hero.jpg, hero_portrait.jpg, menu_keyart.jpg
├── js/
│   ├── worldData.js      # Single source of truth: 3200×3200m bounds (WORLD_LIMIT=1480), 10 biome heightmap generators, BASE_ORIGIN, highway loop, bridges, POIs
│   ├── worlds.js         # 10 worlds with biomeType, seed, terrain palette, water/lava shader colors, landmark ID, wildlife species, gravity & weather
│   ├── store.js          # Dual-currency catalog: AK-47M/Plasma/Energy Blade, Outfits, Armor, Masks/Helmets, Backpacks/Wings, Consumables, Skill Tree, Base Modules, Achievements, Elite Pass
│   ├── util.js           # Deterministic PRNG, math, noise/FBM, angle helpers, A* GPS road pathfinder
│   ├── textures.js       # Anisotropic PBR textures, carbonArmorNrm weave, cape emblem generator, 4-style procedural face texture, dynamic PMREM Sky IBL
│   ├── world.js          # Sky/clouds, dropships, 3200×3200m dynamic terrain rebuild, neutral/grass texture swap, waterfalls, re-seated boulders/trees, biome landmarks, abandoned camp/cave arch, 3D Player Base, creature ecosystem
│   ├── characters.js     # 360° armored hero rig (4 presets, 4 hairstyles, half-mask/elite helmet, packs, glider/energy wings, aimPitch tracking, climbing) + 5 wildlife creatures + enemies/bosses
│   ├── vehicles.js       # APEX GT-R, ATLAS X4, STRIDER R9 sculpted meshes + weight/suspension/drift physics + traffic cars
│   ├── ai.js             # Lane-graph autonomous traffic obeying lights + sidewalk pedestrian AI
│   ├── missions.js       # 11 missions covering all 8 mission types across all 10 worlds, with branching story choices
│   ├── map.js            # Dynamic biome-re-baked satellite canvas (MAP_SPAN=960), rotating minimap with red enemy blips, zoom/pan GPS map
│   ├── audio.js          # Procedural spatial Web Audio (RPM engine, wind, river, rain, thunder, footsteps, gunfire, kills, EMP, score)
│   ├── save.js           # 3-slot localStorage persistence (`survivor_spark_slot_*`, autoAid/autoAim/time/weather) + optional server sync
│   └── net.js            # Optional remote accounts/leaderboard client
├── UNREAL_MIGRATION.md   # UE5 C++/Nanite/Lumen/VSM/World Partition/PCG/MetaHuman/Niagara/Chaos migration guide
└── README.md             # Installation, features & full controls reference
```

## Key Architectural Decisions

1. **10 Distinct Heightmaps Sharing Single-Source Infrastructure (`js/worldData.js` + `js/world.js`)**: `setActiveWorldBiome(wCfg)` switches `naturalTerrainHeight(x, z)` between 10 procedural biome algorithms (terraced mesas, alpine ridges, ocean coast + islets, jungle crater lakes, volcano cone + lava moat, Mars/Lunar craters, cyber canals, void monolith islands) while keeping the central city plateau, Citadel deck, South Overlook Base, and road sightline cleanly flat and aligned. Switching worlds runs `rebuildTerrainGeometry()`, swaps grass vs neutral rock PBR maps, re-seats boulders/trees (hiding underwater or steep-slope trunks), rebuilds unique horizon landmarks, spawns biome creatures, and re-bakes `map.js`.
2. **Single WebGL Context for Live 360° Customizer**: A dedicated `charStage` group at `y = -140` with studio 3-point lighting, translucent holographic turntable pad, and `customizer_bg.jpg` backdrop renders the real animated hero rig with `scene.fog = null` — zero extra WebGL context overhead.
3. **True 360° Spherical Camera & Full-Auto Aiming**: Uses full spherical orbit (`camPitch ∈ [-1.38, +1.38]`) paired with `camera.getWorldDirection()` ray-to-sphere hit detection + optional aim-assist toggle, allowing aiming straight UP at flying Sentinels or straight down while holding LMB for continuous automatic gunfire (`AK-47M Vanguard` 650 RPM, etc.).
4. **Solid Rock & Spring-Arm Camera Collision**: Every ground-level rock outcrop and all `260` instanced boulders register solid colliders (`col.r` disables cleanly if submerged in an ocean biome). `updateCamera()` performs a spring-arm sweep toward the hero so geometry never clips behind rock or walls.
5. **Performance Scalability**: Presets (`Low`, `Medium`, `High`, `Ultra`) adjust DPR, shadow maps, and pine density; Software WebGL automatically caps resolution and shadows.

## Multiplayer Readiness (Not Yet Implemented)
Multiplayer networking is **not implemented**. Simulation state (Gold, Spark, weapon levels, gear, base levels, skill nodes, achievements, alignment, visited worlds, active mission) serializes cleanly via `buildSaveData()` to support a future authoritative tick server (WebSocket / Colyseus / UE5 Dedicated Server) with server-side economy/combat validation.

## Known Limitations
- **Procedural 3D Rigs vs Scanned/MetaHuman Assets**: Browser-side articulated geometry approximates tactical armor, hair, masks, and wildlife cleanly at fast frame rates, but cannot match multi-million-poly MetaHuman facial skinning or scanned cloth simulations.
- **No Skeletal Foot-IK or Full Building Interiors**: Outside the Research Citadel, Meridian Garage, and upgradable Overlook Outpost Base, downtown buildings remain exterior-only.
- **Shared Central Street Grid Across Biomes**: Terrain heightmaps, coastlines, craters, canals, landmarks, wildlife, sky, and water/lava shaders change completely per world, while the central road loop & city block coordinates stay anchored so missions, GPS routing, and vehicles always remain navigable.
- **Offline Auth & Audio Autoplay**: Account sign-in falls back cleanly to local/offline messaging when `server.js` DB is not configured (`Play as Guest` works everywhere); browsers require one click/gesture before Web Audio resumes.
