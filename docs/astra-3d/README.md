# Orange-tip · Astra’s 3D modelling plan

**For review · Spring Woodland Edge · Based on [V1 at 91c8c1a](https://github.com/AdamStokes-Lloyd/orange-tip/tree/91c8c1ac658081e94cfa977d7739901bd44ed7ff)**

> A pale line on a green seedpod starts to move. The caterpillar takes a bite, the pod springs back, and a wasp’s hum drifts between the flowers. From ground level, the nearest fern feels enormous.

That’s the first scene I’d make. It lets us judge the character, plant, movement, light and sense of scale in a few seconds of play. The visual reference is Adam’s macro photography. The test is whether the moment still works at thumb’s length on a phone.

## The decisions I’d make now

- **Model in [Blender](https://www.blender.org/about/).** It’s free and open source. Keep an editable, detailed master for each subject. Use [Cycles](https://www.blender.org/features/rendering/) for close-up portraits, turntables and lighting studies.
- **Keep the game in Three.js.** Export a lighter, rigged copy from the same master as [binary glTF](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html) (`.glb`). The phone draws the world live as you steer. This keeps the game deployable as a static site that opens from a link. [Unreal’s Pixel Streaming](https://dev.epicgames.com/documentation/unreal-engine/pixel-streaming-in-unreal-engine) would require a running computer or server to render and stream play. I’d revisit Unreal only for a separate native game.
- **Build one small clearing exceptionally well.** Keep the existing seeded layout. Handcraft the living things that a player can approach and reuse them in different arrangements. No paid tools, environment pack or hosted rendering service needed for the first scene.

## What V1 already gives us

The strongest design choice is that learning to recognise a plant helps you survive. The [layout](../../src/game/worldLayout.ts) even gives us a repeatable opening composition, with a cuckooflower ahead on the left and a fern on the right. The [camera](../../src/followCamera.ts) gives the chrysalis its own close orbit. Both moments deserve bespoke art.

The [simulation](../../src/game/simulation.ts) is separate from the meshes. We can compare two versions of the same encounter without changing the rules. All eight tests passed on the reviewed build, including ten scripted runs. Those runs use exact plant and shelter coordinates. A person has to find them in the picture.

### The first thing to fix is contact

I measured the opening approach in the Three.js scene on seed `101`. At 60 simulation steps per second, steering directly at `plant-0`, the smallest vertical gap between the top of the hatchling’s head and the bottom of any edible flower or pod group was **0.59 game units** across the 40 frames before the first bite. Feeding currently depends on ground distance. A more detailed model would make that gap easier to see.

Prototype the interaction with simple shapes first. Give the starter plant a low, naturally bowed fruiting stem. Let the front segments lift while the rear feet hold. Bring the pod and mouth together, close the jaws, then let the stem recoil. Keep steering responsive throughout. Breaking away to hide must cancel the pose immediately. If a pose needs an implausible stretch, change the plant’s reach or review the feeding radius before sculpting.

## First art review · One caterpillar, one cuckooflower, one fern

| View | What to build | What to look for |
| --- | --- | --- |
| Level with the pod | A tapered blue-green body, pale lateral stripe, fine speckling, articulated head, small jointed legs and fleshy gripping prolegs. Model the pod alongside it. | The larva echoes the pod’s shape. A narrow edge of light reveals the animal when it moves. |
| Behind the player | A continuous flexible body with a travelling contraction. A lilac four-petalled flower above the food. Fern fronds arch over a readable patch of shade. | From the normal camera, a new player can point to food and cover before opening the guide. The stripe stays continuous through a tight turn. |
| Under the fern | Warm light through thin leaf edges, cool green reflected light below, soft contact shade beneath the feet. | The body settles into cover. The wasp’s warning remains visible. No frond cuts through the largest larva or blocks the camera. |

Use Adam’s selected side, overhead and backlit photographs when available. Match proportions and colour in neutral light before adding the woodland lighting. Check the larval markings against the [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/butterflies/orange-tip/) and the [seedpod camouflage reference](https://www.yorkshirebutterflies.org.uk/yorkshire-species/orange-tip). Keep private originals and location metadata out of the public repository. Record authorship, permissions and licence for each published asset.

**For the first review**, bring one Cycles portrait, a matching in-game frame, and a short real-time capture of the turn, bite and retreat in portrait orientation. Judge the game from the moving capture. Reserve very shallow focus and individual hairs for the portrait if they obscure play or shimmer on a small screen.

## How the woodland scales

The current glade has a radius of 16 game units. Its [world renderer](../../src/world.ts) already reuses grass, bushes and trees. Keep the walkable surface aligned with the flat collision plane.

| Distance | Treatment |
| --- | --- |
| Within reach | Sculpt the leaves, pods, bark and shelter entrances. Bake fine relief from the detailed models into textures. Put actual geometry along outlines and at points of contact. |
| Across the clearing | Mix a few clumps of grasses, moss, curled oak litter and snapped twigs. Reuse meshes with controlled variations in size, colour and rotation. Keep the first route, shelter mouths and warning shadow clear. |
| Beyond the hedge | Layer trunks, gaps of bright sky and softer canopy silhouettes in the existing haze. Let nearby blades sweep past faster than the distant trees as the player moves. |

Keep the sun direction consistent across all three distances. Try a soft, broken pattern of light on the ground before adding expensive moving shadows. Save strong background blur for the journal or a portrait. When adult flight arrives, check the view from above the flowers before extending the map. A grassland or town level can reuse the placement rules with its own plant and skyline kit.

## What has to change in the game

All eight slots in the [manifest](../../public/models/manifest.json) are currently empty. The [export guide](../blender-asset-guide.md) is a useful starting point for static meshes. These are **proposed** additions for living models.

| Current behaviour | Proposed work and acceptance check |
| --- | --- |
| The [loader](../../src/assets/assetManager.ts) centres the mesh, stores the scene only and uses a generic clone. | Keep [animation clips](https://threejs.org/docs/pages/GLTFLoader.html) with the model. Use [skeleton-aware cloning](https://threejs.org/docs/pages/module-SkeletonUtils) for rigs. Preserve named anchors for mouth, stem base and feet. Test two independent copies, pause, restart and a missing file. |
| A custom [caterpillar](../../src/caterpillar.ts) turns as one piece and reports zero sideways tail reach. | Drive a chain of bones from the existing head trail. Retain tail-based camera pullback, growth, hiding and the climb. Test both smallest and largest stages turning around a stalk. The simulation resolves one body circle, so also inspect the tail for clipping. |
| Custom [host plants](../../src/flora.ts) shrink as a whole when eaten. | Give each plant three removable food groups and a bite point per group. On each confirmed bite remove just that portion. Check approaches from several directions and an interrupted bite. |
| The [wasp](../../src/wasp.ts) that replaced the robin is a low-poly stand-in. | Model it to the [wasp brief](../blender-asset-guide.md#the-wasp). `WingLeft` and `WingRight` beat automatically. Check the hover, the landing and the view from above. |

## Order of work

1. **Prove the first bite.** Use lightweight test meshes, then finish the three subjects above. Review them on the phone before committing to a library of assets.
2. **Complete the playable life stage.** Refine the five growth stages using references. Add garlic mustard, meadow buttercup, the curled oak shelter, wasp, woody stem and thorn-shaped chrysalis. Make the silk girdle catch the light during the final orbit. Check the transition frame by frame for a floating or doubled insect.
3. **Make the adult reveal.** Build separate upper and lower wing patterns, hinged forewings and hindwings, antennae, legs and a curling proboscis. Show the mottled underside when perched. Use the grey-black-tipped **female** for egg laying and the orange-tipped **male** for a passing encounter, following [The Wildlife Trusts’ identification guide](https://www.wildlifetrusts.org/wildlife-explorer/invertebrates/butterflies/orange-tip). Add an egg at the host plant to close the cycle. Adult play needs new game logic and asset slots.
4. **Expand by habitat.** Start with the Small Heath’s fine grasses or the Cinnabar’s ragwort. Give each level a recognisable plant silhouette, light and movement before adding incidental wildlife.

## Release checks for the first scene

- **Compare like for like.** Capture seed `101` at spawn, first bite and under cover with the same camera and lighting, using both procedural and imported art. Check portrait and landscape with the HUD visible.
- **Measure on a real phone.** Record the device, browser, cold-load time, download size, frame times and renderer draw calls before and after. Start with a proposed target of 95% of frames within 33 ms during a two-minute run. Test again after several restarts.
- **Spend detail where it shows.** Start near the [existing mesh budgets](../blender-asset-guide.md). Share textures and combine fixed flower parts while keeping bite groups separate. If the phone struggles, reduce distant foliage and pixel ratio before sacrificing the animal’s silhouette or movement.
- **Keep the project reproducible.** Record the Blender version, source location, export settings, texture credits and asset sizes. Ship only game-ready files in `public/models/`. Keep the procedural fallback working. Run `npm test` and `npm run build` with each integration.

**The first review decision** is how well the caterpillar blends in. Try two takes of the same shot, one with natural camouflage and one with a little more light along the flank. Choose the quietest treatment that lets a new player follow the animal into shade.
