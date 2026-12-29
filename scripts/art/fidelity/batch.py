"""One resident Cycles scene, snapshots from the same film gates as the client."""

import os, sys, runpy, subprocess, shutil
import bpy as b
from pathlib import Path

src = Path(__file__).parent
D = Path(sys.argv[-1]).resolve()
out = D / "lab" / "views"
out.mkdir(parents=True, exist_ok=True)
sc = b.context.scene
sc.render.use_persistent_data = True
st = runpy.run_path(str(src / "rig.py"))
vl = sc.view_layers[0]
for item in os.getenv("VIEWS", "2 1 3 4 5 6 7 8 9 10 11 12 cloud evening studio passes").split():
    diag = item == "passes"
    mode = "day" if item.isdigit() or diag else item
    n = int(item) if item.isdigit() else 1
    dest = "b" + str(n).zfill(2) if item.isdigit() else "b-" + item
    st["preset"](b, sc, mode)
    st["place"](b, sc, b.data.objects[st["poses"][n - 1][0]], n)
    w, s = {1: (1920, 8), 2: (1440, 6)}.get(n, (832, 4)) if item.isdigit() else (640, 3)
    if diag:
        for p in (
            "diffuse_direct",
            "diffuse_indirect",
            "glossy_direct",
            "glossy_indirect",
            "glossy_color",
            "normal",
            "ambient_occlusion",
            "diffuse_color",
        ):
            setattr(vl, "use_pass_" + p, True)
        aov = vl.aovs.add()
        aov.type = "VALUE"
        aov.name = "Rough"
        for mat in b.data.materials:
            nt = mat.node_tree
            if not mat.use_nodes or not nt:
                continue
            p = next((x for x in nt.nodes if x.type == "BSDF_PRINCIPLED"), None)
            if not p:
                continue
            a = nt.nodes.new("ShaderNodeOutputAOV")
            a.aov_name = "Rough"
            r = p.inputs["Roughness"]
            if r.links:
                nt.links.new(r.links[0].from_socket, a.inputs["Value"])
            else:
                a.inputs["Value"].default_value = r.default_value
    os.environ.update(
        VIEW=str(n),
        SHOT=dest,
        WIDTH=os.getenv("BATCH_WIDTH", str(w)),
        SPP=os.getenv("BATCH_SPP", str(s)),
        EV=str(sc.view_settings.exposure),
    )
    exec(compile((src / "expose.py").read_text(), str(src / "expose.py"), "exec"))
    subprocess.run(["bash", str(src / "finish.sh")], check=True)
    shutil.copyfile(D / (dest + ".png"), out / (dest + ".png"))
    print("Saved", dest, flush=True)
