"""Blender 4.5. Build named assets of the Wall Brown cliff after --."""
from pathlib import Path
from math import sin, cos, tau, pi
import random
import sys

import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, X, Y, Z
from downland import setting, ray, strip
from fen_plants import export, tint, bend


def study(name, title, objects, focus, span, eye=(2, -4, 2), bloom=None, extra=None):
    export(name, objects, bloom)
    setting()
    scene = bpy.context.scene
    scene.cycles.samples = 4
    scene.cycles.max_bounces = 2
    scene.render.resolution_x, scene.render.resolution_y = 800, 760
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 2
    scene.render.filepath = '//coast/' + name + '.jpg'
    (here/'coast').mkdir(exist_ok=True)
    bpy.data.objects['Sun'].data.angle = .22
    bpy.data.materials['Turf'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*rgb('948356'), 1)
    if focus[2] == 0:
        bpy.data.objects['Turf'].location.z = -2
    for image in bpy.data.images:
        for packed in image.packed_files:
            packed.filepath = '-'*1000
            packed.filepath = image.filepath
    cam = scene.camera
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = span

    def look(direction):
        cam.location = V(focus) + V(direction)
        cam.rotation_euler = (-V(direction)).to_track_quat('-Z', 'Y').to_euler()

    look(eye)
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'-'*1000
                    space.params.directory = b'//'
                if space.type == 'VIEW_3D':
                    space.region_3d.view_location = focus
                    space.region_3d.view_distance = span*1.2
                    space.shading.color_type = 'VERTEX'
    bpy.ops.wm.save_as_mainfile(filepath=str(here/(title+'.blend')), compress=True)
    bpy.ops.render.render(write_still=True)
    if extra:
        extra(look)


def build(assets):
    for name in sys.argv[sys.argv.index('--')+1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        forms.coll = bpy.context.scene.collection
        assets[name]()


def grass_leaves(g, rand):
    # The youngest leaves are almost upright. The oldest bend right over.
    for i in range(55):
        u = ((i+.5)/55)**.5
        a = i*2.39996+rand(-.22, .22)
        out = ray(a)
        side = Z.cross(out)
        base = out*u*.247
        length = rand(.88, 1.21)*(1.09-.28*u)
        width = rand(.033, .055)
        veer = rand(-.5, .5)
        curl = rand(1.5, 2.7)*u**1.6
        tilt = .06+.18*u
        points = [base]
        for j in range(5):
            t = (j+.5)/5
            angle = tilt+curl*t**1.36
            points.append(points[-1]+length*.2*(Z*cos(angle)+ray(a+veer*t)*sin(angle)))
        leaf = rgb('43804b').lerp(rgb('81c654'), rand(.08, .9))
        colours = [rgb('304c39'), rgb('43865c'), leaf, leaf.lerp(rgb('b1d978'), .56)]
        if i % 3 == 1:
            strip(g, points, width*1.36, side, lambda t: tint(colours, t))
            continue
        twist = rand(-1, 1)
        # Two planes meeting along a pale, folded keel.
        k = len(g.v)
        for j, p in enumerate(points[:-1]):
            t = j/5
            d = (points[j+1]-points[max(0, j-1)]).normalized()
            across = (side*cos(t*twist)+d.cross(side)*sin(t*twist)).normalized()
            w = width*(.76+.34*sin(pi*t))*(1-t**4)
            c = tint(colours, t)
            g.pt(p-w*across, c*.76)
            g.pt(p-d.cross(across)*w*.32, c*1.24)
            g.pt(p+w*across, c)
            if j:
                for b in (k+j*3, k+j*3+1):
                    g.f.append((b-3, b-2, b+1, b))
        g.pt(points[-1], colours[-1])
        g.f.extend([(k+12, k+13, k+15), (k+13, k+14, k+15)])


def culm(g, base, end, colour):
    g.line([base+Z*.005, base.lerp(end, .55), end], [.018, .013, .008], 4,
           lambda t, f: colour.lerp(rgb('ccd585'), t)*(.88+.16*cos(tau*f)))


def cocks_foot():
    g = Geo()
    rand = random.Random(537).uniform
    grass_leaves(g, rand)
    for a, height in [(.35, 1.88), (2.8, 1.64), (4.95, 1.73)]:
        out = ray(a)
        base = out*.085
        end = out*rand(.26, .49)+Z*height
        culm(g, base, end, rgb('4f8041'))
        # Short, unequal branches carry dense fans of spikelets on one side.
        for j, (down, reach, turn) in enumerate([(.31, .12, -.7), (.185, .095, .7),
                                               (.10, .07, -.24), (.04, .04, .45), (0, 0, 0)]):
            foot = base.lerp(end, 1-down/height)
            way = ray(a+turn)
            tuft = foot+way*reach+Z*reach*.46
            if reach:
                g.line([foot, tuft], [.007, .005], 3, rgb('99ab56'))
            for s in range(8):
                radial = ray(s*2.4+j)
                axis = Z*rand(.06, .118)+way*.035+radial*rand(.027, .062)
                w = Z.cross(radial)*rand(.018, .036)
                c = rgb('85a14d').lerp(rgb('d5ca89'), rand(0, .73))
                k = len(g.v)
                g.pt(tuft, rgb('597641'))
                g.pt(tuft+axis*.55-w, c*.85)
                g.pt(tuft+axis*.58+w, c)
                g.pt(tuft+axis, c.lerp(rgb('fff0bd'), .55))
                g.f.extend([(k, k+1, k+2), (k+1, k+3, k+2)])
    obj = g.build('CocksFoot', mat('Folded blades', rough=.78))
    study('cocks-foot', 'Cocks-foot', [obj], (0, 0, .92), 2.42)


def yorkshire_fog():
    g = Geo()
    rand = random.Random(153).uniform
    for i in range(66):
        u = ((i+.5)/66)**.5
        a = i*2.39996+rand(-.18, .18)
        out = ray(a)
        base = out*u*.25
        h = rand(.83, 1.2)*(1-.36*u)
        end = base+out*(.12+.52*u)+Z*h*(1-.87*u**2)
        path = bend([base, base+Z*h*.86, base+Z*h*1.16+out*u*.42,
                     end+Z.cross(out)*rand(-.18, .18)], 7)
        c = rgb('6f9c67').lerp(rgb('a7d986'), rand(.02, .87))
        tones = [rgb('705554'), rgb('4e825c'), c, c.lerp(rgb('d7edb5'), .44)]
        strip(g, path, rand(.043, .088), ray(a+pi/2+rand(-.6, .6)), lambda t: tint(tones, t))
    for i, (a, h) in enumerate([(.32, 1.44), (1.98, 1.54), (3.75, 1.39), (5.33, 1.49)]):
        out = ray(a)
        base = out*.08
        end = out*(.33+.1*(i%2))+Z*h
        culm(g, base, end, rgb('81715d'))
        # A pink cloud of outward opening sprays, palest at their tips.
        for j in range(48):
            t = j/48
            start = end.lerp(base, .2*(1-t))
            d = ray(j*2.39996)
            across = Z.cross(d)
            length = (.025+.086*sin(pi*(.08+.92*t)))*rand(.68, 1.13)
            way = Z*rand(.085, .155)+length*d+out*.025
            w = rand(.008, .023)*across
            pink = rgb('b16682').lerp(rgb('f1b9b9'), rand(.06, .8))
            k = len(g.v)
            g.pt(start, rgb('985c70'))
            g.pt(start+way*.58-w, pink*.91)
            g.pt(start+way*.6+w, pink)
            g.pt(start+way, pink.lerp(rgb('fff2dd'), rand(.5, .98)))
            g.f.extend([(k, k+1, k+2), (k+1, k+3, k+2)])
    obj = g.build('YorkshireFog', mat('Silver down', rough=.91))
    study('yorkshire-fog', 'Yorkshire-fog', [obj], (0, 0, .8), 2.3, eye=(1, -4, 2.55))


def tussock():
    rand = random.Random(845).uniform
    g = Geo()
    # Eleven old crowns leave an open run below the parted thatch.
    for i in range(11):
        a = i*tau/11+rand(-.12, .12)
        high = rand(.93, 1.24)
        for j in range(10):
            inward = j in (0, 5)
            reach = rand(.64, 1) if not inward else rand(.28, .58)
            height = high*rand(.76, 1.11)
            angle = a+rand(-.2, .2)
            base = ray(angle)*rand(.46, .62)
            way = ray(angle+rand(-.86, .86))*(-1 if inward else 1)
            side = Z.cross(way)
            sweep = side*rand(-.26, .26)
            fall = rand(.2, .56) if inward else rand(.55, .99)
            width = rand(.047, .114)
            straw = rgb('ae8954').lerp(rgb('f4d58c'), rand(0, 1))
            if j in (2, 4, 7):
                straw = rgb('a4957a')
            if j == 6 and i%2:
                straw = rgb('8e9b51')
            tones = [rgb('5b412a'), straw*.61, straw, straw*1.14, straw.lerp(rgb('c0a779'), .32)]
            pts = []
            for s in range(8):
                t = s/7
                tilt = t*(1.98+fall*1.09)
                p = base+way*reach*(.1*t+.83*(1-cos(pi*t))*.5)+sweep*t*t
                p += Z*height*sin(tilt)
                pts.append(p)
            strip(g, pts, width, (side+way*rand(-.66, .66)).normalized(), lambda t: tint(tones, t))
    scale = 1.35/max(V(p).xy.length for p in g.v)
    g.v = [(x*scale, y*scale, z) for x, y, z in g.v]
    obj = g.build('Tussock', mat('Winter thatch', rough=.9))

    def shelter(look):
        # A removable gauge for the view through the roof, only in the second study.
        gauge = Geo()
        for i in range(12):
            gauge.ball(Y*(i-5.5)*.19+Z*.2, .2, color=rgb('99c65b'))
        gauge.build('Clearance', mat('Leaf green'))
        look((.35, -3, 4))
        bpy.context.scene.render.filepath = '//coast/tussock-cover.jpg'
        bpy.ops.render.render(write_still=True)

    study('tussock', 'Tussock', [obj], (0, 0, .53), 3.08, eye=(1, -4, 1.9), extra=shelter)


def coast_rock():
    rand = random.Random(326).uniform
    g = Geo()
    n = 18
    # Bedding planes interrupted by two joints. The last ring encloses the
    # whole basking disc, including the chords between its vertices.
    layers = [(0, .89), (.13, 1), (.37, .96), (.47, .94), (.50, .927),
              (.55, .95), (.79, .90), (.94, .73), (1, .44)]
    colours = list(map(rgb, ['675e52', '938978', 'a99e8d', 'c7bfb2', '827566',
                             'c4bcae', 'b6b4ac', 'd6cdb9', 'd8d2c6']))
    angles = [i*tau/n+rand(-.09, .09) for i in range(n)]
    outline = [1+.06*sin(3*a)+.07*cos(5*a)-.09*sin(a)**2 for a in angles]
    for row, (h, r) in enumerate(layers):
        for j, a in enumerate(angles):
            notch = j in (4, 12)
            z = h if row in (0, 8) else h+.031*cos(a)+.018*sin(3*a)+rand(-.009, .009)
            if row == 8:
                p = ray(a)*rand(.405, .49)+Z
            else:
                cut = .085 if notch else 0
                p = ray(a+.036*sin(7*h+a))*min(.999, r*outline[j]+rand(-.058, .058)-cut)
                p += Z*min(.989, z)
            colour = colours[row]*rand(.66, 1.01)*(.69 if notch and row < 7 else 1)
            g.pt(p, colour)
            if row:
                b = row*n+j
                c = row*n+(j+1)%n
                g.f.extend([(b-n, c-n, c), (c, b, b-n)])
    for start, height, colour in [(0, 0, colours[0]), (8*n, 1, colours[-1])]:
        k = len(g.v)
        g.pt(Z*height, colour)
        for j in range(n):
            b, c = start+j, start+(j+1)%n
            g.f.append((k, b, c) if height else (k, c, b))

    # Run a lobed crust across each fan of triangles. Share the new
    # vertices along its spokes so the skin of the stone remains closed.
    blooms = {6*n+15, 7*n+1, 8*n+13, 8*n+6, 5*n+9, 2*n+14, 2*n+1}
    spokes = {}
    facets, g.f = g.f, []
    for face in facets:
        centre = next((v for v in face if v in blooms), None)
        if centre is None:
            g.f.append(face)
            continue
        i = face.index(centre)
        a, b = face[i-2], face[i-1]
        tone = rgb('c6a24b') if centre%3 else rgb('849286')
        g.c[4*centre:4*centre+3] = tone*.68
        origin = V(g.v[centre])
        for v in (a, b):
            key = centre, v
            if key not in spokes:
                spokes[key] = len(g.v)
                g.pt(origin.lerp(V(g.v[v]), rand(.18, .56)), tone*rand(.87, 1.17))
        l, r = spokes[centre, a], spokes[centre, b]
        m = len(g.v)
        g.pt(origin.lerp((V(g.v[a])+V(g.v[b]))*.5, rand(.23, .67)), tone*1.08)
        g.f.extend([(centre, l, m), (centre, m, r), (l, a, m), (a, b, m), (m, b, r)])
    obj = g.build('CoastRock', mat('Cliff limestone', rough=.94))
    obj.data.set_sharp_from_angle(angle=.62)
    study('coast-rock', 'Coast rock', [obj], (0, 0, .48), 2.46, eye=(2, -4, 2.85))


def hawkweed():
    rand = random.Random(231).uniform
    g = Geo()
    moss, sage, down = map(rgb, ['466137', '8ba750', 'dfebc7'])
    for i in range(9):
        out = ray(i*2.39996)
        side = Z.cross(out)
        size = rand(.35, .51)
        high = rand(.045, .22)
        green = sage.lerp(moss, rand(.05, .66))

        def leaf(t, f):
            width = (.013, .04, .071, .08, .026)[round(t*4)]
            point = out*t*size+side*(2*f-1)*width+Z*(.012+t*high+.041*sin(pi*t))
            point.z += width*abs(2*f-1)*.31
            if t == 1 and f == .5:
                point += out*.019
            return point, moss.lerp(green, t).lerp(down, .17 if f == .5 else .05)

        g.grid(5, 3, leaf, False, True)
        for j in range(10):
            p = leaf(.5 if j < 5 else .75, j%5*.25)[0]
            w = side*.0038
            k = len(g.v)
            g.pt(p-w, green)
            g.pt(p+w, down)
            g.pt(p+out*rand(.014, .05)+Z*rand(.014, .039), down)
            g.f.append((k, k+1, k+2))

    heads = [(0, 0, 1.35), (.34, -.2, 1.12), (-.3, -.14, 1.05), (.05, .36, .95)]
    honey, egg, lemon = map(rgb, ['d8770a', 'ffbf0b', 'fff136'])
    for i, xyz in enumerate(heads):
        p = V(xyz)
        foot = V((p.x, p.y, 0))*.2
        joint = p-Z*.08
        g.line([foot, foot.lerp(joint, .51)+X*rand(-.055, .03), joint],
               [.018, .014, .012], 4, lambda t, f: moss.lerp(down, .12+.18*f))
        for j in range(len(g.v)-12, len(g.v)-8):
            x, y, _ = g.v[j]
            g.v[j] = (x, y, 0)
        axis = (Z+V((p.x, p.y, 0))*.65).normalized()
        x, y = forms.basis(axis)
        # Green cup and a small disc of unopened florets.
        def cup(t, f):
            d = x*cos(tau*f)+y*sin(tau*f)
            root = joint.lerp(p, t)
            return root+d*(.012+.065*t), moss.lerp(sage, t)*(.68+.5*(round(f*8)%2))

        g.grid(2, 8, cup)
        k = len(g.v)
        g.pt(p+axis*.036, egg)
        for j in range(8):
            g.pt(cup(1, j/8)[0], honey)
            g.f.append((k, k+1+j, k+1+(j+1)%8))
        for ring, count in enumerate([18, 13, 9]):
            for j in range(count):
                a = tau*(j+rand(-.12, .12))/count+ring*.47
                d = x*cos(a)+y*sin(a)
                size = rand(.195, .225)*(1-.27*ring)*(1 if i == 0 else .88)
                tip = p+d*size+axis*rand(.016+.023*ring, .053+.024*ring)
                w = axis.cross(d)*(.023-.003*ring)
                root = p+d*(.046-.016*ring)+axis*(.014*ring)
                k = len(g.v)
                g.pt(root-w*.46, honey)
                g.pt(root+w*.46, egg)
                c = lemon.lerp(egg, rand(.01, .42))
                if ring == 0:
                    mid = root.lerp(tip, .61)-axis*.018
                    g.pt(mid-w, egg)
                    g.pt(mid+w, c)
                    g.pt(tip+w, c)
                    g.pt(tip-d*.013, lemon)
                    g.pt(tip-w, c)
                    g.f.extend([(k, k+2, k+3, k+1), (k+2, k+5, k+3),
                                (k+2, k+6, k+5), (k+3, k+5, k+4)])
                else:
                    g.pt(tip+w, c)
                    g.pt(tip-w, lemon)
                    g.f.append((k, k+3, k+2, k+1))
    obj = g.build('Hawkweed', mat('Lemon florets', rough=.74))
    study('hawkweed', 'Hawkweed', [obj], (0, 0, .68), 1.94, eye=(2.5, -4, 3), bloom=heads[0])


if __name__ == '__main__':
    build({'hawkweed': hawkweed,
           'coast-rock': coast_rock,
           'tussock': tussock,
           'yorkshire-fog': yorkshire_fog,
           'cocks-foot': cocks_foot})
