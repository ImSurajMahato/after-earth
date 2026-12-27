# Unreal Engine 5 Migration Path — SURVIVOR SPARK

## Honest Scope Notice

This remote development VM cannot run **Unreal Engine 5** (`UnrealEditor`, C++ shader compilation, Nanite virtualized geometry, Lumen hardware/software ray tracing, World Partition streaming, Chaos Physics, Control Rig, or MetaSounds).

In accordance with Section 2 of the project specification, this repository implements a **scoped, playable multi-world build in WebGL2 / Three.js r160** using PBR normal/roughness/emissive maps, dynamic sky/IBL reflections, procedural GLSL water/lava/clouds, alpha-cutout botanical cards, sculpted vehicles, zombies/brutes/Titan bosses, Spark store/economy, 10 themed worlds, and 10 GTA-style missions. It is a **playable web prototype**, not a compiled Unreal Engine 5 commercial binary.

---

## Subsystem-to-UE5 Mapping

| WebGL2 / Three.js Module | UE5 Equivalent System | Recommended Implementation |
| --- | --- | --- |
| `js/worldData.js` | **World Partition + Landscape Heightmap + Spline Roads** | Import 16-bit PNG heightmap (`2000×2000 m` scaled to `8×8 km` full map); lay out roads/outer highway loop and arch bridges via `USplineComponent` / Landscape Splines; define POIs via `UPrimaryDataAsset`. |
| `js/worlds.js` | **Biome Data Assets + Sub-Levels / World Travel** | Model each of the 10 worlds as a `UWorldThemeAsset` driving `MPC_Biome` material parameters, `SkyAtmosphere`, `ExponentialHeightFog`, `WaterBody` lava/water materials, Niagara weather emitters, and World Gravity override (`UWorldSettings::GlobalGravityZ`). |
| `js/textures.js` | **Material Instances + Virtual Texturing + Substrate** | Replace 512px JPG sets with 4K Quixel Megascans textures; wire `M_Landscape_AutoSlope` (slope-blended grass/rock/snow via `WorldAlignedBlend`), `M_Glass_CurtainWall` (parallax interior cubemap + night emissive mask), and `SkyAtmosphere` + `VolumetricCloud`. |
| `js/world.js` | **Nanite Static Meshes + Lumen GI + Water Body River + Niagara** | Replace `InstancedMesh` pine cards with Nanite conifers; replace `waterMat` GLSL with UE5 `WaterBodyRiver` / molten lava splines; convert waterfalls, mist, and rain streaks to Niagara GPU systems with `MPC_Weather` wet roads; use native mesh collision for cliffs/boulders. |
| `js/characters.js` | **MetaHuman / Skeletal Mesh + Control Rig + Groom Hair + Chaos Cloth** | Sculpt/import protagonist and zombie/Brute/Titan rigs; drive locomotion, dodge roll, weapon recoil, hit-react, and ragdoll death via `AnimBP` + Motion Matching / Control Rig IK; simulate the cape with **Chaos Cloth**. |
| `js/store.js` | **Gameplay Economy + Inventory DataTable + GAS Abilities** | Back `WEAPONS`, `OUTFITS`, `POWERS`, and `VEH_UPGRADES` with server-validated `UDataTable` definitions and **Gameplay Ability System (GAS)** attribute/ability effects (reload speed, max HP, explosive kill blasts, dash cooldown, EMP radius). |
| `js/vehicles.js` | **Chaos Wheeled Vehicle (`AWheeledVehiclePawn`)** | Configure `UChaosWheeledVehicleMovementComponent` with torque curves, 6-speed gearbox ratios, suspension spring/damper travel, lateral friction, nitro boost thrusters, and vehicle armor damage states. |
| `js/ai.js` | **MassEntity Crowd/Traffic + ZoneGraph + Behavior Trees** | Port `ROAD_NODES` / `ROAD_EDGES` into UE5 **ZoneGraph** lanes; spawn traffic & pedestrians via **MassEntity**; drive Shamblers, Runners, Armored Brutes, Sentinels, and Titan Bosses via StateTree / Behavior Trees + EQS. |
| `js/missions.js` | **Gameplay Tags + Quest State Subsystem (`UGameInstanceSubsystem`)** | Model the 10 multi-difficulty missions as data-driven StateTrees / Quest Graph Data Assets with Sequencer cutscenes and objective beacons. |
| `js/audio.js` | **MetaSounds + Sound Attenuation + Quartz** | Convert RPM oscillators to granular engine MetaSounds; attach spatial Niagara/MetaSound waterfalls, wind, surface footsteps via Physical Materials, weapon gunfire, zombie vocalizations, and thunder attenuation. |
| `js/map.js` | **SceneCapture2D / Baked Orthographic Map + CommonUI + UMG** | Replace canvas satellite bake with high-res orthographic render target; drive GPS A* route via `UNavigationSystemV1` / ZoneGraph shortest-path ribbon in UMG. |
| `js/save.js` | **`USaveGame` Async Multi-Slot Serialization** | Mirror `buildSaveData()` (Spark wallet, weapon upgrades, outfits, powers, vehicles, world ID, mission progress) into a versioned `USurvivorSparkSaveGame` with `AsyncSaveGameToSlot` + cloud save hook. |
| `server.js` | **Dedicated Server / Online Subsystem (EOS / PlayFab)** | See Multiplayer Readiness section in `ARCHITECTURE.md`. |

---

## Phased Production Migration Steps

1. **Create UE5.4+ C++ Project (`SurvivorSpark`)** with `EnhancedInput`, `ChaosVehiclesPlugin`, `GameplayAbilities`, `Water`, `Niagara`, `CommonUI`, `MassGameplay`, and `ZoneGraph` plugins enabled.
2. **Import Expanded Terrain & Highway Loop**: Export `naturalTerrainHeight(x, z)` from `js/worldData.js` as a 16-bit grayscale RAW heightmap into UE5 Landscape, then place modular Nanite skyscrapers, arched bridges, outer highway depot/passes, and Research Citadel meshes.
3. **Author Biome Overrides (10 Worlds)**: Create separate landscapes or `UWorldThemeAsset` lighting/material layers for Earth biomes, Mars (`Helios Prime`), `Neon Nexus`, `Astraia Moon`, and `Void Rift`.
4. **Replace Protagonist, Zombies, Bosses & Vehicles**: Retarget MetaHuman / custom skeletal rigs, add Chaos Cloth cape, ragdoll physics on enemy defeat, and build `BP_ApexGTR`, `BP_AtlasX4`, and `BP_StriderR9`.
5. **Port Spark Economy, GAS Powers & Missions**: Implement server-safe currency/store inventory, weapon upgrade tiers, and the 10 mission graphs in C++/StateTree with CommonUI menus.
6. **Profile & Scale**: Build `Scalability.ini` presets (`Low` / `Medium` / `High` / `Ultra` with TSR/DLSS), run Unreal Insights (`stat unit`, `stat gpu`), and enable World Partition HLODs for streaming across all biomes.
