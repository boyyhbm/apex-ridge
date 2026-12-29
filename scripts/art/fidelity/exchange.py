# Keep the car, millwork and movable tools independently streamable.
# Export evaluated modifiers, convert splines and glyphs and preserve finish names.
def select(objects):
    b.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    b.context.view_layer.objects.active = objects[0]


for coll, tag in [(vehicle, "coupe"), (architecture, "shell"), (equipment, "service")]:
    parts = list(coll.objects)
    select(parts)
    b.ops.object.convert(target="MESH")
    if tag == "coupe":
        import runpy

        runpy.run_path(str(Path(__file__).with_name("occlusion.py")))["transfer_occlusion"](parts)
    if tag != "service":
        for obj in parts:
            for layer in list(obj.data.uv_layers):
                if tag == "coupe":
                    obj.data.uv_layers.remove(layer)
    # Break procedural graph links only in the exchange copy. WebGL uses the same
    # base parameters, with named layers assigned by the material loader.
    for matItem in [
        glazing,
        lens,
        paint,
        floor,
        wall,
        ceil,
        tire,
        ceramic,
        leather,
        frost,
        b.data.materials["Daylight diffuser"],
    ]:
        nt = matItem.node_tree
        for node in list(nt.nodes):
            if node.type not in ["BSDF_PRINCIPLED", "OUTPUT_MATERIAL"]:
                nt.nodes.remove(node)
        nt.links.new(surf(matItem).outputs[0], nt.nodes["Material Output"].inputs[0])
    b.ops.export_scene.gltf(
        filepath=str(D / (tag + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_vertex_color="ACTIVE",
        export_texcoords=tag != "coupe",
        export_copyright="APEX RIDGE | sources and attribution: credits.txt",
        export_image_format="AUTO",
        export_animations=False,
        export_apply=True,
        export_yup=True,
        export_extras=False,
    )
