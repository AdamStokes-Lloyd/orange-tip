"""Wall Brown on the Stride armature. Atlas coordinates run tail to head."""
from math import pi, cos, sin
from random import Random

import numpy as np
from mathutils import Vector as V


def radius(t, i):
    # A fuller middle narrowing to short, paired points behind the anal feet.
    return np.interp(t, [0,.04,.14,.32,.63,.82,.94,1],
                     [.064,.119,.161,.194,.203,.19,.168,.15]) * (.953 if i%3 == 0 else 1)


def paint(atlas, bounds, spot):
    y,x = np.indices((256,596))
    d = abs(y-127.5) + .58*np.sin(x*.085+y*.047)
    f = np.interp(x/595,bounds,range(14))
    joint = np.exp(-21*np.sin(pi*f)**2)
    fold = (1+np.cos(f*10*pi+.8*np.sin(y*.118)))*.5
    rng = np.random.default_rng(514)
    light = 1 + rng.normal(0,.035,x.shape) - .13*joint - .09*fold**4
    col = atlas[:,:596,:3]
    col[:] = (.421,.725,.318)
    col += np.clip(d/90,0,1)[:,:,None]*[.055,.05,.114]
    for centre,width,tone,strength in [
            (0,6,(.19,.51,.266),.8),(7,1.4,(.81,.91,.56),.72),
            (27,2,(.81,.94,.65),.74),(33,3,(.18,.55,.304),.39),
            (54,4,(.18,.51,.29),.66),(62,3.6,(.994,.985,.757),1-.62*joint),
            (69,2,(.19,.56,.31),.52)]:
        alpha = np.clip((width+1.5-abs(d-centre))/3,0,1)*strength
        col += (np.array(tone)-col)*alpha[:,:,None]
    col *= light[:,:,None]
    head = atlas[:224,600:764,:3]
    u,v = np.indices(head.shape[:2])
    head[:] = np.array([.45,.657,.242])*(.92+.11*np.cos(u*.055-6.15)
        +rng.normal(0,.047,u.shape)+.085*np.sin(v/45))[:,:,None]
    for x,y in rng.uniform((607,4),(746,219),(430,2)):
        spot(x,y,.86,.86,(.886,.914,.648))
    for i,(a,b) in enumerate(zip(bounds,bounds[1:])):
        for side in (-1,1):
            for j in range(5):
                for k in range(11):
                    x = 595*(a+(b-a)*(j+rng.uniform(.25,.72))/5)
                    y = 128+side*(k+rng.uniform(.1,.95))*7.6
                    spot(x,y,1.26,1.18,(.735,.905,.641))
            if i in (2,3,4,5,6,7,8,9,12):
                x,y = 595*(a*.39+b*.61),128+side*54
                spot(x,y,1.92,2.6,(.94,.94,.71))
                spot(x,y,1.03,1.83,(.29,.37,.156))


def leg(i,y):
    if i >= 10:
        return [(.079,y,.152,.043,0,1),(.103,y-.005,.096,.035,.19,1),
                (.112,y+.012,.068,.026,.54,2),(.104,y+.046,.033,.019,.94,2),
                (.093,y+.052,.011,.012,1,3),(.089,y+.075,.005,.001,1,3)]
    s = -1 if i == 0 else 1
    return [(.076,y,.142,.058,0,1),(.09,y,.099,.054,.16,1),
            (.096,y+.004*s,.069,.048,.4,1),(.095,y+.013*s,.039,.039,.84,1),
            (.091,y+.015*s,.018,.038,1,2),(.087,y+.016*s,.004,.031,1,2),
            (.087,y+.016*s,.003,.002,1,2)]


def down(ts, body, tube, verts, weights, faces, uvs):
    for side in (-1,1):
        tube([(.071,-2.046,.198,.001,0,0),(.061,-1.98,.19,.022,0,4),
              (.043,-1.91,.184,.039,0,1)],7,side,'A10','A10')
    rand = Random(521).uniform
    # Sample the actual skin triangles so each hair remains rooted during a bend.
    for i in range(1,len(ts)-3):
        for j in range(29):
            a = -.48 + (j+rand(.05,.95))*4.1/29
            p,w = body(i,a)
            q,v = body(i+1,a)
            t = rand(.04,.96)
            n = V((cos(a),0,sin(a)))
            root = V(p).lerp(V(q),t)-n*.005
            tangent = V((-sin(a),0,cos(a)))
            edge = (tangent+V((0,rand(-1,1),0))).normalized()*.0022
            tip = root+n*rand(.026,.070)+V((0,rand(-.022,.006),0))+tangent*rand(-.01,.01)
            k = len(verts)
            verts.extend([root-edge,root+edge,tip])
            weights.extend([{b:(1-t)*w.get(b,0)+t*v.get(b,0) for b in w.keys()|v.keys()}]*3)
            faces.append((k,k+1,k+2) if edge.cross(tip-root).y>0 else (k,k+2,k+1))
            uvs.extend([(648,241),(648,241),(616,241)])
