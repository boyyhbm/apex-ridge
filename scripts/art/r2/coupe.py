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
    if role in ('logo','coat','Material') or name in ('boot.003_0','window_rear.001_0','boot.006_0','Cube.002_0'):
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

# The exterior configurator used opaque backing planes. Loft the visible cabin volume
# in metres for sightlines through the front, back and quarter glazing.
verts,faces=[],[]
def loft(rows):
    # z, center x, center y, half width, half depth, superellipse exponent
    n=48
    base=len(verts)
    for i,(z,x,y,w,d,e) in enumerate(rows):
        for j in range(n):
            angle=2*math.pi*j/n
            def signed(v):
                return math.copysign(abs(v)**e,v)
            verts.append((x+w*signed(math.cos(angle)),y+d*signed(math.sin(angle)),z))
            k=base+i*n+j
            a=base+i*n+(j+1)%n
            if i: faces.append((k-n,a-n,a,k))
    faces.append(tuple(reversed(range(base,base+n))))
    faces.append(tuple(range(len(verts)-n,len(verts))))
for side in [-.347,.347]:
    loft([(z,side,y,w,d,.58) for z,y,w,d in [
        (.19,-.17,.179,.082),(.31,-.205,.228,.115),(.54,-.281,.228,.106),
        (.70,-.34,.213,.093),(.815,-.372,.205,.076),(.855,-.393,.187,.066),
        (.90,-.401,.136,.047),(.974,-.414,.108,.048)]])
    loft([(z,side,y,w,d,.68) for z,y,w,d in [
        (.874,-.378,.083,.045),(.91,-.399,.131,.079),(.96,-.417,.136,.086),
        (1.052,-.437,.127,.073),(1.095,-.444,.108,.061),(1.113,-.446,.084,.048),
        (1.12,-.446,.042,.024)]])
    # Door cards below the glass belt.
    loft([(.23,side*1.94,.04,.055,.603,.32),(.699,side*1.94,.02,.061,.651,.3),
          (.81,side*1.94,.01,.045,.576,.28),(.829,side*1.94,.01,.026,.55,.31)])
loft([(.123,0,-.076,.64,.74,.34),(.25,0,-.076,.657,.786,.32)])
loft([(.24,0,-.795,.59,.19,.4),(.676,0,-.818,.623,.247,.4),
      (.812,0,-.87,.565,.313,.44),(.831,0,-.892,.484,.248,.42)])
mesh=bpy.data.meshes.new("Inner upholstery")
mesh.from_pydata(verts,[],faces)
mesh.update()
insert=bpy.data.objects.new("Upholstery",mesh)
bpy.context.collection.objects.link(insert)
for f in mesh.polygons:f.use_smooth=len(f.vertices)==4
finish(insert,"upholstery",Matrix.Identity(4))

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
