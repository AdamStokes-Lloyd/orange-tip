"""Blender 4.5. Build a named moor asset, e.g. -- emperor-cocoon."""
import sys
import random
from pathlib import Path
from math import sin, cos, pi, tau
import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, X, Y, Z
from plant_export import export, painted, models
from moor import studio, capture

name = sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
forms.coll = bpy.context.scene.collection
rand = random.Random(1716).uniform


def ray(a):
    return cos(a)*X+sin(a)*Y


def review(position, centre, width, lamp=1):
    studio()
    light = bpy.context.scene.objects['Area']
    light.location *= lamp
    light.data.energy *= lamp*lamp
    capture(name,position,centre,width)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/(name.replace('-',' ').capitalize()+'.blend')),compress=True)


def cocoon():
    # Lay tangled strands across the unrolled case, wrapping across the seam.
    n = 336
    y,x = np.indices((n,n))
    dye = .5+.12*np.sin(y*.094+tau*4*x/n)+.07*np.sin(y*.19-tau*9*x/n)
    for _ in range(1800):
        start,angle = rand(0,n),rand(0,tau)
        t = np.arange(int(rand(22,164)))
        u = (start+t*cos(angle)+3*np.sin(t*.059))%n
        v = (rand(0,n)+t*sin(angle)+2*np.cos(t*.12))%n
        dye[v.astype(int),u.astype(int)] += rand(-.29,.37)
    silk = np.array([91,54,30])+np.clip(dye,0,1)[:,:,None]*[126,121,97]
    g,uv = Geo(),[]
    def casing(t,l):
        r = np.interp(t*8,range(9),[.002,.13,.215,.245,.235,.195,.145,.108,.098])
        z = np.interp(t*8,range(9),[-.52,-.49,-.38,-.22,-.04,.14,.28,.38,.44])
        a = l*tau
        r *= 1+.034*sin(z*41+5*a)+.029*sin(z*23-3*a)
        uv.append((l,t))
        return (ray(a)*r+Z*(z+rand(-.006,.006)),)
    g.grid(25,33,casing,False)
    shell = painted('Shell',g,uv,silk,.92)
    shell['firstLight'] = True
    stiff = mat('Stiff silk','724627',.78)
    for i in range(16):
        pivot = forms.add('Neck%02d'%(i+1),None)
        pivot.rotation_euler.z = tau*i/16
        pivot.location.z = .41
        pivot['firstLight'] = True
        spine = Geo()
        spine.line([Z*0,Z*.09,Z*.2-X*.005],[.013,.009,.0004],5)
        obj = spine.build('Spine%02d'%(i+1),stiff)
        obj.parent = pivot
        obj.location.x = .094
        obj.rotation_euler.y = -.46
    bpy.ops.export_scene.gltf(filepath=str(models/(name+'.glb')),export_extras=True,export_animations=False)
    review((1,-2,.85),(0,0,.03),1.68)


if name == 'emperor-cocoon':
    cocoon()


def bark():
    from shelter_arch import arch
    surface = arch()
    g, uv = Geo(), []
    y,x = np.indices((384,320))
    noise = np.random.default_rng(7).normal(size=x.shape)
    grain = 4*noise+6*np.sin(y*.63+np.sin(.043*x))+7*np.sin(.1*y+.03*x)
    grain += 11*np.sin(y*.039+np.sin(x*.027))
    pigment = np.array([222,216,201])+grain[:,:,None]
    for _ in range(340):
        a,b = rand(0,320),rand(0,384)
        width = rand(2,22)
        d = ((x-a)/width)**2+((y-b+.06*(x-a)+noise*.36)/rand(.55,2.25))**2
        pigment[d<1] *= rand(.14,.76)
    pigment[:,240:] *= [.86,.65,.46]
    def sheet(t,f,inside=False,lift=0):
        s = 2*f-1
        p = surface(t,s)
        n = (surface(min(1,t+.001),s)-surface(max(0,t-.001),s)).cross(Y).normalized()
        uv.append((.76+.23*f if inside else .735*f+.005,t))
        return (p+n*(-.011 if inside else lift),)
    g.grid(93,19,sheet,False,True)
    g.grid(93,19,lambda t,f:sheet(t,f,True),False)
    for i in range(21):
        a,b = rand(.14,.81),rand(.02,.85)
        length,width = rand(.022,.055),rand(.062,.14)
        g.grid(6,3,lambda t,f:sheet(a+length*(sin(t*2.6)*.48+.13*f),b+width*f,
                                  lift=.089*t*t*(.82+.27*f)),False,True)
    obj = painted('Birch curl',g,uv,pigment.reshape(192,2,160,2,3).mean((1,3)),.86)
    export(name,[obj])
    review((1.2,-5,2.9),(0,0,.62),4.45)


if name == 'birch-bark':
    bark()



def cut_out(g, coords, image, *, clear=.4, normals=None, rough=.74, cards=False):
    """One mesh and one material: a cut-out map tinted by the corner colours."""
    paper = mat(name.replace('-', ' ').capitalize(), rough=rough)
    tree = paper.node_tree
    bs = tree.nodes['Principled BSDF']
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    mix = tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    tree.links.new(tex.outputs['Color'], mix.inputs[1])
    tree.links.new(tree.nodes.get('Color Attribute').outputs['Color'], mix.inputs[2])
    tree.links.new(mix.outputs[0], bs.inputs['Base Color'])
    if clear:
        cut = tree.nodes.new('ShaderNodeMath')
        cut.operation = 'GREATER_THAN'
        cut.inputs[1].default_value = clear
        tree.links.new(tex.outputs['Alpha'], cut.inputs[0])
        tree.links.new(cut.outputs[0], bs.inputs['Alpha'])
    obj = g.build(name.replace('-', ' ').title().replace(' ', ''), paper)
    uv = obj.data.uv_layers.new(name='Map')
    for loop in obj.data.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    if normals:
        obj.data.normals_split_custom_set_from_vertices(normals)
    export(name, [obj], vertex_color='ACTIVE')
    if cards:
        # The game lights both sides of a card alike. Do the same in the saved scene.
        facing = tree.nodes.new('ShaderNodeNewGeometry')
        turn = tree.nodes.new('ShaderNodeMapRange')
        turn.inputs['To Min'].default_value, turn.inputs['To Max'].default_value = 1, -1
        out = tree.nodes.new('ShaderNodeVectorMath')
        out.operation = 'SCALE'
        tree.links.new(facing.outputs['Backfacing'], turn.inputs['Value'])
        tree.links.new(facing.outputs['Normal'], out.inputs[0])
        tree.links.new(turn.outputs[0], out.inputs['Scale'])
        tree.links.new(out.outputs[0], bs.inputs['Normal'])
    return obj


class Plant(Geo):
    """Geometry that remembers which part of the map each corner uses."""

    def __init__(self):
        super().__init__()
        self.uv = []

    def at(self, spot):
        # Everything added since the last call that has no place yet goes here.
        self.uv += [spot]*(len(self.v)-len(self.uv))

    def blade(self, spot, rows, across=3, box=(0, 0, 1, 1), flip=False):
        """A leaf or petal. spot(t, s) gives its point and colour, with s from -1 to 1."""
        u, v, w, h = box

        def corner(t, f):
            self.uv.append((u+w*f, v+h*t))
            return spot(t, 2*f-1)
        self.at((0, 0))
        self.grid(rows, across, corner, False, flip)


def triangle(g, a, b, c, base, tip):
    k = len(g.v)
    g.pt(a, base)
    g.pt(b, base)
    g.pt(c, tip)
    g.f.append((k, k+1, k+2))


def bramble():
    from moor_atlas import bramble_map
    g = Plant()
    wood, flower = (.84, .15), (.84, .84)
    leaflet, petal = (.004, .004, .648, .992), (.677, .349, .318, .318)
    purple, brown, green = map(rgb, ['7a3a45', 'a0714b', 'a9b765'])
    old, fresh, rust = map(rgb, ['4d7a3c', 'a3c455', 'b0703a'])

    def cane(path, thick, thin, sides, low, high):
        steps = len(path)-1
        g.line(path, [thick+(thin-thick)*i/steps for i in range(steps+1)], sides,
               lambda t, l: low.lerp(high, t)*(.78+.3*l))
        g.at(wood)

    def leaflets(end, d, size, colour, count):
        # Threes, or fives low on a strong cane. The end one is the largest.
        side = Z.cross(d).normalized()
        for k in range(count):
            turn = (k-count//2)*(1.12 if count == 3 else .86)
            axis = d*cos(turn)+side*sin(turn)
            across = Z.cross(axis)
            length = size*(1 if not turn else rand(.76, .9))*(1-.10*abs(turn))
            lift, droop = rand(.02, .22), rand(.34, .72)
            fold, curl = rand(.16, .34), rand(-.12, .12)
            tint = colour*rand(.86, 1.13)

            def spot(t, s):
                p = end+axis*length*(.05+.95*t*(1-.10*t))
                p += across*length*(.335*s+curl*t*t)
                p += Z*length*(lift*t-droop*t*t+fold*abs(s)*(1-.35*t)-.05*s*s)
                return p, tint*(.80+.26*t)
            g.blade(spot, 3, 3, leaflet, True)

    def open_flower(at, up, size):
        a, b = forms.basis(up)
        turn = rand(0, tau)
        blush = rgb('f4bccb').lerp(rgb('fff6f4'), rand(.1, .95))
        for k in range(5):
            v = a*cos(turn+k*tau/5)+b*sin(turn+k*tau/5)
            w = up.cross(v)
            cup = rand(.10, .34)
            g.blade(lambda t, s: (at+v*size*(.12+.93*t)+w*size*.50*s+up*size*(cup*t+.10*s*s-.02),
                                  blush*(.90+.12*t)), 2, 3, petal)
        k = len(g.v)
        for i in range(4):
            v = a*cos(i*pi/2)+b*sin(i*pi/2)
            g.pt(at+v*size*.74+up*size*.20, V((1, 1, 1)))
            g.uv.append((.835+.155*(v.dot(a)-v.dot(b)), .835+.155*(v.dot(a)+v.dot(b))))
        g.f.append((k, k+1, k+2, k+3))

    def closed(at, up, size, colour):
        # A bud, or a small green berry once the petals drop.
        a, b = forms.basis(up)
        k = len(g.v)
        g.pt(at-up*size*.7, colour*.7)
        for i in range(4):
            g.pt(at+(a*cos(i*pi/2)+b*sin(i*pi/2))*size*.72, colour)
        g.pt(at+up*size, colour.lerp(rgb('ffe9ec'), .45))
        for i in range(4):
            m, n = k+1+i, k+1+(i+1) % 4
            g.f.extend([(k, n, m), (m, n, k+5)])
        g.at(flower_wood)

    flower_wood = (.84, .84)
    for i in range(7):
        a = 2.4*i+rand(-.2, .2)
        reach = rand(.66, 1.0)*(1 if i % 3 else .72)
        height = rand(.90, 1.10)*(1 if i % 3 else 1.17)
        bend = rand(-.4, .4)
        path = [ray(a+bend*t)*(.09+reach*t**1.1)+Z*height*sin(t*2.36)
                for t in np.linspace(0, 1, 8).tolist()]
        cane(path, .030, .008, 4, purple, brown.lerp(green, .45))
        for j, p in enumerate(path[1:], 1):
            young = max(0, (j-3)/4)
            d = (ray(a+(-1)**j*rand(.75, 1.4))).normalized()
            side = Z.cross(d)
            end = p+d*rand(.11, .17)+Z*rand(.02, .11)
            cane([p, end], .010, .006, 3, brown, green)
            if j < 6:
                q = p.lerp(path[j-1], rand(.3, .7))
                triangle(g, q-side*.017, q+side*.017, q-d*.070-Z*.035, purple, brown)
                g.at(wood)
            shade = .52+.40*min(1, p.z)
            colour = old.lerp(fresh, .75*young+rand(0, .3))*shade
            if j < 4 and rand(0, 1) < .16:
                colour = colour.lerp(rust*shade, rand(.35, .7))
            leaflets(end, d, rand(.29, .37)*(1-.34*young), colour, 5 if j in (2, 3) and i % 2 else 3)
            if j == 2:
                # Another low down on the other side, so the canes are not bare.
                leaflets(p-d*.03, -d, rand(.27, .33), old.lerp(fresh, rand(0, .3))*shade, 3)
            if j in (4, 6) or (j == 5 and i % 2):
                # Flowering shoots stand up out of the leaves.
                top = p+Z*rand(.20, .29)+d*rand(-.04, .05)
                cane([p, top], .008, .005, 3, brown, green)
                small = triangle
                small(g, p.lerp(top, .5)-side*.03, p.lerp(top, .5)+side*.03,
                      p.lerp(top, .5)+d*.12+Z*.05, old*.9, fresh)
                g.at((.33, .5))
                for k in range(3):
                    v = ray(a+k*2.1+j)
                    at = top+Z*.05 if not k else top+v*rand(.085, .12)+Z*rand(-.03, .03)
                    base = top if not k else top-Z*.06
                    triangle(g, base-side*.006, base+side*.006, at, green, green)
                    g.at(flower_wood)
                    if not k or rand(0, 1) < .42:
                        open_flower(at, (Z+v*rand(.2, .7)).normalized(), rand(.066, .082))
                    else:
                        closed(at, (Z+v*.5).normalized(), rand(.026, .036), green)
    cut_out(g, g.uv, bramble_map())
    review((1, -3, 1.9), (0, 0, .72), 2.65)


if name == 'bramble':
    bramble()


def bog_asphodel():
    from moor_atlas import asphodel_map
    g = Plant()
    sword, star, stalk = (.02, .01, .62, .64), (.68, .68, .31, .31), (.83, .16)
    deep, leafy, tan = map(rgb, ['4c6e33', '96ab4a', 'c98a45'])
    gold = rgb('ffd23c')
    white = V((1, 1, 1))

    def leaf(root, out, length, lean, width, turn):
        # Flat sideways like an iris, and curved like a sabre.
        across = Z.cross(out)*cos(turn)+out*sin(turn)
        tip = leafy.lerp(tan, rand(0, .55))
        shade = rand(.80, 1.12)

        def spot(t, s):
            bend = lean*t+.42*lean*t*t
            p = root+out*length*bend*.72+Z*length*(t-.30*lean*t*t*t)
            w = width*(1-t**2.2)*(.80+.55*min(1, 3*t))+.0008
            return (p+(out*.86-Z*.40*lean)*w*s+across*w*.13*(1-s*s),
                    deep.lerp(leafy, min(1, 1.5*t)).lerp(tip, max(0, 2.6*t-1.6))*shade*(.72+.3*t))
        g.blade(spot, 5, 2, sword)

    glow = {}

    def flower(at, up, size, youth):
        a, b = forms.basis(up)
        turn = rand(0, tau)
        # Six narrow, pointed tepals in two rings of three, each creased down the middle.
        for k in range(6):
            angle = turn+k*pi/3
            v = a*cos(angle)+b*sin(angle)
            w = up.cross(v)
            length = size*(1 if k % 2 else .92)
            rise = .34-.36*youth+(.07 if k % 2 else 0)
            i = len(g.v)
            tone = V((1, 1, 1))*rand(.92, 1.06)
            for p, uv in [(at+v*length*.05, (.5, 0)),
                          (at+v*length*.46+w*length*.18+up*length*(rise*.5+.07), (1, .46)),
                          (at+v*length+up*length*rise, (.5, 1)),
                          (at+v*length*.46-w*length*.18+up*length*(rise*.5+.07), (0, .46))]:
                # Lit as one open star, not as twelve separate slivers.
                glow[len(g.v)] = (up*.75+Z*.45+v*.25).normalized()
                g.pt(p, tone)
                g.uv.append((star[0]+star[2]*uv[0], star[1]+star[3]*uv[1]))
            g.f.extend([(i, i+2, i+1), (i, i+3, i+2)])
        i = len(g.v)
        for k in range(4):
            v = a*cos(turn+k*pi/2)+b*sin(turn+k*pi/2)
            glow[len(g.v)] = up
            g.pt(at+v*size*.60+up*size*.26, white)
            g.uv.append(((.99, .36), (.69, .36), (.69, .64), (.99, .64))[k])
        g.f.append((i, i+1, i+2, i+3))

    def bud(at, up, size, colour):
        a, b = forms.basis(up)
        k = len(g.v)
        g.pt(at, colour*.7)
        for i in range(3):
            g.pt(at+up*size*.5+(a*cos(i*tau/3)+b*sin(i*tau/3))*size*.27, colour)
        g.pt(at+up*size, colour.lerp(gold, .4))
        for i in range(3):
            m, n = k+1+i, k+1+(i+1) % 3
            g.f.extend([(k, n, m), (m, n, k+4)])

    for fan in range(4):
        # Each fan spreads its leaves in two rows, from upright to lying over.
        a = fan*2.4+.5
        middle = ray(a)*rand(.05, .13)
        plane = ray(a+rand(-.5, .5))
        for j in range(8):
            side = 1 if j % 2 else -1
            lean = .10+.155*(j//2)+rand(-.04, .05)
            leaf(middle+plane*side*(.010+.013*(j//2)), plane*side, rand(.52, .74)*(1-.07*(j//2)),
                 lean*2.1, rand(.016, .022), rand(-.35, .35))
    for i in range(5):
        a = i*2.4+1.1
        foot = ray(a)*rand(.07, .16)
        height = [1.40, 1.16, 1.28, .98, 1.08][i]
        lean = ray(a+rand(-.5, .5))*rand(.08, .22)
        bow = ray(a+1.5)*rand(-.05, .05)

        def stem(t):
            return foot+lean*t*t+bow*sin(pi*t)+Z*height*t
        steps = 7
        g.line([stem(k/steps) for k in range(steps+1)], [.0155-.0085*k/steps for k in range(steps+1)], 4,
               lambda t, l: deep.lerp(leafy, .4+.6*t).lerp(tan, max(0, 1.4*t-.62))*(.82+.24*l))
        g.at(stalk)
        for k in range(3):
            # Small leaves held close to the stem.
            p, v = stem(.14+.13*k), ray(a+k*2.6)
            w = Z.cross(v)*.011
            triangle(g, p-w, p+w, p+v*.035+Z*.13, deep, leafy)
            g.at((.33, .4))
        count = 16 if i % 2 == 0 else 13
        for k in range(count):
            t = .50+.40*(k/count)
            p = stem(t)
            v = ray(a+k*2.4+rand(-.25, .25))
            up = (v+Z*rand(.35, .75)).normalized()
            at = p+up*rand(.040, .056)
            triangle(g, p+Z*.006, p-Z*.006, at, leafy, leafy)
            g.at(stalk)
            # The seed capsule stays when the star has gone.
            bud(at-up*.012, up, .038, tan.lerp(leafy, .4))
            g.at(stalk)
            flower(at, up, rand(.078, .092)*(1-.2*k/count), k/count)
        for k in range(6):
            t = .905+.017*k
            v = ray(a+k*2.4)
            up = (v*(1-.13*k)+Z*(.7+.2*k)).normalized()
            bud(stem(t)+v*.008, up, .058-.005*k, gold.lerp(leafy, .25+.1*k))
            g.at((.70, .76))
    normals = [glow.get(i, (0, 0, 0)) for i in range(len(g.v))]
    cut_out(g, g.uv, asphodel_map(), normals=normals, rough=.66)
    review((1, -3, 1.7), (0, 0, .70), 2.2)


if name == 'bog-asphodel':
    bog_asphodel()


def gorse():
    from moor_atlas import gorse_map
    g = Plant()
    normals = []
    shade, lit, bronze = map(rgb, ['59694f', 'ffffff', 'd9cfae'])
    core = rgb('3c4a30')

    def mound(d):
        # An uneven dome, a little wider than it is high.
        lump = 1+.10*sin(3*np.arctan2(d.y, d.x)+1)+.07*sin(5*np.arctan2(d.y, d.x)-2*d.z)
        return V((d.x*.80*lump, d.y*.80*lump, .10+1.30*d.z*(1+.05*lump)))

    # The dense middle, so that nothing shows through.
    g.grid(5, 9, lambda t, l: (mound(ray(l*tau)*cos(t*1.5)+Z*sin(t*1.5))*.80,
                               core.lerp(shade, .8*t)), True, False)
    g.uv += [(.25+.17*cos(i*1.9), .30+.13*sin(i*2.7)) for i in range(len(g.v))]
    count = 196
    for i in range(count):
        # Spread evenly over the dome, from the crown down to the skirts.
        up = 1-(i+.5)/count*1.02
        flat = (max(0, 1-up*up))**.5
        d = ray(i*2.39996+rand(-.12, .12))*flat+Z*up
        size = rand(.42, .66)*(1-.12*flat)
        axis = (d*(rand(.22, .50)+.42*flat**6)+Z*rand(.72, .95)*(1-.34*flat**6)+ray(rand(0, tau))*rand(.05, .34)).normalized()
        root = mound(d)*rand(.84, 1.02)-axis*size*(.45+.2*flat**6)
        root.z = max(-.06, root.z)
        turn = rand(-.6, .6)
        a = axis.cross(d if abs(axis.dot(d)) < .97 else X).normalized()
        b = a.cross(axis)
        side = a*cos(turn)+b*sin(turn)
        out = side.cross(axis)
        if out.dot(d) < 0:
            side, out = -side, -out
        half = size*.30
        tint = lit.lerp(bronze, rand(0, .5))*rand(.78, 1.08)*(.80+.26*max(0, up))
        full = rand(0, 1) < .5+.3*up
        u = .004 if full else .504

        def corner(t, s):
            # A shallow trough, open towards the middle, and leaning out at the tip.
            p = root+axis*size*t+side*half*s*(.82+.2*t)-out*half*(.42*abs(s))+out*size*.10*t*t
            normals.append((d*.9+Z*.42+side*s*.30).normalized())
            return p, tint*(.46+.64*t)
        normals += [(0, 0, 0)]*(len(g.v)-len(normals))
        g.blade(corner, 2 if i % 4 else 3, 3, (u, .004, .484, .99))
    cut_out(g, g.uv, gorse_map(), clear=.38, normals=normals, rough=.8, cards=True)
    review((1, -3, 1.5), (0, 0, .78), 2.7, 1.6)


if name == 'gorse':
    gorse()


def birch():
    from moor_atlas import birch_map
    g = Plant()
    normals = []
    white, warm, twig = map(rgb, ['ffffff', 'e9d9c6', '9c8272'])

    def trunk(z):
        return V((.17*sin(z*.62)+.05*sin(z*1.7), .13*sin(z*.81+.6)-.07, z))

    # The bark runs up the map and back down again, and the same way round the trunk,
    # so there is no seam. Only the foot uses the dark cracks at the bottom.
    rings = [(0, .178, .004), (.20, .128, .087), (.7, .112, .304), (1.5, .102, .652), (2.3, .092, .995),
             (3.15, .080, .63), (4, .066, .25), (4.85, .050, .63), (5.7, .034, .995), (6.3, .021, .74),
             (6.85, .006, .5)]
    g.line([trunk(z) for z, _, _ in rings], [r for _, r, _ in rings], 7, lambda t, l: white.lerp(warm, t))
    g.uv += [(.004+.160*abs(2*j/7-1), v) for _, _, v in rings for j in range(7)]

    def curtain(p, d, length, width, tone, kind):
        # Fine twigs hang from the branch, a little further out at the bottom.
        across = Z.cross(d).normalized()
        turn = rand(-.75, .75)
        across = (across*cos(turn)+d*sin(turn)).normalized()
        out = across.cross(Z)
        if out.dot(d) < 0:
            across, out = -across, -out
        swing = d*rand(.02, .20)+across*rand(-.10, .10)
        u = (.188, .598)[kind]
        flip = rand(0, 1) < .5
        base = [(0, 0, 0)]*(len(g.v)-len(normals))
        normals.extend(base)

        def corner(t, s):
            # t runs up the picture, and the twigs hang down it.
            h = 1-t
            normals.append((d*.75+Z*.60+across*s*.32).normalized())
            return (p-Z*length*h+swing*length*h*h+across*width*.5*s*(.72+.28*h)+out*.05*sin(pi*h)*s,
                    tone*(1.04-.24*h))
        x, w = (u+.394, -.394) if flip else (u, .394)
        g.blade(corner, 3, 2, (x, .006, w, .988))

    count = 19
    for i in range(count):
        # Boughs climb steeply, then arch over and droop at the ends.
        t = i/(count-1)
        z = 2.05+4.1*t**.95
        a = i*2.39996+rand(-.25, .25)
        reach = (1.86-1.42*t)*(.62+.38*min(1, 4*t))*rand(.80, 1.12)
        d, p = ray(a), trunk(z)
        rise = reach*rand(.50, .80)
        bend = Z.cross(d)*rand(-.22, .22)

        def bough(k):
            return p+d*reach*k+bend*k*k+Z*rise*(1.55*k-1.05*k*k)
        steps = 4
        path = [bough(k/steps) for k in range(steps+1)]
        g.line(path, [(.034-.018*t)*(1-.86*k/steps) for k in range(steps+1)], 3,
               lambda k, l: warm.lerp(twig, min(1, .25+1.3*k)))
        g.uv += [(.085, .62)]*(len(g.v)-len(g.uv))
        hung = 9 if t < .7 else 7
        for k in range(hung):
            q = .26+.76*(k+rand(-.4, .4))/(hung-1)
            at = bough(max(.12, min(1.0, q)))+ray(rand(0, tau))*rand(.04, .30)+Z*rand(-.22, .26)
            v = (d+ray(rand(0, tau))*.75).normalized()
            size = (1.12-.40*t)*rand(.55, 1.15)*(.74+.30*q)
            size = min(size, at.z-1.25)
            tone = V((1, 1, 1)).lerp(rgb('e8f0b4'), rand(0, .8))*rand(.80, 1.06)*(.72+.28*q)
            curtain(at, v, size, size*rand(.50, .66), tone, 0 if rand(0, 1) < .6 else 1)
    for i in range(9):
        # The leading shoot is fine and feathery.
        z = 5.8+.13*i
        v = ray(i*2.4)
        curtain(trunk(min(6.8, z))+v*.05+Z*.06, v, rand(.55, .8), .36, V((1, 1, 1))*rand(.9, 1.06), i % 2)
    normals += [(0, 0, 0)]*(len(g.v)-len(normals))
    cut_out(g, g.uv, birch_map(), clear=.34, normals=normals, rough=.82, cards=True)
    review((2, -9, 4.4), (0, 0, 3.4), 9.2, 3.4)


if name == 'birch':
    birch()
