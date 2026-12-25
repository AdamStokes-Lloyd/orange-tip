"""Blender 4.5. The two adult Swallowtails. Pass female, male or both after --.

The hinges, legs and tongue are those of the Orange-tip. The wings, tails and body are her own.
"""
import random
import sys
from math import sin, cos, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, Y, Z
from plant_export import models, painted
from downland import keep, unstamped
import adult_orange_tips as adult
from swallowtail_wings import SIZE, TAIL_ROOT, atlas, outline, place, tail

# Built about 2 units across like the others, then brought up to size.
SPREAD = {'female':1.30,'male':1.155}


def shapes(obj, keys):
    obj.shape_key_add(name='Basis')
    for name,coords in keys.items():
        key = obj.shape_key_add(name=name)
        for p,q in zip(key.data,coords,strict=True):
            p.co = q


def wings(male):
    picture = atlas(male)
    paper = None
    objects = []
    root = np.mean(TAIL_ROOT,axis=0)
    for side,hand in ((-1,'Left'),(1,'Right')):
        hinge = forms.add('Wing'+hand,None)
        hinge.empty_display_size = .035
        hinge.location = (side*.033,.044,.042)
        objects.append(hinge)
        for fore in (True,False):
            geo,uv = Geo(),[]
            keys = {'Flex':[],'Crumple':[]} if fore else {'Flex':[],'Trail':[],'Crumple':[]}
            edge,_ = outline(fore,male)
            n = len(edge)
            centre = np.array((.49,.255) if fore else (.36,-.31))
            for lower in (False,True):
                def point(x, y, along=0):
                    u,v = place(fore,lower,x,y)
                    uv.append((u/SIZE,v/SIZE))
                    z = (.016 if fore else -.016)+.014*x+.026*sin(min(1,x)*pi)+.005*sin(38*y-12*x)*x*x
                    if not fore:
                        # The hind wings dish a little, and the tails hang from them.
                        z -= .05*max(0,-y-.25)**2+.03*along
                    geo.pt((side*x,y,z))
                    keys['Flex'].append((side*x,y,z-.115*x*x*(1-.7*y)))
                    if not fore:
                        # What the air does to the hind edge, and most of all to the tail.
                        loose = max(0,(-y-.26)/.60)**1.7
                        keys['Trail'].append((side*(x-.03*loose*loose),y+.05*loose*loose,z+.21*loose))
                    # Soft and wrinkled, as she comes out, with the tail in a curl.
                    r = min(1,max(abs(x),abs(y))*1.6)
                    fold = .042*sin(21*x+9*y)+.030*sin(31*y-13*x+2)+.018*sin(47*x+38*y)
                    cx,cy = x*(.90+.05*sin(17*y)),y*(.86+.06*sin(19*x))
                    curl = 4.4*along
                    if along:
                        cx = root[0]*.9+(x-root[0])*.5+.02*sin(curl)
                        cy = root[1]*.86-.055*sin(curl)
                    keys['Crumple'].append((side*cx,cy,z+fold*r+(.055*(1-cos(curl)) if along else 0)))
                def face(*f):
                    geo.f.append(f[::-1] if (side>0) != lower else f)
                middle = len(geo.v)
                point(*centre)
                rings = 5 if fore else 4
                for ring in range(1,rings+1):
                    start = len(geo.v)
                    for j,p in enumerate(edge):
                        point(*(centre+(p-centre)*(ring/rings)))
                        a,b = start+j,start+(j+1)%n
                        face(*((middle,a,b) if ring == 1 else (a-n,a,b,b-n)))
                if not fore:
                    # The tail grows from the three points of the edge between its two corners.
                    corner = int(np.argmin(np.hypot(*(edge-np.array(TAIL_ROOT[0])).T)))
                    row = [start+corner+k for k in range(3)]
                    for t in (.1,.22,.36,.5,.64,.76,.86,.94,1):
                        at,wide = tail(t)
                        way = tail(min(1,t+.03))[0]-tail(t-.03)[0]
                        out = np.array([-way[1],way[0]])/np.linalg.norm(way)
                        new = []
                        for k in (1,0,-1):
                            new.append(len(geo.v))
                            point(*(at+out*wide*k),t)
                        for k in (0,1):
                            face(row[k],new[k],new[k+1],row[k+1])
                        row = new
            name = ('Fore' if fore else 'Hind')+hand
            if paper is None:
                obj = painted(name,geo,uv,picture,.80,84)
                paper = obj.data.materials[0]
                paper.use_backface_culling = True
                paper.name = 'Swallowtail scales'
                obj.data.uv_layers.active.name = 'Scales'
            else:
                obj = geo.build(name,paper)
                layer = obj.data.uv_layers.new(name='Scales')
                for loop in obj.data.loops:
                    layer.data[loop.index].uv = uv[loop.vertex_index]
            obj.parent = hinge
            shapes(obj,keys)
            objects.append(obj)
    return objects


def body(male, pigment):
    g = Geo()
    rand = random.Random(86).uniform
    black,soot,brown = map(rgb,['1a1615','2c2521','4a3a22'])
    yellow,cream,ochre = map(rgb,['eec24a','f3dc8c','bd9230'])
    # A black stripe runs from the head to the tip of the body, broad on her and narrow on him.
    stripe = .70 if male else 1.0

    def coat(d, t=0):
        # `d` points out from the body. The colour of the hair or the skin there.
        a = abs(np.arctan2(d.x,d.z))
        if a < stripe*(1-.25*t):
            return black
        if abs(a-2.15) < .13:
            return soot
        return yellow.lerp(cream,.75*max(0,-d.z))

    def girth(t):
        ring = .5+.5*cos(tau*7*t)
        swell = 1+(.10 if male else .20)*sin(pi*min(1,t*1.25))
        return (.041 if male else .044)*swell*(1-.24*t)*(1-.86*t**9)*(1-.075*ring)

    def trunk(t, l):
        a = tau*l
        d = V((cos(a),0,sin(a)))
        seam = max(0,cos(tau*7*t))**6
        colour = coat(d,t).lerp(soot,.42*seam*(t > .05))
        return V((0,-.05-.415*t,-.024*t*t))+girth(t)*d,colour
    g.grid(36,20,trunk)

    def lump(centre, radii, rows, columns):
        def skin(t, l):
            h,a = pi*(t-.5)*.9999,tau*l
            d = V((cos(h)*cos(a),sin(h),cos(h)*sin(a)))
            return V([c+r*e for c,r,e in zip(centre,radii,d)]),coat(d)*.8
        g.grid(rows,columns,skin)
    lump((0,.018,0),(.072,.135,.076),12,16)
    lump((0,.163,.002),(.056,.052,.055),8,12)

    def hair(p, way, wide, colour, tip):
        across = way.cross(V((rand(-1,1),rand(-1,1),rand(-1,1)))).normalized()*wide
        k = len(g.v)
        g.pt(p-across,colour)
        g.pt(p+across,colour)
        g.pt(p+way,tip)
        g.f.append((k,k+1,k+2))
    # Long soft hair on the thorax, lying back over the roots of the wings. Shorter on the head.
    for count,centre,radii in ((1180,(0,.018,0),(.074,.133,.078)),(230,(0,.166,0),(.056,.052,.055))):
        for i in range(count):
            a,h = rand(0,tau),rand(-1,1)
            d = V((cos(a)*(1-h*h)**.5,h,sin(a)*(1-h*h)**.5))
            p = V([c+r*e*.93 for c,r,e in zip(centre,radii,d)])
            way = V((d.x*.66,d.y*.55-.70,d.z*.62)) if count > 500 else .7*d+V((0,.22,.05))
            tone = coat(d)
            if tone == black:
                tone = black.lerp(brown,rand(0,.7))
                tip = brown.lerp(ochre,rand(0,.45))
            else:
                tone = tone.lerp(ochre,rand(0,.45))
                tip = tone.lerp(cream,rand(.2,.8))
            hair(p,way*rand(.028,.058 if count > 500 else .036),rand(.0018,.0036),tone*.85,tip)
    for i in range(330):
        t,a = rand(.02,.97),rand(0,tau)
        d = V((cos(a),0,sin(a)))
        tone = coat(d,t)
        hair(V((0,-.05-.415*t,-.024*t*t))+d*girth(t)*.98,-Y*rand(.020,.036)+d*.007,.0024,tone*.92,
             tone.lerp(brown if tone == black else cream,.5))
    for s in (-1,1):
        eye = V((s*.046,.181,.006))
        g.ball(eye,(.034,.033,.036),Z,14,10,rgb('2b211c'))
        g.ball(eye+V((s*.022,.012,.022)),.0048,Z,6,4,cream)
        g.line([(s*.017,.178,-.018),(s*.019,.222,-.012),(s*.015,.240,.006)],[.015,.012,.003],7,yellow)
        def antenna(t):
            return V((s*(.022+.205*t+.03*t*t),.19+.385*t,.036+.135*t+.050*sin(3*t)))
        g.line([antenna(i/20) for i in range(21)],[.0062-.0018*i/20 for i in range(21)],5,black)
        # The club thickens slowly and turns up at the end.
        club = [antenna(.84+i*.02)+Z*.0011*max(0,i-3)**2 for i in range(10)]
        g.line(club,[.0044,.0056,.0076,.0098,.0118,.0130,.0132,.0118,.0086,.001],7,black.lerp(soot,.5))
    return g.build('SwallowtailAdult',pigment)


def resize(parts, size):
    for obj in parts:
        obj.location *= size
        if obj.type != 'MESH':
            continue
        blocks = [obj.data.vertices]
        if obj.data.shape_keys:
            blocks += [key.data for key in obj.data.shape_keys.key_blocks]
        for block in blocks:
            for p in block:
                p.co = p.co*size


def studio():
    # A dull day by the water, bright enough to see into the black.
    scene = bpy.context.scene
    unstamped()
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x,scene.render.resolution_y = 760,600
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 91
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Fen sky')
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes['Background']
    sky.inputs['Color'].default_value = (.44,.54,.52,1)
    sky.inputs['Strength'].default_value = .75
    bpy.ops.object.light_add(type='SUN')
    sun = bpy.context.object
    sun.data.energy,sun.data.angle = 2.4,.08
    sun.rotation_euler = V((1,1.4,-2.6)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object


def shoot(name, position, focus, lens):
    scene = bpy.context.scene
    camera = scene.camera
    camera.location = position
    camera.rotation_euler = (V(focus)-V(position)).to_track_quat('-Z','Y').to_euler()
    camera.data.lens = lens
    scene.render.filepath = str(here/'fen'/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)


def build(sex):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    male = sex == 'male'
    pigment = mat('Fur and cuticle',rough=.62)
    blades = wings(male)
    parts = [body(male,pigment),adult.legs(pigment),adult.tongue(pigment),*blades]
    resize(parts,SPREAD[sex])
    for obj in parts:
        obj['firstLight'] = True
    path = models/('swallowtail-'+sex+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_animations=False,export_extras=True,
        export_vertex_color='ACTIVE')
    count = 0
    for obj in parts:
        if obj.type == 'MESH':
            obj.data.calc_loop_triangles()
            count += len(obj.data.loop_triangles)
    print(path.name,path.stat().st_size,'bytes',count,'triangles')
    # Cycles draws both coincident faces, so part them a little. Only in the saved scene.
    for obj in blades:
        if obj.type == 'MESH':
            normals = [v.normal.copy() for v in obj.data.vertices]
            for key in obj.data.shape_keys.key_blocks:
                for p,n in zip(key.data,normals):
                    p.co += n*.0016
    studio()
    shoot('swallowtail-'+sex,(0,-1.35,4.6),(0,-.10,0),58)
    keep('Swallowtail '+sex)
    if male:
        return
    shoot('swallowtail-female-below',(0,-1.35,-4.6),(0,-.10,0),58)
    # On the wing, with the tails trailing.
    for hand,s in (('Left',-1),('Right',1)):
        bpy.data.objects['Wing'+hand].rotation_euler = (0,-s*.62,0)
        bpy.data.objects['Hind'+hand].data.shape_keys.key_blocks['Trail'].value = 1
    shoot('swallowtail-female-flying',(1.5,-3.2,1.9),(0,-.05,.25),58)


if __name__ == '__main__':
    for sex in sys.argv[sys.argv.index('--')+1:]:
        build(sex)
