"""Paint the small cut-out maps for the moor plants. No photographs go in.

The bramble and asphodel keep their flowers in the top right of the map (u > .67
and v > .34 in Blender), where the game looks when it takes them off for spring.
"""
import random
from math import cos, sin, pi, tau

import bpy
import numpy as np

SOFT = 3


class Sheet:
    """A transparent page, drawn three times too large and then shrunk."""

    def __init__(self, width, height, seed):
        self.w, self.h = width, height
        self.rgb = np.zeros((height*SOFT, width*SOFT, 3), dtype='f')
        self.ink = np.zeros((height*SOFT, width*SOFT), dtype='f')
        self.noise = np.random.default_rng(seed)
        self.rand = random.Random(seed).uniform
        self.window(0, 0, width, height)

    def window(self, x, y, w, h):
        """Draw in a part of the page, measured from its own lower left in units of its width."""
        self.box = x, y, w, h

    def near(self, points, reach):
        # Only the pixels round the shape, as (rows, columns, x, y).
        x0, y0, w, h = self.box
        k = SOFT*w
        left, low = SOFT*x0, SOFT*y0
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        a = max(left, int(left+(min(xs)-reach)*k))
        b = min(left+k, int(left+(max(xs)+reach)*k)+2)
        c = max(low, int(low+(min(ys)-reach)*k))
        d = min(low+SOFT*h, int(low+(max(ys)+reach)*k)+2)
        if b <= a or d <= c:
            return None
        y, x = np.mgrid[c:d, a:b].astype('f')
        return slice(c, d), slice(a, b), (x-left+.5)/k, (y-low+.5)/k

    def lay(self, rows, cols, mask, colour, light):
        light = np.broadcast_to(np.asarray(light, dtype='f'), mask.shape)
        self.rgb[rows, cols][mask] = np.asarray(colour, dtype='f')*light[mask][:, None]
        self.ink[rows, cols][mask] = 1

    def twig(self, a, b, thick, thin, colour, light=1):
        """A tapering stroke, lit from one side."""
        found = self.near([a, b], thick)
        if not found:
            return
        rows, cols, x, y = found
        dx, dy = b[0]-a[0], b[1]-a[1]
        length = max(1e-6, dx*dx+dy*dy)
        t = np.clip(((x-a[0])*dx+(y-a[1])*dy)/length, 0, 1)
        s = ((x-a[0])*dy-(y-a[1])*dx)/length**.5
        r = np.hypot(x-a[0]-dx*t, y-a[1]-dy*t)
        width = thick+(thin-thick)*t
        self.lay(rows, cols, r < width, colour, light*(.83+.25*t+.23*np.clip(s/thick, -1, 1)))

    def leaf(self, a, b, width, colour, light=1, *, teeth=.06, saw=70, veins=19,
             broad=.77, swell=1.12, taper=.31):
        found = self.near([a, b], width*1.35)
        if not found:
            return
        rows, cols, x, y = found
        dx, dy = b[0]-a[0], b[1]-a[1]
        t = ((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)
        s = ((x-a[0])*dy-(y-a[1])*dx)/np.hypot(dx, dy)/width
        k = abs(s)
        shape = np.maximum(0, np.sin(pi*np.clip(t, 0, 1)))**broad*(swell-taper*t)
        shape *= 1+teeth*(2*((t*saw/tau-.13*k) % 1)-1)
        # The surface puckers between the side veins, and the veins themselves are pale.
        vein = np.sin(veins*(t-.32*k+.063*k*k))
        tone = .77+.075*s+.10*vein+.10*t+.17*np.exp(-60*(vein+1)**2)
        tone = tone+.30*np.exp(-700*s*s)-.10*np.exp(-60*(k-.12)**2)
        tone = tone+.10*(k > shape-.07)+.045*self.noise.standard_normal(x.shape)
        self.lay(rows, cols, (t > 0) & (t < 1) & (k < shape), colour, light*tone)

    def spot(self, centre, rx, ry, turn, colour, light=1, dome=.35):
        found = self.near([centre], max(rx, ry))
        if not found:
            return
        rows, cols, x, y = found
        u = ((x-centre[0])*cos(turn)+(y-centre[1])*sin(turn))/rx
        v = (-(x-centre[0])*sin(turn)+(y-centre[1])*cos(turn))/ry
        q = u*u+v*v
        tone = 1-dome+dome*np.sqrt(np.maximum(0, 1-q))+.13*v
        self.lay(rows, cols, q < 1, colour, light*tone)

    def image(self, name, steps=48):
        """Shrink it, and run the colour out under the clear parts so no edge turns dark."""
        h, w = self.h, self.w
        ink = self.ink.reshape(h, SOFT, w, SOFT)
        alpha = ink.mean((1, 3))
        rgb = (self.rgb/255).reshape(h, SOFT, w, SOFT, 3)
        rgb = (rgb*ink[..., None]).sum((1, 3))/np.maximum(1e-6, ink.sum((1, 3)))[..., None]
        filled = alpha > 0
        for _ in range(24):
            total, count = np.zeros_like(rgb), np.zeros_like(alpha)
            for shift, axis in [(1, 0), (-1, 0), (1, 1), (-1, 1)]:
                there = np.roll(filled, shift, axis)
                total += np.roll(rgb, shift, axis)*there[..., None]
                count += there
            new = ~filled & (count > 0)
            rgb[new] = total[new]/count[new][:, None]
            filled |= new
        rgb[~filled] = rgb[filled].mean(0)
        pixels = np.ones((h, w, 4), dtype='f')
        # Fewer shades pack into a much smaller file, and nobody can see the steps.
        pixels[..., :3] = np.round(np.clip(rgb, 0, 1)*steps)/steps
        pixels[..., 3] = np.round(alpha*12)/12
        picture = bpy.data.images.new(name, w, h, alpha=True)
        picture.alpha_mode = 'CHANNEL_PACKED'
        picture.pixels.foreach_set(pixels.ravel())
        picture.pack()
        return picture


def bramble_map():
    page = Sheet(192, 192, 6)
    # A toothed, puckered leaflet, in greys for the corner colours to tint.
    page.window(0, 0, 126, 192)
    page.leaf((.5, .006), (.5, 1.517), .475, (236, 240, 214), teeth=.085, saw=118, veins=27,
              broad=.70, swell=1.17, taper=.38)
    page.twig((.5, 0), (.5, .10), .022, .016, (225, 214, 170))
    # Solid canes sample the middle of this patch.
    page.window(129, 0, 63, 60)
    for i in range(150):
        x, y = page.rand(0, 1), page.rand(0, .95)
        page.twig((x, y-.2), (x+page.rand(-.04, .04), y+.2), .05, .03, (238, 232, 224), page.rand(.80, 1.05))
    # One crumpled petal, notched at the tip.
    page.window(129, 66, 63, 63)
    rows, cols, x, y = page.near([(.5, .5)], .5)
    t, s = y, (x-.5)/.47
    k = abs(s)
    width = np.sin(pi*np.clip(t*.93+.05, 0, 1))**.62*(.55+.55*t)
    width = np.minimum(1, width)-.35*np.maximum(0, t-.86)
    vein = np.cos(s*24/(.45+.8*t))
    tone = .90+.05*t+.032*vein+.035*np.sin(9*t+4*s)+.02*page.noise.standard_normal(x.shape)
    page.lay(rows, cols, (k < width) & (t < .985-.055*np.exp(-60*s*s)), (255, 247, 244), tone)
    # A ring of stamens round the green carpels, seen from above.
    page.window(129, 129, 63, 63)
    for i in range(56):
        a, r = i*2.4, page.rand(.27, .46)
        tip = (.5+cos(a)*r, .5+sin(a)*r)
        page.twig((.5, .5), tip, .021, .017, (240, 238, 186), page.rand(.85, 1.05))
        page.spot(tip, .034, .027, a, (173, 146, 88) if i % 3 else (226, 206, 130))
    for i in range(30):
        a, r = i*2.4, .031*i**.5
        page.spot((.5+cos(a)*r, .5+sin(a)*r), .034, .034, 0, (176, 190, 86), page.rand(.75, 1.1))
    return page.image('Bramble leaf and flower', 31)


def asphodel_map():
    page = Sheet(128, 128, 4)
    # Ribbed sword leaves and stems, tinted by the corner colours.
    page.window(0, 0, 84, 84)
    rows, cols, x, y = page.near([(.5, .5)], 1)
    rib = np.cos(x*tau*7)+.45*np.cos(x*tau*17+1)
    page.lay(rows, cols, x < 2, (244, 246, 226),
             .80+.055*rib+.05*np.sin(y*21+3*x)+.10*np.exp(-300*(x-.5)**2)+.02*page.noise.standard_normal(x.shape))
    # Six stamens: thick yellow wool, and orange anthers.
    page.window(87, 44, 40, 40)
    for i in range(420):
        a, r = page.rand(0, tau), page.rand(.02, .36)
        a = round(a/(tau/6))*tau/6+page.rand(-.24, .24)
        x, y = .5+cos(a)*r, .5+sin(a)*r
        page.twig((x, y), (x+page.rand(-.05, .05), y+page.rand(-.05, .05)), .017, .010,
                  (255, 226, 96), page.rand(.80, 1.12))
    page.spot((.5, .5), .10, .10, 0, (196, 202, 74))
    for i in range(6):
        a = i*tau/6
        page.spot((.5+cos(a)*.41, .5+sin(a)*.41), .085, .042, a, (226, 104, 34), 1.05)
    # A pointed tepal: bright edges, and a green line down the middle.
    page.window(86, 86, 42, 42)
    rows, cols, x, y = page.near([(.5, .5)], 1)
    s = abs(2*x-1)
    page.lay(rows, cols, x < 2, (255, 217, 56), .95+.05*np.cos(s*15)+.03*y)
    page.lay(rows, cols, abs(x-.5) < .11-.09*y, (214, 202, 60), .96+.04*y)
    # Green stalks that dry to brown once the flowers are over.
    page.window(86, 0, 42, 42)
    rows, cols, x, y = page.near([(.5, .5)], 1)
    page.lay(rows, cols, x < 2, (240, 240, 226), .86+.07*np.cos(x*tau*5)+.02*page.noise.standard_normal(x.shape))
    return page.image('Asphodel leaf and star', 31)


def gorse_map():
    page = Sheet(256, 256, 9)
    rand = page.rand

    def spines(a, b, count, size, colour):
        # A shoot with stiff green spines all along it.
        dx, dy = b[0]-a[0], b[1]-a[1]
        length = np.hypot(dx, dy)
        dx, dy = dx/length, dy/length
        page.twig(a, b, .011, .004, colour, .9)
        for i in range(count):
            t = (i+rand(0, .8))/count
            side = 1 if i % 2 else -1
            x, y = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
            r, lean = size*(1.1-.45*t)*rand(.7, 1.15), rand(.45, 1.0)
            tip = (x+r*(dx*lean-side*dy*.9), y+r*(dy*lean+side*dx*.9))
            page.twig((x, y), tip, .0095, .0022, colour, rand(.78, 1.25))

    def flower(x, y, size, turn):
        # A pea flower, side on: the tall standard, two wings and a hairy brown cup.
        gold = [(255, 214, 44), (255, 224, 82), (252, 198, 30)][int(rand(0, 2.99))]
        u, v = cos(turn), sin(turn)
        light = rand(.90, 1.10)
        page.spot((x-.30*size*u, y-.30*size*v), .30*size, .25*size, turn, (150, 110, 48), .9)
        page.spot((x+.10*size*u-.30*size*v, y+.10*size*v+.30*size*u), .62*size, .40*size, turn+.75, gold, light)
        page.spot((x+.36*size*u+.02*size*v, y+.36*size*v-.02*size*u), .46*size, .22*size, turn+.1, gold, light*.90)
        page.spot((x+.30*size*u+.14*size*v, y+.30*size*v-.14*size*u), .36*size, .13*size, turn-.1, (232, 160, 22), light)

    def spray(x, flowers, seed_tone):
        page.window(x, 0, 126, 256)
        side = [(.5+.02*sin(i), .10+.115*i, 1 if i % 2 else -1) for i in range(15)]
        for layer in range(2):
            tone = (74, 100, 46) if not layer else seed_tone
            for px, py, s in side:
                reach = (.41-.012*(py*8-3)**2*.55)*rand(.82, 1.04)*(1 if layer else .92)
                reach = max(.13, reach)
                end = (px+s*reach*(1 if layer else -1), min(1.93, py+reach*rand(.62, 1.05)))
                spines((px, py), end, 15, .085, tone)
            spines((.5, 0), (.5+.02*layer, 1.86+.10*layer), 44, .10, tone)
        spots = []
        for i in range(flowers*8):
            px, py, s = side[int(rand(3, 14.99))]
            t = rand(.12, .92)
            spot = (px+s*.34*t*rand(.8, 1.1), py+.30*t+rand(-.04, .04))
            if spot[1] > 1.86 or not .07 < spot[0] < .93:
                continue
            if all((spot[0]-q[0])**2+(spot[1]-q[1])**2 > .0062 for q in spots):
                spots.append(spot)
            if len(spots) == flowers:
                break
        for px, py in sorted(spots, key=lambda q: -q[1]):
            flower(px, py, rand(.085, .115), rand(.5, 2.7))
    spray(0, 46, (104, 136, 58))
    spray(128, 15, (112, 146, 62))
    return page.image('Gorse in flower', 23)


def birch_map():
    page = Sheet(256, 256, 21)
    rand = page.rand
    # White bark: dark cracked foot, black scars, and fine brown lines round it.
    page.window(0, 0, 44, 256)
    rows, cols, x, y = page.near([(.5, 2.9)], 3)
    grain = page.noise.standard_normal(x.shape)
    page.lay(rows, cols, x < 2, (240, 236, 226),
             .93+.030*np.sin(y*40+2*np.sin(x*5))+.028*np.sin(y*95+3*x)+.03*grain-.10*np.exp(-60*(x-.02)**2))
    for i in range(210):
        a, b = rand(0, 1), rand(.1, 5.8)
        page.spot((a, b), rand(.05, .34), rand(.008, .019), rand(-.05, .05), (150, 124, 108), rand(.7, 1.1), 0)
    for i in range(30):
        # Diamond scars, widest near the foot and where branches left.
        b = 5.8*(i/30)+rand(.1, .2)
        a, r = rand(0, 1), rand(.06, .17)*(1.25-.12*b)
        for k in range(7):
            page.spot((a+rand(-.5, .5)*r, b+rand(-.35, .35)*r), r*rand(.4, 1.1), r*rand(.10, .30),
                      rand(-.35, .35), (44, 38, 36), rand(.7, 1.2), 0)
    for i in range(64):
        b = .5*rand(0, 1)**2.6
        a = rand(0, 1)
        page.twig((a, b-.10), (a+rand(-.10, .10), b+rand(.02, .14)), .05*(1.1-b), .016, (62, 54, 50), rand(.6, 1.6))

    def curtain(x0, leaves, bare):
        # Fine hanging twigs. The top of the picture is where they join the branch.
        page.window(x0, 0, 104, 256)
        joints = []
        for i in range(7):
            x = .5+(i-3)*.055
            y = 2.44
            drift = (i-3)*.026+rand(-.012, .012)
            end = rand(.10, .62) if i % 2 else rand(.30, 1.1)
            while y > end:
                nx, ny = x+drift+rand(-.012, .012), y-rand(.085, .12)
                drift *= .90
                page.twig((x, y), (nx, ny), .0075+.0035*(y > 1.7), .007, (134, 98, 84), rand(.8, 1.2))
                joints.append((nx, ny))
                if rand(0, 1) < .34:
                    q = nx+rand(-.17, .17), ny-rand(.10, .24)
                    page.twig((nx, ny), q, .0062, .005, (138, 102, 84))
                    joints.append(q)
                    joints.append(((nx+q[0])/2, (ny+q[1])/2))
                x, y = nx, ny
        greens = [(166, 196, 84), (182, 208, 98), (146, 180, 70), (198, 216, 116)]
        for i in range(leaves):
            x, y = joints[int(rand(0, len(joints)-.01))]
            if y > 2.44-bare:
                continue
            a = rand(-1.15, 1.15)-pi/2
            stalk = x+.030*cos(a), y+.030*sin(a)
            size = rand(.088, .135)
            tip = stalk[0]+size*cos(a), stalk[1]+size*sin(a)
            if not (.03 < tip[0] < .97 and tip[1] > .03):
                continue
            page.twig((x, y), stalk, .006, .005, (150, 160, 80))
            page.leaf(stalk, tip, size*.41, greens[int(rand(0, 3.99))], rand(.84, 1.12),
                      teeth=.12, saw=50, veins=15, broad=.62, swell=1.32, taper=.86)
    curtain(47, 215, .04)
    curtain(152, 150, .02)
    return page.image('Birch bark and leaf', 27)
