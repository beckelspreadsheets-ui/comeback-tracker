# Gauntlet run: handoff (2026-12-15)

Penguin Kart visual gauntlet: Fable builders, fresh blind Opus critics (A/B against shipped kart racers, plus before vs after). Each winning round is one commit on `audit-fixes-2026-11-09`, pushed only after the full 19-gate battery. Read `PILOT-BRIEF.md` (what worked, traps) and `BRIEF-builder.md` (rules every builder follows) first.

Progress page (private artifact): https://claude.ai/artifact/UoGZkWGMVXpfUdxQR8tgoZ
The original run prompt stays on the first machine's Desktop (`Penguin-Kart-Icon-Art/GAUNTLET-PROMPT.md`), not in the repo.

## Where things are

| Branch | Head | State |
|---|---|---|
| `audit-fixes-2026-11-09` | see `git log` | Skyline rounds 1-4 landed; JS cap 580 KiB |
| `gauntlet/start` | be3f145e | `--start-shots` capture option only (regressions pass). No game change yet |
| `gauntlet/speed` | e8d14fc5 | Round 1, unjudged. Edge streaks from 75% of top speed, player tail-lamp ribbons and wheel wind streaks, bottom-third smear, wider and higher camera at speed. JS 569.44 (+1.74). Boost flame unchanged; capture never caught a real boost; faint ghost copies on kerb stripes from the smear |
| `gauntlet/road` | 47f87b49 | Round 1, unjudged. Detail texture (grain, cracks, patches, tyre marks, racing line), kerb joints and trim, barrier panels, denser worn paint, all four tracks. JS 568.81 (+1.11), images +0.147 MiB. Apron still plain; tyre marks faint on straights |
| `gauntlet/skyline` | 1ed4bf99 | Round 4, now cherry-picked onto the main branch |

The lamps piece has no branch yet. Speed and road each ran their own three gates; neither has had the full battery or a critic. Both branch from 565af737, so rebase onto the main branch before landing. Merge clash to expect: `gauntlet/speed` also edited `scripts/aaa-visual-capture.mjs` (adds `--boost N`), which `gauntlet/start` changed too (`--start-shots`).

## Skyline and infield (pilot): 4 rounds landed

Every round beat the one before it blind; all still lose to Mario Kart World / Tour. Round 4 (terraces, elevated line, far landmarks) beat round 3 in 3 of 4 fresh points and lost 0 of 2 to the bar (one "fairly close"). JS 568.54 KiB, desktop triangles about 2.18M. The round-4 fix switched off the monolith's scattered roadside globe lamps on Comeback City (draw calls 605 to 447).

Round 5 fix list (bar critic gaps plus leftovers), worst first:
1. Bridge stretch (around 80% of the lap) is empty beside the track: barrier, about 6 lamp posts, one banner, then the far skyline. The winner fills it with about 10 kinds of prop (hydrant, bins, taxis, barricades, carts, lights, crosswalk).
2. Skyline shapes are flat: about 80% plain boxes in 3-4 close orange-red values that fade into the sky; no setbacks, cornices or rooftop clutter. The gate at 58% is still fog-orange. Right tower near 80% has a warped, skewed window texture.
3. Signs too few and small (5-8% of frame width); lit windows barely brighter than the walls. Winner covers whole facades with glowing billboards.
4. Repeats: the same blocky tree about 7 times at even spacing, identical lamps, one-storey shops of one height.
5. Sidewalk reads as a flat mauve strip: no paving, kerb detail, drains or markings at speed.

## Wave 1 (owner approved: 4 pieces, about 50 runs)

Round-0 critics ran for all four; ours lost every pair. Fix lists, worst first, are in `WAVE1-FIXLISTS.md`. Ports: speed 5431, start 5441, lamps 5451, road 5461 (skyline 5421, integ 5411).

Boundaries between pieces: road owns the asphalt, markings, kerbs and barriers; speed owns speed effects and the camera as a function of speed; start owns the countdown, grid and start camera, and is the only piece that edits `scripts/aaa-visual-capture.mjs`; lamps owns kart lights and trails. Do not change steering, handling or physics.

JS allowances under the 580 cap: speed 2.5, road 2.0, start and lamps to be split from what is left (about 3 KiB after skyline round 4).

## How to resume on another machine

1. `git fetch origin` and check out `audit-fixes-2026-11-09` plus the `gauntlet/*` branches. Use Node 22.
2. Make an isolated gate clone and one worktree per piece; never run the battery in the main checkout (it rewrites tracked files under `tmp/`). After any gate: `git checkout -q -- tmp`.
3. Rebuild the reference folder from `REFERENCE-SOURCES.md` (every image URL is listed; the images are third-party screenshots and stay out of the repo). Expected layout: `reference/ref-01..12` and `reference/wave1/{speed,start,lamps,road}/`.
4. Pair tools are in `scripts/gauntlet/`: `blind_pair.py <ours> <other> <out_dir> <key_file>` (random A/B; keep the key file away from critics) and `crop.py <image> x0 y0 x1 y1 out [scale]` for checking faults.
5. Loop per piece: builder round, then two fresh critics (vs bar at points the builder was not told about, and before vs after). Land when before/after prefers the new build everywhere with no new glitch. Verify every critic-reported glitch with a crop, and check the previous round before blaming the current one.
6. Gates before every push: `npm run test:kart:regressions`, `npm run build:kart`, `npm run test:bundle:kart`, then `npm run test:kart:battery` (19 gates, about 12 min).

## Not tested

Everything above is desktop Chromium captures. Nothing has been measured or installed on a phone; the phone frame rate of the new city scenery is the biggest open risk. A phone install needs the owner's fresh yes, and the phone provisioning profile expires 2026-12-15.
