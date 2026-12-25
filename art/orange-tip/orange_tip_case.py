"""Blender 4.5. Girdled Orange-tip pupa, with a separate hinged head."""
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


shell = mat('Celadon and straw', rough=.62)
# Height, offset from centre, half depth, half breadth, shading.
rings = [(-.45,-.012,.006,.013,.41),(-.434,-.006,.016,.025,.6),
         (-.407,.004,.022,.029,.7),(-.38,.011,.029,.033,.84)]
for i in range(6):
    h = -.368+i*.043
    r = .032+.007*i
    rings.extend([(h,.014,r,r,.62),(h+.006,.014,r+.003,r+.004,.98),
                  (h+.035,.014,r+.005,r+.005,.86)])
rings.extend([(-.099,.012,.073,.076,.89),(-.042,.009,.083,.082,.96),
              (.027,.005,.09,.086,1),(.083,.004,.093,.087,1),
              (.114,.003,.094,.085,.92),(.145,.006,.099,.082,.96),
              (.18,.016,.098,.077,1),(.22,.004,.078,.071,.94),
              (.26,-.009,.062,.06,1),(.33,-.015,.046,.046,.98),
              (.4,-.012,.028,.03,.93),(.461,.002,.011,.012,.8),
              (.49,.015,.001,.001,.52)])
hinge = V((.097,0,.114))


def surface(row, a):
    h,x,r,w,shade = row
    ridge = max(0,cos(a))**18
    return V((x+r*(cos(a)+.08*ridge),w*sin(a),h))


def part(name, rows, origin):
    g = Geo()
    def panel(t,f):
        i = round(t*(len(rows)-1))
        row = rows[i]
        j = round(f*24)
        # Paired straw lines at the wing margins and a raised dorsal keel.
        colour = 'ffedaf' if j in (5,19) else 'e4e7c1' if j == 0 else (
            '829874' if j in (1,23,6,18) else 'c0cc9e')
        return surface(row,tau*f)-origin,rgb(colour)*row[4]*(.85+.15*cos(tau*f))
    g.grid(len(rows),24,panel)
    # A turned lip darkens the opening as the cap swings aside.
    def rim(t,f):
        row = rings[26]
        p = surface(row,tau*f)
        return p.lerp(V((.003,0,.114)),t*.16)-origin,rgb('bca779')*(1-.65*t)
    g.grid(2,24,rim,True,name=='CaseLid')
    if name == 'ThornCase':
        g.ball(V((-.012,0,-.437)),(.011,.037,.025),Z,10,5,rgb('dacaa2'))
        for side in [-1,1]:
            for row in rings[5:22:3]:
                p = surface(row,side*1.04)
                g.ball(p,(.003,.003,.005),Z,6,4,rgb('53442e'))
            for a in [1.87,2.18,2.51]:
                pts = [surface(row,side*(a+.36*(1-i/5))) for i,row in enumerate(rings[21:27])]
                g.line(pts,[.0005,.001,.0016,.0016,.001,.0005],4,rgb('f4edc3'))
    obj = g.build(name,shell)
    obj.location = origin
    return obj


case = part('ThornCase',rings[:27],V((0,0,0)))
lid = part('CaseLid',rings[26:],hinge)
export('orange-tip-case',[case,lid],vertex_color='ACTIVE')
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Orange-tip case.blend'),compress=True)
