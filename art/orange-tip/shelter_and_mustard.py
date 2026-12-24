"""Build the two playable woodland-edge models in Blender 4.5."""
import sys
import random
import tempfile
from pathlib import Path
from math import sin, cos, pi, tau, exp
import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
models = here.parents[1] / 'public' / 'models'
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z, basis, rgb, lerp, mat, smooth

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
forms.coll = scene.collection
R = random.Random(941).uniform
rng = np.random.default_rng(1446)


def spoke(a):
    return X*cos(a) + Y*sin(a)


def rod(g, pts, widths, dark, pale, n=5):
    g.line(pts, widths, n, lambda t,u: lerp(rgb(dark), rgb(pale), .1+.74*t+.15*sin(tau*u)))


def export(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
        obj['firstLight'] = True
    path = models / (name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_extras=True,
        export_tangents=False, export_animations=False, export_yup=True,
        export_vertex_color='MATERIAL', export_image_format='AUTO')
    print(name, path.stat().st_size, 'bytes', sum(len(o.data.polygons)*2 for o in objects), 'triangles')


def grain(size, steps):
    field = rng.standard_normal((steps+1, steps+1)).astype('f')
    x = np.arange(size, dtype='f') * steps / size
    k = x.astype(int)
    f = x-k
    f = (f*f*(3-2*f)).astype('f')
    rows = field[:, k]*(1-f) + field[:, k+1]*f
    return rows[k]*(1-f[:, None]) + rows[k+1]*f[:, None]


def painted(name, geo, coords, pigment, rough):
    """Pack a small, reusable colour map. No external dependencies in the .blend."""
    h,w = pigment.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    pixels = np.ones((h,w,4), dtype='f')
    pixels[:,:,:3] = np.clip(pigment/255, 0, 1)
    img.pixels.foreach_set(pixels.ravel())
    scene.view_settings.view_transform = 'Standard'
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 91
    with tempfile.TemporaryDirectory() as folder:
        filename = str(Path(folder)/(name+'.jpg'))
        img.save_render(filename)
        bpy.data.images.remove(img)
        image = bpy.data.images.load(filename)
        image.pack()
        image.filepath = '//' + name + '.jpg'
    paper = mat(name+' pigment','ffffff',rough)
    tree = paper.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'], tree.nodes['Principled BSDF'].inputs['Base Color'])
    obj = geo.build(name,paper)
    layer = obj.data.uv_layers.new(name='Leaf')
    for loop in obj.data.loops:
        layer.data[loop.index].uv = coords[loop.vertex_index]
    return obj


def pigments(oak):
    """Lateral veins fork from the midrib and dissolve into a fine network."""
    n = 768 if oak else 384
    t, s = np.mgrid[0:n,0:n].astype('f')/(n-1)
    s = s*2-1
    r = abs(s)
    mottle = grain(n,7)*.6+grain(n,21)*.37+grain(n,57)*.24
    fibre = grain(n,116)
    dust = grain(n,n)
    light = 1 + (.105 if oak else .072)*mottle + .049*fibre + .046*dust
    # A network of fine ridges doubles back between the larger veins.
    cells = 46 if oak else 33
    px = (s+1)*.5*cells+.1*fibre+.5*mottle
    py = t*cells+.16*fibre
    ix,iy = np.floor(px).astype(int), np.floor(py).astype(int)
    seeds = rng.random((cells,cells,2)).astype('f')
    first = np.full_like(t,10)
    second = first.copy()
    for i in (-1,0,1):
        for j in (-1,0,1):
            delta = seeds[(ix+i)%cells,(iy+j)%cells]
            d = (px-ix-i-delta[:,:,0])**2+(py-iy-j-delta[:,:,1])**2
            second = np.minimum(second,np.maximum(d,first))
            first = np.minimum(first,d)
    light += (.18 if oak else .069)*np.exp(-15*(second-first))
    light += .38*np.exp(-(s/(.007+.011*(1-t)))**2) - .12*np.exp(-((r-.022)/.009)**2)
    for i in range(6):
        origin = (.042+i*.161 if oak else .012+i*.146) + np.sign(s)*.012
        slope = (.109 if oak else .218)*(1-.07*i)
        centre = origin + slope*(.83*r+.17*r*r) + .004*np.sin(i*4+r*10) + .002*mottle
        line = t-centre
        w = (.005 if oak else .008)*(1-.68*r)
        light += (.46 if oak else .28)*np.exp(-(line/w)**2)-.115*np.exp(-((line-w*1.52)/w)**2)
        for k in range(1,5):
            fork = r-k*.178
            for side in (-1,1):
                f = line - side*fork*(.24+.02*k)
                light += .15*np.exp(-(f/.0026)**2)*np.clip(1-fork*2,0,1)*(fork>0)
    light -= np.clip((r-.937)*3.4,0,.22)
    if oak:
        # Bleached patches, wet edges, freckles of decay and papery seams.
        pale = np.clip(.43+.22*mottle+.18*np.sin(9*t+2*s)+.17*r,0,1)
        light -= .46*np.clip(fibre+.49*mottle-1.13,0,1)
        light -= .21*np.exp(-((t+.031*np.sin(9*s)-.24)/.005)**2)
        light *= .54+.46*np.clip(np.minimum(t,1-t)*6,0,1)
        dark, bright = (83,41,26),(193,142,95)
    else:
        pale = np.clip(.22+.42*r+.27*t+.13*mottle,0,1)
        dark, bright = (24,63,32),(132,176,63)
    return (np.array(dark)+(np.subtract(bright,dark))*pale[:,:,None])*light[:,:,None]


def oak_shelter():
    # Side elevation of the midrib. Old leaf tissue rolls under on the
    # left, flattens across the crown, then turns down into a tucked tip.
    profile = [(-1.134,.006),(-1.52,.222),(-1.433,.74),(-1.135,1.154),
               (-.683,1.338),(-.136,1.306),(.396,1.199),(.89,1.083),
               (1.335,.844),(1.461,.352),(1.25,-.028)]
    blade, rib, uv = Geo(), Geo(), []

    def spine(t):
        u = t*(len(profile)-1)
        i = min(int(u),len(profile)-2)
        f = u-i
        a,b,c,d = [V(profile[max(0,min(k,len(profile)-1))]) for k in range(i-1,i+3)]
        x,h = b + .5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*(3*(b-c)+d-a)))
        return V((x,.08*sin(7*t)*sin(pi*t),h))

    def surface(t,s):
        r, sign = abs(s), 1 if s>0 else -1
        p = spine(t)
        tangent = (spine(min(1,t+.001))-spine(max(0,t-.001))).normalized()
        out = tangent.cross(Y).normalized()
        # Shallow sinuses separate the six lobes along each margin.
        # Shift the lobes slightly on the far side and follow the painted veins.
        phase = tau*((t-.15-.011*sign)/.154) + .23*sin(12*t+sign)
        lobe = .154*cos(phase)-.037*cos(2*phase)+.027*sin(45*t+sign)
        width = .042 + .69*sin(pi*t)**.36 + .84*sin(pi*t)**1.86
        edge = .009*sin(212*t+sign)+.016*sin(81*t-sign)
        for centre in ([.37,.655,.831] if sign>0 else [.27,.593,.76]):
            edge -= .096*exp(-((t-centre)/.009)**2)
        width *= .934+lobe*r**1.3+edge*r**5
        # The edge turns back on itself, with a stronger curl on one side.
        bend = .50+.19*sign+.29*sin(9*t+sign)
        across = width*sin(bend*r)/bend
        drop = width*(1-cos(bend*r))/bend*.54
        flute = .039*r*sin(phase-3*r)+.084*r**4*sin(31*t+sign)
        flute += .029*r*r*cos(78*t+3*s)+.012*exp(-r*34)
        sweep = r*r*(.054*sin(phase)+.112+.046*sin(16*t+sign))
        p += sign*across*Y
        p += (out*(flute-drop)+tangent*sweep)*smooth(0,.10,min(t,1-t))
        # Broad matted ends turn into the litter. Leave a little of the
        # surface below zero to avoid a daylight seam at grazing angles.
        end = 1-smooth(.012,.092,min(t,1-t))
        p.z -= end*(.086*r*r+.04*r*(1-sin(t*29+sign)))
        p.z += s*.105*sin(pi*t)*cos(6*t)
        if p.z < 0:
            p.z = .012*(exp(p.z/.012)-1)
        return p

    def leaf(t,f):
        p = surface(t,2*f-1)
        uv.append((f,t))
        return (p,)

    blade.grid(93,19,leaf,False,True)
    top = painted('OakCurl',blade,uv,pigments(True),.84)
    # The petiole trails across the litter, continuous with the raised midrib.
    petiole = [V(v) for v in [(-1.16,.393,.012),(-1.127,.216,.023),(-1.107,.088,.028)]]
    ridge = petiole + [surface(i/92,0) for i in range(93)]
    rib.line(ridge,[.029-.026*i/(len(ridge)-1) for i in range(len(ridge))],6,
             lambda t,u: lerp(rgb('65351c'),rgb('e4bb84'),.25+.31*t+.16*cos(tau*u)))
    return [top,rib.build('OakMidrib',mat('Dry midrib',rough=.81))]


oak = oak_shelter()
export('oak-leaf',oak)


def mustard():
    stems, leaves, pod, uv = Geo(), Geo(), Geo(), []

    def axis(h):
        return Z*h + X*(.052*sin(h*2.8)) + Y*(.062*sin(h*3.01))

    rod(stems,[axis(i*.15) for i in range(15)],
        [.041-.0019*i for i in range(15)],'504628','b2ca54',8)

    # Follow the stem upwards from long-stalked cordate blades to narrow ones.
    for i in range(8):
        a = -.71 + 2.4*i
        d, side = spoke(a), spoke(a+pi/2)
        h = .69 + .157*i
        start = axis(h)
        node = start + d*(.405-.042*i)+Z*(.257-.015*i)
        rod(stems,[start,lerp(start,node,.5)+Z*.044,node],
            [.018,.014,.009],'59732e','9ec651')
        length = .79-.051*i
        width = length*(.682-.044*i)
        tilt, twist = .16+.038*i, R(-.19,.19)
        def blade(t,f):
            s = f*2-1
            r = abs(s)
            wave = (7*t+.027*sin(16*t+.6*i)+.036*s)*tau
            tooth = .939+.104*cos(wave)-.029*sin(2*wave)
            envelope = .012+sin(pi*t)**(.55+.023*i)*(1.37-.99*t)
            across = s*width*envelope*(1+(tooth-1)*r**2)
            back = (.296-.027*i)*r*r*exp(-((t-.169)/.24)**2)*envelope
            along = length*(t-back+.026*sin(wave)*r**3*sin(pi*t))
            z = length*(tilt*t+.184*sin(pi*t)-.284*t**3)
            z += twist*across + envelope*(.062*r-.082*r**3+.018*sin(wave)*r**2)
            z += .023*sin(t*13+i)*s + .014*exp(-s*s*100)
            uv.append((f,t))
            return (node+d*along+side*across+Z*z,)
        leaves.grid(29,7,blade,False,True)
    blades = painted('MustardLeaves',leaves,uv,pigments(False),.59)

    # Older fruit sit below the open flowers, angled out from the stem.
    for i in range(3):
        a = 2.4*i+.77
        d = spoke(a)
        p = axis(1.34+i*.133)
        base = p+d*.226+Z*.082
        tip = base+d*(.38-.042*i)+Z*(.573-.04*i)
        rod(stems,[p,lerp(p,base,.52)-Z*.026,base],[.016,.012,.013],'63862e','acc553')
        def silique(t,f):
            a = tau*f
            r = .025*(1+.104*cos(4*a)+.066*sin(t*60))*(1-.8*t**9)
            u,v = basis(tip-base)
            p = lerp(base,tip,t)+d*(.043*sin(pi*t))+(u*cos(a)+v*sin(a))*r
            return p, lerp(rgb('5b862a'),rgb('bad550'),.25+.46*t+.23*cos(4*a))
        stems.grid(12,8,silique)

    # Short raceme. Show six anthers and four white blades on each open flower.
    for i in range(7):
        a = i*2.4+.6
        d = spoke(a)
        start = axis(1.832+.038*i)
        head = start + d*(.294-.021*i) + Z*(.214+.005*i+.032*sin(4*i))
        w = (Z+d*(1.16-.125*i)).normalized()
        rod(stems,[start,lerp(start,head,.65)-Z*.034,head],[.014,.011,.019],'68912d','afce57')
        stems.ball(head-w*.016,(.038,.038,.047),w,6,4,rgb('86ac3b'))
        u,v = basis(w)
        spin = R(0,tau)
        for j in range(4):
            b = spin+j*pi/2
            along, across = u*cos(b)+v*sin(b), v*cos(b)-u*sin(b)
            length = R(.133,.163)*(1-.033*i)
            rise = R(.03,.065)
            def petal(t,f):
                s = 2*f-1
                span = (.11+.96*sin(t*pi*.84)**.84)*(.224+.32*t)
                r = length*(.066+t-.152*t**5*s*s+.012*s*sin(9*t+b))
                p = head+along*r+across*(span*s*length)+w*(rise*t+.014*s*s+.009*sin(pi*t)+.004*s*sin(b+6*t)+.002*cos(9*s))
                colour = lerp(rgb('b5c64a'),rgb('fffefa'),smooth(.009,.54,t))
                return p, colour*(.937+.046*cos(9*s)+.028*sin(4*t+b))
            stems.grid(7,6,petal,False,True)
        stems.ball(head+w*.021,(.019,.019,.035),w,6,4,rgb('c0d45e'))
        for k in range(6):
            b = spin+k*tau/6
            point = head+(u*cos(b)+v*sin(b))*.03+w*(.04 if k%3 else .029)
            stems.ball(point,(.007,.007,.017),w,4,4,rgb('f6cd51'))

    for i in range(12):
        d = spoke(i*2.4)
        w = (Z+d*(.89-.053*i)).normalized()
        p = axis(2.045)+d*(.128-.0096*i)+Z*(.136+.004*i)
        rod(stems,[axis(2.018),p],[.011,.014],'648e35','b8cf65',4)
        stems.ball(p,(.034,.034,.054),w,6,4,rgb('90b541'))
        stems.ball(p+w*.032,(.028,.028,.039),w,6,4,rgb('fcf9df' if i<6 else 'd5e895'))

    # Same origin-to-jaw contract as cuckooflower. The lower fruits bend
    # down to ground level for the game and are consumed individually.
    def fruit(t,f):
        a = tau*f
        swelling = smooth(.21,.33,t)*(1-smooth(.87,1,t))
        r = (.013+.019*swelling)*(1+.125*cos(4*a)+.064*sin(t*79))
        p = Z*t+Y*(.139*sin(pi*t))+spoke(a)*r
        return p, lerp(rgb('476c22'),rgb('cade5e'),.16+.66*t+.16*cos(4*a))
    pod.grid(19,8,fruit)
    pod.ball(Z,(.014,.014,.017),Z,6,4,rgb('e4d78a'))
    green = mat('Jack by the hedge',rough=.55)
    return [stems.build('GarlicMustard',green),blades,pod.build('SiliqueArm',green)]


plant = mustard()
export('garlic-mustard',plant)

# Arrange an editable study once the exports are safely at their own origins.
for obj in oak:
    obj.location.x = -1.55
for obj in plant:
    obj.location.x = 1.74
plant[-1].rotation_euler.x = 1.08
plant[-1].scale.z = .78
bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_location = (0,0,1)
        view.region_3d.view_distance = 7.5
        view.region_3d.view_rotation = V((-.29,-1,-.39)).to_track_quat('-Z','Y')
        view.overlay.show_overlays = False
        view.shading.type = 'MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Under the oak.blend'),compress=True)
