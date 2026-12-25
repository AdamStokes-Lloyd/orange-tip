"""Two coats, bristles, a horn and a shed skin for the Swallowtail on the Stride rig.

One picture holds both coats: the green one below, and the black one straight
above it, half a picture higher. The game moves from one to the other.
"""
from math import sin, cos, pi, tau, sqrt, asin, atan2
from random import Random
import bmesh
import bpy
import numpy as np
from mathutils import Vector as V

W,H = 768,512
# The body's own picture is the first 596 pixels, and the head's the next 164.
BODY,HEAD = 596,600
FOLDS = (0,.22,.5,.78)
SPIKE = 4

GIRTH = ([0,.018,.036,.055,.1,.2,.35,.5,.65,.76,.84,.90,.95,.985,1],
         [.001,.092,.128,.147,.168,.194,.212,.222,.234,.242,.237,.217,.188,.158,.13])


def radius(t, i):
    return float(np.interp(t,*GIRTH))*(.915,.985,1,.985)[i%4]


def smooth(low, high, x):
    t = np.clip((x-low)/(high-low),0,1)
    return t*t*(3-2*t)


def lay(under, colour, amount):
    under += (np.array(colour)-under)*amount[:,:,None]


def grain(shape, seed, *sizes):
    """Soft blotches, wrapped round the body, from about -1 to 1."""
    rand = np.random.default_rng(seed)
    y,x = np.indices(shape)
    out = np.zeros(shape)
    for n in sizes:
        ny = max(2,shape[0]//n)
        cells = rand.uniform(-1,1,(ny,shape[1]//n+3))
        cy,cx = y*ny/shape[0],x/n
        iy,ix = cy.astype(int),cx.astype(int)
        fy,fx = cy-iy,cx-ix
        fy,fx = fy*fy*(3-2*fy),fx*fx*(3-2*fx)
        for dy in (0,1):
            for dx in (0,1):
                out += cells[(iy+dy)%ny,ix+dx]*abs(1-dy-fy)*abs(1-dx-fx)
    return out/len(sizes)**.5


def paint(bounds):
    grown = np.zeros((256,W,3))
    young = np.zeros((256,W,3))

    # Along each segment (0 to 1, tail to head) and round from the midline of the back.
    y,x = np.indices((256,BODY))
    f = np.interp(x/(BODY-1),bounds,range(14))
    s = f%1
    k = np.minimum(f.astype(int),12)
    d = abs(y-127.5)/127.5*pi
    fine = grain(y.shape,3,4,9)
    broad = grain(y.shape,8,17,34)

    skin = grown[:,:BODY]
    skin[:] = (.41,.74,.15)
    lay(skin,(.385,.665,.165),smooth(.5,1.7,d))
    lay(skin,(.64,.80,.39),smooth(1.9,2.6,d))
    skin *= (1+.035*fine+.05*broad-.20*np.exp(-(np.minimum(s,1-s)/.085)**2))[:,:,None]
    skin *= (1-.055*(.5+.5*np.cos(tau*5*s+.8*np.sin(y*.11))))[:,:,None]
    # A dark crease at every joint, and a black hoop round the middle of every segment.
    crease = np.minimum(s,1-s)+.012*fine
    lay(skin,(.16,.28,.05),.5*(1-smooth(.022,.05,crease))*(1-smooth(1.7,2.1,d)))
    # It sits towards the back of the swelling, which is the side the game mostly sees.
    wide = .25*np.sqrt(np.clip((2.32-d)/.5,0,1))*np.where(k==0,.7,np.where(k==12,.8,1))
    off = abs(s-.45)+.016*fine+.014*broad
    lay(skin,(.030,.034,.028),1-smooth(wide-.022,wide+.022,off))
    # Orange spots cut each hoop into pieces.
    for i in range(13):
        for at,size in ((.40,1),(.98,1.08),(1.55,1),(2.04,.78)):
            if i==0 and at>1.2:
                continue
            q = np.hypot((f-i-.455)/(.235*size),(d-at)/(.115*size))+.05*broad
            lay(skin,(.95,.40,.02),1-smooth(.86,1.06,q))
            lay(skin,(1,.52,.05),.7*(1-smooth(.2,.75,q)))

    soot = young[:,:BODY]
    soot[:] = (.088,.078,.066)
    lay(soot,(.215,.170,.125),.75*smooth(.15,.9,broad+.4*fine))
    lay(soot,(.034,.031,.028),.8*smooth(.1,.8,-broad))
    soot *= (1-.55*np.exp(-(np.minimum(s,1-s)/.09)**2))[:,:,None]
    # The saddle: ragged, chalky, and running down both sides.
    t = x/(BODY-1)
    ragged = abs(t-.522)/.092+.17*broad+.09*fine+.32*smooth(1.0,2.2,d)
    chalk = 1-smooth(.83,1.02,ragged)
    chalk *= 1-smooth(1.75,2.35,d+.25*broad)
    lay(soot,(.895,.875,.79),chalk*(.90+.10*fine))
    lay(soot,(.60,.55,.45),.55*chalk*smooth(.25,.95,grain(y.shape,21,6,13)))
    soot *= (1-.23*chalk*np.exp(-(np.minimum(s,1-s)/.07)**2))[:,:,None]
    # Smears of the same chalk elsewhere, as a real dropping has.
    smear = smooth(.66,1.05,grain(y.shape,31,8,22))*(1-chalk)*(1-smooth(1.3,1.9,d))
    lay(soot,(.56,.53,.46),.42*smear)

    y,x = np.indices((224,164))
    d = abs(y/223-.5)*tau
    front = x/163
    fine = grain(y.shape,5,4,9)
    face = grown[:224,HEAD:764]
    face[:] = (.47,.73,.17)
    face *= (1+.05*fine)[:,:,None]
    for at,width,start in ((0,.075,.42),(.47,.17,0),(1.16,.19,0),(1.86,.14,.2)):
        band = 1-smooth(width-.05,width+.05,abs(d-at)+.02*fine)
        lay(face,(.030,.034,.028),band*smooth(start-.05,start+.05,front))
    dark = young[:224,HEAD:764]
    dark[:] = (.070,.060,.050)
    dark *= (1+.35*fine)[:,:,None]
    for side in (-1,1):
        for q,z in [(.40,-.18),(.51,-.10),(.63,-.16),(.695,-.29),(.62,-.41),(.42,-.408)]:
            cx = 163*(.5+asin(q)/pi)
            cy = 223*((atan2(z,side*sqrt(1-q*q-z*z))/tau+.25)%1)
            r = np.hypot((x-cx)/3.5,(y-cy)/2.8)
            glint = np.hypot(x-cx+.9,y-cy-.8)/.95
            for coat,ring in ((face,(.62,.72,.24)),(dark,(.17,.14,.11))):
                lay(coat,ring,1-smooth(.95,1.35,r))
                lay(coat,(.007,.006,.008),1-smooth(.6,.85,r))
                lay(coat,(.6,.68,.62),1-smooth(.5,1,glint))

    # Flat colours for the limbs: proleg, foot, claw, true leg, and bristle.
    for i,(green,black) in enumerate([
            ((.44,.70,.17),(.105,.092,.078)),((.66,.80,.40),(.125,.108,.09)),
            ((.085,.085,.06),(.05,.045,.04)),((.12,.125,.075),(.06,.054,.048)),
            ((.42,.70,.15),(.10,.086,.07))]):
        grown[227:,HEAD+32*i:HEAD+32*i+32] = green
        young[227:,HEAD+32*i:HEAD+32*i+32] = black
    young[227:,752:] = (.36,.31,.24)
    # The bristles on the saddle are as chalky as the skin round them.
    young[242:,728:] = (.80,.775,.68)
    young[242:,752:] = (.62,.57,.47)
    grown[227:,760:] = grown[227:,759:760]

    pixels = np.ones((H,W,4),dtype='f')
    pixels[:256,:,:3] = np.clip(grown,0,1)
    pixels[256:,:,:3] = np.clip(young,0,1)
    image = bpy.data.images.new('Swallowtail coats',W,H,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def capsule(i, a):
    """A small round head, set well back under the first segment."""
    h = pi*(i/9-.5)*.9999
    x,z = cos(a)*cos(h),sin(a)*cos(h)
    return (.150*x,.014+.150*sin(h)-.02*z,.203+.147*z-.011*max(0,z-abs(x)*4)),{'Head':1}


def leg(i, y):
    """Rows for stride.py's tube: stout prolegs, and three pairs of small true legs."""
    if i<10:
        s = -1 if i==0 else 1
        return [(.098,y,.150,.072,0,0),(.126,y,.072,.060,.42,0),
                (.127,y+.018*s,.026,.047,1,1),(.127,y+.018*s,.004,.044,1,2),
                (.127,y+.018*s,.002,.002,1,2)]
    return [(.092,y,.135,.042,0,0),(.128,y+.004,.078,.028,.24,3),
            (.112,y+.046,.027,.018,.94,3),(.100,y+.064,.004,.003,1,2)]


def bristles(bounds, names, body_at, verts, faces, weights, uvs):
    """Short blunt spines, which the game draws in when it puts on the green coat."""
    rand = Random(88).uniform
    along = V((0,1,0))
    for i in range(13):
        t = bounds[i]*.5+bounds[i+1]*.5
        for d in (-1.62,-1.0,-.36,.36,1.0,1.62):
            a = pi/2-d
            p,n = body_at(t,a)
            across = n.cross(along)
            tall = rand(.050,.066)*(.8 if i in (0,12) else 1)
            lean = along*rand(-.018,.004)+across*rand(-.012,.012)
            k = len(verts)
            for m in range(4):
                b = tau*m/4+pi/4
                verts.append(p-n*.008+.023*(along*cos(b)+across*sin(b)))
            verts.append(p+n*tall+lean)
            weights.extend([{names[i]:1}]*5)
            for m in range(4):
                faces.append((k+(m+1)%4,k+m,k+4))
                for u in (738,738,759):
                    uvs.append((u,249 if names[i] in ('A3','A4') else 234))


HINGE = V((0,-.112,.318))


def horn(add, rig):
    """The forked horn. Its shape keys show it a quarter, half and three quarters out."""
    sides = 8
    rows = [(0,1.12),(.13,1.02),(.32,.95),(.52,.90),(.71,.83),(.86,.69),(.95,.45),(1,.02)]
    def shape(out):
        points = []
        for side in (-1,1):
            def spine(q):
                # It leans forwards, so that it stands up straight once the head tips back.
                return V((side*(.022+.185*q+.115*q*q),.125*q-.045*q*q,.012+.425*q-.100*q*q))
            for p,r in rows:
                q = p*out
                direction = (spine(q+.01)-spine(q)).normalized()
                across = direction.cross(V((0,1,0))).normalized()
                up = across.cross(direction)
                size = .046*r*(1-.34*q)*(.8+.2*out)
                for j in range(sides):
                    b = tau*j/sides
                    points.append(spine(q)+size*(across*cos(b)+up*sin(b)))
        # The pouch it comes out of swells a little.
        swell = .55+.45*out
        for z,r in ((-.03,1),(.012,.92),(.036,.55),(.044,.02)):
            for j in range(sides):
                b = tau*j/sides
                points.append(V((.076*r*cos(b)*swell,.052*r*sin(b)*swell,z*swell)))
        return points
    faces = []
    colours = []
    def skin(first,count):
        for i in range(count-1):
            for j in range(sides):
                a,b = first+i*sides+j,first+i*sides+(j+1)%sides
                faces.append((a,b,b+sides,a+sides))
    for prong in (0,1):
        skin(prong*len(rows)*sides,len(rows))
        for p,_ in rows:
            colours += [V((.90,.155,.006)).lerp(V((1,.43,.03)),p**.8)]*sides
    skin(2*len(rows)*sides,4)
    colours += [V((.80,.13,.006))]*(4*sides)
    mesh = bpy.data.meshes.new('Osmeterium')
    mesh.from_pydata(shape(1),[],faces)
    mesh.update()
    # Every face looks outwards, whichever way its ring was wound.
    work = bmesh.new()
    work.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(work,faces=work.faces)
    work.to_mesh(mesh)
    work.free()
    mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
    colour = mesh.color_attributes.new('Colour','FLOAT_COLOR','POINT')
    colour.data.foreach_set('color',[v for c in colours for v in (*c,1)])
    wet = bpy.data.materials.new('Osmeterium')
    wet.use_nodes = True
    tree = wet.node_tree
    shader = tree.nodes['Principled BSDF']
    layer = tree.nodes.new('ShaderNodeVertexColor')
    layer.layer_name = 'Colour'
    tree.links.new(layer.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = .17
    shader.inputs['Emission Color'].default_value = (.42,.085,.002,1)
    shader.inputs['Emission Strength'].default_value = 1
    mesh.materials.append(wet)
    obj = add('Horn',mesh)
    obj.shape_key_add(name='Out',from_mix=False)
    for name,out in (('Quarter',.25),('Half',.5),('ThreeQuarters',.75)):
        key = obj.shape_key_add(name=name,from_mix=False)
        key.data.foreach_set('co',[v for p in shape(out) for v in p])
        key.value = 0
    obj.parent = rig
    obj.parent_type = 'BONE'
    obj.parent_bone = 'T1'
    bone = rig.data.bones['T1']
    obj.matrix_parent_inverse.identity()
    obj.location = HINGE-(bone.head_local+V((0,bone.length,0)))
    return obj


def shed_skin(add, image):
    """What is left lying on the ground: crumpled together like a dropped sock."""
    rand = Random(5).uniform
    sides,count = 10,13
    verts,faces,uvs = [],[],[]
    for i in range(count):
        t = i/(count-1)
        r = (.052+.040*sin(pi*min(1,t*1.2+.1)))*(1.20 if i%2 else .82)
        if i==0:
            r = .008
        if i==count-1:
            r = .030
        y = -.15+.30*t-(.05 if i==count-1 else 0)
        for j in range(sides):
            a = tau*j/sides-pi/2
            w = r*rand(.76,1.24)
            verts.append((w*cos(a)+.055*sin(t*3.6),y+rand(-.011,.011),max(.003,.040+.62*w*sin(a))))
            if i:
                faces.append(((i-1)*sides+j,(i-1)*sides+(j+1)%sides,i*sides+(j+1)%sides,i*sides+j))
                for k,l in ((i-1,j),(i-1,j+1),(i,j+1),(i,j)):
                    uvs.append(((BODY-1)*k/(count-1),256+.5+255*l/sides))
    mesh = bpy.data.meshes.new('OldSkin')
    mesh.from_pydata(verts,[],[tuple(reversed(f)) for f in faces])
    uvs = [uvs[4*n+m] for n in range(len(faces)) for m in (3,2,1,0)]
    mesh.uv_layers.new(name='Atlas').data.foreach_set('uv',(np.array(uvs,dtype='f')/[W,H]).astype('f').ravel())
    mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
    dry = bpy.data.materials.new('OldSkin')
    dry.use_nodes = True
    tree = dry.node_tree
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    tree.links.new(tex.outputs['Color'],tree.nodes['Principled BSDF'].inputs['Base Color'])
    tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
    mesh.materials.append(dry)
    mesh.update()
    return add('OldSkin',mesh)
