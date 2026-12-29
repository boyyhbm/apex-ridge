"""One horizontal film gate, metre coordinates in Blender (+Z up)."""

import json
from pathlib import Path

poses = json.loads(Path(__file__).with_name("rig.json").read_text())


def place(b, scene, cam, index):
    from mathutils import Vector

    name, eye, aim, mm = poses[index - 1]
    cam.location = eye
    cam.rotation_euler = (Vector(aim) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = mm
    cam.data.sensor_width = 36
    cam.data.sensor_fit = "HORIZONTAL"
    cam.data.clip_start = 0.025
    scene.camera = cam
    for ob in b.data.collections["997 / Antonis_zks + APEX"].objects:
        ob.hide_render = index == 11


def preset(b, sc, mode):
    # Energy in watts, sizes fixed to the emitting apertures. Balance measured in linear light.
    sky, portal, tubes, task, key, ev = {
        "day": (1.36, 192, 25, 64, 41, -0.25),
        "cloud": (0.64, 58, 39, 45, 36, 0.03),
        "evening": (0.085, 9, 64, 80, 26, -0.12),
        "studio": (0.21, 22, 22, 26, 312, -0.32),
    }[mode]
    sc.view_settings.exposure = ev
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = sky
    for lamp in b.data.lights:
        family = lamp.name.split(".")[0]
        lamp.energy = {
            "Day portal": portal,
            "Batten": tubes,
            "Bench lamp": task,
            "Opening": key,
            "Rim box": key * 0.74,
        }.get(family, lamp.energy)
        if family in ("Batten", "Bench lamp"):
            lamp.color = (1, 0.715, 0.449) if mode == "evening" else (1, 0.966, 0.914)
    for name, power in [("Opal", tubes * 0.71), ("Task opal", task * 0.34)]:
        m = b.data.materials.get(name)
        if m:
            p = m.node_tree.nodes["Principled BSDF"]
            p.inputs["Emission Strength"].default_value = power
            p.inputs["Emission Color"].default_value = (
                (1, 0.731, 0.48, 1) if mode == "evening" else (0.96, 0.982, 1, 1)
            )
