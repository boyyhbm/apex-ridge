import bpy, sys, json, math
from mathutils import Vector
from pathlib import Path

glb, metadata, target, samples = sys.argv[-4:]
view = json.loads(Path(metadata).read_text())["meta"]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
scene.camera = next(o for o in scene.objects if o.type == "CAMERA")
scene.camera.data.sensor_fit = "VERTICAL"
scene.camera.data.angle = math.radians(view["fov"])
# The glTF importer maps Three Y up to Blender Z up.
x, y, z = view["sunDirection"]
sun = bpy.data.lights.new("Sun", "SUN")
sun.energy = view["sun"]
sun.color = (1, 0.85, 0.67)
sun.angle = math.radians(0.535)
source = bpy.data.objects.new("Sun", sun)
scene.collection.objects.link(source)
source.rotation_euler = Vector((-x, z, -y)).to_track_quat("-Z", "Y").to_euler()
world = scene.world = bpy.data.worlds.new("Spa daylight IBL")
world.use_nodes = True
nodes = world.node_tree.nodes
env = nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(str(Path("assets/daylight.jpg").resolve()))
world.node_tree.links.new(env.outputs[0], nodes["Background"].inputs[0])
nodes["Background"].inputs[1].default_value = 1.34 * 0.86
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = int(samples)
scene.cycles.max_bounces = 6
scene.cycles.transparent_max_bounces = 12
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.cycles.seed = 71
scene.view_settings.view_transform = "AgX"
scene.render.resolution_x, scene.render.resolution_y = view["buffer"]
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = target
bpy.ops.render.render(write_still=True)
