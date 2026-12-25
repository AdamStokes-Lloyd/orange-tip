"""Blender 4.5. The Swallowtail's chrysalis in its green form, with a separate hinged lid.

It stands head up with its back towards +X and its belly towards the stem at -X.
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
from orange_forms import Geo, X, Y, Z
from plant_export import export, painted
from downland import keep
from downland_life import spline
from swallowtail_adults import studio, shoot

# Height, belly, back and half breadth, from the tail to the brow.
STATIONS = np.array([
    (-.500,-.012,.012,.012),(-.478,-.034,.018,.030),(-.445,-.044,.034,.040),(-.385,-.064,.074,.070),
    (-.300,-.090,.112,.104),(-.205,-.114,.138,.128),(-.115,-.132,.146,.140),(-.040,-.143,.138,.146),
    (.030,-.150,.120,.146),(.085,-.152,.108,.143),(.130,-.149,.110,.147),(.180,-.138,.138,.151),
    (.232,-.119,.172,.145),(.275,-.099,.146,.130),(.330,-.070,.108,.112),(.385,-.040,.082,.096),
    (.425,-.012,.066,.082),(.452,.012,.052,.056),(.462,.028,.034,.004)])
SEGMENTS = [-.425,-.365,-.300,-.232,-.162,-.092,-.024]
# Where the edge of the folded wings runs, as an angle from the back.
WING_AT = [-.185,-.165,-.12,-.05,.03,.11,.19,.25,.33,.40]
WING = [pi,2.72,2.25,1.78,1.44,1.24,1.16,1.24,1.42,1.60]
CUT = .168
COLUMNS = [0,.10,.26,.46,.70,.94,1.10,1.22,1.36,1.60,1.90,2.20,2.45,2.68,2.92]
W,H,FLAT = 256,384,10


def surface(z, a):
    belly,back,breadth = (float(spline(z,STATIONS[:,0],STATIONS[:,i])) for i in (1,2,3))
    phi = abs((a+pi)%tau-pi)
    middle,deep = (belly+back)/2,(back-belly)/2
    front = min(1,max(0,(z+.10)/.16))*min(1,max(0,(.46-z)/.05))
    wing = float(np.interp(z,WING_AT,WING)) if z > WING_AT[0] else pi+1
    # Folded wings stand a little proud, with a sharp ridge along their front edge.
    r = 1+.030*min(1,max(0,(phi-wing)*7+.5))*(z > -.185)
    r += .115*front*np.exp(-((phi-1.22)/.15)**2)
    # A keel along the back of the thorax, and the belly pinched towards the tongue.
    r += .07*np.exp(-(phi/.17)**2)*np.exp(-((z-.235)/.055)**2)
    r += .045*front*np.exp(-((phi-2.62)/.22)**2)
    # Rings between the segments of the abdomen, with a low knob on either side of the back.
    if phi < wing:
        for s in SEGMENTS:
            r -= .034*np.exp(-((z-s)/.0085)**2)
        for s in (-.332,-.266,-.197,-.127,-.058):
            r += .058*np.exp(-((z-s)/.016)**2-((phi-.46)/.13)**2)
    c,n = cos(a),sin(a)
    # Between an oval and a box, so that light breaks along its corners.
    square = (abs(c)**2.5+abs(n)**2.5)**(-1/2.5)
    r *= .55+.45*square
    return V((middle+deep*c*r,breadth*n*r,z))


def skin():
    rng = np.random.default_rng(417)
    row,col = np.mgrid[:H,:W].astype('f')
    z = -.5+np.clip(row/(H-FLAT-1),0,1)*.962
    a = tau*col/(W-1)
    phi = np.minimum(a,tau-a)
    def cloud(ky, kx):
        k = rng.normal(size=(ky+1,kx))
        k = np.concatenate([k,k[:,:1]],1)
        y,x = row/H*ky,col/(W-1)*kx*.9999
        i,j = y.astype(int),x.astype(int)
        f,g = y-i,x-j
        f,g = f*f*(3-2*f),g*g*(3-2*g)
        return k[i,j]*(1-f)*(1-g)+k[i+1,j]*f*(1-g)+k[i,j+1]*(1-f)*g+k[i+1,j+1]*f*g
    def blend(base, tone, amount):
        return base+(np.array(tone)-base)*np.clip(amount,0,1)[:,:,None]
    wing = np.interp(z,WING_AT,WING)
    folded = np.clip((phi-wing)*16+.5,0,1)*(z > -.185)
    wash = cloud(8,6)
    # Lemon yellow down the back, a cooler green over the folded wings.
    coat = np.ones((H,W,3))*[168,196,74]
    coat = blend(coat,[224,218,96],np.clip(1.15-phi/1.15,0,1)*.80+.10*wash)
    coat = blend(coat,[126,172,78],folded*(.72+.14*wash))
    coat = blend(coat,[150,186,84],np.clip((z-.33)*9,0,.8))
    # Pale edges along the ridges.
    coat = blend(coat,[240,234,158],np.exp(-((phi-1.22)/.050)**2)*np.clip((z+.08)*9,0,1)*.82)
    coat = blend(coat,[232,228,140],np.exp(-(phi/.055)**2)*np.clip((z+.02)*8,0,1)*.6)
    coat = blend(coat,[206,214,120],np.exp(-((phi-wing)/.035)**2)*(z > -.18)*(z < .16)*.6)
    # Veins fan out from the shoulder over the wing, and the legs and tongue lie down the front.
    vx,vy = .20-z,(phi-1.22)*.15
    far,turn = np.hypot(vx,vy),np.arctan2(vy,vx)+.05*np.sin(np.hypot(vx,vy)*14)
    for lane in (.10,.26,.42,.59,.78,1.0):
        coat = blend(coat,[190,206,118],folded*np.exp(-(far*np.sin(turn-lane)/.0030)**2)*np.clip((far-.05)*8,0,1)*.55)
    for line in (2.60,2.80,2.97):
        bent = line+(pi-line)*np.clip((.02-z)/.20,0,1)
        coat = blend(coat,[104,146,66],np.exp(-((phi-bent)*.15/.0030)**2)*(z > -.16)*(z < .34)*.5)
    # Rings, breathing pores and a scatter of dark points.
    rings = np.minimum.reduce([abs(z-s) for s in SEGMENTS])
    coat = blend(coat,[128,150,58],np.exp(-(rings/.0050)**2)*(1-folded)*.75)
    for s in (-.332,-.266,-.197,-.127,-.058):
        coat = blend(coat,[70,52,30],np.clip((.0085-np.hypot(z-s,(phi-1.55)*.13))*240,0,.8)*(1-folded))
        coat = blend(coat,[246,226,120],np.clip((.017-np.hypot(z-s,(phi-.46)*.13))*110,0,.85)*(1-folded))
    coat = blend(coat,[74,66,34],np.clip(cloud(120,74)*1.4-2.55,0,.75))
    # The whole surface is grained like the skin of a toad.
    grain = cloud(176,112)
    coat *= (1+.060*np.clip(grain,-1.6,1.8)+.035*wash)[:,:,None]
    # The last rows hold flat colours: the dry inside, and the silk pad.
    coat[H-FLAT:,:W//3] = [226,220,170]
    coat[H-FLAT:,W//3:] = [238,232,212]
    return coat


def case():
    def flat(k):
        return ((k+.5)/3,1-FLAT/2/H)
    def at(z, a):
        return ((a/tau*(W-1)+.5)/W,((z+.5)/.962*(H-FLAT-1)+.5)/H)
    around = [*COLUMNS,pi,*[tau-a for a in COLUMNS[:0:-1]],tau]
    low = [-.500,-.488,-.470,-.448,-.428,-.418,-.396,-.370,-.358,-.332,-.306,-.293,-.266,-.239,-.226,
           -.197,-.169,-.156,-.127,-.099,-.086,-.058,-.031,-.017,.012,.045,.080,.112,.140,CUT]
    high = [CUT,.190,.208,.222,.236,.250,.270,.295,.325,.355,.385,.410,.430,.446,.456,.461]
    hinge = surface(CUT,0)
    parts = []
    paper = None
    for name,rows,origin in (('SwallowtailCase',low,V((0,0,0))),('CaseLid',high,hinge)):
        lid = name == 'CaseLid'
        g,uv = Geo(),[]
        def shell(t, f):
            z,a = rows[round(t*(len(rows)-1))],around[round(f*(len(around)-1))]
            uv.append(at(z,a))
            return (surface(z,a)-origin,)
        g.grid(len(rows),len(around),shell,False)
        def rim(t, f):
            # A turned lip, so that the open case shows its papery inside.
            uv.append(flat(0))
            p = surface(CUT,tau*f)
            return (p.lerp(V((0,0,CUT)),.16*t)+Z*(.014*t*(1 if lid else -1))-origin,)
        g.grid(2,26,rim,True,lid)
        k = len(g.v)
        if lid:
            # The two points of the head, spread like a pair of ears.
            for s in (-1,1):
                root,tip = V((.028,s*.038,.385)),V((.036,s*.080,.502))
                g.line([(root.lerp(tip,t)-origin)+X*.006*sin(pi*t) for t in (0,.35,.62,.86,1)],
                       [.050,.043,.026,.011,.0008],8)
            # Green like the brow at the root, and pale like the ridges at the tip.
            uv.extend([at(.405,.80+.42*min(1,(i//8%5)/3)) for i in range(len(g.v)-k)])
        else:
            # The pad of silk that holds the tail.
            g.ball(V((-.026,0,-.486)),(.020,.052,.030),Z,10,6)
            uv.extend([flat(1)]*(len(g.v)-k))
        if paper is None:
            obj = painted(name,g,uv,skin(),.46,88)
            paper = obj.data.materials[0]
            paper.name = 'Swallowtail pupa'
        else:
            obj = g.build(name,paper)
            layer = obj.data.uv_layers.new(name='Leaf')
            for loop in obj.data.loops:
                layer.data[loop.index].uv = uv[loop.vertex_index]
        obj.location = origin
        parts.append(obj)
    return parts


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    parts = case()
    export('swallowtail-chrysalis',parts)
    studio()
    bpy.context.scene.render.resolution_x = 600
    shoot('swallowtail-chrysalis',(1.45,-2.0,.45),(.01,0,0),74)
    keep('Swallowtail case')
