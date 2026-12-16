# Wave 1 round-0 fix lists (blind critics, 2026-12-15)

Ours lost every round-0 pair in all four pieces.

## Lamps (no builder started yet)
1. Rival lights cannot be seen: at distance rivals show two 3 px dark-red dots; close rivals have flat unlit lamps. Winners: hot-white core (~25 px) with a 40-60 px coloured halo; glow sprites that never shrink below ~14 px on screen.
2. No light trails: winners draw twin red/magenta tail-light ribbons 250-300 px long, ~0.4 s, fading.
3. Rivals blend into the purple asphalt at dusk: add a coloured glow patch under each kart (~1.5x kart width).
4. Player kart glow is small and hard-edged: cyan bars have no halo; orange glow spreads ~40 px. Winners glow to ~2x lamp size.
5. Phones: cheap glow sprites and ribbons, not full-screen bloom.
(Hero Kart already has lit lamp bars via `glow=True` in kart_lib.py; the other ten karts need it too: see the kart-revamp README.)

## Start grid (capture: `--start-shots`, commit be3f145e on gauntlet/start)
1. The countdown digit and "Go" sit dead centre over the driver (~680-920 x 370-590); only the ears show. Move it to about 15-25% from the top, clear of the kart.
2. Camera too low, player too high: kart at mid-screen, horizon at 50%. Winners put the kart at 55-80% down with the road filling the lower half.
3. No grid: 3 karts packed wheel to wheel, one hidden directly ahead, no slots or rows. Winners: 6-12 karts in staggered rows on painted slot brackets, about one kart width apart.
4. No start furniture: no arch, lights or start line. Winners: full-width arch, checkered line or 3-lamp light board.
5. GO feels flat: no flames, blur or burst. Winners: a ~400 px flame ring, streaks, particles (cheap sprites on phones).

## Speed (builder round 1 running at handoff time; see HANDOFF)
1. Bare screen edges; winners have 25-30 converging edge streaks at 60-80% opacity in the outer 15-20%.
2. Nothing comes off the kart; winners show exhaust flame / smoke plume / light ribbon and wheel wind streaks.
3. Foreground too sharp; winners smear the bottom ~30% at speed.
4. Camera too high and level at speed (45% sky); winners show more road and widen FOV ~10 degrees at top speed.
5. Road grain: owned by the road piece.

## Road (builder round 1 running at handoff time)
1. Asphalt has no grain (flat ~#3a3448); winners show aggregate +/-20% and 1-3 m tonal patches.
2. No wear: no skid marks, cracks, patches or darker racing line.
3. Kerbs are flat cut-outs; winners bevel and shade them, saturated red on white with checker or yellow trim.
4. Road-to-wall transition is a plain band; winners layer kerb, apron, panelled barrier, contact shadow.
5. Markings too clean and sparse; winners use denser, faded markings following the grain.
