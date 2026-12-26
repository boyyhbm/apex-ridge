"""One original 7.2 m Raidillon bay. Coordinates are in metres. Blender 4.3."""
from pathlib import Path
import math
import sys
import bpy
import bmesh

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'
materials = {}


def material(name, base, roughness, metallic):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    pbr = m.node_tree.nodes.get('Principled BSDF')
    pbr.inputs['Base Color'].default_value = (*base, 1)
    pbr.inputs['Metallic'].default_value = metallic
    pbr.inputs['Roughness'].default_value = roughness
    materials[name] = (m, [], [])


material('Precast', (.57, .54, .49), .92, 0)
material('Shutter', (.12, .122, .115), .65, .21)
material('Reveal', (.025, .029, .028), .72, .17)
material('Retaining', (.48, .44, .38), .94, 0)
material('Zinc', (.35, .37, .39), .38, .56)


def fold(name, start, end, profile, vertical=False):
    """Sweep the open section, including the folds and returns of each edge."""
    _, verts, faces = materials[name]
    for i, (x, y) in enumerate(profile):
        k = len(verts)
        for t in (start, end):
            verts.append((x, y, t) if vertical else (x, t, y))
        if i:
            quad = (k-2, k-1, k+1, k)
            faces.append(tuple(reversed(quad)) if vertical else quad)


# Chamfered coping, drip groove and the end returns of the precast panels.
for i in range(3):
    edge = -3.60 + i * 2.4
    fold('Precast', -12.75, -3.85, [(.05, edge+.012), (.78, edge+.012), (.81, edge+.042),
         (.81, edge+2.358), (.78, edge+2.388), (.05, edge+2.388)], True)
fold('Precast', -3.6, 3.6, [(.03,-4.04), (.92,-4.04), (.92,-4.02), (.96,-4.02),
     (.96,-4.04), (1.12,-4.04), (1.16,-4), (1.16,-3.84), (1.1,-3.79), (.05,-3.74)])
fold('Precast', -3.6, 3.6, [(.02,.8), (.66,.8), (.71,.85), (.71,1.12), (.75,1.14),
     (.75,1.21), (.71,1.25), (.02,1.25)])

# Recess, folded steel jambs and perforated louvre band.
for edge in (-3.54, 3.54):
    fold('Zinc', -3.73, 1.24, [(.04,edge-.054), (.56,edge-.054), (.62,edge-.022),
         (.62,edge+.028), (.56,edge+.054), (.04,edge+.054)], True)
fold('Reveal', -3.49, 3.49, [(.046,-3.77), (.046,.84)])
for i in range(12):
    h = -.56 + i * .112
    fold('Shutter', -3.38, 3.38, [(.12,h-.023),(.32,h-.023),(.32,h),(.139,h+.089)])
for edge in (-3.42,-1.7,0,1.7,3.42):
    fold('Zinc', -.59,.81, [(.05,edge-.025), (.35,edge-.025), (.35,edge+.025), (.05,edge+.025)], True)
fold('Zinc', -3.49,3.49, [(.07,-.69), (.44,-.69), (.46,-.67), (.46,-.58), (.05,-.56)])

# The upper end is built into the hill. Continuous retaining wall
# with recessed vertical joints, slanted drip edge and a capping course.
for j in range(4):
    a = -3.60 + j * 1.8
    fold('Retaining', -3.8, .83, [(.05,a+.01),(.40,a+.01),(.45,a+.055),
         (.45,a+1.745),(.40,a+1.79),(.05,a+1.79)], True)
fold('Retaining',-3.6,3.6,[(.39,-1.47),(.47,-1.47),(.51,-1.43),(.51,-1.37),(.39,-1.33)])
fold('Retaining',-3.6,3.6,[(.39,.33),(.51,.33),(.52,.38),(.52,.49),(.39,.55)])

# Two separate roller doors. A high relief edge catches indirect sky light.
for i in range(2):
    a = -3.38 + i * 3.44
    for j in range(19):
        h = -3.736 + j * .16
        fold('Shutter', a,a+3.32, [(.123,h), (.164,h+.022), (.164,h+.132), (.128,h+.16)])
    fold('Reveal', a,a+3.32, [(.12,-3.74),(.22,-3.74),(.22,-3.66),(.12,-3.66)])
    for end in (a, a+3.32):
        fold('Reveal',-3.74,-.69,[(.06,end-.045),(.302,end-.045),(.302,end+.045),(.06,end+.045)],True)

for name, (m, points, faces) in materials.items():
    geom = bpy.data.meshes.new(name)
    geom.from_pydata(points, [], faces)
    assert not geom.validate(verbose=True)
    b = bmesh.new()
    b.from_mesh(geom)
    assert min(f.calc_area() for f in b.faces) > 1e-6
    b.free()
    geom.update()
    uv = geom.uv_layers.new(name='Metres')
    for f in geom.polygons:
        for i in f.loop_indices:
            x,y,z = geom.vertices[geom.loops[i].vertex_index].co
            u = y if abs(f.normal.x) >= abs(f.normal.y) else x
            v = z if abs(f.normal.z) < .75 else x
            uv.data[i].uv = (u/3.5, v/3.5)
            assert all(math.isfinite(a) for a in (*f.normal, u,v))
    geom.materials.append(m)
    obj = bpy.data.objects.new(name, geom)
    sc.collection.objects.link(obj)
    print(name,len(points),len(faces))
path = Path(sys.argv[-1]).resolve()
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True,
                          export_texcoords=True, export_normals=True,
                          export_tangents=True, export_animations=False)
assert path.stat().st_size < 200000
