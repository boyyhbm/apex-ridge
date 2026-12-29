"""Bay materials. Positions, modular paving and thicknesses are in metres."""

# Low-frequency structure belongs to the varnish. Pigment uses a separate micro-normal.
p = surf(paint)
nt = paint.node_tree
p.inputs["Metallic"].default_value = 0.4
p.inputs["Roughness"].default_value = 0.232
p.inputs["Coat Roughness"].default_value = 0.043
p.inputs["Specular IOR Level"].default_value = 0.29
flake = next(n for n in nt.nodes if n.type == "VALTORGB")
flake.color_ramp.elements[0].position = 0.478
flake.color_ramp.elements[1].position = 0.678
flake.color_ramp.elements[0].color = (0.0006, 0.093, 0.533, 1)
flake.color_ramp.elements[1].color = (0.004, 0.275, 0.84, 1)
p.inputs["Base Color"].default_value = (0.001, 0.105, 0.51, 1)
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 262
noise.inputs["Detail"].default_value = 2.3
wave = nt.nodes.new("ShaderNodeBump")
wave.inputs["Strength"].default_value = 0.21
wave.inputs["Distance"].default_value = 0.000024
nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], noise.inputs[0])
nt.links.new(noise.outputs["Fac"], wave.inputs["Height"])
nt.links.new(wave.outputs[0], p.inputs["Coat Normal"])


# Double-interface approximation for thin glazing, path length corrected for incidence.
def pane(a, depth, extinction, roughness):
    nt = a.node_tree
    p = surf(a)
    for n in list(nt.nodes):
        if n != p and n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    p.inputs["Base Color"].default_value = (0.96, 0.98, 1, 1)
    p.inputs["Metallic"].default_value = 1
    p.inputs["Emission Strength"].default_value = 0
    p.inputs["Roughness"].default_value = roughness

    def mathnode(op, x, y):
        m = nt.nodes.new("ShaderNodeMath")
        m.operation = op
        for sock, val in zip(m.inputs, [x, y]):
            if isinstance(val, (float, int)):
                sock.default_value = val
            else:
                nt.links.new(val, sock)
        return m.outputs[0]

    v = nt.nodes.new("ShaderNodeLayerWeight").outputs["Facing"]
    f = mathnode("ADD", 0.0419, mathnode("MULTIPLY", 0.9581, mathnode("POWER", v, 5.0)))
    two = mathnode("DIVIDE", mathnode("MULTIPLY", f, 2), mathnode("ADD", f, 1))
    path = mathnode("MULTIPLY", depth, mathnode("ADD", 1, mathnode("MULTIPLY", v, 0.321)))
    c = nt.nodes.new("ShaderNodeCombineXYZ")
    for s, k in zip(c.inputs, extinction):
        nt.links.new(mathnode("POWER", math.e, mathnode("MULTIPLY", path, -k)), s)
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(c.outputs[0], tr.inputs[0])
    nt.links.new(two, mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(p.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs[0])


pane(glazing, 0.0048, (93, 64, 54), 0.036)
pane(lens, 0.003, (11, 8, 7), 0.029)
pane(glow, 0.004, (39, 28, 21), 0.056)
pane(frost, 0.005, (96, 69, 46), 0.12)
# Ground base, restrained limestone variation and a geometry joint with a rounded shoulder.
grout = mat("Bed joint", (0.064, 0.061, 0.055), 0.74)
for o in list(architecture.objects):
    if o.name.startswith("Resin field"):
        b.data.objects.remove(o, do_unlink=True)
slab("Joint bed", (0, -1.695, -0.009), (10.8, 11.91, 0.013), grout, 0)
for o in list(equipment.objects):
    if o.name.startswith("Alignment mark"):
        b.data.objects.remove(o, do_unlink=True)
verts = []
faces = []
pitch = 0.177
for ix in range(-30, 25):
    for iy in range(-22, 13):
        x = ix * pitch + 0.086
        y = (iy + 0.5) * pitch * 2 + 0.177 * (ix % 2)
        i = len(verts)
        for z, g in [(-0.004, 0.00165), (-0.0008, 0.00165), (0, 0.00258)]:
            a = pitch / 2 - g
            h = pitch - g
            verts.extend(
                [(x - a, y - h, z), (x + a, y - h, z), (x + a, y + h, z), (x - a, y + h, z)]
            )
        for k in range(2):
            for j in range(4):
                first = i + k * 4
                faces.append(
                    (first + j, first + (j + 1) % 4, first + (j + 1) % 4 + 4, first + j + 4)
                )
        faces.append(tuple(range(i + 8, i + 12)))
geo("Vitrified shop pavers", verts, faces, floor, uv=2.8)
p = surf(floor)
p.inputs["Base Color"].default_value = (0.245, 0.23, 0.198, 1)
p.inputs["Roughness"].default_value = 0.306
for n in floor.node_tree.nodes:
    if n.type == "MIX_RGB":
        if n.inputs[0].default_value > 0.25:
            n.inputs[0].default_value = 0.51
            n.inputs[1].default_value = (0.245, 0.23, 0.198, 1)
        else:
            n.inputs[0].default_value = 0.35
            n.inputs[1].default_value = (0.292, 0.292, 0.292, 1)
