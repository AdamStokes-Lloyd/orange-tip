"""The four wing faces of Papilio machaon, painted along its veins. No photograph is used.

Bingham (Fauna of British India, Butterflies 2, 1907, p. 36) describes the marks space by
space. UK Butterflies describes the broad dark bands of the British race, britannicus.
Across from the hinge is x and forwards is y, in the same units as the wing meshes.
"""
import numpy as np

SIZE = 1024
SCALE = 574

# The root of each vein, a point that bends it, and where it meets the edge.
FORE_VEINS = [
    ((0,-.025),(.40,.012),(.738,-.052)),            # 2A, along the hind margin
    ((.33,.14),(.56,.105),(.802,.075)),             # CuA2
    ((.485,.235),(.66,.200),(.850,.195)),           # CuA1
    ((.555,.31),(.71,.300),(.892,.310)),            # M3
    ((.565,.365),(.73,.385),(.928,.420)),           # M2
    ((.545,.425),(.74,.475),(.958,.520)),           # M1
    ((.54,.432),(.745,.522),(.975,.592)),           # R5
    ((.54,.450),(.745,.607),(.940,.668)),           # R4
    ((.47,.415),(.655,.605),(.840,.665)),           # R3
    ((.40,.37),(.55,.530),(.720,.632)),             # R2
    ((.30,.295),(.42,.450),(.570,.570)),            # R1
    ((0,.045),(.20,.295),(.430,.492)),              # Sc
]
FORE_CELL = [(0,.035),(.13,.165),(.27,.275),(.42,.385),(.53,.445),(.565,.385),(.555,.31),
             (.485,.235),(.33,.14),(.15,.05),(0,-.012)]
HIND_VEINS = [
    ((0,-.06),(.125,-.32),(.205,-.665)),            # 2A, along the body
    ((.19,-.275),(.27,-.48),(.315,-.715)),          # CuA2
    ((.30,-.375),(.385,-.53),(.425,-.705)),         # CuA1
    ((.385,-.35),(.50,-.475),(.588,-.622)),         # M3, which runs on down the tail
    ((.425,-.275),(.56,-.345),(.690,-.465)),        # M2
    ((.42,-.195),(.57,-.235),(.722,-.325)),         # M1
    ((.33,-.095),(.52,-.115),(.712,-.185)),         # Rs
    ((.06,.005),(.35,.045),(.648,-.055)),           # Sc and R1
]
HIND_CELL = [(0,0),(.17,-.028),(.33,-.095),(.42,-.195),(.425,-.275),(.385,-.35),
             (.30,-.375),(.19,-.275),(.09,-.15),(0,-.06)]
TAIL_ROOT = [(.630,-.580),(.545,-.655)]


def cubic(a, b, c, d, n):
    t = (np.arange(n)/n)[:,None]
    a,b,c,d = map(np.array,(a,b,c,d))
    return (1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d


def outline(fore, male):
    """Clockwise from the hinge. Returns the points and where the outer edge starts and ends."""
    if fore:
        # Hers are fuller towards the hind corner. His outer edge is hollowed a little.
        hollow = .016 if male else 0
        arcs = [((0,.052),(.20,.36),(.60,.655),(.885,.665),11),
                ((.885,.665),(.957,.668),(.988,.628),(.968,.555),5),
                ((.968,.555),(.915-hollow,.38),(.855-hollow,.17),(.765-hollow,-.005),16),
                ((.765-hollow,-.005),(.745-hollow,-.062),(.70,-.067),(.655,-.056),4),
                ((.655,-.056),(.44,-.02),(.20,-.03),(0,-.06),8)]
        return np.concatenate([cubic(*arc) for arc in arcs]),(14,36)
    points = [cubic((0,.03),(.22,.088),(.47,.075),(.648,-.055),9)]
    ends = [(.648,-.055),(.712,-.185),(.722,-.325),(.690,-.465),*TAIL_ROOT,
            (.425,-.705),(.315,-.715),(.205,-.665)]
    bulge = [.012,.010,.012,.012,0,.010,.008,.012]
    for a,b,out in zip(ends,ends[1:],bulge):
        # Shallow bays between the veins, on an edge that is rounded as a whole.
        a,b = np.array(a),np.array(b)
        across = np.array([-(b-a)[1],(b-a)[0]])/np.linalg.norm(b-a)
        n = 2 if out == 0 else 4
        for t in np.arange(n)/n:
            points.append([a+(b-a)*t+across*(out*2.2*np.sin(np.pi*t)-out*1.6*np.sin(np.pi*t)**2)])
    points.append(cubic((.205,-.665),(.125,-.56),(.135,-.30),(0,-.075),9))
    return np.concatenate(points),(9,39)


def tail(t):
    """The middle of the tail and its half width, from the wing (0) to the tip (1)."""
    a,b = map(np.array,TAIL_ROOT)
    root = (a+b)/2
    middle = root+np.array([.135*t-.045*t*t,-.205*t-.055*t*t])
    width = np.interp(t,[0,.15,.35,.6,.8,.92,1],[.0567,.030,.0185,.0205,.026,.022,.004])
    return middle,width


def place(fore, lower, x, y):
    """Where a point of a wing lies in the picture, in pixels from its lower left corner."""
    if fore:
        return 6+(x+.012)*SCALE,8+(y+.075)*SCALE+512*lower
    if not lower:
        return 590+(x+.012)*SCALE,1018-(.095-y)*SCALE
    # Turned half round, so that the two tails lie side by side.
    return 1018-(x+.012)*SCALE,6+(.095-y)*SCALE


def segments(points, x, y):
    """Distance from a line through the points, and which side of it: + is to its left."""
    best,side = np.full(x.shape,9.,'f'),np.ones(x.shape,'f')
    for (ax,ay),(bx,by) in zip(points,points[1:]):
        dx,dy = bx-ax,by-ay
        t = np.clip(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy+1e-12),0,1)
        d = np.hypot(x-ax-t*dx,y-ay-t*dy)
        near = d < best
        best = np.where(near,d,best)
        side = np.where(near,np.sign(dx*(y-ay)-dy*(x-ax)),side)
    return best,side


def within(points, x, y):
    inside = np.zeros(x.shape,bool)
    for (ax,ay),(bx,by) in zip(points,np.roll(points,-1,0)):
        crosses = (ay > y) != (by > y)
        inside ^= crosses & (x < (bx-ax)*(y-ay)/(by-ay+1e-12)+ax)
    return inside


def bend(a, b, c, on=.06):
    t = np.linspace(0,1,15)[:,None]
    a,b,c = map(np.array,(a,b,c))
    line = (1-t)**2*a+2*t*(1-t)*b+t*t*c
    way = (c-b)/np.linalg.norm(c-b)
    return np.concatenate([line,[c+way*on]])


def face(fore, lower, male, x, y, rng):
    def soft(value, width=.0035):
        return np.clip(value/width+.5,0,1)

    def cloud(k):
        # Slow variation, the same at any size of picture.
        grid = rng.standard_normal((k+2,k+2)).astype('f')
        px,py = np.clip(x+.02,0,1.09)/1.1*k,np.clip(y+.92,0,1.63)/1.64*k
        i,j = px.astype(int),py.astype(int)
        f,g = px-i,py-j
        f,g = f*f*(3-2*f),g*g*(3-2*g)
        return (1-g)*((1-f)*grid[j,i]+f*grid[j,i+1])+g*((1-f)*grid[j+1,i]+f*grid[j+1,i+1])

    # About one pixel to a scale, in clumps of two or three.
    grain = rng.random(x.shape).astype('f')
    clump = (grain+np.roll(grain,1,0)+np.roll(grain,1,1)+np.roll(grain,(1,1),(0,1)))/4
    speckle = np.clip(.5+(.45*(grain-.5)+.95*(clump-.5))*1.25,0,1)

    def dust(amount):
        return np.clip((amount*1.12-.06-speckle)*3.4+.5,0,1)*(amount > .015)

    points,(first,last) = outline(fore,male)
    margin,_ = segments(points[first:last+1],x,y)
    margin = np.where(within(points,x,y),margin,-margin)
    rough = .0035*cloud(70)+.0022*(speckle-.5)*2+.004*cloud(26)
    margin_ = margin+rough*.6

    # Number the spaces between the veins, and say how far across each one a point is.
    lines = [segments(bend(*vein),x,y) for vein in (FORE_VEINS if fore else HIND_VEINS)]
    turn = 1
    space = np.zeros(x.shape,int)
    for d,s in lines:
        space += (s*turn > 0)
    dist = np.stack([d*s*turn for d,s in lines])
    edge = segments(points[-9:] if fore else points[-10:],x,y)[0]
    below = np.where(space > 0,np.take_along_axis(dist,np.maximum(space-1,0)[None],0)[0],edge)
    costa = segments(points[:first+1],x,y)[0]
    above = np.where(space < len(lines),-np.take_along_axis(dist,np.minimum(space,len(lines)-1)[None],0)[0],costa)
    across = np.clip(2*np.abs(below)/(np.abs(below)+np.abs(above)+1e-6)-1,-1,1)
    cell_line = np.array(FORE_CELL if fore else HIND_CELL)
    cell = within(cell_line,x,y)
    cell_edge = segments(np.concatenate([cell_line,cell_line[:1]]),x,y)[0]
    vein = np.minimum.reduce([d+.5*np.maximum(0,.012-np.hypot(x,y)) for d,_ in lines])
    vein = np.minimum(vein,cell_edge)
    root = np.hypot(x,y)

    black = np.array([25,21,20.])
    # Stronger than life, because bright sun in the game washes it out.
    yellow = np.array([252,206,58.]) if male else np.array([253,210,70.])
    if lower:
        yellow = np.array([250,222,118.]) if male else np.array([251,226,130.])
    blue = np.array([98,138,198.])
    red = np.array([200,66,38.])

    def per(values):
        # One number for each space, from the hind margin round to the front one.
        return np.array(values,'f')[np.minimum(space,len(values)-1)]

    light = np.zeros(x.shape,'f')
    colour = np.repeat(black[None],x.size,0).reshape(*x.shape,3)
    if fore:
        # The dark band is broad at the hind corner and narrows to the tip.
        band = per([.265,.248,.228,.210,.195,.182,.168,.150,.15,.14,.13,.12,.1])
        band = band+.016*across**2-.010*across
        axis = np.array([.545,.335])
        along = (x*axis[0]+y*axis[1])/(axis@axis)
        slant = (x*axis[1]-y*axis[0])/(axis@axis)**.5
        beyond = (x-.560)*.99+(y-.35)*.08
        if not lower:
            # Yellow across the middle of the cell and again, narrower, at its end.
            bars = np.minimum(along-.405-.35*slant,.635+.25*slant-along)
            bars = np.maximum(bars,np.minimum(along-.775-.2*slant,.915+.15*slant-along))
            light = np.where(cell,soft(bars*.64+rough),0)
            starts = np.select([space <= 1,space <= 3,space <= 6],
                               [root-.335-.25*(y+.03),np.full(x.shape,1.),beyond-.036],beyond-.012)
            streak = np.minimum(margin_-band,starts+rough)
            # A square spot and a thin streak beside the front edge.
            streak = np.where(space == 8,np.minimum(.745-x,x-.660),streak)
            streak = np.where(space == 9,np.minimum(.012,.05-abs(x-.60)),streak)
            streak = np.where(space >= 10,-1,streak)
            light = np.where(cell,light,soft(streak))
            light *= np.where((space > 7) & ~cell,.75,1)
            # The dark diamond in the space next to the tip.
            diamond = abs(margin-.215)/.040+abs(across)/.95
            light *= np.where(space == 7,np.clip((diamond-1)*7,0,1),1)
            wide = (.0088 if male else .0096)+.004*np.clip(1-margin/.35,0,1)
            light *= soft(vein-wide+rough*.5)
            colour += (yellow-colour)*light[...,None]
            # Yellow scales sprinkled on the base, along the middle of the band and by the tip.
            base = np.clip((.40-root)*5,0,1)*np.clip(.62-.9*np.clip((y-.62*x-.03)*7,0,1),0,1)
            stripe = .55*np.exp(-((margin-band*.62-.012)/.027)**2)*(1-.75*across**2)*(space < 9)
            tip = .55*np.exp(-((x-.862)/.030)**2-((y-.600)/.022)**2)
            sprinkled = np.maximum.reduce([base*.72*(.8+.25*cloud(9)),stripe,tip])*(1-light)
            colour += (yellow*.93-colour)*(dust(sprinkled)*.85)[...,None]
            marks = soft(np.minimum(margin_-.034,.080-.034*across**2-margin_))*soft(.80-abs(across),.12)
            marks *= (space < 9)
            colour += (yellow-colour)*marks[...,None]
        else:
            colour[:] = yellow
            ink = np.zeros(x.shape,'f')
            def draw(amount):
                np.maximum(ink,amount,out=ink)
            draw(np.where(cell,soft(.048-abs(along-.70+.1*slant)*.66,.012),0)*.95)
            draw(np.where(cell,soft(.022-abs(along-.985)*.64,.012),0)*.95)
            draw(np.where(cell,0,soft(np.minimum(.058-beyond+.012*cloud(22),beyond+.012),.012)
                          *((space > 3) & (space < 7))*soft(.13-abs(y-.385),.03))*.95)
            # Two dark lines hold a pale band sprinkled with black between them.
            inner = band-.012
            outer = .100+.012*across**2
            draw(soft(.0105-abs(margin_-inner)))
            draw(soft(.0085-abs(margin_-outer)))
            middle = (margin > outer)*(margin < inner)
            draw(dust(middle*np.where(space < 2,.62,.34)*(.75+.3*across**2))*.85)
            draw(soft(.0135-abs(margin_-.030)))
            draw(soft((.0058 if male else .0064)-vein+rough*.3))
            colour += (black*1.35-colour)*ink[...,None]
    else:
        # The dark half reaches almost to the cell in the middle spaces.
        band = per([.24,.215,.262,.272,.262,.255,.228,.196,.165])
        band = band+.022*across**2+.013*across
        cream = np.minimum(margin_-band,1)
        corner = np.array([.258,-.612])
        away = np.hypot((x-corner[0]),(y-corner[1]))+rough*.4
        angle = np.arctan2(y-corner[1],x-corner[0])
        eye = .037 if male else .040
        crescents = soft(np.minimum(margin_-.040,.104-.052*across**2-margin_))*soft(.80-abs(across),.10)
        crescents *= (space > 1)*(space < 8)
        inner_edge = segments(points[-10:],x,y)[0]
        if not lower:
            light = np.where(cell,1,soft(cream))
            light *= soft(vein-(.0085 if male else .0092)+rough*.5)
            # A dark crescent closes the cell.
            light *= soft(cell_edge-.0135*(x > .36)*(y < -.12)+rough*.5)
            colour += (yellow-colour)*light[...,None]
            # Black powder over the base and down the side next to the body.
            dark = np.maximum(np.clip((.17-root)*9,0,1),np.clip((.075-inner_edge)*17,0,1)*np.clip((y+.60)*7,0,1))
            colour += (black-colour)*(dust(dark*.92)*.92)[...,None]
            colour += (yellow*.9-colour)*(dust(dark*.20)*.7)[...,None]
            glow = 1.15*np.exp(-((margin-.172)/.040)**2-(across/.60)**2)*(space > 1)*(space < 8)
            colour += (blue-colour)*(dust(np.minimum(glow,.97))*.9)[...,None]
        else:
            colour[:] = yellow
            ink = np.zeros(x.shape,'f')
            def draw(amount):
                np.maximum(ink,amount,out=ink)
            inside = np.where(cell,1.,0)
            inner = band-.010
            outer = .112-.022*across**2
            rows = (space > 0)*(space < 8)
            middle = (margin > outer)*(margin < inner)*(1-inside)*(space > 0)
            colour += (blue*1.02-colour)*(dust(middle*.80*np.exp(-((margin-inner+.038)/.034)**2))*.8)[...,None]
            draw(dust(middle*.40)*.8)
            draw(soft(.0105-abs(margin_-inner))*(1-inside)*rows)
            draw(soft(.0085-abs(margin_-outer))*rows*(space > 1))
            draw(soft(.0135-abs(margin_-.028)))
            draw(soft((.0060 if male else .0066)-vein+rough*.3))
            draw(dust(np.clip((.045-inner_edge)*20,0,1)*.45)*.8)
            colour += (black*1.35-colour)*ink[...,None]
            # Rusty patches against the inner line, on either side of the vein of the tail.
            rust = soft(np.minimum(margin_-inner-.012,inner+.070-margin_),.012)*soft(.72-abs(across),.2)
            rust *= ((space == 3) | (space == 4))*(1-inside)
            colour += (np.array([226,120,48.])-colour)*(rust*(.62+.3*dust(rust*.8)))[...,None]
        colour += (yellow-colour)*crescents[...,None]
        # One red eye at the inner corner, under an arch of black and another of blue.
        near = (space == 1) | (away < eye*1.15)
        if not lower:
            colour += (black-colour)*(soft(eye*2.15-away,.012)*near)[...,None]
        arch = np.exp(-((away-eye*1.62)/(.013))**2)*np.clip(np.cos(angle-1.75)*2.2+.2,0,1)*near
        colour += (blue*1.05-colour)*(dust(arch*1.05)*.95)[...,None]
        colour += (black-colour)*(soft(eye*1.18-away)*near)[...,None]
        colour += (red-colour)*soft(eye-away)[...,None]
        # The tail is black.
        middles = np.array([tail(t)[0] for t in np.linspace(0,1,14)])
        d,_ = segments(middles,x,y)
        behind = (margin < .02)*(d < .075)*(y < -.585)
        colour[behind] = black

    # Yellow fringes between the veins, black where each vein meets the edge.
    fringe = soft(.0095-margin_-.003)*soft(.60-abs(across),.12)*(margin < .02)
    if not fore:
        fringe *= ~((d < .075)*(y < -.60))
    colour += (yellow*1.02-colour)*fringe[...,None]
    # Wings are pleated along the veins and covered in rows of overlapping scales.
    pleat = 1.035-.085*across**2*np.clip(vein*60,0,1)
    rows = np.sin(root*760+3*cloud(18))*.018
    veil = 1+.03*cloud(6)+.085*(speckle-.5)*2+rows
    colour *= (pleat*veil)[...,None]
    return colour


def atlas(male):
    """Upper and lower faces of both wings, in one square picture."""
    rng = np.random.default_rng(1758)
    img = np.zeros((SIZE,SIZE,3),'f')+np.array([60,52,40.])
    py,px = np.mgrid[:SIZE,:SIZE].astype('f')
    for fore in (True,False):
        for lower in (False,True):
            if fore:
                x,y = (px-6)/SCALE-.012,(py-8-512*lower)/SCALE-.075
            elif not lower:
                x,y = (px-590)/SCALE-.012,.095-(1018-py)/SCALE
            else:
                x,y = (1018-px)/SCALE-.012,.095-(py-6)/SCALE
            points,_ = outline(fore,male)
            ring = np.concatenate([points,points[:1]])
            window = (x > -.03)*(x < 1.02)*(y > -.94)*(y < .70)
            if fore:
                window &= (y > -.10)
            rows,cols = np.where(window.any(1))[0],np.where(window.any(0))[0]
            cut = (slice(rows[0],rows[-1]+1),slice(cols[0],cols[-1]+1))
            x,y = x[cut],y[cut]
            keep = within(points,x,y) | (segments(ring,x,y)[0] < .013)
            if not fore:
                middles = np.array([tail(t)[0] for t in np.linspace(0,1,24)])
                widths = np.array([tail(t)[1] for t in np.linspace(0,1,24)])
                for (mx,my),w in zip(middles,widths):
                    keep |= np.hypot(x-mx,y-my) < w+.014
            colour = face(fore,lower,male,x,y,rng)
            img[cut] = np.where(keep[...,None],colour,img[cut])
    return np.clip(img,0,255)
