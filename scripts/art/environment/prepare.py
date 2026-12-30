"""Rebind wheel assemblies and the sectional door before joining primitives.
Inputs are the unsimplified exchange copies produced by scripts/art/fidelity.
No edits to either original. All dimensions in metres.
"""

from pathlib import Path
import numpy as np, json, os, re, struct
from scipy.spatial import cKDTree
from copy import deepcopy

P, T = map(lambda x: Path(os.environ[x]), ("P", "T"))


def prepare(file):
    raw = bytearray((P / (file + ".glb")).read_bytes())
    n = struct.unpack_from("<I", raw, 12)[0]
    g = json.loads(raw[20 : 20 + n])
    payload = raw[20 + n :]

    def data(i):
        ac = g["accessors"][i]
        v = g["bufferViews"][ac["bufferView"]]
        return np.frombuffer(
            payload,
            "<f4",
            count=ac["count"] * 3,
            offset=8 + v.get("byteOffset", 0) + ac.get("byteOffset", 0),
        ).reshape(-1, 3)

    codes = {}
    for i, node in enumerate(g["nodes"]):
        obj = node["name"].split(".")[0]
        prefix = ""
        if file == "shell":
            if obj in [
                "Service annex",
                "Roof deck",
                "Ribbon window",
                "Mullion",
                "Sill",
                "Cladding overlap",
                "Downpipe",
                "Traffic post",
                "Reflector",
                "Apron",
            ]:
                g["scenes"][0]["nodes"].remove(i)
                continue
            if (
                obj
                in [
                    "Day lite",
                    "Door leaf",
                    "Joint rail",
                    "Rail cap",
                    "Seal",
                    "Stile",
                    "Pin",
                    "Hinge",
                    "Swage",
                ]
                and node.get("translation", [0] * 3)[2] < 2.36
            ):
                prefix = "gate/"
        if file == "coupe":
            if obj.startswith(
                ("Rotor wear", "Hub keeper", "Stem", "Valve", "Sidewall rib", "Shoulder")
            ) or re.fullmatch("GT3 (1|5|30|31|45|46|47|48|49|50|61|62|86|93)", obj):
                prefix = "spin/"
            if obj.startswith("Dust shield") or obj in ("GT3 88", "GT3 91", "GT3 92"):
                prefix = "hub/"
        for p in g["meshes"][node["mesh"]]["primitives"]:
            mi = p["material"]
            if prefix:
                if (prefix, mi) not in codes:
                    m = deepcopy(g["materials"][mi])
                    m["name"] = prefix + m["name"]
                    m["extras"] = {"mechanism": prefix}
                    m.setdefault("pbrMetallicRoughness", {})["roughnessFactor"] = m.get(
                        "pbrMetallicRoughness", {}
                    ).get("roughnessFactor", 1.0) * (
                        {"spin/": 0.999998, "hub/": 0.999995, "gate/": 0.99999}[prefix]
                    )
                    codes[prefix, mi] = len(g["materials"])
                    g["materials"].append(m)
                p["material"] = codes[prefix, mi]
            if file == "coupe" and obj == "GT3 19":
                pos = data(p["attributes"]["POSITION"])
                norm = data(p["attributes"]["NORMAL"])
                # Side glazing is untextured. Fit smooth unit normals spatially, respecting
                # disconnected panels and splits at sharp trim. Keep the actual glass surface.
                mask = (np.abs(pos[:, 2]) > 0.48) & (np.abs(norm[:, 2]) > 0.69)
                u = pos[mask]
                v = norm[mask].copy()
                dist, ids = cKDTree(u).query(u, k=22)
                wt = np.exp(-((dist / 0.072) ** 2)) * ((v[ids] * v[:, None]).sum(2) > 0.98)
                weights = wt / wt.sum(1, keepdims=True)
                for it in range(3):
                    mean = (weights[:, :, None] * v[ids]).sum(1)
                    mean /= np.linalg.norm(mean, axis=1, keepdims=True)
                    print(
                        it,
                        "side glass: samples, RMS angular residual (deg)",
                        len(v),
                        np.sqrt(np.mean(np.sum((v - mean) ** 2, axis=1))) * 57.296,
                    )
                    v = mean
                norm[mask] = v
    s = json.dumps(g, separators=(",", ":")).encode()
    s += b" " * (-len(s) % 4)
    print(file, codes)
    (T / (file + "-rig.glb")).write_bytes(
        struct.pack("<4sIII4s", b"glTF", 2, 20 + len(s) + len(payload), len(s), b"JSON")
        + s
        + payload
    )


for f in ["coupe", "shell"]:
    prepare(f)
