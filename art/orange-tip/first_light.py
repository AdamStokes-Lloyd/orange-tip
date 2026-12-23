"""First Light. Rebuild the playable plants in Blender 4.5 with --factory-startup."""
import sys
import random
from pathlib import Path
from math import sin, cos, pi, tau
import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
models = here.parents[1]/'public'/'models'
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, basis, rgb, lerp, mat

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
forms.coll = scene.collection
rng = random.Random(184)
R = rng.uniform
green = mat('Leaf pigment', rough=.6)

def spoke(a):
    return X*cos(a) + Y*sin(a)

def rod(g, points, widths, dark, pale, n=5):
    g.line(points, widths, n, lambda t,u: lerp(rgb(dark),rgb(pale),.09+.77*t+.13*sin(tau*u)))

def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        o['firstLight'] = True
    path = models/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_extras=True,
        export_tangents=False,export_animations=False,export_yup=True,export_vertex_color='MATERIAL')
    print(name, path.stat().st_size, 'bytes', sum(len(o.data.polygons)*2 for o in objects), 'triangles')

# Sample the original study in petal space. Geometry can be thinned while the
# branching veins, white throat and lilac margins retain the original resolution.
original = [
    ((1.96,.115,1.23),(-.25,-1,.5),1.012),
    ((2.57,.52,.181),(.67,-.615,.76),.82),
    ((.286,.77,1.586),(-.59,-.59,.88),.749),
    ((2.21,1.35,1.89),(.51,.07,.84),.723),
]
with bpy.data.libraries.load(str(here/'Silique.blend')) as (source,dest):
    dest.meshes = [next(s for s in source.meshes if s.startswith('%02d   Corolla'%i)) for i in range(1,5)]
atlas = np.zeros((256,432,4),dtype='f')
stems, blooms, pod = Geo(), Geo(), Geo()
uv = []

def blossom(i,origin,normal,size,base):
    mesh = dest.meshes[i]
    old,axis,r = original[i]
    turn = V(axis).rotation_difference(normal)
    colours = np.empty(4*58*103*4,dtype='f')
    mesh.color_attributes['Pigment'].data.foreach_get('color',colours)
    pixels = colours.reshape(4,58,103,4)
    for k in range(4):
        atlas[i*64:i*64+64,k*108:k*108+108] = np.pad(pixels[k],((3,3),(2,3),(0,0)),mode='edge')
        def petal(t,f):
            row,col = round(t*57), round(f*102)
            p = mesh.vertices[(k*58+row)*103+col].co
            uv.append(((k*108+2.5+col)/432,(i*64+3.5+row)/256))
            return (origin+(turn @ (p-V(old)))*(size/r),)
        blooms.grid(11,8,petal,False,True)
    bpy.data.meshes.remove(mesh)
    w = normal.normalized()
    u,v = basis(w)
    rod(stems,[base,base.lerp(origin,.61)-.04*Z,origin-w*.035,origin],
        [.014,.012,.025,.037],'62852c','adbe3f',6)
    for k in range(6):
        a = k*tau/6
        ray = u*cos(a)+v*sin(a)
        q = origin+size*(ray*.142+w*(.25 if k%3==0 else .325))
        rod(stems,[origin+.009*ray,q,q+w*.013+ray*.005],[.007,.008,.011],'b3bd3b','fff7ad',4)
        stems.ball(q+w*.014,(.009,.009,.021),ray+.5*w,5,4,rgb('ffc324'))
    rod(stems,[origin,origin+w*size*.31],[.021,.012],'7a9a23','d4df48')

def stalk(t):
    return V((.057*sin(5*t),.043*sin(9*t),t*1.83))
rod(stems,[stalk(i/11) for i in range(12)],[.037-.022*i/11 for i in range(12)],'43612b','b9cd54',8)
for i in range(4):
    d = spoke(i*1.571-.96)
    mid = stalk(.96)+d*(.393 if i<3 else .36)+Z*(-.13+i*.049)
    blossom(i,mid,(d+Z*(.67+.17*i)).normalized(),[.34,.305,.315,.254][i],stalk(.68+i*.065))

for i in range(10):
    d = spoke(i*2.4)
    p = stalk(.98)+d*(.055+.019*(i%3))+Z*R(.038,.124)
    up = (d*.41+Z).normalized()
    size = R(.037,.059)
    rod(stems,[stalk(.84),p,p+up*size*.65],[.011,.018,.026],'658d21','93af34')
    u,v = basis(up)
    def bud(t,f):
        h = pi*(t-.5)*.998
        ray = u*cos(tau*f)+v*sin(tau*f)
        zone = max(0,min(1,(t-.48+.09*cos(tau*f*4))*6))
        c = lerp(lerp(rgb('628322'),rgb('b8c64a'),t),rgb('da88cd'),zone)
        return p+size*(up*(1.4+1.6*sin(h))+ray*cos(h)), c*(.82+.16*cos(4*tau*f))
    stems.grid(6,8,bud)

def leaflet(p,d,width):
    side = Z.cross(d).normalized()
    def blade(t,f):
        s = 2*f-1
        span = width*max(.003,sin(pi*t))**.62*(.75+.44*t)
        c = lerp(rgb('275134'),rgb('8cad44'),.68*t+.24*(1-abs(s)))
        return p+d*t+side*span*s+Z*span*(.38-.44*s*s), c*(1.3 if s==0 else .90)
    stems.grid(6,3,blade,False,True)
for i in range(8):
    high = i>4
    d = spoke(i*2.4)
    base = stalk(.30+(i-5)*.139 if high else .024)
    side = Z.cross(d)
    length = (.32 if high else .48)*R(.79,1.06)
    v = d*length+Z*(.17 if high else .049)
    rod(stems,[base,base+v],[.014,.007],'365a2b','90a840',4)
    for sign in (-1,1):
        for j in (1,2):
            leaflet(base+v*(.28*j),v*.25+sign*side*length*.29+Z*.03,.041 if high else .068)
    leaflet(base+v*.78,v*.54,.054 if high else .104)

image = bpy.data.images.new('Silique · petal veins',432,256,alpha=False)
# Blender stores generated byte-image samples in display space.
atlas[:,:,:3] = np.clip(atlas[:,:,:3],0,1)**.67
image.pixels.foreach_set(atlas.ravel())
image.pack()
silk = mat('Lilac and ivory','ffffff',.52)
tree = silk.node_tree
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = image
tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])
flower = blooms.build('FourPetals',silk)
layer = flower.data.uv_layers.new(name='Petal')
for loop in flower.data.loops:
    layer.data[loop.index].uv = uv[loop.vertex_index]
plant = stems.build('Cuckooflower',green)

# One reusable fruit arm, local +Z in Blender (+Y in the GLB). Its end is
# exactly one unit from the pivot. The game steers three copies independently.
def fruit(t,f):
    a = tau*f
    swelling = min(1,max(0,(t-.56)*14))*min(1,(1-t)*9)
    r = (.015+.028*swelling)*(1+.108*cos(4*a)+.043*sin(t*96))
    p = Z*t + Y*(.19*sin(pi*t)) + spoke(a)*r
    c = lerp(rgb('588132'),rgb('b8d353'),.91*t+.12*cos(4*a))
    return p, c*(.91+.14*cos(4*a)+.047*sin(96*t))
pod.grid(18,8,fruit)
pod.ball(Z,(.019,.019,.022),Z,6,4,rgb('e1cc57'))
fruit_arm = pod.build('SiliqueArm',green)
export('cuckooflower',[flower,plant,fruit_arm])

# A vase of arched fronds. Each pinna folds on its midrib and narrows on
# both ends. Keep the low part of the stipe inside the solid crown.
fern = Geo()
rod(fern,[Z*0,Z*.23,Z*.43],[.157,.096,.035],'402c20','6e692c',9)
for i in range(17):
    d = spoke(i*2.4)
    rod(fern,[d*.14,d*.105+Z*.13,d*R(.092,.161)+Z*R(.27,.52)],
        [.031,.035,.004],'4b3420','997138',4)
for i in range(9):
    a = tau*i/9+R(-.14,.14)
    d = spoke(a)
    side = Z.cross(d)
    reach = R(1.65,2.04) if i%3 else R(1.14,1.54)
    rise = R(1.19,1.53) + (.43 if i%3==0 else 0)
    droop = R(.35,.53)
    def rachis(t):
        return Z*(.24+rise*sin(1.86*t)-droop*t**4)+d*(.042+reach*t**1.95)+side*.078*sin(pi*t)
    rod(fern,[rachis(k/13) for k in range(14)],
        [.031-.027*k/13 for k in range(14)],'565326','b5ce49')
    shade = R(.72,1.13)
    for k in range(13):
        for sign in (-1,1):
            t = .29+.693*(k+(.22 if sign==1 else 0))/13
            origin = rachis(t)
            flight = (rachis(t+.006)-rachis(t-.006)).normalized()
            across = flight.cross(side)
            width = (.061+.055*t)*(1-.82*t**7)
            length = (.37+.073*cos(4*t))*(1-.87*t**4)*min(1,(t-.12)*6)
            sweep = R(.28,.55)+.51*t**4
            twist = R(-.14,.17)
            def pinna(x,f):
                s = 2*f-1
                span = width*(.68+.53*sin(pi*x))*(1-.98*x**4)*(.72+.28*cos(x*pi*8))
                p = origin+length*(sign*x*side+flight*sweep*x+across*(.18*sin(x*pi)-.20*x*x+twist*x))
                p += span*(flight*s+across*(.26*abs(s)+s*twist))
                colour = lerp(rgb('12402d'),rgb('94c741'),.15+.48*x+.25*t)
                if s==0:
                    colour = lerp(colour,rgb('bcd748'),.17+.09*t)
                return p,colour*shade*(.85+.15*cos(pi*x*6)+.09*s)
            fern.grid(9,3,pinna,False,sign>0)
    def tip(t,f):
        p = rachis(1)+(rachis(1)-rachis(.96))*t
        return p+side*(f-.5)*(.012+.079*sin(pi*t)),rgb('88ac38')
    fern.grid(5,2,tip,False)
for i in range(3):
    d = spoke(i*2.5)
    p = d*.15+Z*(1.52+i*.19)
    points = [Z*.34,d*.05+Z*.9,p]
    for k in range(1,25):
        a = k*.38
        r = .137*(1-.83*k/24)
        points.append(p + d*(.137-r*cos(a))+Z*(r*sin(a)))
    rod(fern,points,[.023-.009*j/26 for j in range(27)],'4a752d','c0d858',5)
canopy = fern.build('FernCrown',green)
export('fern',[canopy])

# An editable pair at game scale, with the pod template in its resting pose.
canopy.location.x = 2.96
fruit_arm.rotation_euler.x = 1.08
fruit_arm.scale.z = .78
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_location = (1.8,0,.92)
        view.region_3d.view_distance = 6.1
        view.region_3d.view_rotation = V((0,1,-.39)).to_track_quat('-Z','Y')
        view.overlay.show_overlays = False
        view.shading.color_type = 'VERTEX'
bpy.ops.wm.save_as_mainfile(filepath=str(here/'First Light.blend'),compress=True)
