# Blender 4.5 LTS | Meadow light | Orange-tip and Cardamine pratensis
# blender -b --factory-startup -P study.py -- proof
# blender -b --factory-startup -P study.py -- portrait
import bpy, math, random, sys
from mathutils import Vector as V
from math import pi, sin, cos, sqrt, exp
from pathlib import Path
out = Path(__file__).resolve().parent
proof = 'proof' in sys.argv
random.seed(68)
R=random.uniform
tau=2*pi
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=5 if proof else 22
sc.cycles.use_denoising=True
sc.cycles.max_bounces=5
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=2
sc.cycles.transmission_bounces=4
sc.render.resolution_x,sc.render.resolution_y=(852,544) if proof else (1800,1152)
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.view_settings.exposure=.24
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.render.film_transparent=False
bpy.context.preferences.filepaths.save_version=0
def collection(name):
    global coll
    coll=bpy.data.collections.new(name)
    sc.collection.children.link(coll)
    return coll
def add(name,data):
    obj=bpy.data.objects.new(name,data)
    coll.objects.link(obj)
    return obj
def rgb(hex):
    return V(tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4)))
def lerp(a,b,t):return a+(b-a)*max(0,min(1,t))
def smooth(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)
def mat(name,col=None,rough=.55,bump=0,trans=0,scale=135):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    tree=m.node_tree
    def node(kind,x,y):
        n=tree.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        return n
    def join(a,s,b,t):tree.links.new(a.outputs[s],b.inputs[t])
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Specular IOR Level'].default_value=.32
    if col:
        bs.inputs['Base Color'].default_value=(*rgb(col),1)
        m.diffuse_color=(*rgb(col),1)
    else:
        attr=node('VertexColor',-620,320)
        attr.layer_name='Pigment'
        join(attr,'Color',bs,'Base Color')
    if bump:
        xyz=node('TexCoord',-990,-120)
        noise=node('TexNoise',-730,-120)
        noise.inputs['Scale'].default_value=scale
        noise.inputs['Detail'].default_value=2.8
        join(xyz,'Object',noise,'Vector')
        relief=node('Bump',-415,-80)
        relief.inputs['Strength'].default_value=bump
        relief.inputs['Distance'].default_value=.006
        join(noise,'Fac',relief,'Height')
        join(relief,'Normal',bs,'Normal')
    if trans:
        thin=node('BsdfTranslucent',0,420)
        if col:thin.inputs['Color'].default_value=(*rgb(col),1)
        else:join(attr,'Color',thin,'Color')
        mix=node('MixShader',420,200)
        mix.inputs[0].default_value=trans
        join(bs,0,mix,1);join(thin,0,mix,2)
        tree.nodes.get('Material Output').location=(680,200)
        join(mix,0,tree.nodes.get('Material Output'),'Surface')
    return m
skin=mat('01   Cuticle  /  chalk and malachite',rough=.53,bump=.29,trans=.105)
freckle=mat('02   Pinacula','1e1823',.48)
seta=mat('03   Setae  /  straw','d5d4ab',.42,trans=.32)
coal=mat('04   Stemmata','1a1414',.21)
jaw=mat('05   Chitin','593420',.39)
limb=mat('06   Legs','899f4b',.52,.16,.11)
sole=mat('07   Crochets','81683c')
stem=mat('11   Stem  /  fluted',rough=.47,bump=.24,trans=.1,scale=95)
leaf=mat('12   Leaf blade',rough=.52,bump=.3,trans=.26,scale=80)
petal=mat('13   Lilac  /  petal veins',rough=.58,bump=.29,trans=.33,scale=175)
pollen=mat('14   Pollen','ffb415',.71,.55,.07)
gold=mat('15   Anther','cf9e22',.59,.3)
ivory=mat('16   Filaments','fff1b5',.48,trans=.14)
lime=mat('17   Stigma','b3ca2f',.5,.2)

X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
def basis(n):
    n=V(n).normalized()
    u=(Z if abs(n.z)<.95 else Y).cross(n).normalized()
    return u,n.cross(u)
class Geo:
    def __init__(self):self.v=[]; self.f=[]; self.c=[]
    def pt(self,p,c=None):
        self.v.append(tuple(p))
        if c is not None:self.c.extend((*c,1))
    def grid(self,m,n,fun,wrap=True,flip=False):
        k=len(self.v)
        for i in range(m):
            for j in range(n):
                self.pt(*fun(i/(m-1),j/(n if wrap else n-1)))
                if i>0 and (j>0 or wrap):
                    a=k+(i-1)*n+(j-1)%n
                    b=k+(i-1)*n+j
                    self.f.append((a,a+n,b+n,b) if flip else (a,b,b+n,a+n))
    def ball(self,p,r,axis=Z,n=10,m=7,color=None):
        u,v=basis(axis);w=axis.normalized()
        a,b,c=(r,r,r) if isinstance(r,(float,int)) else r
        def spot(t,l):
            h=pi*(t-.5)*.9999; d=tau*l
            return (p+cos(h)*(u*(a*cos(d))+v*(b*sin(d)))+w*(c*sin(h)),color)
        self.grid(m,n,spot)
    def line(self,pts,rads,n=8,color=None):
        pts=list(map(V,pts))
        frames=[]
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
            u=basis(d)[0] if not i else (u-u.dot(d)*d).normalized()
            frames.append((u,d.cross(u)))
        def sweep(t,l):
            i=round(t*(len(pts)-1));u,v=frames[i]
            return pts[i]+rads[i]*(cos(tau*l)*u+sin(tau*l)*v),color(t,l) if callable(color) else color
        self.grid(len(pts),n,sweep)
    def build(self,name,material):
        if not self.v:return
        me=bpy.data.meshes.new(name)
        me.from_pydata(self.v,[],self.f)
        me.materials.append(material)
        if self.c:
            a=me.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
            a.data.foreach_set('color',self.c)
        me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
        me.update()
        return add(name,me)
def cubic(a,b,c,d,t):
    return (1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d
def sprig(g,p,q,r,s,bow=V((0,0,0)),c='68943b',light='b9ce69'):
    a,b=rgb(c),rgb(light)
    pts=[lerp(p,q,i/18)+bow*sin(pi*i/18) for i in range(19)]
    g.line(pts,[lerp(r,s,i/18) for i in range(19)],14,lambda t,l:lerp(a,b,.19+.19*sin(7*tau*l)+.21*t))

podcol=collection('01   Cuckooflower   ·   ripening fruit')
def pod(x):
    return V((x,.04*sin(1.8*x),-.52+.395*x+.042*sin(2*x)))
def podR(x):return (.102+.004*sin(x*24))*(1-.89*smooth(.54,1.22,x))
p=Geo()
def fruit(t,l):
    x=-4.9+6.12*t
    u,v=basis(pod(x+.01)-pod(x-.01))
    a=tau*l
    h=cos(4*a+.3)
    return pod(x)+podR(x)*(1+.09*h)*(cos(a)*u+sin(a)*v),lerp(rgb('447724'),rgb('b9cd41'),.47+.28*h+.085*cos(a*26)+.048*sin(x*30))
p.grid(300,44,fruit)
p.build('Silique   ·   valves and seams',stem)
p=Geo();p.ball(pod(1.22),(.016,.016,.029),X+.4*Z)
p.build('Style remnant',sole)
insect=collection('02   Anthocharis cardamines   ·   late instar')
body=Geo(); dots=Geo(); hairs=Geo(); feet=Geo(); claws=Geo(); rings=Geo(); eyes=Geo(); mouth=Geo()
def centre(t):
    x=-2.96+3.48*t
    return pod(x)+V((-.095,.012*sin(t*11),.27+.015*sin(t*9.2)+.009*sin(pi*t)**2+.401*smooth(.70,1.07,t)**2))
def frame(t):
    d=(centre(t+.0003)-centre(t-.0003)).normalized()
    u,v=basis(d)
    return d,u,v
def radius(t,a):
    f=t*12
    ann=5*f+.065*sin(2*a+f)+.04*cos(5*a-f)
    furrow=(.5+.5*cos(tau*ann))**2
    saddle=(.5+.5*cos(tau*f))**6
    return .194*(.78+.22*sin(pi*t)**.66)*(.27+.73*smooth(-.025,.065,t)**.5)*(1-.081*furrow-.076*saddle+.005*sin(a*12+t*60))
def surface(t,a):
    d,u,v=frame(t)
    normal=cos(a)*u+sin(a)*v
    return centre(t)+radius(t,a)*normal,normal
back,flank,stripe,belly=map(rgb,['99bc4e','75af8e','faf9ea','6c9249'])
def hide(t,l):
    a=tau*l
    h=sin(a)+.021*sin(87*t+2*a)+.022*cos(5*a+t*32)
    c=lerp(belly,flank,smooth(-.63,-.17,h))
    c=lerp(c,back,smooth(.05,.95,h))
    c=lerp(c,stripe,.98*smooth(-.43,-.27,h)*(1-smooth(-.11,.035,h)))
    c=lerp(c,rgb('d0e775'),.34*(.5+.5*cos(24*pi*t))**6)
    c*=.94+.05*cos(120*pi*t+pi)+R(-.12,.12)+.046*sin(a*16+t*68)
    return surface(t,a)[0],c
body.grid(601,84,hide)
body.build('Cuticle   ·   continuous lateral stripe and annuli',skin)
for i in range(60):
    for j in range(24):
        t=(i+R(.32,.68))/60
        if t<.012: continue
        a=(j+R(-.22,.22)+.36*(i%2))*tau/24
        if sin(a)<-.47:continue
        q,n=surface(t,a)
        size=R(.0044,.0081)*(1.35 if j%4==0 else 1)
        dots.ball(q-n*.0007,(size,size*.89,size*.6),n,7,5)
        if random.random()<.65:
            end=q+n*R(.018,.046)-X*R(.001,.016)
            hairs.line([q,lerp(q,end,.6)+n*.003,end],[.00135,.00086,.0001],4)
for i in (3,4,5,6,7,8,9,11):
    t=(i+.5)/12
    for sign in [-1,1]:
        a=-.07 if sign==1 else pi+.07
        q,n=surface(t,a)
        rings.ball(q,(.012,.016,.005),n)
        dots.ball(q+.003*n,(.007,.011,.004),n)


# Three thoracic pairs, four abdominal pairs and terminal claspers.
for i in [0,3,4,5,6,9,10,11]:
    t=(i+.51)/12
    d,u,v=frame(t)
    for sign in (-1,1):
        base=centre(t)+sign*u*.076-v*.092
        x=centre(t).x+.068
        tip=pod(x)+sign*.088*Y+.025*Z
        if i<9:
            footpath=[cubic(base,base-.081*v+sign*u*.046,tip+u*sign*.052+Z*.024,tip,k/13) for k in range(14)]
            feet.line(footpath,[lerp(.077,.031,smooth(.21,1,k/13))*(1+.043*sin(1.8*k)) for k in range(14)],16)
            rings.ball(tip,(.042,.021,.013),v)
            for j in range(-3,4):
                q=tip+X*j*.009
                claws.line([q,q-.014*Z,q-.016*Z-.008*sign*Y],[.003,.002,.0005],5)
        else:
            if i>=10:tip=centre(t)+(.11 if i==11 else .071)*d-.186*v+sign*.07*u
            elbow=base-.064*v+sign*.029*u-.018*d
            wrist=lerp(elbow,tip,.63)+d*.023
            feet.line([base,elbow,lerp(elbow,wrist,.35),wrist,tip],[.045,.036,.027,.023,.012],12)
            feet.ball(elbow,.035);feet.ball(wrist,.024)
            claws.line([tip,tip+.02*d-.012*v,tip+.022*d-.026*v],[.012,.008,.0004])
d,u,v=frame(1)
hd=centre(1)+d*.111-v*.018
head=Geo()
def shell(a,h):
    n=sin(h)*d+cos(h)*(cos(a)*u+sin(a)*v)
    return hd+.149*n+.011*sin(h)*d-.012*n*exp(-80*cos(a)**2)*max(sin(a),0),n
def dome(t,l):
    a=l*tau; h=pi*(t-.5)*.9999
    q,n=shell(a,h)
    return q,lerp(rgb('82a443'),rgb('d6e584'),.44+.26*n.z+R(-.13,.13))
head.grid(56,76,dome)
head.build('Head capsule   ·   epicranial suture',skin)
for i in range(375):
    a=i*2.39996;h=math.asin(2*(i+.5)/375-1)
    q,n=shell(a,h)
    if n.z<-.48:continue
    dots.ball(q,R(.0018,.0045),n,6,5)
    if i%4==0:hairs.line([q,q+n*R(.016,.032)],[.0011,.0001],4)
for side in [-1,1]:
    for i in range(6):
        a=i*.85
        n=(side*u*.73+d*(.53+.145*cos(a))-v*(.41+.14*sin(a))).normalized()
        eyes.ball(hd+n*.154,R(.006,.009),n)
    q=hd+.103*d+.045*side*u-.077*v
    mouth.ball(q+.033*d,(.029,.027,.049),d-.25*v)
    feet.line([q+.028*side*u,q+.065*d+side*.053*u,q+.083*d+.047*side*u],[.013,.008,.004])
target=hd+.172*d-.075*v
for geo,name,material in [(feet,'Legs and prolegs',limb),(claws,'Tarsal claws and crochet hooks',jaw),(rings,'Spiracle rims and pads',sole),(eyes,'Six stemmata per side',coal),(mouth,'Paired mandibles',jaw),(hairs,'Fine cuticular setae',seta),(dots,'Pigment spots and spiracles',freckle)]:
    geo.build(name,material)
print('Jaw contact',target,flush=True)
def anchor(name,loc):
    ob=add(name,None); ob.location=loc;ob.empty_display_size=.045;return ob
anchor('Mouth',target)
anchor('Head',hd)
anchor('Tail',centre(.02))
flowers=collection('03   Cardamine pratensis   ·   raceme')
stalk=Geo();sepals=Geo();blades=Geo()
def trunk(z):
    return V((1.82+.17*sin(z*1.55)-.29*(z+1),.56+.13*cos(1.6*z),z))
stalk.line([trunk(-5+i*.1) for i in range(68)],[.079-i*.0009 for i in range(68)],24,lambda t,l:lerp(rgb('32642d'),rgb('acc74e'),.36+.09*sin(l*tau*16)+.3*cos(l*tau)))
def blade(start,end,width,n,geo=blades,colors=('235839','79a34c'),roundness=.78):
    ax=end-start
    side=V(n).cross(ax).normalized();norm=ax.cross(side).normalized()
    dark,light=map(rgb,colors)
    def uv(t,l):
        w=2*l-1
        b=width*sin(pi*t)**roundness*(.75+.42*t)
        ridge=.18*abs(w)+.1*sin(7*t+1)*w+.035*sin(t*20)*w*w
        p=start+t*ax+b*w*side+norm*(b*ridge+.13*ax.length*sin(pi*t))
        veins=.32*exp(-230*w*w)+.13*exp(-80*sin(pi*(8*t-abs(w)*1.5))**2)
        return p,lerp(dark,light,.13+.26*t+.22*abs(w)+veins)
    geo.grid(39,23,uv,False,True)
# Unopened flowers. The four sepal lobes overlap part of the enclosed petals.
def bud(start,p,axis,rad,openness=.52,blush=.4):
    w=axis.normalized()
    u,v=basis(w)
    if start is not None:
        stempath=[cubic(start,lerp(start,p,.42)-.078*Z,p-w*rad*.88,p+w*rad*.24,i/21) for i in range(22)]
        stalk.line(stempath,[lerp(.021,rad*.46,(i/21)**5) for i in range(22)],16,
                   lambda t,l:lerp(rgb('6e9526'),rgb('acbb39'),.26+t*.24+.093*cos(6*tau*l)))
    length=rad*(2.08+openness*1.18)
    def profile(t):
        return (.29*(1-t)**4+.92*sin(pi*t)**.59)*(1.12-.19*t)
    def closed(t,f):
        a=tau*f
        side=u*cos(a)+v*sin(a)
        fold=sin(4*a+t*2)
        r=rad*profile(t)*(.967+.036*fold+.027*sin(9*a+4*t))
        pink=lerp(rgb('fdf3ff'),rgb('d466b6'),.34*blush+.48*t*t+.1*sin(a*3))
        c=lerp(rgb('aece46'),pink,smooth(.14,.61,t))
        c=lerp(c,rgb('ad548d'),(.66*exp(-44*fold**2)+.21*exp(-68*sin(9*a+t)**2))*smooth(.36,.78,t))
        return p+t*length*w+side*r,c
    wrapped.grid(37,92,closed)
    for j in range(4):
        h=1-.48*openness+R(-.046,.04)
        def hull(t,f):
            x=t*h
            a=j*pi/2+.21+.15*t+(2*f-1)*.86*(1-t**3.7)**.48
            side=u*cos(a)+v*sin(a)
            c=lerp(rgb('719422'),rgb('b3ca44'),.39+.13*cos(8*a)+.23*t)
            c=lerp(c,rgb('79324a'),blush*smooth(.3,.98,t)*.87)
            c=lerp(c,rgb('fffec4'),.2*smooth(.83,1,abs(2*f-1)))
            return p+w*x*length+side*rad*(profile(x)+.045+.026*cos(2*pi*f)),c
        sepals.grid(28,16,hull,False)
    return length

# Feeding shoot and a graduated cluster of early and opening buds.
wrapped=Geo()
bud_axis=V((-.62,-.10,.78))
budbase=target-.163*bud_axis+.026*X+.048*Y
bud(trunk(-.21),budbase,bud_axis,.103,.25,.38)
anchor('Bite_01',target)
for x,y,z,r,opening in [(1.07,.20,.49,.102,.66),(1.06,.31,.72,.129,.9),
                         (1.22,.065,.62,.081,.29),(1.29,.18,.82,.088,.43)]:
    bud(trunk(.04),V((x,y,z)),V((-.62,-.16,1)),r,opening,.7)
for j in range(14):
    a=2.4*j
    f=j/14
    rad=.123-.058*f
    spread=.269-.186*f
    p=V((1.094+spread*cos(a),.374+spread*sin(a),1.855+.376*f))
    bud(trunk(1.19+.029*j),p,V((cos(a)*.83,sin(a)*.83,1)),rad,.91-.8*f,.93)
def blossom(num,origin,norm,r,roll,z0,tint=.5,cup=.0):
    w=norm.normalized(); u,v=basis(w)
    if z0 is not None:
        sprig(stalk,trunk(z0),origin-w*.125*r,.029,.028,V((.062,.034,-.096)))
    petals=Geo();fil=Geo();anthers=Geo();seeds=Geo();style=Geo()
    for j in range(4):
        a=roll+j*pi/2+R(-.09,.09)
        n=u*cos(a)+v*sin(a);side=w.cross(n)
        def calyx(t,f):
            pos=(f-.5)*1.78*max(.0001,1-t**4)**.45
            nn=n*cos(pos)+side*sin(pos)
            c=lerp(rgb('5d8c17'),rgb('b5cf42'),.19+.49*t+.15*cos(6*f))
            return origin+w*r*(-.168+t*.274)+nn*r*(.042+.111*t+.043*sin(pi*t)),c
        sepals.grid(29,21,calyx,False)
        length=R(.936,1.078)*r
        twist=R(-.32,.26); phase=R(0,tau);bend=R(-.134,.163)
        rim=R(-.085,.085)
        # The narrow claw flares into a round blade. A recessed throat catches
        # light along the white base of each petal. Veins fork near the margins.
        def surface_p(t,f):
            s=f*2-1
            width=.449*(sin(pi*t)**.515)*(.476+1.038*t)*(1+.065*s*sin(phase))
            along=t+.018*sin(9*s+phase)*t**6-.024*exp(-36*s*s)*t**6
            rise=.13*(1-exp(-10*t))+.086*t+(bend+cup)*t*t+rim*t**6
            rise+=width*((.21+.15*sin(phase))*s*s+twist*s+.046*sin(11*s+phase+t*3)+.009*cos(26*s+t*4))
            rise+=.042*sin(6*s+phase)*t**4+.03*sin(15*t+phase)*s*s*t
            b=s*(1.04+.16*sin(pi*t))+.040*sin(6*t+phase)
            veins=0
            for k in [-2,-1,0,1,2]:
                x=.423*k+.03*sin(8*t+phase+k*2)+.018*k*sin(4*t)
                gap=b-x
                veins+=exp(-(gap/(.020+.024*(1-t)))**2)
                fork=abs(gap)-.23*smooth(.28+.047*k,.95,t)
                veins+=.51*exp(-(fork/.017)**2)*smooth(.29,.57,t)
            rise-=.005*veins*sin(pi*t)
            p=origin+length*(n*along+side*s*width+w*rise)
            c=lerp(rgb('fffaff'),rgb('e3a6df'),tint*(.08+.78*t+.126*sin(7*s+phase)))
            c=lerp(c,rgb('985191'),veins*(.63-.24*t)*smooth(.998,.68,t))
            c=lerp(rgb('fffff3'),c,smooth(.12,.49,t))
            c=lerp(rgb('8fac19'),c,smooth(.038,.232,t+.016*sin(s*13)))
            return p,c*R(.918,1.081)
        petals.grid(58,103,surface_p,False,True)
        if num in (1,3) and j in (0,2,3):
            # Small clusters of loose pollen rather than dew.
            t0,f0=R(.41,.79),R(.25,.59)
            for _ in range(8):
                q=surface_p(t0+R(-.013,.013),f0+R(-.011,.011))[0]
                seeds.ball(q+.006*w,R(.003,.007),w,6,5)
    petals.build(f'{num:02}   Corolla   ·   four veined petals',petal)
    for i in range(6):
        a=roll+[0,.57,pi-.57,pi,pi+.57,tau-.57][i]+R(-.11,.11)
        n=u*cos(a)+v*sin(a)
        h=((.253 if i%3==0 else .339)+R(-.018,.016))*r
        q=origin+n*.116*r+w*h
        fil.line([origin+.051*n*r,origin+.087*n*r+w*h*.4,q],[.022*r,.018*r,.012*r],10)
        for side in [-1,1]:
            root=q+w.cross(n)*side*.012*r
            pts=[root+r*(w*.052*sin(t*2.48-.57)+n*(.025-.051*cos(t*2.48-.57))) for t in [k/11 for k in range(12)]]
            anthers.line(pts,[r*(.005+.010*sin(pi*k/11)**.4) for k in range(12)],9)
            for _ in range(12):
                seeds.ball(random.choice(pts)+V((R(-.011,.011),R(-.011,.011),R(-.011,.011)))*r,.005*r,n,5,4)
    style.line([origin-w*r*.137,origin,w*r*.297+origin],[.055*r,.054*r,.031*r],16)
    style.ball(origin+w*r*.297,(.041*r,.038*r,.019*r),w,20,10)
    for g,ma,label in [(fil,ivory,'Filaments'),(anthers,gold,'Anthers'),(seeds,pollen,'Pollen grains'),(style,lime,'Style and stigma')]:
        g.build(f'{num:02}   '+label,ma)
blossom(1,V((1.96,.115,1.23)),V((-.25,-1,.50)),1.012,.25,.24,.79)
blossom(2,V((2.57,.52,.181)),V((.67,-.615,.76)),.82,.34,-.39,.23,.086)
blossom(3,V((.286,.77,1.586)),V((-.59,-.59,.88)), .749,1.088,.66,.48,.045)
blossom(4,V((2.21,1.35,1.89)),V((.51,.07,.84)),.723,.28,.79,.77,.25)
blossom(5,V((1.57,.85,2.03)),V((.35,-.74,.93)),.433,.3,1.01,1,.70)
wrapped.build('Folded petals   ·   rose tips',petal)

for j,(z,vec) in enumerate([(-1.28,(1.91,-.48,.56)),(-1.91,(-2.36,.03,1.18)),(-2.7,(1.75,.56,.4)),(-3.7,(-2.6,-.35,.38)),(-4.56,(2.4,-.24,.33))]):
    s=trunk(z);e=s+V(vec)
    sprig(stalk,s,e,.032,.014,Z*.074)
    for k in range(3):
        t=.21+.24*k
        p=lerp(s,e,t)+Z*.074*sin(pi*t)
        for side in (-1,1):
            span=(e-s).normalized()
            blade(p,p+.56*span+side*V((.12,.34,.31))*(1.4-.23*k),.142 if j<3 else .24,V((.22,-.72,1)),roundness=.55)
    blade(e,e+.76*(e-s).normalized(),.18 if j<3 else .32,V((.18,-.59,1)),roundness=.52)
for z,delta in [(-.85,(-1.31,.86,2.01)),(-1.01,(1.64,1.29,2.08))]:
    base=trunk(z);tip=base+V(delta)
    sprig(stalk,base,lerp(base,tip,.18),.02,.045)
    sprig(stalk,lerp(base,tip,.18),tip,.046,.026,.039*Z)
    sprig(stalk,tip,tip+.094*V(delta).normalized(),.026,.004)
stalk.build('Raceme   ·   stem, pedicels and green fruit',stem)
sepals.build('Buds and sepals',leaf)
blades.build('Pinnate stem leaves',leaf)
# Earlier life stage on its own spray, composed from the underside.
eggcol=collection('04   Orange-tip eggs   ·   underneath the flower head')
stalk,wrapped,sepals=Geo(),Geo(),Geo()
E=V((-9.5,0,0))
def shoot(z):
    return E+V((.305*z+.066*sin(z*3),.065*cos(z*3),z))
stalk.line([shoot(-2+i*.05) for i in range(62)],[.113-.00133*i for i in range(62)],32,
           lambda t,l:lerp(rgb('598416'),rgb('b8cf46'),.37+.16*cos(l*6.28*7)+.093*sin(l*6.28*11)))
def fork(z,off,bow,axis,size,opening,tint):
    p=shoot(z);q=E+V(off)
    mid=V(bow)
    def branch(t):
        axis_tip=V(axis).normalized()
        return cubic(p,lerp(p,q,.36)+mid*1.42,q-axis_tip*.177,q+axis_tip*.027,t)
    stalk.line([branch(i/32) for i in range(33)],[.032+.009*(1-i/32)**4+.018*(i/32)**6 for i in range(33)],24,
               lambda t,l:lerp(rgb('759922'),rgb('cbe04f'),.32+.16*cos(6*tau*l)+.18*t))
    if size:bud(None,q,V(axis),size,opening,tint)
    return branch
fork(-.24,(-.58,-.012,.292),(.12,0,.025),(-.76,-.18,.75),.154,.86,.31)
fork(-.31,(.69,.033,.274),(-.1,.023,.077),(.87,-.16,.53),.162,.81,.48)
front=fork(.014,(.106,.033,.589),(-.063,-.027,.001),(.15,-.03,1),.114,.52,.27)
fork(.071,(-.227,.063,.455),(.02,-.034,.061),(.15,.16,.91),.113,.39,.46)
fork(.163,(.42,.089,.39),(-.036,-.061,.069),(.49,.13,.89),.099,.2,.24)
fork(.226,(.27,.256,.582),(-.03,.03,0),(.34,.26,1),.088,.24,.3)
for i,(z,x,y,h,axis,r) in enumerate([
    (-.81,-1.02,.39,-.42,(-.67,.33,.6),.86),
    (-.7,1.028,.53,-.473,(.74,.39,.67),.82),
    (.20,-.59,.11,.824,(-.43,.22,.90),.59),
    (.29,.43,.055,.99,(.3,.27,.92),.745)]):
    a=V(axis).normalized();position=E+V((x,y,h))
    sprig(stalk,shoot(z),position-a*r*.12,.037,.041,V((-.06,.01,.08)))
    blossom(6+i,position,a,r,.33+.92*i,None,R(.14,.46),.14)
bud(None,shoot(1.025),V((.23,.11,1)),.108,.61,.21)
stalk.build('Spring shoot   ·   branching pedicels',stem)
sepals.build('Calyces   ·   green tips',leaf)
wrapped.build('Partially open buds',petal)

# Scale: approx. 1.1 mm by 0.52 mm. Sculpted ribs, finer cross-striae.
shellmat=mat('Orange-tip   ·   fluted shell',rough=.33,bump=.09,trans=.08,scale=430)
def ovum(num,axis,base,length=.1375):
    w=axis.normalized()
    u,v=basis(w);g=Geo()
    def ribbed(t,l):
        a=tau*l
        rib=(.5+.5*cos(17*a))**5
        cross=(.5+.5*cos(33*tau*t+.31*cos(17*a)))**7
        radius=.0325*(sin(pi*t)**.57+.41*(1-t)**10)*(1.065-.165*t)
        r=radius*(1+.059*rib+.012*cross)
        c=lerp(rgb('ee5006'),rgb('ffa020'),.38+.27*t+.31*rib+.10*cross)
        c=lerp(c,rgb('ffdc8a'),smooth(.87,1,t)*.52)
        return base+w*t*length+r*(u*cos(a)+v*sin(a)),c
    g.grid(121,136,ribbed)
    g.build('Egg %02d   ·   longitudinal ribs'%num,shellmat)
def attach(num,fn,t,axis,rad):
    tangent=(fn(t+.001)-fn(t-.001)).normalized()
    n=V(axis)
    n=(n-tangent*n.dot(tangent)).normalized()
    ovum(num,n,fn(t)+n*(rad-.003))
attach(1,shoot,-.139,(-.94,-.71,.13),.063)
attach(2,shoot,-.01,(.91,-.48,-.31),.061)
attach(3,front,.651,(.35,-1,.08),.033)

# Layered meadow behind both sprays, with leaf blades, ochre and sun flecks.
collection('06   Meadow   ·   spring grass and stray flowers')
sc.world=bpy.data.worlds.new('Skylight')
sc.world.use_nodes=True
bg=sc.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.65,.77,1,1)
bg.inputs[1].default_value=.29
def backdrop(name,g,power):
    m=bpy.data.materials.new(name);m.use_nodes=True;tree=m.node_tree
    pigment=tree.nodes.new('ShaderNodeVertexColor')
    pigment.layer_name='Pigment';pigment.location=(-560,0)
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(0,0,0,1)
    bs.inputs['Specular IOR Level'].default_value=0
    tree.links.new(pigment.outputs['Color'],bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=power
    o=g.build(name,m)
    for prop in ['visible_diffuse','visible_glossy','visible_shadow','visible_transmission']:
        setattr(o,prop,False)
random.seed(472)
g=Geo()
def meadow(t,l):
    x=-25+46*t;z=-17+31*l
    mix=.36+.17*sin(.77*x+z*.81)+.18*cos(.81*z-.56*x)+.23*sin(x*.45+.82-z*.4)+R(-.12,.12)
    return V((x,14,z)),lerp(rgb('071f16'),rgb('83ac40'),mix)
g.grid(56,40,meadow,False,True)
backdrop('Hedgerow',g,.72)
g=Geo()
for j in range(830):
    s=V((R(-18,10),R(3.3,12),R(-9,2)))
    d=V((R(-3.7,3.7),R(-1,1),R(.7,7.2)))
    b=V((R(-1.48,1.48),0,R(.18,1.8)))
    hue=rgb(random.choice(['183d23','113619','3a6322','557422','76a62e','9bb63c','b0a461','4a881c','235427']))
    width=R(.018,.33);amp=R(.24,1.24)
    def grass(t,l):
        return s+t*d+b*sin(pi*t)+X*width*(l-.5)*(1-t**2),hue*(.31+.69*t)*amp
    g.grid(9,3,grass,False)
backdrop('Grass   ·   interlaced spring blades',g,.86)
g=Geo()
for j in range(76):
    x=R(-16,8);y=R(4,12);z=R(-4,5)
    r=R(.032,.186)
    c=rgb(random.choice(['d0990d','f2b31b','bdd34c','ffde49']))*R(.29,1.19)
    for k in range(5):
        a=k*tau/5
        g.ball(V((x+r*cos(a),y,z+.63*r*sin(a))),(r*.76,r*.61,r*.39),Y,8,5,c)
backdrop('Yellow flowers in the distance',g,1.1)
g=Geo()
for j in range(182):
    x=R(-16,8);y=R(3.54,9);z=R(-4.5,5.1)
    g.ball(V((x,y,z)),R(.005,.035),Y,8,5,rgb('fffbc1')*R(.10,1.48))
backdrop('Breaks in the canopy',g,5.1)

collection('05   Photography   ·   macro portrait')
def light(name,loc,power,size,color):
    l=bpy.data.lights.new(name,'AREA')
    l.energy=power;l.shape='DISK';l.size=size;l.color=color
    o=add(name,l);o.location=loc
    o.rotation_euler=(-V(loc)).to_track_quat('-Z','Y').to_euler()
light('Softbox   ·   open sky',(-3,-4,6),450,3.4,(1,.975,.96))
light('Edge   ·   sun through leaf',(-1,3.2,4.8),1000,1.3,(1,.86,.62))
light('Fill   ·   sky reflection',(4,-3,1),74,3.4,(.75,.85,1))
# Side light for the second plant. The off-axis angle reveals the ribs.
light('Reflection   ·   underside',(-11.7,-3.4,2.62),246,2.5,(1,.968,.88))
last=bpy.data.objects['Reflection   ·   underside']
last.rotation_euler=(E-last.location).to_track_quat('-Z','Y').to_euler()
def camera(name,aim,offset,lens,fstop):
    cam=bpy.data.cameras.new(name); cam.lens=lens
    cam.dof.use_dof=True;cam.dof.focus_distance=V(offset).length
    cam.dof.aperture_fstop=fstop;cam.dof.aperture_blades=9
    obj=add(name,cam);obj.location=V(aim)+V(offset)
    obj.rotation_euler=(-V(offset)).to_track_quat('-Z','Y').to_euler()
    return obj
main=camera('01   Meadow light',(.036,-.083,.425),(-.84,-15,2.14),70,6.9)
close=camera('02   Head study',(.16,-.07,.17),(.94,-7.1,1.05),90,9)
plant=camera('03   Cuckooflower',(1.71,-.13,1.265),(-1.82,-8.86,4.56),82,16)
eggs=camera('04   Eggs under the flowers',E+V((.035,-.016,.133)),(-.06,-6.5,-.37),100,28)
# One modelling unit represents 8 mm. Preserve real optical depth of field.
unit=.008
for col in sc.collection.children:
    obs=list(col.objects)
    if col.name.startswith('05'):continue
    coll=col
    root=add(col.name[5:]+' | origin',None)
    root.empty_display_size=.12
    root.scale=(unit,)*3
    for ob in obs:ob.parent=root
for ob in sc.objects:
    if ob.type=='LIGHT':
        ob.location*=unit
        ob.data.energy*=unit*unit
        ob.data.size*=unit
    elif ob.type=='CAMERA':
        ob.location*=unit
        ob.data.clip_start=.0001
        ob.data.dof.focus_distance*=unit
sc.camera=main
sc.render.filepath='//Meadow light.png'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.clip_start=.0001
            space.overlay.show_overlays=False
            space.shading.color_type='VERTEX'
            space.shading.light='STUDIO'
            space.shading.show_cavity=True
            space.shading.cavity_type='WORLD'

# Keep all three scenes easy to find when the study is opened.
sc.unit_settings.system='METRIC'
sc.unit_settings.length_unit='MILLIMETERS'
sc['Study']='Meadow light | Orange-tip on cuckooflower'
sc['Notes']='Companion shoot at left for the egg study. No external textures required.'
if not proof and 'nosave' not in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Meadow light.blend'),compress=True)
views={'meadow':(main,'Meadow light'),'bloom':(plant,'Cuckooflower'),'eggs':(eggs,'Under the flowers'),'head':(close,'Larva')}
requested=[v for v in sys.argv if v in views]
for view in requested or ['meadow','bloom','eggs']:
    sc.camera,name=views[view]
    sc.render.filepath=str(out/('proof-'+view+'.png' if proof else name+'.png'))
    bpy.ops.render.render(write_still=True)
