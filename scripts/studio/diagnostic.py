"""Render only the Blender-authored layer, no proxy replacements for game cars or scenery."""
import bpy, os
from pathlib import Path
out=Path(os.environ.get('APEX_BUILD',str(Path(bpy.data.filepath).parent)))
scene=bpy.context.scene
scene.cycles.samples=int(os.environ.get("CHECK_SAMPLES","2"))
scene.cycles.use_denoising=False
scene.cycles.use_adaptive_sampling=True
for obj in scene.objects:
    if obj.get('occlusion_only'):
        obj.visible_camera=False
scene.render.resolution_percentage=int(os.environ.get("CHECK_PERCENT","40"))
for n in os.environ.get('CHECK_VIEWS','19,18,20').split(','):
    scene.camera=next(o for o in scene.objects if o.type=='CAMERA' and o.name.startswith(n))
    # Three's horizontal film gate at 16:9 includes the minimum vertical FOV clamp.
    scene.camera.data.lens=18/(.283*16/9)
    scene.render.filepath=str(out/('cycles-'+n+'.png'))
    bpy.ops.render.render(write_still=True)
