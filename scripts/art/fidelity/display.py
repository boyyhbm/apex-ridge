"""Sample Blender's actual AgX view on a log-spaced linear RGB lattice.
This is a view transform for arbitrary incoming radiance. No scene pixels are read.
"""

from pathlib import Path
import numpy as np
import bpy
import sys

d = Path(sys.argv[-1])
size = 48
axis = (np.exp2(np.linspace(0, 17, size, dtype=np.float32)) - 1) / 4096
grid = np.empty((size, size, size, 4), dtype=np.float32)
grid[..., :3] = np.stack(np.meshgrid(axis, axis, axis, indexing="ij"), axis=-1)[..., ::-1]
grid[..., 3] = 1
im = bpy.data.images.new("Display samples", size * size, size, alpha=True, float_buffer=True)
im.colorspace_settings.name = "Linear Rec.709"
im.pixels.foreach_set(grid.ravel())
sc = bpy.context.scene
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0
sc.render.dither_intensity = 0
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.render.image_settings.color_depth = "8"
im.save_render(str(d / "display.png"), scene=sc)
