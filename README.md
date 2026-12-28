# SURVIVOR SPARK

An original, realistic 3D open-world multi-universe action-adventure built with **WebGL2 / Three.js r160**, featuring PBR megascan-style textures, **10 genuinely distinct playable biome worlds** (`3200×3200m` heightmap generators), **Live 360° Character Customizer**, **dual currency (`🪙 Gold` + `⚡ Spark`) Store**, **AK-47M continuous full-auto combat & true 360° vertical aiming**, **Base Building**, **Skill Tree**, **Creature Ecosystem**, **Photo Mode**, **11 branching-choice missions across all 8 types**, and 3-slot offline saves.

> **Engine Scope**: This environment runs WebGL2/Node.js rather than Unreal Engine 5. See [`UNREAL_MIGRATION.md`](./UNREAL_MIGRATION.md) for the honest engine scope note and full UE5 C++/Nanite/Lumen/Virtual Shadow Maps/World Partition/PCG/MetaHuman/Niagara/Chaos migration path. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for system design, multiplayer readiness, and known limitations.

## Key Features
- **Animated Boot Flow**: Ken-Burns animated Loading Screen → Account Sign In / Create Account / Play as Guest Terminal → Clean Cinematic Main Menu (with quick Settings gear button, zero tech footer).
- **Live 360° Character Customizer (`K`)**: Real 3D hero spinning on a glowing holographic turntable with **4 playable characters** (`KAEL VANCE`, `MIRA SATO`, `DEV RAO`, `ARIA KHAN`), face & beard/scar styles, 4 sculpted 3D hairstyles, outfits, armor & core accent colors, cyber half-mask / elite visor helmet, backpacks, glider/energy wings, and emblem cape.
- **10 Genuinely Distinct Biome Maps (`3200×3200m`, `J` → Travel)**: Switching worlds physically regenerates the terrain heightmap, neutral/grass PBR maps, unique horizon landmarks, wildlife species, sky/fog, water/lava shader, gravity, and world map bake:
  - `Vanguard Valley` (lush hills, river gorge, Research Citadel, Living Forest abandoned camp & hidden cave arch)
  - `Red Canyon Badlands` (terraced flat-top mesas + giant desert stone arches)
  - `Frostpeak Tundra` (jagged alpine peaks, snow cover, crystal ice spires)
  - `Monsoon Harbor` (stormy coastal island + islets + working lighthouse)
  - `Verdant Overgrowth` (jungle hills, crater lakes, overgrown temple arches)
  - `Ember Caldera` (ringed volcanic crater cone + molten lava moat)
  - `Helios Prime` (Mars craters, low-G, pressurized colony domes)
  - `Neon Nexus` (angular megacity grid plateaus, glowing canals, holo spires)
  - `Astraia Moon` (stark lunar maria, overlapping impact craters, deep-space dish)
  - `Void Rift` (monolith sea plateaus + glowing alien rift crystals)
- **Full-Auto Combat & True 360° Aiming**: Single-click Pointer Lock, full spherical orbit (`[-1.38, +1.38]` pitch — aim straight UP at flying Sentinels or straight down!), optional aim assist toggle in Settings, **hold LMB for continuous full-auto firing** (`AK-47M Vanguard` 650 RPM, `MR-4`, `VX-9`, `PX-7 Plasma Rifle`, `M-12`, `SR-8 Rail Sniper`, `Energy Blade`), Frag Grenades (`5`), `Combo xN` streak counter, crisp `X` hitmarker, `Q` dodge roll, `Space` jump/climb, and `C` crouch/swim.
- **Dual-Currency AAA Store (`B`)**: Earn `🪙 Gold` and `⚡ Spark` from missions, kills, base income, Daily Free Gift, and Elite Pass tiers. Browse Featured showcase, Weapons (`Lv.1–5` upgrades), Outfits, Armor, Masks/Helmets, Backpacks/Wings, Vehicle Mods, and Consumables with inline tactical icons and live stat previews.
- **11 Missions Across All 8 Types + Branching Story Choices (`J`)**: `MAIN STORY`, `SIDE`, `RESCUE`, `EXPLORATION`, `INVESTIGATION`, `SURVIVAL`, `SECRET`, and `BOSS` encounters (Lunar Titan & Vexus — Apex Titan) with player decisions changing alignment (`Guardian`/`Renegade`/`Savior`/`Conqueror`) and rewards.
- **Advanced Open-World Systems**:
  - **Outpost Base Building (`Y`)**: 6 upgradable modules (`Core HQ`, `Armory`, `Med Bay`, `Defense Turret`, `Garage Pad`, `Solar Array`) that physically appear in 3D on the South Overlook ridge with passive income, nearby healing, and automated turret fire.
  - **Skill Tree (`U`)**: 9 nodes across 3 branches (`Combat`, `Survival`, `Tech`).
  - **Creature Ecosystem**: Biome-matched ambient wildlife (`stag`, `wolf`, `stalker`, `cyber_hound`, `void_ray`).
  - **Photo Mode (`P`)**: Free orbit angle, FOV, DOF blur, cinematic filters, and instant PNG download.
  - **Vehicle Garage (`G`), Inventory/Profile (`I`), Achievements, Settings (`O`) & World Map (`M`)**: 3 drivable vehicles (`APEX GT-R`, `ATLAS X4`, `STRIDER R9`), live biome-re-baked A* GPS map with red enemy blips, and 3-slot `localStorage` saves.

## Installation & Run

```bash
npm install
npm start
# Open http://localhost:3000
```

Works statically too (e.g., GitHub Pages) with zero required backend — guest login and 3-slot saves work offline automatically.

## Controls
| Key | Action |
| --- | --- |
| `WASD` / Arrows | Move / Drive |
| `Shift` | Sprint (on foot) / Nitro Boost (in vehicle, when owned) |
| `Q` | Tactical Dodge Roll (invulnerability frames) |
| `C` | Crouch |
| `Space` | Jump / Climb ledges / Handbrake Drift (driving) / Advance dialogue |
| Mouse (click canvas) | Full 360° Aim & Look (vertical straight up/down!) |
| `LMB` (hold) | Continuous Full-Auto Fire |
| `Z` / `X` / Wheel | Switch Owned Weapon |
| `R` | Reload |
| `1` / `2` / `3` / `4` / `5` | Dash / Medkit Stim / EMP Pulse / Recon Scan / Frag Grenade |
| `V` | Cycle Camera (`TPP` / `TPP Wide` / `FPP` Cockpit) |
| `F` / `L` / `H` | Enter-Exit Vehicle / Headlights / Horn |
| `E` | Interact (Garage, Clinic, Research Core, Base) |
| `B` / `K` / `I` | Store / 360° Character Customizer / Inventory & Profile |
| `U` / `Y` / `G` | Skill Tree / Base Building / Vehicle Garage |
| `J` / `M` | Missions & 10 Worlds / Interactive World Map (Click GPS) |
| `P` / `O` | Photo Mode (PNG Export) / Settings |
| `N` / `T` | Cycle Time of Day / Weather |
| `Esc` | Pause Menu |

## License & Original IP
Three.js r160 is MIT licensed. All characters, worlds, vehicles, enemies, missions, UI, textures, key art, and procedural audio are 100% original.
