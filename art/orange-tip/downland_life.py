"""Blender 4.5. Night hunter and pupa of the chalk grassland. Pass names after --, e.g. -- ground-beetle."""
import random
import sys
from math import sin, cos, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here))
sys.dont_write_bytecode = True
import orange_forms as forms
from orange_forms import Geo, mat, rgb, X, Y, Z
from plant_export import export, painted
from downland import setting, view, keep


def curve(t, xs, ys):
    return float(np.interp(t,xs,ys))


def beetle():
    # Forward is Blender +Y. Jaws at .85, tail at -.85, feet on the ground.
    rand = random.Random(812).uniform
    black,soot,horn,rust,gold = map(rgb,['131119','221e29','2b211d','4d2417','8a6a3c'])
    violet,purple,blue,wine = map(rgb,['6a45d8','a64ad0','4468dc','251a38'])
    skin = mat('Violet cuticle',rough=.34)
    g = Geo()

    def sheen(rim, along):
        # Black on top. Only the margin shines, violet with blue and purple stretches.
        edge = violet.lerp(purple,max(0,sin(along*5))).lerp(blue,.8*max(0,-sin(along*5)))
        return black.lerp(wine,max(0,rim*1.6-.6)).lerp(edge,min(1,max(0,(rim-.79)*6.2))**1.3)

    # Wing cases: two shells that meet at the suture, each with a gutter and a raised lip.
    rows = 23
    stops = [0,.05,.13,.27,.42,.58,.72,.84,.92,.97,1]
    wide = [.205,.262,.297,.318,.331,.333,.318,.272,.206,.13,.012]
    high = [.085,.142,.192,.236,.262,.264,.243,.194,.136,.082,.004]
    def edge(t):
        return .268-.020*sin(pi*t)+.010*t
    def back(t):
        return .224-1.074*t
    lanes = [0,.035,.16,.32,.48,.63,.76,.865,.925,.968,1]
    for s in (-1,1):
        def case(t,f):
            u = 1-(1-t)**1.35 if t > .5 else t*(1-.5**1.35)/.5
            a = lanes[round(f*(len(lanes)-1))]
            w,h = curve(u,stops,wide),curve(u,stops,high)
            z = edge(u)+h*(1-(a/.94)**2.5)**.62 if a < .94 else edge(u)+(.012 if a == 1 else .004)
            if a == 0:
                z -= .011
            colour = sheen(a,u*1.7+.3)
            if a == 0:
                colour = black*.4
            elif u < .05:
                colour = colour.lerp(wine,.6)
            return V((s*w*a,back(u)-.028*(1-a*a)*(1-u)**9,z)),colour
        g.grid(rows,len(lanes),case,False,s>0)
    # Belly plates, and the smooth underside of the thorax.
    def belly(t,f):
        a = 2*f-1
        w = curve(t,stops,wide)*.985
        bulge = .115*sin(pi*min(1,t*.93+.07))**.5
        return V((a*w,back(t),edge(t)-.004-bulge*(1-a*a)**.55)),soot*(.75 if round(t*13)%2 else 1.1)
    g.grid(14,9,belly,False)

    # Thorax: a heart-shaped shield with its side margins turned up.
    ends = [0,.08,.22,.4,.58,.78,.92,1]
    shield = [.150,.184,.216,.234,.232,.212,.203,.206]
    def pronotum(t,f):
        a = 2*lanes2[round(f*(len(lanes2)-1))]-1
        w = curve(t,ends,shield)
        r = abs(a)
        dome = curve(t,[0,.12,.45,.8,1],[.092,.128,.15,.132,.094])
        z = .286+.010*t+dome*(1-min(1,r/.93)**2.3)**.6+(.017 if r > .99 else .006 if r > .9 else 0)
        if r < .02:
            z -= .008*sin(pi*t)
        y = .607-.395*t+(.03 if t < .5 else -.03)*r**4*abs(2*t-1)**3
        colour = sheen(min(1,r*1.06),t*.8+1.1)
        if t < .02:
            colour = gold.lerp(black,.45)
        elif t > .9:
            colour = colour.lerp(violet,.22*(t-.9)*10)
        return V((a*w,y,z)),colour
    half = [0,.02,.05,.1,.17,.26,.37]
    lanes2 = half+[.5]+[1-a for a in half[::-1]]
    g.grid(13,len(lanes2),pronotum,False,True)
    def breast(t,f):
        a = 2*f-1
        w = curve(t,ends,shield)*.98
        return V((a*w,.6-.39*t,.290-.12*sin(pi*(.12+.8*t))**.6*(1-a*a)**.55)),soot
    g.grid(8,9,breast,False)
    # The narrow waist between the two shields.
    g.ball(V((0,.214,.285)),(.172,.05,.078),Z,14,8,black)

    # Head: long, a little sunk between the eyes, with a brown lip.
    ring = [(.555,.106,.078,.292),(.60,.105,.078,.298),(.635,.111,.079,.300),(.668,.118,.077,.297),
            (.70,.109,.068,.292),(.728,.095,.056,.285),(.752,.087,.045,.279),(.757,.080,.039,.277),
            (.782,.074,.027,.271),(.795,.052,.014,.268),(.797,0,0,.268)]
    def head(t,f):
        y,w,h,z = ring[round(t*(len(ring)-1))]
        a = tau*f
        # Flat on top, with a pair of shallow furrows running to the lip.
        furrow = .011*(y > .64)*(y < .75)*max(0,cos(5*(min(a,tau-a)-.70)))**2*(cos(a) > .3)
        flat = abs(cos(a))**.72*(1 if cos(a) > 0 else -1)
        colour = black.lerp(wine,.35*abs(sin(a))**3)
        if y > .755:
            colour = black.lerp(rust,.5)
        return V((w*sin(a),y,z+.026+h*flat-furrow)),colour
    g.grid(len(ring),18,head,True,True)
    for s in (-1,1):
        eye = V((s*.115,.664,.343))
        g.ball(eye,(.032,.039,.036),Z,12,8,horn)
        g.ball(eye+V((s*.021,.011,.023)),.005,Z,5,4,rgb('9fb0d0'))
        # Two pairs of palps with hatchet tips.
        for start,mid,tip,r in [((.052,.735,.252),(.098,.80,.225),(.106,.868,.196),.0115),
                                ((.024,.745,.236),(.042,.805,.205),(.038,.848,.182),.009)]:
            pts = [V((s*x,y,z+.018)) for x,y,z in (start,mid,tip)]
            g.line([pts[0],pts[0].lerp(pts[1],.9),pts[1],pts[1].lerp(pts[2],.8),pts[2]],
                   [r*.8,r*1.1,r*.6,r*1.55,.0004],5,lambda t,l:horn.lerp(rust,.5*t))
        # Hip sockets stay on the body when a leg swings.
        for x,y,z,r in HIPS:
            g.ball(V((s*x,y,z+.006)),(r,r*1.12,r*.92),Z,10,6,black)
    parts = [g.build('Body',skin)]

    for s,hand in [(-1,'L'),(1,'R')]:
        for i,(x,y,z,r) in enumerate(HIPS):
            hip = V((s*x,y,z))
            knee,ankle,foot = [V((s*a,b,c))-hip for a,b,c in LEGS[i]]
            leg = Geo()
            def shade(t,l):
                return black.lerp(soot,.9*max(0,cos(tau*l)))
            # It leaves the hip level, clear of the wing case, then rises to the knee.
            thigh = [knee*f-Z*.034*sin(pi*f)*(1-.4*f) for f in (0,.12,.32,.55,.78,.93,1)]
            leg.line(thigh,[r*f for f in (.55,.72,.96,1,.82,.62,.45)],7,shade)
            shin = [knee.lerp(ankle,f)+Z*.012*sin(pi*f) for f in (-.02,.06,.3,.62,.9,1)]
            leg.line(shin,[.012,.0185,.0165,.0185,.0235,.014],6,shade)
            # Stiff bristles on the shin and a pair of spurs at its end.
            down = (ankle-knee).normalized()
            side = down.cross(Z).normalized()
            for j in range(9):
                p = knee.lerp(ankle,.24+.08*j)
                out = (side*(1 if j%2 else -1)+down*.8+Z*.1).normalized()
                k = len(leg.v)
                leg.pt(p-down*.005+out*.012,horn)
                leg.pt(p+down*.005+out*.012,horn)
                leg.pt(p+out*.047,rust)
                leg.f.append((k,k+1,k+2))
            for h in (-1,1):
                p = ankle-down*.012
                leg.line([p+side*h*.013,p+side*h*.024+down*.062-Z*.012],[.0065,.001],4,rust)
            # Five joints of the foot, broad at the front of each, and two claws.
            broad = 1.45 if i == 0 else 1
            pts,radii = [],[]
            for j in range(5):
                for f,w in ((.04,.0075),(.72,.0145),(.96,.0125)):
                    u = (j+f)/5
                    p = ankle.lerp(foot,u)
                    p.z = max(foot.z,ankle.z+(foot.z-ankle.z)*min(1,u*2.1))
                    pts.append(p)
                    radii.append(w*(broad if j < 4 else 1)*(1.1-.05*j))
            leg.line(pts,radii,5,lambda t,l:soot.lerp(horn,.6))
            ahead = (foot-ankle)
            ahead.z = 0
            ahead.normalize()
            across = Z.cross(ahead)
            for h in (-1,1):
                base = pts[-1]
                leg.line([base,base+ahead*.02+across*h*.014+Z*.004,base+ahead*.036+across*h*.021-Z*(FOOT-.001)],
                         [.0055,.0045,.0008],4,rust)
            obj = leg.build('Leg'+hand+str(i+1),skin)
            obj.location = hip
            parts.append(obj)
        word = 'Left' if s < 0 else 'Right'
        # Eleven thread-like joints. From the fifth on they are downy and browner.
        feeler = Geo()
        def thread(t):
            return V((s*(.13*t+.43*t**1.35),.70*t-.23*t*t,.17*sin(pi*t*.78)-.05*t))
        pts,radii = [],[]
        for j in range(11):
            for f,w in ((.05,.72),(.86,1.12)):
                pts.append(thread((j+f)/11))
                radii.append((.0135 if j == 0 else .0115-.0005*j)*w)
        pts.append(thread(1))
        radii.append(.001)
        feeler.line(pts,radii,5,lambda t,l:black.lerp(soot,.6) if t < .36 else horn.lerp(rust,.35))
        obj = feeler.build('Antenna'+word,skin)
        obj.location = V((s*.094,.716,.336))
        parts.append(obj)
        # A sickle jaw with one blunt inner tooth. It swings about its upright axis.
        jaw = Geo()
        jaw.line([V((s*x,y,z)) for x,y,z in [(-.004,-.02,0),(.010,.018,.001),(.013,.05,0),(.002,.081,-.004),
                                             (-.021,.106,-.009),(-.045,.120,-.014)]],
                 [.027,.029,.024,.0175,.010,.001],8,lambda t,l:black.lerp(rust,max(0,t-.45)))
        jaw.line([V((s*.004,.03,-.004)),V((-s*.022,.047,-.008)),V((-s*.034,.057,-.010))],[.017,.010,.001],5,horn)
        obj = jaw.build('Jaw'+word,skin)
        obj.location = V((s*.05,.732,.290))
        parts.append(obj)
    export('ground-beetle',parts,vertex_color='ACTIVE')
    setting()
    view('ground-beetle',(2.1,2.5,1.35),(.04,0,.2),62)
    keep('Ground beetle')
    view('ground-beetle-above',(0,-.3,4.6),(0,-.02,.2),62)


# Hip x, y, z and the thickness of the thigh. Knee, ankle and toe follow for each pair.
FOOT = .016
HIPS = [(.120,.375,.195,.044),(.150,.095,.180,.042),(.125,-.120,.178,.046)]
LEGS = [[(.360,.505,.290),(.455,.655,.080),(.590,.850,FOOT)],
        [(.505,.135,.300),(.710,.040,.075),(.940,-.060,FOOT)],
        [(.485,-.395,.305),(.680,-.760,.080),(.870,-1.050,FOOT)]]


def spline(t, xs, ys):
    # A smooth curve through the stations, with its slope taken from their neighbours.
    xs,ys = np.array(xs),np.array(ys)
    slope = np.gradient(ys,xs)
    i = np.clip(np.searchsorted(xs,t)-1,0,len(xs)-2)
    span = xs[i+1]-xs[i]
    u = (t-xs[i])/span
    return ((1+2*u)*(1-u)**2*ys[i]+u*(1-u)**2*span*slope[i]
            +u*u*(3-2*u)*ys[i+1]+u*u*(u-1)*span*slope[i+1])


# Outline of the pupa from head (0) to tip (1): top, underside and half breadth.
STATIONS = [0,.004,.015,.035,.06,.10,.17,.25,.33,.42,.52,.62,.70,.77,.83,.88,.92,.945,.965,1]
TOP = [.152,.181,.206,.234,.260,.294,.338,.366,.373,.371,.389,.402,.389,.357,.313,.265,.222,.189,.163,.142]
UNDER = [.150,.124,.101,.079,.062,.045,.027,.014,.006,.002,0,0,.004,.017,.038,.066,.092,.108,.120,.128]
BREADTH = [.001,.030,.056,.083,.103,.127,.153,.172,.183,.190,.201,.207,.199,.178,.146,.109,.073,.045,.023,.006]
# How far the wing cases reach up from the belly, as an angle, and where they end.
WING = ([0,.12,.25,.4,.5,.58,.65,.71,.745],[1.75,1.95,2.12,2.17,2.06,1.77,1.32,.72,0])
CUT = .285


def case_skin(w, h, inner):
    # Columns run round from the belly seam. Rows run from the head to the tip.
    rng = np.random.default_rng(1924)
    row,col = np.mgrid[:h,:w].astype('f')
    t = np.clip(row/(h-inner-1),0,1)
    a = tau*(col/(w-1))
    phi = np.minimum(a,tau-a)
    def cloud(ky, kx):
        # Low noise that closes on itself round the body.
        k = rng.normal(size=(ky+1,kx))
        k = np.concatenate([k,k[:,:1]],1)
        y,x = row/h*ky,col/(w-1)*kx*.9999
        i,j = y.astype(int),x.astype(int)
        fy,fx = y-i,x-j
        fy,fx = fy*fy*(3-2*fy),fx*fx*(3-2*fx)
        return (k[i,j]*(1-fy)*(1-fx)+k[i+1,j]*fy*(1-fx)+k[i,j+1]*(1-fy)*fx+k[i+1,j+1]*fy*fx)
    def blend(base, tone, amount):
        return base+(np.array(tone)-base)*np.clip(amount,0,1)[:,:,None]
    wash = cloud(9,7)
    pores = cloud(150,90)
    skin = np.ones((h,w,3))*[233,205,152]
    skin = blend(skin,[214,164,98],(t-.60)*2.1)
    skin = blend(skin,[247,232,199],(.45+.3*wash)*np.clip(1.5-1.5*t,0,1))
    # Rings between the segments of the abdomen, and their row of breathing pores.
    rings = np.minimum.reduce([abs(t-c+.004*np.cos(phi)) for c in SEGMENTS])
    wing = np.interp(t,*WING)
    inside = np.clip((wing-phi)*14+.5,0,1)*(t < .745)*np.clip((t-.085)*16,0,1)
    # The head and collar are faintly flushed.
    skin = blend(skin,[230,190,160],np.clip((.17-t)*6,0,.6))
    skin = blend(skin,[186,130,78],np.exp(-(rings/.0055)**2)*(1-inside)*np.clip((t-.42)*1.5,0,.5))
    for c in SEGMENTS[1:-1]:
        d = np.hypot((t-c-.024)*.95,(phi-1.93)*.19)
        skin = blend(skin,[150,102,62],np.clip((.0066-d)*220,0,.6)*(1-inside))
    # Cream wing cases. Veins fan from the shoulder, crossed by a fine brown net.
    skin = blend(skin,[250,236,206],inside*.9)
    x,y = (t-.105)*.95,(1.83-phi)*.185
    far = np.hypot(x,y)
    angle = np.arctan2(y,x)+.10*np.sin(far*9)+.012*cloud(30,16)
    for lane in (-.16,.04,.21,.37,.53,.70,.89,1.12):
        d = far*abs(np.sin(angle-lane))
        skin = blend(skin,[168,128,86],inside*np.exp(-(d/.0032)**2)*np.clip((far-.07)*4,0,.30))
    net = np.clip(cloud(130,34)*1.1-.75,0,1)*np.clip((far-.09)*6,0,1)
    skin = blend(skin,[178,138,94],inside*net*.30)
    skin = blend(skin,[166,120,78],np.exp(-((wing-phi)*.19/.0042)**2)*np.clip((t-.10)*14,0,1)*(t < .74)*.36)
    # Brown outlines of the folded feelers and tongue.
    for base,end in ((.10,.19),(.30,.44),(.47,.62)):
        line = base+(end-base)*np.cos(np.clip((t-.06)/.62,0,1)*pi/2)
        skin = blend(skin,[164,116,78],np.exp(-((phi-line)*.17/.0034)**2)*(t > .07)*(t < .67)*.24)
    skin = blend(skin,[112,40,30],(t-.948)*42)
    skin *= (1+.022*wash+.012*pores)[:,:,None]
    # The last rows hold flat colours: the dry inner skin, the knobs and the spines.
    skin[h-inner:,:w//2] = [196,164,118]
    skin[h-inner:,w//2:3*w//4] = [66,46,38]
    skin[h-inner:,3*w//4:] = [148,74,34]
    return skin


SEGMENTS = [.462,.525,.590,.655,.720,.782,.840,.890]


def pupa():
    w,h,inner = 256,384,12
    flat = {'dry':(.25,1-6/h),'knob':(.62,1-6/h),'spine':(.88,1-6/h)}
    seat = lambda t:.475-.95*t

    def surface(t, a):
        top,under = float(spline(t,STATIONS,TOP)),float(spline(t,STATIONS,UNDER))
        r = max(0,(top-under)/2)
        phi = min(a,tau-a)
        wing = curve(t,*WING)
        step = min(1,max(0,(wing-phi)*6+.5)) if t < .745 else 0
        fold = sum(max(0,1-abs(t-c)/.018)**2*min(1,(c-.38)*2.4) for c in SEGMENTS)*(1-step)
        swell = 1+.018*step*min(1,t*8)-.026*fold
        # A slight keel along the back of the thorax.
        keel = .012*max(0,-cos(a))**24*max(0,sin(pi*min(1,t/.42)))
        # The belly keeps to its own line, so that it rests on the ground.
        return V((float(spline(t,STATIONS,BREADTH))*swell*sin(a),seat(t),
                  (top+under)/2-r*(swell if cos(a) < 0 else 1)*cos(a)+keel*(t > .06)))

    hinge = V((0,seat(CUT),0))
    hinge.z = surface(CUT,pi).z
    paper = None
    parts = []
    lip = [0,.004,.013,.030,.056,.088,.125,.17,.215,.255,.274]
    tail = [.30,.34,.385,.43,.462,.494,.525,.557,.577,.59,.603,.624,.642,.655,.668,.69,.707,.72,.733,
            .754,.769,.782,.795,.815,.828,.84,.852,.879,.89,.901,.922,.945,.965,1]
    for name,origin,rows in (('MarbledCase',V((0,0,0)),[CUT]+tail),('CaseLid',hinge,lip+[CUT])):
        g,uv = Geo(),[]
        around = 26
        def panel(t,f):
            u = rows[round(t*(len(rows)-1))]
            uv.append((f*(w-1)/w+.5/w,(u*(h-inner-1)+.5)/h))
            return (surface(u,tau*f)-origin,)
        g.grid(len(rows),around+1,panel,False,True)
        def rim(t,f):
            uv.append(flat['dry'])
            p = surface(CUT,tau*f)
            middle = V((0,p.y,.19))
            return (p.lerp(middle,.13*t)+Y*(.012*t*(1 if name == 'CaseLid' else -1))-origin,)
        g.grid(2,around,rim,True,name != 'CaseLid')
        if name == 'CaseLid':
            # A rough dark breathing pore stands out a little at the base of each wing.
            for s in (-1,1):
                a = pi+s*1.10
                p = surface(.118,a)
                k = len(g.v)
                out = (p-V((0,p.y,.17))).normalized()
                g.ball(p-origin,(.0115,.0165,.0075),out,9,6)
                for i in range(k,len(g.v)):
                    q = V(g.v[i])
                    g.v[i] = tuple(q+out*.0022*sin(i*2.7))
                uv.extend([flat['knob']]*(len(g.v)-k))
        else:
            # A brush of straight spines at the very tip.
            rand = random.Random(7).uniform
            for i in range(9):
                a = i*2.4
                p = surface(.985,a)
                aim = (-Y+.42*(X*sin(a)-Z*cos(a))*rand(.3,1)).normalized()
                side = aim.cross(Z).normalized()*.0022
                k = len(g.v)
                g.pt(p-side)
                g.pt(p+side)
                g.pt(p+aim*rand(.014,.022))
                g.f.append((k,k+1,k+2))
                uv.extend([flat['spine']]*3)
        if paper is None:
            obj = painted(name,g,uv,case_skin(w,h,inner),.42)
            paper = obj.data.materials[0]
            paper.name = 'Pupal skin'
        else:
            obj = g.build(name,paper)
            layer = obj.data.uv_layers.new(name='Leaf')
            for loop in obj.data.loops:
                layer.data[loop.index].uv = uv[loop.vertex_index]
        obj.location = origin
        parts.append(obj)
    export('marbled-white-case',parts)
    setting()
    view('marbled-white-case',(1.45,.95,1.05),(0,0,.17),62)
    keep('Marbled White case')
    parts[1].rotation_euler.x = 1
    view('marbled-white-case-open',(1.45,1.15,.95),(0,.09,.25),58)


def build(asset):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    forms.coll = bpy.context.scene.collection
    if asset == 'ground-beetle':
        beetle()
    elif asset == 'marbled-white-case':
        pupa()
    else:
        raise ValueError(asset)


if __name__ == '__main__':
    for asset in sys.argv[sys.argv.index('--')+1:]:
        build(asset)
