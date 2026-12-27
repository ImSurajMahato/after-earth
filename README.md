# SURVIVOR SPARK

An original, realistic 3D open-world multi-universe action-adventure built with **WebGL2 / Three.js r160**, featuring PBR megascan-style textures, **10 distinct playable worlds** (Earth biomes + Mars, Cyber Metropolis, Lunar Outpost & Void Rift), **`⚡ Spark` currency & Store**, **4 upgradeable weapons**, **6 outfits**, **6 level-gated powers**, **10 GTA-style missions**, zombies/brutes/Titan bosses, expanded outer highway map (`2000×2000m` terrain), dynamic day/night & weather, 3 drivable vehicles, A* GPS world map, and 3-slot saves.

> **Engine Scope**: This environment runs WebGL2/Node.js rather than Unreal Engine 5. See [`UNREAL_MIGRATION.md`](./UNREAL_MIGRATION.md) for the honest engine scope note and full UE5 C++/Nanite/Lumen/World Partition/Chaos migration path. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for system design, multiplayer readiness, and known limitations.

## Key Features
- **10 Playable Worlds / Universes (`J` → Travel)**: Switch live between **Vanguard Valley** (Earth), **Red Canyon Badlands**, **Frostpeak Tundra**, **Monsoon Harbor**, **Verdant Overgrowth**, **Ember Caldera** (molten lava river & lava falls), **Helios Prime** (Mars low-G), **Neon Nexus** (cyber rain night), **Astraia Moon** (lunar low-G), and **Void Rift** (alien bioluminescent dimension). Each re-themes terrain albedo, sky dome, fog, water/lava shader, waterfalls, gravity, moon/planet scale, weather, and vegetation.
- **Expanded World & Solid Collision**: `2000×2000m` valley with outer highway loop (`East Highway Depot`, `North Alpine Pass`, `Canyon Outpost`), steel arch bridges crossing the river, `260` instanced canyon boulders and cliff outcrops with solid rock colliders, and spring-arm camera sweep collision so neither the player nor the camera clips through rock or buildings.
- **`⚡ Spark` Currency & Store (`B`)**: Earn Spark by defeating enemies, grabbing crates/shards, leveling up (`+100 ⚡`), and completing missions. Spend Spark on:
  - **4 Upgradeable Weapons (`Lv.1–5`)**: `MR-4 Recon Carbine`, `VX-9 Storm SMG`, `M-12 Breacher Shotgun` (5-pellet), `SR-8 Rail Sniper`.
  - **6 Full Outfits**: `Tactical Recon`, `Street Runner`, `Desert Nomad`, `Crimson Ronin`, `Cyber Pulse Suit`, `Golden Sovereign`.
  - **6 Level-Gated Powers (`Lv.2–12`)**: `Sleight Reload`, `Bio Stamina Core`, `Titanium Plating` (+45 Max HP), `Spark Rounds` (blast kills), `Hyper Dash`, `Overcharge EMP`.
  - **2 Vehicle Mods**: `Plasma Nitro Boost` (`Shift` while driving) and `Reinforced Chassis` (-50% crash damage).
- **10 GTA-Style Missions (`J`) across Easy / Medium / Hard / Extreme**: Bridge checkpoint races + zombie clears, stormy harbor deliveries, overgrown plaza purges, Citadel Sentinel assault with Dr. Elena Lin, Red Canyon black-box ambushes, frozen convoy runs, Neon Nexus core heists, Martian low-G breakouts, and **Boss Raids** against **Lunar Titan** and **Vexus — The Apex Titan**.
- **Zombies, Brutes, Drones & Combat Feel**: Diverse balanced enemy tiers (`Infected Shambler`, `Runner Infected`, `Armored Brute`, `Sentinel Drone`, Titan Bosses) with `2× CRIT` headshots, floating damage numbers, muzzle flash, weapon recoil, hit flash/stagger, knockback, death collapse poses, `Q` dodge roll (invulnerability frames), and compact orbiting **OM-8** companion drone.
- **Character & Vehicles**: Athletic sprint/turn/aim/crouch/swim/dodge animation rig (`KAEL VANCE`, `MIRA SATO`, `DEV RAO` presets + clothes/hair customizer `K`) plus 3 drivable vehicles (`APEX GT-R`, `ATLAS X4`, `STRIDER R9`) with suspension physics, Meridian Auto Garage (`G`), Helios auto-refuel, and Aegis Clinic heal.
- **Dynamic Day/Night & Weather**: Day/night cycle runs automatically by default (`N` cycles presets, `T` cycles weather: `Sunny`, `Cloudy`, `Fog`, `Rain`, `Heavy Rain`, `Thunderstorm`) with wet road reflections, rain streaks, lightning flashes, and windshield rain in `FPP`.
- **Interactive World Map & 3-Slot Saves**: Expanded satellite minimap + zoom/pan full World Map (`M`) with A* road-graph GPS routing (`Click` to set waypoint) and 3-slot `localStorage` persistence (`survivor_spark_slot_*`).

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
| `Shift` | Sprint (on foot) / Nitro Boost (in vehicle, when owned) |
| `Q` | Tactical Dodge Roll (invulnerability frames) |
| `C` | Crouch |
| `Space` | Jump (on foot) / Handbrake Drift (driving) / Advance dialogue |
| Mouse / Drag | Orbit Camera (double-click canvas for Pointer Lock) |
| `RMB` / `LMB` | Aim / Shoot (tap or hold while aiming/locked) |
| `Z` / `X` / Wheel | Switch Owned Weapon |
| `R` | Reload |
| `V` | Cycle Camera (`TPP` / `TPP Wide` / `FPP` Cockpit) |
| `F` | Enter / Exit Vehicle |
| `L` / `H` | Headlights / Horn (in vehicle) |
| `E` | Interact (Garage, Clinic, Research Core) |
| `1` / `2` / `3` / `4` | Kinetic Dash / Medkit Stim / EMP Pulse / Recon Scan |
| `B` | Spark Store (Weapons, Outfits, Powers, Vehicle Mods) |
| `J` | Missions & 10 Worlds Switcher |
| `K` | Character & Clothes Customizer |
| `G` | Meridian Auto Garage |
| `M` | Interactive World Map (Click to set GPS waypoint) |
| `N` / `T` | Cycle Time of Day / Weather |
| `Esc` | Pause Menu |

## License & Original IP
Three.js r160 is MIT licensed. All characters, worlds, vehicles, enemies, missions, UI, textures, and procedural audio are 100% original.
