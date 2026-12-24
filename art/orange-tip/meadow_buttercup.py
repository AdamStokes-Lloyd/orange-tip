"""Meadow buttercup for the Orange-tip clearing. Run with Blender 4.5."""
import sys
import random
from math import sin, cos, tau, pi, exp
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, basis, rgb, lerp, mat
from plant_export import export, painted

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
forms.coll = bpy.context.scene.collection
rand = random.Random(260526).uniform
plant, petals, uv = Geo(), Geo(), []


def gold():
    """One fan of fine rays shared by all ten petals. Highlights come from the sun."""
    rng = np.random.default_rng(145)
    n = 384
    t, s = np.mgrid[0:n, 0:n].astype('f') / (n-1)
    s = 2*s-1
    fibres = s + .025*np.sin(5*t+7*s) + .004*np.sin(18*t+11*s)
    streak = np.zeros_like(t)
    for i in range(-9, 10):
        d = fibres - i*.104 - rng.uniform(-.03,.03) + rng.uniform(-.05,.05)*t
        stop = rng.uniform(.39,.88)
        streak += (np.exp(-(d/.009)**2) + .23*np.exp(-(d/.028)**2)) * np.clip((stop-t)*3,0,1)
    grain = rng.standard_normal(t.shape)
    light = 4.9*grain + 3*np.sin(104*fibres) + 2*np.sin(210*fibres+13*t)
    light += 3*np.cos(29*s+2*t) - 32*streak + 7*t**8
    warm = np.exp(-((t-.06)/.31)**2)
    return np.stack([248+light-19*warm, 182+light-51*warm, 9+.42*light+9*t],axis=-1)


def stalk(points, start, end, n=6):
    def tint(t,f):
        return lerp(rgb('455325'),rgb('a1b637'),.23+.52*t+.14*cos(tau*f)+.10*cos(3*tau*f))
    plant.line(points, [start+(end-start)*i/(len(points)-1) for i in range(len(points))], n, tint)


def leaf(origin, angle, length, width, rise, divided):
    along = X*cos(angle)+Y*sin(angle)
    across = Z.cross(along)
    # Paired, offset cuts break the margins of each basal division.
    outline = [ .06,.36,.77,.41,.95,.56,.91,.46,.64,.38,.035 ] if divided else [ .12,.88,1,.64,.025 ]
    def blade(t,f):
        j = round(t*(len(outline)-1))
        s = 2*f-1
        r = width*outline[j]*s*(1+.11*sin(6*angle+j+s))
        p = origin + along*(length*t + abs(r)*(.76+.14*s)) + across*r
        p += Z*(rise*t + length*.048*sin(pi*t) + abs(r)*(.28+.22*sin(7*t+angle)+.15*s))
        c = lerp(rgb('153d14'),rgb('5c9724'),.18+.5*t+.17*s+.12*sin(j+angle))
        return p, lerp(c,rgb('8ca73a'),.22*(1-abs(s)))
    plant.grid(len(outline),3,blade,False,True)


def calyx(base, axis, size, closed):
    u,v = basis(axis)
    for i in range(5):
        a = tau*i/5
        d = u*cos(a)+v*sin(a)
        side = axis.cross(d)
        def sepal(t,f):
            s = f*2-1
            r = .02+.079*sin(t*pi*.82)**.8 if closed else .02+.155*t
            h = .197*t if closed else .057*t+.008*sin(pi*t)
            width = (.018+.055*sin(pi*t)**.86)*(1-.75*t**5)
            p = base+size*(d*(r-(.028 if closed else .012)*s*s)+side*width*s+axis*h)
            return p, lerp(rgb('496123'),rgb('c2c750'),.09+.53*t+.24*(1-abs(s)))
        plant.grid(6,5,sepal,False)


def bloom(base, axis, size, cupped):
    axis = axis.normalized()
    u,v = basis(axis)
    plant.ball(base-axis*(.026*size),(.052*size,.052*size,.043*size),axis,8,5,rgb('88902c'))
    calyx(base-axis*(.053*size),axis,size,False)
    for i in range(5):
        a = tau*i/5+rand(-.036,.036)
        length = rand(.416,.457)
        rise = rand(.238,.294) if cupped else rand(.112,.157)
        twist, notch = rand(-.04,.04), rand(-.33,.33)
        def petal(t,f):
            s = 2*f-1
            # A narrow claw opens into a broad fan with a softened, uneven lip.
            angle = a+s*(.56+.114*sin(pi*t)) + .044*sin(t*2.6+i)
            rim = .205*s**4+.032*exp(-((s-notch)/.135)**2)+.011*sin(9*s+2*i)
            r = .036+length*t*(1-rim)
            if cupped:
                r *= 1-.15*t*t
            z = rise*(.42*t+.58*t*t)*(1-.64*rim)+.029*s*s*t + twist*t*s
            z += (.004*sin(14*s+i+2*t)+.009*cos(6*s-4*t+i))*t + .008*sin(3*t+i)*t
            p = base + size*((u*cos(angle)+v*sin(angle))*r + axis*z)
            uv.append((.035+.93*(1-f if i%2 else f),.015+.97*t))
            return (p,)
        petals.grid(11 if cupped else 14,15,petal,False,True)

    def point(d,h):
        return base + size*(d+axis*h)
    plant.ball(point(V(),.038),(.073*size,.073*size,.057*size),axis,10,6,rgb('b37e08'))
    # Small raised carpels spiral over a common dome.
    count = 10 if cupped else 17
    for i in range(count):
        a = i*2.4
        r = (i/count)**.5
        d = (u*cos(a)+v*sin(a))*r
        plant.ball(point(d*.064,.10-.038*r*r),(.019*size,.018*size,.029*size),
                   (axis+d).normalized(),5,4,lerp(rgb('94a521'),rgb('dfce25'),rand(.1,.94)))
    # Filaments arc outwards in two ranks. Keep the anthers separate in silhouette.
    for rank,count in enumerate((12,17) if not cupped else (8,11)):
        for i in range(count):
            a = tau*(i+rand(-.18,.18))/count+.38*rank
            d = u*cos(a)+v*sin(a)
            r = rand(.089,.122)+rank*.042
            h = rand(.097,.137)-rank*.02
            tip = point(d*r,h)
            plant.line([point(d*.055,.018),point(d*(r*.83),h*.56),tip],
                       [size*.008,size*.005,size*.004],3,rgb('ffc521'))
            plant.ball(tip,(size*.012,size*.011,size*.025),(axis+d*(.38+rank*.8)).normalized(),
                       4,4,lerp(rgb('fda004'),rgb('ffd225'),rand(.12,.96)))


# Keep the central stem within the solid footprint and the pollen at flight height.
fork = V((-.027,.022,.63))
head = Z*1.329
stalk([Z*-.018,V((.03,.018,.29)),fork,V((-.047,.011,.92)),V((.012,.012,1.19)),head],.044,.022,8)
side = V((.501,-.19,.976))
stalk([fork,V((.112,-.045,.724)),V((.314,-.095,.791)),V((.433,-.138,.876)),side],.025,.018)
bloom(head,V((-.105,-.192,1)),1,False)
bloom(side,V((.46,-.51,.93)),.78,True)

for foot, elbow, tip, size in [
    (fork,(-.226,-.097,.86),(-.373,-.297,1.034),.84),
    (V((-.047,.011,.92)),(-.239,.18,1.04),(-.415,.264,1.192),.58),
]:
    end = V(tip)
    axis = (end-V(elbow)).normalized()
    stalk([foot,foot.lerp(V(elbow),.6)-Z*.025,V(elbow),end],.021,.013)
    calyx(end,axis,size,True)
    u,v = basis(axis)
    def folded(t,f):
        a = f*tau
        radius = (.003+.075*sin(pi*t)**.58)*(.96+.045*cos(5*a+3*t))
        p = end+size*(axis*(.012+.219*t)+(u*cos(a)+v*sin(a))*radius)
        c = lerp(rgb('759630'),rgb('ffcc09' if size>.7 else 'b5c52a'),t*1.4)
        return p, c*(.9+.1*cos(5*a+3*t))
    plant.grid(8,15,folded)

for i in range(5):
    a = i*tau/5+.35
    root = (X*cos(a)+Y*sin(a))*rand(.15,.26) + Z*.036
    stalk([Z*.007,root],.015,.009,4)
    for k in range(-2,3):
        leaf(root,a+k*.72,rand(.26,.395)*(1-.15*abs(k)),.065,rand(-.024,.031),True)
for i in range(4):
    leaf(fork,i*tau/4-.84,rand(.18,.29),.039,rand(.11,.19),False)

green = plant.build('MeadowButtercup',mat('Meadow greens and pollen',rough=.59))
yellow = painted('ButtercupPetals',petals,uv,gold(),.29)
export('meadow-buttercup',[green,yellow])

bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_location = (0,0,.75)
        view.region_3d.view_distance = 3.35
        view.region_3d.view_rotation = V((.26,1,-.54)).to_track_quat('-Z','Y')
        view.overlay.show_overlays = False
        view.shading.type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Meadow buttercup.blend'),compress=True)
