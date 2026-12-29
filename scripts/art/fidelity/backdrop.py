# Retain a smaller linear sky for the view beyond the doors. The indoor probe
# and the diffuse bake both use the original full-resolution HDR.
import bpy, sys
from pathlib import Path

p = Path(sys.argv[-1])
im = bpy.data.images.load(str(p / "input" / "sky.hdr"))
im.scale(1024, 512)
im.filepath_raw = str(p / "lab" / "sky.hdr")
im.file_format = "HDR"
im.save()
