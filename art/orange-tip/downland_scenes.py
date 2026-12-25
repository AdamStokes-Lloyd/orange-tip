"""Blender 4.5. Review the exported chalk grassland models together with -- day night."""
import sys
from math import pi
from pathlib import Path

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from plant_export import models
from downland import setting, view


def place(name, x, y, z=0, turn=0, scale=1):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(models/(name+'.glb')))
    parts = set(bpy.data.objects)-before
    root = forms.add(name,None)
    root.location,root.rotation_euler.z,root.scale = (x,y,z),turn,(scale,)*3
    for obj in parts:
        if not obj.parent:
            obj.parent = root
    return {obj.name.split('.')[0]:obj for obj in parts}


def adult(sex, x, y, z, turn, scale, lift, climb, landed=0):
    parts = place('marbled-white-'+sex,x,y,z,turn,scale)
    bpy.data.objects['marbled-white-'+sex].rotation_euler.x = climb
    for side,hand in [(-1,'Left'),(1,'Right')]:
        wing = parts['Wing'+hand]
        wing.rotation_mode = 'XYZ'
        wing.rotation_euler = (0,-side*lift,0)
        for name in ('Fore','Hind'):
            # Cycles draws both coincident faces, so part them a little.
            mesh = parts[name+hand].data
            normals = [v.normal.copy() for v in mesh.vertices]
            for key in mesh.shape_keys.key_blocks:
                for p,n in zip(key.data,normals):
                    p.co += n*.0012
    parts['Legs'].data.shape_keys.key_blocks['Perch'].value = landed
    parts['Proboscis'].data.shape_keys.key_blocks['Sip'].value = landed


def day():
    setting()
    place('knapweed',0,0)
    place('knapweed',-1.9,2.1,0,2.2,.9)
    place('knapweed',2.5,3.3,0,4,.95)
    for x,y,turn in [(1.35,.9,0),(-1.2,1.1,2),(.35,2.9,4),(-3.3,3.9,1),(1.6,5.4,3)]:
        place('red-fescue',x,y,0,turn)
    adult('male',0,-.05,2.2,-.35,2/2.024,.34,.3,1)
    adult('female',-1.75,1.9,2.75,.45,2.2/2.024,.12,.72)
    view('downland-day',(.9,-4.7,3.9),(-.4,.4,1.6),38)


def night():
    setting(True)
    place('ground-beetle',-.85,1.05,0,pi-.75)
    place('marbled-white-larva',.02,-.52,0,pi/2-.1)
    for x,y,turn in [(1,0,0),(-2.3,2.5,1),(1.7,3.1,2),(-.2,4.2,3)]:
        place('red-fescue',x,y,0,turn)
    view('downland-night',(.25,-4.7,2.7),(.1,.45,.6),36)


if __name__ == '__main__':
    for name in sys.argv[sys.argv.index('--')+1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        forms.coll = bpy.context.scene.collection
        {'day':day,'night':night}[name]()
