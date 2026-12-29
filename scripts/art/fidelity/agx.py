import bpy as b, sys, os
from pathlib import Path

d = Path(sys.argv[-1])
s = b.context.scene
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.view_settings.exposure = float(os.environ.get("EV", "-.25"))
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"
im = b.data.images.load(str(d) + ".linear.exr")
im.save_render(str(d) + ".png", scene=s)
