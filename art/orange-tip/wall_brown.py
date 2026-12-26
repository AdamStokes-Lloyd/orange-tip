"""Blender 4.5 | Wall Brown, Lasiommata megera. Both sexes, both surfaces."""
import sys
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import mat, rgb, Geo
from plant_export import models
from adult_orange_tips import wings, pose, tongue, body


def outline(fore):
    # High rounded apex, oblique termen, hollow at the tornus of the hindwing.
    knots = [
        ((0,.047),(.285,.464),(.758,.661),(.906,.638)),
        ((.906,.638),(1.056,.615),(1.009,.330),(.873,.131)),
        ((.873,.131),(.813,.036),(.737,-.045),(.664,-.038)),
        ((.664,-.038),(.437,-.01),(.24,-.006),(0,-.063)),
    ] if fore else [
        ((0,.022),(.215,.075),(.589,.123),(.706,-.032)),
        ((.706,-.032),(.807,-.157),(.772,-.425),(.588,-.566)),
        ((.588,-.566),(.411,-.696),(.232,-.636),(.141,-.481)),
        ((.141,-.481),(.069,-.339),(.041,-.169),(0,-.086)),
    ]
    pts = []
    for a,b,c,d in np.array(knots):
        for t in np.arange(16)/16:
            pts.append((1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d)
    return pts


def atlas(male):
    n = 448
    rng = np.random.default_rng(109)
    img = np.empty((2*n,2*n,3),dtype='f')
    v,u = np.mgrid[:n,:n].astype('f')/(n-1)
    x = u*1.1-.04

    def fade(t):
        return np.clip(t,0,1)

    def noise(k):
        g = rng.standard_normal((k+2,k+2)).astype('f')
        i,j = (u*k).astype(int),(v*k).astype(int)
        a,b = u*k-i,v*k-j
        return (g[j,i]*(1-a)+g[j,i+1]*a)*(1-b)+(g[j+1,i]*(1-a)+g[j+1,i+1]*a)*b

    def stroke(p,q):
        dx,dy = q[0]-p[0],q[1]-p[1]
        t = fade(((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy))
        return np.hypot(x-p[0]-t*dx,y-p[1]-t*dy)

    def wash(tone,alpha):
        colour[:] += (np.array(tone)-colour)*fade(alpha)[...,None]

    def eye(a,b,r,ring=False):
        d = np.hypot((x-a)*1.03,y-b)+.0028*grain+.0016*speck
        def disk(size,tone):
            wash(tone,(r*size-d)*370+.5)
        if ring:
            disk(1.88,ink)
            disk(1.68,(218,182,118))
            disk(1.29,(115,81,55))
            disk(1.16,(246,207,131))
        disk(1,(23,16,20))
        disk(.206 if r>.04 else .295,(255,251,231))

    ink = (53,32,29)
    for fore in (False,True):
        y = v*.87-(.13 if fore else .71)
        edge = outline(fore)
        # Leave unused texels plain, keeping bleed past the edge for mipmaps.
        inside = np.zeros_like(x,dtype=bool)
        for (a,b),(c,d) in zip(edge,edge[1:]+edge[:1]):
            if b != d:
                inside ^= ((y>b)!=(y>d)) & (x < a+(y-b)*(c-a)/(d-b))
        outer = np.minimum.reduce([stroke(edge[j],edge[j+1]) for j in range(15,49)])
        rim = np.minimum.reduce([stroke(p,q) for p,q in zip(edge,edge[1:])])
        root = np.hypot(x,y)
        grain,speck,cloud = noise(485),noise(159),noise(25)
        fuzz = grain*.004+speck*.005+cloud*.006
        grainline = np.sin(x*580-y*910+cloud*3)
        # Veins fork around the discal cell, enclosing the row of orange lights.
        high,mid,low = [(.56,.395),(.596,.284),(.49,.188)] if fore else [
            (.361,-.081),(.391,-.194),(.28,-.293)]
        veins = np.minimum.reduce([stroke((0,.027),high),stroke(high,mid),
                                   stroke(mid,low),stroke((0,-.042),low)])
        for a,j in zip([high]*3+[mid]*2+[low]*3+[(.18,-.014 if fore else -.19)]*2,
                       [11,15,19,24,28,32,36,41,45,49] if fore else range(14,54,4)):
            veins = np.minimum(veins,stroke(a,edge[j]))
        rib = np.exp(-(veins/.0035)**2)
        for under in (False,True):
            colour = np.empty_like(img[:n,:n])
            colour[:] = (248,164,54) if male else (255,183,77)
            wash((193,78,10),.29+.19*noise(7)+.14*cloud)
            shadow = (61,40,32) if not under else (97,76,60)
            if fore:
                wash((254,181,57),.43 if under else .08)
                wash(shadow,(.36-root+fuzz)*9)
                # Three uneven black bars across the leading edge only.
                cell = y-.57*x+.054+fuzz
                for a in (.235,.347,.452):
                    h = x+.41*y*y-a+fuzz+.009*np.sin(72*y+23*a)
                    wash(ink,(.021-abs(h))*170*fade(cell*95))
                line = x+.32*y-.713+.021*np.sin(27*y)+.01*np.sin(59*y)+fuzz
                wash(ink,(.023-abs(line))*154)
                # Male scent scales form a heavy oblique brush below the bars.
                brand = stroke((.31,.058),(.564,.256))
                width = .069 if male and not under else .014
                wash(ink,(width-brand+fuzz+.009*cloud)*88)
                wash(shadow,(.099-outer+fuzz+.042*fade(.58-y))*78)
                wash(shadow,(.031-rim+fuzz)*100)
                wash((243,149,41),(.153-np.hypot(x-.797,y-.411)+fuzz)*78)
                wash((49,26,21),np.exp(-(veins/.007)**2)*.8)
                if under:
                    wash((172,151,123),fade((x+.55*y-1.06+fuzz)*13)+fade((.063-outer)*50))
                eye(.787,.413,.083,under)
                eye(.86,.488,.012,under)
            else:
                # Scalloped, concentric lines on a field of finely broken grey.
                angle = np.arctan2(-y-.126,x-.188)
                billow = .015*np.cos(angle*23)+.008*np.cos(angle*47+1.2)
                band = outer+billow+fuzz
                if under:
                    colour[:] = (168,150,129)
                    wash((93,78,66),.35+.37*noise(9)+.29*cloud)
                    wash((232,214,184),.29+.28*noise(13)+.12*speck)
                    for c,w in [(.044,.005),(.086,.008),(.227,.009),(.348,.007)]:
                        wash((231,212,179),(.017-abs(band-c+.012))*56)
                        wash((68,53,46),(w+.007-abs(band-c))*85)
                    wash(shadow,(.41-root+fuzz)*4)
                else:
                    wash((100,54,25),(band-.257)*68)
                    wash(ink,(.024-abs(band-.264))*72)
                    wash((190,95,31),(.044-abs(band-.331))*28)
                    wash(shadow,(.44-root+fuzz)*7)
                    wash(ink,(.068-band)*66)
                    wash(shadow,(.066-outer+fuzz)*76)
                wash(ink,rib*(.36 if under else .71))
                # Follow the edge from costa to anal angle. Only four dorsal eyes.
                for j,r in enumerate([.021,.026,.027,.033,.036,.024,.017]):
                    idx = (18 if under else 19)+4*j
                    inset = .306 if under else .37
                    a,b = edge[idx]*(1-inset)+np.array([.332,-.182])*inset
                    if under:
                        eye(a,b,r*.78,True)
                    elif 2<=j<=5:
                        wash((239,144,39),(.062-np.hypot(x-a,y-b)+fuzz)*76)
                        eye(a,b,r*1.28)
            wash(ink,rib*.17)
            wash((46,33,29),(.026-rim+.002*grainline)*192)
            check = .71+.27*np.cos((x-1.3*y)*48)
            wash((238,196,137),(.014-rim+.004*grainline)*180*check)
            colour += ((grain*17+speck*10)*(1.55 if under else 1)+grainline*3)[...,None]
            colour[(~inside)&(rim>.024)] = (97,72,50)
            row,col = int(under)*n,int(fore)*n
            img[row:row+n,col:col+n] = colour
    return img


def legs(pigment):
    def stance(landed):
        g = Geo()
        for s in (-1,1):
            # The first pair are little folded brushes beneath the collar.
            g.line([(s*.035,.074,-.036),(s*.046,.144,-.059),(s*.04,.097,-.072)],
                   [.007,.012,.004],6,rgb('a78d6b'))
            for i in (0,1):
                hip = V((s*.034,.063-.116*i,-.041))
                knee = V((s*.09,.151-.238*i,-.024))
                ankle = V((s*.14,.224-.399*i,-.144))
                foot = ankle+V((s*.021,.055-.126*i,-.016))
                if not landed:
                    knee.y -= .049
                    ankle = V((s*.069,-.039-.166*i,-.083))
                    foot = ankle+V((0,-.09,.003))
                g.line([hip,knee,ankle,foot,foot+V((-s*.01,-.006,-.006))],
                       [.01,.008,.005,.003,.001],6,
                       lambda t,l: rgb('ad9068') if t<.7 and l<.4 else rgb('35221b'))
        return g
    obj = stance(False).build('Legs',pigment)
    pose(obj,'Perch',stance(True).v)
    return obj


if __name__ == '__main__':
    for male in (True,False):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        forms.coll = bpy.context.scene.collection
        pigment = mat('Walnut fur',rough=.7)
        thorax = body(male,pigment,['1d1514','463329','765336','926b42'],'392419','b77f49',spotted=False)
        thorax.name = 'WallBrown'
        # A darker thorax between lighter fans of fine hairs.
        thorax.data.name = thorax.name
        for c in thorax.data.color_attributes['Pigment'].data:
            r,g,b,_ = c.color
            if r > .22:
                c.color = (r*.74,g*.76,b*.8,1)
        parts = [thorax,legs(pigment),tongue(pigment),*wings(male,atlas,outline,'Wall Brown scales',rings=3)]
        for part in parts:
            part['firstLight'] = True
        sex = 'male' if male else 'female'
        bpy.ops.export_scene.gltf(filepath=str(models/('wall-brown-'+sex+'.glb')),
            export_animations=False,export_extras=True,export_vertex_color='ACTIVE')
        bpy.ops.object.select_all(action='DESELECT')
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.overlay.show_overlays = False
                view.shading.type = 'MATERIAL'
                view.region_3d.view_distance = 2.45
                view.region_3d.view_rotation = V((0,.39,-1)).to_track_quat('-Z','Y')
        bpy.ops.wm.save_as_mainfile(filepath=str(here/('Wall Brown '+sex+'.blend')),compress=True)
