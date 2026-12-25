from math import sin, cos, pi, tau, exp
from mathutils import Vector as V
from orange_forms import Y, smooth


def arch():
    # Side elevation of the midrib. Old leaf tissue rolls under on the
    # left, flattens across the crown, then turns down into a tucked tip.
    profile = [(-1.134,.006),(-1.52,.222),(-1.433,.74),(-1.135,1.154),
               (-.683,1.338),(-.136,1.306),(.396,1.199),(.89,1.083),
               (1.335,.844),(1.461,.352),(1.25,-.028)]


    def spine(t):
        u = t*(len(profile)-1)
        i = min(int(u),len(profile)-2)
        f = u-i
        a,b,c,d = [V(profile[max(0,min(k,len(profile)-1))]) for k in range(i-1,i+3)]
        x,h = b + .5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*(3*(b-c)+d-a)))
        return V((x,.08*sin(7*t)*sin(pi*t),h))

    def surface(t,s):
        r, sign = abs(s), 1 if s>0 else -1
        p = spine(t)
        tangent = (spine(min(1,t+.001))-spine(max(0,t-.001))).normalized()
        out = tangent.cross(Y).normalized()
        # Shallow sinuses separate the six lobes along each margin.
        # Shift the lobes slightly on the far side and follow the painted veins.
        phase = tau*((t-.15-.011*sign)/.154) + .23*sin(12*t+sign)
        lobe = .154*cos(phase)-.037*cos(2*phase)+.027*sin(45*t+sign)
        width = .042 + .69*sin(pi*t)**.36 + .84*sin(pi*t)**1.86
        edge = .009*sin(212*t+sign)+.016*sin(81*t-sign)
        for centre in ([.37,.655,.831] if sign>0 else [.27,.593,.76]):
            edge -= .096*exp(-((t-centre)/.009)**2)
        width *= .934+lobe*r**1.3+edge*r**5
        # The edge turns back on itself, with a stronger curl on one side.
        bend = .50+.19*sign+.29*sin(9*t+sign)
        across = width*sin(bend*r)/bend
        drop = width*(1-cos(bend*r))/bend*.54
        flute = .039*r*sin(phase-3*r)+.084*r**4*sin(31*t+sign)
        flute += .029*r*r*cos(78*t+3*s)+.012*exp(-r*34)
        sweep = r*r*(.054*sin(phase)+.112+.046*sin(16*t+sign))
        p += sign*across*Y
        p += (out*(flute-drop)+tangent*sweep)*smooth(0,.10,min(t,1-t))
        # Broad matted ends turn into the litter. Leave a little of the
        # surface below zero to avoid a daylight seam at grazing angles.
        end = 1-smooth(.012,.092,min(t,1-t))
        p.z -= end*(.086*r*r+.04*r*(1-sin(t*29+sign)))
        p.z += s*.105*sin(pi*t)*cos(6*t)
        if p.z < 0:
            p.z = .012*(exp(p.z/.012)-1)
        return p

    return surface
