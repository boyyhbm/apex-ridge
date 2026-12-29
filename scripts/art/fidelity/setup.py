import runpy

st = runpy.run_path(str(Path(__file__).with_name("rig.py")))
st["preset"](b, sc, os.getenv("LIGHT", "day"))
first = sc.camera
for j, rec in enumerate(st["poses"], 1):
    cam = first if j == 1 else link(b.data.objects.new(rec[0], first.data.copy()), rig)
    cam.name = rec[0]
    st["place"](b, sc, cam, j)
st["place"](b, sc, first, 1)
(LAB / "cameras.json").write_text(json.dumps(st["poses"]))
