# Unreal Engine 5 Migration Path — SURVIVOR SPARK

## Honest Scope Notice

This remote development VM cannot run **Unreal Engine 5** (`UnrealEditor`, C++ compilation, Nanite, Lumen, Virtual Shadow Maps, World Partition streaming, PCG, MetaHuman, Niagara, Chaos Physics, Control Rig, or MetaSounds).

In accordance with Section 2 of the specification, this repository implements a **scoped, playable WebGL2 / Three.js r160 vertical slice & multi-world prototype**, NOT a compiled Unreal Engine 5 commercial binary.

---

## Subsystem-to-UE5 Mapping

| WebGL2 / Three.js Module | UE5 Equivalent System | Recommended Implementation |
| --- | --- | --- |
| `js/worldData.js` | **World Partition + Landscape + PCG Graphs + Splines** | Export each of the 10 biome heightmaps (`3200×3200m` scaled to `8×8 km`) as 16-bit RAW Landscapes; replace boulder/tree/grass loops with **PCG (Procedural Content Generation)** rules conditioned on slope, elevation & water distance; lay out roads/bridges via `USplineComponent`. |
| `js/worlds.js` | **Biome Data Assets + Sub-Levels** | Represent all 10 worlds as `UWorldThemeAsset` driving `MPC_Biome`, `SkyAtmosphere`, `ExponentialHeightFog`, `WaterBody` lava/ocean materials, Niagara weather, wildlife spawn tables, and `GlobalGravityZ`. |
| `js/textures.js` | **Material Instances + Virtual Texturing + Substrate** | Upgrade 512px JPG sets to 4K Quixel Megascans textures; wire `M_Landscape_AutoSlope` (slope-blended grass/rock/sand/snow), carbon-fiber weave `M_Armor_Carbon`, and dynamic emissive windows. |
| `js/world.js` | **Nanite + Lumen GI + Virtual Shadow Maps (VSM) + Niagara** | Replace `InstancedMesh` foliage/boulders with **Nanite** meshes; enable **Lumen** hardware/software GI and **Virtual Shadow Maps (VSM)** for crisp distant alpine & city shadows; move waterfalls, mist, dropship jets, and rain streaks to **Niagara** GPU emitters. |
| `js/characters.js` | **MetaHuman + Skeletal Mesh + Control Rig + Groom + Chaos Cloth** | Replace procedural hero/preset rigs (`kael`/`mira`/`dev`/`aria`) with **MetaHuman** or custom skeletal meshes; author 360° aim offset blends (`aimPitch`), climbing mantle Montage, Groom hairstyles, **Chaos Cloth** emblem cape, and Control Rig foot-IK. |
| `js/store.js` | **Gameplay Economy + Inventory DataTable + GAS + Base Subsystem** | Back dual-currency (`Gold`/`Spark`) catalog, `SKILL_TREE`, `BASE_MODULES`, `ACHIEVEMENTS`, and `ELITE_PASS_TIERS` with server-validated `UDataTable` assets and **Gameplay Ability System (GAS)** attribute effects. |
| `js/vehicles.js` | **Chaos Wheeled Vehicle (`AWheeledVehiclePawn`)** | Port `APEX GT-R`, `ATLAS X4`, and `STRIDER R9` to `UChaosWheeledVehicleMovementComponent` with torque curves, suspension travel, nitro thrusters, and Chaos destruction/damage states. |
| `js/ai.js` & creatures | **MassEntity + ZoneGraph + StateTree / Behavior Trees** | Port `ROAD_NODES`/`ROAD_EDGES` to **ZoneGraph** lanes; simulate dense traffic & pedestrians with **MassEntity**; drive biome wildlife (`stag`, `wolf`, `stalker`, `cyber_hound`, `void_ray`), zombies, Armored Brutes, Sentinels, and Titan Bosses via StateTree + EQS. |
| `js/missions.js` | **Quest State Subsystem + Sequencer + Branching Dialogue** | Model all 11 missions across 8 types (`MAIN STORY`, `SIDE`, `RESCUE`, `EXPLORATION`, `INVESTIGATION`, `SURVIVAL`, `SECRET`, `BOSS`) with StateTree objectives, Sequencer cutscenes, and branching alignment flags (`Guardian`/`Renegade`/`Savior`/`Conqueror`). |
| `js/map.js` | **SceneCapture2D / Orthographic Map + CommonUI + UMG** | Replace dynamic canvas re-bake with orthographic render targets per biome level; draw A* GPS route ribbons via `UNavigationSystemV1`. |
| `js/audio.js` | **MetaSounds + Sound Attenuation + Quartz** | Convert synthesized RPM engines, gunfire, full-auto cadence, footsteps, wind, rain, thunder, and ambient score to spatialized **MetaSounds**. |
| `js/save.js` | **`USaveGame` Async Multi-Slot Serialization** | Mirror `buildSaveData()` into versioned `USurvivorSparkSaveGame` with `AsyncSaveGameToSlot` + cloud backend sync. |
| `server.js` | **Dedicated Server / Online Subsystem (EOS / PlayFab)** | Authoritative auth, economy validation, and future multiplayer sessions. |

## Phased Production Migration Steps
1. **Create UE5.4+ C++ Project (`SurvivorSpark`)** enabling `EnhancedInput`, `ChaosVehiclesPlugin`, `GameplayAbilities`, `PCG`, `Water`, `Niagara`, `CommonUI`, `MassGameplay`, and `ZoneGraph`.
2. **Generate 10 Biome World Partition Maps** by exporting each heightmap mode from `js/worldData.js` and populating rocks/trees/flora with **PCG** graphs.
3. **Enable Nanite, Lumen & Virtual Shadow Maps (VSM)** with scalable `Low`/`Medium`/`High`/`Ultra` `Scalability.ini` tiers + TSR/DLSS.
4. **Retarget MetaHuman Heroes, Chaos Cloth Cape & Vehicles**, plus full-auto weapon AimOffset & climbing Motion Matching.
5. **Port Dual-Currency Store, Skill Tree, Outpost Base Building, Photo Mode & Branching Missions** to GAS + StateTree + CommonUI.
6. **Profile & Harden** using Unreal Insights (`stat unit`, `stat gpu`), HLOD streaming, and dedicated server validation for multiplayer.
