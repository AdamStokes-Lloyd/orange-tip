# Orange-tip

An open-source 3D UK naturalist game where you play through the life cycle of an **Orange-tip** (*Anthocharis cardamines*), styled around macro nature photography.

[Read Astra’s 3D modelling plan](docs/astra-3d/README.md) for the first caterpillar and cuckooflower scene, the woodland and the adult butterfly.

[Design and engineering notes](docs/design-notes.md) cover the phone-first direction, how later levels can add other UK species, and the simulation/rendering split to keep as the game grows. [The species list](docs/species-list.md) has 42 UK butterflies and moths to choose from, with sources.

## Version 1 — Woodland Edge Caterpillar

Play as a newly hatched Orange-tip caterpillar in a sunlit spring woodland clearing:

- **Forage for real UK host plants:** crawl up to pale lilac **Cuckooflower** (*Cardamine pratensis*) and white **Garlic Mustard** (*Alliaria petiolata*) to munch blooms and seedpods and grow across five instars (**L1 → L5**). Bright yellow **Meadow Buttercups** are non-host distractors.
- **Escape a hunting wasp:** it searches the flowers one by one and is drawn to nibbled plants. Listen for its hum. Duck beneath arching **woodland ferns** or **fallen oak leaves** and hold **Hide** until it leaves. Holding Hide beside a host plant's pods makes you harder to notice.
- **Pupate:** once fully grown (100%), tap **View** to look from above, find the golden pupation stem and transform into the distinctive thorn-shaped Orange-tip chrysalis.
- **Wait out the year:** nights fall and lift, leaves come down and snow settles around the chrysalis.
- **Fly:** next spring you emerge as the female butterfly. Catch side winds with one well-timed press of a wing, drink nectar, and lay three eggs, each on a host plant where no other female has laid.
- **Keep a Field Journal:** tap the camera at any moment to stop time, look round the animal and take its photo. The journal keeps one of the caterpillar and one of the adult for each species, on your own device, and is where levels are chosen. Tap the book at the top of the screen to open it.

## Level 2 — Heather Moor (a first rough version)

Play as an **Emperor Moth** (*Saturnia pavonia*). The caterpillar starts black, turns green with black hoops, and eats **Heather** and **Bramble** on an open moor. It spins a papery cocoon with a ring of spines. In April a male comes out, flies by day, and has to find a female by the scent she sends down the wind. He cannot feed, so his strength only ever runs down.

The code is meant to be read. It uses [Vite](https://vitejs.dev/), TypeScript, [three.js](https://threejs.org/), and [Vitest](https://vitest.dev/).

## Controls

- **Phone:** touch anywhere on the left half of the screen and slide your thumb to crawl; hold the **Hide** button on the bottom-right when under a fern or fallen oak leaf. Tap **View** to look from above, or drag the right side of the screen to swing the camera.
- **Photos:** tap the camera button, drag to look round, pinch or use the slider to move closer, then press the shutter.
- **In flight:** the left thumb steers, and letting go lands on the flower below. Tap **Left** or **Right** as a wind reaches that wing (**Q** and **E** on a computer).
- **Computer:** **W A S D** or the **Arrow keys** to crawl; hold **Space** or **Shift** to hide. Press **C** to look from above, or drag the right side to swing the camera.

## Run locally & try on your phone

```bash
npm install
npm run dev -- --host
```

Open the local URL on your computer, or type the **Network** address (e.g. `http://192.168.x.x:5173/`) into your phone's browser on the same Wi-Fi.

## Tests & Production Build

```bash
npm test
npm run build
```

`npm run build` outputs a static site in `dist/` using relative paths (`base: './'`). A GitHub Actions workflow in `.github/workflows/deploy.yml` is included to automatically test, build, and deploy to **GitHub Pages** whenever you push to `main` (enable Pages → Source: **GitHub Actions** in your repository settings).

## Swapping in Your Own Blender Models

All procedural low-poly models sit behind `src/assets/assetManager.ts` and `public/models/manifest.json`. See [`docs/blender-asset-guide.md`](docs/blender-asset-guide.md) for Blender `.glb` export conventions and zero-code model swapping.

## Project Structure

- `docs/design-notes.md` — platform direction, future levels, pacing question, and the simulation/rendering split.
- `docs/astra-3d/README.md` — Astra’s modelling plan for the first woodland scene.
- `src/data/species.ts` — UK species and habitat data (structured so Small Heath, Cinnabar moth, Brimstone, and the *Cotesia glomerata* parasitic wasp can be added cleanly).
- `src/data/levels.ts` — the levels: one species, its place and the words that go with them. Start here to add another.
- `src/journal.ts`, `src/photoMode.ts`, `src/viewfinder.ts`, `src/lens.ts`, `src/photos.ts`, `src/progress.ts` — the Field Journal, the in-game camera, the blurred-background photo, and what the browser remembers.
- `src/game/worldLayout.ts` — seeded woodland-edge glade generator.
- `src/game/simulation.ts` — pure TypeScript game simulation (movement, eating, instars, shelter stealth, pupation) with unit tests in `src/game/simulation.test.ts`.
- `src/game/wasp.ts` — the wasp's behaviour, also pure TypeScript, tested in `src/game/wasp.test.ts`.
- `src/game/flight.ts`, `src/game/gusts.ts`, `src/game/males.ts` — the rules of the butterfly flight, tested in `src/game/flight.test.ts`.
- `src/game/scent.ts`, `src/scentStage.ts` — how a female moth's scent spreads down the wind and how it is drawn, tested in `src/game/scent.test.ts`.
- `src/moor.ts`, `src/moorPlants.ts`, `src/cocoon.ts`, `src/caterpillarCoat.ts` — the moor and what lives on it, mostly built in code until it has models of its own.
- `src/game/seasons.ts`, `src/seasonsStage.ts`, `src/weather.ts`, `src/seasonShade.ts` — the year in the chrysalis: its timing, camera, leaves and snow, and seasonal colours.
- `src/flightStage.ts`, `src/butterfly.ts`, `src/wind.ts`, `src/chaseCamera.ts` — how the flight is drawn.
- `src/assets/assetManager.ts` & `public/models/manifest.json` — drop-in Blender glTF loader with automatic scaling and procedural fallbacks.
- `src/assets/files.ts`, `vite.config.ts` — keeps downloaded files on the device until they change, and builds the styles into the page.
- `src/world.ts`, `src/flora.ts`, `src/caterpillar.ts`, `src/wasp.ts`, `src/followCamera.ts` — Three.js macro-scale woodland scene and procedural models.
- `src/input.ts`, `src/hud.ts`, `src/audio.ts`, `src/main.ts` — mobile thumbstick/keyboard controls, Field Guide HUD, procedural Web Audio nature soundscape, and main loop.
- `src/game/birds.ts`, `src/birdsong.ts`, `public/sounds/birds/` — which birds sing when, how they are played, and the recordings with their sources.
