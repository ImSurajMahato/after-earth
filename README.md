# AFTER EARTH — The Lost Signal (v2)

A browser-based sci-fi survival action game. Original work by **pearl Spark**.

Play: https://imsurajmahato.github.io/after-earth/ (static) or the Heroku app (accounts + saves):
https://after-earth-3f8b21c9-890a484fce2d.herokuapp.com/

## v2 features
- 6-mission cinematic story campaign with dialogue and cutscene camera
- Third-person (TPP) and first-person (FPP) camera, press V; visible hands/arms + weapon in FPP, full character in TPP
- Articulated low-poly humans: ARIA-7 (player), OM-8 floating AI sidekick, Dr. Lin, wandering survivors
- Hostile "Shade" creatures with chase AI, plasma pistol combat, waves
- Procedural colony: 9 city blocks, lit towers, habitat domes, relay tower, roads, lamps, landing pad
- User accounts with auto-saving progress and a global leaderboard (Heroku Postgres or JSON fallback)
- Synthesized audio (no external assets), minimap, objective markers, quality toggle

Built with Three.js r160 (MIT). No copyrighted characters: all characters are original.

## run
`npm install && npm start` (or deploy to Heroku; nodejs buildpack). Static pages also work on GitHub Pages (accounts API needs the Heroku origin).
