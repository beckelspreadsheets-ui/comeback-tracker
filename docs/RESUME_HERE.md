# RESUME HERE — Penguin Kart game

## 2026-12-15 — gauntlet r4: Comeback City terraces, elevated line, landmarks

Comeback City only, `createMidGroundBelt.js` plus one option in the monolith
(`terrain: world.userData.groundTerrain`). Desktop Chromium captures only;
**phone frame rate and the phone tier's look are unmeasured**.

- The grey slope at 56-68% of the lap is the ground mesh climbing out of the
  valley (road at -26, ground back at 0 some 40 units past the flat band).
  Belt masses stood at 0 whatever the ground did, so they floated there and
  were buried on the hill. `groundAt` now stands every street-track mass on
  the terrain (lowest of five points), and where the ground climbs away from
  the road it is stepped into four planted terrace walls with window bays.
- Elevated line (`railAt`, the flat band's edge less 3): deck, pink light
  strip, piers every second slot and a three-car train every 70 slots, both
  sides, the whole lap bar the bridge. Ring masses keep outside it.
- Twelve far landmarks (`STREET_LANDMARKS`: twisted stack, gate, stepped
  pyramid; every 81 slots, 250 units out, on the side with room).
- Kerb: 13-slot uneven rhythm with jittered positions, round trees and
  cypresses (kit rows take a tenth value, a turn about the vertical),
  billboard and roof-sign artwork steps by 3 so neighbours differ.
- `atlasRect()` with no cell pointed at the contact-shadow cell, so every
  untextured box (posts, piers, trunks, neon) drew at a quarter of its
  colour. It now points at the white cell. Atlas meshes stay hidden until
  the texture has loaded.
- JS 568.47 of 570 KiB. Desktop triangles 2.10M -> 2.18M (2.16M after the
  fix pass), draw calls unchanged (605). Phones: no terraces, line or landmarks; fewer kerb props.
- Fix pass: the line moved out to the flat band's edge plus 16 (about 96
  from the centre, past the monolith's trackside buildings) and up to 28;
  ring masses keep their whole footprint outside it; shops stop at three
  upper storeys. Landmarks are dark with lit windows. The monolith's
  scattered roadside props (globe lamps, tree crowns, cones) are off on this
  track: they stood inside the shop row and showed over the roofs as floating
  lights. No shop stands in front of a district portal. JS 568.54 KiB, draw
  calls 605 -> 447.
- Not done: far-tower haze and the yellow rim are unchanged; landmarks more
  than about 500 units off still fade to the fog colour; nothing crosses the
  road except the four gantries.

## 2026-12-15 — gauntlet r3: Comeback City street atlas, real signs, gantries

Comeback City only. Desktop Chromium captures only; **phone frame rate and
the phone tier's look are unmeasured**.

- `src/assets/game/generated/street/cc-street.webp` (1024 square, 125 KB,
  drawn by `scripts/make-cc-street-atlas.py`, own names and marks only):
  8 billboards, 16 shop signs, 2 gantry banners, paving flags, wall, two
  shopfront glass cells, door, awning, leaf, wood, painted kerb, contact
  shadow. The street mesh and the neon mesh both sample it through a
  per-instance rectangle (`aAtlas`, `atlasRect`, `atlasMaterial` in
  `createMidGroundBelt.js`); the monolith passes the URL as `streetAtlas`.
  The cell layout in the script and `atlasRect` must stay in step.
- Kit: seam boxes, bollards, hydrants, bins, barriers and news boxes are
  gone. Kerb rhythm is lamp, tree, lamp, billboard; shop side is planter and
  bench. Shops have recessed glass between piers under a signed fascia.
- Four gantries over the road (lap marks 0.085, 0.245, 0.525, 0.885).
- Far towers take a per-building share of the foot haze.
- JS 567.69 of 570 KiB. Desktop triangles 2.32M -> 2.10M, draw calls
  unchanged (605). Phones skip contact patches, planters and benches.
- Not done: trees are still stacked boxes; far skyline rooftop detail and
  rim colour are unchanged; the atlas is black until it has loaded.

## 2026-12-15 — gauntlet r2: Comeback City street, shop row and skyline depth

Comeback City only (`createMidGroundBelt.js`, one palette number in
`comebackCity.js`). Desktop Chromium captures only; **phone frame rate and
the phone tier's look are unmeasured**.

- Pavement is raised 1.4 over the road so it shows above the barrier, with
  kerb stone, furnishing strip, paver bands and seams. Every 12 units a kerb
  prop (lamp, bollards, tree, hydrant and bin, striped barriers) and a
  shop-side prop (planter, bench, mailbox and news boxes); each gets a dark
  contact patch from `put`. Barrier height itself is unchanged: the slogan
  boards are fixed to it.
- Shops roll storeys (1-5), depth, frontage, setback, wall colour
  (`STREET_SHOPS`), stepped upper floors and roof line; each has glazed bays,
  a door, an awning and a sign.
- Window grid: a negative cell count is a cell WIDTH in world units, so both
  faces of a long box get the same pane size. Lit panes have a blind.
- Skyline: landmark rolls are dark, fully lit, crowned towers
  (`tower`), mass rings are denser, the far ring is lit, far masses fade to
  the fog colour at their feet (`baseHaze` / `uBeltHaze`), painted far plate
  haze 0.46 -> 0.26. Grandstand structure is lighter than the buildings.
- The belt shader's GLSL comments moved out of the template strings (they
  shipped in the bundle). JS 567.35 of 570 KiB. Reported triangles per frame
  1.92M -> 2.32M on desktop, draw calls unchanged.
- Not done: shops still stand in front of the diner at 8% of the lap.

## 2026-12-15 — gauntlet r1: Comeback City street kit and skyline

Comeback City only, all in `createMidGroundBelt.js` (`street: true` tuning)
plus one ground shader. Desktop Chromium captures only; **phone frame rate
is unmeasured**.

- Verge: kerbed sidewalk both sides of the lap, lamps, planters, benches,
  bollards, roadside signs (`STREET_KIT` box tables) and a shop row with lit
  shopfronts, neon fascias and awnings. One new instanced mesh; the neon
  parts ride in the existing crown mesh. The kit stands at the road's height
  and skips the bridge band. Phones get the pavement, lamps, planters and
  half the shops.
- Ground: `ground-paving-v1` injection (`palette.ground.paving`): lots, kerb
  lines, slab joints, faded with distance.
- Towers: all blocks now (no fins), eight tower outlines, teal/magenta tint,
  small framed panes with floor lines, podium with shopfront and marquee.
- The painted near backdrop strip (`cc-near.webp`, the repeated curved fins)
  is off on this track (`palette.backdropNear: false`). Net draw calls: 0.
- JS 569.0 of 570 KiB: about 1 KiB left.

## 2026-12-11 — visual slice: wet road on Comeback City, lit Hero Kart lamps

Owner asked for a visual audit, then approved a first slice. Choices made:
keep the toon style, hold iPhone at 60 fps, keep JS under 570 KiB (now
566.7). Desktop Chromium only; **phone frame rate is unmeasured**.

- `c4a7d151` road: `road-wet-streaks-v1` injection in the monolith's
  `addTrack`, Comeback City only (`palette.roadWet` overrides). Tuned over
  five capture rounds; too strong reads as zebra stripes, the sun colour
  alone reads as dirt.
- `e421c6ac` lamps: `kart_lib.mat(glow=True)` stamps 2 in `_PAINT_PROTECT`;
  `toonRimShader.js` adds the lamp colour. Only the Hero Kart has it. Other
  karts need a full `build.sh` rebuild each (see the kart-revamp README).
- skyline towers (owner picked "Skyline and infield kit" next): Comeback
  City blocks in `createMidGroundBelt.js` are one of five box-stack towers
  (`TOWERS` table) instead of one box; phones get two. Not Blender: the belt
  is an instanced shader system, so a table of boxes costs 0.3 KiB of JS and
  no draw calls. Still weak: big square windows on the nearest towers, bare
  infield ground. JS 566.95 of 570.
- **Soak gate flake, unexplained:** inside the full battery the soak failed
  on 2 of the 3 runs on 2026-12-11 (and once on 2026-12-08) with the same
  signature: heap steps 25.7 -> ~49 MiB at race 6 and stays there (one
  retained race, "max retained 2"). Run alone it passed 5 of 5, growth
  1.1 MiB. Not traced; it predates this work. Worth finding before release.
- Audit conclusions: keep Three.js; most requested effects already exist.
  Kart paint already has three highlight terms; the chase camera looks at
  the shaded rear, so they rarely show.
- Remaining plan, in order: speed read from about 75% of top speed;
  start-grid camera (a rival hides the player); skyline and infield kit
  (weakest area); lamps on the other ten karts; brake response on lamps.
- Capture harness: `node scripts/aaa-visual-capture.mjs --label x --track
  comeback-city --points 0.24,0.44,0.52`.

## 2026-12-09 — phone steering: Classic was unplayable on touch; steering help, tested with simulated thumbs and audited three times

**Read this before touching steering again.** The owner played Classic Mix
on the iPhone on 2026-12-08 and it was unplayable: "still SUPER hard to be
able to handle it tilt didnt seem to work and turning turns you way too
fast", then, after a sensitivity pill, "you just hit the sides non stop as
you turn ... we went from way too easy to way too hard". When a first
steering help was offered minutes later: **"I feel like you keep fixing this
too fast instead of testing it and making sure it relates to other phone
games"**, and then "lets make checks, audit them before i keep trying on
mobile". So: no phone install of a steering change without the checks below.

**The owner has NOT tried any version of the steering help.** The phone has
the build of `8d65074a` (first version of the help; installed 2026-12-08,
free-account profile expires 2026-12-15). The current code is newer and has
not been installed. A new install needs the trust step on the phone if iOS
refuses to launch (Settings > General > VPN & Device Management > Apple
Development row > Trust; the phone must be online).

### Why it was unplayable

Retro and Classic Mix are a free kart: it turns for as long as any steer is
left and nothing points it back down the road. On touch the throttle is
always down and a thumb or a tilted phone has no centre. Mario Kart Tour,
KartRider and Beach Buggy Racing 2 all auto-accelerate too, and all pair it
with steering assistance (MKT: always some, strength adjustable; KartRider:
auto-steer to the centre). Ours had the auto-throttle and none.

### What is in the code now

- **Help pill** (Retro / Classic Mix on touch): Light (default) / Full / Off,
  saved in `cc-kart-steer-help`. `classicTouchHelpYaw` in
  `src/game/race/classicHandling.js`:
  lining up with the road when the steer is eased off; a wall guard; a
  **leash** (the nose cannot be steered more than ~28 degrees off the road's
  direction); a **swing back** when well off line (tops up the player's own
  steer, never adds to it); on Full only, a lean back to the middle on
  straights. In a power slide only a slide guard runs (it opens the arc; it
  does not stop a slide held into a wall).
- **Steer pill**: Low / Med / High thumb and tilt reach, default **Med**,
  saved in `cc-kart-steer-sensitivity`.
- **Tilt pill** says "Tilt: no signal" if no motion reading ever arrives;
  test builds show the wheel angle and steer. The app wrapper grants motion
  access itself, so iOS shows no permission box; that is normal.
- Flick-to-drift is judged in thumb travel from where the thumb landed, at
  the High reach, so a quick steer is not a flick on any level. A deliberate
  flick on Med now needs 67 px at 2.0 px/ms (was 48 px at 1.4).

### The checks (run all of them before any steering change goes to the phone)

- `npm run probe:touch-thumb` / gate `scripts/test-kart-touch-thumb.mjs` (in
  `test:kart:regressions`): headless Classic model, four tracks, driven by a
  wobbly thumb (looks 0.8 s ahead, reacts 0.3 s late), a careful one, a
  **jabbing** one (full lock or nothing), nobody, and a competent driver.
- `npm run build:kart && npm run probe:touch-thumb:live`: the same drivers in
  the real built game through pointer / motion events (`--only=`, `--trace`).
  About 30 minutes for the whole matrix. No assertions; read the rows.
- Unit checks in `scripts/test-classic-handling.mjs` ("touch steering help")
  and `scripts/test-kart-steer-sensitivity.mjs` (flick scaling).

Measured, per lap, Classic at 100cc:

| | Off | Light | Full |
|---|---|---|---|
| Wobbly thumb, wall hits (headless) | 43-68 | 3-4 | 2-4 |
| Jabbing thumb, wall hits (headless) | 120+, no finish | 1-3 | 1-2 |
| Wobbly thumb, real game | 60-67 | 3-5 | 2-3 |
| Jabbing thumb, real game | 95-101 | 3-5 | not run |
| Tilt, real game | 59-77 | 4-5 | not run |
| Kart nobody steers, lap | 97-114 s | 74-96 s | 51-54 s |

The first version of the help (`8d65074a`, what is on the phone) took 13-53
wall hits a lap from the jabbing thumb in the real game. The leash and swing
back are what fixed that.

### What three audits found, and what is still true

Fixed: accidental flick-drifts on Low; a false drift when the sensitivity is
changed mid-drag; a cliff where a light steer back turned the kart less than
half as fast as no steer; the Tilt readout re-rendering twice a second; a
lean to the middle that made Light drive itself (the gate caught it).

**Still true, by design or unfixed:**
- Light is forgiving of the WRONG input too: a driver jabbing at random still
  laps in 62-69 s against ~54 s. Only a kart with no input at all does badly.
- **Full drives itself** (an unsteered kart laps as fast as a driven one).
- Light is worth time to a competent driver: 2.1 s a lap on Comeback City,
  1.0 s on Penguin Village, under 0.7 s on the others. Helped and unhelped
  runs share records and ghosts.
- A driver that never brakes still takes 2-4 hard wall hits a lap, and Light
  scrapes the wall 0.2-1.6 s a lap.
- The models are a delayed controller, not a person. Neither drifts, and the
  headless one has no rivals or items. The unhelped numbers swing a lot with
  the assumed reaction time (21 hits at 0.2 s, 112 at 0.4 s); the helped
  ones do not. Only Comeback City was run live.
- Simulated only, NOT built: press-left/right steering (looked worse on this
  model) and slowing near walls (a small gain, only on top of the help).

### Next

1. Owner tries Classic Mix on the phone with Help Light / Steer Med, thumb
   then tilt, and says how it felt. Ask first, warn about the codesign
   keychain prompt, fresh yes for the install.
2. From that: is Light too easy or still too hard; should Full exist; should
   helped times have their own records.

## 2026-12-08 — time trial medals, rival drivers, Halving Canyon merged as preview

Battery **19/19** on `7223ba4b` (desktop Chromium; the new gate is
`npm run test:kart:time-trial`). JS gzip 561.24 of **570** KiB (owner raised
560 -> 570 on 2026-12-08, asked directly). Nothing here has run on a phone.

- **Time trial**: live gap to the chased ghost (plate above POSITION, lap
  split in the lap banner) and bronze / silver / gold staff ghosts on the
  three shipped tracks, Assisted only. Gold is the autoplay's lap, silver and
  bronze the same lap slowed 6% and 15%; no person has tried them. Files are
  fetched per track; regenerate with `npm run generate:staff-ghosts` after
  `build:kart` whenever a track's geometry changes
  (`scripts/test-kart-staff-ghosts.mjs` fails on a stale one, and will fail
  for Halving Canyon the day it leaves `PREVIEW_TRACKS`).
- **Rival drivers** (`src/game/race/rivalDrivers.js`): seeded per-rival
  styles, lines, mistakes, item intent and slipstream. Classic rival order
  changes up about a quarter; Assisted unchanged (the band dominates).
  Classic pace went one more step down with it: Retro 0.89 / 0.85, Mix
  0.88 / 0.87 (50cc / 100cc). Noisy data; `?rivalSeed=N` pins a race.
- **Halving Canyon** is merged but hidden (section below). Owner 2026-12-08:
  keep it, polish the weak spots (tunnel, gold spires, esses, horseshoe
  landmark, menu art): done, see below.
- **Hero Kart and Ice Sled rebuilt and swapped in** (owner 2026-12-08, from
  the pictures): Hero Kart = round two (the same buggy, faceted), Ice Sled =
  round ONE (the blue-and-white bobsled; the owner preferred it to the
  ice-look round two, which stays at
  `~/PenguinKart-Revamp/icesled-v2/.../out/ice-sled-v2.glb`). Every kart is
  script-built now; `UNTOUCHED` in test-kart-paint-protect is empty.
- **Halving Canyon polish merged** (tunnel, trestle, the Halvings, hairpin,
  strata, sepia menu backdrop); still preview-only. JS gzip 564.01 of 570.
- **Battery on `936642e7`: 18/19.** Soak failed once (heap 26 -> 49 MiB at
  race 9, a second GL context retained through 8 settle passes), then passed
  twice re-run alone (growth 1.1-1.2 MiB). Treated as a collection-timing
  flake under load, not proven; watch it.

## 2026-12-07 — fourth track: Halving Canyon (PREVIEW, not in the cup)

Branch `work-track4`. A red-rock mining gulch in clear daylight, the one
track that is not a dusk. Key `halving-canyon`, 11,076 units, 9 corners.
Hidden like Satoshi Summit was: in `PREVIEW_TRACKS`
(`src/game/race/tracks/index.js`), so the setup screen lists it only behind
`?previewTracks=1`, the Grand Prix does not include it, and
`?track=halving-canyon` races it directly. **The owner has not approved it.**

- Layout and data: `src/game/race/tracks/halvingCanyon.js` (the lap is
  described at the top of the file). The rim is a plateau 36 above the canyon
  floor, made of terrain bands that cross the lap line, and the trestle
  stands on it (`bridgeBand.base`, new in `groundTerrain.js`; the other
  tracks leave it out and are unchanged).
- Look: no new files and no images. `summitDressing.js` and
  `summitBackdrop.js` take a theme (the `SUMMIT` / `CANYON` tables at the top
  of the dressing); the canyon adds mesas, cacti, a two-tier butte under the
  coin tower and a row of mining rigs. Belt, grade, haze, barrier colours and
  the setup stage have a `halving-canyon` entry each.
- Fixed on both wilderness tracks: crevasse spires no longer come up
  through the bridge deck (they did on Satoshi Summit too).
- To put it in the cup: move it from `PREVIEW_TRACKS` to `KART_TRACKS`, then
  the picker grid (`length % 3`), the soak and playable-proof track lists,
  the store text ("three big tracks") and the store shots all need a look.
- Art polish pass (2026-12-08, after the owner saw the first pictures): all in
  the `canyon` branches of `summitDressing.js`, still no images. Shaft 21 is
  a closed timbered tunnel through a ridge (unlit lining painted in
  lamp-light, one multiply sheet dims the road and leaves a pool per
  lantern); Gulch Trestle has timber bents, a truss up the launch, a sign
  arch and lantern posts down the landing; the seam's spires are dark
  boulders with gold crystal tips; the Horseshoe shows THE HALVINGS, four
  coins on hoodoos just inside the road, each smaller than the last (the
  tower at its centre is square to the camera all the way round, so it can
  never be in frame); Pickaxe Hairpin has a giant pickaxe and the LIQUIDITY
  POOL water tower; the rattlesnake has fences, barrels, claim signs and
  mid-ground mesas. Rock carries a painted strata strip; the belt drops its
  shards (orange pyramids) on this track. Every timber beam is one merged
  mesh and every sign one mesh on one atlas: scene draw calls 341 -> 347.
  The menu page reuses the village backdrop through a sepia filter.
- Owed: its own music bed (it plays Comeback City's; prompt in
  `scripts/elevenlabs-plans/beds.json`), menu art of its own (stage and menu
  page both borrow Penguin Village's plate through a CSS filter), and a
  phone run. JS gzip is 559 KiB with it in (this branch alone).

## 2026-12-07 — touch controls: tilt, flick, a browser gate (read first)

Battery: **18/18** on the Retro retune commit, the last code change of the
day (desktop Chromium). Bundle: images 2.12 of 2.5 MiB (the two new webp
thumbnails replaced larger pngs).
**Nothing in this section has been on a phone.** The phone's last install
(e8977fb7, 2026-11-27) expired about 2026-12-04; the owner never reported
how it played.

What the owner said on the phone (2026-11-25, two installs): "the turn to
drift is way too aggressive", "the tilt barely works to control the cart
even at 50CC", then after a first fix "tilting doesn't even seem to work at
all" and drift "Still too aggressive". On 2026-11-27 the owner said they
play **Retro and Classic Mix**, not Assisted.

Fixed since, in order. Each is a reasoned cause, none confirmed on a device:
- `dbf68faa` tilt reads the wheel angle in the screen plane, not the lift of
  the long edge (under-read when the phone is leaned back).
- `8242dabc` a saved "Tilt on" re-asks iOS for motion access on the first
  touch of a new launch (iOS forgets the permission; the toggle read "on"
  with no readings). Best explanation for "doesn't work at all".
- `686c5093`, `e8977fb7` softer Classic power slide (swing 0.32 / 0.68 /
  1.55 rad/s out / centred / in).
- `aee82c14` Assisted drift can be steered. A guess made before the owner
  said they do not play Assisted; ask whether to keep it.
- `09704b95` which way round the phone is held comes from gravity, not
  `screen.orientation`. On desktop Chromium a landscape window reports
  angle 0 and the old code then steered by leaning the phone back and
  forth. In the iOS 27.2 simulator the app's web view reports 90 /
  landscape-primary, so this was probably NOT the phone's problem; it is
  robustness. The soft-lock rule was the opposite sign of the angle rule
  for the same pose and now agrees with it.
- `bd6c768c` a quick thumb steer no longer starts a drift. The flick was
  judged on one pointer step; now 48 px at 1.4 px/ms inside 80 ms, one
  direction (`race/touchFlick.js`). My reading of "the turn to drift is way
  too aggressive".
- `cd36c1be` Classic squares the
  stick and tilt has its own curve; multiplied, 15 degrees of tilt asked for
  12% of the turn. Tilt now asks Classic for the same share as Assisted.
  The thumb stick still gets both curves; not changed, ask the owner.
- `e72e7529` **new gate `npm run test:kart:touch-controls`**, in the battery
  (18 gates now): tilt both ways round with no orientation API, the motion
  permission re-ask, thumb over tilt, quick steer against flick, tilt in
  Retro. It fails 11 checks on the code before `09704b95`.
- `81190653` setup stage draws only when visible and at most 60 frames a second (was
  every display frame, 120 on the phone, even scrolled off screen).
- `1b2fdd1e` store slots 4 and 6 re-taken with Block Reward v3.
- `18e772c1` test builds print one `[screen]` line at launch (orientation,
  window size, pointer, whether motion needs asking).
- Thumb stick in Retro and Classic Mix gets one curve, not two (owner
  2026-12-07: "Too weak, then sudden"): half a drag is about 40% of the
  turn, was a sixth.
- **Miami Cruiser and Ice Racer rebuilt by script** and swapped in (owner
  picked "Both" from the before/after pictures, 2026-12-07). Nine karts are
  rebuilt now; only the Hero Kart and the Ice Sled are older models. Known
  weak point: the Ice Racer's rear view is busy.
- Store slots 2-9 re-taken with the new karts (sheet on the Desktop:
  `Penguin-Kart-Icon-Art/store-set/store-set-2026-12-07.jpg`).
- **Retro rivals retuned** for the softer slide: 50cc 0.94 -> 0.90, 100cc
  0.89 -> 0.86 (`?classicPace=` tries a value; table in
  docs/CLASSIC_HANDLING.md). One run a value, noisy. Mix unchanged.
- Owner 2026-12-07: keep the Assisted drift change (`aee82c14`).

Reading the phone's console works (tried in the simulator): launch with
`xcrun devicectl device process launch --console --terminate-existing
--device 00008160-0016112018A1400A com.showcasedesigns.penguinkart.dev`
(phone plugged in and unlocked) and JS lines arrive as `⚡️  [log] - ...`
about ten seconds after launch. Simulator: `xcodebuild ... -sdk
iphonesimulator -derivedDataPath .dd-sim CODE_SIGNING_ALLOWED=NO build` in
`~/PenguinKart-PhoneBuild`, `xcrun simctl install`, `xcrun simctl launch
--console-pty`. No signing, no prompt. The simulator has no motion sensor.

Next with the owner at the Mac: warn about the codesign keychain prompt,
install, launch with the console, have them race Retro with Tilt on and try
a quick steer and a flick, read the `[tilt]` lines, then ask how tilt and
drift feel (AskUserQuestion).

## 2026-11-24 — soak gate fixed, Block Reward rebuilt, store shots re-taken (read first)

Battery on this state: **17/17** (desktop Chromium). Bundle: images 2.283 of
2.5 MiB, JS gzip 552.96 of 560 KiB. Nothing from 2026-11-19 or today has run
in the simulator or on a device.

- **Soak gate (87b1585e):** the 2026-11-19 "unreliable soak" was the gate
  counting Playwright's own references, not a leak. A Playwright click keeps
  the element it clicked; the detached button's React props lead back to the
  closed screen. Every click and wait is now in-page, and one settle step
  (menu re-render + more GC, lowest reading kept) covers both the context
  count and the heap. Limits unchanged (2 retained contexts, 3 MiB). Same
  build, ten races per run: old gate failed 2 of 3, final gate passed 10 of
  10 and again in the battery. The soak paragraph in the 2026-11-19 section
  below is superseded.
- **Setup screen on a phone held sideways (85b0303b):** header folds to one
  line and the stage is 240px at max-height 520px, so the whole kart is above
  Start on the first view. Checked at 932x430 and 667x375.
- **Seth's racer colour (0ddbb700):** ice cyan #1bb4ea (owner), was purple.
- **Block Reward v2 (20f1cf2c):** rebuilt through the kart-revamp pipeline
  (`build_blockreward.py`); gold coin wheels, marks, chart and lamps are
  paint-protected. Seven karts are rebuilt now. The owner has NOT yet looked
  at it: picture at `~/Desktop/Penguin-Kart-Icon-Art/kart-revamp/blockreward-before-after.jpg`.
  Weak points noted by the build: the picker thumbnail's wheel coins read
  pale, and the chart arrow only shows from behind.
- **Block Reward v3 (34060896, 2026-11-25):** owner said keep it but improve:
  gold-on-gold coins (no white mark), chart arrow on both spoiler faces and
  the doors, bigger hood coin, fender stripes. Battery 17/17 with it in.
  Store slots 4 and 6 still show v2.
- **Phone (2026-11-25):** test variant of the store build at 45a8e79c
  installed on the owner's iPhone 18 Pro Max from `~/PenguinKart-PhoneBuild`
  (free install, expires about 2026-12-02). The install command reported
  success; the owner was trusting the developer profile and had not yet
  reported it running. It has Block Reward v2, not v3.
- **Store set (33e50a8c):** iPhone slots 2-9 re-taken on this build; slot 1
  (key art) and the iPad folder unchanged. Order still not confirmed.
- **Owner: Pixel Pickup cargo stays as is** (all cubes keep their colours).

Open, in order: phone reinstall when the owner says (the free 7-day install
from 2026-11-13 has expired; warn before the codesign keychain prompt), then
the steering feel report and the four tuning races; owner's look at Block
Reward and the store order; Miami Cruiser and Ice Racer are the two karts not
rebuilt or judged; paid Apple Developer account before submission.

## 2026-11-19 — new icon, store set, setup screen, six rebuilt karts

Working clone: `~/PenguinKart-Work` (durable; the old scratchpad was wiped by
the macOS temp cleaner). Kart rebuild clones: `~/PenguinKart-Revamp/<kart>`.

Owner decisions today, all approved from pictures on the desktop:
- **App icon and store slot 1:** chubby Seth in the white kart
  (`scripts/blender/key-art/white-kart-chubby-seth-hero.py`).
- **iPhone store set:** key art first, then eight gameplay shots;
  `01-race-setup` left out. Order not confirmed by the owner.
- **Setup screen:** showroom staging (low front view, platform, reflection,
  blurred track art). The Ice Sled now stands on its runners.
- **Starting karts:** Seth starts in the Ice Sled, T Clow in the Hash Runner.
- **Six karts rebuilt by script** (`scripts/blender/kart-revamp/`, contract in
  its README): Hash Runner, Cold Wallet, Ice Block, Node Runner, Pixel
  Pickup, Sat Stacker. Kept as they were: Block Reward, Hero, Ice Racer, Ice
  Sled, Miami Cruiser.
- **Ice Sled:** the penguin face sculpted into its seat was removed.
- **Keep gold gold:** rebuilt karts carry a per-vertex `_PAINT_PROTECT` flag,
  so coins, brass and lamps are not recoloured by the racer wash or bought
  paints. Older karts have no flag and behave as before (Block Reward's gold
  wheels still take the wash).

**Soak gate is unreliable, and was before today.** It counts retained WebGL
context objects with a limit of 2, and the normal state after a quit is
already 2 (live menu stage + the race just quit), so one late collection
fails it. Measured 2026-11-19, one run at a time: commit 4a45f4ca (before
today's stage work) failed 2 of 5; the stage + Hash Runner state failed 0 of
5 in that series but did fail in other runs. On the final state of this push
the battery was 16/17 (soak: max retained 3), and the soak gate alone then
gave one more failure and one pass. Live contexts were 1 and heap growth about
1 MiB over ten races in every run. A heap snapshot at a failing sample showed
no reference chain to the lost contexts. Not proven: what keeps the just-quit
race counted. Evidence: `~/PenguinKart-Revamp/soak-*.log`, `diag*.log`. Open
decision for the owner: fix the race teardown so the baseline drops to 1, or
change how the gate counts. The limit has not been loosened.

**Tested:** desktop Chromium only. Nothing from today has run in the
simulator or on a device. The phone still has the 2026-11-13 build, whose
free install expires about 2026-11-20. No install was done (owner: later);
warn about the codesign keychain prompt before any install.

Still open: owner's Twitter links for Seth references; feel report on thumb
and tilt steering; the four tuning races; screenshot order; the store
gameplay shots still show the old karts and the old setup screen and need
re-taking.

## 2026-11-13 — first phone feedback, steering softened, new app icon (read first)

Audit section 16 has the detail. The owner played the phone build for the
first time on 2026-11-12: steering was "SUPER hard" and tilt "turned way too
fast". Three steering changes followed (tilt reading folded and softened,
firm drift flick as the default, longer and gentler thumb drag). The owner
has **not yet said how the new build feels**, and the four tuning cells are
still unplayed; no rival pace value has changed.

New app icon: the owner rejected three script-built concept karts as cheap,
then picked a full Blender Cycles render of Seth in a white kart
(`scripts/blender/key-art/white-kart-hero.py`, no external assets). Pictures
and scripts are also in `~/Desktop/Penguin-Kart-Icon-Art/`. The owner
prefers the Seth from the purple render; a version of the white scene with
that Seth is being made for the owner to approve before it replaces the icon.

On the phone: the store-test build of 1bf64308 (free Personal Team install
of 2026-11-13, expires after 7 days). The install command reported success;
the owner had not yet seen it on the home screen. A phone build raises a
macOS keychain prompt from `codesign`: **warn the owner before starting one**.

Safari testing without a reinstall: a web build served from
`~/PenguinKart-Safari/site` with `/usr/bin/python3 -m http.server 8765`;
the phone opens `http://<this Mac's address>:8765` on the office Wi-Fi.
Never checked from the phone; stops on reboot; rebuild and recopy after any
change.

Owner rules added on 2026-11-13: every question goes through the
AskUserQuestion tool; warn before anything that can raise a keychain or
password prompt (both are in the owner's global CLAUDE.md).

Later on 2026-11-13 (owner's answers): the white kart picture with the new
Seth and feet tucked in ("white3", previews in `docs/key-art/`) is approved
as the next icon **after Seth's head is made smaller**; that render
("white4") was in progress when this was written and exists only on the
owner's Mac. The same scene at 2868 x 1320 and 2752 x 2064 is approved as
the first App Store picture. The owner likes every gameplay screenshot
except `01-race-setup` ("cheap looking cart", the in-game Hash Runner on the
setup stage): leave it out of the store set. Whether to improve the in-game
kart itself has not been asked yet. Scripts: `scripts/blender/key-art/`.

Next: finish the smaller-head render, show the owner, then build the icon
from it (gates first, and read the result before committing); assemble the
store set with the artwork first and `01-race-setup` left out; the owner
reports how thumb steering and tilt feel, then plays the four tuning cells;
comments on the scripted Bunny, Seth and kart.

## 2026-11-11 (evening) — screenshots fixed, inventory done, Bunny started (read first)

Audit section 15 has the detail. A ready-to-run phone build with every fix
is at `~/PenguinKart-PhoneBuild` (temporary `.dev` bundle id, not committed)
and the owner has a printed guide (`~/Desktop/Penguin-Kart-Phone-Test-Guide.pdf`).
The owner expects to test on 2026-11-12. Still nothing on a real iPhone.

Done this evening: the three weak iPhone screenshots re-shot (plus a front
light on the setup stage, a real app change); scripted kart rear detail;
scripted CRRT Bunny first version; `?drivers=scripted` loads scripted Seth
and Bunny in the race (dev and trial builds only); an unused-content
inventory of the store build with ten findings, none fixed yet.

Later the same evening, on the owner's answers: `npm run ios:sync` now makes
a **store build** (`VITE_KART_STORE=1`: test switches dead, no debug hooks,
no web-only files; run `npm run build:kart` again before a web deploy). The
unused skyline image is gone. The owner keeps the casino props and the ₿
coin look; both are explained in the review notes in
docs/APP_STORE_LISTING.md. One more round on all three scripted models.

Late evening: the game is **installed on the owner's iPhone 18 Pro Max**
(test variant of the store build at 3ea0712f, free Personal Team, expires
after 7 days; reinstall from `~/PenguinKart-PhoneBuild` with the phone
plugged in and unlocked: `xcodebuild ... -destination id=<phone>
-allowProvisioningUpdates build`, then `xcrun devicectl device install
app`). The perf button is now compiled out of the plain store build and
the "(beta)" wording is gone. A tap-driven dress rehearsal of the same
bundle passed on desktop (audit section 15). All nine screenshots were
re-taken: https://claude.ai/artifact/4YPHwEbvH4X82ihZKGqLPP

Next: the owner plays the four tuning cells on the phone, then pace in 0.01
steps. Owner's eye on the Bunny, Seth and the kart on the comparison page,
and a pick of screenshots.

## 2026-11-11 — phone build prepared, scripted kart in dev builds

Audit section 14 has the detail. The owner has **not played the tuning** and
wants to judge it on a real phone; no pace value changed. A test build with
the temporary `.dev` bundle id was prepared in an isolated copy and opened in
Xcode for a free Personal Team install (docs/APPLE_ENROLLMENT.md Track A);
nothing has run on a device yet. The scripted hero kart loads with
`?heroKart=scripted` in `npm run dev:kart` or a `VITE_KART_TRIAL_MODELS=1`
build (never the store build). Scripted Seth had more rounds and is still
not in the game. Comparison: https://claude.ai/artifact/NY8hRucuBSpp1GS1KLw4QV

Also built on 2026-11-11 (audit section 14, second table): Sound and Reduce
motion switches on the setup screen (no more 14% slowdown), controller gas
and menu navigation, progress backup to the app's preferences (proved in the
simulator), a haptics fix (the native plugin was never reached), and an
iPhone-only screenshot set in tmp/app-store/iphone-6.9. The phone build the
owner was given predates these; run `npm run ios:sync:test` again for one
that has them.

Next: owner's phone feel check (Assisted 100/150cc, Retro and Classic Mix at
50cc), then pace in 0.01 steps; owner's eye on the kart's rear view and on
Seth; then the "before public release" items in audit section 10 and the
iPhone screenshots.

## 2026-11-10 (later) — owner decisions implemented on `audit-fixes-2026-11-09` (read first)

Section 13 of docs/APP_STORE_AUDIT_2026-11-09.md lists every commit and how it
was checked. In short: V1 is **iPhone only**; "Classic 64" is now **Retro**
(key `retro`, old `mk64` still opens it); the menus say Penguin Kart; the
setup screen has a pinned Start and Privacy / Support / Credits links; the
lap chip is readable on phones; the performance button is test-build only
(`npm run ios:sync:test`); Assisted 100/150cc and both Classic versions were
re-tuned with the autoplay driver and **need the owner's feel check**; a
Blender-script rebuild trial of the hero kart and Seth Penguin is in
`scripts/blender/scripted-models/` (not in the game). Nothing deployed.

Next: owner feel check of the tuning; owner's view of the Blender trial
(https://claude.ai/artifact/NY8hRucuBSpp1GS1KLw4QV); then the "before public
release" items in section 10. The section below is the earlier state.

## 2026-11-10 — App Store audit done; fixes on `audit-fixes-2026-11-09`

**docs/APP_STORE_AUDIT_2026-11-09.md** is the audit and the fix plan: verdict,
every finding with evidence and an acceptance test, the Apple requirements
checked on 2026-11-09, rights gaps, the implementation sequence and the
owner's open questions.

- Branch `audit-fixes-2026-11-09` = `classic-handling` + the pace-table edits
  that were uncommitted (kept as a WIP commit, untuned) + one commit per
  confirmed bug: shortcut lap credit, grid badge, Classic Mix coins, records
  per handling and class, held keys, Resume while the 3D view is lost, intro
  copy, a pace-table gate, and the notched-iPhone double safe-area inset.
  Pushed to GitHub; nothing deployed, signed or merged. `classic-handling`
  itself is unchanged.
- Not ready for TestFlight: Apple enrolment, likeness permissions (seven
  holders: the six racers plus the "outplayasians" finish-line walker), rights
  evidence for Tripo / ElevenLabs / Higgsfield assets, an iPad decision
  (`UIRequiresFullScreen` is ignored by the iOS 27 SDK and a tall window turns
  the game sideways), a privacy link inside the app, and live privacy/support
  pages. No physical device has run the game.
- This Mac now has the iOS 27.2 simulator runtime; the game runs in the
  iPhone 18 Pro and iPad Pro 13-inch simulators from `capacitor://localhost`.
  `ios/App/App/public` in the repo is still the stale Oct 21 sync: run
  `npm run ios:sync` before any Xcode build.
- Next engineering, in order: section 10 of the audit (iPad decision first,
  then privacy/support links, lap chip, sticky Start, Classic rival re-tune,
  rename "Classic 64").

## 2026-10-26 — Tracker-NVMe migration (current working location)

Use `/Volumes/Tracker-NVMe/Projects/comeback-tracker` as the canonical checkout.
The earlier `~/Downloads/comeback-tracker` and Back-up-SSD locations below
are historical. Tracker-NVMe UUID: `9EA78A7E-1E58-4CEC-848C-9E192F81237B`.
Keep this drive mounted while working.

Migration preserved the entire local folder, including ignored/untracked assets,
private configuration, Git history and nine linked Claude worktrees. All ten
worktree HEADs and dirty states matched after path repair. Local evidence/media
remain intentionally uncommitted; GitHub is public and is not their backup.
The pre-migration code checkpoint is `5e2a6340` on `classic-handling`, verified
on origin. Its rival pacing remains WIP; read `docs/CLASSIC_HANDLING.md`.

Start a fresh session from the new path: `cd /Volumes/Tracker-NVMe/Projects/comeback-tracker && claude`.
Run the kart preview with `npm run dev:kart`; use `npm run dev` for the full tracker.
A same-drive rollback copy is stored at
`/Volumes/Tracker-NVMe/Archives/Project-Migrations/comeback-tracker-2026-10-26/pre-repair`.
Its pre-repair Git pointers require repair before restoring it elsewhere.
This rollback copy is not an independent physical backup.


## 2026-10-26 — branch `classic-handling`: harder, MK64-style driving (read first on this branch)
The owner said the game is "perfect besides driving mechanics being a bit too
easy" and wants it closer to Mario Kart 64. This branch adds a **Handling**
setting on the setup screen: **Assisted** (today's game, still the default),
**Retro** (MK64's rules; called "Classic 64", key `mk64`, until 2026-11-10) and **Classic Mix** (the same base plus ideas
from Crash Team Racing, Diddy Kong Racing and Mario Kart Wii). He compares
the two Classic versions and picks; nothing merges into `aaa-kart-ci` before that.
- Everything is in **docs/CLASSIC_HANDLING.md**: his answers, the rule for
  borrowing from decompiled games (behaviour, never code), each step with its
  numbers, and the preview links.
- Preview: https://classic-handling.comeback-city-kart.pages.dev (its own
  Pages alias; never aaa-preview or production).
- Gate: `npm run test:classic-handling` (in the quick battery).
- The full battery's playable proof REBUILDS dist partway through; do not
  edit `src/` while it runs.

## 2026-10-25 — handover: continuing on another machine
**GitHub `aaa-kart-ci` is the truth** — everything is pushed (last code
commit 3bece236). The office copy is `~/Downloads/comeback-tracker`; the SSD
copy (`/Volumes/Back-up-SSD/Penguin Kart game`) has been stale since
September, so ignore "Where the code lived" further down.
Shareable build: **https://7a9167cb.comeback-city-kart.pages.dev** (the owner
gives this link to people hiring him). Production
(comeback-city-kart.pages.dev) stays on the July build until he says otherwise.

**Set up a new machine**
- `git clone git@github.com:beckelspreadsheets-ui/comeback-tracker.git` and
  `git checkout aaa-kart-ci` (in an existing clone: `git fetch && git checkout
  aaa-kart-ci && git pull`).
- Node 22 (`nvm install 22`; the office runs 22.14.0). wrangler and
  `npm run ios:sync` refuse Node 20.
- `npm ci`, then `npx playwright install chromium` (the gates drive Chromium).
- `npm run build:kart`, then `npm run test:kart:battery:quick` (11 node
  gates); `npm run test:kart:battery` is the full 16. `npm run dev:kart` to play.
- Preview deploys need `npx wrangler login` as the owner's **Showcasedesigns**
  Cloudflare account (never Abel's); the command is in the 2026-10-15 EVENING
  section. Check each deploy with `node scripts/verify-preview-deploy.mjs <url>`.

**Stays on the office Mac (not on GitHub)**
- Claude's memory files: this file and docs/RELEASE_V1_PLAN.md are the whole
  handoff.
- Keychain keys (ElevenLabs; later Tripo / OpenAI), so music regeneration
  waits for the office. Never read or print them.
- tmp/ outputs: trailer takes (tmp/trailer-ai, 2.8 GB; also playable on
  https://claude.ai/artifact/2abKRs4f2Mgm3Ld3Hmvzri), music takes
  (tmp/kart-music), store shots (tmp/app-store; regenerate with
  `node scripts/app-store-screenshots.mjs`), icon art (tmp/ios-art).
- iOS builds need a Mac with Xcode and `sudo xcodebuild -license accept`;
  docs/APPLE_ENROLLMENT.md Track A puts the game on the owner's own iPhone
  for free.

**Waiting on the owner**
- Trailer take 1 or 2 (page above); optionally swap a music bed.
- Delete the ElevenLabs key on elevenlabs.io.
- Feel-check the firm drift flick on his phone (`?driftFlick=firm`).
- Xcode licence → own-iPhone route; D-U-N-S → Apple enrolment as Showcase
  Designs; written OK from each ordinal holder (docs/LIKENESS_PERMISSION.md).

**Open work that needs no owner input**
- Small visual bugs: the moon disc renders oval; Satoshi Summit's backdrop
  belt shapes sit partly buried; the HIT! popup overlaps the lap banner;
  Summit uses Comeback City's menu backdrop.
- The 11-kart picker leaves a short last row (a 12th kart is an art call: ask).
- Optional: async shader compile (compileAsync / KHR_parallel_shader_compile)
  to shorten the loading card.

**How the owner works (memory doesn't travel, so it lives here)**
- Keep moving; ask questions through AskUserQuestion, 2-3 at a time.
- Give a link for anything visual; he works in Brave, so paste-able URLs.
- One item = one commit; stage explicit paths, never `git add -A`; push every
  commit.
- Gate before committing; `test:bundle:kart` measures the existing dist, so
  build first. Look at frames yourself before believing a green report.
- Preview deploys after green gates are routine; production only on his
  explicit word.
- No generic penguins (every penguin is one of his ordinals); never
  `gltf-transform optimize`; never open `.env` files or credentials.

## 2026-10-22 (late) — Dragster retired, race start smoothed
**Latest stable, shareable build: https://7a9167cb.comeback-city-kart.pages.dev**
(pinned preview deploy of 3bece236; full battery 16/16 incl. context loss,
soak and playable proof; deploy probe green on all three tracks + phone).
Supersedes 819fa1a3 and 61e25b89.
- **Dragster retired** (286ba09c; owner: "we need to get rid of the
  dragster"): out of the kart picker (11 karts), the select stage and the
  GLB-failure fallback (now the Hero Kart); Seth / Mizzle / Layer 23 ride
  Hash Runner / Block Reward / Sat Stacker in KART_CHARACTERS.
- **Race start** (3bece236; a reviewer: "a lil hiccupy at the beginning"):
  Start used to freeze the menu for the synchronous scene build (0.6 s here,
  ~2 s at 4x CPU), then ~5.6 MB of GLBs arrived mid-countdown and hitched.
  Now a "Get ready" card covers the build until the race's first settled
  frame (`onReady`), and `preloadRaceAssets` warms bodies + track scenery from
  the menu and for the next Grand Prix round. First 3 s after the card: 19 ms
  max frame unthrottled, 49 ms at 4x CPU + 40 Mbps (was 1950 ms).
  Measure with `npm run profile:race-start` (after build:kart; --throttle,
  --mbps, --track; pass an unminified build dir for readable names).
- Remaining start cost is the build itself (behind the card): shader links
  (~60 programs), value-noise terrain, curve arc-length sampling. Async
  compile (KHR_parallel_shader_compile / compileAsync) is the next lever if
  the card time ever matters.

## 2026-10-22 — five upgrades + new music merged, preview deployed
Stable build at the time: https://61e25b89.comeback-city-kart.pages.dev
(pinned preview deploy of 880eb547; full battery 16/16 incl. context loss,
soak and playable proof; deploy probe green on all three tracks + phone).
The owner shares this pinned link (e.g. with people hiring him); production
stays on the July build by his choice (2026-10-22, "preview link only").
Owner calls made after the summary below: Satoshi Summit is IN the Grand
Prix (3 races), JS budget raised to 560 KiB, no coin rows within 0.025 of
the finish line, three-column track picker. Trailer take still unpicked.
Summary page with screenshots and the owner's open calls:
https://claude.ai/artifact/GG5Z1yfDfbwRFijkZaV5HW · music picks + re-scored
trailer: https://claude.ai/artifact/2abKRs4f2Mgm3Ld3Hmvzri · preview deploy
b66a5183 (alias https://aaa-preview.comeback-city-kart.pages.dev), verified by
`node scripts/verify-preview-deploy.mjs <url>` (all three tracks + phone).
- **Merged today** (five parallel agents in worktrees, then merged here):
  Satoshi Summit preview track (hidden: `?previewTracks=1`, never in the
  cup — `PREVIEW_TRACKS` in tracks/index.js), game feel (impact kicks, finish
  banner + confetti, rebuilt results board — fixed phone buttons below the
  screen and no-confetti-on-win), first-race coaching (race/coaching.js +
  RaceCoach.jsx, `?coach=1`), coins + paints (race/progress.js,
  KartPaintShop.jsx; earn at the finish, 8 paints), Mirror Mode (unlocked by
  winning a cup; `?mirror=1|0`).
- **Music:** ElevenLabs beds for menu / Comeback City / Penguin Village /
  Satoshi Summit (owner may swap takes — takes + receipts in
  tmp/kart-music/elevenlabs and docs/music-receipts). Tooling:
  scripts/elevenlabs-music.mjs (key in Keychain `elevenlabs-api-key`; the
  owner pasted it in chat once — he should delete it on elevenlabs.io when
  done), loop-music-bed.mjs, rescore-trailer.mjs. Trailer re-scored (takes 1
  and 2) in tmp/trailer-ai/*-eleven-t{1,2}.mp4 — owner picks.
- **Fixes:** rival fade is a clean blend over a depth pre-pass
  (race/render/rivalFade.js; `?rivalFade=dither` = old), course map back on
  screen on phones/iPads, dev:kart renders 3D again (StrictMode vs forced
  context loss), images never inlined into JS.
- **Gates at HEAD:** build, 11/11 quick battery, test:juice, context-loss,
  soak, playable proof (on the pre-juice merge), select stage, deploy probe.
  **Bundle: JS gzip 540.09 / 540 — 90 bytes over; owner to choose raise to
  560 or drop the `?post=0` lab render path.**
- **Owner calls pending:** Summit into the Grand Prix? · JS budget · music /
  trailer takes · the oversized ₿ coin row beside the kart at the finish.

## 2026-10-21 — iPhone groundwork done, memory leak fixed
Same rules as below: `git pull` on `aaa-kart-ci`; this file plus
docs/RELEASE_V1_PLAN.md are the handoff.
- **Owner calls today:** new players start at 50cc · icon A (Seth Penguin on
  the arctic ice) shipped in the iOS project and the web icons · JS gzip
  budget 540 KiB · iPhone AND iPad, iOS 17.0 floor · App Store support /
  privacy contact andrew@showcase-designs.com confirmed.
- **Phase 2 groundwork is all in** (list with hashes in the plan): context
  loss, audio after calls/Siri, crash marker + safe mode, perf readout in the
  pause menu, haptics (native plugin synced), Info.plist / iPad / edge
  gestures / launch screen / privacy manifest, self-hosted fonts, privacy +
  support pages, store screenshot script, preview probe.
- **Memory: quitting to the menu leaked every race.** Heap at the menu after
  ten races went 54 → 26 MiB. Three causes, all fixed:
  `window.__g3ParticlesDebug` / `__g2AmbientDebug` held the last race's whole
  scene; three r184's shared DFG lookup texture (and our module textures, and
  cached GLB maps) kept one dispose listener per renderer, so every race's
  renderer stayed reachable → `src/game/race/render/releaseTextures.js` runs
  at race and menu-stage teardown. Gate: `npm run test:kart:soak` (after
  build:kart) — counts live AND retained WebGL contexts and heap growth.
  Harness lesson: never `page.waitForSelector` in a memory test (its
  ElementHandle pins the element); use locators.
- **Music swap is ready, blocked on ElevenLabs.** `scripts/loop-music-bed.mjs`
  turns a generated track into a seamless bed (finds the loop by chroma /
  timbre / onsets, sample-accurate length, crossfaded seam, loudness matched
  to the current beds) and prints the MUSIC_LOOP_SECONDS line. ElevenLabs
  refuses every call with "Insufficient scope": owner must Disconnect →
  Connect it in claude.ai Settings → Connectors (approve everything), then
  `/mcp` → reconnect in Claude Code. Then: three beds (menu 96 bpm,
  comeback-city 124, penguin-village 112), the trailer track replacing
  "Vice On Ice", and a painted polish of icon A.

## 2026-10-15 EVENING — PHASE 1 DONE · next: iPhone prep
Working from another machine: `git fetch && git checkout aaa-kart-ci && git pull`.
Claude's memory files stay on the office Mac; THIS file and
docs/RELEASE_V1_PLAN.md are the whole handoff.
- **Phase 1 (looks) is complete and pushed.** All 12 items are checked off in
  docs/RELEASE_V1_PLAN.md with commit hashes. Review page (picks, before/after
  frames): https://claude.ai/artifact/Rm381M5UN4enxAUVbs1SqQ
- **Owner picks now ship as defaults** (switches kept for comparison):
  rival karts set A (`?rivalKarts=b`; the Dragster is retired), driver outline B (`?driverPop=a|off`),
  LED slogan boards + lit posts (`?barrierKit=0`), Penguin Village look B
  (`?pvValue=a|off`). Firmer touch drift flick is still OPT-IN
  (`?driftFlick=firm`) until the owner feel-checks it on his phone.
- **Preview deployed with the owner's OK:** https://aaa-preview.comeback-city-kart.pages.dev
  (Pages branch `aaa-preview` of `comeback-city-kart` on the Showcasedesigns
  account; production comeback-city-kart.pages.dev untouched). Redeploy:
  `PATH=<node 22 bin>:$PATH CLOUDFLARE_ACCOUNT_ID=9f01a1b31a298b112c22c3e00fe70a45 npm run deploy:kart:preview`
  (wrangler refuses Node 20). NEVER deploy to Abel's account. Production only
  on the owner's word.
- **Gates all green** at the end of the day: build, bundle 9/9, ground
  clearance (0/0 both tracks), **test:spline (green since 1.12)**, laps,
  wrongway, offroad, autoplay, minimap, kart regressions, track visuals,
  select models, playable proof (16 checks, now including a forced-touch
  844x390 phone run that asserts the touch render tier).
- **Watch item:** rivals between the lens and the player now fade by alphaHash
  dither; at 1366 desktop it reads as visible speckle. Ask the owner how it
  looks on his phone before tuning.
- **NEXT (owner chose it): Phase 2 iPhone prep that needs no Apple account** —
  see "Phase 2 — TestFlight build" in the plan: bundle the fonts locally
  (no Google Fonts at runtime), WebGL context-loss recovery + teardown between
  races, resume audio after an iOS interruption (calls/Siri), Capacitor
  haptics (navigator.vibrate is a no-op on iOS), defer screen-edge gestures +
  hide the home indicator, Info.plist (ITSAppUsesNonExemptEncryption=false,
  iPhone-only, arm64), dark launch screen, unclean-exit marker, reachable perf
  overlay. `npm run ios:sync` needs Node 22; simulator builds stay blocked
  until the owner runs `sudo xcodebuild -license accept`.
- **Owner-side blockers:** Xcode license; Apple Developer Program as the
  COMPANY (Showcase Designs must be an LLC/corp; free D-U-N-S number, up to
  5 business days; live site + email on the company domain); written OK from
  each ordinal holder; music rights ("Vice On Ice" came from MiniMax's free
  demo).
- **Photo racer decisions** (plan Phase 5): Tripo pay-as-you-go API, $7.99 with
  a $4.99 founders' price, Stripe link + Lightning for the hand-made start,
  Apple IAP inside the app. Keys go in the macOS Keychain
  (`security add-generic-password -a "$USER" -s tripo-api-key -w`, likewise
  `openai-api-key`), typed by the owner in his own Terminal; never read or
  print them. Build `racer-forge` while Apple verifies the company.
- Also pushed: the Showcase Designs site copy in this repo now lists the
  business phone (520) 222-9941 (dee23d4f). Its 221 MB `artifacts/` folder,
  the root `scratchpad/` and regenerated `tmp/` outputs are deliberately
  uncommitted — never `git add -A`.

## 2026-10-15 (morning) → docs/RELEASE_V1_PLAN.md is the queue
- Owner's "drove through the snow and it distorted your character" was white
  ground wedges across the Penguin Village valley road (p0.38-0.43). The 09-28
  Z-mirror fix had only been verified at the centreline. Fixed in
  `src/game/race/render/groundTerrain.js`, with the monolith wired to it and
  the barrier back face plunging 1.0. New gate:
  `node scripts/test-ground-clearance.mjs` (`--legacy` shows the old failure).
  Build, bundle, node set and playable proof are green. `test:spline` was
  already red (PV p0.4375 kink, fixed later by 1.12). Committed the same day
  on the owner's go: 7ed1bea6, with the Codex loop's fixes in d055d9fb.
- Fresh graphics, release and photo-racer audits are folded into
  docs/RELEASE_V1_PLAN.md (phases + rules). Plan: one `/goal` per phase.

## 2026-09-28 RELEASE PUSH
Owner goal: RELEASE as an **iOS app**, monetized by photo -> custom racer
(card + crypto, owner-approve queue). Work happened in the ~/Downloads copy
(SSD not mounted), fast-forwarded to origin first, all pushed to aaa-kart-ci.
Commits b9d0743d..43ead54f:
- FIX ground plane Z-mirror (terrain lift read local y as world z) — snow walls over
  the road at PV start / CC p0.30,p0.62. Hills now render as intended.
- W1 pause (Esc/P/HUD/app-background), results standings + Race again/Next/Menu,
  rocket start, 3 s countdown, FIX player placement flicker (lap scoring), FIX PV
  restart grid, FIX projectile spawn offset.
- W2 item roulette, 50/100/150cc (raceClasses.js; QA = 150cc), slipstream,
  gamepad (gamepadInput.js), bump/wall/roulette/final-lap/victory audio, best times.
- W3 Grand Prix cup + podium (kart/cupMode.js), hold-item-behind, Time Trial +
  replay ghost (race/replayGhost.js), field = whole roster (6 now, cap 8).
- W4a CC skyline plate v2 behind ?ccSkyline=v2 (scripts/backdrops/cc_skyline_plate.py)
  — AWAITING OWNER YES. Belt config levers were tried: no visible change, reverted.
- W5a Capacitor 8 iOS scaffold (ios/, capacitor.config.json; npm run ios:sync
  needs node 22). BLOCKED: Xcode license not accepted (sudo) -> no simulator build yet.
Approval sheet: https://claude.ai/artifact/BftxMm2bSJBCMM2137TQQ2
Owner owes: skyline yes, Xcode license, Apple dev account, name/icon/bundle id,
Higgsfield credits (balance 0), payments-vs-Apple-IAP call, real iPhone perf check.
Not started: W4 trackside dressing/HUD restyle, W6 photo->racer pipeline.

---

## Previous state (2026-09-03)

**Read this first after a context clear.** Then `docs/AAA_NEXT_RUN.md` for the
AAA-overhaul detail, and `docs/GAME_AUDIT.md` for the audit findings.

## Where the code lived (2026-09-03, stale: see the top section)
- **`/Volumes/Back-up-SSD/Penguin Kart game`** — the game's home (external SSD,
  a fresh clone). Branch **`aaa-kart-ci`**, pushed to
  `github.com:beckelspreadsheets-ui/comeback-tracker` (HEAD **`4340dca`**).
  Prefer opening a Claude session ROOTED at this path.
- The original **`~/Downloads/comeback-tracker`** is the workout tracker
  (untouched fallback). Two copies on the same branch — commit game work only in
  the SSD copy to avoid divergence.
- `npm install` + `npm run build:kart` verified green here. **Nothing is
  deployed** (owner's call, always).

## Done this session (2026-09-03)
- **Elevation (AAA item 7) — COMPLETE.** Slice A (infield ground follows the road
  grade) + A.2 (previewer reads any grade) + 7c (bold signature grade both
  tracks: CC downtown-roll/hill/valley, PV valley/glacier-climb/roll) + 7c-3
  (kart pitches into slopes) + 7d (MEAN_SPEED re-measured). Commits
  `0d325b3`,`afb2a31`,`88ee3d6`,`1e7a4c6`. **First pass for owner review** — grade
  shape/placement and pitch strength are tuning knobs. NOTE: PV MEAN_SPEED (236.7)
  is SOFT — its two measurement runs spread 1.8%; a quiet 3+ run re-measure via
  `scripts/measure-mean-speed.mjs` would tighten it.
- **Game/tracker split (code level) — DONE** (`4340dca`). The workout-status
  cluster moved to `src/lib/workoutStatus.js`; the tracker imports NOTHING from
  `src/game/`, the game runtime imports nothing from the tracker's `lib/`, both
  builds green. The PHYSICAL two-repo separation (separate remotes / Cloudflare
  Pages / deleting each side's files) is an OWNER INFRA decision — NOT done.
- **Icebergs — investigated then REVERTED.** Instancing the lap-spanning PV
  bergs gave NO per-frame draw-call win (a ring of backdrop objects never
  frustum-culls, so all always draw); not worth touching the confirmed backdrop.
- Full battery GREEN: build:kart, test:bundle:kart (9/9), test:race, test:audio:kart,
  test:kart-playable (both tracks, desktop+mobile).

## Earlier (prior sessions) — AAA items 5, 6, 8
Item 5 rival AI over 134s; item 6 phone re-measure + post-chain confirmed
already-tiered; item 8 PV scenery instancing (penguins/mounds/igloos, `dd6efc4d`,
real draw-call win) + rival body value-spread luma re-key (`1d38b0b7`). See
`docs/AAA_NEXT_RUN.md`.

## What needs the OWNER (blocking the next steps)
1. **Elevation review + tuning** — drive the tracks, say what to adjust (grade
   shape, feature placement, how hard the kart tilts).
2. **Physical repo split** — do you want a fresh GitHub repo for the game? what
   happens to the existing `comeback-city-kart` Pages project? then delete each
   side's files from each copy.
3. **Deploy** — always the owner's call.

## Rules from 2026-09-03 (the top section wins where they differ)
- Work in the SSD copy; commit ONE thing at a time, each verified; **read the
  frames yourself** before believing a healthy report; **never deploy**; never
  push the local-only `aaa-kart-overhaul-full` branch; render/physics changes ONE
  FILE AT A TIME; gate captures on load (`sysctl -n vm.loadavg` — >7 fakes proof
  reds, >12 don't launch); `test:bundle:kart` measures the EXISTING dist (build
  first).
