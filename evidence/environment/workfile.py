"""Assemble an editable, standalone review copy from Alpine.blend, not a game asset."""

import bpy
import json
import os
from pathlib import Path
from mathutils import Matrix, Vector

root = Path(os.environ["T"])
views = json.loads((root / "geometry.json").read_text())["views"]
scene = bpy.context.scene
path = root / "APEX-Environment-Lab.blend"
car = bpy.data.collections["997 / Antonis_zks + APEX"]
door = [o for o in bpy.data.collections["04 / construction"].objects if o.get("moves")]
assert door and len(car.objects) and len(views) == 16
scene.frame_start, scene.frame_end = 1, len(views)
scene.render.resolution_percentage = 100
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.filepath = "//Field-"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "16"
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = -0.25
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.render.use_persistent_data = False


def xyz(p):
    return Vector((p[0], -p[2], p[1]))


if os.getenv("READBACK"):
    print("Source", path, "models", len(car.objects), "door panels", len(door))
    unlinked = [
        item.name
        for item in bpy.data.images
        if item.source == "FILE" and item.users and not item.packed_file
    ]
    print("External images", unlinked[:12])
    assert not unlinked
    for i, view in enumerate(views, 1):
        scene.frame_set(i)
        cam = bpy.data.objects[f"Field {i:02}"]
        assert scene.camera == cam, (i, scene.camera)
        assert (
            abs(cam.data.lens - view["mm"]) < 0.001
            and (cam.location - xyz(view["eye"])).length < 0.001
        )
        assert all(obj.hide_render == view["open"] for obj in door)
        loc = car.objects[0].matrix_world.translation
        assert (loc - xyz(view["origin"])).length < 8, (i, loc)
        print(i, cam.name, cam.data.lens, view["label"])
    print("Verified packed 16-camera review copy")
else:
    assert not any(o.parent for o in car.objects)
    base = {o: o.matrix_world.copy() for o in car.objects}
    scene.timeline_markers.clear()
    for i, v in enumerate(views, 1):
        cam = bpy.data.objects[f"Field {i:02}"]
        cam.location = xyz(v["eye"])
        cam.rotation_euler = (xyz(v["aim"]) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = v["mm"]
        scene.timeline_markers.new(f'{i:02} {v["label"]}', frame=i).camera = cam
        transform = (
            Matrix.Translation(xyz(v["origin"]))
            @ Matrix.Rotation(v["yaw"], 4, "Z")
            @ Matrix.Rotation(v["slope"], 4, "Y")
        )
        for o, reference in base.items():
            o.matrix_world = transform @ reference
            o.keyframe_insert(data_path="location", frame=i)
            key = {"QUATERNION": "rotation_quaternion", "AXIS_ANGLE": "rotation_axis_angle"}.get(
                o.rotation_mode, "rotation_euler"
            )
            o.keyframe_insert(data_path=key, frame=i)
        for o in door:
            o.hide_viewport = o.hide_render = v["open"]
            for prop in ("hide_render", "hide_viewport"):
                o.keyframe_insert(data_path=prop, frame=i)
    for o in list(car.objects) + door:
        for curve in o.animation_data.action.fcurves:
            for k in curve.keyframe_points:
                k.interpolation = "CONSTANT"
    for label, file in (
        ("APEX credits", "environment/credits.txt"),
        ("APEX notes", "scripts/art/environment/README.md"),
    ):
        text = bpy.data.texts.new(label)
        text.write(Path(file).read_text())
    scene.frame_set(1)
    scene.camera = bpy.data.objects["Field 01"]
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
