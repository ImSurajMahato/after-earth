# Unreal Engine 5 Migration Path — AFTER EARTH: Citadel Protocol

## Honest Scope Notice

This remote development VM cannot run **Unreal Engine 5** (`UnrealEditor`, C++ shader compilation, Nanite virtualized geometry, Lumen hardware/software ray tracing, World Partition streaming, Chaos Physics, Control Rig, or MetaSounds).

In accordance with Section 2 of the project specification, this repository implements a **scoped, high-fidelity playable vertical slice in WebGL2 / Three.js r160** using real megascan-style PBR normal/roughness/emissive maps, dynamic sky/IBL reflections, procedural GLSL water/clouds, alpha-cutout botanical cards, sculpted vehicles, traffic/pedestrian AI, and a complete mission loop. It is a **playable web prototype**, not a compiled Unreal Engine 5 commercial binary.

---

## Subsystem-to-UE5 Mapping

| WebGL2 / Three.js Module | UE5 Equivalent System | Recommended Implementation |
| --- | --- | --- |
| `js/worldData.js` | **World Partition + Landscape Heightmap + Spline Roads** | Import 16-bit PNG heightmap (`1280×1280 m` scaled to `8×8 km` full map); lay out roads via `USplineComponent` / Landscape Splines; define POIs via Data Assets (`UPrimaryDataAsset`). |
| `js/textures.js` | **Material Instances + Virtual Texturing + Substrate** | Replace 512px JPG sets with 4K Quixel Megascans textures; wire `M_Landscape_AutoSlope` (slope-blended grass/rock/snow via `WorldAlignedBlend`), `M_Glass_CurtainWall` (parallax interior cubemap + night emissive mask), and `SkyAtmosphere` + `VolumetricCloud` replacing PMREM env map. |
| `js/world.js` | **Nanite Static Meshes + Lumen GI + Water Body River + Niagara** | Replace `InstancedMesh` pine cards with Nanite-enabled SpeedTree/Megascans conifers; replace `waterMat` GLSL with UE5 `WaterBodyRiver` plugin; replace scrolling waterfall planes & mist sprites with Niagara fluid/mist ribbons; replace line-segment rain with Niagara GPU rain particles + Wetness Material Parameter Collection (`MPC_Weather`). |
| `js/characters.js` | **MetaHuman / Skeletal Mesh + Control Rig + Groom Hair + Chaos Cloth** | Sculpt/import original protagonist in Blender/MetaHuman Creator matching the tactical hooded jacket reference sheet; drive walk/sprint/crouch/swim/aim blend spaces via `AnimBP` + Motion Matching / Control Rig IK; simulate the cape using **Chaos Cloth** (`ClothingAssetData`). |
| `js/vehicles.js` | **Chaos Wheeled Vehicle (`AWheeledVehiclePawn`)** | Configure `UChaosWheeledVehicleMovementComponent` with realistic torque curves, 6-speed gearbox ratios, suspension spring/damper travel, lateral Pacejka friction curves, tire slip VFX, and dynamic body deformation/damage states. |
| `js/ai.js` | **MassEntity Crowd/Traffic + ZoneGraph + StateTree** | Port `ROAD_NODES` / `ROAD_EDGES` into UE5 **ZoneGraph** lanes; spawn ambient vehicles & pedestrians via **MassEntity** (City Sample style) with LOD-based actor hydration and dynamic traffic light intersections. |
| `js/missions.js` | **Gameplay Tags + Quest State Subsystem (`UGameInstanceSubsystem`)** | Model mission acts as data-driven StateTrees or Quest Graph Data Assets with Sequencer cutscenes and MetaHuman facial lip-sync. |
| `js/audio.js` | **MetaSounds + Sound Attenuation + Quartz** | Convert RPM oscillators to granular engine MetaSounds (`WaveTable`/RPM crossfade); attach spatial Niagara/MetaSound waterfalls, wind by altitude spline, surface-aware footsteps via Physical Materials, and dynamic rain/thunder attenuation. |
| `js/map.js` | **SceneCapture2D / Baked Orthographic Map + CommonUI + UMG** | Replace canvas satellite bake with high-res orthographic render target; drive GPS A* route using `UNavigationSystemV1` or ZoneGraph shortest-path ribbon in UMG. |
| `js/save.js` | **`USaveGame` Async Multi-Slot Serialization** | Mirror `buildSaveData()` fields into a versioned `UAfterEarthSaveGame` C++ struct with `UGameplayStatics::AsyncSaveGameToSlot` + Steam/EOS cloud storage hook. |
| `server.js` | **Dedicated Server / Online Subsystem (EOS / PlayFab)** | See Multiplayer Readiness section in `ARCHITECTURE.md`. |

---

## Phased Production Migration Steps

1. **Create UE5.4+ C++ Project (`AfterEarth`)** with `EnhancedInput`, `ChaosVehiclesPlugin`, `Water`, `Niagara`, `CommonUI`, `MassGameplay`, and `ZoneGraph` plugins enabled.
2. **Import Terrain & City Blockout**: Export `naturalTerrainHeight(x, z)` from `js/worldData.js` as a 16-bit grayscale RAW heightmap into UE5 Landscape, then place modular Nanite skyscrapers, arched bridges, and Research Citadel kitbashed meshes.
3. **Replace Protagonist & Vehicles**: Retarget MetaHuman / custom skeletal rig onto UE5 Mannequin (`SK_Mannequin`), attach Chaos Cloth cape, and author three `WheeledVehiclePawn` Blueprints (`BP_ApexGTR`, `BP_AtlasX4`, `BP_StriderR9`).
4. **Add Lumen, Volumetric Fog & Ultra Dynamic Sky**: Configure dusk/sunset default preset, dynamic wetness `MPC_Weather`, and Niagara thunderstorm lightning/rain emitters.
5. **Port Gameplay & UI**: Implement C++ `AAfterEarthCharacter`, `UAEReconComponent` (abilities 1–4), `UQuestSubsystem`, and UMG/CommonUI widgets preserving the exact minimalist HUD layout.
6. **Profile & Scale**: Build `Scalability.ini` presets (`Low`, `Medium`, `High`, `Ultra` with TSR/DLSS), run Unreal Insights (`stat unit`, `stat gpu`), and enable World Partition HLODs for streaming beyond the Citadel Valley vertical slice.
