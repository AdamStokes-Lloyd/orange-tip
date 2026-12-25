"""Blender 4.5. Common wasp in a searching hover. Forward is Blender +Y."""
import sys
from math import pi, tau, sin, cos
from pathlib import Path

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, lerp, rgb, mat
from plant_export import export

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
forms.coll = bpy.context.scene.collection


ink = rgb('231e1c')
gold = rgb('ffc334')
lemon = rgb('ffdb47')
g = Geo()
cuticle = mat('Horn and gamboge', rough=.42)


def pair(side, pts):
    return [V((side*x,y,z)) for x,y,z in pts]


def abdomen():
    # Successive plates, each with a scalloped black saddle and a yellow hem.
    stations = [(.068,.036),(.188,.126),(.29,.16),(.387,.161),
                (.475,.14),(.553,.101),(.612,.052),(.656,.002)]
    for i,((y0,r0),(y1,r1)) in enumerate(zip(stations,stations[1:])):
        def plate(t,f):
            a = tau*f
            j = round(t*5)
            saddle = max(0,cos(a))**20
            lobe = max(0,cos(2*(abs(a-pi)-2.28)))**16
            edge = .32+.27*saddle+.18*lobe+(.16 if i==0 else 0)
            u = [0,.09,edge,edge+.028,.95,1][j]
            y = y0+(y1-y0)*u
            r = r0+(r1-r0)*u+.005*sin(pi*u)-.003*(j==0)
            c = ink if j<3 or i==6 else lerp(gold,lemon,.5+.5*cos(a))
            return V((r*sin(a),-y,.018-.24*y*y+r*.93*cos(a))),c*(.71 if j==5 else 1)
        g.grid(6,20,plate,flip=True)


abdomen()
g.line([(0,.043,.014),(0,-.043,.008),(0,-.091,.02)],[.054,.028,.049],12,ink)
# Thorax tapers to the petiole. A yellow collar wraps behind the head.
def thorax(t,f):
    a = tau*f
    i = round(10*t)
    y,r = [(.305,.061),(.286,.107),(.263,.132),(.254,.135),(.246,.136),
           (.18,.15),(.112,.151),(.056,.134),(.017,.098),(-.009,.067),(-.021,.029)][i]
    c = lemon if i in [2,3] and cos(a)>.03 else ink
    return V((r*sin(a),y,.017+r*cos(a))),c


g.grid(11,20,thorax,flip=True)
g.ball(V((0,.167,.129)),(.112,.119,.045),Z,14,8,rgb('302927'))
# Broad head, yellow face, black anchor extending down the clypeus.
g.ball(V((0,.378,.008)),(.148,.102,.133),Z,18,11,ink)
g.ball(V((0,.442,-.018)),(.089,.044,.097),Z,14,9,lemon)
g.line([(0,.457,.093),(0,.478,.055),(0,.488,.018),(0,.488,-.035)],
       [.028,.017,.011,.014],7,ink)
for s in [-1,1]:
    def bead(p,r,c,axis=Z,n=9,m=6):
        g.ball(pair(s,[p])[0],r,axis,n,m,c)
    def line(pts,r,c=ink,n=6):
        g.line(pair(s,pts),r,n,c)
    bead((.108,.412,.027),(.055,.064,.106),rgb('18161a'),V((s*.13,-.19,1)),14,10)
    line([(.069,.451,.054),(.088,.429,.102),(.119,.391,.102),
          (.145,.357,.04),(.139,.36,-.026)],[.007,.013,.014,.012,.004],lemon)
    line([(0,.487,-.035),(.027,.484,-.046),(.044,.478,-.03)],[.014,.009,.001])
    bead((.034,.441,-.096),(.033,.041,.044),gold)
    line([(.063,.446,-.091),(.041,.466,-.133),(.008,.467,-.139)],[.014,.013,.002])
    # Scape, elbow and tapering flagellum.
    line([(.036,.474,.035),(.064,.527,.091),(.082,.552,.138),(.099,.563,.15),
          (.148,.613,.158),(.19,.676,.139),(.208,.725,.106),(.21,.742,.082)],
         [.014,.012,.014,.011,.01,.008,.006,.002],ink,7)
    bead((.053,.069,.145),(.038,.037,.015),gold)
    bead((.129,.139,.069),(.018,.04,.023),gold)
    bead((.131,.205,-.025),(.017,.042,.047),gold)
    line([(.083,.254,.115),(.103,.224,.119),(.115,.178,.11)],[.012,.01,.002],gold)
    # Coxa, femur, tibia, then the slender folded tarsus.
    for i,(y,knee,ankle,foot) in enumerate([
        (.233,(.154,.286,-.167),(.161,.355,-.284),(.146,.322,-.359)),
        (.154,(.214,.134,-.183),(.222,.036,-.317),(.211,-.056,-.361)),
        (.067,(.185,-.091,-.174),(.199,-.256,-.288),(.16,-.396,-.295))]):
        base = (.062,y,-.072)
        hip = (.103,y-.012,-.126)
        line([base,hip,knee],[.029,.023,.015])
        mid = V(knee).lerp(V(ankle),.68)
        line([knee,mid,ankle],[.016,.013,.008],gold)
        toe = V(foot)+V((-.011,-.027,.008))
        line([ankle,V(ankle).lerp(V(foot),.45),foot,toe],[.009,.008,.005,.001],
             lambda t,f: gold if t<.6 else ink,5)


body = g.build('CommonWasp',cuticle)
smoke = mat('Smoky amber membrane',rough=.29)
smoke.surface_render_method = 'BLENDED'
smoke.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .54


def wing(s):
    w = Geo()
    for hind in [False,True]:
        span = V((s*.43,-.365,.012)) if hind else V((s*.706,-.302,.041))
        chord = V((-s*.37,-.93,-.08)) if not hind else V((-s*.66,-.74,-.05))
        def point(t,v):
            width = (.066 if hind else .099)*sin(pi*t)**.55*(.58+.82*t)
            return span*t+chord*(v*width+.025*sin(pi*t))+Z*(.022*sin(pi*t)*(1-v*v))
        def cell(t,f):
            return point(t,2*f-1),rgb('8e7155' if f==0 else 'd5c49e')
        w.grid(13,5,cell,False,s<0)
        for v in [-.97,-.48,.36]:
            w.line([point(i/10,v)+Z*.002 for i in range(1,10)],
                   [.0035 if v<-.8 else .002]*9,3,rgb('503827'))
        for u,v in [(.29,.48),(.51,.42),(.68,.76)]:
            w.line([point(u,-.48),point(v,.36),point(v+.08,.88)],[.002,.002,.001],3,ink)
    obj = w.build('WingLeft' if s<0 else 'WingRight',smoke)
    obj.location = (s*.109,.165,.113)
    return obj


export('common-wasp',[body,wing(-1),wing(1)],vertex_color='ACTIVE')
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Common wasp.blend'),compress=True)
