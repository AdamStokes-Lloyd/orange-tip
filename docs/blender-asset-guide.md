# Swapping in Your Own Blender Models

The playable Orange-tip uses the [Stride rig](../art/orange-tip/README.md). It has a head anchor and authored scale for trail following. The asset loader preserves both for this rig. Other models use the normalisation steps below. Missing files fall back to procedural meshes.

## 1. Export settings in Blender

1. Select your model (and optional armature/animations).
2. Apply transforms first (`Ctrl+A` → **Rotation & Scale**).
3. Orient the front of the model along **-Z** (Three.js forward) with **+Y** up.
4. Go to **File → Export → glTF 2.0 (.glb/.gltf)** and choose:
   - **Format:** `glTF Binary (.glb)`
   - **Include:** Selected Objects (and Custom Properties / Armatures if animated)
   - **Transform:** `+Y Up` checked
   - **Data → Mesh:** Apply Modifiers checked; keep triangle count light for phones:
     - Plants & shelters: ~300–1,200 triangles
     - Caterpillar / Chrysalis: ~800–2,000 triangles
     - Wasp: ~800–2,000 triangles

### The wasp

The [common wasp](../art/orange-tip/README.md#common-wasp) uses the `firstLight` marker to preserve its flight origin. The game uses the procedural body if the file is missing. For a replacement, keep these features.

- **Facing and origin.** Head towards **-Z**, wings level, flying pose with the legs hanging. The game places the middle of the body on the flight path, so keep `yOffset` at about minus half of the total height.
- **Two wing objects named `WingLeft` and `WingRight`** (left and right as the wasp sees them). Each joins its forewing and hindwing, with the origin at the hinge. The game rocks them about their own Z axis to make the blur. Leave them out and the wasp still flies, but its wings stay still.
- **Size.** The stand-in is about 1.2 units long, a little under half of a full-grown caterpillar. `targetHeight` sets the scale from the model's height, wings and legs included.
- **View from above.** Players often see it from overhead, so the yellow and black bands on the back matter most.

### The climbing stem

The [cane](../art/orange-tip/README.md#the-climbing-cane) uses `habitat.pupation_stem`. Keep its origin at ground level, the bark radius at 0.16 through height 1.5 and the main fork towards -X. The ring and beacon belong to the game.

### The chrysalis

The [supplied case](../art/orange-tip/README.md#orange-tip-chrysalis) uses `ThornCase` for the fitted silk, colour wash and upright handover. Its `CaseLid` pivots about local Z on the outer lip. The `firstLight` marker keeps these authored transforms. For a generic replacement, use the following settings.

- **Colour it fresh green.** The game darkens it to brown over the year, then to pale and papery once it is empty.
- **Leave out the silk.** The game spins the girdle round it.
- **Head end up, straight, and about 0.9 units tall.** The game leans it and turns it to face out from whichever side of the stem the caterpillar climbed. Model its back towards **+X** and its belly towards **-X**, where the stem is. Its middle sits at the origin, so set `yOffset` to about minus half its height.
- **Seen from close by.** It fills much of the screen for about 24 seconds, so it is worth the detail.

### The butterflies

The [adult Blender scenes](../art/orange-tip/README.md#adult-orange-tips) supply `"butterfly.orange_tip_female"` and `"butterfly.orange_tip_male"`. A missing model falls back to a painted butterfly of the same sex.

- **The player is the female.** Her wing tips are grey-black, with no orange. Only the male has orange tips. Both have the mottled green underside, which shows when the wings close on a flower.
- **Facing and origin.** Head towards **-Z**, wings spread flat, body level, middle of the body at the origin of the flight path.
- **Wing hinges.** The game rotates `WingLeft` and `WingRight` about their local Z axes to beat, glide and close. The optional children `ForeLeft`, `HindLeft`, `ForeRight` and `HindRight` sweep back independently and use the `Flex` shape key. The `Legs` and `Proboscis` meshes use `Perch` and `Sip` respectively.
- **Size.** The supplied wings span about 2 units. The `firstLight` marker preserves the authored scale and thorax origin. For unmarked replacements, adjust `targetHeight` and `yOffset` with the wings spread.
- **View from behind and above.** That is how players see her nearly all the time.

## 2. Drop the `.glb` into `public/models/`

Save the exported file inside `public/models/`, for example:

```text
public/models/cuckooflower.glb
```

## 3. Register it in `public/models/manifest.json`

Change the matching `"glb"` field from `null` to its relative path:

```json
"plant.cuckooflower": {
  "glb": "./models/cuckooflower.glb",
  "targetHeight": 2.0,
  "yOffset": 0,
  "rotationY": 0
}
```

For unmarked assets, the loader automatically scales your mesh to match `targetHeight`, sits its base cleanly on `y = 0`, applies `yOffset` and `rotationY`, and falls back to the built-in procedural mesh if a file is missing or fails to load.

### Emperor moths

Keep the [Emperor](../art/orange-tip/README.md#emperor-moths) wings open at rest. Use the butterfly hinges, blade pivots, `Flex` and `Perch`. Each comb mesh pivots at its own base on the head (`AntennaLeft` and `AntennaRight`). Adults have no feeding rig. Leave off `firstLight` so the manifest can size the moth and place the wing roots at group height zero. Recheck the open span after editing any part, including the antennae, as the loader measures the full bounding box with morph targets.

### The Emperor caterpillar

It uses the Stride rig, with the material name `EmperorLarva`. Colour the picture as the fully grown caterpillar and save the order of the change in its alpha channel. The game shows each part as black until its turn. An alpha of 1 turns first and 0 never turns, so keep the hoops and bristles at 0. Values above about 0.75 are the band low on each side, which is orange until the green reaches it. Export the material as opaque and keep the picture a PNG, as a JPEG loses the alpha. There is no stand-in from another caterpillar, so a missing file shows the built-in one.

### The cocoon

Name the case `Shell` and the spines `Spine01` to `Spine16`. The game falls back to its built-in cocoon if any is missing. Each spine’s origin is its hinge on the neck, its length runs up +Y after export and it turns about its own Z. The game sets that angle, from 0.46 radians when shut to −0.49 when the moth is out. The middle of the case sits at the origin. Colour it as the finished brown case, since the game pales it for the first threads.

### The moor plants

- **Origin.** All of them start at the crown, on the ground, and carry `firstLight`.
- **Bramble and bog asphodel.** Use one mesh and one picture. Keep every flower and bud in the top right corner of the picture, right of 0.67 and above 0.34 in Blender’s UV editor, and nothing else there. In spring the game leaves out any triangle that uses that corner. The strip below it, to the right of 0.67, is for wood and stalks, and the asphodel’s are dried to brown.
- **Gorse and silver birch.** Use one mesh with one material each, because the game draws every copy at once. Keep each under 1,500 triangles. Cut the sprays out with alpha clipping rather than blending. The game lights both sides of a card by its exported normal, so point the normals outwards as if the bush were one solid shape.

### Marbled White level

The [seven models](../art/orange-tip/README.md#marbled-white) keep these features for the game. All but the adults carry `firstLight` or the Stride rig, so their authored scale and origin are used as they are.

- **Red Fescue.** Origin at the crown. Keep the space between heights 0.08 and 0.4 clear beyond 0.42 units from the middle, where the caterpillar hides.
- **Knapweed.** The empty node `Bloom` marks the middle of the top flower, at (0, 2, 0).
- **Ground beetle.** Head towards **-Z**, 1.7 units from jaws to tail, origin on the ground under the middle of the body. `LegL1` to `LegL3` and `LegR1` to `LegR3` run front to back and turn at the hip. A positive `rotation.y` swings a left leg back and a right leg forward. A positive `rotation.z` lifts a right leg, a negative one a left leg. The jaws open with a positive `rotation.y` on `JawLeft` and a negative one on `JawRight`. `AntennaLeft` and `AntennaRight` turn on the head.
- **Chrysalis.** `MarbledCase` lies along Z on the ground, head towards **-Z**. `CaseLid` is hinged on its upper lip. A `rotation.x` of about 1 opens it.
