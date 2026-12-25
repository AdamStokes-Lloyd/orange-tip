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

### Swallowtail: the caterpillar

It uses the [Stride rig](../art/orange-tip/README.md#swallowtail-the-caterpillar), so keep the bones, clips and `stride` property. [The game](../src/caterpillarCoat.ts) looks for these as well.

- **Body.** The material is named `SwallowtailLarva`. Its picture is 768 × 512 and holds two coats of the same layout. The green one is the lower half in Blender’s UV editor. The black one is directly above it, half a picture higher. Point every UV at the green half. The body fills the picture from the tail at the left edge to the neck at 0.7755, which lets the game push an old skin together as it slides off.
- **Bristles.** Their UVs belong in the flat colours right of 0.947 and between 0.443 and 0.5 up the picture. Anything there is drawn into the body while the green coat is on, so keep all else out.
- **`Horn`.** A separate mesh, parented to the bone `T1` with its origin at the hinge behind the head. Model it fully out, with the shape keys `Quarter`, `Half` and `ThreeQuarters` for the way there. It leans forwards at rest, because the head tips back about 70° as it goes up. Without this node the game draws a plain fork.
- **`OldSkin`.** The shed skin, unparented, lying on the ground with its middle at the origin and its length along the body. The game leaves it behind the tail after each moult. It is optional.

The poses are in [the animator](../src/stride.ts), not in Blender. `rear` throws the front of the body up and back from the third pair of prolegs forwards. `slump` bends both ends to one side and swells some segments, so that a small one lies like a dropping. Only a species with a `horn` takes them.

### Swallowtail: the fen

The place itself is built in code and has no model files. A model that stands in it has to keep to these points.

- **Plants.** `plant.milk_parsley` and `plant.ragged_robin` stand on the ground at y = 0, with their origin at the root. Until they load, `src/fenPlants.ts` draws simple ones. Raindrops hang on up to 30 corners of the plant's own geometry above height 0.16, so a plant needs no marker for them. The drops copy the slow sway in `src/flora.ts`: `sin(time * 1.5 + place in the list * 1.17) * 0.026`. Change one and change the other.
- **Water.** The still water lies at y = -0.07 and shows through holes in the ground. The holes follow `layout.pools`, always a little outside the round pool that the rules know. The map of the pools covers 124 units across. A larger level needs a larger `POOL_SPAN`.
- **The flood.** In winter the water rises to y = 1.5. The chrysalis hangs about 1.05 up its reed, so it is covered, and the camera rises to stay clear of the surface.
- **Weather.** `src/fenShade.ts` holds one set of numbers for sun, cloud, rain, wet, rainbow and flood. Every material of the fen that follows the seasons reads them through `setSurface()` in `src/seasonShade.ts`. A material that goes through `followSeasons` therefore gets wet, turns to straw and is dimmed under water with no work of its own. Without a surface, `followSeasons` writes the same shader as before.
- **The painted sheet.** `FEN_CELL` names the cells of one 1,024-pixel sheet, four by four. New greenery should take a spare cell and not bring a picture of its own.

### Swallowtail: the plants, the reed and the stretch-spider

The [four models](../art/orange-tip/README.md#swallowtail-the-plants-the-reed-and-the-stretch-spider) carry `firstLight`, so their authored scale and origin are used as they are. A missing file falls back to a plain stand-in.

- **Milk-parsley.** Origin at the crown, with a straight main stem on the middle axis up to about 2.1, because a spider lies along it. The empty node `Bloom` marks the top flower at (0, 2.3, 0). The game looks for three meshes with the same kinds of vertex data.
  - `MilkParsley` is the plant without its food. Colour only the flowers with a blue above 0.3 (linear), and nothing else. The game turns those colours green on the low plants of the flight, which are still in bud.
  - `ParsleyFrond` is one low leaf, base at the origin and tip one unit along +Y, bowed towards -Z. It works exactly as `SiliqueArm` does: the game places three copies, bends each to the jaws and removes it after the bite.
  - `Sedge` grows up round the low plants of the flight. It is never drawn on the others.
  - Raindrops hang on `MilkParsley` alone, because the other two come and go.
  - In the flight [the game](../src/milkParsley.ts) joins these into one mesh for the tall plants and one for the low.
- **Ragged-Robin.** One mesh. `Bloom` is at (0, 1.75, 0).
- **Reed.** The same rules as the [climbing stem](#the-climbing-stem): radius 0.16 up to height 1.5, and everything that sticks out below that kept to the -X side. The broken rim is at about 2.6, where she stands to dry her wings.
- **Stretch-spider.** One skinned mesh, head towards **-Z**, with the origin in the middle of the body. In play the ground, or the stem, is 0.12 below the origin.
  - `Body` is the root bone and points forwards with no roll. `Tail`, `JawL` and `JawR` hang from it.
  - `LegL1` to `LegL4` and `LegR1` to `LegR4` turn at the hip and run front to back. Each has a child `KneeL1` and so on, and that has a child `ToeL1`. Every bone points along its leg, with its local Z on the outside of the bend. [The game](../src/spiderRig.ts) measures the legs from these and works out both joints from where the foot should be, so a leg can change length without a change to the code.

Milk-parsley, Ragged-Robin and a resting spider thin out where they stand between the camera and the caterpillar ([clearSight.ts](../src/clearSight.ts)). A hunting spider never does.

### Swallowtail: the butterflies and the chrysalis

The [three models](../art/orange-tip/README.md#swallowtail-the-butterflies-and-the-chrysalis) carry `firstLight`, so their authored scale and origin are used as they are. A missing butterfly falls back to a painted one, and a missing case to a plain cone.

- **The butterflies** keep every rule of [the other butterflies](#the-butterflies): the same hinges, `Flex`, `Perch` and `Sip`. She spans about 1.3 times the Orange-tip and he 1.155 times. The same two numbers are `GREAT` in [the game](../src/butterfly.ts), which uses them for her height above a flower. Change one and change the other.
- **`Trail`** is an extra shape key on each hind wing. At 1 the tail streams back and lifts. The game follows each beat with it, a little late. Values below 0 and above 1 are used, so keep the movement small and even.
- **`Crumple`** is on all four wings. At 1 the wing is the small damp pleated bud of a butterfly fresh out of the case. The hind wings and tails open after the fore wings.
- **Pictures.** One 1,024-pixel picture holds the four wing faces. The under side of the hind wing is turned half round, so that the two tails lie side by side.
- **The chrysalis** has two meshes, `SwallowtailCase` and `CaseLid`. It stands head up and 1.0 tall with its middle at the origin, its back towards **+X** and its belly towards the reed at **-X**. The lid is the front of the thorax and the head. It is hinged on the back at (0.13, 0.17, 0) and opens about local Z.
- **Its fit** is a table in [flora.ts](../src/flora.ts), `SWALLOWTAIL_FIT` beside `THORN_FIT` for the Orange-tip. It holds the distance from the reed, the lean, the angle of the lid and the size and place of the silk girdle. The silk lies in the groove below the shoulders. A wider body needs a wider `waist`. The game picks this fit when it finds a node named `SwallowtailCase`, so keep that name.
- **Colour.** Give the case its fresh green. The game browns it for the winter, darkens it in the last days before she comes out (`ripe` in the season) and leaves it pale and papery.
