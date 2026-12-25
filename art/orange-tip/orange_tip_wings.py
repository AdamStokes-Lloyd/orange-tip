"""Scale fields for Anthocharis cardamines, in the same coordinates as the wing meshes."""
import numpy as np

# Each cubic begins at the previous endpoint. Walk clockwise from the hinge.
FORE = [
    ((0,.055),(.22,.368),(.67,.676),(.872,.653)),
    ((.872,.653),(.998,.642),(1.032,.512),(.979,.345)),
    ((.979,.345),(.924,.157),(.847,.002),(.669,-.009)),
    ((.669,-.009),(.45,-.02),(.166,.019),(0,-.044)),
]
HIND = [
    ((0,.017),(.218,.071),(.558,.119),(.706,.013)),
    ((.706,.013),(.877,-.106),(.847,-.365),(.69,-.529)),
    ((.69,-.529),(.539,-.696),(.322,-.656),(.202,-.491)),
    ((.202,-.491),(.094,-.34),(.05,-.171),(0,-.092)),
]


def outline(fore):
    pts = []
    for a,b,c,d in FORE if fore else HIND:
        for t in np.arange(0,1,.0625):
            p = (1-t)**3*np.array(a)+3*t*(1-t)**2*np.array(b)+3*t*t*(1-t)*np.array(c)+t**3*np.array(d)
            pts.append(p)
    return pts


def atlas(male):
    """Upper and lower faces of both wings. No photographic textures."""
    n = 512
    rng = np.random.default_rng(212)
    img = np.empty((2*n,2*n,3),dtype='f')
    v,u = np.mgrid[:n,:n].astype('f')/(n-1)
    x = u*1.1-.04

    def fade(t):
        return np.clip(t,0,1)

    def mix(a,b,t):
        return a+(np.array(b)-a)*fade(t)[...,None]

    def noise(k):
        grid = rng.standard_normal((k+2,k+2)).astype('f')
        i,j = (u*k).astype(int),(v*k).astype(int)
        f,g = u*k-i,v*k-j
        f,g = f*f*(3-2*f),g*g*(3-2*g)
        return ((1-g)*((1-f)*grid[j,i]+f*grid[j,i+1]) +
                g*((1-f)*grid[j+1,i]+f*grid[j+1,i+1])).astype('f')

    for fore in (False,True):
        y = v*.87-(.13 if fore else .71)
        pts = outline(fore)
        grain = noise(428)
        stipple = noise(168)
        warp = noise(20)*.012+noise(48)*.006+stipple*.004+grain*.004
        root = np.hypot(x, y)
        def segment(p,q):
            a,b = p
            dx,dy = q[0]-a,q[1]-b
            t = fade(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy))
            return np.hypot(x-a-t*dx,y-b-t*dy)

        # Branching veins enclose a long cell, then radiate to the scallops.
        fork = (.54,.345) if fore else (.365,-.205)
        high = (.516,.441) if fore else (.38,-.092)
        low = (.465,.219) if fore else (.29,-.29)
        dist = segment((0,.032),high)
        for a,b in [(high,fork),(fork,low),(low,(0,-.025))]:
            dist = np.minimum(dist,segment(a,b))
        ends = [10,13,16,20,24,28,32,36,40,45] if fore else [13,17,21,25,29,33,37,41,45,49]
        ribs = np.zeros_like(x)
        for i,idx in enumerate(ends):
            start = [high]*3+[fork]*2+[low]*3+[(.15,-.014 if fore else -.14)]*2
            a,b = np.array(start[i]),pts[idx]
            knee = .55*a+.45*b+np.array([.022,.008 if fore else -.008])
            dist = np.minimum(dist,np.minimum(segment(a,knee),segment(knee,b)))
            ribs += np.exp(-segment(b*.87+knee*.13,b)**2/.000046)
        edge = np.minimum.reduce([segment(p,q) for p,q in zip(pts,pts[1:])])
        veins = np.exp(-dist**2/.000005)+.25*np.exp(-dist**2/.000055)
        dust = noise(90)*.23+grain*.33
        # Irregular pale windows between darker, lichen-like bands.
        xx = x+warp
        yy = y+noise(12)*.013+warp*.58
        field = .74*noise(9)+.32*noise(22)+.22*noise(56)+.27*stipple+.23*grain
        if not fore:
            for a,b,w,h in [(.20,-.141,.092,.053),(.28,-.246,.050,.063),
                            (.36,-.114,.081,.049),(.46,-.168,.055,.066),
                            (.584,-.09,.065,.095),(.697,-.185,.082,.065),
                            (.653,-.296,.071,.053),(.544,-.386,.079,.068),
                            (.421,-.439,.070,.073),(.293,-.382,.060,.066),
                            (.753,-.359,.052,.073),(.630,-.517,.049,.073),
                            (.495,-.566,.054,.061),(.363,-.542,.045,.057)]:
                field += 2.36*np.exp(-((xx-a)/w)**2-((yy-b)/h)**2)
        olive = mix(np.array([58,61,32]),[195,184,75],.51+dust+.12*noise(23))
        # Broken, narrow bands run between veins rather than a few flat spots.
        field += .39*noise(36)+.22*noise(104)-1.08*veins
        windows = fade((field-1.21)*3.1)
        for under in (False,True):
            colour = mix(np.array([246,244,226]),[219,227,220],.5+.28*noise(5))
            colour = mix(colour,[45,52,49],(.29-root)*3.7+dust*fade(1-root*2.6))
            if fore:
                costa = (y-.048-.96*x+.312*x*x+warp)
                colour = mix(colour,[71,74,51] if under else [61,62,53],
                             (costa+.018)*30+dust*.58)
                if male:
                    # The dark cell mark touches the uneven inside of the orange patch.
                    orange = fade((xx+.39*yy-.734+.02*noise(12)+.022*dust)*38)
                    saffron = mix(np.array([255,157,18]),[218,70,3],.44+.25*noise(5)+dust*.21)
                    if under:
                        saffron = mix(saffron,[255,206,66],.54)
                    colour = mix(colour,saffron,orange)
                cap = xx+.29*yy+.013*grain+.011*stipple+veins*.047
                if under:
                    fringe = fade((cap-(.989 if male else .978))*36)
                    colour = mix(colour,mix(olive,[240,238,205],fade(field*1.7+.48)),fringe)
                else:
                    mask = fade((cap-(1.10 if male else .994))*29)
                    colour = mix(colour,[35,34,32],mask*fade(.94+dust*.36))
                spot = ((xx-.552+(yy-.415)*.24)/(.024 if male else .034))**2+((yy-.415)/.055)**2
                colour = mix(colour,[32,32,29],(1.14-spot)*4)
            elif under:
                colour = mix(olive,colour,windows)
            else:
                colour = mix(colour,[118,130,99],(.21+.08*noise(6))*(1-windows))
            colour = mix(colour,[63,59,44],veins*(.16 if under else .22))
            colour = mix(colour,[52,49,41],ribs*fade((.022-edge)*70))
            hairs = np.sin(790*x+430*y+noise(56))
            colour = mix(colour,[255,251,227],fade((.012-edge+.006*hairs)*190)*(.95-.7*fade(ribs)))
            colour += (grain*9+stipple*3+hairs*2)[...,None]
            row,col = int(under)*n,int(fore)*n
            img[row:row+n,col:col+n] = colour
    return img
