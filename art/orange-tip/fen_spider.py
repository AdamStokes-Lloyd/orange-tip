"""Blender 4.5. The stretch-spider of the fen: one skinned mesh, with a bone for every hip and knee."""
from pathlib import Path
from math import sin, cos, acos, tau, pi
import random
import sys
import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, X, Y, Z
from plant_export import models, painted
from downland import setting, keep
from fen_plants import view

# Forward is Blender +Y and the origin is the middle of the body. For each pair of legs, front to
# back: the hip, the foot at rest, the lengths of thigh and shin, and the thickness.
LEGS = [((.056,.205,-.004),(.34,.72),.37,.50,.0200),
        ((.068,.160,-.006),(.53,.44),.33,.44,.0190),
        ((.068,.112,-.006),(.37,.00),.19,.26,.0155),
        ((.056,.068,-.004),(.42,-.45),.33,.43,.0182)]
STANDS = -.205
SIZE = 512


def curve(t, xs, ys):
    return float(np.interp(t,xs,ys))


def paint():
    """One picture for the whole spider: abdomen on the left, legs, then the front of the body."""
    rng = np.random.default_rng(1758)
    n = SIZE
    img = np.zeros((n,n,3),dtype='f')
    img[:] = (120,74,36)
    def mix(a, b, t):
        return a+(np.asarray(b,dtype='f')-a)*np.clip(t,0,1)[...,None]
    def bump(x, middle, wide):
        return np.clip(1-abs(x-middle)/wide,0,1)

    # Abdomen, 240 wide. Across: once round from the belly over the back. Up: front to tail.
    w = 240
    v,u = np.mgrid[0:n,0:w].astype('f')
    v,u = v/(n-1),u/(w-1)
    s = abs(u*2-1)                      # 0 along the back, 1 under the belly
    col = np.zeros((n,w,3),dtype='f')
    col[:] = (208,214,156)
    col = mix(col,(158,180,96),(s-.14)*2.6)
    col = mix(col,(126,152,72),(s-.42)*4)
    # Silvery scales with fine green lines between them.
    seeds = np.stack([rng.uniform(-.03,1.03,520),rng.uniform(-.03,1.03,520)],1)
    for row in range(n):
        d = (u[row][:,None]-seeds[:,0])**2*.30+(v[row][:,None]-seeds[:,1])**2
        d.partition(1,axis=1)
        gap = np.sqrt(d[:,1])-np.sqrt(d[:,0])
        scale = np.clip(gap*85,0,1)*np.clip((.60-s[row])*7,0,1)
        col[row] = mix(col[row]*.90,(234,239,202),scale*.56)
        col[row] = mix(col[row],(150,160,92),np.clip(1-gap*120,0,1)*.46*np.clip((.66-s[row])*7,0,1))
    # The leaf-shaped mark on the back, with a wavy edge, and a branching line down its middle.
    wave = .17+.050*np.sin(v*31)*np.clip(v*4,0,1)-.11*np.clip((v-.55)*1.6,0,1)
    col = mix(col,(164,150,92),np.clip((wave-s)*22,0,1)*.26)
    col = mix(col,(98,92,44),bump(s,wave,.022)*np.clip(v*9,0,1)*np.clip((1-v)*12,0,1)*.85)
    col = mix(col,(112,84,46),bump(s,0,.018+.012*np.sin(v*31+1.5))*np.clip(v*12-.6,0,1)*.80)
    for i in range(7):
        at = .16+.095*i
        reach = .15-.012*i
        line = bump(v-at-s*.36,0,.0075)*np.clip((reach-s)*30,0,1)
        col = mix(col,(112,84,46),line*.62)
    # A yellow line low on each side, then the dark underside.
    col = mix(col,(238,214,104),bump(s,.615,.035)*.85)
    col = mix(col,(84,78,40),(s-.67)*16)
    col = mix(col,(196,184,104),bump(s,.86,.030)*.8)
    col += rng.normal(0,3.2,(n,w,1))
    img[:,:w] = col

    # Legs, from the hip at the bottom to the toe at the top: straw yellow, with a dark band at each joint.
    lw = 56
    v = np.linspace(0,1,n,dtype='f')[:,None]*np.ones((1,lw),dtype='f')
    a = np.linspace(-1,1,lw,dtype='f')[None,:]*np.ones((n,1),dtype='f')
    leg = np.zeros((n,lw,3),dtype='f')
    leg[:] = (198,172,92)
    leg = mix(leg,(222,206,132),a*.6)
    leg = mix(leg,(166,126,62),(v-.55)*1.5)
    for at,wide,deep in ((.05,.05,.55),(.225,.030,.42),(.405,.052,.88),(.455,.018,.6),(.545,.026,.45),
                         (.68,.040,.86),(.735,.018,.5),(.82,.026,.5),(.935,.075,.80)):
        leg = mix(leg,(98,66,30),np.clip(bump(v,at,wide)*1.9,0,1)*deep*.86)
    dots = rng.uniform(0,1,(n,lw)) > .982
    leg[dots] *= .62
    leg += rng.normal(0,4,(n,lw,1))
    img[:,248:248+lw] = leg

    # The front of the body, seen from above: orange-brown, a paler rim, a dark mark and faint rays.
    m = 192
    y,x = np.mgrid[0:m,0:m].astype('f')
    y,x = y/(m-1),x/(m-1)*2-1           # y from the waist to the eyes
    r = np.hypot(x,(y-.42)*1.75)
    head = np.zeros((m,m,3),dtype='f')
    head[:] = (190,116,52)
    head = mix(head,(226,170,94),(r-.62)*4)
    angle = np.arctan2(y-.42,x)
    head = mix(head,(130,70,28),np.clip(np.cos(angle*9)*2.2-1.1,0,1)*np.clip(r*2.2-.3,0,1)*np.clip((.9-r)*4,0,1)*.6)
    head = mix(head,(104,54,24),bump(abs(x),.10+.55*np.clip(y-.42,0,1),.075)*np.clip((y-.40)*8,0,1)*.75)
    head = mix(head,(92,46,20),np.clip(1-np.hypot(x*2.6,(y-.40)*4.2),0,1)*1.3)
    head = mix(head,(150,84,38),(y-.88)*8)
    img[:m,312:312+m] = head+rng.normal(0,3.4,(m,m,1))
    # Jaws, from the face to the fang.
    y,x = np.mgrid[0:128,0:m].astype('f')
    y,x = y/127,x/(m-1)
    jaw = np.zeros((128,m,3),dtype='f')
    jaw[:] = (196,116,50)
    jaw = mix(jaw,(226,160,82),bump(y,.75,.35)*.8)
    jaw = mix(jaw,(120,46,20),(x-.52)*2.1)
    jaw = mix(jaw,(44,16,12),(x-.86)*9)
    img[216:344,312:312+m] = jaw+rng.normal(0,3,(128,m,1))
    # Eyes: black, with a glint of the sky at the top.
    img[368:432,312:376] = (16,12,12)
    img[414:432,312:376] = (150,160,170)
    # Dark horn, for the spines.
    img[368:432,392:456] = (70,40,20)
    return img


def bones():
    """Where every joint is at rest, by the same rule that the game uses to bend a leg."""
    joints = {}
    for i,(hip,foot,thigh,shin,_) in enumerate(LEGS):
        for side,hand in ((-1,'L'),(1,'R')):
            h = V((side*hip[0],hip[1],hip[2]))
            f = V((side*foot[0],foot[1],STANDS))
            line = f-h
            far = line.length
            line.normalize()
            up = V((side*.35,0,1))
            up = (up-line*up.dot(line)).normalized()
            a = acos((thigh**2+far**2-shin**2)/(2*thigh*far))
            along = line*cos(a)+up*sin(a)
            knee = h+along*thigh
            joints[hand+str(i+1)] = (h,knee,f,(up*cos(a)-line*sin(a)).normalized())
    return joints


def spider():
    rand = random.Random(41).uniform
    img = paint()
    joints = bones()
    g = Geo()
    uv = []
    weights = []

    def add(shape, place, hold):
        """Runs `shape`, then gives each new point its spot on the picture and its bones."""
        k = len(g.v)
        shape()
        for i in range(k,len(g.v)):
            uv.append(tuple(c/SIZE for c in place(i-k,V(g.v[i]))))
            weights.append(hold(i-k,V(g.v[i])))

    # Abdomen: long and slender, a little humped at the front, with a blunt tail.
    stops = [0,.03,.09,.19,.33,.50,.67,.82,.92,.975,1]
    wide = [.006,.036,.062,.079,.085,.080,.067,.049,.032,.019,.003]
    high = [.006,.034,.060,.077,.083,.077,.062,.045,.030,.019,.003]
    rows,cols = 17,15
    def belly(t,f):
        u = t**1.12
        a = tau*(f-.5)
        r,h = curve(u,stops,wide),curve(u,stops,high)
        return (V((r*sin(a),.045-.555*u,.022+.018*sin(pi*u)-.012*u+h*cos(a)*(1 if cos(a) > 0 else .86))),)
    add(lambda:g.grid(rows,cols,belly,False,True),
        lambda i,p:(1+238*(i%cols)/(cols-1),511*(i//cols/(rows-1))**1.12),
        lambda i,p:{'Tail':1})
    # Two pairs of spinnerets.
    for s in (-1,1):
        add(lambda:g.line([V((s*.009,-.492,.006)),V((s*.016,-.528,-.002)),V((s*.018,-.540,-.004))],[.011,.008,.001],5),
            lambda i,p:(276,200),lambda i,p:{'Tail':1})

    # The front of the body: a low shield, narrower at the head.
    ends = [0,.05,.20,.42,.62,.80,.93,1]
    shield = [.016,.046,.074,.084,.076,.058,.050,.034]
    dome = [.018,.034,.046,.048,.052,.055,.047,.024]
    rows2,cols2 = 12,16
    def front(t,f):
        a = tau*f
        w,h = curve(t,ends,shield),curve(t,ends,dome)
        dip = .012*max(0,1-abs(t-.42)/.14)*max(0,cos(a))**6
        return (V((w*sin(a),.030+.250*t,.004+h*cos(a)*(1 if cos(a) > 0 else .62)-dip)),)
    add(lambda:g.grid(rows2,cols2,front,True,True),
        lambda i,p:(408+88*p.x/.086,2+186*(p.y-.030)/.250),
        lambda i,p:{'Body':1})
    # Close the face and the waist.
    for y,z,w,h in ((.280,.004,.034,.020),):
        add(lambda:g.ball(V((0,y-.004,z)),(w,.010,h),Z,8,5),lambda i,p:(408,150),lambda i,p:{'Body':1})
    # Eight eyes in two rows.
    for s in (-1,1):
        for x,y,z,r in ((.011,.279,.034,.0085),(.033,.268,.037,.0075),(.013,.262,.051,.0080),(.036,.250,.046,.0072)):
            c = V((s*x,y,z))
            add(lambda:g.ball(c,r,Z,6,4),lambda i,p:(344,372+56*min(1,max(0,(p.z-c.z)/r*.5+.5))),lambda i,p:{'Body':1})

    for s,hand in ((-1,'L'),(1,'R')):
        # Jaws nearly as long as the front of the body. They lean apart, with a long fang folded in.
        jaw = 'Jaw'+hand
        path = [V((s*x,y,z)) for x,y,z in ((.018,.262,.000),(.022,.290,-.004),(.031,.335,-.010),(.042,.385,-.018),(.050,.425,-.024),(.052,.440,-.026))]
        size = [.016,.024,.0245,.0225,.0190,.0060]
        add(lambda:g.line(path,size,7),lambda i,p:(314+186*.80*(i//7)/5,280+56*sin(tau*(i%7)/7)),lambda i,p,j=jaw:{j:1})
        fang = [V((s*x,y,z)) for x,y,z in ((.056,.424,-.024),(.045,.452,-.030),(.022,.448,-.036),(.004,.420,-.036))]
        add(lambda:g.line(fang,[.0085,.0075,.0048,.0008],4),lambda i,p:(478+24*(i//4)/3,280),lambda i,p,j=jaw:{j:1})
        for q in (.36,.385,.41):
            x = .030+.018*(q-.33)/.09
            def tooth():
                k = len(g.v)
                for p in ((x-.012,q-.006,-.020),(x-.012,q+.006,-.022),(x-.030,q+.004,-.030)):
                    g.pt(V((s*p[0],p[1],p[2])))
                g.f.append((k,k+1,k+2))
            add(tooth,lambda i,p:(495,280),lambda i,p,j=jaw:{j:1})
        # Feelers like two more short legs, with a dark club at the end.
        feel = [V((s*x,y,z)) for x,y,z in ((.040,.255,-.008),(.072,.305,.022),(.080,.365,.012),(.074,.410,-.030),(.070,.432,-.044))]
        add(lambda:g.line(feel,[.009,.0085,.0075,.0105,.002],5),lambda i,p:(276+14*cos(tau*(i%5)/5),(60,150,190,470,490)[i//5]),
            lambda i,p:{'Body':1})

        for row,(_,_,thigh,shin,r) in enumerate(LEGS):
            name = hand+str(row+1)
            hip,knee,foot,top = joints[name]
            # Above the knee the leg arches a little. Below it there is one more joint, and then a thin foot.
            out = (foot-knee).normalized()
            lift = X.cross(out) if abs(out.x) < .5 else (Z-out*Z.dot(out))
            lift = (top+Z*.6-out*(top+Z*.6).dot(out)).normalized()
            pts,radii,spot,hold = [],[],[],[]
            for t,w in ((-.03,.60),(.07,.98),(.34,1.04),(.68,.82),(.93,.70)):
                pts.append(hip.lerp(knee,t)+top*.030*thigh*sin(pi*max(0,t)))
                radii.append(r*w)
                spot.append(.41*max(0,t))
                hold.append({'Leg'+name:1})
            pts.append(knee)
            radii.append(r*.74)
            spot.append(.41)
            hold.append({'Leg'+name:.5,'Knee'+name:.5})
            for t,w in ((.07,.72),(.14,.58),(.36,.56),(.53,.45),(.575,.50),(.78,.36),(.93,.27),(1,.08)):
                pts.append(knee.lerp(foot,t)+lift*shin*(.105*sin(pi*min(1,t/1.0))**.9))
                radii.append(r*w)
                spot.append(.41+.59*t)
                hold.append({'Knee'+name:1})
            add(lambda:g.line(pts,radii,5),
                lambda i,p:(276+22*cos(tau*(i%5)/5),1+509*spot[i//5]),
                lambda i,p:hold[i//5])
            # A few stiff spines.
            for a,b,t,bone in ((hip,knee,.45,'Leg'),(hip,knee,.72,'Leg'),(knee,foot,.22,'Knee'),(knee,foot,.42,'Knee'),(knee,foot,.66,'Knee')):
                p = a.lerp(b,t)+(top*.030*thigh*sin(pi*t) if bone == 'Leg' else lift*shin*.105*sin(pi*t)**.9)
                d = (b-a).normalized()
                way = (d*.75+(top if bone == 'Leg' else lift)*.6+d.cross(top)*rand(-.8,.8)).normalized()
                def spine():
                    k = len(g.v)
                    g.pt(p-d*.004)
                    g.pt(p+d*.004)
                    g.pt(p+way*.042)
                    g.f.append((k,k+1,k+2))
                add(spine,lambda i,q:(424,400),lambda i,q,n=bone+name:{n:1})

    skin = painted('StretchSpider',g,uv,img,.42)
    for name in sorted({n for w in weights for n in w}):
        group = skin.vertex_groups.new(name=name)
        for i,w in enumerate(weights):
            if name in w:
                group.add([i],w[name],'REPLACE')

    rig = forms.add('SpiderRig',bpy.data.armatures.new('SpiderRig'))
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    edit = rig.data.edit_bones
    def bone(name, head, tail, parent=None, roll=Z):
        b = edit.new(name)
        b.head,b.tail = head,tail
        b.align_roll(roll)
        if parent:
            b.parent = edit[parent]
        return b
    bone('Body',V((0,0,0)),V((0,.25,0)))
    bone('Tail',V((0,.040,.020)),V((0,-.45,.020)),'Body')
    for s,hand in ((-1,'L'),(1,'R')):
        bone('Jaw'+hand,V((s*.018,.262,0)),V((s*.05,.425,0)),'Body')
        for row in range(4):
            name = hand+str(row+1)
            hip,knee,foot,top = joints[name]
            bone('Leg'+name,hip,knee,'Body',top)
            bone('Knee'+name,knee,foot,'Leg'+name,top+Z*.6)
            bone('Toe'+name,foot,foot+(foot-knee).normalized()*.03,'Knee'+name,top+Z*.6)
    bpy.ops.object.mode_set(mode='OBJECT')
    skin.parent = rig
    modifier = skin.modifiers.new('Rig','ARMATURE')
    modifier.object = rig
    rig['firstLight'] = True
    bpy.ops.object.select_all(action='DESELECT')
    skin.select_set(True)
    rig.select_set(True)
    path = models/'stretch-spider.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_extras=True,export_animations=False,
        export_image_format='AUTO')
    print('stretch-spider',path.stat().st_size,'bytes',len(skin.data.loop_triangles),'triangles')
    rig.location.z = -STANDS
    setting()
    view('stretch-spider',(1.25,1.75,1.0),(0,.10,.10),50)
    keep('Stretch-spider')
    view('stretch-spider-above',(-.35,-.55,2.3),(0,.06,.1),50)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    spider()
