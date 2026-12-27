# AFTER EARTH — The Lost Signal

A cinematic open-planet survival exploration game that runs entirely in your browser.
Built for the CarryMinati game contest by **pearl Spark**.

## Play

Open the live build: **https://imsurajmahato.github.io/after-earth/**

Desktop + mouse + keyboard required (Chrome/Edge/Firefox recommended).

## Story

Year 2189. Earth is silent. Colony Kepler-9 went dark 47 days ago.
You are Recon Officer ARIA-7, dropped onto an alien world of violet dusk and drifting spores.
Salvage oxygen, recover the colony's final logs, and follow the signal to the last beacon —
where the truth about the colony, and about you, is waiting.

## Features

- Fully procedural alien planet: terrain, sky, twin moons, drifting spores, glow flora — zero external art assets
- First-person survival: oxygen, energy, vitals, sprint, jump, terrain collision
- 6 story logs, 8 oxygen cells, 2 relay beacons and a final signal with a cinematic reveal
- Dynamic objective compass with live distance tracking
- Procedural ambient soundscape: planetary wind, deep alien drone, beacon hum (WebAudio, no audio files)
- Glassmorphism HUD with low-oxygen danger state and vignette
- Runs on modest hardware — no build step, no install

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Shift | Sprint (drains energy) |
| Space | Jump |
| Esc | Pause |

## Tech

- Three.js r160 (vendored, MIT)
- Vanilla ES modules, no bundler
- Procedural terrain via custom FBM value-noise
- All audio synthesized at runtime

## Run locally

```bash
npx serve .        # or: python3 -m http.server
```

---

A game by pearl Spark (github.com/ImSurajMahato).
