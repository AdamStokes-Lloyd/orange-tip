"""Blender 4.5. Wall Brown chrysalis and the birds above the cliff."""
from pathlib import Path
from math import sin, cos, pi, tau, exp
import sys

import bpy
import numpy as np
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from orange_forms import Geo, X, Y, Z, mat, rgb
from plant_export import painted
from coast_plants import build, study


# Height, belly, back, half-width. The blunt head is at the bottom.
PROFILE = np.array([
    (-.36, -.018, -.015, .002), (-.352, -.058, .031, .05),
    (-.331, -.089, .068, .084), (-.29, -.117, .084, .111),
    (-.234, -.133, .102, .138), (-.19, -.143, .142, .148),
    (-.16, -.146, .148, .15), (-.117, -.148, .116, .148),
    (-.068, -.146, .113, .14), (.016, -.14, .134, .14),
    (.097, -.124, .127, .127), (.184, -.101, .11, .102),
    (.247, -.069, .078, .071), (.302, -.032, .043, .035),
    (.327, -.013, .016, .016), (.354, -.016, .012, .013),
    (.36, -.004, .002, .003)])
RINGS = [.003, .06, .116, .169, .217, .259, .295]
MARKS = [(a+b)/2 for a, b in zip(RINGS, RINGS[1:])]
HEIGHTS = [-.29, -.21, -.163, -.11, -.042, .02, .067, .097]
EDGE = [1.78, 1.25, 1.05, 1.12, 1.31, 1.70, 2.28, pi]


def shell(z, a):
    belly, back, breadth = [np.interp(z, PROFILE[:, 0], col) for col in PROFILE.T[1:]]
    phi = min(a, tau-a)
    edge = np.interp(z, HEIGHTS, EDGE)
    r = 1
    if z > -.29 and z < .097:
        r += .065*exp(-((phi-edge)/.16)**2)
    if phi < edge:
        for seam in RINGS:
            r -= .047*exp(-((z-seam)/.006)**2)
        for h in MARKS:
            r += .096*exp(-((z-h)/.012)**2-((phi-.52)/.13)**2)
    r += .075*exp(-(phi/.2)**2-((z+.17)/.045)**2)
    return V(((back+belly)/2+(back-belly)*.5*cos(a)*r, breadth*sin(a)*r, z))


def pigment():
    # One painted half wraps both sides. The markings follow the sculpted relief.
    rng = np.random.default_rng(209)
    row, col = np.mgrid[:512, :384]
    z, a = (row/495-.5)*.72, col/383*pi
    field = rng.normal(0, 1, a.shape)
    vein = np.interp(z, HEIGHTS, EDGE)
    wing = (a > vein) & (z > -.29) & (z < .097)
    surface = np.zeros((*a.shape, 3))+[125, 180, 74]

    def paint(tone, amount):
        surface[:] += (tone-surface)*np.clip(amount, 0, 1)[:, :, None]

    def stroke(distance, width):
        return np.exp(-(distance/width)**2)

    paint([182, 203, 83], .55*stroke(a, .78)+.17*np.sin(27*z+3*a))
    paint([82, 157, 80], wing*.85)
    paint([87, 141, 57], stroke(a, .052)*.48)
    for h in RINGS:
        paint([74, 119, 49], stroke(z-h, .0045)*~wing*.77)
        paint([205, 222, 121], stroke(z-h-.006, .003)*~wing*.63)
    for h in MARKS:
        dot = np.hypot((a-.52)*.103, z-h)
        paint([75, 119, 39], stroke(dot, .014))
        paint([255, 253, 203], stroke(dot, .008)*1.62)
        pore = np.hypot((a-1.48)*.104, (z-h)*.7)
        paint([223, 223, 132], stroke(pore, .006)*~wing)
        paint([78, 70, 40], stroke(pore, .0026)*~wing)
    # Subtle ribs radiate across the folded wing from the shoulder.
    t = (z+.188)/.285
    for i in range(7):
        arc = 1.19+.045*i+t*(.7+.24*i)+.085*np.sin(4*t+i*.35)
        paint([176, 206, 107], stroke(a-arc, .021)*wing*np.clip(t*7, 0, 1)*.56)
    for angle in (2.56, 2.78, 3.01):
        line = angle+.26*np.sin(9*(z+.24))
        paint([68, 119, 62], stroke(a-line, .023)*(z > -.32)*(z < .062)*.85)
    length = np.clip((z+.295)*20, 0, 1)*np.clip((.098-z)*48, 0, 1)
    paint([74, 115, 59], stroke(a-vein-.052, .042)*length)
    paint([249, 237, 142], stroke(a-vein, .045)*length*1.35)
    paint([223, 225, 115], stroke(a, .043)*stroke(z+.175, .076))
    for h, angle in [(-.16, .78), (-.218, 1.17), (-.3, 1.54)]:
        paint([255, 250, 186], stroke(np.hypot(.13*(a-angle), z-h), .0075)*1.45)
    paint([78, 67, 47], np.clip((z-.305)*38, 0, 1))
    surface *= (1+.034*field+.025*np.sin(a*9+z*41))[:, :, None]
    paint([71, 96, 49], (field > 2.87)*.85)
    surface[496:] = [220, 217, 157]
    return surface


def wall_case():
    n = 24
    angles = [i*pi/12 for i in range(13)]
    angles[2] = .52
    angles += [tau-a for a in angles[11:0:-1]]
    hinge = shell(-.135, 0)
    parts = []
    top = [-.112, -.088, -.06, -.032, -.012]
    for h, mid in zip(RINGS, MARKS):
        top.extend([h, h+.009, mid, 2*mid-h-.009])
    top += [.295, .308, .327, .347, .354, .36]
    bottom = [-.36, -.352, -.341, -.331, -.31, -.29, -.266, -.234, -.207, -.19, -.17, -.15]
    for name, rows, origin in [('WallBrownCase', [None]+top, V()), ('CaseLid', bottom+[None], hinge)]:
        g, uv = Geo(), []
        lid = name == 'CaseLid'

        def point(t, f):
            a = angles[round(f*n)]
            h = rows[round(t*(len(rows)-1))]
            # Part on a slant from the dorsal hinge down to the breast.
            cut = -.135-.037*(1-cos(a))
            if h is None:
                z = cut
            elif lid:
                z = -.36+(h+.36)*(cut+.36)/.225
            else:
                z = h+(cut+.135)*max(0, -h/.135)
            uv.append(((.5+min(a, tau-a)*383/pi)/384, (.5+(z/.72+.5)*495)/512))
            return (shell(z, a)-origin,)

        g.grid(len(rows), n, point)

        def rim(t, f):
            a = angles[round(f*n)]
            p = shell(-.135-.037*(1-cos(a)), a)
            uv.append((.5, .985))
            return (p.lerp(Z*p.z, .1*t)+Z*t*(-.012 if lid else .012)-origin,)

        g.grid(2, n, rim, flip=not lid)
        k = 0 if lid else n*(len(rows)-1)
        g.f.append(tuple(range(k, k+n))[::-1 if lid else 1])
        if not lid:
            obj = painted(name, g, uv, pigment(), .53, 94)
        else:
            obj = g.build(name, parts[0].data.materials[0])
            layer = obj.data.uv_layers.new(name='Case')
            for loop in obj.data.loops:
                layer.data[loop.index].uv = uv[loop.vertex_index]
        obj.location = origin
        parts.append(obj)

    def opened(look):
        parts[1].rotation_euler.y = -.92
        look((1, -4, -.6))
        bpy.context.scene.camera.data.ortho_scale = 1.04
        bpy.context.scene.camera.location += X*.09-Z*.045
        bpy.context.scene.render.filepath = '//coast/wall-brown-open.jpg'
        bpy.ops.render.render(write_still=True)

    study('wall-brown-chrysalis', 'Wall Brown chrysalis', parts, (0, 0, 0), .89,
          eye=(2.4, -4, .64), extra=opened)


def stonechat():
    ink, soot, black, brown, buff, white, rust, chest = map(rgb, [
        '101018', '29272c', '050508', '503b31', 'a4825d', 'fff8e4', 'bf4a17', 'ed772d'])
    plumage = mat('Summer plumage', rough=.72)
    g = Geo()
    # Sections run forwards from rump to bill. The throat is tucked in flight.
    profile = [
        (-.93, .058, .06, .04), (-.76, .052, .185, .112), (-.61, .052, .242, .19),
        (-.46, .027, .297, .255), (-.25, -.006, .37, .335), (0, -.013, .403, .393),
        (.21, -.018, .411, .411), (.37, -.018, .398, .408), (.49, -.002, .362, .367),
        (.54, .018, .342, .327), (.63, .054, .317, .299), (.674, .076, .31, .288),
        (.737, .098, .313, .309), (.846, .116, .316, .315), (.95, .12, .287, .292),
        (1.04, .122, .242, .244), (1.11, .113, .163, .153), (1.16, .102, .08, .069),
        (1.177, .104, .016, .021)]
    n = 20

    def body(t, f):
        i, j = round(t*(len(profile)-1)), round(f*n)
        y, centre, width, depth = profile[i]
        a = tau*f
        d = cos(a)
        band = min(j, n-j)
        if i >= 11:
            c = ink.lerp(soot, max(0, d)*.6)
        elif i >= 9 and 2 <= band <= 6:
            c = white
        elif i >= 9 and band > 6:
            c = ink if i == 10 else rust
        elif band < 5:
            c = brown.lerp(buff, .74 if (j+i//3)%3 == 1 else .015)
            if i == 1 or (i == 2 and band <= 2):
                c = white*.87
            elif i == 0 or i >= 9:
                c = soot
        elif i < 5:
            c = rgb('e4caa3').lerp(white, -d*.7)
        else:
            c = rust.lerp(chest, .38-.56*d)
            if i == 5:
                c = c.lerp(rgb('ebc891'), .48)
        return V((width*sin(a), y, centre+depth*d)), c

    g.grid(len(profile), n, body)
    # Pointed bill, dark eyes with a warm iris and a catchlight.
    g.line([Y*1.10+Z*.103, Y*1.205+Z*.092, Y*1.415+Z*.067],
           [.082, .066, .004], 8, lambda t, f: ink.lerp(rgb('524d48'), max(0, sin(tau*f))*.65))
    for sign in (-1, 1):
        eye = X*sign*.247+Y*.992+Z*.169
        normal = (X*sign+Y*.58+Z*.19).normalized()
        g.ball(eye, (.052, .052, .028), normal, 8, 4, rgb('754a2b'))
        g.ball(eye+normal*.013, (.046, .046, .029), normal, 8, 4, black)
        g.ball(eye+normal*.038+Z*.016, .009, normal, 4, 3, white)
        # Tucked legs and toes.
        ankle = X*sign*.135-Y*.49-Z*.201
        g.line([X*sign*.153-Y*.18-Z*.249, ankle, ankle-Y*.19+Z*.048],
               [.04, .024, .014], 5, soot)
        for j in (-1, 1):
            g.line([ankle-Y*.14+Z*.033, ankle-Y*.26+X*.044*j+Z*.061],
                   [.014, .003], 3, soot)

    def feather(geo, base, tip, across, shade, edge):
        # Raised shaft, asymmetric vanes, a narrow sunlit fringe and a round tip.
        k = len(geo.v)
        for t, w in [(0, .63), (.71, 1), (.96, .76)]:
            p = base.lerp(tip, t)
            geo.pt(p-across*w, shade*.72)
            geo.pt(p+Z*.019, shade.lerp(edge, .19))
            geo.pt(p+across*w, edge)
        geo.pt(tip, edge.lerp(shade, .55))
        for j in (0, 1, 3, 4):
            geo.f.append((k+j, k+j+1, k+j+4, k+j+3))
        geo.f.extend([(k+6, k+7, k+9), (k+7, k+8, k+9)])

    for i in range(-4, 5):
        t = i/4
        feather(g, X*t*.102-Y*.67+Z*.05, X*t*.267-Y*(1.59-.104*t*t)+Z*(.08-.034*t*t),
                X*.049, soot, brown.lerp(buff, .34))
    parts = [g.build('Body', plumage)]

    def cover(geo, rows, sign, white_patch):
        # Chord from the leading edge to the tips of the coverts.
        def sample(t, f):
            i = round(t*(len(rows)-1))
            x, front, aft = rows[i]
            z = .079*sin(pi*f)-.022*f
            c = brown.lerp(soot, .6) if f < .26 else brown
            if white_patch and 2 <= i <= 4 and .5 <= f <= .75:
                c = white
            if f == 1:
                c = buff*.67
            elif c != white and i%2:
                c = c.lerp(buff, .23*f)
            return V((sign*x, front*(1-f)+aft*f, z)), c
        geo.grid(len(rows), 5, sample, False, sign < 0)

    for sign, hand in [(-1, 'Left'), (1, 'Right')]:
        inner, outer = Geo(), Geo()
        cover(inner, [(-.112, .25, -.32), (.105, .32, -.38), (.17, .34, -.4),
                      (.32, .38, -.4), (.49, .408, -.38), (.55, .42, -.38),
                      (.67, .428, -.36), (.82, .44, -.35), (.97, .436, -.32),
                      (1.09, .44, -.32), (1.21, .426, -.31), (1.32, .33, -.3)], sign, True)
        for j in range(9):
            t = j/8
            root = X*sign*(.01+t*1.17)+Y*.09
            tip = X*sign*(.015+1.35*t)-Y*(.54+.097*sin(pi*t)) - Z*(.024+.025*t)
            feather(inner, root, tip, X*sign*.114, brown*.72, buff*.8)
        for j in range(8):
            t = j/7
            root = X*sign*(.08+t*1.08)+Y*.088+Z*.037
            tip = X*sign*(.065+1.24*t)-Y*(.375-.074*t)+Z*.012
            feather(inner, root, tip, X*sign*.115, brown, buff*.74)

        cover(outer, [(-.13, .185, -.416), (0, .292, -.418), (.15, .288, -.4),
                      (.29, .27, -.383), (.43, .237, -.36), (.58, .192, -.35),
                      (.72, .124, -.35), (.85, .047, -.36), (.99, -.044, -.38)], sign, False)
        # Primaries fan from the wrist. Their free ends form the swept outer edge.
        for j, (x, aft) in enumerate([(.21, .642), (.415, .664), (.62, .65),
                                      (.815, .625), (1, .61), (1.18, .593),
                                      (1.355, .552), (1.477, .445), (1.449, .302), (1.33, .19)]):
            t = j/9
            root = X*sign*(.015+.42*t)+Y*(-.08+.18*t)-Z*.008
            tip = X*sign*x-Y*aft-Z*(.047+.032*sin(pi*t))
            across = (X*sign*(1-t*.88)+Y*t).normalized()*(.141-.054*t)
            feather(outer, root, tip, across, soot.lerp(brown, .53), buff*.64)
        wing = inner.build('Wing'+hand, plumage)
        wing.location = V((sign*.3, .32, .16))
        wrist = outer.build('Hand'+hand, plumage)
        wrist.parent = wing
        wrist.location = V((sign*1.25, .12, 0))
        parts += [wing, wrist]

    def flight(look):
        scene = bpy.context.scene
        bpy.data.objects['Turf'].hide_render = True
        look((1.4, 4, -5))
        scene.render.filepath = '//coast/stonechat-below.jpg'
        bpy.ops.render.render(write_still=True)
        bpy.data.objects['Turf'].hide_render = False
        for i, sign in enumerate((-1, 1)):
            shoulder, wrist = parts[1+2*i:3+2*i]
            shoulder.rotation_euler = (0, -sign*.12, -sign*.75)
            wrist.rotation_euler = (0, sign*.08, -sign*1.25)
        look((-1.85, -2.5, 6))
        scene.camera.data.ortho_scale = 4.65
        scene.camera.location.y -= .6
        scene.render.filepath = '//coast/stonechat-dive.jpg'
        bpy.ops.render.render(write_still=True)

    study('stonechat', 'Stonechat', parts, (0, 0, 0), 6.58, eye=(2, 3.5, 6), extra=flight)


if __name__ == '__main__':
    build({'wall-brown-chrysalis': wall_case, 'stonechat': stonechat})
