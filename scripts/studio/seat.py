"""Form a moulded grandstand seat and export its lightweight cage, Y-up in metres."""
import os
from pathlib import Path
import bpy
import bmesh

bpy.ops.wm.read_factory_settings(use_empty=True)
out=Path(os.environ['APEX_BUILD'])
# (front, level, half width, raised side bolster, side wrap)
rails=[
    (.241,.348,.176,.009,-.024),(.257,.375,.207,.016,-.024),
    (.234,.413,.225,.019,-.012),(.087,.424,.231,.031,0.),
    (-.064,.402,.228,.043,.005),(-.156,.423,.221,.044,.035),
    (-.193,.479,.213,.015,.057),(-.196,.545,.213,.0,.059),
    (-.211,.687,.222,-.012,.05),(-.246,.807,.204,-.043,.028),
    (-.263,.822,.171,-.028,.02),(-.28,.804,.168,-.022,.018)
]
cols=[-1.,-.83,-.47,0.,.47,.83,1.]
verts=[]; faces=[]; tint=[]
for j,(z,y,r,dy,dz) in enumerate(rails):
    for i,t in enumerate(cols):
        u=abs(t)**2.4
        verts.append((r*t,-(z+u*dz),y+u*dy))
        a=.9+.1*u
        if j in [5,6]:a*=.59+.25*u
        tint.append((a,a,a,1))
        if i and j:
            n=len(verts)-1
            faces.append((n-8,n-7,n,n-1))
# Rolled lip along each side. The two sides of the thin shell share a draw.
for col in [0,len(cols)-1]:
    prev=None
    for j in range(len(rails)):
        pos=j*len(cols)+col
        x,y,z=verts[pos]
        verts.append((x*.962,y+.012,z-.02))
        tint.append((.48,.5,.5,1.))
        if prev is not None:
            n=len(verts)-1
            faces.append((prev,pos,n,n-1))
        prev=pos

mesh=bpy.data.meshes.new('Injection mould')
mesh.from_pydata(verts,[],faces)
bm=bmesh.new();bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(mesh);bm.free()
for f in mesh.polygons:f.use_smooth=True
color=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
for cell,rgba in zip(color.data,tint):cell.color=rgba
o=bpy.data.objects.new('Bucket',mesh)
bpy.context.scene.collection.objects.link(o)
o.select_set(True);bpy.context.view_layer.objects.active=o
subd=o.modifiers.new('Pressure formed master','SUBSURF')
subd.levels=2;subd.render_levels=3
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Press-seat.blend'),compress=True)
subd.show_render=False;subd.show_viewport=False
bpy.ops.export_scene.gltf(filepath=str(out/'seat.glb'),export_format='GLB',use_selection=True,
    export_apply=False,export_yup=True,export_normals=True,export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True,export_materials='NONE')
