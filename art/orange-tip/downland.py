"""Blender 4.5. Chalk grassland adults and plants. Pass names after --, e.g. -- male fescue."""
from pathlib import Path
from math import sin, cos, tau, pi
import random
import sys
import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, Y, Z
from plant_export import models, export
import adult_orange_tips as adult


def unstamped():
    # Leave the names of local folders out of the captures.
    render = bpy.context.scene.render
    for name in ('filename','date','time','hostname','render_time'):
        setattr(render,'use_stamp_'+name,False)


def keep(name):
    # Save the editable scene, again without any local folders inside it.
    scene = bpy.context.scene
    scene.render.filepath = '//downland/'
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b'//'
    for image in bpy.data.images:
        for packed in image.packed_files:
            # Fill the field first, or the old path stays behind the end of the new one.
            packed.filepath = '-'*1000
            packed.filepath = image.filepath
    bpy.ops.wm.save_as_mainfile(filepath=str(here/(name+'.blend')),compress=True)


def capture(name, position, focus, width):
    scene = bpy.context.scene
    unstamped()
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4
    scene.cycles.max_bounces = 2
    scene.render.resolution_x,scene.render.resolution_y = 640,520
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 95
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.new('Summer')
    scene.world.color = (.31,.39,.36)
    for pos,power,size in [((-2,-2,4),360,3),((2,2,1),140,2)]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        light = bpy.context.object
        light.data.energy,light.data.size = power,size
        light.rotation_euler = (V(focus)-V(pos)).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.camera_add(location=position)
    cam = scene.camera = bpy.context.object
    cam.rotation_euler = (V(focus)-V(position)).to_track_quat('-Z','Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = width
    scene.render.filepath = str(here/'downland'/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)


def outline(fore):
    arcs = [
        [(0,.04),(.26,.36),(.68,.635),(.91,.643)],
        [(.91,.643),(1.025,.642),(1.028,.508),(.988,.299)],
        [(.988,.299),(.945,.086),(.85,-.045),(.686,-.049)],
        [(.686,-.049),(.446,-.04),(.225,.002),(0,-.056)]
    ] if fore else [
        [(0,.033),(.39,.118),(.607,.057),(.755,-.06)],
        [(.755,-.06),(.874,-.15),(.784,-.431),(.628,-.565)],
        [(.628,-.565),(.461,-.705),(.276,-.651),(.162,-.471)],
        [(.162,-.471),(.08,-.31),(.05,-.2),(0,-.056)]
    ]
    return [forms.cubic(*map(np.array,arc),i/9) for arc in arcs for i in range(9)]


def atlas(male):
    # Hand placed intervein fields, from root to distal chevrons.
    n = 416
    rng = np.random.default_rng(731)
    img = np.empty((2*n,2*n,3),dtype='f')
    v,u = np.mgrid[:n,:n].astype('f')/(n-1)
    x = 1.1*u-.04
    for fore in (False,True):
        y = .87*v-(.13 if fore else .71)
        cells = [
            (.257,.181,.151,.084,.58),(.475,.105,.129,.052,.12),
            (.502,.021,.092,.031,.02),(.412,.192,.1,.04,.19),
            (.593,.411,.125,.065,.48),(.627,.353,.119,.043,.37),
            (.704,.271,.102,.045,.16),(.73,.17,.097,.052,.07),
            (.819,.463,.052,.029,.26),(.776,.522,.048,.02,.34),
            (.922,.423,.045,.026,.11),(.883,.564,.041,.023,.38)
        ] if fore else [
            (.267,-.095,.131,.071,-.33),(.506,-.09,.1,.043,-.12),
            (.55,-.179,.143,.052,-.32),(.522,-.266,.126,.053,-.51),
            (.424,-.348,.119,.057,-.8),(.337,-.394,.1,.048,-.96),
            (.254,-.424,.087,.041,-1.16),(.157,-.312,.178,.048,-1.19)
        ]
        eyes = [(.797,.43,.033)] if fore else [
            (.665,-.145,.031),(.644,-.213,.033),(.545,-.399,.026),
            (.488,-.448,.039),(.415,-.487,.031),(.339,-.511,.024)]
        rim = [( .985,.49),(.974,.39),(.955,.29),(.922,.19),(.878,.09),
               (.812,.018),(.737,-.018)] if fore else [
            (.772,-.12),(.768,-.214),(.736,-.313),(.689,-.406),
            (.621,-.495),(.539,-.554),(.449,-.593),(.355,-.59),(.262,-.544)]
        jitter = rng.normal(0,.003,x.shape)+.002*np.sin(148*y+31*x)
        for lower in (False,True):
            cream = np.array([249,245,222] if male else [255,241,205])
            ink = np.array([37,31,32] if male else [48,37,32])
            if lower:
                ink = np.array([80,80,77] if male else [129,99,67])
            field = np.zeros_like(x)
            def patch(cx,cy,a,b,angle,p=2.35):
                dx,dy = x-cx+jitter+.008*np.sin(54*y+11*x),y-cy+jitter*.7
                r = abs((dx*cos(angle)+dy*sin(angle))/a)**p
                r += abs((dy*cos(angle)-dx*sin(angle))/b)**p
                np.maximum(field,np.clip(2-1.6*r,0,1),out=field)
            for cx,cy,a,b,angle in cells:
                patch(cx,cy,a*(1.18 if lower else 1),b*(1.21 if lower else 1),angle)
            for i,(cx,cy) in enumerate(rim):
                angle = -.03-i*(.145 if fore else .227)
                patch(cx,cy,.061 if lower else .026,.037 if lower else .014,angle)
                patch(cx+.032*cos(angle),cy+.032*sin(angle),.012,.022,angle)
            if lower:
                # Broken median band and the veins radiating out to the fringe.
                r = np.hypot(x,y*1.12)+jitter
                scallop = abs(np.sin(22*np.arctan2(y,x)))
                field = np.maximum(field,np.clip((abs(r-.455+.043*scallop)-.06)*19,0,.81))
                band = r+.047*scallop-(.774 if not fore else .93)
                field *= np.clip((abs(band)-.008)*64,.12,1)
                field *= np.clip((abs(r-.47+.044*scallop)-.009)*42,.22,1)
            for cx,cy in rim:
                line = abs(x*cy-y*cx+jitter*.35+.009*np.sin(7*x))
                field *= np.clip(line*178,.11 if lower else .17,1)
            col = ink+(cream-ink)*field[:,:,None]
            for cx,cy,r in eyes:
                dist = np.hypot(x-cx,y-cy)+jitter*.32
                for scale,tone in [(1.49,cream), (1.12,[58,43,36]),(.52,[27,24,24]),(.22,[211,220,222])]:
                    alpha = np.clip((scale*r-dist)*445+.5,0,1)
                    col += (np.array(tone)-col)*alpha[:,:,None]*(1 if lower else .14)
            grain = rng.normal(0,4,x.shape)+2*np.sin(179*np.arctan2(y,x))
            img[n*lower:n*(lower+1),n*fore:n*(fore+1)] = col+grain[:,:,None]
    return img


def butterfly(sex):
    male = sex=='male'
    pigment = mat('Fur and cuticle',rough=.62)
    adult.body(male,pigment)
    adult.legs(pigment)
    adult.tongue(pigment)
    parts = adult.wings(male,atlas,outline,'Marbled White scales')
    name = 'marbled-white-'+sex
    bpy.ops.export_scene.gltf(filepath=str(models/(name+'.glb')),
        export_animations=False,export_vertex_color='ACTIVE')
    # Cycles ignores viewport backface culling. Isolate each coincident
    # surface for review, restoring both in the editable source.
    def isolate(below):
        for obj in parts:
            if obj.type != 'MESH':
                continue
            keys = obj.data.shape_keys.key_blocks
            for i,p in enumerate(keys['Basis'].data):
                p.co = originals[obj.name][i] if below == (i>=len(obj.data.vertices)//2) else (0,0,0)
            obj.data.update()
    originals = {o.name:[v.co.copy() for v in o.data.vertices] for o in parts if o.type=='MESH'}
    isolate(False)
    capture(name,(0,-.46,4),(0,.026,0),2.32)
    for obj in parts:
        if obj.type == 'MESH':
            for i,p in enumerate(obj.data.shape_keys.key_blocks['Basis'].data):
                p.co = originals[obj.name][i]
            obj.data.update()
    keep('Marbled White '+sex)
    scene = bpy.context.scene
    isolate(True)
    scene.world.color = (.64,.66,.62)
    scene.camera.location = (0,-.4,-4)
    scene.camera.rotation_euler = (V((0,.026,0))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(here/'downland'/(name+'-below.jpg'))
    bpy.ops.render.render(write_still=True)


def setting(night=False):
    # A plain sward under July sun, or a high moon and a blue sky.
    scene = bpy.context.scene
    unstamped()
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x,scene.render.resolution_y = 640,560
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 92
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Moonlit sky' if night else 'July sky')
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes['Background']
    sky.inputs['Color'].default_value = (.055,.085,.17,1) if night else (.50,.63,.74,1)
    sky.inputs['Strength'].default_value = .62 if night else .8
    bpy.ops.object.light_add(type='SUN')
    lamp = bpy.context.object
    lamp.name = 'Moon' if night else 'Sun'
    lamp.data.energy = 1.25 if night else 3
    lamp.data.angle = .03 if night else .06
    lamp.data.color = (.58,.72,1) if night else (1,.93,.8)
    lamp.rotation_euler = V((.52,.55,-1)).to_track_quat('-Z','Y').to_euler()
    turf = Geo()
    turf.grid(2,2,lambda t,f:(V((90*t-45,90*f-45,0)),),False)
    turf.build('Turf',mat('Turf','59653a',.95))
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object


def view(name, position, focus, lens=50):
    scene = bpy.context.scene
    cam = scene.camera
    cam.location = position
    cam.rotation_euler = (V(focus)-V(position)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens = lens
    scene.render.filepath = str(here/'downland'/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)


def ray(a):
    return V((cos(a),sin(a),0))


def strip(g, pts, width, across, colour):
    # A flat tapering blade that ends in a point.
    k = len(g.v)
    n = len(pts)-1
    for i,p in enumerate(pts[:-1]):
        w = across*width*(1-(i/n)**2)*.5
        g.pt(p-w,colour(i/n))
        g.pt(p+w,colour(i/n)*.88)
        if i:
            g.f.append((k+2*i-2,k+2*i-1,k+2*i+1,k+2*i))
    g.pt(pts[-1],colour(1))
    g.f.append((k+2*n-2,k+2*n-1,k+2*n))


def fescue():
    rand = random.Random(2107).uniform
    g = Geo()
    shade,blue,sage,tip = map(rgb,['445c49','68907a','8ba877','ccd096'])
    russet,straw,bleached = map(rgb,['80553f','b39a63','ddcc9b'])

    def tint(tones, t):
        u = min(t*(len(tones)-1),len(tones)-1.001)
        return tones[int(u)].lerp(tones[int(u)+1],u%1)

    def leaf(foot, a, lean, curl, length, width, tones, steps, veer=0):
        # Steps along an arc that keeps bending over, and drifts to one side.
        pts = [foot]
        for i in range(steps):
            t = (i+.5)/steps
            tilt = min(1.6,lean+curl*t**1.25)
            pts.append(pts[-1]+(Z*cos(tilt)+ray(a+veer*t)*sin(tilt))*length/steps)
        twist = rand(-.95,.95)
        across = (Z.cross(ray(a))*cos(twist)+ray(a)*sin(twist)).normalized()
        strip(g,pts,width,across,lambda t:tint(tones,t))

    count = 252
    for i in range(count):
        r = ((i+.5)/count)**.5
        a = i*2.39996+rand(-.3,.3)
        # The inner leaves stand up. The outer ones arch over above the rim.
        foot = ray(a)*.16*r-Z*.01
        lean = .02+.33*r*rand(.4,1.25)
        curl = (.12+1.52*r*r)*rand(.45,1.35)
        length = (1.34-.4*r)*rand(.76,1.05)
        green = blue.lerp(sage,rand(0,1))*rand(.8,1.2)
        sheath = russet.lerp(straw,rand(0,1))*(.5+.45*r)
        end = bleached if i%8 == 0 else green.lerp(tip,rand(.2,.85))
        leaf(foot,a,lean,curl,length,rand(.013,.021),
             [sheath,shade.lerp(green,.35),green*.92,green,end],4 if r > .62 else 3,rand(-.6,.6)*(1.3-r))
    # Last year's leaves: a slumped skirt round the crown, then thatch on the ground.
    for i in range(63):
        a = i*2.39996+.3
        low = i%3
        tones = [russet.lerp(straw,rand(.2,.8)),straw*rand(.75,1),straw.lerp(bleached,rand(0,.5))]
        if low:
            leaf(ray(a)*rand(.1,.17)+Z*.022,a+rand(-.6,.6),rand(1.38,1.54),rand(0,.05),
                 rand(.26,.5),rand(.011,.017),tones,2,rand(-.9,.9))
        else:
            leaf(ray(a)*rand(.13,.17)+Z*rand(0,.05),a,rand(.4,.7),rand(1,1.4),
                 rand(.2,.33),rand(.010,.014),tones,4,rand(-.9,.9))

    green,wine,plum,husk = map(rgb,['7f9560','8b5a55','6d4058','c08f82'])
    for i in range(6):
        a = i*2.39996+.7
        out = ray(a)
        side = Z.cross(out)
        height = (2.27,1.93,2.13,1.84,2.04,1.74)[i]
        reach = rand(.2,.4)
        def culm(t):
            return out*(.05+reach*t**1.9)+Z*height*(t-.02*t**6)
        g.line([culm(t) for t in (0,.34,.62,.78,.9,1)],[.0125,.011,.009,.007,.005,.002],3,
               lambda t,l:green.lerp(wine,min(1,max(0,t*2.2-1.1))))
        # A narrow panicle. Its short branches hold the spikelets close and overlapping.
        for j in range(11):
            t = .775+.225*(j/10)**.9
            hand = 1 if j%2 else -1
            spread = .046*(1-j/10)**.7
            ear = (Z+out*rand(.05,.24)+hand*side*(.33-.2*j/10)*rand(.6,1.2)).normalized()
            p = culm(t-.025)
            q = culm(t)+hand*side*spread+out*rand(-.2,.5)*spread
            if j < 7:
                w = out*.0045
                k = len(g.v)
                g.pt(p-w,wine)
                g.pt(p+w,wine)
                g.pt(q+ear*.012,plum)
                g.f.append((k,k+1,k+2))
            size = rand(.115,.15)*(1-.2*j/10)
            b,c = forms.basis(ear)
            k = len(g.v)
            tone = plum.lerp(wine,rand(0,1))*rand(.85,1.25)
            g.pt(q-ear*.004,green.lerp(wine,.6))
            for m in range(3):
                d = b*cos(tau*m/3+j)+c*sin(tau*m/3+j)
                g.pt(q+ear*size*(.3+.11*m)+d*size*.105,[tone,tone*1.3,husk][m])
            g.pt(q+ear*size,husk.lerp(bleached,.3))
            for m in range(3):
                n = (m+1)%3
                g.f.extend([(k,k+1+n,k+1+m),(k+1+m,k+1+n,k+4)])
    obj = g.build('RedFescue',mat('Fescue',rough=.78))
    export('red-fescue',[obj])
    setting()
    view('red-fescue',(1.2,-4.9,1.5),(0,0,1.13),62)
    keep('Red fescue')


def knapweed():
    rand = random.Random(645).uniform
    g = Geo()
    moss,green,sage,rib = map(rgb,['3f5630','5f7a42','8c9f68','8b6a52'])
    umber,cocoa,fringe,straw = map(rgb,['261813','46301f','b28d63','77744a'])
    blush,orchid,mauve,magenta,violet,pollen = map(rgb,
        ['efcfe9','cf86cf','b45cb8','93388f','4a2160','efe3e2'])

    def leaf(foot, out, length, width, rise, droop):
        # A narrow blade folded along its midrib, with a shallow tooth or two.
        side = Z.cross(out).normalized()
        tone = green.lerp(sage,rand(0,.5))*rand(.82,1.1)
        n = 6
        k = len(g.v)
        for i in range(n):
            t = i/(n-1)
            p = foot+out*length*t+Z*length*(rise*t-droop*t*t)
            w = width*(.24+1.9*t)*(1-t)**.72*(1.13 if i%2 else .93)
            fold = Z*w*.38
            g.pt(p-side*w+fold,tone*.92)
            g.pt(p,tone.lerp(sage,.45))
            g.pt(p+side*w+fold,tone*1.06)
            if i:
                a = k+3*i
                g.f.extend([(a-3,a-2,a+1,a),(a-2,a-1,a+2,a+1)])

    def stem(pts, thick, swell=True):
        # Ribbed and stiff. It thickens a little just below the flower head.
        n = len(pts)-1
        g.line(pts,[thick*(1-.45*i/n)*(1.5 if swell and i == n else 1) for i in range(n+1)],6,
               lambda t,l:moss.lerp(sage,.25+.5*t).lerp(rib,.34 if round(l*6)%2 else 0))

    def head(top, axis, size, opened=1):
        # Everything is placed back from the middle of the top of the brush.
        axis = axis.normalized()
        b,c = forms.basis(axis)
        core = top-axis*size*(.77 if opened == 1 else .67)
        r = .26*size
        def round_(a):
            return b*cos(a)+c*sin(a)
        g.ball(core,(r*.97,r*.97,r*1.12),axis,9,6,umber)
        # Overlapping bracts, each ending in a dark comb with paler teeth.
        for row in range(5):
            h = -.80+.37*row
            many = (7,9,11,11,10)[row]
            for i in range(many):
                a = tau*(i+.5*(row%2))/many+rand(-.05,.05)
                out,along = round_(a),round_(a+pi/2)
                ring = (1-h*h)**.5
                foot = core+out*r*ring*1.03+axis*r*1.12*h
                climb = (axis*ring*1.12-out*h).normalized()
                w = r*(.12+.21*ring)
                tall = r*rand(.40,.50)
                tone = umber.lerp(cocoa,rand(0,1))
                k = len(g.v)
                g.pt(foot-along*w*.8,umber.lerp(straw,.32))
                g.pt(foot+along*w*.8,umber.lerp(straw,.2))
                # Three teeth of the comb, with notches between them.
                for hand,up,lift in ((1.25,.72,.10),(.42,.60,.05),(0,1.16,.12),(-.42,.60,.05),(-1.25,.72,.10)):
                    g.pt(foot+along*w*hand+climb*tall*up+out*r*lift,
                         tone if lift < .06 else tone.lerp(fringe,rand(.45,.85)))
                g.f.extend([(k,k+1,k+3),(k,k+3,k+5),(k+1,k+2,k+3),(k+3,k+4,k+5),(k,k+5,k+6)])
        # A brush of slender florets. Each tube splits into three lobes.
        count = round(108*(1 if opened == 1 else .5))
        base = core+axis*r*.72
        for i in range(count):
            u = ((i+.5)/count)**.5
            a = i*2.39996+rand(-.16,.16)
            out = round_(a)
            lean = (.05+1.62*u**1.3)*opened+rand(-.08,.08)
            root = base+out*r*.70*u
            way = axis*cos(lean*.55)+out*sin(lean*.55)
            aim = axis*cos(lean)+out*sin(lean)
            reach = size*(.60+.05*u)*rand(.86,1.1)*(1 if opened == 1 else .84)
            throat = root+way*reach*.56
            twist = rand(-.8,.8)
            across = (round_(a+pi/2)*cos(twist)+way.cross(round_(a+pi/2))*sin(twist)).normalized()
            pale = (1-u)*.62
            tube = mauve.lerp(blush,pale+rand(.05,.25))
            lobe = magenta.lerp(orchid,min(1,pale+rand(0,.62)))
            k = len(g.v)
            for q,w,tone in ((root,.013,tube.lerp(blush,.4)),(throat,.026,tube)):
                g.pt(q-across*size*w,tone)
                g.pt(q+across*size*w,tone*.93)
            g.f.append((k,k+1,k+3,k+2))
            for hand in (-1,0,1):
                g.pt(throat+(aim+across*hand*.34+way*.10*(1-abs(hand))).normalized()*reach*rand(.40,.52),lobe)
            g.pt(throat+way*size*.02,tube)
            g.f.extend([(k+2,k+7,k+4),(k+2,k+3,k+5),(k+7,k+3,k+6)])
        # Dark anther tubes stand clear of the lobes, some tipped with pollen.
        for i in range(24 if opened == 1 else 8):
            u = ((i+.5)/24)**.5
            a = i*2.39996+.5
            out = round_(a)
            lean = 1.15*u*opened
            aim = axis*cos(lean)+out*sin(lean)
            root = base+out*r*.6*u
            lo,hi = root+aim*size*.40,root+aim*size*rand(.64,.75)
            along = round_(a+pi/2)*size*.013
            k = len(g.v)
            g.pt(lo-along,violet)
            g.pt(lo+along,violet)
            g.pt(hi+along*.8,violet.lerp(magenta,.3))
            g.pt(hi-along*.8,violet.lerp(magenta,.3))
            g.pt(hi+aim*size*.055,pollen if i%2 else magenta)
            g.f.extend([(k,k+1,k+2,k+3),(k+3,k+2,k+4)])

    def bend(points, n=9):
        return [forms.cubic(*map(V,points),i/(n-1)) for i in range(n)]

    # The tallest head sits upright over the crown, where the butterfly lands.
    bloom = V((0,0,2))
    size = .34
    main = bend([(.03,.02,-.02),(.10,.05,.6),(-.05,.01,1.2),(0,0,2-1.04*size)],11)
    stem(main,.028)
    head(bloom,Z,size)
    heads = [(V((.43,-.13,1.66)),V((.44,-.18,1)),.30,1,main[4]),
             (V((-.40,.24,1.47)),V((-.42,.2,1)),.30,1,None),
             (V((-.15,-.31,1.17)),V((-.15,-.36,1)),.26,.42,None)]
    second = None
    for top,axis,size,opened,fork in heads:
        d = axis.normalized()
        end = top-d*size*(1.04 if opened == 1 else .94)
        if fork is None:
            fork = V((-.05,.03,-.02)) if second is None else second[3]
        flat = V((end.x-fork.x,end.y-fork.y,0))
        path = bend([fork,fork+flat*.5+Z*(end.z-fork.z)*.36,end-d*(end.z-fork.z)*.34,end],9)
        stem(path,.025 if fork.z < 0 else .019)
        head(top,axis,size,opened)
        if fork.z < 0:
            second = path
        # A small leaf in each fork, and one below each flower head.
        out = V((d.x,d.y,0)).normalized()
        if fork.z > 0:
            leaf(fork,(out+Z.cross(out)*.5).normalized(),.36,.050,.95,.45)
        for i in (4,6):
            leaf(path[i],ray(rand(0,tau)),rand(.19,.25),.034,1.15,.35)
    for i in (2,3,5,7,9):
        leaf(main[i],ray(1+i*2.4),.48-.032*i,.068-.0038*i,rand(.8,1.05),rand(.45,.6))
    leaf(second[1],ray(2.4),.44,.062,.8,.55)
    leaf(second[2],ray(4.9),.38,.054,.9,.5)
    # Longer leaves at the foot, on narrow stalks.
    for i in range(9):
        a = i*2.39996+.4
        rise = rand(.7,1.3)
        leaf(ray(a)*.03+Z*.02,ray(a),rand(.44,.62),rand(.062,.082),rise,rise-rand(.05,.4))
    obj = g.build('Knapweed',mat('Knapweed pigment',rough=.74))
    mark = forms.add('Bloom',None)
    mark.location = bloom
    mark.empty_display_size = .1
    mark.parent = obj
    obj['firstLight'] = mark['firstLight'] = True
    path = models/'knapweed.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),export_extras=True,
        export_animations=False,export_vertex_color='ACTIVE')
    print('knapweed',path.stat().st_size,'bytes',len(obj.data.loop_triangles),'triangles')
    setting()
    view('knapweed',(1.1,-4.4,1.75),(0,0,1.06),66)
    keep('Knapweed')
    view('knapweed-bloom',(.7,-1.6,2.5),(.05,0,1.86),70)


def build(asset):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    if asset in ('male','female'):
        butterfly(asset)
    elif asset == 'fescue':
        fescue()
    elif asset == 'knapweed':
        knapweed()
    else:
        raise ValueError(asset)


if __name__ == '__main__':
    for asset in sys.argv[sys.argv.index('--')+1:]:
        build(asset)
