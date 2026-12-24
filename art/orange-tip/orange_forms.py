"""Shared mesh, material and seedpod definitions for the two Blender studies."""
import bpy
from math import pi, tau, sin, cos
from mathutils import Vector as V

coll = None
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
def pod(x):
    return V((x,.04*sin(1.8*x),-.52+.395*x+.042*sin(2*x)))
def podR(x):return (.102+.004*sin(x*24))*(1-.89*smooth(.54,1.22,x))
