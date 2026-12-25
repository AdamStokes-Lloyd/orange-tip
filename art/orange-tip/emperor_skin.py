"""Saturnia pavonia pigment and tufts for the Stride mesh."""
from math import sin, cos, pi, tau
import random
import bpy
import numpy as np
from mathutils import Vector as V


def paint(atlas, bounds):
    # Keep Silique's head sutures, eyes and foot palette. Alpha is growth
    # order, independent of RGB even where it is zero.
    atlas[:,600:,3] = .15
    atlas[227:,600:,3] = .4
    y,x = np.indices((256,600))
    a = tau*y/255-pi/2
    h = np.sin(a)
    f = np.interp(x/595,bounds,np.arange(14))
    noise = np.sin(.34*x+np.sin(.26*y))*np.cos(.17*y)+.56*np.sin(.19*x-.31*y)
    d = abs(f%1-.5)+.017*noise+.019*np.sin(a*5+f)
    green = np.clip((d-.136)*25,0,1)
    glow = (.81+.18*h+.07*noise+.12*np.cos(f*6*pi))
    skin = glow[:,:,None]*np.array([.31,.69,.063])
    skin[:,:,0] += .055*np.cos(2*a)**4
    atlas[:,:600,:3] = (.014,.018,.012)+green[:,:,None]*(skin-(.014,.018,.012))
    band = np.exp(-((h+.25)/.16)**2)
    atlas[:,:600,3] = np.clip((.22+.83*d+.055*noise)*green+.46*band*green,0,1)
    for i,c in enumerate([(1,.56,.034,.83),(1,.22,.085,.86),(.009,.008,.006,0)]):
        atlas[232:,32*i:32*i+27] = c
    pixels = np.ascontiguousarray(atlas[::2,::2],dtype='f')
    pixels[:,:,:3] = np.round(pixels[:,:,:3]**(1/2.2)*63)/63
    pixels[:,:,3] = np.round(pixels[:,:,3]*31)/31
    image = bpy.data.images.new('Emperor growth',384,128,alpha=True)
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def radius(t):
    return .189+.047*sin(pi*t)-.055*max(0,1-t/.20)


def tufts(centres,names,axis,height,verts,faces,weights,uvs):
    rand = random.Random(447).uniform
    along = V((0,1,0))
    palette = []
    for i,t in enumerate(centres):
        for j in range(6):
            a = pi/8*(2*j-1)
            n = V((cos(a),0,sin(a)))
            cross = n.cross(along)
            p = V((radius(t)*n.x,axis(t),height(t)+.89*radius(t)*n.z))
            size = rand(.023,.03)*(.8 if i<2 else 1)
            def point(q,colour):
                verts.append(q)
                weights.append({names[i]:1})
                palette.append((13+32*colour,244))
            k = len(verts)
            colour = int(j in (1,4) or rand(0,1)<.24)
            for r,z in [(1,-.27),(.81,.64)]:
                for m in range(5):
                    b = tau*m/5
                    point(p+size*(z*n+r*(along*cos(b)+cross*sin(b))),colour)
            point(p+size*n,colour)
            for m in range(5):
                u,v = k+m,k+(m+1)%5
                faces.extend([(u,v,v+5,u+5),(u+5,v+5,k+10)])
            for m in range(5):
                b = m*2.4+i
                direction = along*cos(b)+cross*sin(b)
                base = p+size*(.73*n+.25*direction)
                w = n.cross(direction)*.003
                k = len(verts)
                for q in (base-w,base+w,base+size*(rand(1.2,2.6)*n+rand(.45,1.65)*direction)):
                    point(q,2)
                faces.append((k,k+1,k+2))
    uvs.extend(palette[index] for face in faces for index in face)
