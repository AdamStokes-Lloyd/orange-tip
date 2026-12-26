# Woodland Edge — First Light

## Wall Brown

Open **Field Journal → Wall Brown → Preview**. Choose the [male](Wall%20Brown%20male.blend) or [female](Wall%20Brown%20female.blend) and switch between basking, folding and flight. The [caterpillar](Wall%20Brown%20larva.blend) can crawl, feed and hide. These models load only on opening the preview. The coastal level is still in design.

Two photographs supplied by the project owner guided the folded profile, the orange window and the rings along the hindwing. The [Lepiforum gallery](https://lepiforum.org/wiki/page/Lasiommata_megera) shows the open wings of both sexes. Heidrun Melzer’s [grown caterpillar](https://s2.lepiforum.org/i/75/75423_1.jpg) shows the interrupted pale stripe, short hairs and rows of pale dots. [Brickfields](https://www.brickfieldspark.org/data/butterflywallbrown.htm) describes the finer lines along the back. The textures are drawn in code. No photographs are packed into the models.

Rebuild from the repository root with Blender 4.5.

```sh
blender -b --factory-startup --python-exit-code 1 -P art/orange-tip/wall_brown.py
blender -b --factory-startup --python-exit-code 1 -P art/orange-tip/stride.py -- wall-brown
```

Each adult has a single shared atlas across four independently hinged wings, two pairs of walking legs and a folded pair at the collar. Pass `'wall'` to `createButterflyVisual`. At rest, `shut: 0` spreads the wings to bask and `shut: 1` shows the underside. The larva uses the same 24 bones and four actions as Stride, with its own tapered body, legs, paired tail points and skin in [wall_larva.py](wall_larva.py).

## Meadow grasses

[Previous edge](meadow-grasses/before.jpg) · [Meadow](meadow-grasses/meadow.jpg) · [Nodding ear](meadow-grasses/ear.jpg) · [Open panicle](meadow-grasses/panicle.jpg) · [Autumn](meadow-grasses/autumn.jpg) · [Winter](meadow-grasses/winter.jpg)

Open [Meadow grasses.blend](Meadow%20grasses.blend) in Blender 4.5 to edit the three forms. The project owner’s photos of the pale seed head and the moth on a bowed stem guided the folded husks and arch of the ear. The wider views suggested a second, open spray of reddish spikelets rising above a mix of green blades and curled straw. The [construction script](meadow_grasses.py) exports the three meshes at a common root before arranging them side by side in Blender. The [game model](../../public/models/meadow-grasses.glb) uses vertex colours and contains 616 triangles in 31,856 bytes. The photos stay outside the project.

[Ground cover](../../src/understory.ts) grows taller and sets seed more often near the hedge. The opening route stays clear of tall stems. Each head shares its tuft’s visibility range, and the grass bows under the caterpillar, moves in a light breeze and flattens in snow. Grass adds no collision boundaries.

[Crawl before](meadow-grasses/before-approach.jpg) · [Crawl after](meadow-grasses/approach.jpg) · [Portrait](meadow-grasses/portrait.jpg) · [Flight before](meadow-grasses/before-flight.jpg) · [Flight after](meadow-grasses/flight.jpg)

The game captures use seed `101` on High with the HUD hidden. The close-ups and seasonal views use review cameras. At 1280 × 720 the follow camera frame went from 90 draw calls and 262,004 triangles to 92 calls and 302,666 triangles. The flight frame went from 54 calls and 120,966 triangles to 56 calls and 142,624 triangles. These counts include shadows. The 420 × 760 portrait checks framing only. Phone frame rates remain untested.

## Woodland hedgerow

[Previous edge](woodland-hedge/before.jpg) · [Blossom](woodland-hedge/hedgerow.jpg) · [Autumn](woodland-hedge/autumn.jpg) · [Winter](woodland-hedge/winter.jpg) · [Hawthorn](woodland-hedge/hawthorn.jpg) · [Bramble](woodland-hedge/bramble.jpg) · [Bilberry](woodland-hedge/bilberry.jpg)

Open [Woodland hedge.blend](Woodland%20hedge.blend) in Blender 4.5 for the three spring shrubs. The Outliner also holds the hidden fruit and distant thicket. The [construction script](woodland_hedge.py) builds the scene and [game model](../../public/models/woodland-hedge.glb). The project owner’s photographs guided the angular hawthorn shoots with clusters of white flowers, the arching bramble canes with three serrated leaflets and the smaller upright bilberry shoots with hanging pink bells. The [texture generator](hedge_atlas.py) draws the leaves, blossom and fruit into one packed 480 × 640 image. The photographs stay outside the project.

[The game](../../src/hedgerow.ts) reuses the 46 original positions and collision boundaries. A second row of 40 simpler shrubs fills the space between the clearing and the painted woodland. These are scenery only. The branches stay in place as the blossom gives way to fruit, then the leaves fall and return in spring. Each bent spray uses four triangles, so a close side view can reveal the thin edges. The complete export contains 9,736 triangles across all layers and occupies 727,148 bytes.

[Crawl before](woodland-hedge/before-approach.jpg) · [Crawl after](woodland-hedge/approach.jpg) · [Portrait](woodland-hedge/portrait.jpg) · [Flight before](woodland-hedge/before-flight.jpg) · [Flight after](woodland-hedge/flight.jpg)

The captures use seed `101` on High with the HUD hidden. The seasonal views and individual shrubs use review cameras. The paired gameplay views use the follow and chase cameras at 1280 × 720. In the crawl frame the renderer went from 80 calls and 226,988 triangles to 90 calls and 262,004 triangles. In flight it went from 44 calls and 103,186 triangles to 54 calls and 120,966 triangles. These are whole frames including shadows. The 420 × 760 portrait checks framing. Frame rate on a phone still needs testing.

## Adult Orange-tips

[Watch a male feed and take off](adults/feeding.mp4) · [Garlic mustard](adults/male-feeding.jpg) · [Cuckooflower](adults/cuckooflower.jpg) · [Feeding detail](adults/detail.jpg) · [Resting female](adults/female-feeding.jpg)

The project owner’s three views of a male on a pink flower guided the shape of the folded wings, the broken olive marbling, pale hairs and ringed antennae. The [UK Wildflowers photographs](https://www.ukwildflowers.com/Web_pages/anthocharis_cardamines_orange_tip.htm) and [Butterfly Conservation Yorkshire guide](https://www.yorkshirebutterflies.org.uk/yorkshire-species/orange-tip) helped distinguish the upper wings. The photographs stay outside the project. The [scale patterns](orange_tip_wings.py) follow the veins and outlines of each wing. At rest the hindwing covers most of the male’s orange patch.

Open the [female](Orange-tip%20female.blend) or [male](Orange-tip%20male.blend) in Blender 4.5. Each wing hinge carries a forewing and hindwing with separate upper and lower surfaces. The `Flex`, `Perch` and `Sip` shape keys control wing curvature, legs and proboscis. Run the following command in this directory to rebuild both scenes and the [female](../../public/models/orange-tip-female.glb) and [male](../../public/models/orange-tip-male.glb) game models. Save manual edits separately before rebuilding.

```sh
blender -b --factory-startup --python-exit-code 1 -P adult_orange_tips.py
```

| View | Painted fallback | Blender adult |
| --- | --- | --- |
| Female | [Before](adults/before-female.jpg) | [After](adults/female.jpg) |
| Male | [Before](adults/before-male.jpg) | [After](adults/male.jpg) |
| Folded male | [Before](adults/before-fold.jpg) | [After](adults/male-feeding.jpg) |
| Chase camera | [Before](adults/before-flight.jpg) | [After](adults/flight.jpg) · [Portrait](adults/portrait.jpg) |

The stills use seed `101` on High with one adult and the HUD hidden. The close-ups use review cameras. The folded comparison poses the fallback at the same flower. Earlier males stayed airborne. The 10-second clip follows the running flight stage from a fixed review camera at 896 × 504 and 24 frames per second.

Each model contains 10,338 triangles. The female GLB occupies 958,420 bytes and the male 959,820 bytes. In the 1280 × 720 chase view the whole frame went from 92 draw calls and 280,426 triangles to 93 calls and 300,116 triangles including shadows. The portrait checks framing at 420 × 760. Frame rates on physical phones remain untested.

## Meadow buttercup

[Flower detail](meadow-buttercup/flower.jpg) · [Whole plant](meadow-buttercup/plant.jpg) · [Previous approach](meadow-buttercup/before.jpg) · [New approach](meadow-buttercup/approach.jpg) · [Portrait](meadow-buttercup/portrait.jpg) · [Landing](meadow-buttercup/landing.jpg)

Open [Meadow buttercup.blend](Meadow%20buttercup.blend) in Blender 4.5 to edit the plant. The [construction script](meadow_buttercup.py) generates both the scene and the [game model](../../public/models/meadow-buttercup.glb). The project owner’s photographs guided the shallow main flower, the deeper side cup, two stages of bud opening and the fine rays that fade towards the petal tips. The photos stay outside the project. All ten petals share a generated 384 × 384 texture. Their folds catch the moving light.

The main flower centres on the existing landing point at height 1.45. The buttercup remains a non-host. The captures use the game renderer on High with seed `101` and no HUD. Both approach shots and the 420 × 760 portrait use the follow camera. The close-ups and the adult at rest use review cameras. These earlier captures show the painted adult.

The export uses two meshes, 8,610 triangles and 291,892 bytes. In the paired 1280 × 720 approach shots, the renderer reported 103 draw calls and 184,936 triangles with the procedural fallback, then 80 calls and 226,988 triangles with the new model. These are whole-frame counts, including shadows. Device performance still needs a phone test.

## Under the oak

[Oak shelter](under-the-oak/shelter.jpg) · [Entrance](under-the-oak/entrance.jpg) · [Midrib](under-the-oak/midrib.jpg) · [Garlic mustard](under-the-oak/mustard.jpg) · [Flowers](under-the-oak/blooms.jpg) · [Feeding](under-the-oak/feeding.jpg) · [Clearing](under-the-oak/clearing.jpg) · [Follow camera](under-the-oak/play.jpg)

These are Three.js captures on High with seed `101` at 960 × 540. The last view uses the normal game camera with the HUD hidden. The others use review cameras. Open [Under the oak.blend](Under%20the%20oak.blend) in Blender 4.5 for the editable pair. The [construction script](shelter_and_mustard.py) generates and packs the vein patterns and exports each model at its own origin before arranging them side by side.

The project owner’s September photograph guided the curled entrance of the [oak leaf](../../public/models/oak-leaf.glb). The April close-up supplied the lobes, raised midrib and weathered edges. The leaf curls along its midrib until the stalk end and tip rest in the litter. The arch is sized for the final instar. The two grounded ends have rounded collision boundaries that rotate with the leaf. Crawl through either opening and hold Hide to take cover. The photographs remain outside the repository.

For [garlic mustard](../../public/models/garlic-mustard.glb), the [RHS](https://www.rhs.org.uk/plants/41250/alliaria-petiolata/details) and [Minnesota Wildflowers](https://www.minnesotawildflowers.info/flower/garlic-mustard) informed the changing shape of the toothed leaves, white four-petalled flowers and slender upright fruit. Three additional pods near the ground let a hatchling feed. Only those lower pods disappear, one per bite. They share the cuckooflower’s `SiliqueArm` attachment convention.

The oak contains 4,452 triangles. The mustard contains 8,276 with one pod template. The two GLBs total 579,932 bytes. For the opening view above, replacing the placeholders reduced draw calls from 164 to 111 and increased triangles from 183,044 to 239,590, including shadows. These are renderer counts for one frame. Actual frame rate depends on the device.

## Woodland floor

[Original ground](woodland-floor/before.jpg) · [Refined ground](woodland-floor/after.jpg) · [First approach](woodland-floor/path.jpg) · [Leaf litter](woodland-floor/litter.jpg) · [Rootlets](woodland-floor/roots.jpg)

The first two captures use the same follow camera at 960 × 540 on High, with seed `101` and the HUD hidden. The others use closer review cameras. Compare [undisturbed moss](woodland-floor/moss.jpg) with [the caterpillar crossing it](woodland-floor/crossing.jpg) from the same angle.

The project owner’s May photograph informed the contrast between pale moss cushions and darker upright shoots. The September close-ups informed the curved needles and fine stalks. The spring woodland guided the pools of light and the broader leaves at the edge. Autumn and winter references supplied the folds and dark undersides of old litter. The originals stay outside the game and repository.

[Blender’s floor script](floor.py) generates a seamless 1536 × 1536 [soil texture](../../public/models/woodland-floor.jpg) and a 512 × 512 [shared texture](../../public/models/floor-detail.png). The two moss types occupy the lower half and the two leaf silhouettes occupy the upper half. Run the floor command below to regenerate just these textures. The [Three.js ground cover](../../src/understory.ts) supplies the shape of each patch and places the rootlets at the fern crowns.

The ground remains level for collision and foot placement. Six samples along the caterpillar’s trail press the cover down locally. The material restores it as the tail passes or the caterpillar climbs. The graphics settings adjust the viewing distance per layer. Groups outside the camera view are skipped with a margin for shadow casters. Small ground details provide no additional hiding bonus.

## Original First Light study

[See the clearing](first-light/clearing.jpg) · [Flower detail](first-light/bloom.jpg) · [Feeding](first-light/bite.jpg) · [Fern](first-light/shelter.jpg) · [Phone layout](first-light/play.jpg)

The four close and angled views use review cameras in the Three.js scene. The phone layout shows the regular follow camera in a mobile Chromium viewport. Run the game with `?seed=101` to approach the same cuckooflower and fern. The Field Guide (**?**) contains the graphics settings.

Open [First Light.blend](First%20Light.blend) in Blender 4.5. Switch to Material Preview to inspect the packed petal veins. The [plant script](first_light.py) samples flower surfaces and colour from [Silique](Silique.blend), which used the project owner’s local photographs as references. The fern is a provisional woodland form. Its nine arches leave space around the solid crown for the final instar. A low side view of a local fern showing the base and a mature cuckooflower pod in profile would help refine both silhouettes.

The [flower](../../public/models/cuckooflower.glb) stores one bowed pod template. Keep its name `SiliqueArm`, base at the origin and tip one unit along local +Z (+Y after export). The game places three copies down low so the hatchling can feed from the ground. That height and the pull towards the mouth are gameplay choices. Each bite takes 20 frames at 24 fps. The [fern](../../public/models/fern.glb) uses a single vertex-coloured mesh. Both exports carry a `firstLight` marker to preserve authored origins and scale.

## Graphics settings and rebuilding

| Field Guide setting | Pixel ratio cap | Shadow map | Base detail radius |
| --- | --- | --- | --- |
| Performance | 1 | Off | 6, without dew |
| High (default) | 1.5 | 1024 | 9 |
| Ultra | 2 | 2048 | 14 |

To regenerate the plants, shelters and ground textures, run these commands in this directory. The scripts overwrite their Blender scenes, GLBs and ground textures. Save any manual changes separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P first_light.py
blender -b --factory-startup --python-exit-code 1 -P shelter_and_mustard.py
blender -b --factory-startup --python-exit-code 1 -P meadow_buttercup.py
blender -b --factory-startup --python-exit-code 1 -P woodland_hedge.py
blender -b --factory-startup --python-exit-code 1 -P meadow_grasses.py
blender -b --factory-startup --python-exit-code 1 -P floor.py
```

# Stride · playable Orange-tip

[Open the motion review](motion.html) locally. Select **Crawl**, **Feed**, **Hide** or **Idle**. Drag the slider to scrub and select ¼× to follow individual footfalls. The player uses Blender renders. The playable caterpillar uses [orange-tip.glb](../../public/models/orange-tip.glb).

[Stride.blend](Stride.blend) opens on the 24-frame crawl. Press Space to play. Toggle overlays with Shift+Alt+Z to see the rig. Select OrangeTipRig and use the Dope Sheet’s Action Editor to choose a clip. The last frame of each loop repeats the first, so stop playback one frame early.

| Action | Blender keys at 24 fps | In game |
| --- | --- | --- |
| Crawl | 1–25 | A wave runs from the claspers towards the head. One cycle advances 0.46 game units at scale 1. |
| Feed | 1–21 | Each bite lasts 20 frames (0.83 seconds). The jaws close in time with the food event. |
| Hide | 1–9 | The head retracts and the belly settles. Slow movement still plays the crawl. |
| Idle | 1–49 | The front lifts and searches while the feet remain planted. |

The game mesh uses the body and head colours from Silique. I thickened the silhouette for the follow camera, painted fine markings into a 768 × 256 texture and omitted individual hairs. The same mesh scales through all five instars. The gait and timing are artistic approximations. Each leg pair shares a control, so individual left and right feet cannot grip different surfaces independently.

The rig has 14 axial controls, eight grip controls and two mandibles. [The animator](../../src/stride.ts) bends each segment along the path recorded by the head. Blender supplies the in-place action. The game layers it over a bite or tuck using the first Hide frame as the neutral pose. Preserve the clip names, matching Crawl and Hide channels, bone names, head origin and stride property when editing.

The GLB contains 1,952 triangles, one material and a single skinned mesh. It uses one draw call for the animal plus the existing separate ground shadow. Set the caterpillar GLB to `null` in [the manifest](../../public/models/manifest.json) to use the procedural fallback.

## Rebuild Stride

Run in this directory with Blender 4.5 LTS. The first command reads Silique and **replaces** Stride.blend and the game GLB. Save manual edits under another name before rebuilding. Blender may warn that the mesh has no armature parent during export. The modifier points to the sole armature. Keeping the mesh at the glTF scene root avoids inheriting a second transform. The editable scene restores the parent.

```sh
blender -b --factory-startup --python-exit-code 1 -P stride.py
blender -b Stride.blend --python-exit-code 1 -P motion_frames.py -- frames
```

The second command renders optional review frames. Use FFmpeg to tile them into the four local sheets for motion.html. The sheets stay outside the game build.

```sh
ffmpeg -i frames/Crawl-%02d.png -vf tile=4x6 -frames:v 1 -q:v 2 Crawl.jpg
ffmpeg -i frames/Feed-%02d.png -vf tile=4x5 -frames:v 1 -q:v 2 Feed.jpg
ffmpeg -i frames/Hide-%02d.png -vf tile=3x3 -frames:v 1 -q:v 2 Hide.jpg
ffmpeg -i frames/Idle-%02d.png -vf tile=4x4 -frames:v 1 -q:v 2 Idle.jpg
```

Run `npm test` and `npm run build` from the project root. The rig tests use Three.js with a substitute image decoder and canvas. Check the texture, frame pacing and tight turns in the game on a phone as part of visual review.

# Silique · Orange-tip caterpillar

[Open the caterpillar comparison](larva-review.html) in a browser. Pick **Head**, **Body** or **Meadow** and switch between **Earlier** and **Refined**. The camera stays put when you change models. Click or tap to enlarge a detail, drag to inspect it and tap again to reset.

![Refined caterpillar reaching for a bud](At%20the%20bud.png)

The [editable scene](Silique.blend) opens on the [full body](Silique.png). Camera 02 shows the [head and bud](At%20the%20bud.png), and camera 01 gives the [wider feeding view](Meadow%20feeding.png). The original Meadow light scene supplies the plant, backdrop and lighting. All renders use Cycles.

In the head view, look for the small eyes, short antennae, folded neck, leg joints and hooked claws. Along the body, the folds change depth and spacing. The pale stripe runs beneath the breathing openings. Fine hairs and their sockets follow the folds. The abdominal prolegs curve round the pod, with a pair of claspers at the tail.

This is an interpretation of a late-instar larva based on the references below. The distribution of hairs, colour and soft tissue shapes are artistic approximations. The study is posed for close-up review and has no animation rig. No game files depend on it.

## Rebuild the refined study

Use Blender 4.5 LTS from this directory. [larva.py](larva.py) loads geometry helpers from [orange_forms.py](orange_forms.py) and works on the Meadow light scene in memory. The first command recreates the two earlier camera views. The second replaces the larva and writes a separate scene and three PNGs. Back up any edits to those outputs first.

```sh
blender -b "Meadow light.blend" --python-exit-code 1 -P larva.py -- before face profile
blender -b "Meadow light.blend" --python-exit-code 1 -P larva.py -- final face profile wide
blender -b "Silique.blend" --python-exit-code 1 -P check_scene.py
```

The checks cover the grip of each of the ten abdominal feet, the head and collar joins, the mouth at the bud, the eyes and spiracles, plus the earlier egg and scene checks.

---

# Meadow light

[Open the local review](review.html) in a browser, then choose Feeding, Flowers or Eggs. Tap a detail to magnify it, move across the image to inspect it and tap again to reset. First study shows the original composition for comparison. The viewer works offline when kept beside the four PNGs.

![Orange-tip feeding study](Meadow%20light.png)

## The Blender scene

[Meadow light.blend](Meadow%20light.blend) is the editable Blender 4.5 LTS scene. It contains two separate cuckooflower shoots, a late-instar Orange-tip, three individual eggs and a meadow backdrop. All geometry and materials were made for this scene. No photographs or external textures are needed. These posed, high-detail meshes are for art review. They have no animation rig and are outside the game’s asset directory.

| Camera | What to inspect |
| --- | --- |
| 01 · [Meadow light](Meadow%20light.png) | The larva grips the fruit, with its jaws against a pink-tipped bud. |
| 02 · Head study | Inspect the mouthparts and body markings in Blender. |
| 03 · [Cuckooflower](Cuckooflower.png) | Compare the green throat, white petal bases, fine forks in the veins, pollen and curled anthers. |
| 04 · [Eggs under the flowers](Under%20the%20flowers.png) | Look beneath a separate flowering shoot. There are two eggs at the fork and one higher on a flower stalk. |

Select any camera in the Photography collection, then use View → Cameras → Set Active Object as Camera. F12 renders the selected view.

## Reference notes

Seven photographs supplied by the project owner of local cuckooflowers informed the flowering stages, the range from white to lilac, the light through the petals, and the arrangement of eggs beneath the buds. The three eggs are a study of that particular observation. The [Woolhope Naturalists’ Field Club account](https://www.woolhopeclub.org.uk/system/files/documents/transaction/1886-1889-woolhope-club-transactions_3.pdf#page=127) informed the approximate 1.1 × 0.52 mm shell dimensions. The number of sculpted ridges is an artistic approximation.

For the larva, the [Woodland Trust](https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/butterflies/orange-tip/) and [Onze Natuur](https://www.onzenatuur.be/soortenbank/oranjetipje) informed the lateral stripe and body profile. [Moorend Nature](https://www.moorendnature.com/photo_14511148.html) informed the rows of spots. [Kew](https://growwild.kew.org/plants/cuckoo-flower) and [UK Southwest](https://www.uksouthwest.net/wildflowers/brassicaceae/cardamine-pratensis.html) provided additional plant references.

## Rebuilding

The optional [construction script](study.py) uses Blender’s bundled Python. From this directory, run the following with the Blender executable on your path. Full builds replace the corresponding study files, so save hand edits under a new name first.

```sh
blender -b --factory-startup -P study.py -- proof
blender -b --factory-startup -P study.py -- portrait meadow eggs bloom
```

The [scene checks](check_scene.py) verify attachment of all three eggs, egg lengths along their own axes, contact with the plant, camera count and external file dependencies. Run them without rendering.

```sh
blender -b "Meadow light.blend" --python-exit-code 1 -P check_scene.py
```

[First bite](First%20bite.blend) and [the original render](First%20bite.png) remain unchanged. The original script is in commit `d42ab7f`.

## The climbing cane

[Climb](pupation-stem/climb.jpg) | [From above](pupation-stem/above.jpg)

Run [pupation_stem.py](pupation_stem.py) in Blender 4.5 to rebuild [Pupation stem.blend](Pupation%20stem.blend) and the [game model](../../public/models/pupation-stem.glb). The grain follows a straight cylinder through the last foothold at 1.5 units. Above it the cane bows towards a broken rim. The fork and curled copper leaves mark the side the caterpillar avoids. The vertex-coloured mesh uses 61,628 bytes, 1,820 triangles and one draw per colour pass.

These 576 px Cycles studies use the game meshes, a posed Stride climb with the follow camera and a separate overhead view with the beacon. The light and plain ground are for inspection. They omit the woodland and screen effects. Draw counts here and below count mesh primitives once, excluding shadows and game effects.

## Orange-tip chrysalis

[Last larval frame](orange-tip-case/before.jpg) | [First case frame](orange-tip-case/after.jpg) | [Orbit](orange-tip-case/orbit.jpg) | [Autumn](orange-tip-case/autumn.jpg) | [Snow](orange-tip-case/snow.jpg) | [Spring](orange-tip-case/spring.jpg) | [Emergence](orange-tip-case/emerge.jpg) | [Empty case](orange-tip-case/empty.jpg)

Run [orange_tip_case.py](orange_tip_case.py) in Blender 4.5 for [Orange-tip case.blend](Orange-tip%20case.blend) and the [game model](../../public/models/orange-tip-case.glb). The wing margins meet a keeled, tapering cap. Six folds lead down to the tail pad. The two vertex-coloured meshes use 68,992 bytes, 2,480 triangles and two draws per colour pass. The game supplies the fresh green wash, winter brown, silk and opening angle.

The Cycles studies use successive 60 Hz poses across the handover, the orbit and season cameras, and the posed female at 19.6 seconds. The empty view holds the camera on the case and omits the female. Autumn colour and snow are approximations on the mesh, without the weather particles or woodland.

## Common wasp

[Close hover](common-wasp/hover.jpg) | [From above](common-wasp/overhead.jpg) | [Hunting distance](common-wasp/hunt.jpg)

Run [common_wasp.py](common_wasp.py) in Blender 4.5 to build [Common wasp.blend](Common%20wasp.blend) and the [game model](../../public/models/common-wasp.glb). The yellow mask carries a dark anchor. A narrow waist joins the thorax to scalloped bands that remain visible between the swept wings. Each hinge carries a forewing and hindwing with fine veins. The legs trail further back towards the rear pair.

The vertex-coloured export uses 167,660 bytes and 5,902 triangles. The body and two single-pass transparent wings take three draws per colour pass. The Cycles studies freeze three points of the game's wing stroke under soft light. The distance view is about 7.5 units away. These stills do not measure phone frame rate or show motion blur.

## Marbled White

[By day](downland/downland-day.jpg) | [By moonlight](downland/downland-night.jpg) | [Caterpillar](downland/larva.png) | [Female](downland/marbled-white-female.jpg) and [underside](downland/marbled-white-female-below.jpg) | [Male](downland/marbled-white-male.jpg) and [underside](downland/marbled-white-male-below.jpg) | [Red Fescue](downland/red-fescue.jpg) | [Knapweed](downland/knapweed.jpg) and [bloom](downland/knapweed-bloom.jpg) | [Ground beetle](downland/ground-beetle.jpg) and [from above](downland/ground-beetle-above.jpg) | [Chrysalis](downland/marbled-white-case.jpg) and [open](downland/marbled-white-case-open.jpg)

| Model | Blender scene | Bytes | Triangles | Draws |
| --- | --- | --- | --- | --- |
| [Caterpillar](../../public/models/marbled-white-larva.glb) | [Marbled White larva](Marbled%20White%20larva.blend) | 277,248 | 2,415 | 1 |
| [Female](../../public/models/marbled-white-female.glb) | [Marbled White female](Marbled%20White%20female.blend) | 645,136 | 8,770 | 7 |
| [Male](../../public/models/marbled-white-male.glb) | [Marbled White male](Marbled%20White%20male.blend) | 652,112 | 8,770 | 7 |
| [Red Fescue](../../public/models/red-fescue.glb) | [Red fescue](Red%20fescue.blend) | 125,424 | 2,461 | 1 |
| [Common Knapweed](../../public/models/knapweed.glb) | [Knapweed](Knapweed.blend) | 230,628 | 4,338 | 1 |
| [Violet Ground Beetle](../../public/models/ground-beetle.glb) | [Ground beetle](Ground%20beetle.blend) | 163,204 | 5,934 | 11 |
| [Chrysalis](../../public/models/marbled-white-case.glb) | [Marbled White case](Marbled%20White%20case.blend) | 85,168 | 2,633 | 2 |

Rebuild from this directory with Blender 4.5. The scripts overwrite the scenes, models and captures. Save manual edits separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P stride.py -- marbled-white
blender -b --factory-startup --python-exit-code 1 -P downland.py -- female male fescue knapweed
blender -b --factory-startup --python-exit-code 1 -P downland_life.py -- ground-beetle marbled-white-case
blender -b --factory-startup --python-exit-code 1 -P downland_scenes.py -- day night
```

The caterpillar uses the Stride rig and the adults use the Orange-tip hinges and body. Manifest sizing gives the female a span of 2.2 units and the male 2.0, close to the ratio of their natural wingspans. The ink of his underside is grey where hers is yellow-brown.

The fescue leaves rise steeply from the crown before they arch, so the caterpillar shows at the foot. The highest knapweed head faces straight up with its `Bloom` marker at height 2. Both plants are larger in the flower than in nature, to suit the adults. The beetle’s violet comes from vertex colour on the margins alone. The [description by Frohawk and the photographs at UK Butterflies](https://www.ukbutterflies.co.uk/species.php?species=galathea) informed the cream wing cases, flushed head, ringed abdomen and dark raised pores of the chrysalis. Its skin is a generated 256 × 384 texture. [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Carabus_violaceus) photographs informed the beetle and the two plants. No photograph is stored here or used in a texture.

The captures are Cycles studies on a plain green ground, with a sun or a blue moon that only approximates the light of the game. The two views together use the exported models. Phone performance is unmeasured.

## Emperor moths

Rebuild the [male](Emperor%20male.blend) from this directory with Blender 4.5 using `blender -b --factory-startup --python-exit-code 1 -P moor.py -- male`. Save manual edits separately first. The [script](moor.py) shares the adult Orange-tip hinges, leg poses and wing flex. Each blade samples both sides from a single generated 704 × 704 JPEG shared across the moth. The separate combs pivot at the head.

The male has 7,614 triangles and occupies 679,868 bytes. The Cycles studies show the [open wings](moor/emperor-male.jpg), [antennae](moor/combs.jpg) and [raised wings](moor/flight.jpg) with 0.3 radians of forewing sweep. Phone performance remains unmeasured.

Use `-- female` for the [female scene](Emperor%20female.blend) or `-- male female` for both. The [female](moor/emperor-female.jpg) has shorter antenna teeth, a heavier abdomen and blue-grey wings. Her GLB contains 7,614 triangles in 681,144 bytes. Manifest sizing gives her a span of 2.625 units against the male’s 2.1.

## Heather

Rebuild [Heather.blend](Heather.blend) with `blender -b --factory-startup --python-exit-code 1 -P moor.py -- heather`. The [Cycles study](moor/heather.jpg) shows twelve woody shoots with paired scale leaves and open pink bells. The crown stays at ground level with the `firstLight` marker. The single vertex-coloured mesh spans 1.42 × 1.59 units and stands 1.71 high. It uses 2,832 triangles in 194,564 bytes. The leaves are thin triangles and the bells have square mouths for the repeated clumps.

## The rest of the moor

[Caterpillar at each size](moor/caterpillar-ages.jpg) · [Plants](moor/plants-in-game.jpg) · [Cocoon through the year](moor/cocoon-year.jpg)

These three are captures of the game with `?level=emperor_moth&seed=7` on High, from review cameras with the HUD hidden. The studies in the table are Cycles renders.

| Model | Scene and study | Triangles | Bytes | Draws |
| --- | --- | --- | --- | --- |
| [Caterpillar](../../public/models/emperor-larva.glb) | [Scene](Emperor%20larva.blend) · [Study](moor/emperor-larva.jpg) | 4,248 | 362,072 | 1 |
| [Cocoon](../../public/models/emperor-cocoon.glb) | [Scene](Emperor%20cocoon.blend) · [Study](moor/emperor-cocoon.jpg) | 1,856 | 118,536 | 17 |
| [Birch bark](../../public/models/birch-bark.glb) | [Scene](Birch%20bark.blend) · [Study](moor/birch-bark.jpg) | 7,044 | 183,944 | 1 |
| [Bramble](../../public/models/bramble.glb) | [Scene](Bramble.blend) · [Study](moor/bramble.jpg) | 3,131 | 212,392 | 1 |
| [Bog asphodel](../../public/models/bog-asphodel.glb) | [Scene](Bog%20asphodel.blend) · [Study](moor/bog-asphodel.jpg) | 2,285 | 162,696 | 1 |
| [Gorse](../../public/models/gorse.glb) | [Scene](Gorse.blend) · [Study](moor/gorse.jpg) | 1,052 | 138,360 | 1 for all |
| [Silver birch](../../public/models/birch.glb) | [Scene](Birch.blend) · [Study](moor/birch.jpg) | 1,268 | 156,168 | 1 for all |

Triangles and draws are for one of each and leave out shadows. Every picture is generated by the scripts. No photograph is in the project.

The **caterpillar** wears the Stride rig. The clear channel of its picture holds the order in which each part turns from black, so [one number](../../src/caterpillarCoat.ts) takes it from hatchling to full size. The band low on each side comes first and is orange until the green reaches it. The hoops and bristles never turn. Each raised wart is a five-sided bud with five bristles, which is simpler than the real thing.

The **cocoon** is one shell of matted thread and sixteen spines, each hinged at the neck. [The game](../../src/cocoon.ts) thins and pales the shell while it is spun, and opens the spines as the moth climbs out.

The **bramble** has arching canes with leaves in threes and fives and pale pink flowers. The **bog asphodel** has six-pointed yellow stars on upright spikes over flat, curved leaves. In spring [the game](../../src/moorPlants.ts) leaves out the triangles that use the blossom corner of their pictures, and dries the asphodel stalks to brown.

**Gorse** and **silver birch** are flat cut-out sprays round a solid middle, lit as one rounded shape. They are landmarks seen from a distance, and a very close view shows the flat sprays. Gorse keeps its flowers all year. The birch turns gold and drops its leaves for the winter, which is done in `src/moor.ts`.

Whole frames were counted with the renderer before and after the four plants, the caterpillar’s coat and the cocoon went in, including shadows, at 390 × 844 and 844 × 390. Over 55 matching views of the caterpillar, plants, seasons and flight, the largest rise in triangles was 3.7% (366,882 to 380,618, among several plants) and the largest rise in draw calls was 6% (83 to 88, beside the bramble). Open flight went from 501,130 triangles to 487,566. Phone frame rates remain untested.

To rebuild, run these in this directory with Blender 4.5. Each replaces its own scene, study and game model, so save manual edits separately first. The [moor script](moor_life.py) builds all but the caterpillar and paints its cut-out pictures with the [atlas script](moor_atlas.py). The caterpillar comes from [stride.py](stride.py) with [its own skin](emperor_skin.py).

```sh
blender -b --factory-startup --python-exit-code 1 -P stride.py -- emperor
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- emperor-cocoon
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- birch-bark
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- bramble
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- bog-asphodel
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- gorse
blender -b --factory-startup --python-exit-code 1 -P moor_life.py -- birch
```

## Swallowtail: the caterpillar

[Both coats](fen/larva.jpg) · [The third moult and the horn, in the game](fen/larva-moult.jpg)

| Part of [the model](../../public/models/swallowtail-larva.glb) | Triangles | Draws |
| --- | --- | --- |
| Caterpillar | 2,940 | 1 |
| Horn, only while it is out | 272 | 1 |
| Shed skin, after a moult | 240 | 1 |

The file is 325,984 bytes. Triangles and draws leave out shadows, which draw each part once more.

It is the Stride rig with a stouter body, four rings to a segment, a small round head and small true legs. [stride.py](stride.py) builds it with [its own script](swallowtail_larva.py). Rebuild the [scene](Swallowtail%20larva.blend), the study and the game model from this directory with Blender 4.5. Save manual edits separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P stride.py -- swallowtail
```

One generated picture holds two coats. Up to the third instar it is black with a ragged chalky saddle, and short bristles. From the fourth it is green, smooth and glossy, with a black hoop on each segment broken by orange spots, and stripes on the head. The hoops sit a little towards the tail of each segment, because the game is mostly seen from behind. The [UK Butterflies page](https://www.ukbutterflies.co.uk/species.php?species=machaon) describes both coats and the forked horn. The number and size of the bristles and spots are artistic approximations. No photograph is used.

At a moult [the game](../../src/caterpillarCoat.ts) opens the old skin along the back and slides it off over the tail in 1.25 seconds, bunching it up as it goes. It is the same mesh and the same draw, with one more look at the picture. The new skin is pale and wet for a moment, and a crumpled skin is left on the ground.

The horn is two tapering prongs from one swollen base. Its shape keys follow the curve of each prong, so it grows from the base outwards. In the study it is shown out. The scene hides the bristles of the green one with a mask, but the exported mesh has them.

Phone performance is unmeasured.

## Swallowtail: the fen

Nothing here comes from Blender or from a photograph. The whole place is painted and built when the level starts, so it adds no files to download beyond the code.

- `src/fenPlants.ts` paints the sheet of sedge, reed, rush, herbs, moss, bark and lily pads with the same brushes as the downland turf, and cuts the reeds, alders and sallows from it. It also paints the peat floor.
- `src/fenSky.ts` paints the wide sky, the reed beds and the carr along the skyline. Two drainage mills with turning arms and a far-off sail stand on it as landmarks. The rainbow is worked out round the point opposite the sun: 40 degrees out from it, red outside, with a fainter second bow at 50. The sun stands 25 degrees up, so that the bow clears the reeds.
- `src/fenWater.ts` draws all the water as one flat sheet. It mirrors the painted sky and a sketch of the reeds on the bank, and grows clear and dark where one looks straight down.
- `src/rain.ts` draws the streaks, the splashes and the drops that cling to the plants.

Trial tips for the next person: the rain starts 16 to 24 seconds into each half. It is seen best against the reeds, and the bow only with the sun behind the camera, towards +x and +z. The colours of the winter water are set twice, in `FEN_SURFACE` for what lies under it and in `fenWater.ts` for the surface.

With the plain plants, on High at 390 × 844, the views checked drew 60,000 to 210,000 triangles in 27 to 77 calls, with 14 to 23 textures. Frame times were measured on a PC with its processor slowed four times, beside the downland level. No phone has been timed.

## Swallowtail: the plants, the reed and the stretch-spider

[In the game](fen/plants-and-spider.jpg) | [Milk-parsley](fen/milk-parsley.jpg) and [its low fronds](fen/milk-parsley-low.jpg) | [Ragged-Robin](fen/ragged-robin.jpg) and [bloom](fen/ragged-robin-bloom.jpg) | [Reed](fen/reed-stem.jpg) | [Stretch-spider](fen/stretch-spider.jpg) and [from above](fen/stretch-spider-above.jpg)

| Model | Blender scene | Bytes | Triangles | Draws |
| --- | --- | --- | --- | --- |
| [Milk-parsley](../../public/models/milk-parsley.glb) | [Milk-parsley](Milk-parsley.blend) | 370,152 | 4,727, and 124 in each of 3 fronds | 4 in the crawl, 1 in the flight |
| [Ragged-Robin](../../public/models/ragged-robin.glb) | [Ragged-Robin](Ragged-Robin.blend) | 86,672 | 2,088 | 1 |
| [Old reed](../../public/models/reed-stem.glb) | [Reed stem](Reed%20stem.blend) | 87,512 | 2,407 | 1 |
| [Stretch-spider](../../public/models/stretch-spider.glb) | [Stretch-spider](Stretch-spider.blend) | 168,412 | 2,546 | 1 |

Draws leave out shadows, which draw each part once more. The plants use vertex colours and no pictures. The spider has one generated 512 × 512 picture. Rebuild from this directory with Blender 4.5. The scripts overwrite the scenes, models and studies. Save manual edits separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P fen_plants.py -- milk-parsley ragged-robin reed-stem
blender -b --factory-startup --python-exit-code 1 -P fen_spider.py
```

The Milk-parsley has a ridged stem, leaves cut twice like a fern’s and domed buttons of tiny flowers on a wheel of stalks. The domes keep the heads white when they are seen from the side, as they are from the air. The three fronds that the caterpillar eats are a paler, fresher green than the rest and hang lowest, so a bitten plant looks bitten. In the flight a tall plant keeps its white heads. A low one is in bud among sedge, which is the game’s own way to tell them apart.

The reed is as thick as the grip of the caterpillar needs, wrapped in grey sheaths that have come away in rags above the climb. Its top has snapped and hangs with the old plume on the side that the caterpillar never climbs.

The spider follows the [Wikipedia](https://en.wikipedia.org/wiki/Tetragnatha_extensa) and [NatureSpot](https://www.naturespot.org/) descriptions of *Tetragnatha extensa*: a long slender body, a creamy to green abdomen, an orange-brown front, and very long legs held four forward and four back along a stem. The pattern of silvery scales, the bands on the legs and the poses are artistic approximations. It is larger beside the caterpillar than in nature, so that it can be seen. No photograph is stored here or used in a texture.

[Its legs](../../src/spiderRig.ts) have no recorded animation. The game chooses where each foot goes and bends the hip and knee to reach it. A foot on the ground moves back as fast as the body moves on, so the steps match the distance. The [web on the ground](../../src/webCircle.ts) is drawn in code.

With these models and the whole fen together, on High at 390 × 844 and with shadows, one view of the crawl drew 230,000 triangles in 77 calls. Two views of the flight drew 245,000 and 315,000 in 73 and 71 calls. A view of the Orange-tip’s flight drew 349,000 in 157.

Phone performance is unmeasured.

## Swallowtail: the butterflies and the chrysalis

[In the game](fen/swallowtail-in-game.jpg) | [Female](fen/swallowtail-female.jpg), [from below](fen/swallowtail-female-below.jpg) and [with her tails streaming](fen/swallowtail-female-flying.jpg) | [Male](fen/swallowtail-male.jpg) | [Chrysalis](fen/swallowtail-chrysalis.jpg)

| Model | Blender scene | Bytes | Triangles | Draws |
| --- | --- | --- | --- | --- |
| [Female](../../public/models/swallowtail-female.glb) | [Swallowtail female](Swallowtail%20female.blend) | 772,976 | 8,688 | 7 |
| [Male](../../public/models/swallowtail-male.glb) | [Swallowtail male](Swallowtail%20male.blend) | 772,528 | 8,688 | 7 |
| [Chrysalis](../../public/models/swallowtail-chrysalis.glb) | [Swallowtail case](Swallowtail%20case.blend) | 99,024 | 2,972 | 2 |

Draws leave out shadows, which draw each part once more. The butterflies are fetched after the crawl has started. Rebuild from this directory with Blender 4.5. The scripts overwrite the scenes, models and studies. Save manual edits separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P swallowtail_adults.py -- female male
blender -b --factory-startup --python-exit-code 1 -P swallowtail_case.py
```

[swallowtail_wings.py](swallowtail_wings.py) draws the veins first and then paints every mark in the space between two veins, as the books describe them. It checks the distance from the edge of the wing, so the bands follow the outline. Three descriptions agree on the pattern:

- C. T. Bingham, [*Fauna of British India, Butterflies*, volume 2](https://archive.org/details/butterflies02bingiala), 1907, pages 36 and 37: the bars in the cell, the dusted base, the bands, the yellow half moons, the blue dust, the red eye at the inner corner, and the dark stripe along the body, which is narrow in the male and broad in the female.
- [UK Butterflies](https://www.ukbutterflies.co.uk/species.php?species=machaon): the broad dark bands of the British race, *britannicus*, the larger female, the steady beat of the wings on a flower, and the green chrysalis, head up in a girdle with two points at the head.
- [The insects of Britain and Ireland](https://www.delta-intkey.com/britin/pap/www/papilio.htm): the short antennae with curved clubs that thicken by degrees, and the ridged chrysalis with small black dots.

The exact width of each band, the grain of the scales, the length of the fur and the bright yellow are artistic choices. The yellow is painted stronger than in life because the light of the game pales it. No photograph is stored here or used in a texture.

She spans 1.3 times the Orange-tip and he 1.155 times. A true Swallowtail is nearly twice as wide, but then she would fill a phone. The camera stands a little further back for her instead.

[The game](../../src/butterfly.ts) moves the wings in three ways that the other butterflies do not have. The tails follow each beat a moment late, on a small spring. On a flower she keeps up a light flutter, and each tap of Left or Right is one deep stroke led by that wing. As she comes out, the wings start as small pleated buds and fill from the base, with the tails last. She rests with her wings open and closes them in the rain.

The chrysalis is the green form. There is a brown form in life too, and the game shows its autumn and winter colour as a wash over the green one. The leaning angle, the time it takes to darken and the angle of the lid are artistic approximations.

On High at 390 × 844 with shadows, three views of the flight with the whole fen drew 190,000 to 284,000 triangles in 48 to 75 calls. Phone performance is unmeasured.

## The Wall Brown: the place

| Model | Blender scene and study | Bytes | Triangles | Draws |
| --- | --- | --- | --- | --- |
| [Cock’s-foot](../../public/models/cocks-foot.glb) | [Scene](Cocks-foot.blend) · [Study](coast/cocks-foot.jpg) | 58,064 | 1,188 | 1 |
| [Yorkshire-fog](../../public/models/yorkshire-fog.glb) | [Scene](Yorkshire-fog.blend) · [Study](coast/yorkshire-fog.jpg) | 68,620 | 1,174 | 1 |
| [Winter tussock](../../public/models/tussock.glb) | [Scene](Tussock.blend) · [Study](coast/tussock.jpg) | 69,284 | 1,430 | 1 |
| [Basking rock](../../public/models/coast-rock.glb) | [Scene](Coast%20rock.blend) · [Study](coast/coast-rock.jpg) | 18,944 | 484 | 1 for all |
| [Wall Brown chrysalis](../../public/models/wall-brown-chrysalis.glb) | [Scene](Wall%20Brown%20chrysalis.blend) · [Study](coast/wall-brown-chrysalis.jpg) | 133,860 | 2,396 | 2 |
| [Mouse-ear hawkweed](../../public/models/hawkweed.glb) | [Scene](Hawkweed.blend) · [Study](coast/hawkweed.jpg) | 57,708 | 930 | 1 |
| [Male Stonechat](../../public/models/stonechat.glb) | [Scene](Stonechat.blend) · [Study](coast/stonechat.jpg) | 68,948 | 1,974 | 5 |

The chrysalis uses one generated 384 × 512 picture. The other models use vertex colours. Draws exclude shadows. Rebuild in Blender 4.5 from this directory with the commands below. Each replaces the scene, study and game model. Save manual edits separately first.

```sh
blender -b --factory-startup --python-exit-code 1 -P coast_plants.py -- cocks-foot yorkshire-fog tussock coast-rock hawkweed
blender -b --factory-startup --python-exit-code 1 -P wall_life.py -- wall-brown-chrysalis stonechat
```

The [RHS account of cock’s-foot](https://www.rhs.org.uk/plants/5283/dactylis-glomerata/details) describes broad leaves and dense clusters of green spikelets. The model gathers these on one side of each stem and exaggerates the pale keel of each folded leaf so the food stands out on dry ground.

[NatureSpot’s Yorkshire-fog](https://www.naturespot.org/species/yorkshire-fog) has pink at the base and in the young flower heads. Pale grey-green highlights suggest down on the leaves. The sprays are enlarged to keep the colour visible from above.

The winter tussock takes its radius from [the layout](../../src/game/worldLayout.ts) and its arch from [the original grass](../../src/coast.ts). Eleven small crowns leave gaps in the straw. The [view through the roof](coast/tussock-cover.jpg) includes a 2.49 by 0.4 clearance gauge, seen only in the study.

The rock follows [the cliff’s basking height](../../src/coast.ts). The broken bed of limestone and patches of ochre and grey lichen are invented. The level top extends beyond a radius of 0.35. Lichen shares edges with the rock, so the whole boulder can be instanced.

[Butterfly Conservation Yorkshire](https://www.yorkshirebutterflies.org.uk/yorkshire-species/wall) describes the pupa hanging from its shelter. W. Düring’s [Mauerfuchs, pages 5–6](https://www.bund-rlp.de/fileadmin/rlp/Tiere_und_Pflanzen/Schmetterling/Schmetterlinge_W_Duering/Artenportraets_20/Mauerfuchs_2020.pdf#page=5) describes the rounded green case with small white projections and shows a fresh one in figure 18. The paired marks, yellow wing margins and fine veins are painted for a close view. Their spacing, the slant of the split and the angle of opening are artistic choices. There is no girdle. In the [open study](coast/wall-brown-open.jpg), `CaseLid` turns **+0.92 radians about local Z** in game coordinates. The hinge is at (0.135, −0.135, 0) and the tail at (0, 0.36, 0).

[The Wildlife Trusts](https://www.wildlifetrusts.org/wildlife-explorer/wildflowers/mouse-ear-hawkweed) describe the lemon florets and downy spoon-shaped leaves. Four stems share one rosette to fit the game. Each carries one head with three rings of rays. The hairs and notches are enlarged, and `Bloom` marks the centre of the tallest head at (0, 1.35, 0).

The male Stonechat follows the [RSPB account](https://www.rspb.org.uk/birds-and-wildlife/stonechat) for the dark head, white neck patches and rump, streaked back and orange breast. The spread of the flight feathers and the size of the wing patches favour recognition [from below](coast/stonechat-below.jpg) and [in a dive](coast/stonechat-dive.jpg). The five meshes share one material. Both wrists are children of the shoulders, at the pivots used by [the flight code](../../src/swoopBird.ts).
