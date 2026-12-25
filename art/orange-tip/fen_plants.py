"""Blender 4.5. Plants of the Norfolk fen. Pass names after --, e.g. -- milk-parsley ragged-robin reed-stem."""
from pathlib import Path
from math import sin, cos, tau, pi
import random
import sys
import bpy
from mathutils import Matrix, Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, cubic, X, Y, Z
from plant_export import models
from downland import setting, keep, ray, strip


def view(name, position, focus, lens=50):
    scene = bpy.context.scene
    cam = scene.camera
    cam.location = position
    cam.rotation_euler = (V(focus)-V(position)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens = lens
    (here/'fen').mkdir(exist_ok=True)
    scene.render.filepath = str(here/'fen'/(name+'.jpg'))
    bpy.ops.render.render(write_still=True)


def export(name, objects, bloom=None):
    # The empty called Bloom marks the middle of the flower that the butterfly rests on.
    if bloom is not None:
        mark = forms.add('Bloom',None)
        mark.location = bloom
        mark.empty_display_size = .1
        mark.parent = objects[0]
        objects = objects+[mark]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj['firstLight'] = True
        obj.select_set(True)
    path = models/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_extras=True,
        export_animations=False,export_vertex_color='ACTIVE')
    print(name,path.stat().st_size,'bytes',
          {o.name:len(o.data.loop_triangles) for o in objects if o.type == 'MESH'})


def bend(points, n=9):
    return [cubic(*map(V,points),i/(n-1)) for i in range(n)]


def tint(tones, t):
    u = min(t*(len(tones)-1),len(tones)-1.001)
    return tones[int(u)].lerp(tones[int(u)+1],u%1)


def frond(g, path, flat, width, pairs, cuts, bare, tones, rand, thick=.011):
    """A leaf cut twice, like a fern's. `path` is the midrib from 0 to 1, and `flat` lies in the blade."""
    dark,green,pale = tones
    def along(t):
        return (path(min(1,t+.02))-path(max(0,t-.02))).normalized()
    # The midrib: a narrow strip with its keel turned down.
    n = 7
    k = len(g.v)
    for i in range(n):
        t = i/(n-1)
        w = flat*thick*(1-.8*t)
        g.pt(path(t)-w,dark.lerp(green,t))
        g.pt(path(t)+w,dark.lerp(pale,t*.7))
        if i:
            a = k+2*i
            g.f.append((a-2,a-1,a+1,a))
    for i in range(pairs):
        u = i/pairs
        t = bare+(1-bare)*(u**.92)
        ahead = along(t)
        up = flat.cross(ahead).normalized()
        many = max(1,round(cuts*(1-u)**.8))
        for hand in (-1,1):
            root = path(t+rand(-.012,.012))
            # Triangular in outline: the lowest leaflets are the longest.
            length = width*(1-u)**.78*rand(.88,1.1)+width*.10
            way = (flat*hand*(.80+.1*(1-u))+ahead*(.55+.35*u)+up*rand(-.05,.12)).normalized()
            droop = up*length*rand(.10,.26)
            def axis(s):
                return root+way*length*s-droop*s*s
            across = up.cross(way).normalized()
            tone = green.lerp(pale,.15+.5*u+rand(-.14,.2))
            k = len(g.v)
            g.pt(root-across*length*.035,dark.lerp(green,.6))
            g.pt(root+across*length*.035,dark.lerp(green,.6))
            g.pt(axis(1.02),tone.lerp(pale,.5))
            g.f.append((k,k+1,k+2))
            for j in range(many):
                s = (j+.42)/(many+.5)
                size = length*(.47-.25*s)*(1.05 if many > 1 else .8)
                foot = axis(s)
                for side in (-1,1):
                    lobe = (across*side*.74+way*.80+up*rand(-.12,.24)).normalized()
                    w = way*size*(.165 if many > 1 else .14)
                    k = len(g.v)
                    g.pt(foot-w,tone*.80)
                    g.pt(foot+w,tone*.94)
                    g.pt(foot+lobe*size*rand(.86,1.12)-droop*.10,tone.lerp(pale,rand(.2,.7))*1.05)
                    g.f.append((k,k+1,k+2) if side > 0 else (k+1,k,k+2))


def ribbed(g, pts, radii, ribs, colour):
    # A ridged stem: every other column of points stands out.
    frames = []
    for i in range(len(pts)):
        d = (pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        u = forms.basis(d)[0] if not i else (u-u.dot(d)*d).normalized()
        frames.append((u,d.cross(u)))
    def skin(t,f):
        i,j = round(t*(len(pts)-1)),round(f*2*ribs)
        u,v = frames[i]
        r = radii[i]*(1.05 if j%2 else .84)
        return pts[i]+r*(cos(tau*f)*u+sin(tau*f)*v),colour(t)*(1.16 if j%2 else .80)
    g.grid(len(pts),2*ribs,skin)


def milk_parsley():
    rand = random.Random(1871).uniform
    g = Geo()
    moss,green,sage,plum = map(rgb,['3f5f2b','5f8a37','9dbb62','80505a'])
    white,milk,lime,cream = map(rgb,['ffffff','f1f4e2','c3d58c','fff6d8'])
    leafy = [rgb('41692c'),rgb('5f9238'),rgb('9cc659')]

    def umbel(centre, axis, radius, rays, florets, open_=1):
        # A flat head: a wheel of stalks, and on each a small button of tiny flowers.
        axis = axis.normalized()
        b,c = forms.basis(axis)
        joint = centre-axis*radius*.66
        for i in range(rays):
            u = ((i+.5)/rays)**.5
            a = i*2.39996+rand(-.12,.12)
            out = b*cos(a)+c*sin(a)
            head = centre+out*radius*u-axis*radius*(.30*u*u-rand(-.03,.03))
            way = (head-joint).normalized()
            r = radius*(.94/rays**.5)*rand(.92,1.12)
            across = way.cross(out if u > .2 else b).normalized().lerp(out,rand(0,.5)).normalized()*.0065
            k = len(g.v)
            g.pt(joint-across,sage)
            g.pt(joint+across,sage*.9)
            g.pt(head+across*.8-way*r*.1,lime)
            g.pt(head-across*.8-way*r*.1,lime)
            g.f.append((k,k+1,k+2,k+3))
            up = (axis*1.5+way).normalized()
            p,q = forms.basis(up)
            # The button is domed, so it shows white from the side as well as from above.
            edge = 12 if florets > 6 else 8
            shade = lime.lerp(milk,.40*open_)
            k = len(g.v)
            g.pt(head+up*r*.42,shade.lerp(white,.4*open_))
            for j in range(edge):
                f = tau*j/edge
                w = r*(1.03 if j%2 else .84)
                g.pt(head+(p*cos(f)+q*sin(f))*w-up*r*(.20 if j%2 else .02),milk.lerp(lime,1-.80*open_))
                g.f.append((k,k+1+j,k+1+(j+1)%edge))
            for j in range(florets):
                v = ((j+.4)/florets)**.5*.86
                f = j*2.39996+i
                at = head+(p*cos(f)+q*sin(f))*r*v+up*r*(.50-.36*v*v)
                s = r*rand(.70,.96)/florets**.5
                turn = rand(0,pi)
                m,n = p*cos(turn)+q*sin(turn),q*cos(turn)-p*sin(turn)
                tilt = up*s*.35
                k = len(g.v)
                tone = white.lerp(cream,rand(0,.5)).lerp(lime,1-open_)*rand(.94,1.06)
                for d,lift in ((m,.4),(n,-.4),(-m,.4),(-n,-.4)):
                    g.pt(at+d*s+tilt*lift,tone)
                g.f.append((k,k+1,k+2,k+3))
        # Narrow bracts, bent down where the stalks meet.
        for i in range(5):
            out = b*cos(tau*i/5+.3)+c*sin(tau*i/5+.3)
            strip(g,[joint,joint+out*radius*.16-axis*radius*.05,joint+out*radius*.24-axis*radius*.22],
                  .022,axis.cross(out),lambda t:sage.lerp(lime,t))

    # The main stem is straight, so that a spider can lie along it.
    heights = [0,.05,.20,.44,.66,.70,.74,.99,1.03,1.30,1.34,1.62,1.90,2.05]
    knots = {.70:1.2,1.03:1.18,1.34:1.15}
    stem = [V((0,0,z)) for z in heights]
    ribbed(g,stem,[(.050-.0095*z)*knots.get(z,1) for z in heights],5,
           lambda t:tint([plum*.75,moss.lerp(plum,.35),green,green.lerp(sage,.5),sage],t))
    top = V((0,0,2.285))
    umbel(top,Z,.45,26,16)
    branches = [(1.03,.6,V((.54,.22,1.95)),.31,17,12,1),(1.34,2.72,V((-.50,.25,2.01)),.28,15,12,1),
                (1.62,4.6,V((-.03,-.49,2.05)),.25,14,11,1),(.70,3.95,V((-.33,-.40,1.56)),.16,9,5,.25)]
    for fork,_,head,radius,rays,florets,open_ in branches:
        foot = V((0,0,fork))
        flat = V((head.x,head.y,0))
        lean = (Z+flat.normalized()*.30).normalized()
        end = head-lean*radius*.62
        path = bend([foot,foot+flat*.62+Z*.16,end-lean*(end.z-fork)*.45,end],7)
        ribbed(g,path,[.0205-.0011*i for i in range(7)],3,lambda t:green.lerp(sage,.25+.6*t))
        umbel(head,lean,radius,rays,florets,open_)
    # A leaf in every fork, each from a sheath that clasps the stem.
    for z,a,length,width in ((.70,3.95,.80,.33),(1.03,.45,.66,.27),(1.34,2.9,.50,.20),(1.62,4.7,.34,.13)):
        out = ray(a)
        foot = out*.045+Z*(z-.06)
        path = lambda t,o=out,f=foot,l=length:f+o*l*t+Z*l*(.92*t-.85*t*t)
        frond(g,path,Z.cross(out),width,7,4,.28,leafy,rand)
        side = Z.cross(out)
        k = len(g.v)
        for s,h in ((-1,-.10),(0,-.14),(1,-.10),(-.8,.05),(0,.09),(.8,.05)):
            g.pt(Z*(z+h)+out*(.050 if s == 0 else .016)+side*s*.043,sage.lerp(plum,.25 if h < 0 else 0))
        g.f.extend([(k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)])
    # Leaves from the crown. They rise between the three low fronds that the caterpillar eats.
    # The rest stand well above those, so that a bitten plant looks bitten.
    for i in range(5):
        low = i < 3
        out = ray(-.42-pi/3-tau*i/3 if low else 1.1+2.7*(i-3))
        length = rand(.86,.96) if low else rand(.72,.80)
        rise,drop = (1.36,.62) if low else (1.9,.78)
        path = lambda t,o=out,l=length,r=rise,d=drop:o*(.03+l*(t if d < .7 else t**1.3))+Z*l*(r*t-d*t*t)
        frond(g,path,Z.cross(out),.37 if low else .30,8 if low else 7,5,.34,leafy,rand)
    plant = g.build('MilkParsley',mat('Milk-parsley pigment',rough=.72))

    # One reusable frond for the caterpillar, local +Z in Blender (+Y in the GLB). Its end is
    # exactly one unit from the pivot, and it bows towards +Y. The game steers three copies.
    low = Geo()
    fresh = [rgb('6d9438'),rgb('9ccb48'),rgb('dcf088')]
    frond(low,lambda t:Z*t+Y*(.24*sin(pi*t)*(1-.25*t)),X,.36,8,5,.33,fresh,rand,.016)
    arm = low.build('ParsleyFrond',plant.data.materials[0])

    # Sedge that has grown up round the low ones. The game leaves it off the tall ones.
    s = Geo()
    grey,olive,straw,rust = map(rgb,['5b7a4c','8ba048','bfab62','85603a'])
    for i in range(46):
        a = i*2.39996
        r = .10+.42*((i+.5)/46)**.5
        out = ray(a)
        height = rand(1.8,2.65)
        lean = rand(.10,.55)
        nod = rand(0,.5)
        foot = out*r
        pts = [foot+out*height*lean*t**1.6*.55+Z*height*(t-nod*.42*t**3.2) for t in (0,.3,.58,.82,1)]
        tone = grey.lerp(olive,rand(0,1))*rand(.85,1.15)
        end = straw if i%3 else rust
        strip(s,pts,rand(.046,.070),(Z.cross(out)+out*rand(-.8,.8)).normalized(),
              lambda t:tint([straw*.55,tone*.75,tone,tone.lerp(olive,.4),end],t))
    sedge = s.build('Sedge',plant.data.materials[0])

    export('milk-parsley',[plant,arm,sedge],V((0,0,2.3)))
    # Stand the three fronds where the game puts them, for the pictures only.
    shown = []
    for angle,reach,height in ((.42,.70,.38),(.42+tau/3,.68,.36),(.42+2*tau/3,.72,.39)):
        tip = V((cos(angle)*reach,-sin(angle)*reach,height))
        copy = arm.copy()
        forms.coll.objects.link(copy)
        d = tip.normalized()
        side = Z.cross(d).normalized()
        frame = Matrix((side,d.cross(side),d)).transposed()
        copy.matrix_world = frame.to_4x4()@Matrix.Diagonal((1,1,tip.length,1))
        shown.append(copy)
    arm.hide_render = True
    sedge.hide_render = True
    arm.hide_viewport = sedge.hide_viewport = True
    setting()
    view('milk-parsley',(1.5,-5.0,1.9),(0,0,1.16),62)
    keep('Milk-parsley')
    view('milk-parsley-low',(1.05,-1.9,.62),(0,0,.52),44)


def ragged_robin():
    rand = random.Random(577).uniform
    g = Geo()
    moss,green,sage = map(rgb,['41602f','668c40','96b265'])
    red,wine,rib = map(rgb,['9a5148','74303f','c07a68'])
    pale,pink,rose,deep = map(rgb,['ffd9ea','f58abb','ea5a9f','c93384'])

    def calyx(centre, axis, size, closed=0):
        b,c = forms.basis(axis)
        rows = [(-.46,.04),(-.41,.095),(-.22,.112),(-.02,.085+.02*closed)]+([(.10,.07),(.20,.004)] if closed else [])
        def skin(t,f):
            h,r = rows[round(t*(len(rows)-1))]
            j = round(f*8)
            tone = (rib if j%2 else wine).lerp(rose,max(0,h)*3.5)
            return centre+axis*h*size+(b*cos(tau*f)+c*sin(tau*f))*r*size*(1.06 if j%2 else .94),tone
        g.grid(len(rows),8,skin)
        return centre-axis*.44*size

    def flower(centre, axis, size):
        axis = axis.normalized()
        b,c = forms.basis(axis)
        spin = rand(0,tau)
        for p in range(5):
            a = spin+tau*p/5+rand(-.06,.06)
            out = b*cos(a)+c*sin(a)
            along = axis.cross(out)
            lift = rand(-.02,.05)
            k = len(g.v)
            # A narrow claw that opens into four strips. The middle two are the longest.
            g.pt(centre-along*.035*size,pale)
            g.pt(centre+along*.035*size,pale)
            for hand in (-2,-1,0,1,2):
                g.pt(centre+(out*(.31-.012*hand*hand)+along*.070*hand+axis*(.06+lift))*size,pink)
            g.f.extend([(k,k+3,k+2),(k,k+4,k+3),(k,k+1,k+4),(k+1,k+5,k+4),(k+1,k+6,k+5)])
            for i,hand in enumerate((-1.5,-.5,.5,1.5)):
                inner = abs(hand) < 1
                way = (out+along*(hand*(.26 if inner else .33)+rand(-.07,.07))+axis*rand(-.06,.12)).normalized()
                root = centre+(out*(.31-.018*(not inner))+along*.070*hand+axis*(.06+lift))*size
                long = size*((.80 if inner else .56)*rand(.86,1.12))
                droop = axis*long*rand(.06,.40)
                side = (axis.cross(way)+axis*rand(-.7,.7)).normalized()*size*.047
                m = len(g.v)
                tone = rose.lerp(pink,rand(0,.7))
                g.pt(root+way*long*.52-droop*.25-side,tone)
                g.pt(root+way*long*.52-droop*.25+side,tone)
                g.pt(root+way*long-droop,tone.lerp(deep,rand(.1,.6)))
                g.f.extend([(k+2+i,k+3+i,m+1,m),(m,m+1,m+2)])
            # Two small upright scales at the throat.
            for hand in (-1,1):
                m = len(g.v)
                foot = centre+out*.11*size+along*hand*.03*size
                g.pt(foot-along*.03*size,pale)
                g.pt(foot+along*.03*size,pale)
                g.pt(foot+(axis*.15+out*.03)*size,pale)
                g.f.append((m,m+1,m+2))
        for i in range(5):
            a = spin+tau*(i+.5)/5
            out = b*cos(a)+c*sin(a)
            m = len(g.v)
            g.pt(centre-axis*.02*size-out*.02*size,wine)
            g.pt(centre+out*.06*size,wine)
            g.pt(centre+(axis*.19+out*.05)*size,deep*.7)
            g.f.append((m,m+1,m+2))
        return calyx(centre,axis,size)

    def stalk(a, b, thick, out):
        # Thin and a little wiry, and redder the higher it goes.
        path = bend([a,a.lerp(b,.35)+out*.05,b.lerp(a,.3)-out*.03,b],5)
        g.line(path,[thick*(1-.11*i) for i in range(5)],4,
               lambda t,l:tint([green,red.lerp(green,.4),red,wine.lerp(red,.4)],min(1,a.z*.5+t*.6))*(1.15 if round(l*4)%2 else .85))
        return path

    def leaf(foot, out, length, width, rise, droop):
        side = Z.cross(out).normalized()
        tone = green.lerp(sage,rand(0,.7))*rand(.85,1.12)
        strip(g,[foot+out*length*t+Z*length*(rise*t-droop*t*t) for t in (0,.28,.6,.84,1)],
              width,side,lambda t:tint([moss,tone,tone,tone.lerp(sage,.6)],t))

    # Every main stem forks into a pair of flowers. The first carries the one she lands on.
    bloom = V((0,0,1.75))
    stems = [(V((.02,.01,0)),V((.05,.03,1.22)),[(bloom,Z,.30),(V((.27,.20,1.53)),V((.55,.4,1)),.27)]),
             (V((-.03,.04,0)),V((-.21,.16,1.02)),[(V((-.29,.33,1.45)),V((-.4,.6,1)),.27),(V((-.47,.05,1.33)),V((-.8,-.1,1)),.26)]),
             (V((.04,-.05,0)),V((.20,-.21,.94)),[(V((.20,-.40,1.39)),V((.2,-.75,1)),.27),(V((.49,-.17,1.24)),V((.85,-.2,1)),.26)]),
             (V((-.05,-.04,0)),V((-.17,-.24,.80)),[(V((-.23,-.40,1.16)),V((-.35,-.7,1)),.25)])]
    for i,(foot,fork,flowers) in enumerate(stems):
        out = V((fork.x,fork.y,0)).normalized()
        path = stalk(foot,fork,.018,out)
        for top,axis,size in flowers:
            axis = axis.normalized()
            stalk(fork,flower(top,axis,size),.011,V((top.x-fork.x,top.y-fork.y,0)))
        # A bud between the two, still shut and dark red.
        away = ray(i*1.9+.6)
        head = fork+away*.13+Z*rand(.24,.32)
        stalk(fork,calyx(head,(Z+away*.5).normalized(),.20,1),.010,away)
        for j,t in enumerate((1,2,4)):
            for hand in (-1,1):
                a = i*1.3+j*1.57
                leaf(path[t],ray(a)*hand,rand(.20,.30)*(1.25 if j == 0 else .85),.040,rand(.9,1.3),rand(.4,.8))
    for i in range(12):
        a = i*2.39996
        rise = rand(.7,1.5)
        leaf(ray(a)*.03,ray(a),rand(.34,.52),rand(.055,.075),rise,rise-rand(-.02,.4))
    obj = g.build('RaggedRobin',mat('Ragged-Robin pigment',rough=.7))
    export('ragged-robin',[obj],bloom)
    setting()
    view('ragged-robin',(1.0,-3.9,1.7),(0,0,.96),62)
    keep('Ragged-Robin')
    view('ragged-robin-bloom',(.55,-1.5,2.35),(.05,-.05,1.5),62)


def reed_stem():
    # Last year's reed, as thick as the caterpillar's grip and snapped off at the top.
    rand = random.Random(309).uniform
    g = Geo()
    n = 30
    straw,honey,ash,umber,pith = map(rgb,['cfb27a','a57f49','a39a83','5a4330','e6d3a2'])
    joints = [.41,1.42,2.20]
    levels = [-.04,.09]
    for z in joints:
        levels += [z-.030,z-.006,z+.012]
    levels += [.22,.58,.74,.90,1.06,1.22,1.58,1.74,1.90,2.05,2.36,2.56]
    levels.sort()
    grain = [rand(.66,1.20) for _ in range(n)]
    splinter = [rand(-.05,.085) for _ in range(n)]
    frayed = [rand(-.13,.13) for _ in range(n)]

    def girth(z):
        # Even all the way up to where she lets go, then slowly narrower.
        r = .1610-.030*max(0,z-1.5)/1.06
        for j in joints:
            r += .0025*max(0,1-abs(z-j)/.03)
        return r

    def bark(t,f):
        i,j = round(t*(len(levels)-1)),round(f*n)%n
        z = levels[i]
        a = tau*f
        r = girth(z)
        p = V((r*cos(a),r*sin(a),z+(splinter[j]-.05*cos(a) if i == len(levels)-1 else 0)))
        # Each length is wrapped most of the way up in last year's sheath, grey and torn at its edge.
        foot = max([0]+[q for q in joints if q < z])
        torn = foot+.60+.13*sin(a*2+foot*5)+frayed[j]
        tone = honey.lerp(straw,.45+.4*sin(3*a+2.3*z)+rand(-.25,.25))
        if z < torn:
            tone = ash.lerp(straw,.30+.25*sin(2*a+z*3)+rand(-.2,.2))
            tone = tone.lerp(umber,.55*max(0,1-(torn-z)/.12))
        for q in joints:
            tone = tone.lerp(umber,max(0,1-abs(z-q+.006)/.02)*.5)
        # Old damp and mould climb from the foot, in patches.
        tone = tone.lerp(umber,max(0,.62-.55*z+.22*sin(4*a+1)))
        return p,tone*(1+(grain[j]-1)*rand(.6,1.25))

    g.grid(len(levels),n,bark)

    def inside(t,f):
        # It is hollow. The wall is thin, and the dark begins just below the rim.
        rim = bark(1,f)[0]
        i = round(t*3)
        return V((rim.x*(1,.86,.80,.02)[i],rim.y*(1,.86,.80,.02)[i],(rim.z,rim.z-.004,2.44,2.40)[i])),[
            honey,pith,umber*.9,umber*.35][i]
    g.grid(4,n,inside)
    # Long splits in the straw, feathered at both ends, and a few flecks.
    for i in range(74):
        a,h,length = rand(0,tau),rand(.03,2.2),rand(.08,.46)
        if any(h < q+.03 < h+length+.03 for q in joints):
            continue
        tone = umber.lerp(honey,.35) if i%3 else pith
        k = len(g.v)
        for d,z in ((0,h),(.017,h+length*.5),(0,h+length),(-.017,h+length*.5)):
            r = girth(z)+.0016
            g.pt(V((r*cos(a+d),r*sin(a+d),z)),tone)
        g.f.append((k,k+1,k+2,k+3))

    # Above where she climbs, the sheath has come away in rags. Below that there are
    # rags only on the far side, where the caterpillar never goes up.
    for i in range(26):
        high = i < 17
        a = i*2.39996 if high else pi+rand(-.62,.62)
        z = rand(1.72,2.30) if high else rand(.45,1.35)
        out = ray(a)
        side = Z.cross(out)
        size = rand(.13,.30)
        curl = rand(.10,.55)
        tone = ash.lerp(straw,rand(0,1))*rand(.75,1.1)
        strip(g,[out*(girth(z)+.002)+Z*z,out*(girth(z)+.012+.10*curl*size)+Z*(z+size*.5)+side*rand(-.01,.01),
                 out*(girth(z)+.02+.50*curl*size)+Z*(z+size*.9)+side*rand(-.03,.03),
                 out*(girth(z)+.02+1.2*curl*size)+Z*(z+size*(1.15-.4*curl))+side*rand(-.06,.06)],
              rand(.035,.075),side,lambda t,tone=tone:tint([umber.lerp(tone,.6),tone,tone.lerp(pith,.5),umber],t))
    def blade(start, points, width, twist):
        path = bend([start]+points,9)
        k = len(g.v)
        for i,p in enumerate(path):
            t = i/8
            d = (path[min(8,i+1)]-path[max(0,i-1)]).normalized()
            side = d.cross(Y*cos(twist*t)+X*sin(twist*t))
            side = (Y*cos(twist*t)+Z*sin(twist*t)*.8).cross(d).cross(d).normalized()
            w = width*(.55+.9*t*(1-t)*1.6)*(1-t**5)+.001
            tone = tint([honey,straw,straw.lerp(ash,.5),honey],t)*rand(.88,1.1)
            for f,lift in ((-1,.35),(0,0),(1,.35)):
                g.pt(p+side*w*f+d.cross(side)*w*lift,tone*(.82 if f == 0 else 1))
            if i:
                a = k+3*i
                g.f.extend([(a-3,a-2,a+1,a),(a-2,a-1,a+2,a+1)])
    blade(V((-.18,.01,2.00)),[V((-.36,.03,2.24)),V((-.66,-.10,2.06)),V((-.78,-.20,1.50))],.050,2.3)
    blade(V((-.155,-.05,.42)),[V((-.34,-.13,.70)),V((-.62,-.24,.56)),V((-.80,-.30,.04))],.045,1.6)

    # The top has snapped, and hangs by a few fibres with its plume in rags.
    shaft = bend([V((-.115,.02,2.48)),V((-.30,.05,2.74)),V((-.56,.12,2.22)),V((-.66,.20,1.44))],9)
    g.line(shaft,[.030,.046,.050,.046,.041,.035,.028,.020,.009],8,
           lambda t,l:straw.lerp(honey,.5+.4*sin(tau*l*2)).lerp(umber,.5*max(0,.2-t)*5)*(.9+.2*cos(tau*l)))
    for i in range(7):
        y = -.055+.02*i
        strip(g,[V((-.13,y,2.44+rand(-.03,.03))),V((-.19,y+.01,2.60+rand(-.02,.03))),V((-.29,.045+y*.4,2.575))],
              .016,Y,lambda t:pith.lerp(honey,t))
    silver,brown,dun = map(rgb,['d6c6a6','8a6b4a','6a4f3c'])
    for i in range(96):
        t = .34+.66*(i/96)
        u = min(7.999,t*8)
        p = shaft[int(u)].lerp(shaft[int(u)+1],u%1)
        a = i*2.39996
        out = ray(a)
        length = rand(.30,.56)*(1.15-.9*abs(t-.66))
        # Every spray hangs, with most of them blown to one side.
        way = out*rand(.14,.36)+Y*.10-X*.10
        tone = brown.lerp(silver,rand(0,1))*rand(.8,1.12)
        strip(g,[p,p+way*length*.75-Z*length*.18,p+way*length*1.15-Z*length*.62,p+way*length*1.2-Z*length*1.05],
              rand(.036,.062),(Z.cross(out)+out*rand(-.6,.6)).normalized(),
              lambda s,tone=tone:tint([dun,tone,tone.lerp(silver,.5),silver],s))
    obj = g.build('ReedStem',mat('Old straw',rough=.8))
    export('reed-stem',[obj])
    setting()
    view('reed-stem',(2.4,-4.6,2.1),(-.15,0,1.32),58)
    keep('Reed stem')


PLANTS = {'milk-parsley':milk_parsley,'ragged-robin':ragged_robin,'reed-stem':reed_stem}

if __name__ == '__main__':
    for asset in sys.argv[sys.argv.index('--')+1:]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        forms.coll = bpy.context.scene.collection
        PLANTS[asset]()
