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

Adam’s seven photographs of local cuckooflowers informed the flowering stages, the range from white to lilac, the light through the petals, and the arrangement of eggs beneath the buds. The three eggs are a study of that particular observation. The [Woolhope Naturalists’ Field Club account](https://www.woolhopeclub.org.uk/system/files/documents/transaction/1886-1889-woolhope-club-transactions_3.pdf#page=127) informed the approximate 1.1 × 0.52 mm shell dimensions. The number of sculpted ridges is an artistic approximation.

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
