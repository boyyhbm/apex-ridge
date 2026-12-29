# The long west-side service lane remains open on the southern end of the east wall.
target = architecture
for o in list(architecture.objects):
    if (
        o.name.split(".")[0]
        in ("Door leaf", "Joint rail", "Rail cap", "Seal", "Stile", "Pin", "Hinge", "Swage")
        and o.location.y < -2.4
        and o.location.z < 3.46
    ):
        b.data.objects.remove(o, do_unlink=True)
    elif (
        o.name.startswith("Pin") and o.type == "CURVE" and o.data.splines[0].points[0].co.y < -2.35
    ):
        b.data.objects.remove(o, do_unlink=True)
# Yard and technical wing across the service lane. Actual geometry beyond the panels.
zinc = mat("Weather zinc", (0.124, 0.149, 0.182), 0.44, 0.48)
bayblue = mat("External insulated lite", (0.054, 0.128, 0.21), 0.167, 0.35, 0.76)
slab("Apron", (12.4, -1.7, -0.09), (16, 44, 0.16), ceil, uv=4)
slab("Service annex", (17.6, 1, 1.67), (2.6, 41, 3.54), powder, 0.025)
for pos in [-16, -6.5, 3, 12.5]:
    slab("Roof deck", (16.65, pos, 3.57), (1.8, 9.5, 0.167), zinc, 0.01)
    slab("Ribbon window", (16.26, pos, 2.38), (0.1, 9.47, 1.33), bayblue)
    for i in range(-4, 5):
        slab("Mullion", (16.17, pos + i * 1.055, 2.38), (0.18, 0.058, 1.43), steel, 0.006)
    for h in (1.66, 2.67, 3.04):
        slab("Sill", (16.183, pos, h), (0.26, 9.46, 0.06), silver, 0.007)
    for i in range(5):
        slab("Cladding overlap", (16.283, pos, 0.254 + i * 0.28), (0.044, 9.47, 0.012), steel)
    rod("Downpipe", [(15.91, pos + 4.57, 0.14), (15.91, pos + 4.57, 3.47)], 0.055, steel, False, 3)
for y in [-6, -1.5, 3.2, 7.65]:
    turn(
        "Traffic post",
        (7.1, y, 0),
        [(0.112, 0), (0.112, 0.024), (0.078, 0.04), (0.078, 0.895), (0.062, 0.927), (0, 0.935)],
        rail,
    )
    for z in [0.63, 0.79]:
        turn("Reflector", (7.1, y, z), [(0.079, 0), (0.079, 0.065)], gold)
# Independent task-light and ceiling banks. Eliminate coplanar diffuser faces.
task = mat("Task opal", (0.96, 0.982, 1), 0.23, 0, 18)
for o in architecture.objects:
    if o.name.startswith("Lens"):
        o.data.materials[0] = task
    if o.name.startswith("Emitter"):
        o.scale.y = 0.57
        o.location.z -= 0.006
    if o.name.startswith("Curtain"):
        o.scale.z = 0.648
light("Rim box", (-2.41, 2.74, 2.93), (0, 0, 0.62), 2.85, 0.27, 44, (0.83, 0.91, 1))
# Fire-stop curtain header, sectional door drum and roller end caps.
for y in [-6.91, -2.34, 3.74]:
    slab("Bearing shoe", (4.219, y, 3.65), (0.28, 0.071, 0.38), steel, 0.009)
    turn(
        "Reel",
        (4.075, y, 3.677),
        [
            (0.039, -0.093),
            (0.141, -0.09),
            (0.143, -0.06),
            (0.115, -0.056),
            (0.115, 0.069),
            (0.143, 0.072),
            (0.141, 0.094),
            (0.04, 0.094),
        ],
        rail,
        1,
    )
rod("Overhead torque tube", [(4.075, -7, 3.677), (4.075, 3.864, 3.677)], 0.044, steel, False, 3)
for s in [-1, 1]:
    rod(
        "Counterbalance",
        [
            (
                4.075 + 0.068 * cos(i * 0.372),
                0.46 + s * (0.1 + 0.00079 * i),
                3.677 + 0.068 * sin(i * 0.372),
            )
            for i in range(911)
        ],
        0.0058,
        rail,
        False,
        1,
    )
# One shadow/transmission event per two-interface insulating unit.
for panel in list(architecture.objects):
    if panel.name.startswith("Door leaf") and panel.active_material in (glow, frost):
        yy, zz = panel.location.y, panel.location.z
        geo(
            "Day lite",
            [
                (4.478, yy + a, zz + b1)
                for a, b1 in [(-0.688, -0.313), (-0.688, 0.313), (0.688, 0.313), (0.688, -0.313)]
            ],
            [(0, 1, 2, 3)],
            panel.active_material,
        )
        b.data.objects.remove(panel, do_unlink=True)
