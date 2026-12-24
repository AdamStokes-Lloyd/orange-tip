"""Meadow grasses for the clearing. Run with Blender 4.5 in background mode."""
import sys
from math import pi, sin, cos
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, basis, lerp, rgb, mat
from plant_export import export

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
forms.coll = bpy.context.scene.collection
pigment = mat('Meadow greens and chaff', rough=.63)
rand = Random(6142).uniform


def radial(a):
    return X*cos(a) + Y*sin(a)


def blade(geo, base, a, height, reach, width, curl, colour):
    # Thin ribbon with a twist, dark at the sheath and bright along one edge.
    twist = rand(-1.26, 1.26)
    def point(t, f):
        along = radial(a + .22*t)
        centre = base + along*reach*t**1.64 + Z*height*(t + curl*t*(1-t))
        side = radial(a + pi/2 + twist*t) + Z*(.44*t*sin(a))
        edge = width*(.52 + .6*sin(pi*t))*(1-.975*t**3)
        shade = (.36+.94*t) * (.76+.48*f)
        return centre + side*edge*(2*f-1), rgb(colour)*shade
    geo.grid(6, 2, point, False, True)


def tuft():
    geo = Geo()
    for j in range(11):
        a = j*2.4 + rand(-.22,.22)
        outer = j/10
        h = rand(.51,.88)*(1-.83*outer)
        reach = rand(.16,.27)+.37*outer
        blade(geo, radial(a)*(.012+.074*outer)-Z*.012, a, h, reach,
              rand(.011,.022), .36+2.45*outer, ['739d39','a4bc4c','538739','85973e','bbb166'][j%5])
    # A few older blades fall away from the upright centre.
    for j in range(5):
        a = j*2.4+.7
        origin = radial(a)*.055-Z*.012
        def edge(t, f):
            p = origin + radial(a + .36*t)*(.38+.035*j)*t**1.5
            p += Z*(.25+.05*sin(a))*sin(t*2.83)
            w = radial(a+pi/2)*(.014*(1-.97*t))
            return p+w*(2*f-1), rgb('b5a65c' if j==2 else '77923d')*(.32+.65*t+.29*f)
        geo.grid(4,2,edge,False,True)
    return geo.build('ArchingTuft',pigment)


def spikelet(geo, base, tip, width, colour):
    # A folded husk with a pale keel and a pointed, translucent-looking tip.
    u,v = basis(tip-base)
    belly = base.lerp(tip,.4)
    k = len(geo.v)
    geo.pt(base,colour*.46)
    geo.pt(belly-u*width,colour*.62)
    geo.pt(belly+v*width*.88,colour*min(1.53, 1/max(colour)))
    geo.pt(belly+u*width,colour*.72)
    geo.pt(tip,lerp(colour,rgb('ffebae'),.57))
    geo.f.extend([(k,k+1,k+2),(k,k+2,k+3),(k+1,k+4,k+2),(k+2,k+4,k+3)])


def stem(loose):
    geo = Geo()
    green, straw = rgb('52722c'), rgb('c4ac61')
    def shaft(t):
        return Z*(1.13*t-.012) + X*((.12 if loose else .32)*t*t) + Y*(.078*sin(pi*t))
    geo.line([shaft(k/5) for k in range(6)], [.011,.01,.009,.008,.007,.005], 3,
             lambda t,f: lerp(green,straw,t*t)*(.75+.46*f))
    blade(geo,shaft(.2),2.68,.29,.43,.017,1.7,'8ca03c')
    blade(geo,shaft(.6),-.71,.19,.31,.012,1.28,'a5ad48')
    base = shaft(1)
    def axis(t):
        if loose:
            return base + X*(.095*t+.068*t*t) + Z*.57*t
        return base + X*(.22*t+.101*t*t) + Z*(.436*t-.234*t*t)
    geo.line([axis(k/5) for k in range(6)], [.005,.004,.004,.003,.002,.001], 3,
             lambda t,f: lerp(straw,rgb('f7d392'),t))
    if loose:
        for j in range(12):
            t = j/13
            a = j*2.4 + rand(-.28,.28)
            spread = radial(a)*(.23-.14*t)
            start = axis(t)
            fork = start + spread*.63 + Z*rand(.048,.102)
            end = fork + spread*.37 + Z*(.096-.045*t)
            # Narrow branchlets carry a loose fan of pink and bronze spikelets.
            # Each fine lateral is a twisted ribbon facing across the stem.
            def branch(t,f):
                side = radial(a+pi/2+.65*t)+Y*.22
                p = [start,fork,end][round(2*t)]
                return p+side*(2*f-1)*(.0044-.002*t), lerp(straw,rgb('a55b45'),t)
            geo.grid(3,2,branch,False,True)
            for k in range(3):
                p = fork.lerp(end,k*.5)
                d = radial(a+(-1)**k*.7)*.034 + Z*rand(.039,.068)
                spikelet(geo,p,p+d,.011,rgb(['bc8271','a46859','d5a574'][k]))
        spikelet(geo,axis(1),axis(1)+Z*.057+X*.023,.009,rgb('e9ba82'))
    else:
        # Lower spikelets stand apart. The upper ones overlap in a tapered ear.
        for j in range(26):
            t = (j/26)**.78
            start = axis(t)
            fan = radial(j*2.4)
            tangent = (axis(t+.05)-start).normalized()
            u,v = basis(tangent)
            out = u*fan.x + v*fan.y
            d = tangent*rand(.078,.112)+out*(.054-.042*t)
            spikelet(geo,start,start+d,.018-.007*t,
                     rgb(['c89056','e9d093','a7885d','d5b58d'][j%4]))
            if j < 8 and j % 2 == 0:
                spikelet(geo,start+d*.24,start+d*1.17+out*.024,.013,rgb('d7ad7e'))
    return geo.build('OpenPanicle' if loose else 'NoddingEar',pigment)


plants = [tuft(),stem(False),stem(True)]
export('meadow-grasses',plants,vertex_color='ACTIVE')
bpy.ops.object.select_all(action='DESELECT')
for index,obj in enumerate(plants):
    obj.location.x = (index-1)*.98
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_location = (0,0,.82)
        view.region_3d.view_distance = 3.9
        view.region_3d.view_rotation = V((.05,1,-.15)).to_track_quat('-Z','Y')
        view.overlay.show_overlays = False
        view.shading.type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Meadow grasses.blend'),compress=True)
