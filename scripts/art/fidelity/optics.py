"""Profiled light guides, mechanical fasteners, surface continuity."""

target = vehicle
reflector = mat("Vacuum aluminium", (0.811, 0.827, 0.854), 0.092, 0.98)
crystal = mat("Dichroic", (0.11, 0.161, 0.238), 0.052, 0.955)
for sign in (-1, 1):
    for x, y, z, r in [(-1.751, 0.630, 0.6216, 0.0282), (-1.616, 0.637, 0.7193, 0.0356)]:
        c = x, sign * y, z
        turn(
            "Polished retainer",
            c,
            [
                (r * a, r * d)
                for a, d in [
                    (1.025, 0.08),
                    (1.026, -0.074),
                    (0.99, -0.124),
                    (0.92, -0.127),
                    (0.86, -0.071),
                    (0.828, -0.007),
                    (0.807, 0.025),
                ]
            ],
            reflector,
            0,
            96,
        )
        turn(
            "Asphere",
            c,
            [
                (0.842 * r * cos(t * pi / 40), -0.304 * r * sin(t * pi / 40) - 0.012 * r)
                for t in range(21)
            ],
            crystal,
            0,
            96,
        )
        for t in (0.797, 0.761, 0.725):
            ring("Fresnel return", (x - r * 0.144, sign * y, z), 0, r * t, 0.00039, alu, 64)
        for k in range(14):
            a = 2 * pi * k / 14
            rod(
                "Locator",
                [(x - r * 0.13, sign * y + r * h * cos(a), z + r * h * sin(a)) for h in (0.93, 1)],
                0.00052,
                rail,
                False,
                1,
            )
    for x in (-1.1987, 1.2105):
        edge = 0.875 * sign
        for k in range(5):
            a = k * 2 * pi / 5 + 0.9
            turn(
                "Hub keeper",
                (x + 0.033 * cos(a), edge, 0.353 + 0.033 * sin(a)),
                [(0.004, 0), (0.004, 0.002 * sign), (0.002, 0.003 * sign), (0.002, 0.001 * sign)],
                steel,
                1,
                6,
            )
        for radius in (0.142, 0.186, 0.193):
            ring("Rotor wear", (x, sign * 0.8451, 0.353), 1, radius, 0.00034, steel, 128)
        # Valve at the inboard edge of the bead seat.
        turn(
            "Stem",
            (x + 0.214, sign * 0.855, 0.473),
            [
                (0.006, 0),
                (0.006, sign * 0.028),
                (0.004, sign * 0.03),
                (0.004, sign * 0.052),
                (0, sign * 0.052),
            ],
            seal,
            1,
            24,
        )
        ring("Valve collar", (x + 0.214, sign * 0.89, 0.473), 1, 0.004, 0.001, alu, 24)
# Trace only the open perimeter of the supplied lens, preserving its actual asymmetric silhouette.
cover = b.data.objects["GT3 21"]
bm = bmesh.new()
bm.from_mesh(cover.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0001)
for e in bm.edges:
    if e.is_boundary:
        rod("Lens seal", [v.co for v in e.verts], 0.0023, seal, False, 1)
bm.free()
for o in [cover, b.data.objects["GT3 19"]]:
    mod = o.modifiers.new("Optic continuity", "SUBSURF")
    mod.boundary_smooth = "PRESERVE_CORNERS"
    mod.levels = mod.render_levels = 2
    for p in o.data.polygons:
        p.use_smooth = True
