# Design and engineering notes

Short notes for anyone adding to Orange-tip. The playable stage today is one Orange-tip caterpillar in a spring woodland clearing. These are the decisions to keep, and the questions still open.

## Phone first, with room for a richer desktop picture

The game is meant to be played on a phone, in the browser, with one hand.

- The left half of the screen is the crawl control. The **Hide** button sits under the right thumb.
- Movement, eating, and hiding should stay smooth on a mid-range phone. If a visual effect makes the phone hitch, the phone wins.
- A desktop browser can later show more: finer models, and real shadows. That polish is optional. The same rules and the same level must still play on a phone.

Do not build a separate desktop-only control scheme. Keyboard support is a convenience for the same actions.

## Later movement: guided climbing and a more tactile ground

Keep Version 1 on the 2D ground plane so the first clearing ships cleanly and stays easy to control one-handed on a phone. The scripted pupation climb is the one exception.

A later feel pass can add macro-realism without changing that simple control:

- **Guided stem climbing.** Pushing into a tall host plant stalk, such as Cuckooflower, latches the caterpillar onto that stem's path. Push up to climb toward the tall flower heads and seedpods; push down to climb back to the soil. The camera tilts gently to frame the stalk. Free-form 3D climbing on arbitrary surfaces would tangle mobile cameras and thumbstick controls, so later climbing stays on a guided path.
- **Tactile ground obstacles and undulations.** Mossy twigs, pebbles, roots, and gentle soil contours let the player weave around small obstacles. The caterpillar's body segments drape naturally over bumps. The same one-handed thumbstick controls stay in place.

## Later levels: other UK species and places

Version 1 is the Orange-tip at a woodland edge. The data is already split so a new level can be another species in another habitat, without rewriting the rules.

Examples to build toward:

- **Small Heath** on upland grassland.
- **Cinnabar moth** on ragwort, in a town setting.
- The species file also leaves room for Brimstone and the *Cotesia glomerata* parasitic wasp.

Each new level should bring its own host plants, shelter, predator, and a place that is recognisable from the plants and the light. The layout generator and the simulation should stay general. Put the natural-history facts in `src/data/species.ts`, not in scattered `if` statements inside the renderer.

## Weather, seasons, and wet levels

Later levels can follow the real UK season and weather for that species, the way this first clearing is a spring woodland. A Small Heath day on the hills wants bright upland light. A high-summer Cinnabar verge wants a warmer sky of its own.

Adult flight might pick up a little of that weather too. A windy day could add light gusts that nudge the butterfly as it flies, the way a breeze moves through a real meadow. Keep any gust gentle, so the flight stays lush and enjoyable. This is an idea to explore beside the pacing question below, and it should stay in that calm spirit.

Wet levels are a high-priority picture, and a very British one:

- A level in light rain, or in the quiet just after a summer downpour.
- Translucent raindrops clinging to plant stems.
- Golden hour after morning rain: heavy dew on the flowers, and butterflies glistening in the warm light like little jewels.

Build the drops and dew where the player can actually see them, on stems, petals, and wings. Keep the effect light enough that a phone still runs smoothly.

## Night-flying moths

Alongside day-flying moths like the Cinnabar, explore a **night-flying UK moth** level.

- **Visual mood.** Dark, lush, and moody: limited visibility, with plants bathed in soft moonlight. The darker picture is also naturally friendly to mobile GPUs.
- **Gameplay.** The moon could help with navigation or guidance, echoing how real moths orient themselves by moonlight.

This is an idea to explore beside the other later levels. Version 1 stays the spring woodland clearing.

## Open question: should later levels get harder?

This is not decided.

One direction is a gentle rise in difficulty: a wider patrol, less shelter, a predator that commits faster.

The other is to stay calming, lush, and meditative. The satisfaction is finishing the life cycle and collecting every species, not surviving a tougher challenge.

Whichever way it goes, Version 1 should remain a fair, readable first clearing. Do not ramp this level while the question is open.

## Keep the brain separate from the body

`src/game/simulation.ts` is the brain. It holds movement, eating, growth, shelter, the Robin, and pupation. It does not import Three.js or touch the page.

The body is the rendering: `src/caterpillar.ts`, `src/flora.ts`, `src/bird.ts`, `src/world.ts`, and the HUD. They read the simulation and draw it. They do not decide whether a bite landed or whether the Robin hit.

Keep that split. New species and levels should arrive as data plus, where needed, a new mesh. The automated tests in `src/game/simulation.test.ts` can then play whole runs quickly, with no graphics card and no browser. If a rule changes, add or update a test there.

## Play-feel decisions already made

These three fixes are easy to undo by accident. The tests cover them.

**Pupation starts at the trunk, then climbs.** The old trigger radius was 1.5 while solid collision held the caterpillar about 0.45 from the stem centre (woody radius 0.16 plus the full-grown body). The climb rose and moved inward together, so the larva looked as if it were floating onto the stem. The trigger is now body-to-bark contact plus `PUPATION_TRIGGER_SLACK` (0.25), about 0.70 for the Orange-tip. On pupation the larva walks along the ground to the bark, then climbs straight up. See `updatePupationCheck` and the pupating branch in `src/game/simulation.ts`.

**Hide pauses a bite.** Holding Hide used to set `munchProgress` back to 0 inside `updateFeeding`. A short defensive duck now freezes the current bite. Progress continues when Hide is released, as long as the caterpillar is still on that plant. Walking off the plant still cancels the bite. The goal line shows “Bite paused…” while this is happening.

**The caterpillar and the chrysalis do not share a frame.** The larva hides and the chrysalis appears at the same progress, `PUPATION_CLIMB_END` (0.38), when the climb reaches the silk girdle. `isLarvaVisible` and `isChrysalisVisible` are the checks both meshes use. Previously the chrysalis appeared at 0.30 and the caterpillar hid at 0.38, so both showed for about a third of a second.

**The first bite meets a low pod.** Cuckooflower and garlic mustard keep their tall recognising flowers, and add three bowed fruiting stems whose pods sit near hatchling mouth height. While munching, the front segments lift toward the active pod, the jaws close, and that stem recoils. Host feeding radius is `HOST_FEED_RADIUS` (0.95), down from 1.2, so the bite starts inside a short lean rather than a body-length stretch. Hide still pauses the bite and eases out of the pose; walking away cancels both at once.

**The status line clears the Hide button on short phones.** `.status-pill` lifts above the Hide button on narrow portrait screens, on short viewports, and on coarse-pointer landscape, so a Pixel 8 Pro on its side no longer parks the two on the same bottom edge.

## Watchlist

Things to look at again as the clearing and the art grow. None of these are bugs to fix before the next art pass.

- **Phone performance as the clearing fills in.** Grass, bushes, and distant trees are instanced in `src/world.ts`. Host plants and shelters in `src/flora.ts` are still separate objects, and `src/main.ts` creates the renderer with antialiasing on (pixel ratio capped at 2). More plants will mean more draw calls. Measure on a phone before adding detail.
- **Shadow flags on imported models.** `src/assets/assetManager.ts` sets `castShadow` and `receiveShadow` on every mesh from a `.glb`. The renderer does not turn shadows on yet, so those flags currently do nothing. Revisit them when real Blender models arrive, or when desktop shadow polish is added. Leaving them on without a shadow map is harmless today and expensive later.
