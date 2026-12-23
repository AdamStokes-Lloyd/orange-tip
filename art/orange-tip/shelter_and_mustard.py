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
        light += .28*np.exp(-(line/w)**2)-.115*np.exp(-((line-w*1.52)/w)**2)
        for k in range(1,5):
            fork = r-k*.178
            for side in (-1,1):
                f = line - side*fork*(.24+.02*k)
                light += .15*np.exp(-(f/.0026)**2)*np.clip(1-fork*2,0,1)*(fork>0)
    light -= np.clip((r-.937)*3.4,0,.22)
    if oak:
        # Bleached patches, wet edges, freckles of decay and papery seams.
        pale = np.clip(.43+.22*mottle+.18*np.sin(9*t+2*s)+.17*r,0,1)
        light -= .33*np.clip(fibre+.49*mottle-1.31,0,1)
        light -= .21*np.exp(-((t+.031*np.sin(9*s)-.24)/.005)**2)
        dark, bright = (103,55,34),(218,170,112)
    else:
        pale = np.clip(.22+.42*r+.27*t+.13*mottle,0,1)
        dark, bright = (24,63,32),(132,176,63)
    return (np.array(dark)+(np.subtract(bright,dark))*pale[:,:,None])*light[:,:,None]


def oak_shelter():
    # The stalk doubles back around the stick at local +Z in the game.
    # An asymmetrical crosswise roll creates two different entrances.
    blade, wood, uv = Geo(), Geo(), []
    def surface(t,s):
        r = abs(s)
        side = 1 if s>0 else -1
        phase = tau*((t-.146-.012*side)/.157) + .27*sin(14*t+side)
        lobes = .864+.158*cos(phase)-.021*cos(2*phase)+.021*sin(t*44+2*side)
        width = (.024+1.99*sin(pi*t)**.54)*(.86+(lobes-.86)*r**.95)
        # Chips around the outermost margin retain a continuous top surface.
        chips = .009*sin(212*t+side)+.013*sin(81*t-side)
        for centre in ([.37,.655,.831] if side>0 else [.27,.593,.76]):
            chips -= .059*exp(-((t-centre)/.011)**2)
        w = width*(1+chips*r**5)
        roll = .98+.28*sin(t*5+.6)+.156*side
        arc = roll*r
        x = .12*sin(6*t)*sin(pi*t) + side*w*sin(arc)/roll
        y = -1.36 + 3.65*t - .1394*sin(tau*t)
        sweep = r*r*(.043*sin(phase)+.024*sin(15*t+side)+.09*sin(pi*t))
        z = .858+.85*sin(pi*t)**.75 + .106*sin(5*t)
        z -= w*(1-cos(arc))/roll*.71
        z += r*.104*sin(9*t+side)+.068*r**4*sin(37*t+side)
        z += .091*smooth(.79,1,r)*sin(20*t+side*.85) + .052*r*r*cos(phase)
        z += .024*sin(27*t+9*s)*r+.016*exp(-abs(s)*39)
        # Turn the free end upwards and draw the near rim into a tighter curl.
        z += .29*smooth(.865,1,t)
        x -= side*.042*r**5*sin(pi*t)
        # Ramp the edge detail out at the tip to avoid any folded-back triangles.
        taper = smooth(0,.063,min(t,1-t))
        y += sweep*taper
        z = z*taper+(.883+.85*sin(pi*t)**.75+.106*sin(5*t)+.29*smooth(.865,1,t))*(1-taper)
        # Let the rolled lobes approach the clearance plane gradually.
        if z < .91:
            z = .72 + .19*exp((z-.91)/.19)
        return V((x,y,z))
    def leaf(t,f):
        uv.append((f,t))
        return (surface(t,2*f-1),)
    blade.grid(91,19,leaf,False)
    top = painted('OakCurl',blade,uv,pigments(True),.79)
    # Cast bark and raised ridge as a single mesh. Below the entrance the
    # supporting wood lies inside the collision circle (radius 0.14).
    centre = -Y*1.188
    points = [centre+V(v) for v in [
        (0,0,-.02),(.005,.006,.17),(-.023,.018,.33),(-.036,.002,.52),
        (.008,-.019,.66),(.037,-.053,.79),(.03,-.146,.84),(.006,-.178,.899)]]
    wood.line(points,[.122,.114,.091,.095,.079,.062,.054,.031],10,
              lambda t,u: lerp(rgb('261811'),rgb('966f42'),.30+.31*t+.205*sin(25*u)+.17*cos(44*u+t*4)))
    # Slivers of lifting bark, kept close to the bent sapwood.
    for i in range(7):
        d = spoke(i*tau/7)
        strip = [p+d*w for p,w in zip(points[:5],[.113,.109,.087,.09,.074])]
        rod(wood,strip,[.006,.009,.008,.01,.003],'2c2518','75513a',3)
    rod(wood,[points[4],V((-.12,-1.19,.74)),V((-.264,-1.17,.977)),V((-.36,-1.11,1.065))],
        [.056,.046,.031,.009],'493020','a27f50')
    ridge = [surface(i/48,0) for i in range(49)]
    wood.line(ridge,[.028-.024*i/48 for i in range(49)],6,
              lambda t,u: lerp(rgb('885332'),rgb('f0c68c'),.11+.34*t+.23*cos(tau*u)))
    return [top,wood.build('OakSupport',mat('Weathered wood',rough=.83))]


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
