"""Pack baked lighting and an editable switch into the artist's .blend after encoding."""
import bpy
from pathlib import Path
src=Path('living/media').resolve()
scene=bpy.context.scene
scene.cycles.use_denoising=False
scene.render.resolution_percentage=100
scene['Basis preview']=0.
scene.id_properties_ui('Basis preview').update(description='0 for live Cycles, 1 for the diffuse atlas preview on architectural receivers',min=0,max=1)
scene['Sky gain']=1.35
scene['Lamp gain']=.59
for o in scene.objects:
    if o.type=='CAMERA':o.data.lens=18/(.283*16/9)
    if o.get('occlusion_only'):
        o.visible_camera=False
        o.hide_set(True)
room=next(o for o in scene.objects if o.name.startswith('Interior walls and decks'))
bpy.context.view_layer.objects.active=room
bpy.ops.object.select_all(action='DESELECT')
room.select_set(True)
notes=bpy.data.texts.new('START HERE')
notes.write("""APEX RIDGE   /   Living World   /   RC.2
The editable architecture layer uses metres. Each group follows the park datum.
Cameras 18, 19 and 20 correspond to living/shots.json.
Use the scene custom property Basis preview = 1 to see the packed irradiance on
the walls, ceilings, plinths and floors. Adjust Lamp gain and Sky gain independently.
Set Basis preview = 0 for Cycles, where lamps, partitions and world transport are live.
The finish normals and actual real-time vehicles are supplied at runtime.
The complete Blender source and rebuild instructions are in scripts/studio.
""")
def driven(socket,key):
    var=socket.driver_add("default_value").driver
    var.type='AVERAGE'
    control=var.variables.new()
    control.type='SINGLE_PROP'
    source=control.targets[0]
    source.id_type='SCENE'
    source.id=scene
    source.data_path='["'+key+'"]'
def node(tree,kind,x,y,label):
    obj=tree.nodes.new(kind)
    obj.location=(x,y)
    obj.label=label
    return obj
nt=bpy.data.node_groups.new('RC.2  •  Cycles light fields','ShaderNodeTree')
nt.interface.new_socket(name="Linear diffuse",in_out="OUTPUT",socket_type="NodeSocketColor")
output=node(nt,"NodeGroupOutput",800,0,'Combined light')
uv=node(nt,"ShaderNodeUVMap",-1270,0,'UV2 · 118 charts')
uv.uv_map="Irradiance"
add=node(nt,"ShaderNodeVectorMath",530,0,'Linear sum')
add.operation='ADD'
for index,(key,name) in enumerate([('sky','Sky'),('led','Lamp')]):
    y=376-index*682
    im=node(nt,'ShaderNodeTexImage',-1050,y,name+' • log2 HDR')
    im.image=bpy.data.images.load(str(src/('studio-'+key+'.png')))
    im.image.colorspace_settings.name='Non-Color'
    im.image.pack()
    nt.links.new(uv.outputs[0],im.inputs[0])
    # Vector exponent via channel separation, then assemble and remove the black offset.
    split=node(nt,'ShaderNodeSeparateXYZ',-770,y,'Code channels')
    nt.links.new(im.outputs['Color'],split.inputs[0])
    rgb=node(nt,'ShaderNodeCombineXYZ',-150,y,'Linear channels')
    for ch in range(3):
        decode=node(nt,'ShaderNodeMath',-500,y-ch*202,'2 ^ (9 · code)')
        decode.operation='POWER'
        decode.inputs[0].default_value=512
        nt.links.new(split.outputs[ch],decode.inputs[1])
        nt.links.new(decode.outputs[0],rgb.inputs[ch])
    bias=node(nt,'ShaderNodeVectorMath',25,y,'(value − 1) / 8')
    bias.operation='MULTIPLY_ADD'
    bias.inputs[1].default_value=(.125,)*3
    bias.inputs[2].default_value=(-.125,)*3
    nt.links.new(rgb.outputs[0],bias.inputs[0])
    gain=node(nt,'ShaderNodeVectorMath',247,y,name+' gain')
    gain.operation='SCALE'
    driven(gain.inputs['Scale'],name+' gain')
    nt.links.new(bias.outputs[0],gain.inputs[0])
    nt.links.new(gain.outputs[0],add.inputs[index])
nt.links.new(add.outputs[0],output.inputs[0])
for m in room.data.materials:
    tree=m.node_tree
    p=tree.nodes.get('Principled BSDF')
    p.location=(-520,70)
    terminal=tree.nodes.get('Material Output')
    terminal.location=(336,0)
    light=node(tree,'ShaderNodeGroup',-540,442,'118 charts • two bases')
    light.node_tree=nt
    tint=node(tree,'ShaderNodeVectorMath',-282,442,'Albedo')
    tint.operation='MULTIPLY'
    tint.inputs[1].default_value=p.inputs['Base Color'].default_value[:3]
    tree.links.new(light.outputs[0],tint.inputs[0])
    preview=node(tree,'ShaderNodeEmission',-58,442,'Diffuse preview')
    tree.links.new(tint.outputs[0],preview.inputs[0])
    switch=node(tree,'ShaderNodeMixShader',126,46,'Cycles / UV2')
    driven(switch.inputs[0],"Basis preview")
    tree.links.new(p.outputs[0],switch.inputs[1])
    tree.links.new(preview.outputs[0],switch.inputs[2])
    tree.links.new(switch.outputs[0],terminal.inputs['Surface'])
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
            view.region_3d.view_perspective='CAMERA'
            view.region_3d.view_camera_zoom=8.
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('scripts/studio/Ridge.blend').resolve()),compress=True)
