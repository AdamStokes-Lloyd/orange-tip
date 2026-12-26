"""Run with Blender 4.5 to rebuild the two adult Orange-tips and their game models."""
import sys
import random
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, rgb, mat, Y, Z
from orange_tip_wings import atlas, outline
from plant_export import painted, models


def pose(obj, name, coords):
    obj.shape_key_add(name='Basis')
    key = obj.shape_key_add(name=name)
    for p,q in zip(key.data,coords,strict=True):
        p.co = q


def wings(male, atlas=atlas, outline=outline, label='Orange-tip scales',rings=4):
    # Two single-sided faces share the same outline but sample different
    # areas of one packed texture. The two hinges stay on the thorax.
    texture = atlas(male)
    paper = None
    objects = []
    for side,hand in [(-1,'Left'),(1,'Right')]:
        hinge = forms.add('Wing'+hand,None)
        hinge.empty_display_size = .035
        hinge.location = (side*.033,.044,.042)
        objects.append(hinge)
        for fore in (True,False):
            geo,uv,bent = Geo(),[],[]
            name = ('Fore' if fore else 'Hind')+hand
            edge = outline(fore)
            n = len(edge)
            cx,cy = (.484,.262) if fore else (.411,-.268)
            for lower in (False,True):
                def point(x,y):
                    uv.append(((int(fore)+(x+.04)/1.1)/2,
                               (int(lower)+(y+(.13 if fore else .71))/.87)/2))
                    x *= .968 if fore else 1.066
                    y *= .94 if fore else 1.034
                    z = (.016 if fore else -.016)+.014*x+.024*sin(x*pi)
                    z += .005*sin(38*y-12*x)*x*x
                    geo.pt((side*x,y,z))
                    bent.append((side*x,y,z-.115*x*x*(1-.7*y)))
                centre = len(geo.v)
                point(cx,cy)
                for ring in range(1,rings+1):
                    start = len(geo.v)
                    for j,(x,y) in enumerate(edge):
                        r = ring/rings
                        if ring == rings and not fore and 16 <= j <= 48:
                            r += .009*cos(j*pi/2)
                        point(cx+(x-cx)*r,cy+(y-cy)*r)
                        a,b = start+j,start+(j+1)%n
                        f = (centre,a,b) if ring == 1 else (a-n,a,b,b-n)
                        geo.f.append(f[::-1] if (side>0) != lower else f)
            if not paper:
                obj = painted(name,geo,uv,texture,.83)
                paper = obj.data.materials[0]
                paper.use_backface_culling = True
                paper.name = label
                obj.data.uv_layers.active.name = 'Scales'
            else:
                obj = geo.build(name,paper)
                layer = obj.data.uv_layers.new(name='Scales')
                for loop in obj.data.loops:
                    layer.data[loop.index].uv = uv[loop.vertex_index]
            obj.parent = hinge
            pose(obj,'Flex',bent)
            objects.append(obj)
    return objects


def body(male,pigment,palette=('252526','5b615a','bfc6b7','f4f2de'),eye_colour='84864b',club=None,spotted=True):
    g = Geo()
    rand = random.Random(149).uniform
    dark,ash,silver,cream = map(rgb,palette)
    # The dorsal surface is charcoal, the hairs at the sides almost white.
    def trunk(t,l):
        angle = tau*l
        radius = (.042 if male else .049)*(1-.30*t)*(1-.83*t**12)
        band = (.085 if (t*8)%1 < .12 else .0)
        return (V((radius*cos(angle),-.055-.426*t,radius*sin(angle)-.022*t)),
                dark.lerp(silver,.49-.37*sin(angle)+band))
    g.grid(33,12,trunk)
    g.ball(V((0,.018,0)),(.074,.077,.137),Y,14,10,silver)
    g.ball(V((0,.163,.004)),(.071,.059,.063),Y,12,9,ash)
    # Tufts of tapered scales around the thorax, cheeks and abdomen.
    for count,centre,radii in [(1160,(0,.02,0),(.078,.133,.078)),
                               (264,(0,.172,0),(.067,.065,.066))]:
        for i in range(count):
            a,h = rand(0,tau),rand(-1,1)
            d = V((cos(a)*(1-h*h)**.5,h,sin(a)*(1-h*h)**.5))
            p = V(centre)+V(radii)*d*.93
            v = V((d.x*.62,d.y*.7-.69,d.z*.68))
            if count < 300:
                v = .68*d+V((0,.18,.12))
            colour = cream.lerp(ash,rand(.01,.31)) if d.z < .84 or count < 300 else ash.lerp(dark,rand(0,1))
            if i%5 == 0:
                colour = silver
            w = v.cross(V((rand(-1,1),rand(-1,1),rand(-1,1)))).normalized()*rand(.0016,.0036)
            k = len(g.v)
            g.pt(p-w,colour*.89)
            g.pt(p+w,colour*.91)
            g.pt(p+v*rand(.018,.049),colour)
            g.f.append((k,k+1,k+2) if w.cross(v).dot(d)>0 else (k,k+2,k+1))
    for i in range(310):
        t,a = rand(.05,.99),rand(0,tau)
        outward = V((cos(a),0,sin(a)))
        p = V((0,-.055-.426*t,-.022*t))+outward*(.042 if male else .049)*(1-.30*t)
        k = len(g.v)
        w = Y.cross(outward)*.003
        g.pt(p-w,ash)
        g.pt(p+w,ash)
        g.pt(p-Y*rand(.022,.044)+outward*.01,cream if i%3 else silver)
        g.f.append((k,k+1,k+2))
    for s in (-1,1):
        eye = V((s*.055,.183,.009))
        g.ball(eye,(.042,.036,.036),Z,14,10,rgb(eye_colour))
        for i in range(22 if spotted else 0):
            a = i*2.4
            h = (i+.5)/11-1
            d = V((s*(1-h*h)**.5,cos(a),sin(a))).normalized()
            g.ball(eye+V((.041,.035,.035))*d,rand(.002,.006),Z,5,4,dark)
        g.ball(eye+V((s*.032,.014,.019)),.005,Z,6,4,cream)
        # Pale labial palps flank the coiled tongue.
        g.line([(s*.019,.18,-.02),(s*.021,.228,-.012),(s*.017,.248,.009)],
               [.017,.013,.003],7,silver)
        def antenna(t):
            return V((s*(.024+.23*t+.036*t*t),.19+.411*t,.039+.154*t+.058*sin(3*t)))
        g.line([antenna(i/48) for i in range(49)],[.005-.002*i/48 for i in range(49)],
               5,lambda t,l: silver if round(t*48)%3 == 1 else ash)
        g.line([antenna(.93+i*.016) for i in range(9)],
               [.004,.007,.010,.012,.013,.013,.012,.008,.001],7,
               lambda t,l: (rgb(club) if club else cream) if t>.52 else dark)
    return g.build('OrangeTipAdult',pigment)


def legs(pigment):
    def stance(landed):
        g = Geo()
        for s in (-1,1):
            for i in range(3):
                base = V((s*.027,.113-i*.079,-.033))
                knee = V((s*(.068+.014*i),.184-.117*i,-.023))
                ankle = V((s*(.115+.015*i),.247-.186*i,-.128))
                foot = ankle+V((s*.017,.038-.042*i,-.033))
                if not landed:
                    knee.y -= .058
                    ankle = V((s*.065,.015-i*.144,-.079))
                    foot = ankle+V((0,-.074,.003))
                g.line([base,knee,ankle,foot,foot+V((-s*.01,-.008,-.005))],
                       [.009,.007,.005,.003,.001],6,
                       lambda t,l: rgb('b3b391') if t<.7 and l<.5 else rgb('36312b'))
        return g
    obj = stance(False).build('Legs',pigment)
    pose(obj,'Perch',stance(True).v)
    return obj


def tongue(pigment):
    def coil(opened):
        g = Geo()
        def at(t):
            a = t*9
            r = .033-.018*t
            if opened:
                return V((0,.21+.041*sin(t*3.08)-.215*t,-.028-.184*t**1.25))
            return V((0,.21+r*sin(a),-.061+r*cos(a)))
        g.line([at(i/32) for i in range(33)],[.006-.003*i/32 for i in range(33)],6,rgb('432b1d'))
        return g
    obj = coil(False).build('Proboscis',pigment)
    pose(obj,'Sip',coil(True).v)
    return obj


if __name__ == '__main__':
    for male in (False,True):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        forms.coll = bpy.context.scene.collection
        pigment = mat('Fur and cuticle',rough=.62)
        parts = [body(male,pigment),legs(pigment),tongue(pigment),*wings(male)]
        sex = 'male' if male else 'female'
        for obj in parts:
            obj['firstLight'] = True
        bpy.ops.export_scene.gltf(filepath=str(models/('orange-tip-'+sex+'.glb')),
            export_animations=False, export_extras=True, export_vertex_color='ACTIVE')
        bpy.ops.object.select_all(action='DESELECT')
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.overlay.show_overlays = False
                view.shading.type = 'MATERIAL'
                view.region_3d.view_distance = 2.25
                view.region_3d.view_rotation = V((0,.49,-1)).to_track_quat('-Z','Y')
        bpy.ops.wm.save_as_mainfile(filepath=str(here/('Orange-tip '+sex+'.blend')),compress=True)
