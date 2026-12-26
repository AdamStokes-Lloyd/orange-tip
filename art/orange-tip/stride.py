"""Blender 4.5. Build a single-skin, head-anchored game rig from Silique's pigment."""
from math import pi, tau, sin, cos, sqrt, asin, atan2
from pathlib import Path
from bisect import bisect_right
import random
import sys
import bpy
import numpy as np
from mathutils import Vector

here = Path(__file__).resolve().parent
marbled = 'marbled-white' in sys.argv
wall = 'wall-brown' in sys.argv
if wall or marbled:
    sys.path.insert(0, str(here))
    sys.dont_write_bytecode = True
    if wall:
        import wall_larva as species
    else:
        import downland_larva as species
emperor = '--' in sys.argv and 'emperor' in sys.argv[sys.argv.index('--')+1:]
swallowtail = '--' in sys.argv and 'swallowtail' in sys.argv[sys.argv.index('--')+1:]
if swallowtail:
    sys.path.insert(0, str(here))
    sys.dont_write_bytecode = True
    import swallowtail_larva
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
scene.render.fps = 24
bounds = [0,.073,.121,.19,.265,.347,.431,.516,.609,.704,.786,.86,.931,1]
names = ['A10','A9','A8','A7','A6','A5','A4','A3','A2','A1','T3','T2','T1','Head']
legs = (0,4,5,6,7,10,11,12)
centres = [(a+b)/2 for a,b in zip(bounds,bounds[1:])]
def axis(t):
    return -1.96 + 1.86*t
stations = [axis(t) for t in centres] + [0.]
def height(t):
    return .213 + .018*sin(pi*t) - .039*max(0,1-t/.21)

# Unroll the two original point-colour grids into one atlas, with both seams
# under the animal. Replace little spheres for sockets and pores with paint.
with bpy.data.libraries.load(str(here/'Silique.blend')) as (source, dest):
    dest.meshes = [next(m for m in source.meshes if m.startswith(prefix))
                   for prefix in ('Cuticle ', 'Head capsule ')]
W,H = 768,256
atlas = np.ones((H,W,4),dtype=np.float32)
def transfer(mesh, rows, cols, x, w, h):
    values = np.empty(rows*cols*4, dtype=np.float32)
    mesh.color_attributes['Pigment'].data.foreach_get('color',values)
    tex = np.roll(values.reshape(rows,cols,4),cols//4,axis=1)
    tx = np.linspace(0,rows-1,w)[:,None]
    ty = np.linspace(0,cols,h)[None,:]
    ix,iy = tx.astype(int),ty.astype(int)
    block = 0
    for dx in (0,1):
        for dy in (0,1):
            wt = (1-abs(tx-ix-dx))*(1-abs(ty-iy-dy))
            block += wt[:,:,None]*tex[(ix+dx).clip(0,rows-1),(iy+dy)%cols]
    atlas[:h,x:x+w] = block.transpose(1,0,2)
    bpy.data.meshes.remove(mesh)
transfer(dest.meshes[0],877,112,0,596,256)
transfer(dest.meshes[1],96,136,600,164,224)
rng = random.Random(10377)
def spot(x,y,rx,ry,colour):
    a,b = int(x),int(y)
    rect = atlas[max(0,b-8):b+9,max(0,a-8):a+9,:3]
    yy,xx = np.indices(rect.shape[:2])
    r = np.hypot((xx+max(0,a-8)-x)/rx,(yy+max(0,b-8)-y)/ry)
    alpha = np.clip((1-r)*min(rx,ry)+.5,0,1)[:,:,None]
    rect += (np.array(colour)-rect)*alpha

ink = (.021,.014,.011)
for i,(a,b) in enumerate(zip(bounds,bounds[1:])):
    folds = [4,3,5,5,5,5,5,5,5,5,4,4,4][i]
    for k in range(folds):
        for j in range(16):
            x = 595*(a+(b-a)*(k+rng.uniform(.27,.72))/folds)
            y = 50+(j+rng.uniform(-.29,.29))*10.2
            r = rng.uniform(.85,1.65)
            spot(x,y,r*1.63,r*1.55,(.77,.89,.58))
            spot(x,y,r,r,ink)
    if i in (2,3,4,5,6,7,8,9,12):
        for y in (60,195):
            x = 595*(a+.58*(b-a))
            spot(x,y,3,4.6,(.42,.20,.037))
            spot(x,y,1.85,3.1,ink)
for _ in range(230):
    x,y = rng.uniform(639,733),rng.uniform(39,184)
    spot(x,y,1,1,ink)
if marbled or wall:
    species.paint(atlas, bounds, spot)
for side in (-1,1):
    for f,z in [(.40,-.18),(.51,-.10),(.63,-.16),(.695,-.29),(.62,-.41),(.42,-.408)]:
        x = 600+163*(.5+asin(f)/pi)
        y = 223*((atan2(z,side*sqrt(1-f*f-z*z))/tau+.25)%1)
        spot(x,y,3.6,2.9,(.32,.27,.045))
        spot(x,y,2.65,2.1,(.007,.006,.008))
        spot(x-.9,y+.8,.78,.62,(.53,.65,.56))
for k,c in enumerate([(.27,.41,.09),(.52,.64,.19),(.15,.099,.019),(.16,.046,.008),(.58,.59,.11)]):
    atlas[227:,600+32*k:632+32*k,:3] = c
if marbled:
    atlas[227:,600:632,:3] = (.92,.87,.54)
    atlas[227:,728:,:3] = (.82,.32,.23)
if wall:
    for k,c in enumerate([(.89,.94,.71),(.56,.755,.327),(.37,.5,.185),(.25,.156,.065),(.79,.81,.429)]):
        atlas[227:,600+32*k:632+32*k,:3] = c
img = bpy.data.images.new('Silique | game colours',width=W,height=H,alpha=False)
img.pixels.foreach_set(atlas.ravel())
img.pack()
if emperor:
    sys.path.insert(0, str(here))
    sys.dont_write_bytecode = True
    import emperor_skin
    bpy.data.images.remove(img)
    img = emperor_skin.paint(atlas, bounds)
if swallowtail:
    bpy.data.images.remove(img)
    img = swallowtail_larva.paint(bounds)
    H = swallowtail_larva.H
material = bpy.data.materials.new(
    'WallBrownLarva' if wall else 'EmperorLarva' if emperor else 'SwallowtailLarva' if swallowtail else 'Orange-tip')
material.use_nodes = True
nodes = material.node_tree.nodes
tex = nodes.new('ShaderNodeTexImage')
tex.image = img
tex.location = (-460,320)
shader = nodes['Principled BSDF']
shader.inputs['Roughness'].default_value = .57
material.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])

def add(name,data):
    obj = bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    return obj

# Independent axial bones allow each part to steer along the game trail.
arm = bpy.data.armatures.new('Segment controls')
rig = add('OrangeTipRig',arm)
rig['stride'] = .46
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,p,length,parent=None):
    b = arm.edit_bones.new(name)
    b.head = p
    b.tail = Vector(p)+Vector((0,length,0))
    if parent:
        b.parent = arm.edit_bones[parent]
for i,(name,station) in enumerate(zip(names,stations)):
    bone(name,(0,station,height(centres[i]) if i<13 else .208),.09)
    if i in legs:
        bone('Grip_'+name,(0,station,.055),.074,name)
for sign,label in [(-1,'L'),(1,'R')]:
    bone('Jaw_'+label,(sign*.045,.112,.135),.065,'Head')
bpy.ops.object.mode_set(mode='OBJECT')
arm.display_type = 'STICK'
rig.show_in_front = True

verts,faces,uvs,weights = [],[],[],[]
def rings(count,n,fn,paint=None):
    first = len(verts)
    for i in range(count):
        for j in range(n):
            p,weight = fn(i,tau*j/n-pi/2)
            verts.append(p)
            weights.append(weight)
            if not i:
                continue
            a = first+(i-1)*n+j
            b = first+(i-1)*n+(j+1)%n
            indices = [a,a+n,b+n,b]
            uv = [paint(k,l/n) if paint else (616+32*fn.palette[k],241)
                  for k,l in [(i-1,j),(i,j),(i,j+1),(i-1,j+1)]]
            faces.append(indices)
            uvs.extend(uv)

def skin(y):
    i = bisect_right(stations,y)
    if not i or i==14:
        return {names[min(i,13)]:1}
    t = (y-stations[i-1])/(stations[i]-stations[i-1])
    return {names[i-1]:1-t,names[i]:t}

# Three rings per segment preserve the furrows where adjacent bones bend.
ts = [a+(b-a)*f for a,b in zip(bounds,bounds[1:]) for f in (0,.31,.71)]+[1,1]
def body(i,a):
    t = ts[i]
    radius = (.175+.034*sin(pi*t)-.046*max(0,1-t/.20))*(.912 if i%3==0 else 1)
    if marbled or wall:
        radius = species.radius(t,i)
    if emperor:
        radius = emperor_skin.radius(t) * (.81, .963, 1, .963)[i%4]
    if swallowtail:
        radius = swallowtail_larva.radius(t,i)
    if i==0:
        radius = .001
    y = axis(t)
    if i==len(ts)-2:
        radius = .123
    if i==len(ts)-1:
        y,radius = -.038,.089
    if swallowtail:
        # Plump, but clear of the ground.
        return (radius*cos(a),y,height(t)+.865*radius*sin(a)),skin(y)
    return (radius*cos(a),y,height(t)+.89*radius*sin(a)),skin(y)
if emperor:
    ts = [a+(b-a)*f for a,b in zip(bounds,bounds[1:]) for f in (0,.25,.5,.75)]+[1,1]
    emperor_skin.tufts(centres,names,axis,height,verts,faces,weights,uvs)
if swallowtail:
    ts = [a+(b-a)*f for a,b in zip(bounds,bounds[1:]) for f in swallowtail_larva.FOLDS]+[1,1]
    def side_of(t,a):
        r = float(np.interp(t,*swallowtail_larva.GIRTH))
        return Vector((r*cos(a),axis(t),height(t)+.865*r*sin(a))),Vector((cos(a),0,sin(a)))
    swallowtail_larva.bristles(bounds,names,side_of,verts,faces,weights,uvs)
rings(len(ts),16 if emperor or swallowtail else 12,body,lambda i,u:(.5+595*ts[i],.5+255*u))

def capsule(i,a):
    h = pi*(i/9-.5)*.9999
    x,z = cos(a)*cos(h),sin(a)*cos(h)
    return (.17*x,.164*sin(h)-.023*z,.208+.164*z-.013*max(0,z-abs(x)*4)),{'Head':1}
if swallowtail:
    capsule = swallowtail_larva.capsule
rings(10,14,capsule,lambda i,u:(600.5+163*i/9,.5+223*u))

# Ring planes along Z (legs descend) or Y (mouthparts point forwards).
def tube(rows,n,sign,parent,tip,down=False):
    def section(i,a):
        x,y,z,r,blend,palette = rows[i]
        p = (x*sign+r*cos(a),y+r*sin(a),z) if down else (x*sign+r*cos(a),y,z+r*sin(a))
        return p,({parent:1-blend,tip:blend} if parent!=tip else {parent:1})
    section.palette = [row[-1] for row in rows]
    rings(len(rows),n,section)
for side,label in [(-1,'L'),(1,'R')]:
    for i in legs:
        y = stations[i]
        if i<10:
            s = -1 if i==0 else 1
            rows = [(.078,y,.152,.067,0,0),(.102,y,.068,.055,.42,1),
                    (.101,y+.018*s,.022,.043,1,1),(.102,y+.018*s,.003,.041,1,2),
                    (.102,y+.018*s,.002,.002,1,2)]
        else:
            rows = [(.084,y,.158,.051,0,0),(.123,y+.003,.082,.036,.24,1),
                    (.109,y+.052,.027,.026,.94,2),(.097,y+.054,.003,.014,1,3),
                    (.093,y+.077,.006,.001,1,3)]
        if swallowtail:
            rows = swallowtail_larva.leg(i,y)
        if wall:
            rows = species.leg(i,y)
        tube(rows,7 if wall else 5,side,names[i],'Grip_'+names[i],True)
    tube([(.042,.09,.152,.034,0,2),(.047,.14,.127,.032,.83,3),
          (.021,.176,.129,.017,1,3),(.012,.187,.137,.001,1,3)],5,side,'Head','Jaw_'+label)
    tube([(.086,.115,.188,.017,0,4),(.099,.158,.19,.011,0,4),
          (.098,.192,.205,.002,0,4)],5,side,'Head','Head')

if marbled or wall:
    species.down(ts, body, tube, verts, weights, faces, uvs)
mesh = bpy.data.meshes.new('Silique · mobile')
mesh.from_pydata(verts,[],faces)
mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
uv = mesh.uv_layers.new(name='Atlas')
uv.data.foreach_set('uv',np.ascontiguousarray(np.array(uvs,dtype='f')/[W,H],dtype='f').ravel())
mesh.materials.append(material)
mesh.update()
larva = add('OrangeTip',mesh)
# Export the skinned mesh at scene root. The modifier targets the only
# armature directly. Parent it for convenience in the editable file below.
groups = {b.name:larva.vertex_groups.new(name=b.name) for b in arm.bones}
for i,values in enumerate(weights):
    for name,w in values.items():
        if w>0:
            groups[name].add([i],w,'REPLACE')
larva.modifiers.new('Bend','ARMATURE').object = rig
larva.select_set(True)
if swallowtail:
    swallowtail_larva.horn(add,rig).select_set(True)
    swallowtail_larva.shed_skin(add,img).select_set(True)

# In-place actions. The first 3/8 of each local cycle retracts the foot
# at the speed of the ground. The return stroke lifts and carries it.
def step(u):
    hold = .375
    stride = rig['stride']
    if u<=hold:
        return stride*(hold/2-u),0
    v = (u-hold)/(1-hold)
    return stride*(hold/2-u+v*v*(3-2*v)),sin(pi*v)**2

def key(b,prop,value,f):
    setattr(b,prop,value)
    b.keyframe_insert(data_path=prop,frame=f,group=b.name)

rig.animation_data_create()
actions = {}
for name,frames,increment in [('Idle',48,6),('Feed',20,1),('Hide',8,2),('Crawl',24,1)]:
    action = actions[name] = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for b in rig.pose.bones:
        b.rotation_mode = 'XYZ'
        b.location = (0,0,0)
        b.rotation_euler = (0,0,0)
    for frame in range(0,frames+1,increment):
        phase = frame/frames
        wave = sin(tau*phase)
        tuck = phase**2*(3-2*phase)
        for i,label in enumerate(names):
            t = centres[i] if i<13 else 1.04
            neck = max(0,(t-.68)/.36)**2
            b = rig.pose.bones[label]
            dx = dy = dz = pitch = 0
            offset = lift = 0
            if name=='Crawl':
                offset,lift = step((phase-.96*t)%1)
                dy = offset*(.55-.39*neck)
                dz = lift*(.029+.022*sin(pi*t))
                pitch = -.065*sin(tau*(phase-.96*t-.67))
            elif name=='Idle':
                dx = neck*.028*wave
                dz = .005*(1+sin(tau*(phase-.4*t))) + neck*.024*(1+wave)
                pitch = neck*.12*wave
            elif name=='Feed':
                dy = .041*neck*wave
                dz = neck*(.012-.04*wave)
                pitch = -neck*(.16+.19*wave)
            elif name=='Hide':
                dy = (.10-.21*t)*tuck
                dz = -(.029+.012*neck)*tuck
                pitch = -neck*.18*tuck
            key(b,'location',(dx,dy,dz),frame+1)
            key(b,'rotation_euler',(pitch,0,0),frame+1)
            if i in legs:
                foot = rig.pose.bones['Grip_'+label]
                # Cancel axial bob and pitch at the pad while it is planted.
                local = Vector((0,offset if name=='Crawl' else dy,.053*lift))
                relative = foot.bone.head_local-b.bone.head_local
                inv = b.rotation_euler.to_matrix().transposed()
                key(foot,'location',inv @ (relative+local-b.location)-relative,frame+1)
                key(foot,'rotation_euler',(-pitch,0,0),frame+1)
        if name=='Feed':
            for sign,label in [(-1,'L'),(1,'R')]:
                key(rig.pose.bones['Jaw_'+label],'rotation_euler',
                    (0,0,-sign*(.16+.24*cos(tau*phase))),frame+1)
    for curve in action.fcurves:
        for k in curve.keyframe_points:
            k.interpolation = 'LINEAR'

rig.animation_data.action = actions['Crawl']
scene.frame_start,scene.frame_end = 1,24
scene.frame_set(1)
out = here.parents[1]/'public'/'models'/'orange-tip.glb'
if wall:
    out = out.with_name('wall-brown-larva.glb')
elif marbled:
    out = out.with_name('marbled-white-larva.glb')
elif emperor:
    out = out.with_name('emperor-larva.glb')
elif swallowtail:
    out = out.with_name('swallowtail-larva.glb')
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,
    export_extras=True,export_animation_mode='ACTIONS',export_force_sampling=True,
    export_optimize_animation_size=True,export_frame_range=False,
    export_rest_position_armature=True,export_anim_single_armature=True,
    export_reset_pose_bones=True,export_anim_slide_to_zero=True,
    export_optimize_animation_keep_anim_armature=False,
    export_image_format='AUTO' if emperor else 'JPEG',export_image_quality=92)
larva.parent = rig
print('EXPORTED',out.stat().st_size,'bytes',len(mesh.loop_triangles),'triangles',len(arm.bones),'bones')

# A simple shaded ground and grazing light for checking contacts in Blender.
def aim(obj,pos,target):
    obj.location = pos
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,size,power,colour):
    lamp = add(name,bpy.data.lights.new(name,'AREA'))
    lamp.data.shape = 'DISK'
    lamp.data.size = size
    lamp.data.energy = power
    lamp.data.color = colour
    aim(lamp,pos,(0,-.9,.15))
light('Sky',(1.1,-.1,2.9),3,85,(1,.96,.90))
light('Sun',(-1.7,-1.7,1.6),1.5,115,(1,.95,.68))
light('Fill',(2,-1.8,.6),2,49,(.72,.89,1))
scene.world = bpy.data.worlds.new('Meadow')
scene.world.color = (.34,.40,.29)
cam = scene.camera = add('Stride camera',bpy.data.cameras.new('Profile'))
cam.data.lens = 72
aim(cam,(4.9,.66,1.26),(0,-.90,.22))
bpy.ops.mesh.primitive_plane_add(size=40)
floor = bpy.context.object
floor.name = 'Review ground'
ground = bpy.data.materials.new('Sage')
ground.diffuse_color = (.084,.136,.071,1)
floor.data.materials.append(ground)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_x,scene.render.resolution_y = 864,348
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.filepath = '//Stride-'
scene.view_settings.look = 'AgX - Medium High Contrast'
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
scene.frame_set(1)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        view = area.spaces.active
        view.region_3d.view_perspective = 'CAMERA'
        view.overlay.show_overlays = False
        view.shading.color_type = 'TEXTURE'
        view.shading.light = 'STUDIO'
if wall:
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Wall Brown larva.blend'),compress=True)
elif marbled:
    aim(cam,(3.7,-3.2,2.6),(0,-.84,.2))
    scene.render.resolution_x,scene.render.resolution_y = 640,400
    scene.render.filepath = str(here/'downland'/'larva.png')
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Marbled White larva.blend'),compress=True)
    bpy.ops.render.render(write_still=True)
elif emperor:
    scene.render.resolution_x,scene.render.resolution_y = 640,330
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.filepath = str(here/'moor'/'emperor-larva.jpg')
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Emperor larva.blend'),compress=True)
elif swallowtail:
    # The shed skin lies beside it, out of the way of the crawl.
    bpy.data.objects['OldSkin'].location = (.62,-1.35,0)
    # The green coat has no bristles, and the black one has no horn yet.
    larva.vertex_groups.new(name='Bristles').add(list(range(5*6*13)),1,'REPLACE')
    smooth_skin = larva.modifiers.new('Green coat','MASK')
    smooth_skin.vertex_group = 'Bristles'
    smooth_skin.invert_vertex_group = True
    small = larva.copy()
    small.data = larva.data.copy()
    small.name = 'Black coat'
    small.modifiers.remove(small.modifiers['Green coat'])
    small.scale = (.76,)*3
    small.location = (1.02,-.42,0)
    for loop in small.data.uv_layers['Atlas'].data:
        loop.uv.y += .5
    small.parent = None
    small.modifiers.clear()
    scene.collection.objects.link(small)
    aim(cam,(3.7,2.7,2.7),(.42,-.84,.16))
    scene.cycles.samples = 24
    scene.render.resolution_x,scene.render.resolution_y = 640,400
    scene.render.image_settings.file_format = 'JPEG'
    (here/'fen').mkdir(exist_ok=True)
    scene.render.filepath = str(here/'fen'/'larva.jpg')
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Swallowtail larva.blend'),compress=True)
else:
    bpy.ops.wm.save_as_mainfile(filepath=str(here/'Stride.blend'),compress=True)
