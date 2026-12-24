"""Generate a small cutout atlas for the three woodland shrubs in Blender."""
from math import cos, sin, tau

import bpy
import numpy as np


def hedge_atlas():
    # Each row holds a spray of leaves, spring blossom and autumn fruit.
    n = 160
    y, x = np.mgrid[0:n, 0:n].astype('f') / n
    canvas = np.zeros((4*n, 3*n, 4), dtype='f')
    rng = np.random.default_rng(510)
    uniform = rng.uniform

    def paint(mask, colour, light=1):
        tile[mask, :3] = np.asarray(colour) * (light[mask, None] if np.ndim(light) else light)
        tile[mask, 3] = 1

    def stem(a, b, width=.01):
        dx, dy = b[0]-a[0], b[1]-a[1]
        t = np.clip(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy), 0, 1)
        paint((x-a[0]-dx*t)**2+(y-a[1]-dy*t)**2 < width**2, (124, 137, 53))

    def leaf(a, b, width):
        dx, dy = b[0]-a[0], b[1]-a[1]
        t = np.clip(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy), 0, 1)
        s = ((x-a[0])*dy-(y-a[1])*dx) / np.hypot(dx,dy) / width
        k = abs(s)
        shape = np.maximum(0, np.sin(t*np.pi))**.78
        if species == 0:  # Three pairs of lobes, cut deeply near the stalk.
            shape *= .77+.27*np.sin(18*t+.54*s)+.15*t
        elif species == 1:
            shape *= 1.22-.52*t
        teeth = (.016 if species == 2 else .056)*np.sin(90*t+2*s)
        vein = np.sin((t-.34*k+.09*k*k+.025*s)*22)
        light = .79+.21*t-.09*k+.09*s+.10*vein+.04*rng.standard_normal(x.shape)
        light += .28*np.exp(-1100*s*s)+.18*np.exp(-32*vein**2)*(1-.6*k)
        light += .18*(k > shape-.08)
        paint((t>0)&(t<1)&(k<shape*(1+teeth)), greens[species], light*uniform(.81,1.17))

    def bead(cx, cy, radius, colour, height=1):
        u, v = (x-cx)/radius, (y-cy)/(radius*height)
        q = u*u+v*v
        light = .49+.43*np.sqrt(np.maximum(0,1-q))+.18*v-.13*u
        paint(q < 1, colour, light)
        paint((u+.34)**2+(v-.39)**2 < .034, (240,228,198), .84)

    def flower(cx, cy, radius):
        u, v = (x-cx)/radius, (y-cy)/radius
        angle = np.arctan2(v,u)+uniform(0,tau)
        r = np.hypot(u,v)
        petal = np.cos(5*angle)
        mask = r < .68+.32*np.sqrt((1+petal)*.5)
        paint(mask, (255,248,229), .75+.18*r+.065*petal+.055*v+.025*np.cos(29*angle))
        paint(r<.35, (230,193,99), .82+.16*np.sin(13*angle))
        for i in range(11):
            a = i*tau/11
            paint((u-.43*cos(a))**2+(v-.43*sin(a))**2 < .004, (117,66,38))

    greens = [(132,165,73), (114,153,78), (157,190,72)]
    for species in range(3):
        row = canvas[species*n:(species+1)*n]
        tile = row[:, :n]
        stem((.5,0),(.5,.45),.014)
        if species == 2:
            stem((.5,.3),(.5,.8))
            for i in range(5):
                sign = 1 if i%2 else -1
                leaf((.5,.1+.104*i),(.5+sign*(.426-i*.034),.416+.114*i),.14)
            leaf((.5,.62),(.56,.98),.12)
        else:
            for sign in (-1,1):
                leaf((.5,.15),(.5+sign*.444,.54),.183)
            leaf((.5,.218),(.485,.977),.231)

        tile = row[:, n:2*n]
        # Bilberry bells hang from short green stalks. Other flowers face out.
        if species == 2:
            stem((.5,0),(.48,.36),.025)
            bead(.5,.54,.346,(210,95,112),.96)
            paint(((x-.5)/.145)**2+((y-.826)/.065)**2<1,(110,40,48))
            paint(((x-.5)/.067)**2+((y-.85)/.046)**2<1,(239,189,110))
        else:
            bunch = [(.28,.44,.213),(.72,.4,.19),(.48,.77,.204),(.52,.47,.23)]
            if species == 1:
                bunch = [(.5,.555,.412)]
            for cx,cy,r in bunch:
                stem((.5,0),(cx,cy))
                flower(cx,cy,r)

        tile = row[:, 2*n:]
        if species == 0:
            for cx,cy in [(.27,.44),(.67,.51),(.42,.77)]:
                stem((.5,0),(cx,cy),.016)
                bead(cx,cy,.17,(207,43,22),1.11)
                bead(cx+.032,cy+.12,.031,(74,38,17))
        elif species == 1:
            stem((.5,0),(.5,.34),.035)
            for i in range(5):
                for j in range(3):
                    bead(.29+j*.18+.03*(i%2),.33+i*.128,.119,
                         (64,44,68) if i else (156,45,38))
        else:
            stem((.5,0),(.5,.35),.025)
            bead(.5,.55,.321,(69,78,122))
            bead(.51,.72,.083,(37,35,55))

    # A distant spray carries a whole twig so the back row can be much simpler.
    tile = canvas[3*n:, :n]
    species = 0
    stem((.5,0),(.47,.85),.012)
    for i in range(7):
        base = (.5-.006*i,.05+i*.097)
        for sign in (-1,1):
            tip = (.49+sign*(.39-.004*i*i),base[1]+uniform(.06,.18))
            stem(base,tip,.007)
            for j in range(3):
                a = (.49+(tip[0]-.49)*j/3,base[1]+(tip[1]-base[1])*j/3)
                leaf(a,(a[0]+.13*sign,a[1]+(.16 if (i+j)%2 else -.06)),.085)
    leaf((.47,.76),(.52,.98),.085)

    # Extend colour into transparent texels for mipmaps.
    filled = canvas[:,:,3] > 0
    for _ in range(4):
        for shift, axis in [(1,0),(-1,0),(1,1),(-1,1)]:
            new = ~filled & np.roll(filled,shift,axis)
            canvas[new,:3] = np.roll(canvas,shift,axis)[new,:3]
            filled |= new
    canvas[:,:,:3] = np.clip(canvas[:,:,:3]/255,0,1)
    image = bpy.data.images.new('Hedge through the year', 3*n, 4*n, alpha=True)
    image.pixels.foreach_set(canvas.ravel())
    image.pack()
    return image
