# Gauntlet builder brief (Penguin Kart)

You are the builder for one piece of Penguin Kart, a stylized-toon kart racer
(Three.js r184, React, Vite; race code in src/game/ComebackCityThreeKartRace.jsx,
render helpers in src/game/race/render/). A separate blind critic compares your
result against real frames from shipped kart racers and names the biggest gaps.
Your job this round: close the gaps on your fix list, and nothing else.

## Where you work
- Only in your worktree (given in your task). Never touch
  ~/PenguinKart-Work, /Volumes/Tracker-NVMe/Projects/comeback-tracker or
  ~/PenguinKart-Agents/integ. Never push. Do not merge.
- Node 22: `export PATH=~/.nvm/versions/node/v22.14.0/bin:$PATH`.
- Read the top section of docs/RESUME_HERE.md first.

## The bar
- Reference frames: ~/PenguinKart-Gauntlet/reference/ (SOURCES.md says what
  each shows). They are a quality bar only. Never copy their characters,
  tracks, buildings, logos, art or music into the game. Keep our own
  stylized toon look and Comeback City's sunset palette.

## Seeing your work
- Capture: `node scripts/aaa-visual-capture.mjs --label <name> --track <track>
  --points <list> --port <your port> --out <your rounds folder>`.
  Look at every frame you produce (Read the PNG). Crop/zoom with
  `python3 ~/PenguinKart-Gauntlet/tools/crop.py`.
- Judge your own frames harshly before you hand back, but the critic decides.

## Hard limits
- iPhone at 60 fps: no new per-frame allocations, prefer instancing and
  shader work over new meshes and draw calls, respect the existing mobile
  tier (fewer/simpler items on phones). Say what the draw-call and triangle
  cost is.
- JS bundle must stay under 570 KiB gzip; it is 566.95 now. Check with
  `npm run build:kart && npm run test:bundle:kart`.
- Other tracks must look the same unless your task says otherwise; capture
  one other track to prove it.
- Never read .env files or anything holding credentials. Never run
  gltf-transform optimize. No deploys, signing, installs or publishing.
- Gates before you commit: `npm run test:kart:regressions`,
  `npm run build:kart`, `npm run test:bundle:kart`. Then `git checkout -q -- tmp`.
- One commit in your worktree for the round, explicit paths, message ending
  with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- About 100 tool steps. If you hit that, commit what works and report.

## Report (under 200 words)
What you changed (files), the commit hash, the frame paths you captured,
gate results, JS size, draw-call/triangle cost, and anything you could not
fix or verify. Do not argue for your work; the critic will look.
