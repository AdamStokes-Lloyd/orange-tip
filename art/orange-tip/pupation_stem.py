"""Blender 4.5. Last year's bramble cane with a broken pith and curled leaves."""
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

from random import Random
rand = Random(736).uniform
g = Geo()
bark = mat('Chestnut, flax and old copper', rough=.82)
n = 40
grain = [rand(.47, 1.23) for _ in range(n)]
levels = [(-.04,0,.162),(.24,0,.162),(.61,0,.162),(.99,0,.162),
          (1.26,0,.162),(1.54,0,.162),(1.75,.014,.144),(2,.027,.128),
          (2.29,-.012,.111),(2.58,-.061,.095),(2.64,-.067,.092)]
splinters = [rand(-.035,.08) for _ in range(n)]


def cane(t, f):
    i, j = round(t*(len(levels)-1)), round(f*n)
    h, x, r = levels[i]
    a = tau*f+.018*sin(4*h+f*tau)
    r += .0014*sin(9*a+2*h)
    p = X*x+Z*(h+splinters[j]*(i == 10)) + r*(X*cos(a)+Y*sin(a))
    c = lerp(rgb('79513e'),rgb('c59967'),.48+.28*sin(5*a+h)+rand(-.19,.19))
    return p, c*grain[j]*min(1,.48+h)


g.grid(len(levels),n,cane)
# Pale sapwood around a recessed, dark core.
def end(t,f):
    p = cane(1,f)[0]
    return p.lerp(V((-.067,0,2.57)),[0,.18,.39,1][round(3*t)]), rgb(
        ['b48856','ffdf99','92603b','452d24'][round(3*t)])


g.grid(4,n,end)
for sign in [-1,1]:
    pts = [(-.08,0,1.22),(-.22,0,1.52),(-.47,.025,1.81),(-.66,.04,1.91)] if sign < 0 else [
        (.06,0,1.91),(.22,-.025,2.06),(.32,-.036,2.28),(.37,-.06,2.31)]
    g.line(pts,[.064,.047,.029,.003],10,lambda t,f: rgb('a37349')*(.72+.32*cos(4*tau*f)))
# Fine vertical fissures, feathered to a point at both ends.
for i in range(62):
    a, h, length = rand(0,tau),rand(.03,1.48),rand(.035,.23)
    def split(t,f):
        d = a+.045*t+.025*sin(pi*t)*(2*f-1)
        return V((.164*cos(d),.164*sin(d),h+t*length)), rgb('58392f' if i%4 else 'e6bd89')
    g.grid(4,2,split,False,True)


def leaf(start, direction, width, colour):
    cross = Z.cross(direction).normalized()
    def blade(t,f):
        v = f*2-1
        w = width*sin(pi*t)**.78*(1-.16*(round(t*12)%2))
        p = start+t*direction+cross*w*v+Z*(.084*sin(pi*t)+w*(.34*abs(v)+v*(t-.3)))
        return p, lerp(rgb(colour),rgb('ebbb64'),.72 if v == 0 else .16+.29*t)*rand(.7,1.06)
    g.grid(13,5,blade,False)


leaf(V((-.46,.025,1.8)),V((-.52,-.17,-.18)),.156,'a45a26')
leaf(V((-.5,.028,1.82)),V((-.14,.45,-.11)),.135,'b27e2b')
leaf(V((.30,-.035,2.24)),V((.26,-.23,-.19)),.096,'905024')
obj = g.build('PupationCane',bark)
export('pupation-stem',[obj],vertex_color='ACTIVE')
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Pupation stem.blend'),compress=True)
