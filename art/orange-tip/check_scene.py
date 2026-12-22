"""Run inside Blender with Meadow light.blend or Silique.blend open. No edits or rendering."""
from functools import lru_cache
from mathutils.bvhtree import BVHTree
import bpy

# A just-constructed scene needs its parent transforms evaluated before BVH checks.
bpy.context.view_layer.update()

def find(prefix):
    matches = [ob for ob in bpy.context.scene.objects if ob.name.startswith(prefix)]
    assert len(matches) == 1, (prefix, len(matches))
    return matches[0]

@lru_cache(None)
def tree(prefix):
    ob = find(prefix)
    return BVHTree.FromPolygons(
        [ob.matrix_world @ v.co for v in ob.data.vertices],
        [p.vertices[:] for p in ob.data.polygons],
    )

assert not bpy.utils.blend_paths(), "External files required"
refined = "05   Larva on the silique" in bpy.data.cameras
assert len(bpy.data.cameras) == (5 if refined else 4)
assert tree("Legs and prolegs").overlap(tree("Silique")), "Grip misses fruit"
assert any(tree("Paired mandibles").overlap(tree(name))
           for name in ("Folded petals", "Buds and sepals")), "Mouth misses bud"

for number in range(1, 4):
    key = f"Egg {number:02}"
    egg = find(key)
    assert tree("Spring shoot").overlap(tree(key)), key + " is floating"
    # The shell is constructed as a sequence of rings along its own axis.
    # Check the centre-to-centre length independent of the tilt of the egg.
    vertices = egg.data.vertices
    ring_size = 136
    def ring_centre(start):
        from mathutils import Vector
        return sum((egg.matrix_world @ vertices[i].co
                    for i in range(start, start + ring_size)), Vector()) / ring_size

    base = ring_centre(0)
    apex = ring_centre(len(vertices) - ring_size)
    length_mm = (apex - base).length * 1000
    gap_mm = tree("Spring shoot").find_nearest(base)[-1] * 1000
    assert 1.08 < length_mm < 1.12, (key, length_mm)
    assert gap_mm < .075, (key, gap_mm)
    print(f"{key}  {length_mm:.3f} mm long, base within {gap_mm:.3f} mm of stem")

if refined:
    # Check each paired proleg independently. The first ten patches are
    # generated in tail-to-head order before the thoracic limbs.
    def contacting_patches(prefix, other, verts_per_patch):
        mesh = find(prefix).data
        touching = tree(prefix).overlap(tree(other))
        return {mesh.polygons[face].vertices[0] // verts_per_patch for face, _ in touching}

    contacts = contacting_patches('Legs and prolegs', 'Silique', 32*28)
    gripping = set(range(10))
    print("Attached prolegs and claspers:", sorted(contacts & gripping))
    assert gripping <= contacts, ("Missing gripping feet", gripping - contacts)
    assert tree('Cervical membrane').overlap(tree('Cuticle')), "Detached collar"
    assert tree('Cervical membrane').overlap(tree('Head capsule')), "Head misses collar"
    assert len(contacting_patches('Six stemmata', 'Head capsule', 16*9)) == 12
    assert len(find('Spiracles').data.vertices) == 18*9*20
    print("Passed: ten grips, connected collar, twelve ocelli and eighteen spiracles.")

print("Passed: three attached eggs, jaw and foot contact, cameras and self-contained scene.")
