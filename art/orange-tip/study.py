# Blender 4.5 LTS | First bite | Orange-tip and Cardamine pratensis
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
sc.cycles.samples=5 if proof else 20
sc.cycles.use_denoising=True
sc.cycles.max_bounces=5
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=2
sc.cycles.transmission_bounces=4
sc.render.resolution_x,sc.render.resolution_y=(800,500) if proof else (1600,1000)
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.view_settings.exposure=.35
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
limb=mat('06   Legs','aaba62',.52,.16,.11)
sole=mat('07   Crochets','81683c')
stem=mat('11   Stem  /  fluted',rough=.47,bump=.24,trans=.1,scale=95)
leaf=mat('12   Leaf blade',rough=.52,bump=.3,trans=.26,scale=80)
petal=mat('13   Lilac  /  petal veins',rough=.58,bump=.2,trans=.36,scale=185)
pollen=mat('14   Pollen','ffb415',.71,.55,.07)
gold=mat('15   Anther','df8214',.59,.3)
ivory=mat('16   Filaments','fff1b5',.48,trans=.14)
lime=mat('17   Stigma','d2de5f',.5,.2)
dew=mat('18   Dew','f9ffff',.045)
glass=dew.node_tree.nodes['Principled BSDF']
glass.inputs['Transmission Weight'].default_value=1
glass.inputs['IOR'].default_value=1.333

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
    return pod(x)+V((-.095,.012*sin(t*11),.286+.018*sin(t*9.2)+.020*sin(pi*t)**2+.388*smooth(.70,1.07,t)**2))
def frame(t):
    d=(centre(t+.0003)-centre(t-.0003)).normalized()
    u,v=basis(d)
    return d,u,v
def radius(t,a):
    f=t*12
    ann=5*f+.065*sin(2*a+f)+.04*cos(5*a-f)
    furrow=(.5+.5*cos(tau*ann))**2
    saddle=(.5+.5*cos(tau*f))**6
    return .194*(.78+.22*sin(pi*t)**.66)*(.27+.73*smooth(-.025,.065,t)**.5)*(1-.058*furrow-.068*saddle+.005*sin(a*12+t*60))
def surface(t,a):
    d,u,v=frame(t)
    normal=cos(a)*u+sin(a)*v
    return centre(t)+radius(t,a)*normal,normal
back,flank,stripe,belly=map(rgb,['a5c748','50b7a1','f3f8dd','55844b'])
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
        size=R(.0033,.0076)*(1.35 if j%4==0 else 1)
        dots.ball(q-n*.0007,(size,size*.89,size*.6),n,7,5)
        if random.random()<.42:
            end=q+n*R(.020,.053)-X*R(.001,.016)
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
        x=centre(t).x+.075
        tip=pod(x)+sign*.077*Y+.06*Z
        if i<9:
            feet.line([base,base-v*.036,lerp(base,tip,.57)+sign*u*.011,tip,tip-.012*Z],[.064,.067,.061,.045,.021],14)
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
    return hd+.149*n+.017*sin(h)*d-.012*n*exp(-80*cos(a)**2)*max(sin(a),0),n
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
stalk=Geo();sepals=Geo();blades=Geo();drops=Geo()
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
def bud(start,p,axis,rad,open_tip=False):
    w=axis.normalized();u,v=basis(w)
    sprig(stalk,start,p,.018,rad*.43,V((-.045,.013,.02)))
    sepals.ball(p+.84*rad*w,(rad*.91,rad*.91,rad*1.30),w,20,15,rgb('d6df8e') if not open_tip else rgb('ebc5ee'))
    for j in range(4):
        a=j*pi/2+.3; n=u*cos(a)+v*sin(a)
        blade(p-.21*rad*w,p+w*rad*(1.76 if open_tip else 2.05)+n*rad*.50,rad*.8,n,sepals,('42762d','b4c954'),.63)
# The contact bud touches the mandibles. Position is derived from the head pose.
budbase=target+.143*X-.098*Z+.018*Y
bud(trunk(-.21),budbase,V((-.62,-.10,.78)),.112)
anchor('Bite_01',target)
for x,y,z,r in [(1.04,.17,.63,.095),(.95,.35,.80,.105),(1.19,.01,.61,.068),(1.15,.27,.83,.078)]:
    bud(trunk(.04),V((x,y,z)),V((-.52,-.16,1)),r,z>.75)
for j in range(9):
    a=2.4*j
    bud(trunk(1.27+.04*j),trunk(1.55)+V((.26*cos(a),.21*sin(a),.18+.045*j)),V((cos(a)*.42,sin(a)*.42,1)),R(.063,.115),j%3==0)
def blossom(num,origin,norm,r,roll,z0):
    w=norm.normalized(); u,v=basis(w)
    sprig(stalk,trunk(z0),origin-w*.125*r,.025,.019,V((.055,.03,-.08)))
    petals=Geo();fil=Geo();anthers=Geo();seeds=Geo();style=Geo()
    for j in range(4):
        a=roll+j*pi/2+R(-.038,.038)
        n=u*cos(a)+v*sin(a);side=w.cross(n)
        blade(origin-w*.154*r,origin+n*.335*r+w*.011*r,.092*r,n+w*(-1.5),sepals,('4c7832','b6cf77'))
        length=R(.93,1.08)*r
        bend=R(.09,.28);twist=R(-.17,.16);phase=R(0,6)
        def surface_p(t,f):
            s=f*2-1
            width=.61*(sin(pi*t)**.48)*(.28+1.12*t)
            along=t+.013*sin(11*s+phase)*t**5-.036*exp(-45*s*s)*t**5
            rise=.32*sin(t*2.28)+bend*t*t-.16*t**3
            rise+=width*(.26*s*s+twist*s+.036*sin(16*s+phase+t*2)+.016*cos(29*s+t*6))
            rise+=.035*sin(6*s+phase)*t**5
            p=origin+length*(n*along+side*s*width+w*rise)
            b=s*(.79+.54*t)+.023*sin(6*t+phase)
            veins=sum(exp(-((b-x)/(.021+.009*t))**2) for x in [-.84,-.44,0,.47,.83])
            veins+=.38*exp(-155*sin(14*b+3*t)**2)
            color=lerp(rgb('c492cd'),rgb('f7e9fc'),.2+.78*t+.15*sin(s*5+phase))
            color=lerp(color,rgb('93519c'),veins*(.43-.26*t)*smooth(.99,.64,t))
            color=lerp(rgb('e9edaa'),color,smooth(.018,.27,t))
            return p,color*R(.972,1.025)
        petals.grid(65,95,surface_p,False,True)
        if j==0 and num==1:
            for t,f,rad in [(.56,.37,.041),(.60,.44,.017),(.48,.38,.011),(.68,.52,.009)]:
                q=surface_p(t,f)[0];drops.ball(q+w*rad*.52,(rad,rad,rad*.8),w,20,13)
    petals.build(f'{num:02}   Corolla   ·   four veined petals',petal)
    for i in range(6):
        a=i*tau/6+roll
        n=u*cos(a)+v*sin(a)
        h=(.21 if i%3==0 else .285)*r
        q=origin+n*.123*r+w*h
        fil.line([origin+.028*n*r,origin+.079*n*r+w*h*.52,q],[.016*r,.013*r,.009*r],10)
        for side in [-1,1]:
            axis=(w+.54*n).normalized()
            k=q+w.cross(n)*side*.013*r
            anthers.ball(k,(.017*r,.016*r,.046*r),axis,12,8)
            for _ in range(14):
                seeds.ball(k+V((R(-.017,.017),R(-.017,.017),R(-.017,.017)))*r+axis*R(-.033,.033)*r,.0065*r,n,5,4)
    style.line([origin-w*r*.1,origin,w*r*.235+origin],[.058*r,.037*r,.022*r],14)
    style.ball(origin+w*r*.24,(.035*r,.029*r,.019*r),w)
    for g,ma,label in [(fil,ivory,'Filaments'),(anthers,gold,'Anthers'),(seeds,pollen,'Pollen grains'),(style,lime,'Style and stigma')]:
        g.build(f'{num:02}   '+label,ma)
blossom(1,V((1.99,.034,1.17)),V((-.28,-.95,.62)),1.035,.65,.26)
blossom(2,V((2.65,.46,.24)),V((.54,-.59,.91)),.82,.26,-.39)
blossom(3,V((.53,1.1,1.59)),V((-.72,-.45,.86)),.845,.28,.72)
blossom(4,V((2.22,1.38,1.91)),V((.5,.15,.84)),.76,.24,.78)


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
drops.build('Morning dew',dew)
# A three-dimensional backdrop. Out-of-focus foliage and distant light breaks.
collection('04   Woodland   ·   beyond the focus plane')
sc.world=bpy.data.worlds.new('Skylight')
sc.world.use_nodes=True
bg=sc.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.62,.75,1,1)
bg.inputs[1].default_value=.31
def luminous(name,col,energy=1):
    m=bpy.data.materials.new(name);m.use_nodes=True;tree=m.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(0,0,0,1)
    bs.inputs['Specular IOR Level'].default_value=0
    bs.inputs['Emission Color'].default_value=(*rgb(col),1)
    bs.inputs['Emission Strength'].default_value=energy
    return m
def backdrop(name,g,ma):
    o=g.build(name,ma)
    if o:
        for prop in ['visible_diffuse','visible_glossy','visible_shadow','visible_transmission']:
            setattr(o,prop,False)
g=Geo();g.ball(V((0,19,-2)),(35,35,1),Y,24,12)
backdrop('Deep woodland',g,luminous('Forest shade','22482c'))
for j,color in enumerate(['112f25','203d2d','466128','567738','94ad49','ced568','e9e18e','fff7ba']):
    g=Geo()
    for k in range([50,50,43,33,21,18,17,22][j]):
        y=R(4,15) if j<5 else R(2.7,6.3)
        x=R(-7,7);z=R(-5,5)-.105*y
        r=R(.34,2.46) if j<5 else R(.016,.16)
        if j>3 and z<0:continue
        g.ball(V((x,y,z)),(r,r*R(.69,1.6),.043),Y,18,7)
    backdrop('Canopy light %02d'%j,g,luminous('Bokeh %02d'%j,color,[.75,.8,.75,.92,.89,1.15,1.5,3.7][j]))
collection('05   Photography   ·   macro portrait')
def light(name,loc,power,size,color):
    l=bpy.data.lights.new(name,'AREA')
    l.energy=power;l.shape='DISK';l.size=size;l.color=color
    o=add(name,l);o.location=loc
    o.rotation_euler=(-V(loc)).to_track_quat('-Z','Y').to_euler()
light('Softbox   ·   open sky',(-3,-4,6),560,5.2,(1,.96,.91))
light('Edge   ·   sun through leaf',(-1,3.2,4.8),920,2.0,(1,.86,.56))
light('Fill   ·   sky reflection',(4,-3,1),110,3.4,(.75,.85,1))
def camera(name,aim,offset,lens,fstop):
    cam=bpy.data.cameras.new(name); cam.lens=lens
    cam.dof.use_dof=True;cam.dof.focus_distance=V(offset).length
    cam.dof.aperture_fstop=fstop;cam.dof.aperture_blades=9
    obj=add(name,cam);obj.location=V(aim)+V(offset)
    obj.rotation_euler=(-V(offset)).to_track_quat('-Z','Y').to_euler()
    return obj
main=camera('01   First bite',(.08,-.112,.33),(-1.02,-15,2.1),69,4.8)
close=camera('02   Head study',(.16,-.07,.17),(.94,-7.1,1.05),90,9)
plant=camera('03   Cuckooflower',(1.63,.31,1.15),(1.9,-10,3.75),84,6.3)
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
sc.render.filepath=str(out/('proof.png' if proof else 'First bite.png'))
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

if not proof:
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'First bite.blend'),compress=True)
bpy.ops.render.render(write_still=True)
