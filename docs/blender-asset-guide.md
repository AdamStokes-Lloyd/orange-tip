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
     - Robin: ~600–1,800 triangles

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

The asset loader automatically scales your mesh to match `targetHeight`, sits its base cleanly on `y = 0`, applies `yOffset` and `rotationY`, and falls back to the built-in procedural mesh if a file is missing or fails to load.
