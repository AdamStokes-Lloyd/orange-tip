"""Colour and cuticle settings for stride.py -- marbled-white."""
from math import sin, cos, pi
from random import Random
import numpy as np
from mathutils import Vector as V


def radius(t, i):
    return (.136 + .084*sin(pi*t)**.82) * (.93 if i%3 == 0 else 1)


def paint(atlas, bounds, spot):
    # Distance around the cuticle from the dorsal midline in atlas pixels.
    y,x = np.indices((256,596))
    d = abs(y-127.5) + .48*np.sin(x*.14+y*.05)
    f = np.interp(x/595,bounds,range(14))
    folds = np.interp(x/595,bounds,np.cumsum([0,4,3,5,5,5,5,5,5,5,5,4,4,4]))
    grain = np.random.default_rng(13).normal(0,.019,x.shape)
    light = 1 + grain - .12*np.exp(-22*np.sin(pi*f)**2)
    light -= .089*(.5+.5*np.cos(2*pi*folds+.6*np.sin(y*.13)))**4
    col = atlas[:,:596,:3]
    col[:] = (.41,.61,.125)
    for centre,width,c in [(0,5,(.083,.245,.041)),(6,1.6,(.91,.93,.46)),
                           (31,2,(.77,.86,.31)),(68,6,(.99,.95,.57)),
                           (76,2,(.24,.42,.065))]:
        col += (np.array(c)-col)*np.clip((width+1-abs(d-centre))/2,0,1)[:,:,None]
    col *= light[:,:,None]
    for i in (2,3,4,5,6,7,8,9,12):
        for side in (-1,1):
            u = 595*(bounds[i]*.42+bounds[i+1]*.58)
            spot(u,128+side*58,2.2,3,(.91,.78,.37))
            spot(u,128+side*58,1.2,2,(.115,.049,.017))
    head = atlas[:224,600:764,:3]
    head[:] = np.array([.62,.325,.125])*(.65+.66*head.mean(axis=2)[:,:,None])


def down(ts, body, tube, verts, weights, faces, uvs):
    for side in (-1,1):
        tube([(.077,-2.042,.231,.001,0,4),(.068,-1.969,.207,.022,0,4),
              (.047,-1.912,.184,.036,0,4)],7,side,'A10','A10')
    rand = Random(297).uniform
    # Fine tapered hairs sharing the adjacent rings' skin weights.
    for i in range(1,len(ts)-3):
        for j in range(11):
            a = -.43 + (j+rand(.1,.9))*4/11
            t = rand(.05,.95)
            p,w = body(i,a)
            q,v = body(i+1,a)
            base = V(p).lerp(V(q),t)
            n = V((cos(a),0,sin(a)))
            edge = V((-sin(a),rand(-1,1),cos(a)))*.00165
            k = len(verts)
            verts.extend([base-edge-.002*n,base+edge-.002*n,
                          base+n*rand(.014,.033)+V((0,-.011,0))])
            weights.extend([{b:(1-t)*w.get(b,0)+t*v.get(b,0) for b in w.keys()|v.keys()}]*3)
            faces.append((k,k+1,k+2))
            uvs.extend([(616,241)]*3)
