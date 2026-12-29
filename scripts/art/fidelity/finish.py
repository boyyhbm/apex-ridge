if os.getenv("CLOSE"):
    camera((-3.75, -1.69, 0.75), (-1.703, -0.52, 0.535), 60)
target = vehicle


# Trim below the window belt line, deep dash and binnacle swept over a variable section.
def loft(name, profile, a, axis=1):
    pts = []
    N = 32
    for p, mid, height, w, h in profile:
        for i in range(N):
            u = i * 2 * pi / N
            s = math.copysign(abs(cos(u)) ** 0.62, cos(u))
            t = math.copysign(abs(sin(u)) ** 0.62, sin(u))
            q = [mid + w * s, p, height + h * t] if axis == 1 else [p, mid + w * s, height + h * t]
            pts.append(q)
    size = len(profile)
    faces = [
        (i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j)
        for i in range(size - 1)
        for j in range(N)
    ]
    faces.extend([tuple(reversed(range(N))), tuple(range((size - 1) * N, size * N))])
    obj = geo(name, pts, faces, a)
    for f in obj.data.polygons:
        f.use_smooth = True
    o = obj.modifiers.new("Continuous profile", "SUBSURF")
    o.levels = 2
    o.render_levels = 2


loft(
    "Instrument bridge",
    [
        (
            y,
            -0.474 - 0.119 * (1 - (y / 0.68) ** 2),
            0.762,
            0.214 + 0.052 * (1 - (y / 0.68) ** 2),
            0.074,
        )
        for y in [-0.722, -0.647, -0.38, 0, 0.38, 0.647, 0.722]
    ],
    dark,
)
loft(
    "Instrument hood",
    [
        (y, -0.412, 0.849, 0.107, 0.026 + 0.062 * sin(pi * t / 5))
        for t, y in enumerate([-0.628, -0.581, -0.504, -0.329, -0.216, -0.165])
    ],
    seal,
)
slab("Footwell", (0.064, 0, 0.245), (1.94, 1.434, 0.13), coal, 0.052)
for s in [-1, 1]:
    loft(
        "Alcantara bolster",
        [
            (x, s * y, z, 0.049, h)
            for x, y, z, h in [
                (-0.64, 0.627, 0.62, 0.147),
                (-0.49, 0.707, 0.62, 0.222),
                (0.08, 0.772, 0.626, 0.225),
                (0.62, 0.722, 0.635, 0.224),
                (0.907, 0.67, 0.67, 0.213),
                (0.99, 0.62, 0.675, 0.18),
            ]
        ],
        leather,
        0,
    )
    rod(
        "Belt",
        [(0.38, s * 0.61, 0.32), (0.47, s * 0.615, 0.729), (0.509, s * 0.555, 1.117)],
        0.019,
        coal,
    )
    rod(
        "Handle",
        [(-0.36, s * 0.684, 0.7), (-0.326, s * 0.658, 0.643), (-0.117, s * 0.666, 0.614)],
        0.016,
        alu,
    )
loft(
    "Rear parcel shelf",
    [
        (x, 0, z, w, 0.059)
        for x, z, w in [
            (0.41, 0.736, 0.631),
            (0.781, 0.839, 0.665),
            (1.22, 0.875, 0.522),
            (1.48, 0.84, 0.475),
        ]
    ],
    dark,
    0,
)
for s in (-1, 1):
    rod(
        "Main hoop",
        [
            (0.594, s * 0.651, 0.29),
            (0.594, s * 0.637, 0.887),
            (0.586, s * 0.499, 1.137),
            (0.582, s * 0.45, 1.18),
            (0.575, s * 0.412, 1.195),
            (0.575, 0, 1.195),
        ],
        0.023,
        rail,
    )
    rod("Brace", [(0.585, s * 0.45, 1.179), (1.11, -s * 0.425, 0.822)], 0.021, rail)
# Padded rim with three shaped spokes and concentric centre
hub = Vector((-0.211, -0.375, 0.801))


def point(x, y, z):
    return hub + Matrix.Rotation(-0.338, 3, "Y") @ Vector((x, y, z))


rod(
    "Handwheel",
    [point(0, 0.176 * cos(i * pi / 48), 0.176 * sin(i * pi / 48)) for i in range(96)],
    0.017,
    leather,
    True,
    4,
)
for a in (0.06, pi - 0.06, -pi / 2):
    rod(
        "Spoke",
        [
            point(-0.012, 0, 0),
            point(-0.022, 0.074 * cos(a), 0.074 * sin(a)),
            point(0, 0.164 * cos(a), 0.164 * sin(a)),
        ],
        0.018,
        steel,
    )
turn(
    "Boss",
    hub,
    [(0.023, -0.163), (0.043, -0.043), (0.073, -0.026), (0.067, 0.016), (0.05, 0.021), (0, 0.022)],
    dark,
    0,
)
rod("Stalk", [(-0.39, 0, 1.182), (-0.361, 0, 1.121)], 0.012, coal)
slab("Mirror", (-0.345, 0, 1.105), (0.041, 0.232, 0.064), dark, 0.018)
slab("Silvering", (-0.324, 0, 1.105), (0.004, 0.211, 0.051), alu, 0.002)
# Inboard arch liner and rotor back plate on the suspension side.
for x in (-1.1998, 1.21):
    for side in (-1, 1):
        turn(
            "Dust shield",
            (x, side * 0.724, 0.353),
            [
                (0.045, -0.005),
                (0.155, -0.005),
                (0.209, -0.009),
                (0.211, 0),
                (0.163, 0.005),
                (0.045, 0.005),
                (0.045, -0.005),
            ],
            rail,
            1,
            80,
        )
        turn(
            "Wheelhouse",
            (x, side * 0.617, 0.353),
            [
                (0, -0.021),
                (0.24, -0.021),
                (0.304, -0.049),
                (0.313, 0.046),
                (0.266, 0.028),
                (0, 0.021),
            ],
            coal,
            1,
            80,
        )
for x in (-1.1998, 1.21):
    for side in (-1, 1):
        for r, w in [(0.296, 0.9065), (0.301, 0.9099), (0.329, 0.900)]:
            ring("Sidewall rib", (x, w * side, 0.353), 1, r, 0.0011, tire, 128)
        # Moulded sidewall relief in the shoulder band, no invented tyre brand.
        for phrase, start in [
            ("RADIAL   TUBELESS", 1.22 if x < 0 else 1.99),
            ("OUTSIDE", 4.38 if x < 0 else 5.13),
        ]:
            for j, char in enumerate(phrase):
                if char == " ":
                    continue
                t = start + side * (j - (len(phrase) - 1) * 0.5) * 0.043
                curve = b.data.curves.new("Mould", "FONT")
                curve.body = char
                curve.align_x = "CENTER"
                curve.align_y = "CENTER"
                curve.size = 0.018
                curve.extrude = 0.0014
                curve.bevel_depth = 0.00019
                curve.bevel_resolution = 1
                curve.resolution_u = 4
                o = link(b.data.objects.new("Shoulder", curve))
                o.data.materials.append(tire)
                o.location = (x + 0.311 * cos(t), side * 0.9097, 0.353 + 0.311 * sin(t))
                o.rotation_euler = Matrix(
                    ((side * sin(t), cos(t), 0), (0, 0, side), (-side * cos(t), sin(t), 0))
                ).to_euler()
# Wall-side service station and emergency isolation.
target = equipment
slab("Fire red", (-1.5, 4.027, 1.49), (0.158, 0.129, 0.19), accent, 0.018)
turn(
    "Isolation",
    (-1.5, 3.938, 1.49),
    [(0, -0.013), (0.037, -0.013), (0.043, 0.005), (0.037, 0.022), (0, 0.023)],
    gold,
    1,
)
for x in (-0.92, 0, 0.92):
    slab("Perforated rail", (x, 4.125, 1.81), (0.908, 0.045, 0.02), steel, 0.003)
for x in (-0.72, 0.72):
    slab("Lift pad", (x, 0, 0.002), (0.41, 2.22, 0.004), rail, 0.001)
    for y in [-0.944, 0.944]:
        slab("Pocket", (x, y, 0.006), (0.381, 0.228, 0.006), silver, 0.001)
        for s in (-0.153, 0.153):
            for j in [-0.073, 0.073]:
                turn(
                    "Bolt",
                    (x + s, y + j, 0.009),
                    [(0, 0), (0.011, 0), (0.011, 0.005), (0, 0.005)],
                    steel,
                    2,
                    6,
                )
# Wall-mounted filter regulator, central clock and cable trunk.
turn(
    "Clock",
    (-2.16, 4.082, 2.91),
    [(0, -0.039), (0.199, -0.039), (0.204, -0.025), (0.202, 0.021), (0.19, 0.035), (0, 0.035)],
    dark,
    1,
    80,
)
turn("Face", (-2.16, 4.039, 2.91), [(0, 0), (0.183, 0), (0.183, 0.004)], white, 1, 80)
for j in range(12):
    t = j * pi / 6
    rod(
        "Index",
        [(-2.16 + r * cos(t), 4.031, 2.91 + r * sin(t)) for r in [0.149, 0.174]],
        0.004,
        rail,
    )
for t, r in [(1.13, 0.098), (2.81, 0.142)]:
    rod("Hand", [(-2.16, 4.024, 2.91), (-2.16 + r * cos(t), 4.024, 2.91 + r * sin(t))], 0.006, coal)
target = architecture
# Negative fill on the camera side limits wash along the doors.
slab("Curtain", (0, -7.577, 1.47), (10.1, 0.024, 2.93), coal)
if not os.getenv("CLOSE"):
    camera((-1.96, -4.85, 0.991), (-0.025, 0, 1.023), 28.9)
# Wall tool rest. Same forged spanner, different nominal sizes.
target = equipment
blank = mat("Graphite enamel", (0.018, 0.021, 0.023), 0.66, 0.08)
for x in (-0.92, 0, 0.92):
    slab("Fixing plate", (x, 4.157, 1.874), (0.884, 0.042, 0.658), blank, 0.012)
for i in range(13):
    x = -1.263 + i * 0.206
    factor = 1.28 - 0.054 * i
    if 4 <= i <= 5:
        continue
    tool = next(o for o in equipment.objects if o.name == "combination_wrench")
    obj = link(tool.copy())
    obj.name = "Ring key"
    obj.location = (x, 4.036, 2.053 - 0.143 * factor)
    obj.rotation_mode = "XYZ"
    obj.rotation_euler = (
        Matrix.Rotation(pi / 2, 3, "X") @ Matrix.Rotation(pi - 0.938, 3, "Z")
    ).to_euler()
    obj.scale = (factor,) * 3
    rod("Tool hook", [(x, 4.144, 2.053), (x, 3.986, 2.053), (x, 3.986, 2.067)], 0.006, silver)
for x in (-1.28, 1.284):
    for z in [1.587, 2.164]:
        turn(
            "Fixing",
            (x, 4.114, z),
            [(0, -0.013), (0.009, -0.013), (0.016, 0), (0.016, 0.03)],
            alu,
            1,
            6,
        )
# Grooved tread casing with moulded shoulders, rim seat and two sidewall bands.
sidewall = [
    (0.236, -0.126),
    (0.247, -0.132),
    (0.293, -0.135),
    (0.316, -0.133),
    (0.329, -0.128),
    (0.341, -0.111),
]
for j in range(7):
    z = -0.101 + j * 0.031
    sidewall += [
        (0.343, z),
        (0.343, z + 0.022),
        (0.342, z + 0.023),
        (0.335, z + 0.025),
        (0.335, z + 0.028),
        (0.342, z + 0.03),
    ]
sidewall += [
    (0.339, 0.119),
    (0.331, 0.127),
    (0.312, 0.134),
    (0.244, 0.133),
    (0.236, 0.13),
    (0.23, 0.115),
    (0.23, -0.111),
    (0.236, -0.126),
]
for j in range(3):
    x = 3.401 - 0.018 * j
    y = 0.55 + 0.018 * j
    z = 0.162 + j * 0.269
    turn("Sport radial", (x, y, z), sidewall, tire, 2, 112)
    for r in (0.271, 0.314):
        ring("Carcass", (x, y, z + 0.134), 2, r, 0.0018, seal, 96)
    for k in range(24):
        t = k * pi / 12 + j * 0.19
        rod(
            "Sipe",
            [
                (x + r * cos(a), y + r * sin(a), z + h)
                for r, h, a in (
                    (0.339, 0.119, t),
                    (0.343, 0.09, t + 0.017),
                    (0.343, 0.064, t + 0.048),
                )
            ],
            0.0025,
            coal,
            False,
            1,
        )
slab("Dolly", (3.401, 0.55, 0.031), (0.66, 0.65, 0.025), rail, 0.01)
for o in b.data.objects:
    if o.type == "FONT":
        if o.data.body in ("04", "S E R V I C E"):
            o.location.x = 2.61
            o.location.y = 4.096
            o.data.materials[0] = white
    if o.name == "Safety line":
        o.location.x = 2.61
        o.location.y = 4.097
slab("Bay marker", (2.61, 4.144, 2.368), (1.376, 0.051, 1.325), blank, 0.019)
for x in [2.002, 3.219]:
    for z in (1.775, 2.962):
        turn(
            "Standoff",
            (x, 4.12, z),
            [(0, -0.01), (0.011, -0.01), (0.014, 0.012), (0, 0.012)],
            silver,
            1,
            12,
        )
# Slightly crowned skid strips one side of the service lift.
for x in (-1.63, 1.63):
    for y in (-1.21, 1.21):
        for dx, dy in [(0, 0.143), (0.143, 0)]:
            slab(
                "Alignment mark",
                (x - math.copysign(dx, x), y - math.copysign(dy, y), 0.0014),
                (0.052 + dx * 2, 0.052 + dy * 2, 0.0014),
                powder,
                0,
            )
target = architecture
