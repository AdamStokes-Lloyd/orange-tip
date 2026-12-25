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
