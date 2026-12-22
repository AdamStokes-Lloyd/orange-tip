"""Run inside Blender with Meadow light.blend open. No edits or rendering."""
from functools import lru_cache
from mathutils.bvhtree import BVHTree
import bpy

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
assert len(bpy.data.cameras) == 4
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

print("Passed: three attached eggs, jaw and foot contact, four cameras, no external files.")
