"""Optional contact sheets for motion review. Run on Stride.blend with -- OUTPUT_DIR."""
import bpy
from pathlib import Path
import sys
args = sys.argv[sys.argv.index('--')+1:]
out = Path(args[0])
out.mkdir(exist_ok=True)
s = bpy.context.scene
rig = bpy.data.objects['OrangeTipRig']
s.cycles.samples = 3
s.render.resolution_x,s.render.resolution_y = 768,312
s.render.use_persistent_data = True
for name,frames,step in [('Crawl',24,1),('Feed',20,1),('Hide',9,1),('Idle',48,3)]:
    if args[1:] and name not in args[1:]:
        continue
    rig.animation_data.action = bpy.data.actions[name]
    if name=='Feed':
        cam = s.camera
        orig = cam.matrix_world.copy()
        from mathutils import Vector
        cam.location = (2.10,1.26,.52)
        cam.rotation_euler = (Vector((0,-.10,.211))-cam.location).to_track_quat('-Z','Y').to_euler()
    for i in range(0,frames,step):
        s.frame_set(i+1)
        s.render.filepath = str(out/(name+'-%02d.png'%(i//step)))
        bpy.ops.render.render(write_still=True)
    if name=='Feed':
        cam.matrix_world = orig
