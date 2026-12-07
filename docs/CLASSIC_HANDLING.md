# Classic handling — branch `classic-handling` (2026-10-26)

Owner, 2026-10-26: the game is "perfect besides driving mechanics being a bit
too easy"; he wants it closer to Mario Kart 64 (pointing at the
n64decomp/mk64 decompilation) and to try ideas from other decompiled racers
(the Awesome Decomp Games list). His calls, via AskUserQuestion:

- **Too easy:** corners, boosts, mistakes and rivals — all four.
- **A setting, not a replacement:** Assisted (today's rails game, unchanged and
  the default for new players) vs Classic.
- **Two Classic versions to compare:** `retro` (MK64's rules) and `mix` (the
  same base plus ideas from the other games). "I want to see the m64 vs the
  other side so lets do two versions."
- **Mini-turbo:** build both MK64 stick rocks and CTR timed taps; he picks.
- **Extra ideas for `mix`:** hits cost coins (Diddy Kong Racing / Super Mario
  Kart), timed ramp tricks (Mario Kart Wii), hang-time boosts (CTR).
- **First:** free steering.

Renamed 2026-11-10: the picker's "Classic 64" is now **Retro** and its key
`mk64` is now `retro` (owner decision; old saved choices and links still
open it).

Try it: `?handling=retro` or `?handling=mix` on any build of this branch
(`?handling=assisted` forces today's game). Code: `src/game/race/classicHandling.js`,
`src/game/race/handlingMode.js`, the Classic branches in the monolith's player
update, `classicAutoplayInput` in `src/game/race/autoplayDriver.js`. Gate:
`npm run test:classic-handling` (in the quick battery).

## The rule for borrowing from decompiled games

The decomps are their publishers' copyrighted code rebuilt by fans, and this
game is going to the App Store. We take **behaviour, never code**: an agent
reads the decomp and writes down how the game plays in plain English; the
implementation is written from that description, in this engine, in this
game's own units, tuned against these tracks. No function, structure or
table is carried over. The descriptions below are ours.

## Why Assisted is easy (measured 2026-10-26)

- **Rails.** Steering moves the kart across the lane; the spline carries it
  round every bend. A node sim of a kart that never steers still finished
  every lap, 6-13 s slower.
- **Turning is free.** Steering drag (22 u/s²) is below the throttle (118), and
  speed is clamped at the cap, so full lock costs nothing.
- **Drift runs itself.** Charge is time held (0.45 / 0.95 / 1.6 s); any button in
  the air is a trick boost.
- **No run-off, soft walls.** The lane is clamped at 0.95; a wall is a 330 u/s²
  scrape down to 45.
- **Speed class only changes the rivals.** The player's kart is identical at 50,
  100 and 150cc, and at 50cc (the default) the field is 10% slower than you.
- **Cheap mistakes.** ~1.3 s per item hit, then 2.4 s of contact immunity;
  0 to top speed in 1.9 s.
- **Rocket start reward does nothing:** it only raises the cap, which a kart
  starting from 0 cannot reach in time.

## How MK64 drives (our summary of the decomp's behaviour)

- Logic runs at 60 ticks/s. Top speed rises with engine class (roughly
  0.88 / 1.0 / 1.08 at 50 / 100 / 150cc); acceleration has a long tail, ~4-5 s
  to 95%.
- Steering is quadratic in the stick, about 90-105 deg/s at full lock above a
  crawl, smoothed so the wheel takes ~0.25 s to follow the stick.
- Hard turns bleed speed; past the grip limit the kart slides wide and the
  slip angle costs thrust (~1% per degree).
- Hop, steer during the hop, keep the button held: a power slide. The stick
  sets how tight it is. Mini-turbo: rock the stick outward (~0.3 s the first
  time, ~0.13 s after) and back in; two rocks turn the smoke orange; release
  for ~0.5 s of extra thrust (~+14%). Holding outward too long resets it.
- Rocket start: one fresh press in a window of ~0.13 s before green; revving
  high too early wobbles you for ~2.3 s.
- Grass / sand / dirt cut top speed to ~0.70; falling off costs 3-5 s.
- Walls send back half the speed you carried into them, cost a lot of engine,
  and end a slide.
- Bananas wobble you first; braking at the right moment saves the spin.
- CPUs behind the leader speed up ~9%; far ahead they coast.

## What Classic does today (step 1: free steering)

All in `CLASSIC` (classicHandling.js), each number with its reason beside it:

| | Assisted | Classic |
|---|---|---|
| Steering | moves the lane | turns the nose; yaw = stick² × 2.6 → 1.55 rad/s by speed |
| Grip | none needed | 280 u/s²: full lock at top speed washes wide, ~3/4 lock holds |
| Speed | flat 118 u/s² to a hard cap, 1.9 s | thrust fades as 1-(v/top)², 0 to 95% in 2.75 s |
| Turning cost | none at the cap | full lock settles ~8% slower; slip costs ~1%/deg |
| Power slide | lane-rate arc | travel swings 0.32 / 0.68 / 1.55 rad/s (out / centred / in; softened in two steps on 2026-11-25 from 0.45 / 0.95 / 2.1 after the owner's phone sessions, with a 1.6 exponent on the stick into the corner), ~10% slower |
| Run-off | unreachable | past the kerb: top speed x0.71, grip x0.6 |
| Barrier | lane clamp + scrape | real wall at the barrier's inner face: half the speed INTO it bounces back, friction along it scales with that push (8 deg kiss keeps ~84%, 20 deg ~58%, square stops you); a hit squarer than 11.5 deg and faster than 30 u/s into the wall ends the slide + 0.18 s stun |
| Standstill | n/a | the kart can pivot at up to 1.4 rad/s below 40 u/s, so a kart stopped nose-first on a wall can turn away (no reverse gear) |

Measured by `test:classic-handling` (centreline autoplay, two laps): Comeback
City 54.2 / 53.2 s, Penguin Village 53.5 / 52.0 s, Satoshi Summit 52.1 / 51.1 s
against a 49-51 s lap at flat top speed; 0-4 wall hits, 0 rescues. A kart that
never steers covers 55-62% of the road the autoplay does in the same minute.

Found driving the real race with keys (step 2): the first wall model charged
its impact loss EVERY frame of contact, so grinding along a wall at a shallow
angle bled the kart to a stop in about a second, and a kart stopped nose-first
on a wall could never turn away. Both fixed above (friction scaled by the push;
the standstill pivot); test:classic-handling now drives that escape. In the real race (Comeback
City, ?handling=retro, autoplay) it averaged 219 u/s with 2 wall hits in 40 s.

Steering sign: positive steer is the player's right, which decreases heading.
The August `?freebody=1` model (freeBodyKart.js) has it the other way round —
pressing right there turns left — and its contact shove adds lateral velocity
against the shove. Classic does neither; the August path is left as it was.

## Step 2: the two mini-turbos (driftFeel.js ROCK_TURBO / TAP_TURBO)

Both start the same way as today: hold drift (Space, a bumper, the Drift button
or a flick on the steering thumb) and steer, and the kart hops into a slide.

- **Retro, stick rocks.** Mid-slide, push the stick (arrow key, thumb, or
  tilt) OUT of the corner for a moment, then back IN. The first push needs
  ~0.28 s, later ones ~0.13 s. One rock turns the sparks blue, two turn them
  amber; let go of drift then for the boost (0.55 s, worth ~0.28 s). Holding
  the stick out for 1.6 s throws the charge away; a slide held without rocking
  pays nothing. Read on the raw stick, not the smoothed steering.
- **Classic Mix, timed taps.** Mid-slide a meter fills in 0.8 s; when the
  sparks flash amber (the last 30%), press drift AGAIN and the boost fires on
  the spot. Up to three a slide, each bigger (worth ~0.21 / 0.29 / 0.36 s).
  Too early and the meter starts over with nothing; full for 0.2 s and it
  backfires (-12 u/s). On a keyboard or pad, re-pressing means letting go for
  a moment: a gap under 0.16 s keeps the slide. On a phone, tap the Drift
  button while the flick holds the slide (touch drift now stays down while
  either the flick or the button holds it).
- Assisted is unchanged: the time-held charge and its three tiers.

The demo driver slides in both and taps on amber in Mix; it does not rock.

## Step 3: a rocket start that works (race/rocketStart.js)

The reward was a bug on every handling: a good start only raised the speed
CAP for a moment, which a kart starting from 0 never reaches, so a perfect
start finished level with a lazy one (+0.00 s in a sim). Now it launches: an
instant kick plus the boost window, worth ~0.6 s.

- **Assisted** keeps its windows (press on the "2" for perfect, later for good,
  mashing on "3" floods 0.7 s) and gains the kick (+90 perfect, +45 good). The
  only Assisted change on this branch, and it is a bug fix.
- **Classic** (both versions): MK64's rule in our numbers. One fresh press in
  the last 0.25 s before GO, held through GO, is perfect (+95 kick, 1.1 s boost;
  +0.64 s). Holding the gas from more than a second out floods for 1.4 s
  (-1.4 s). No "good" start. How-to-Race still teaches Assisted's timing until
  the Handling switch (step 7) makes the guide handling-aware.

## Step 4: mistakes cost (Classic)

Every spin-out (items, crossers, the march, kart contact) goes through one
helper (`spinOutPlayer`). Classic: 35% of speed kept, 1.4 s spin, crawl floor
25 -> ~2.1 s lost (Assisted ~1.3 s, unchanged); 1.2 s of contact immunity
(Assisted 2.4 s). MK64's banana save on our fish bone: running over one
wobbles you for 0.55 s first; touch the brake before it ends and you keep it
on the road for a 15% speed cost. Steering harder than 0.6 as you hit it skips
the wobble.

## Step 6: Classic Mix's extras

From the owner's picks off the decomp list (Retro has none of these):
- **Hits cost coins** (Diddy Kong Racing / Super Mario Kart): a spin-out spills
  3 coins. Coins are top speed (+0.4% each) and the money at the finish.
- **Timed ramp tricks** (Mario Kart Wii): the trick arms only if drift is
  pressed within 0.22 s of leaving the lip; Assisted and Retro take a
  press any time in the air.
- **Hang-time boosts** (Crash Team Racing): drift still held when you land
  from a jump longer than 0.5 s pays a boost that grows with the air time
  (a normal ramp, 0.9 s: 0.44 s boost; the crest, 1.2 s: 0.77 s).

Real race, Classic Mix autoplay, Comeback City, 70 s: 4 tap boosts, 0
backfires, 2 hang-time boosts, 1 timed trick, no errors.

## Step 5: rivals — IN PROGRESS (committed as WIP, not tuned, not deployed)

Code in place: `raceClasses.js` classicSpeed (MK64's class rule: 50/100/150cc
set the WHOLE field's speed, the player's kart too — 0.88 / 1.0 / 1.08),
`classicHandling.js` CLASSIC_RIVALS (a field pace trim, `pace: 1`
placeholder, and an MK64-style band: rivals more than 1.5 s behind you chase
at +9%, rivals 6 s clear ease to 0.98), and `rivalRacers.js` accepting that
band through `ctx.rubberBand` (Assisted still uses RUBBER_BAND).

**Baseline measured BEFORE this code** (difficulty probe, Classic Mix
autoplay, 50cc, one race per track): last (P6) on BOTH tracks, 0/2 wins,
~8-12 s behind the winner over a ~160-170 s race, 8-9% of the race on the
run-off, 2 spin-outs a race. So on Classic the problem flips: against the
rails-tuned rivals a Classic driver is too SLOW, even at 50cc. The autoplay
is a cautious centreline driver (no racing line, no stick rocks), so a human
will do better, but expect `CLASSIC_RIVALS.pace` to land around 0.93-0.95.

**Done 2026-11-10** (App Store audit follow-up). Autoplay raced every track
at several pace values per cell; finishing places on Comeback City / Penguin
Village / Satoshi Summit:

| Cell | Tried | Set |
|---|---|---|
| retro 50cc | 0.90: 1,1,1 · 0.94: 2,3,4 · 0.97: 4,5,6 | **0.94** |
| retro 100cc | 0.87: 1,1,2 · 0.90: 3,1,6 · 0.95: 6,6,6 | **0.89** |
| mix 50cc | 0.86: 1,1,1 · 0.88: 1,3,1 · 0.90: 4,6,5 | **0.89** |
| mix 100cc | 0.86: 1,1,1 · 0.88: 3,4,1 · 0.90: 5,5,4 | **0.88** |
| both 150cc | 1: last on every track (audit, section 4) | 1 |

**Retro retuned 2026-12-07**: the softer power slide cost the autoplay 3 to
8 s a race in Retro (it earns no boosts there), and at the values above it
finished 6,6,6 at 50cc and 5,5,6 at 100cc. Same probe (`?classicPace=` tries
a value), one run each: retro 50cc 0.86: 1,1,1 · 0.88: 6,1,1 · 0.89: 1,3,2 ·
0.90: 5,4,2 · 0.92: 6,6,6, set **0.90**; retro 100cc 0.85: 1,2,5 · 0.86:
6,3,5 · 0.87: 4,3,6, set **0.86**. Mix raced 3,6,1 and 4,5,2 at its values
and was left alone. Single runs are noisy; a human check still decides.

**One step down 2026-12-07, with the rival drivers** (`rivalDrivers.js`):
rivals now slipstream each other and choose when to use an item, and with the
Classic field finishing inside a second that cost the autoplay about a place
(mean finish over six races a cell, retro 50 / retro 100 / mix 50 / mix 100:
4.2 / 4.3 / 3.7 / 4.0 before, 4.7 / 4.8 / 5.2 / 5.0 with the drivers). Each
value is 0.01 lower: retro **0.89** / **0.85**, mix **0.88** / **0.87**, which
raced 3.0 / 3.7 / 3.5 / 4.5. Assisted did not move and is untouched.

One run per value, and the two 0.89s were interpolated, not raced. The gap
between "autoplay wins" and "autoplay is last" is only about 0.05, so a
human check decides the last 0.01-0.02. Not deployed.

## Step 7: the Handling switch

The setup screen has a **Handling** row under the class picker: Assisted /
Retro / Classic Mix. It is saved on Start (`cc-kart-handling`), passed to
the race as a prop, and a `?handling=` link seeds it once (stripped from the
URL like `?track=`). The race resolves URL > pick > saved > Assisted, once per
mount. How to Race follows the pick: a rules card for the chosen Classic
version on top, and its drift, rocket-start and trick lines (touch and
keyboard) swap to that version's. The first-race coach's "let go" prompt does
too (Retro: out and back in, then let go; Classic Mix: press again on
the amber flash).

## Preview

Its own Pages alias, so the owner's shared link and aaa-preview stay put:
**https://classic-handling.comeback-city-kart.pages.dev** (first deploy
4032fe4b, steps 1-6: `?handling=retro` / `?handling=mix`). Every deploy is
checked under each handling: `VERIFY_QUERY='&handling=retro' node
scripts/verify-preview-deploy.mjs <unique url>` (and mix, and none).

## Next steps (one commit each)

1. ~~Free steering: the Classic model, walls, run-off, power slide.~~
2. ~~Mini-turbos: `retro` = stick rocks; `mix` = CTR timed taps (both phones and pads).~~
3. ~~Rocket start that works (both versions) — the reward bug is in Assisted too.~~
4. ~~Mistakes: costlier hits, shorter immunity, banana brake-save.~~
5. Rivals: player speed by class (MK64 ratios), rubber band that pushes back. **WIP: code in, pace untuned (see Step 5).**
6. ~~`mix` extras: hits drop coins, timed ramp tricks, hang-time boosts.~~
7. ~~The Handling switch on the setup screen (saved per device), and first-race
   coaching that teaches the chosen handling's mini-turbo.~~

Preview deploys of this branch go to their own Pages alias
(`classic-handling`), never to aaa-preview or production.

## Touch notes (2026-12-07)

- **Tilt is not squared twice.** Classic turns `stick^2`; tilt has its own
  curve (`tiltSteer.js`). Multiplied, a 15 degree tilt asked for 12% of the
  turn. Tilt now sends `classicStickForTurn(turn)`, so it asks Classic for
  the same share of the turn as it asks Assisted (15 degrees: about a
  third). The thumb stick got the same treatment later that day (owner:
  "Too weak, then sudden"): half a drag is about 40% of the turn, where its
  own 1.3 curve times Classic's square gave a sixth. Pads and keys are
  unchanged.
- **A quick steer is not a flick** (`touchFlick.js`): the flick that starts
  a slide is judged over 80 ms (48 px at 1.4 px/ms, one direction), not on
  one pointer step.
- Both are checked in a browser by `npm run test:kart:touch-controls`
  (desktop Chromium, synthetic events). Neither has been on a phone.
- Measured at a desk, not a finding about feel: the demo driver with slides
  and braking both switched off (what tilt-only steering with auto-throttle
  amounts to) touches a wall 8 to 12 times in two laps at 50cc. Extra grip
  (up to +40%) did not change that, so it is the demo driver's late,
  squared steering and not the tyres; it says nothing reliable about whether
  a person can take every 50cc corner on steering alone.
