"""Blender 4.3.2, see README. Source and derivative CC BY-SA 4.0, Karol Miklas."""
import sys, hashlib, math, bpy, bmesh, numpy as np
from pathlib import Path
from mathutils import Matrix, Vector
source, dest = map(Path, sys.argv[-2:])
assert hashlib.sha256(source.read_bytes()).hexdigest() == "80cbbdfc57c07ad3038d0f5f418507b458c119f1cb782248d3e826e104d501c9"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source.resolve()))
world = Matrix.Rotation(math.pi,4,'Z') @ Matrix.Translation((.015285,.0539,.6325))
objects = [(o,o.matrix_world.copy()) for o in bpy.data.objects if o.type=="MESH"]
roles={}
def material(name):
    if name not in roles:
        roles[name]=bpy.data.materials.new('r2_'+name)
    return roles[name]

def finish(obj, role, transform):
    g=obj.data
    obj.parent=None
    obj.matrix_world=Matrix.Identity(4)
    g.transform(transform)
    g.validate(clean_customdata=False)
    g.update()
    # Do not weld authored split normals across the hood and door shuts.
    if not g.uv_layers:
        uv=g.uv_layers.new(name='Metric')
        for face in g.polygons:
            i=max(range(3),key=lambda j:abs(face.normal[j]))
            for k in face.loop_indices:
                p=g.vertices[g.loops[k].vertex_index].co
                uv.data[k].uv=(p[(i+1)%3],p[(i+2)%3])
    while len(g.uv_layers)>1: g.uv_layers.remove(g.uv_layers[-1])
    g.materials.clear()
    g.materials.append(material(role))
    obj.name=role

for o, mw in objects:
    name=o.name
    role=o.data.materials[0].name
    # Coat in the configurator was a duplicate shell. Use a single layered BSDF.
    if role in ('logo','coat','Material') or name=='boot.003_0':
        bpy.data.objects.remove(o,do_unlink=True)
        continue
    if not name.startswith('Cylinder.'):
        if role=='tex_shiny': role='Tail' if name=='Plane.001_0' else 'Marker'
        finish(o,role,world@mw)
        continue
    front=name.startswith('Cylinder.001')
    # Split pairs without changing seams. The original show car steers 20 degrees.
    for sign in (-1,1):
        half=o.copy()
        bpy.context.collection.objects.link(half)
        half.data=o.data.copy()
        bm=bmesh.new()
        bm.from_mesh(half.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if (mw@v.co).x*sign<0],context='VERTS')
        bm.to_mesh(half.data)
        bm.free()
        wheel=('F' if front else 'R')+('L' if sign>0 else 'R')
        part={'Material.001':'caliper','plastic':'barrel','rubber':'tyre','silver':'rim'}[role]
        basis=mw
        if front:
            center=Vector((.732779 if sign>0 else -.77141,-1.273885-.038921*sign,-.303993))
            target=Vector((-.015285+sign*.760,-1.273885,-.303993))
            basis=Matrix.Translation(target)@Matrix.Rotation(math.radians(20),4,'Z')@Matrix.Translation(-center)@mw
        finish(half,part+wheel,world@basis)
    bpy.data.objects.remove(o,do_unlink=True)

for m in roles.values():
    nodes=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.materials[0]==m]
    if len(nodes)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in nodes:o.select_set(True)
        bpy.context.view_layer.objects.active=nodes[0]
        bpy.ops.object.join()
for o in bpy.context.scene.objects:
    if o.type!='MESH': continue
    p=np.asarray([tuple(v.co) for v in o.data.vertices])
    assert np.isfinite(p).all() and np.abs(p).max()<2.5
    print('part',o.name,len(o.data.polygons),p.min(0).round(3),p.max(0).round(3))
    if o.name.startswith('tyre'):assert abs(p[:,2].min())<.005
bpy.ops.export_scene.gltf(filepath=str(dest.resolve()),export_format='GLB',export_copyright='Karol Miklas, CC BY-SA 4.0, modified for APEX RIDGE',export_yup=True,export_normals=True,export_cameras=False)
