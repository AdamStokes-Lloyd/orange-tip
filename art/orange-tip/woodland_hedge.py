"""Rebuild Woodland hedge.blend and the three instanced shrubs together."""
import sys
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, basis, rgb, lerp, mat
from plant_export import export
from hedge_atlas import hedge_atlas

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
forms.coll = bpy.context.scene.collection
wood = mat('Bark and canes', rough=.84)
paper = mat('Hedgerow', rough=.61)
tree = paper.node_tree
bs = tree.nodes['Principled BSDF']
texture = tree.nodes.new('ShaderNodeTexImage')
texture.image = hedge_atlas()
texture.location = (-740,-30)
mix = tree.nodes.new('ShaderNodeMixRGB')
mix.blend_type = 'MULTIPLY'
mix.inputs[0].default_value = 1
mix.location = (-280,280)
tree.links.new(texture.outputs['Color'],mix.inputs[1])
tree.links.new(tree.nodes.get('Color Attribute').outputs['Color'],mix.inputs[2])
tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
cut = tree.nodes.new('ShaderNodeMath')
cut.operation = 'GREATER_THAN'
cut.inputs[1].default_value = .39
cut.location = (-275,-180)
tree.links.new(texture.outputs['Alpha'],cut.inputs[0])
tree.links.new(cut.outputs[0],bs.inputs['Alpha'])


def spoke(a):
    return X*cos(a)+Y*sin(a)


def shrub(species, name, distant=False):
    rng = Random(7119+species)
    rand = rng.uniform
    bramble, bilberry = species == 1, species == 2
    branches = Geo()
    layers = [[],[],[]]
    bark = rgb(['4b3828','602b31','34431d'][species])
    new = rgb(['876548','a65740','728731'][species])

    def shoot(points, r, tip):
        widths = [r+(tip-r)*i/(len(points)-1) for i in range(len(points))]
        branches.line(points,widths,5 if r>.028 else 3,
                      lambda t,f: lerp(bark,new,t*.79)*(.84+.27*sin(f*tau)))

    def spray(point, direction, length, layer=0):
        axis = direction.normalized()
        across, normal = basis(axis)
        angle = rand(-1.05,1.05)
        side = (across*cos(angle)+normal*sin(angle))*length*.5
        bend = axis.cross(side)*rand(-.52,.52)
        # At ground level the leaves are in shade. New growth catches more sun.
        light = min(1,.28+.46*point.z)*rand(.64,1.24) if not layer else rand(.82,1)
        hue = V((rand(.86,1.15),1,rand(.78,1.1))) if not layer else V((1,1,1))
        layers[layer].append((point,axis*length,side,bend,hue*light))

    def leafy(p, d, angle, length):
        for i in range(2 if distant else 3 if bilberry else 4):
            a = angle + 2.4*i
            rise = rand(.16,1.4) if bilberry else rand(-.6,.74)
            axis = spoke(a)*rand(.56,1.1)+Z*rise+d*.27
            spray(p,axis,length*rand(.77,1.15))

    count = 7 if distant else [10,13,19][species]
    for i in range(count):
        a = i*2.4+rand(-.3,.3)
        radial, side = spoke(a), spoke(a+pi/2)
        spread = (i/count)**.53
        h = rand(1.34,1.86)*(1-.68*spread**2)
        if bilberry:
            h = rand(.69,1.33)*(1-.42*spread)
        root = radial*spread*(.56 if bilberry else .34)-Z*.035
        if bramble:
            h *= .88-.36*spread
        tip = radial*spread*.89+Z*h+side*rand(-.19,.19)
        bow = rand(-.15,.15)
        def centre(t):
            p = root.lerp(tip,t)
            if bramble:
                p += Z*sin(pi*t)*(.19+.14*(1-spread))
            return p + side*(sin(pi*t)*bow) + radial*(.064*sin(t*9+i))
        if distant:
            # Larger sprays and simple forks break up the skyline in the distance.
            points = [centre(k/4) for k in range(5)]
            shoot(points,.026,.003)
            for k,p in enumerate(points[1:]):
                angle = a+rand(-1.4,1.4)
                twig = spoke(angle + k*2.4)
                fork = p+twig*.23+Z*(.11+.06*cos(i+k))
                shoot([p,fork,fork+twig*.08+Z*.19],.012,.001)
                shoot([fork,fork+spoke(angle+1.2)*.17+Z*.07],.006,.001)
                leafy(p,radial,angle,.62)
            continue
        points = [centre(k/6) for k in range(7)]
        shoot(points,[.033,.019,.013][species],.004)
        for k in range(1,7):
            p = points[k]
            a1 = a+(-1 if k%2 else 1)*rand(.68,1.78)
            d = (spoke(a1)+Z*rand(-.13,.97)).normalized()
            end = p+d*rand(.13,.28)
            if k==6:
                end = p
            else:
                shoot([p,end],.011,.003)
                if not bilberry and rng.random()<.75:
                    shoot([p,p+(spoke(a1+pi)-Z*.7)*rand(.053,.109)],.017,.001)
            size = [.328,.377,.246][species]
            leafy(end,d,a1,size)
            if k == 3:
                leafy(p,-d,a1+pi,size*.92)
            if k >= 4 and rng.random() < [.76,.55,.63][species]:
                axis = (spoke(a1)*.78+Z*rand(.44,1.23)).normalized()
                length = [.282,.197,.096][species]
                spur = end+axis*rand(.08,.2)
                shoot([end,spur],.006,.002)
                spray(spur,-axis if bilberry else axis,length,1)
                spray(spur,(spoke(a1)-Z).normalized(),length*.91,2)

    def fit(p):
        # Every rotation of the crown stays inside the reserved footprint.
        r = p.xy.length
        if r>1.15:
            p.x *= 1.15/r
            p.y *= 1.15/r
        p.z = min(p.z, 2.09)
        return p

    branches.v = [tuple(fit(V(p))) for p in branches.v]
    objects = [branches.build(name+'Wood',wood)]
    for index, suffix in enumerate(['Leaves','Flowers','Fruit']):
        # Whole sprays in shuffled order let Three.js thin them progressively.
        groups = layers[index]
        if not groups:
            continue
        rng.shuffle(groups)
        geometry, uv = Geo(), []
        for p,axis,side,bend,colour in groups:
            def patch(t,f):
                s = 2*f-1
                q = p+axis*t+side*s+bend*(.62*sin(pi*t)+.18*s*t)
                row = 3 if distant else species
                uv.append(((index+.016+.968*f)/3,(row+.013+.974*t)/4))
                return fit(q), colour*(.53+.47*t if not index else 1)
            geometry.grid(3,2,patch,False,True)
        obj = geometry.build(name+suffix,paper)
        coords = obj.data.uv_layers.new(name='Hedge')
        for loop in obj.data.loops:
            coords.data[loop.index].uv = uv[loop.vertex_index]
        objects.append(obj)
    return objects


plants = [shrub(i,name) for i,name in enumerate(['Hawthorn','Bramble','Bilberry'])]
plants.append(shrub(0,'Thicket',distant=True))
export('woodland-hedge',[obj for group in plants for obj in group], vertex_color='ACTIVE')

# Show the three spring specimens side by side. Reveal the fruit in the Outliner.
bpy.ops.object.select_all(action='DESELECT')
for i,group in enumerate(plants):
    for obj in group:
        if i == 3:
            obj.hide_set(True)
            obj.hide_render = True
            continue
        obj.location.x = (i-1)*2.45
        if obj.name.endswith('Fruit'):
            obj.hide_set(True)
            obj.hide_render = True
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_location = (0,0,.75)
        view.region_3d.view_distance = 8
        view.region_3d.view_rotation = V((.075,1,-.26)).to_track_quat('-Z','Y')
        view.overlay.show_overlays = False
        view.shading.type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Woodland hedge.blend'),compress=True)
