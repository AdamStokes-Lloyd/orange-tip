"""Blender helpers for the playable First Light plants."""
import tempfile
from pathlib import Path

import bpy
import numpy as np
from orange_forms import mat

models = Path(__file__).resolve().parents[2] / 'public' / 'models'


def export(name, objects, *, vertex_color='MATERIAL'):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
        obj['firstLight'] = True
    path = models / (name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_extras=True,
        export_tangents=False, export_animations=False, export_yup=True,
        export_vertex_color=vertex_color, export_image_format='AUTO')
    print(name, path.stat().st_size, 'bytes', sum(len(o.data.loop_triangles) for o in objects), 'triangles')


def painted(name, geo, coords, pigment, rough, quality=91):
    """Pack a small, reusable colour map. No external dependencies in the .blend."""
    scene = bpy.context.scene
    h,w = pigment.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    pixels = np.ones((h,w,4), dtype='f')
    pixels[:,:,:3] = np.clip(pigment/255, 0, 1)
    img.pixels.foreach_set(pixels.ravel())
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = quality
    with tempfile.TemporaryDirectory() as folder:
        filename = str(Path(folder)/(name+'.jpg'))
        img.save_render(filename)
        bpy.data.images.remove(img)
        image = bpy.data.images.load(filename)
        image.pack()
        image.filepath = '//' + name + '.jpg'
    paper = mat(name+' pigment','ffffff',rough)
    tree = paper.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj = geo.build(name,paper)
    layer = obj.data.uv_layers.new(name='Leaf')
    for loop in obj.data.loops:
        layer.data[loop.index].uv = coords[loop.vertex_index]
    return obj
