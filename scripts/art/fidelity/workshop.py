"""The bay's west service spine feeds the hoist and the inspection station."""

target = architecture
# Box column, replaceable foot guard and overhead header.
x, y = -3.11, 1.07
slab("Spine", (x, y, 2.1), (0.34, 0.32, 4.2), wall, 0.016, uv=4)
slab("Kick plate", (x, y, 0.25), (0.35, 0.34, 0.50), rail, 0.012)
slab("Base flange", (x, y, 0.018), (0.436, 0.43, 0.036), steel)
for q in [-1, 1]:
    for s in [-1, 1]:
        turn(
            "Ground anchor",
            (x + 0.194 * q, y + 0.192 * s, 0.036),
            [(0.014, 0), (0.014, 0.019), (0, 0.019)],
            silver,
            N=6,
        )
    slab("Edge profile", (x + 0.158 * q, y - 0.158, 2.32), (0.03, 0.022, 3.56), silver)
slab("Drop", (x + 0.24, y - 0.053, 2.89), (0.06, 0.069, 2.41), powder)
slab("Air coupler", (x + 0.264, y - 0.05, 1.596), (0.15, 0.168, 0.226), blue, 0.027)
turn(
    "Reel housing",
    (x + 0.37, y - 0.054, 1.67),
    [
        (0.08, -0.099),
        (0.182, -0.046),
        (0.19, 0.012),
        (0.177, 0.037),
        (0.12, 0.046),
        (0.118, 0.06),
        (0, 0.06),
    ],
    blue,
    0,
)
ring("Reel bead", (x + 0.408, y - 0.054, 1.67), 0, 0.169, 0.004, steel)
rod(
    "Air line",
    [
        (x + 0.35, y - 0.19, 1.66),
        (x + 0.35, y - 0.223, 1.5),
        (x + 0.35, y - 0.223, 0.76),
        (x + 0.35, y - 0.25, 0.71),
        (x + 0.35, y - 0.296, 0.71),
        (x + 0.35, y - 0.32, 0.77),
        (x + 0.35, y - 0.32, 1.265),
    ],
    0.011,
    seal,
)
turn(
    "Quick fit",
    (x + 0.35, y - 0.32, 1.26),
    [(0.014, 0), (0.014, 0.061), (0.018, 0.062), (0.018, 0.084), (0.01, 0.085), (0.01, 0.112)],
    alu,
)
# Paired galvanized duct seams, hanging rod sets, service grille.
slab("Plenum", (-4.42, -1.72, 3.67), (0.66, 11.72, 0.47), silver, 0.016)
for j in range(10):
    h = 3.62 - j * 1.202
    slab("Standing seam", (-4.42, h, 3.67), (0.696, 0.038, 0.505), steel, 0.005)
    for k in (-1, 1):
        rod(
            "Drop rod",
            [(-4.796 if k < 0 else -4.044, h, 3.39), (-4.796 if k < 0 else -4.044, h, 4.2)],
            0.007,
            steel,
        )
    slab("Unistrut", (-4.42, h, 3.393), (0.838, 0.044, 0.036), rail)
    if j % 3 == 0:
        slab("Air outlet", (-4.079, h - 0.548, 3.67), (0.047, 0.814, 0.28), coal)
        for t in range(8):
            slab(
                "Fin",
                (-4.034, h - 0.548, 3.542 + 0.035 * t),
                (0.063, 0.8, 0.008),
                steel,
                0.002,
                rot=(0, -0.48, 0),
            )
for i in [-1, 1]:
    slab("Ladder web", (-3.59 + 0.14 * i, -1.73, 3.49), (0.018, 11.72, 0.088), steel)
for i in range(75):
    slab("Rung", (-3.59, 4.06 - 0.155 * i, 3.451), (0.313, 0.029, 0.019), silver, 0.002)
for i in range(6):
    rod(
        "Supply",
        [
            (-3.69 + i * 0.04, -7.59, 3.48),
            (-3.69 + i * 0.04, 3.04, 3.48),
            (-3.07 + i * 0.04, 3.51, 3.48),
            (-3.07 + i * 0.04, 4.2, 3.48),
        ],
        0.018,
        seal if i != 2 else accent,
    )
for z in [3.845, 3.945]:
    rod(
        "Header",
        [(3.92, 2.18, z), (3.92, 2.486, z), (3.78, 2.691, z), (-4.98, 2.691, z), (-5.3, 2.59, z)],
        0.0375,
        steel,
    )
    for xx in range(-4, 4):
        ring("Compression fitting", (xx, 2.691, z), 0, 0.039, 0.008, silver, 24)
for yy in [-4.6, -0.32, 1.7]:
    slab("LV case", (-5.12, yy, 1.32), (0.345, 1.24, 2.53), rail, 0.016)
    for sign in (-1, 1):
        o = yy + 0.305 * sign
        slab("LV panel", (-4.923, o, 1.32), (0.052, 0.605, 2.505), powder, 0.011)
        slab("Socket", (-4.89, yy + 0.075 * sign, 1.32), (0.035, 0.047, 0.242), rail)
        slab("Latch", (-4.867, yy + 0.075 * sign, 1.35), (0.015, 0.021, 0.146), silver)
        for a in range(8):
            slab("Louvers", (-4.884, o, 2.276 - 0.023 * a), (0.036, 0.4, 0.008), steel, 0.002)
        rod("Riser", [(-5.11, o, 2.575), (-5.11, o, 4.18)], 0.034, steel)
# Light box hung from the duct. Safety egress arrow.
green = mat("Exit", (0.012, 0.417, 0.193), 0.45, 0, 1.6)
for xx in [-4.691, -4.313]:
    rod("Suspension", [(xx, 0.75, 2.896), (xx, 0.75, 3.446)], 0.003, silver)
slab("Wayfinding", (-4.5, 0.75, 2.766), (0.49, 0.068, 0.269), powder, 0.013)
slab("Signal face", (-4.5, 0.712, 2.766), (0.467, 0.013, 0.248), green)
for i in [1, -1]:
    rod(
        "Chevrons",
        [(-4.42, 0.70, 2.766 + 0.065 * i), (-4.502, 0.70, 2.766), (-4.351, 0.70, 2.766)],
        0.013,
        white,
    )
slab("Exit door", (-4.608, 0.696, 2.766), (0.093, 0.012, 0.162), white)
# Wheeled engineering console, kick pedal, recessed drawers and handles.
target = equipment
x, y = -3.72, -0.763
for dx in [-0.373, 0.373]:
    for dy in [-0.22, 0.22]:
        u, v = x + dx, y + dy
        turn(
            "Castor",
            (u, v, 0.071),
            [
                (0.017, -0.024),
                (0.061, -0.024),
                (0.07, -0.018),
                (0.07, 0.018),
                (0.061, 0.024),
                (0.017, 0.024),
            ],
            seal,
            1,
        )
        turn(
            "Pin hub",
            (u, v, 0.071),
            [(0.001, -0.04), (0.022, -0.04), (0.022, 0.04), (0, 0.04)],
            alu,
            1,
        )
        for s in [-1, 1]:
            slab("Fork", (u, v + s * 0.03, 0.119), (0.054, 0.008, 0.12), steel)
slab("Folded shell", (x, y, 0.542), (0.957, 0.606, 0.757), rail, 0.025)
for i in range(6):
    z = 0.856 - i * 0.096
    slab("Drawer", (x, y - 0.308, z), (0.858, 0.031, 0.087), steel)
    slab("Drawer handle", (x, y - 0.335, z + 0.023), (0.843, 0.034, 0.023), silver)
slab("Tall drawer", (x, y - 0.308, 0.248), (0.858, 0.031, 0.146), steel)
slab("Grip", (x, y - 0.335, 0.298), (0.843, 0.034, 0.023), silver)
slab("Worktop", (x, y, 0.934), (1.016, 0.656, 0.049), powder, 0.012)
slab("Liner", (x, y, 0.96), (0.954, 0.61, 0.006), dark)
rod(
    "Pushbar",
    [
        (x + 0.461, y + q, 0.834) if abs(q) > 0.21 else (x + 0.561, y + q, 0.834)
        for q in [0.244, 0.209, -0.209, -0.244]
    ],
    0.017,
    silver,
)
for j in range(10):
    r = 0.011 + j * 0.00088
    turn(
        "Socket bit",
        (x - 0.26 + j * 0.046, y - 0.087, 0.963),
        [(r, 0), (r, 0.036), (r - 0.001, 0.041), (0.72 * r, 0.041), (0.72 * r, 0.024)],
        alu,
        N=12,
    )
