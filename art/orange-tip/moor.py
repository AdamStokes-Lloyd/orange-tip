"""Blender 4.5. Rebuild selected moor assets with -- male female heather."""
import random
import sys
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, Y, Z
from adult_orange_tips import legs, wings
from plant_export import models, export


def outline(fore):
    # Clockwise cubic arcs in the adult rig's atlas coordinates.
    arcs = [
        [(0,.05),(.30,.27),(.83,.46),(1.015,.446)],
        [(1.015,.446),(1.095,.423),(.976,.176),(.903,.047)],
        [(.903,.047),(.823,-.093),(.714,-.107),(.569,-.082)],
        [(.569,-.082),(.32,-.044),(.11,-.041),(0,-.055)]
    ] if fore else [
        [(0,.035),(.26,.107),(.62,.086),(.747,-.085)],
        [(.747,-.085),(.869,-.239),(.704,-.516),(.539,-.596)],
        [(.539,-.596),(.38,-.68),(.203,-.586),(.141,-.455)],
        [(.141,-.455),(.077,-.33),(.04,-.179),(0,-.077)]
    ]
    return [forms.cubic(*map(np.array, arc), i/12) for arc in arcs for i in range(12)]


def atlas(male):
    rng = np.random.default_rng(181)
    n = 352
    img = np.empty((2*n, 2*n, 3), dtype='f')
    v,u = np.mgrid[:n,:n].astype('f')/(n-1)
    x = 1.1*u-.04
    ink, ivory = [44,32,39], [255,244,218]

    def mix(a,b,t):
        return np.array(a)+(np.array(b)-a)*np.clip(t,0,1)[...,None]

    for fore in (False,True):
        y = .87*v-(.13 if fore else .71)
        grain = rng.normal(size=x.shape)
        cloud = sum(rng.normal(size=(k,k)).repeat(n//k,0).repeat(n//k,1)
                    for k in (44,88,176))
        root = np.hypot(x,y)
        # Follow the actual outer edge so the scalloped stripes turn at the apex.
        pts = outline(fore)
        edge = np.ones_like(x)
        for a,b in zip(pts[12:36],pts[13:37]):
            dx,dy = b-a
            t = np.clip(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1)
            edge = np.minimum(edge,np.hypot(x-a[0]-t*dx,y-a[1]-t*dy))
        rays = np.arctan2(y,x+.015)*72+3*root
        ripple = .009*np.cos(rays)+.004*np.sin(2*rays)+.002*cloud+.002*grain
        d = edge+ripple
        rose = [197,132,128] if male else [157,144,163]
        base = [140,118,104] if male else [177,191,204]
        scale = mix(base,ivory,.18+.11*np.sin(17*x+9*y)+.04*cloud)
        if male and not fore:
            scale = mix([201,78,14],[255,176,33],root*1.65+.06*cloud)
        scale = mix(scale,ink,(.31-root)*3.6)
        if fore or not male:
            stripe = root+.045*np.sin(14*y)+ripple
            for width,col in [(.071,ink),(.055,ivory),(.043,rose),(.021,base)]:
                scale = mix(scale,col,(width-abs(stripe-.31))*220)
            scale = mix(scale,ivory,(.118-abs(y-.219-.02*np.sin(x*24)))*6*x)
        for limit,col in [(.196,ink),(.186,ivory),(.168,rose),(.137,ink),
                          (.116,ivory),(.105,ink),(.055,base),(.026,ivory)]:
            scale = mix(scale,col,(limit-d)*240)
        scale = mix(scale,ink,.35*np.exp(-60*np.sin(rays/2)**2))
        scale = mix(scale,ivory,(.013-edge)*160)
        if fore:
            tip = np.hypot((x-.972)*1.4,y-.389+.47*(x-.972))+.0015*cloud
            scale = mix(scale,ivory,(.064-tip)*160)
            scale = mix(scale,[174,32,55],(.042-tip)*240)
        # A broken ochre iris surrounds a dark pupil and a sliver of reflected sky.
        cx,cy = (.531,.189) if fore else (.393,-.27)
        a,b = (x-cx)*(1 if fore else 1.1),y-cy
        r = np.hypot(a,b)+.0009*cloud
        for radius,col in [(.119,ivory),(.111,ink),(.097,[166,96,38]),
                           (.085,[247,193,75]),(.073,[20,15,25])]:
            scale = mix(scale,col,(radius-r)*350)
        scale = mix(scale,[118,148,166],np.clip((.066-r)*230,0,1)*np.clip(-b*8,0,1))
        crescent = np.maximum(r-.058,.056-np.hypot(a-.009,b+.014))
        scale = mix(scale,ivory,-crescent*400)
        for under in (False,True):
            colour = mix(scale,[245,228,199],np.array(.34 if under else 0))
            row,col = int(under)*n,int(fore)*n
            img[row:row+n,col:col+n] = colour+(grain*6+cloud*3)[...,None]
    return img


def moth(male):
    pigment = mat('Pile and cuticle',rough=.72)
    g = Geo()
    rand = random.Random(571).uniform
    dark,ash,cream = map(rgb,['392c2a','88766b' if male else '88858a','eddcbd'])
    radius = .069 if male else .089

    def abdomen(t,l):
        r = radius*(1-.25*t)*(1-.94*t**9)*(.96+.04*cos(12*pi*t))
        return (V((r*cos(tau*l),-.072-.411*t,r*sin(tau*l)-.024*t)),
                dark.lerp(cream,.18+.45*(cos(12*pi*t)>.9)))
    g.grid(37,12,abdomen)
    for centre,radii,count in [((0,.015,0),(.094,.148,.092),1290),
                               ((0,.174,.006),(.071,.068,.064),240),
                               ((0,-.24,-.01),(radius,.205,radius),460)]:
        if count != 460:
            g.ball(V(centre),V(radii),Z,12,9,ash)
        for i in range(count):
            angle,h = rand(0,tau),rand(-1,1)
            d = V((cos(angle)*(1-h*h)**.5,h,sin(angle)*(1-h*h)**.5))
            p = V(centre)+V(radii)*d*.99
            if count == 460:
                p = abdomen(rand(.05,.97),angle/tau)[0]
                d = V((cos(angle),0,sin(angle)))
            direction = d*.61-Y*.83 if count != 240 else d+Y*.23
            w = direction.cross(V((rand(-1,1),rand(-1,1),rand(-1,1)))).normalized()*rand(.0025,.006)
            colour = ash.lerp(cream,rand(.4,1) if .083<p.y<.132 else rand(-.16,.46))
            k = len(g.v)
            g.pt(p-w,dark)
            g.pt(p+w,ash)
            g.pt(p+direction*rand(.024,.058),colour)
            g.f.append((k,k+1,k+2) if w.cross(direction).dot(d)>0 else (k,k+2,k+1))
    for side,hand in [(-1,'Left'),(1,'Right')]:
        eye = V((side*.061,.19,.009))
        g.ball(eye,.037,Z,12,8,rgb('231c20'))
        g.ball(eye+V((side*.023,.017,.023)),.005,Z,6,4,cream)
        comb = Geo()
        def shaft(t):
            return V((side*(.145*t+.069*t*t),.288*t,.076*t+.051*sin(pi*t)))
        comb.line([shaft(i/24) for i in range(25)],[.007-.005*i/24 for i in range(25)],5,ash)
        for i in range(1,33):
            t = i/33
            p = shaft(t)
            along = (shaft(t+.01)-p).normalized()
            across = along.cross(Z).normalized()
            for sign in (-1,1):
                width = (.057 if male else .012)*sin(pi*t)**.66
                tip = p+width*(sign*across+along*.36-Z*.25)
                k = len(comb.v)
                for j,q in enumerate([p, p.lerp(tip,.57)+Z*width*.14, tip]):
                    w = along*(.004,.0028,.00035)[j]
                    comb.pt(q-w,dark)
                    comb.pt(q+w,ash.lerp(cream,.16*j))
                comb.f.extend([(k,k+1,k+3,k+2),(k+2,k+3,k+5,k+4)])
        obj = comb.build('Antenna'+hand,pigment)
        obj.location = (side*.036,.212,.046)
    g.build('Emperor',pigment)
    legs(pigment)
    blades = wings(male,atlas,outline,'Emperor scales')
    # Cycles traces both sides of a culled material. Separate the two skins
    # slightly so the ventral paint stays below the dorsal face in close-ups.
    for obj in blades:
        if obj.type == 'MESH':
            for key in obj.data.shape_keys.key_blocks:
                for p in list(key.data)[len(key.data)//2:]:
                    p.co.z -= .0003
            for p in list(obj.data.vertices)[len(obj.data.vertices)//2:]:
                p.co.z -= .0003


def capture(name,position,focus,width):
    scene = bpy.context.scene
    camera = scene.camera
    camera.location = position
    camera.rotation_euler = (V(focus)-V(position)).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale = width
    scene.render.filepath = str(here/'moor'/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)


def studio():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 5
    scene.render.resolution_x,scene.render.resolution_y = 640,480
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 94
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Overcast')
    scene.world.color = (.42,.45,.49)
    bpy.ops.object.light_add(type='AREA',location=(-2,-1,4))
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.size = 210,4
    lamp.rotation_euler = (-lamp.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    bpy.ops.object.select_all(action='DESELECT')


def heather():
    rand = random.Random(332).uniform
    g = Geo()
    bark,wood = rgb('53372e'),rgb('936044')
    pine,sage,lime = map(rgb,['244535','668042','b0ab58'])
    plum,rose,pink = map(rgb,['782653','cd578e','ffd2df'])

    def shoot(path,thick,count):
        g.line(path,[thick*(1-.86*j/(len(path)-1)) for j in range(len(path))],
               3,lambda t,l: bark.lerp(wood,l+.16*t))
        def sample(t):
            u = t*(len(path)-1)
            j = min(int(u),len(path)-2)
            return path[j].lerp(path[j+1],u-j)
        for j in range(count):
            t = .12+.86*j/count
            p = sample(t)
            axis = (sample(t+.01)-p).normalized()
            a,b = forms.basis(axis)
            angle = j*1.58
            ray = a*cos(angle)+b*sin(angle)
            length = rand(.084,.125)*(1-.44*t)
            for sign in (-1,1):
                w = axis.cross(ray)*length*.26
                k = len(g.v)
                g.pt(p-w,pine)
                g.pt(p+w,pine.lerp(sage,.5))
                g.pt(p+length*(axis+sign*ray*rand(.36,.82)),sage.lerp(lime,rand(-.24,.24)+.42*t))
                g.f.append((k,k+1,k+2))
        return sample

    def bell(p,ray,size):
        # Four sepals around an open, downward-facing bell.
        axis = (ray-Z*.48).normalized()
        a,b = forms.basis(axis)
        k = len(g.v)
        g.pt(p,plum)
        tone = rose.lerp(pink,rand(.05,.56))
        for h,r,col in [(.78,.71,rose),(1.47,.51,tone)]:
            for i in range(4):
                v = a*cos(i*pi/2)+b*sin(i*pi/2)
                g.pt(p+size*(axis*h+v*r),col.lerp(pink,.17*i))
        for j in range(4):
            m,n = k+1+j,k+1+(j+1)%4
            g.f.extend([(k,n,m),(m,n,n+4,m+4)])

    for i in range(12):
        angle = i*2.4
        ray = V((cos(angle),sin(angle),0))
        across = Z.cross(ray)
        reach = .20+.59*(i/11)**.74
        height = 1.75-.66*(i/11)+rand(-.09,.055)
        path = [ray*(.035+reach*(1-(1-t)**1.65))+Z*t*height+
                across*rand(-.055,.055) for t in (0,.18,.46,.72,1)]
        stem = shoot(path,.023,26)
        for sign in (-1,1):
            base = stem(rand(.06,.19) if sign<0 else rand(.32,.49))
            offset = sign*across*rand(.18,.29)+ray*.145
            shoot([base,base+offset*.83+Z*.18,base+offset+Z*rand(.35,.55)],.011,13)
        for j in range(7):
            a = angle+2.42*j
            bell(stem(.732+.04*j),V((cos(a),sin(a),0)),rand(.044,.058)*(1-.047*j))
    obj = g.build('Heather',mat('Ling',rough=.8))
    export('heather',[obj])
    studio()
    capture('heather',(1,-3,1.64),(0,0,.85),2.61)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Heather.blend'),compress=True)


def build(asset):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    if asset == 'heather':
        return heather()
    if asset not in ('male','female'):
        raise ValueError(asset)
    sex = asset
    moth(sex=='male')
    name = 'emperor-'+sex
    bpy.ops.export_scene.gltf(filepath=str(models/(name+'.glb')),
        export_animations=False,export_vertex_color='ACTIVE')
    studio()
    capture(name,(0,-1,4),(0,-.02,0),2.35)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/('Emperor '+sex+'.blend')),compress=True)
    if sex=='male':
        capture('combs',(.32,1.1,1.4),(0,.278,.05),.68)
        for side,hand in [(-1,'Left'),(1,'Right')]:
            bpy.data.objects['Wing'+hand].rotation_euler.y = -side*.87
            bpy.data.objects['Fore'+hand].rotation_euler.z = -side*.30
        capture('flight',(.42,-2,2),(0,0,.33),1.93)


if __name__ == '__main__':
    for asset in sys.argv[sys.argv.index('--')+1:]:
        build(asset)
