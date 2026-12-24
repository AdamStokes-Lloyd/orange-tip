"""Build the repeating spring floor and the moss/leaf cutouts in Blender.

All marks are procedural. The reference photographs guide the forms and
palette but are not read or embedded. Array row zero is the lower UV edge.
"""
from pathlib import Path
import bpy
import numpy as np

out = Path(__file__).resolve().parents[2] / 'public' / 'models'
rng = np.random.default_rng(4482)
U = rng.uniform
tau = np.pi * 2


def save(name, rgb, mask=None):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=mask is not None)
    pixels = np.ones((h, w, 4), dtype='f')
    pixels[:, :, :3] = np.clip(rgb / 255, 0, 1)
    if mask is not None:
        pixels[:, :, 3] = mask
    img.pixels.foreach_set(pixels.ravel())
    img.file_format = 'PNG' if mask is not None else 'JPEG'
    img.filepath_raw = str(out / name)
    if mask is not None:
        img.save()
    else:
        scene = bpy.context.scene
        scene.view_settings.view_transform = 'Standard'
        scene.render.image_settings.file_format = 'JPEG'
        scene.render.image_settings.quality = 83
        img.save_render(img.filepath_raw)


def noise(count, size):
    """Periodic smooth noise with a matching derivative at the seam."""
    tile = rng.standard_normal((count, count)).astype('f')
    x = np.arange(size, dtype='f') * count / size
    col = x.astype(int)
    t = x - col
    t = (t*t*(3-2*t)).astype('f')
    row = (1-t)*tile[:, col] + t*tile[:, (col+1) % count]
    return (1-t[:, None])*row[col] + t[:, None]*row[(col+1) % count]


def mix(a, b, t):
    return a + (np.asarray(b, dtype='f') - a)*np.clip(t, 0, 1)[..., None]


def leaf(x, y, lobed, speckle, age):
    """Midrib, alternating veins, sunken folds and missing sections."""
    x = x + .093*np.sin(5*y + age) + .045*np.sin(10*y)
    r = abs(x)
    t = np.clip(y, 0, 1)
    phase = t*6.4 + .18*x - .24*r - .19*r*r
    rib = np.cos(tau*phase)
    width = np.sin(t*np.pi)**.63 * (.69 + .075*np.sin(51*t))
    if lobed:
        width = np.sin(t*np.pi)**.33 * (.57+.22*t+.155*rib+.043*np.cos(80*y))
    width += .033*speckle + .019*np.sin(155*y)
    mask = (r < width) & (y > 0) & (y < 1) & (speckle > -2.3 + .33*age)
    light = .88 + .085*rib + .09*np.sin(phase*tau) + .126*speckle
    light += .45*np.exp(-r*81) + .19*np.exp((rib-1)*38)
    light -= .19*np.exp(-abs(r-width)*36)
    return mask, light


def soil():
    n = 1536
    fine = noise(n, n)
    grit = noise(460, n)
    clumps = noise(103, n) + .59*noise(218, n) + .21*grit
    patches = noise(6, n) + .53*noise(15, n) + .36*noise(37, n) + .21*clumps
    moss = np.clip(.34+.67*patches+.12*grit, 0, 1)
    earth = mix(np.array([44, 31, 26], dtype='f'), [131, 95, 67],
                .45 + noise(24, n)*.17 + .11*grit)
    greens = mix(np.array([38, 57, 27], dtype='f'), [131, 148, 60],
                 .36 + .15*noise(12, n) + .14*clumps + .1*grit)
    rgb = mix(earth, greens, moss)
    relief = .19*noise(48, n) + .23*clumps + .16*grit + .1*fine + .46*moss

    # Leaf mould and fragments, with shade just outside each broken edge.
    for _ in range(1150):
        x, y = rng.integers(0, n, 2)
        if U() < moss[y, x]*.86:
            continue
        a, length = U(0, tau), int(U(12, 104))
        k = int(length*.69)
        j, i = np.mgrid[-k:k+1, -k:k+1]
        u = (i*np.cos(a)+j*np.sin(a))/(length*U(.19, .4))
        v = (j*np.cos(a)-i*np.sin(a))/length+.5
        region = (y+j) % n, (x+i) % n
        broken = .6*grit[region]+1.1*clumps[region]+.37*fine[region]
        keep, light = leaf(u, v, U() < .36, broken, U(1, 5))
        ink = np.array([126, U(69, 94), U(39, 63)])*U(.45, 1.2)
        rgb[region] *= (1-.36*np.maximum(0, 1-u*u-3.2*(v-.46)**2))[..., None]
        address = (y+j[keep]) % n, (x+i[keep]) % n
        rgb[address] = ink * light[keep, None]
        relief[address] = light[keep]*.38
    # Fine needles, splinters and seeds wrap independently across the tile.
    for _ in range(2300):
        x, y = rng.integers(0, n, 2)
        a, length = U(0, tau), int(4+U()**2*95)
        t = np.arange(length)
        curl = np.sin(np.pi*t/length)*U(-.12, .12)*length
        i = (x+t*np.cos(a)-curl*np.sin(a)).astype(int) % n
        j = (y+t*np.sin(a)+curl*np.cos(a)).astype(int) % n
        ink = np.array([164, 107, 59])*U(.29, 1.05)
        rgb[(j-1) % n, i] *= .53
        rgb[j, i] = ink
        rgb[(j+1) % n, i] = ink*1.17
    j, i = np.mgrid[-7:8, -7:8]
    theta, dist = np.arctan2(j, i), np.hypot(j, i)
    for _ in range(41000):
        x, y = rng.integers(0, n, 2)
        if U() > moss[y, x]:
            continue
        r = U(2.4, 7.2)
        keep = dist < r*(.64+.36*np.cos(theta*rng.integers(4, 9)+U(0, tau)))
        address = (y+j[keep]) % n, (x+i[keep]) % n
        rgb[address] *= (.57+.92*dist[keep]/r)[:, None]
        relief[address] += .29
    # Half-buried grit, kept small enough to cross without a step.
    for _ in range(1700):
        x, y = rng.integers(0, n, 2)
        if U() < moss[y, x]:
            continue
        rock = 1-(i*i+(j*U(.75, 1.55))**2)/U(1.5, 6)**2
        keep = rock > 0
        address = (y+j[keep]) % n, (x+i[keep]) % n
        rgb[address] = np.array([132, 119, 103])*U(.43, 1.25)
        relief[address] = .3+.74*np.sqrt(rock[keep])
    slope = np.roll(relief, 1, 0)-np.roll(relief, -1, 0)
    slope += .7*(np.roll(relief, -1, 1)-np.roll(relief, 1, 1))
    lit = np.clip(.99+.13*relief+.21*slope+.086*fine, .29, 1.64)
    save('woodland-floor.jpg', rgb*lit[..., None])


def atlas():
    # Lower half: a fern-like mat and a stand of fine upright moss.
    # Upper half: a pointed leaf and a lobed one. Allow for mipmap bleed.
    size = 256
    rgb = np.zeros((size*2, size*2, 3), dtype='f')
    alpha = np.zeros((size*2, size*2), dtype='f')
    y, x = np.mgrid[0:size, 0:size]
    for variant in range(2):
        left = size*variant
        col = slice(left, left+size)
        wear = noise(18, size)*.7 + noise(76, size)*.54 + noise(size, size)*.47
        keep, light = leaf((x-size/2)/117, (y-6)/243, variant, wear, 1.4)
        rgb[size:, col] = np.array([164, 115, 77])*light[..., None]
        alpha[size:, col] = keep
        rgb[size:, col][~keep] = 0

        def stroke(p, q, width, colour):
            # Tapered lance with a highlight down one side of the fold.
            d = q-p
            i, j = np.floor(np.minimum(p, q)-width-1).astype(int).clip(3, size-3)
            k, l = np.ceil(np.maximum(p, q)+width+1).astype(int).clip(3, size-3)
            dx, dy = x[j:l, i:k]-p[0], y[j:l, i:k]-p[1]
            length = max(.01, np.linalg.norm(d))
            t = (d[0]*dx+d[1]*dy)/length**2
            s = (d[0]*dy-d[1]*dx)/length
            inside = (t >= 0) & (t < 1) & (abs(s) < width*(1-t**2)+.48)
            at = y[j:l, i:k][inside], left+x[j:l, i:k][inside]
            rgb[at] = colour*(.65+.56*t[inside]+.2*(s[inside] > 0))[:, None]
            alpha[at] = 1

        for k in range(28):
            start = np.array([U(24, 232), 3])
            h = U(60, 207)*(1-.3*abs(start[0]-128)/128)
            lean = U(-.46, .46) if variant else U(-.72, .72)
            tone = np.array([100, 135, 64] if variant else [155, 166, 82])*U(.66, 1.28)
            last = start
            for t in np.linspace(.04, 1, 25):
                p = start + h*np.array([lean*t**1.47, t])
                stroke(last, p, 1.7, tone*.81)
                last = p
                for side in (-1, 1):
                    direction = np.array([lean+side*U(.38, 1.1), U(.48, 1.23)+.53*variant])
                    tip = p + direction*U(10, 24)*(1-.61*t**6)
                    stroke(p, tip, U(1.1, 2.4) if variant else U(2.4, 4.1),
                           tone*(.56+.38*t+.26*t**6)*U(.73, 1.19))
    # Dilate colours into the clear border for correct filtered edges.
    filled = alpha > 0
    for _ in range(4):
        for axis, step in [(0, 1), (1, 1), (0, -1), (1, -1)]:
            extend = ~filled & np.roll(filled, step, axis)
            rgb[extend] = np.roll(rgb, step, axis)[extend]
            filled |= extend
    save('floor-detail.png', rgb, alpha)


soil()
atlas()
