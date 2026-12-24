"""Build the refined Orange-tip in the existing, unchanged Meadow light setting.
Run with Blender 4.5 LTS. The input .blend supplies the exact fruit, bud and lights.
"""
from pathlib import Path
from math import pi, tau, exp, sin, cos, sqrt, atan2
import random
import sys
import bpy
from mathutils import Vector as V
import math

here = Path(__file__).resolve().parent
scene = bpy.context.scene
unit = .008
argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
preview = 'test' in argv
before = 'before' in argv
def find(prefix):
    return next(ob for ob in scene.objects if ob.name.startswith(prefix))
def point_camera(cam, aim, offset, lens, f):
    cam.data.lens = lens
    cam.data.dof.aperture_fstop = f
    cam.location = (V(aim)+V(offset))*unit
    cam.data.dof.focus_distance = V(offset).length*unit
    cam.rotation_euler = (-V(offset)).to_track_quat('-Z','Y').to_euler()
    return cam

wide = scene.camera
face = find('02   Head study')
point_camera(face, (.265,-.116,.178), (.16,-5.94,.39), 117, 24)
profile = face.copy()
profile.data = face.data.copy()
face.users_collection[0].objects.link(profile)
profile.name = profile.data.name = "05   Larva on the silique"
point_camera(profile, (-1.19,-.13,-.562), (-.54,-11,1.17), 84, 12)
scene.render.resolution_x, scene.render.resolution_y = (900,576) if preview else (1800,1152)
scene.cycles.samples = 5 if preview else 22
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .026
scene.render.threads_mode = 'FIXED'
scene.render.threads = 4
bpy.context.preferences.filepaths.save_version = 0

sys.dont_write_bytecode = True
sys.path.insert(0, str(here))
import orange_forms as forms
from orange_forms import X, Y, Z, rgb, lerp, smooth, mat, basis, Geo, cubic, pod, podR
from bisect import bisect_right
from functools import lru_cache

rand = random.Random(10377)
R = rand.uniform
# The old mesh is replaced only in memory. Keep the exact bite anchor, lights
# and both plants from the source file, even when the larva is rebuilt.
col = forms.coll = next(c for c in scene.collection.children if c.name.startswith('02   '))
root = find('Anthocharis cardamines')
contact = find('Bite_01').location.copy()
if not before:
    for obj in list(col.objects):
        if obj.type == 'MESH':
            bpy.data.objects.remove(obj, do_unlink=True)

def build(g, label, material):
    obj = g.build(label,material)
    obj.parent = root
    return obj

# A very short scattering distance keeps the small dark pinacula readable.
def cuticle(label, roughness, grain, radius, strength):
    m = mat(label, rough=roughness, bump=grain, scale=112)
    tree = m.node_tree
    bs = tree.nodes['Principled BSDF']
    bs.inputs['Subsurface Weight'].default_value = strength
    bs.inputs['Subsurface Scale'].default_value = radius * unit
    bs.inputs['Subsurface Radius'].default_value = (.69,1,.42)
    bs.inputs['Specular IOR Level'].default_value = .31
    # Two scales of mottling, continuous across the ventral seam.
    tex = tree.nodes.get('Texture Coordinate')
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.location = (-980,590)
    noise.inputs['Scale'].default_value = 21
    noise.inputs['Detail'].default_value = 4.3
    mix = tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.location = (-280,380)
    mix.inputs[0].default_value = .54
    tones = tree.nodes.new('ShaderNodeValToRGB')
    tones.location = (-705,620)
    tones.color_ramp.elements[0].position = .28
    tones.color_ramp.elements[0].color = (.41,.55,.33,1)
    tones.color_ramp.elements[1].position = .71
    tones.color_ramp.elements[1].color = (1.30,1.20,1.39,1)
    tree.links.new(tex.outputs['Object'],noise.inputs['Vector'])
    tree.links.new(noise.outputs['Fac'],tones.inputs['Fac'])
    tree.links.new(tones.outputs[0],mix.inputs[2])
    tree.links.new(bs.inputs['Base Color'].links[0].from_socket,mix.inputs[1])
    tree.links.new(mix.outputs[0],bs.inputs['Base Color'])
    return m

# Tail to head. Different segment lengths and secondary fold counts avoid
# repeating a uniform corrugation. The 13 intervals include the short A9.
bounds = [0,.073,.121,.19,.265,.347,.431,.516,.609,.704,.786,.86,.931,1]
labels = ['A10','A9','A8','A7','A6','A5','A4','A3','A2','A1','T3','T2','T1']
folds = [4,3,5,5,5,5,5,5,5,5,4,4,4]
def station(i,f):
    return lerp(bounds[i],bounds[i+1],f)

def axis(t):
    x = -2.96+3.48*t
    # The abdomen sinks between grips. The thorax rises and then bends
    # towards the bud. A small lateral arch makes the near flank visible.
    lift = .388*smooth(.716,1.033,t)**1.64
    return pod(x) + V((-.095+.022*sin(3*pi*t),
                        -.036*sin(2.8*pi*t)+.017*sin(5.6*pi*t),
                        .229+.043*sin(pi*t)+.011*sin(6*pi*t+.7)+lift))

@lru_cache(maxsize=2200)
def frame(t):
    d = (axis(t+.0002)-axis(t-.0002)).normalized()
    u,v = basis(d)
    return axis(t), d,u,v

dorsal, side, lower, chalk, honey, mint = map(rgb,
    ['a5c449','70aba0','739539','fffce4','dae160','c0e6be'])
def surface(t,a,paint=False):
    p,d,u,v = frame(t)
    i = max(0,min(12,bisect_right(bounds,t)-1))
    f = (t-bounds[i])/(bounds[i+1]-bounds[i])
    s,c = sin(a),cos(a)
    # Folds curve beneath each segment. Fade them across the stripe.
    flank = exp(-((s+.22)/.31)**2)
    g = f + .065*sin(pi*f)*sin(2*a+2*i)+.044*s+.015*sin(a*5+19*t)
    ruffle = g*folds[i]+.073*sin(3*a+8*t)
    seam = exp(-24*sin(pi*g)**2)
    wrinkle = (.5+.5*cos(tau*ruffle))**3
    taper = (.57+.43*smooth(-.018,.218,t))*(1-.176*smooth(.64,1,t))
    cap = sqrt(max(.00003,1-max(0,1-t/.046)**2))
    rad = .194*taper*cap*(1+.041*sin(4*pi*t)-.018*cos(11*pi*t))
    rad *= (1 - (.056+.012*s)*seam - .049*wrinkle*(1-.73*flank)
            +.025*sin(pi*f)**2+.005*sin(18*a+t*127)+.009*sin(a*5-35*t))
    rad *= 1-.278*smooth(.975,1,t)
    bulge = .078*exp(-((s+.53)/.21)**2)*sin(pi*f)**2
    n = c*u+s*v
    collar = smooth(.947,.999,t)
    q = p+collar*d*(.008*cos(2*a)+.012*s+.004*sin(4*a)) +rad*((1+bulge)*c*u+(.96 if s>0 else .90)*s*v)
    if not paint:
        return q,n
    # A thin interrupted chalk wash bleeds up between the olive folds.
    h = s+.022*sin(89*t)+.032*sin(28*t)+.014*sin(136*t+5*a)
    pale = smooth(-.585,-.40,h)*(1-smooth(-.22,-.05,h))
    flecks = max(0,cos(tau*ruffle+1.7))**2 * smooth(-.19,.04,h)*smooth(.59,.03,h)
    colr = lerp(lower,side,smooth(-.71,-.22,h))
    colr = lerp(colr,dorsal,smooth(.04,.86,h))
    colr = lerp(colr,mint,.34*flecks+.38*wrinkle*smooth(-.4,.42,h))
    colr = lerp(colr,chalk,pale*(.94-.19*seam))
    colr = lerp(colr,honey,.22*seam+.16*exp(-((h-.94)/.09)**2))
    colr = lerp(colr, mint, .72*exp(-((t-.990)/.005)**2))
    colr = lerp(colr, lower, .46*smooth(.991,1,t))
    return q,colr*(.97+R(-.075,.075)-.14*seam+.03*cos(a*26))

body,head,dots,bases,filaments,silver,pores,lips,eyes,jaws,tarsi,pads,claspers,feelers = [Geo() for _ in range(14)]
def seta(q,n,d,size,tilt=0):
    # Dark sockets, finer curved shafts and a few translucent terminal beads.
    length = size*R(2.9,7.7)
    end = q+length*(n-d*tilt)
    mid = q+length*(.60*n-.31*d*tilt)
    filaments.line([q-.001*n,mid,end],[size*.22,size*.135,.00026],5)
    if rand.random()<.22:
        silver.ball(end,R(.00125,.00225),n,6,5)

def sculpt_body():
    body.grid(877,112,lambda t,l:surface(t,tau*l,True))
    build(body,'Cuticle   ·   A10 to T1',skin)
    for i,count in enumerate(folds):
        for k in range(count):
            for j in range(31):
                a = tau*(j+R(-.20,.2)+.38*(k%2))/31
                if sin(a)<-.59: continue
                f = (k+R(.36,.72))/count
                # Follow the crests rather than distributing spots in a grid.
                f -= .065*sin(pi*f)*sin(2*a+2*i)+.044*sin(a)+.015*sin(a*5+19*bounds[i])
                t = station(i,f)
                if t<.018 or t>.987: continue
                q,n = surface(t,a)
                d = frame(t)[1]
                size = R(.0034,.0078)*(1.27 if j%5==0 else 1)
                bases.ball(q-n*.0013,(size*1.66,size*1.48,.0033),n,7,5)
                dots.ball(q+n*.001,(size,size*.97,.0035),n,8,5)
                if rand.random()<.73:
                    seta(q+n*.003,n,d,size,R(-.25,.65))
    # Nine paired spiracles. Two lips around a recessed, oval opening.
    for i in [2,3,4,5,6,7,8,9,12]:
        t = station(i,.61 if i!=12 else .43)
        for sign in (-1,1):
            h = -.026 if i==2 else -.116
            a = h if sign>0 else pi-h
            q,n = surface(t,a)
            _,d,u,v=frame(t)
            down = n.cross(d)
            scale = 1.18 if i in [2,12] else 1
            def rim(x,l):
                b=l*tau
                radial=(.0105*d*cos(b)+.015*down*sin(b))*scale
                return (q+radial*(1+.26*cos(x*tau))+n*(.003+.0028*sin(x*tau)),)
            pores.grid(9,20,rim)
            dots.ball(q+.002*n,(.008*scale,.013*scale,.0028),n,12,7)


def grip():
    # Sample the actual fluted pod at the inner face of each foot.
    for i in (0,4,5,6,7):
        for sign in (-1,1):
            t = station(i,.62+.055*sign)
            p,d,u,v = frame(t)
            x = p.x+(.035 if i else -.023)+R(-.013,.013)
            side_axis,up = basis(pod(x+.01)-pod(x-.01))
            a = .418 if sign>0 else pi-.418
            def skin_point(angle,offset):
                rr = podR(x)*(1+.09*cos(4*angle+.3))
                normal = side_axis*cos(angle)+up*sin(angle)
                return pod(x)+(rr+offset)*normal
            tip = skin_point(a,-.006)
            pad_normal = (tip-pod(x)).normalized()
            base = p+sign*.072*u-.055*v
            def lobe(f,l):
                mid = cubic(base,base+.068*sign*u-.09*v,tip+.049*pad_normal,tip,f)
                radius = (.089 if i else .086)*(1-.48*smooth(.18,.94,f))
                radius *= (1-.095*exp(-((f-.67)/.064)**2)+.03*sin(29*f))
                angle = l*tau
                out = lerp(sign*u,v,.75*f).normalized()
                rad = (d*cos(angle)*1.14+out*.70*sin(angle))*radius
                color=lerp(rgb('92ae52'),rgb('bbcc77'),smooth(.19,.72,f))
                color=lerp(color,rgb('696934'),.62*smooth(.76,.93,f))
                return mid+rad,color*(.94+.065*sin(28*f+1.4*sin(angle)))
            pads.grid(32,28,lobe,True,sign>0)
            claspers.ball(tip+pad_normal*.002,(.044,.024,.011),pad_normal,16,9)
            for j in range(-5,6):
                q=tip+d*(.0074*j)+pad_normal*.014
                tarsi.line([q,q-.014*v,q-.019*v-.007*pad_normal],[.0028,.0019,.00045],6)
    # Jointed thoracic legs. The last pair braces against the fruit.
    for i in (10,11,12):
        for sign in (-1,1):
            t = station(i,.47+.053*sign)
            p,d,u,v = frame(t)
            base=p-.082*v+.079*sign*u
            knee=base+.038*sign*u-.092*v-.014*d
            if i==10:
                tip=pod(p.x+.082)+.072*sign*Y+.075*Z
                knee+=.007*v
            else:
                tip=base+(.137 if i==12 else .106)*d-(.115 if i==12 else .134)*v+.013*sign*u
            ankle=lerp(knee,tip,.55)-.029*v
            for a,b,r,s in [(base,knee,.056,.035),(knee,ankle,.036,.021),(ankle,tip,.021,.014)]:
                pads.line([a,lerp(a,b,.24),lerp(a,b,.56),lerp(a,b,.82),b],[r*.84,r,s*1.36,s*1.18,s*.79],16,
                          lambda f,l:lerp(rgb('77903a'),rgb('cac96b'),.16+.5*f+.14*sin(tau*l)))
                pads.ball(b,(s*.93,s*.94,s*.89),d,12,8,rgb('a79548'))
            for k in range(5):
                q=lerp(knee,ankle,k*.18)+sign*u*(.031-k*.0025)
                seta(q,sign*u,d,.0032,.68)
            tarsi.line([tip,tip+.017*d,tip+.026*d-.011*v,tip+.022*d-.022*v],
                       [.013,.009,.005,.0005],10)
    build(pads,'Legs and prolegs   ·   T1–3, A3–6, A10',soft)
    build(claspers,'Articulations and contact pads',mat('Crochet pads','866333',.43))
    build(tarsi,'Claws and crochet combs',mat('Claw chitin','704013',.29))

def capsule():
    # Lay out the capsule from the bud backwards. The crown is bilobed and
    # overhangs the narrow retracted collar. Pigment follows the epicranial seam.
    d = V((.843,.033,.537)).normalized()
    u,v=basis(d)
    hd=contact-.175*d+.013*v-.03*u
    find('Head').location=hd
    cheek,apex,groove=map(rgb,['8ba949','cfdb71','435831'])
    def shell(a,h):
        f,y,z=sin(h),cos(a)*cos(h),sin(a)*cos(h)
        n=f*d+y*u+z*v
        split = exp(-(y/.083)**2)*smooth(.05,.75,z)
        face = exp(-((abs(y)-.39*max(0,.52-z))/.038)**2)*smooth(.28,.86,f)*smooth(.74,.41,z)
        q=hd+(.154*f-.019*z-.015*z*z)*d+.155*y*(1-.128*f-.08*z)*u+.147*z*(1-.131*f)*v
        q+=n*(.011*abs(y)-.014*split-.0035*face-.013*smooth(.57,1,-z))
        c=lerp(cheek,apex,.42+.42*z+.06*sin(17*a+5*h))
        c=lerp(c,groove,.57*split+.34*face)
        return q,n,c
    def plate(t,l):
        q,n,c=shell(tau*l,pi*(t-.5)*.99998)
        return q,c*R(.89,1.11)
    # A flared, folded membrane links the capsule to the last thoracic ring.
    def neck(t,l):
        a=tau*l
        p,n=surface(.989,a)
        p-=n*.006
        distal=hd-.052*d+.107*(cos(a)*u+sin(a)*v)
        height=.005*sin(3*pi*t+.24*sin(a*4))-.007*sin(pi*t)
        return lerp(p,distal,t)+n*height,lerp(rgb('7da551'),rgb('e1edb1'),.45+.38*cos(3*pi*t+.5))
    membrane=Geo()
    membrane.grid(28,112,neck)
    build(membrane,'Cervical membrane',skin)
    head.grid(96,136,plate)
    build(head,'Head capsule   ·   paired lobes and sutures',cuticle('Satin head capsule',.37,.22,.003,.095))
    for i in range(492):
        a=i*2.399963+R(-.043,.043)
        h=math.asin(2*(i+R(.18,.82))/492-1)
        q,n,c=shell(a,h)
        if n.dot(v)<-.61 or n.dot(d)<-.78 or n.dot(d)>.87:continue
        size=R(.0022,.0046)
        dots.ball(q,(size,size,.0021),n,7,5)
        if i%3==0:seta(q,n,d,size*1.12,R(-.54,.4))
    for sign in [-1,1]:
        # Five ocelli describe an arc, the sixth is offset.
        for f,z in [(.42,-.203),(.52,-.143),(.612,-.173),(.672,-.266),(.65,-.367),(.466,-.411)]:
            y=sign*sqrt(1-f*f-z*z)
            q,n,c=shell(atan2(z,y),math.asin(f))
            lips.ball(q,(.0098,.0098,.0038),n,14,9)
            eyes.ball(q+.002*n,(.0078,.0081,.0062),n,16,9)
        # Antennal bases, short distinct articles and terminal sensilla.
        q=hd+.102*d+sign*.081*u-.024*v
        k=q+.032*d+sign*.016*u+.003*v
        tip=k+.025*d+.014*v-.003*sign*u
        feelers.line([q,lerp(q,k,.6),k,lerp(k,tip,.22),tip],[.017,.014,.009,.010,.005],14)
        lips.ball(tip,.0055,d,10,7)
        filaments.line([tip,tip+.025*d,tip+.031*d+.009*v],[.0021,.0014,.00025],6)
        q=hd+.113*d-.061*v+.036*sign*u
        b=contact-.012*d+.013*sign*u
        jaws.line([q,q+.027*d,lerp(q,b,.73),b,b+.019*d+.012*v],
                  [.028,.029,.021,.014,.002],18)
        lips.ball(q-.018*v,(.026,.024,.046),d,15,9)
        for j in range(3):
            p=q+(.035+j*.008)*d-.018*v+.013*sign*u
            seta(p,-v,d,.004,-.9)
    feelers.ball(hd+.139*d+.003*v,(.057,.024,.028),d,20,12)
    build(feelers,'Labrum and short antennae',mat('Pale horn','b3b94e',.42,.13,.08))
    build(eyes,'Six stemmata per side',mat('Polished stemmata','151620',.14))
    build(jaws,'Paired mandibles',mat('Amber mandibles','603014',.34,.13))
    build(lips,'Eye rims and palps',mat('Olive eye rims','796c28',.43))

if not before:
    skin=cuticle('Powdered cuticle',.51,.3,.004,.12)
    soft=cuticle('Flexed prolegs',.52,.22,.004,.10)
    sculpt_body()
    grip()
    capsule()
    build(dots,'Pinacula and spiracle centres',mat('Chalk brown','352a26',.44))
    build(pores,'Spiracles   ·   T1 and A1–8',mat('Peritremes','9a6129',.4))
    build(bases,'Pale tubercles',mat('Wax bloom','e7f2d4',.52,.09,.19))
    build(filaments,'Curved setae',mat('Backlit hairs','e5e2ba',.34,trans=.22))
    build(silver,'Setal tips',mat('Glints','f3f4df',.24,trans=.23))
    bpy.context.view_layer.update()

scene.camera = profile
scene.render.threads_mode = 'AUTO'
scene.render.filepath = '//Silique.png'
scene.render.use_file_extension = True
if not preview and not before and 'nosave' not in argv:
    scene['Study'] = "Silique | Orange-tip late instar"
    for block in list(bpy.data.meshes):
        if not block.users:
            bpy.data.meshes.remove(block)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Silique.blend'),compress=True)

views = {'face':(face,'At the bud'), 'profile':(profile,'Silique'), 'wide':(wide,'Meadow feeding')}
for key in [a for a in argv if a in views] or ['face','profile','wide']:
    scene.camera,name = views[key]
    if before: name = 'Earlier ' + name
    if preview: name = 'draft-' + name
    scene.render.filepath = str(here/(name+'.png'))
    bpy.ops.render.render(write_still=True)
