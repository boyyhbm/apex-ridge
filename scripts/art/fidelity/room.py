# The bay faces a sectional daylight door on +X. Slab seams coincide with expansion joints.
slab("Bed", (0, -2, -0.146), (11, 14, 0.24), steel, 0)
for i in range(-2, 3):
    for j in range(-3, 2):
        slab(
            "Resin field",
            (i * 2.18, j * 2.32 + 0.36, -0.015),
            (2.176, 2.316, 0.03),
            floor,
            0.0017,
            uv=2.16,
        )
slab("Back", (0, 4.35, 2.1), (11, 0.28, 4.2), wall, 0, uv=4)
slab("West", (-5.4, -2, 2.1), (0.2, 14, 4.2), wall, 0, uv=4)
slab("South", (0, -7.76, 2.1), (11, 0.28, 4.2), wall, 0, uv=4)
slab("Vault", (0, -2, 4.3), (11, 14, 0.2), ceil, 0, uv=4)
slab("Toe", (0, 4.16, 0.145), (10.7, 0.1, 0.29), rail, 0.008)
for k in range(-3, 4):
    x = 1.48 * k
    slab("Panel joint", (x, 4.203, 2.03), (0.008, 0.012, 4.06), steel, 0.001)
for i in range(2):
    x = (-3.56, 3.98)[i]
    slab("Pier", (x, 4.03, 2.09), (0.38, 0.47, 4.18), wall, 0.021, uv=4)
    slab("Pier shoe", (x, 4.015, 0.42), (0.405, 0.486, 0.84), steel, 0.009)
    for j in [-1, 1]:
        slab("Corner", (x + j * 0.18, 3.773, 0.53), (0.043, 0.024, 1.05), rail, 0.004)
# Fabricated steel entrance, recessed push bar, wire reinforced lite, reveal and closer.
slab("Door reveal", (-2.51, 4.144, 1.195), (1.32, 0.154, 2.39), rail, 0.009)
slab("Personnel door", (-2.51, 4.055, 1.173), (1.19, 0.043, 2.305), silver, 0.01)
for i, (l, h, a) in enumerate([(0.935, 0.89, steel), (0.89, 0.844, seal), (0.865, 0.826, glazing)]):
    slab("Window rebate", (-2.51, 4.02 - i * 0.014, 1.71), (l, 0.028, h), a, 0.012)
slab("Kick plate", (-2.51, 4.02, 0.16), (1.184, 0.015, 0.25), alu)
slab("Closer", (-2.91, 4, 2.263), (0.23, 0.092, 0.068), silver)
rod(
    "Pull",
    [(-2.03, 4.04, 1.04), (-2.03, 3.978, 1.04), (-2.05, 3.96, 1.04), (-2.19, 3.96, 1.04)],
    0.012,
    alu,
)
for z in [0.28, 1.14, 2.07]:
    turn(
        "Bearing",
        (-3.113, 4.032, z),
        [(0, -0.055), (0.018, -0.054), (0.018, 0.054), (0, 0.055)],
        silver,
    )
# Garage door: extruded hollow sections, gaskets, rollers, insulated lower courses.
glow = mat("Daylight diffuser", (0.81, 0.914, 1), 0.3, 0, 5.1)
frost = mat("Frit", (0.48, 0.57, 0.67), 0.4, 0.15, 1.25)
bump(frost, 160, 0.00096, 0.5)
for y in [-5.9, 1.3]:
    for i in range(6):
        z = 0.345 + i * 0.69
        slab("Joint rail", (4.49, y, z - 0.341), (0.148, 7.19, 0.072), rail, 0.006)
        slab("Rail cap", (4.407, y, z - 0.317), (0.019, 7.17, 0.019), silver, 0.002)
        for j in range(-2, 3):
            yy = y + j * 1.41
            slab(
                "Door leaf",
                (4.51, yy, z),
                (0.062, 1.376, 0.626),
                powder if i < 2 else frost if i == 2 else glow,
                0.01,
            )
            if i < 2:
                for s in (-0.22, 0.22):
                    slab("Swage", (4.471, yy, z + s), (0.016, 1.355, 0.012), silver, 0.003)
            if i >= 2:
                for r in [-1, 1]:
                    slab("Seal", (4.464, yy + r * 0.682, z), (0.026, 0.028, 0.613), seal, 0.003)
            slab("Stile", (4.447, yy - 0.7, z), (0.097, 0.05, 0.68), rail, 0.004)
            slab("Hinge", (4.379, yy - 0.7, z - 0.337), (0.037, 0.076, 0.19), silver, 0.005)
            rod(
                "Pin", [(4.351, yy - 0.747, z - 0.337), (4.351, yy - 0.65, z - 0.337)], 0.013, steel
            )
for y in [-2.33, 3.89]:
    slab("Gate return", (4.258, y, 2.05), (0.26, 0.26, 4.1), steel, 0.014)
    for off in (-0.074, 0.074):
        points = [(4.09, y + off, 0.01), (4.09, y + off, 3.45)]
        points.extend(
            [
                (3.68 + 0.41 * cos(t * pi / 28), y + off, 3.45 + 0.41 * sin(t * pi / 28))
                for t in range(1, 15)
            ]
        )
        points.append((-0.53, y + off, 3.86))
        rod("Track lip", points, 0.028, silver)
    for x in (3.4, 1.1, -0.38):
        slab("Suspension", (x, y, 4.03), (0.035, 0.05, 0.34), rail)
for y in (-1.42, 1.78, -4.78):
    light("Day portal", (4.18, y, 2.7), (-1, y - 1.6, 0.32), 2.95, 2.52, 244, (0.79, 0.891, 1))
# Rolled ceiling channel, steel tube distribution and hanger sets.
for y in [-6, -3.3, -0.54, 2.35]:
    for z in [3.897, 4.15]:
        slab("I flange", (-0.4, y, z), (9.5, 0.205, 0.018), steel, 0.003)
    slab("Web", (-0.4, y, 4.025), (9.5, 0.014, 0.235), steel, 0.002)
for x, r, a in [
    (-3.84, 0.086, silver),
    (-3.57, 0.048, silver),
    (-1.83, 0.023, accent),
    (0.51, 0.037, powder),
    (0.69, 0.04, powder),
    (2.86, 0.047, rail),
]:
    rod("Feed", [(x, -7.3, 3.77), (x, 3.6, 3.77)], r, a)
    for y in (-5.85, -2.58, 0.99, 3.3):
        ring("Clamp", (x, y, 3.77), 1, r + 0.004, 0.009, steel, 24)
        rod("Drop", [(x, y, 3.8), (x, y, 4.2)], 0.007, steel, False, 1)
for x in [-1.52, 3.39]:
    for z in [1.73, 2.87, 3.52]:
        slab("Clip", (x, 4.142, z), (0.075, 0.101, 0.031), rail, 0.002)
    rod(
        "Chase",
        [(x, 4.11, 0.32), (x, 4.11, 3.48)]
        + [
            (x, 3.82 + 0.29 * cos(i * pi / 20), 3.48 + 0.29 * sin(i * pi / 20))
            for i in range(1, 11)
        ]
        + [(x, -6, 3.77)],
        0.024,
        silver,
    )
for y in [-5.2, -2.46, 0.06, 2.6]:
    # continuous flanged extrusion with diffuser, hanger eyes and end caps
    profile = [
        (-0.159, 0.006),
        (-0.143, -0.01),
        (0.143, -0.01),
        (0.159, 0.006),
        (0.107, 0.075),
        (0.064, 0.091),
        (-0.064, 0.091),
        (-0.107, 0.075),
    ]
    extrude("Linear fixture", profile, 5.08, powder, (-0.38, y, 3.47), 0.004, (pi / 2, 0, pi / 2))
    slab("Emitter", (-0.38, y, 3.444), (5.01, 0.26, 0.034), lamp, 0.012)
    for x in [-2.66, -0.41, 1.91]:
        rod("Tie", [(x, y, 3.54), (x, y, 4.16)], 0.006, steel)
        slab("Union", (x, y, 3.487), (0.029, 0.31, 0.095), silver, 0.006)
    light("Batten", (-0.38, y, 3.409), (-0.38, y, 0), 4.97, 0.25, 62, (1, 0.96, 0.895))
light("Opening", (-4.68, -3.6, 2.24), (0, 0, 0.92), 3.29, 2.41, 105, (0.96, 0.98, 1))


def label(txt, p, size, a, depth=0.001):
    curve = b.data.curves.new("Screenprint", "FONT")
    curve.body = txt
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = depth
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    if Path(path).exists():
        curve.font = b.data.fonts.load(path, check_existing=True)
    o = link(b.data.objects.new(txt, curve))
    o.location = p
    o.rotation_euler = (pi / 2, 0, 0)
    o.data.materials.append(a)


label("04", (2.94, 4.187, 2.55), 1.35, rail)
slab("Safety line", (2.94, 4.18, 2.059), (1.11, 0.013, 0.046), accent, 0.001)
label("S E R V I C E", (2.94, 4.164, 1.92), 0.151, rail)
for x in (-4.47, 1.14):
    slab("Grille frame", (x, 4.137, 3.36), (1.06, 0.107, 0.416), silver, 0.014)
    slab("Plenum", (x, 4.076, 3.36), (0.998, 0.017, 0.355), coal)
    for j in range(-4, 5):
        slab(
            "Louver",
            (x, 4.035, 3.36 + 0.037 * j),
            (0.987, 0.059, 0.009),
            steel,
            0.0018,
            (0.35, 0, 0),
        )
for z in [1.24, 2.69]:
    slab("Horizontal conduit", (0.17, 4.117, z), (3.414, 0.081, 0.099), silver, 0.006)
for x in [-1.26, 0.19, 1.78]:
    slab("Outlet box", (x, 4.066, 1.24), (0.238, 0.096, 0.136), powder, 0.009)
    for i in [-0.058, 0.058]:
        turn(
            "Socket",
            (x + i, 4.008, 1.24),
            [(0, -0.008), (0.033, -0.008), (0.038, 0), (0.04, 0.009)],
            dark,
            1,
            24,
        )
slab("Task light", (0, 3.898, 2.79), (3.10, 0.454, 0.092), steel, 0.012)
slab("Lens", (0, 3.757, 2.733), (2.98, 0.161, 0.025), lamp, 0.008)
light("Bench lamp", (0, 3.73, 2.7), (0, 3.78, 1), 2.95, 0.155, 60)
target = equipment


def kit(n, loc, rx=0, rz=0):
    objects = import_gltf(I / n / (n + ".gltf"), equipment)
    mat4 = Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(rx, 4, "X")
    for o in objects:
        o.data.transform(mat4)
    z = min(v.co.z for o in objects for v in o.data.vertices)
    for o in objects:
        o.location = Vector(loc) - Vector((0, 0, z))
    return objects


# Open frame work bench with a return lip, adjustable foot plates and tool rail
for x in [-1.451, 0.16, 1.796]:
    for y in [3.23, 4]:
        a = 0.037
        extrude(
            "Steel angle",
            [
                (-a, -a),
                (a, -a),
                (a, -a + 0.006),
                (-a + 0.006, -a + 0.006),
                (-a + 0.006, a),
                (-a, a),
            ],
            0.854,
            rail,
            (x, y, 0.46),
            0.0014,
        )
        turn(
            "Leveller",
            (x, y, 0.026),
            [(0, -0.024), (0.046, -0.024), (0.047, 0.003), (0.019, 0.01), (0.019, 0.042)],
            steel,
        )
slab("Fascia", (0.18, 3.22, 0.827), (3.45, 0.07, 0.092), steel)
slab("Bench top", (0.18, 3.63, 0.93), (3.51, 0.91, 0.09), silver, 0.008)
slab("Backstop", (0.18, 4.07, 1.025), (3.51, 0.022, 0.13), silver)
kit("metal_tool_chest", (-0.89, 3.596, 0.975), 0, 0.10)
kit("metal_toolbox", (0.902, 3.59, 0.975), 0, -0.18)
kit("combination_wrench", (0.42, 3.42, 0.975), 0, 0.938)
kit("ratchet_wrench", (-0.13, 3.38, 0.975), pi / 2, -1.23)
kit("screwdriver", (0.73, 3.29, 0.975), pi / 2, -1.39)
kit("pliers", (1.31, 3.456, 0.975), pi / 2, 0.83)
kit("tool_cart", (2.95, 2.7, 0.001), 0, -0.26)
kit("industrial_wall_lamp", (-3.55, 3.782, 2.62))
# Pneumatic drop with a spiral air line
ring("Retractor", (-1.5, 3.917, 2.31), 1, 0.168, 0.026, rail)
for i in range(7):
    ring("Air hose", (-1.5, 3.868 + 0.018 * i, 2.31), 1, 0.138, 0.011, blue)
rod(
    "Hose end",
    [(-1.63, 3.87, 2.31), (-1.65, 3.87, 1.86)]
    + [
        (-1.65 + 0.043 * cos(i * 0.38), 3.83 + 0.043 * sin(i * 0.38), 1.86 - i * 0.00212)
        for i in range(301)
    ]
    + [(-1.621, 3.82, 1.075)],
    0.006,
    blue,
    False,
    1,
)
target = architecture
