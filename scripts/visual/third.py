"""Compare gameplay at matching poses. No cross-game pixel scoring."""

from pathlib import Path
import json
from hashlib import sha256
from PIL import Image
import numpy as np


def export(root, html, evaluate, data):
    dest = root / "evidence/phase3"
    old = root / "evidence/phase2"
    refs = json.loads((old / "references.json").read_text())
    scenes = {
        "showers": (
            "Въезд к Eau Rouge",
            "Читаются открытые боксы и корпус зеркала. Слишком равномерный свет на приборной панели, повтор окон, слабые отражения светильников.",
            "gtSpa",
            "counter",
        ),
        "endurance": (
            "Низкий свет",
            "Сужены блики водяной плёнки. У фар пока не хватает отражённого света, под контурами кузова слишком плотное пятно, мала глубина салона.",
            "gtSpa",
            "aerokit",
        ),
        "porsche": (
            "Передняя ось",
            "За спицами виден неподвижный суппорт. По краям арок заметны грани, сетка воздухозаборника плоская.",
            "gtBody",
            "aerokit",
        ),
        "driver": (
            "Из-за руля",
            "Весь циферблат секундомера теперь открыт. Перчаткам и кожаным поверхностям недостаёт фактуры, лес повторяется.",
            "gtDriver",
            "interior",
        ),
        "rain": (
            "Подъём в дождь",
            "На мокрой дороге ушло прямое солнце. На подъёме лучше видна траектория. Остаются повторяющиеся кроны и слишком ровный край насыпи.",
            "gtSpaClimb",
            "circuit",
        ),
    }
    scenes_data = {}
    metrics = {}
    for key, (title, note, gt, real) in scenes.items():
        before = (dest / "before" if key == "showers" else old / "current") / key
        stages = [before]
        if (dest / "beam" / (key + ".png")).exists():
            stages.append(dest / "beam" / key)
        stages.append(dest / "current" / key)
        labels = ["До"] + [path.parent.name for path in stages[1:]]
        labels = [{"beam": "8d07ee5", "current": "1.2.0"}.get(l, l) for l in labels]
        if (dest / "saturation" / (key + ".png")).exists():
            stages.append(dest / "saturation" / key)
            labels.append("1.2.1")
        frames = [json.loads(path.with_suffix(".json").read_text()) for path in stages]
        meta = frames[0]["meta"]
        for f in frames[1:]:
            assert f["scene"] == frames[0]["scene"]
            for name in (
                "eye",
                "quaternion",
                "fov",
                "model",
                "time",
                "traffic",
                "s",
                "x",
                "v",
                "gear",
                "camera",
                "buffer",
                "quality",
                "wet",
                "sunset",
                "plain",
            ):
                assert f["meta"][name] == meta[name], (key, name)
        paths = [s.with_suffix(".png") for s in stages]
        images = [
            np.array(Image.open(p).convert("RGB"), dtype=np.float64) / 255
            for p in paths
        ]
        metrics[key] = dict(
            stages=[
                dict(
                    file=str(p.relative_to(root)),
                    sha256=sha256(p.read_bytes()).hexdigest(),
                    drawCalls=f["samples"][-1]["calls"],
                    triangles=f["samples"][-1]["triangles"],
                )
                for p, f in zip(paths, frames)
            ],
            baselineToFinal=evaluate(images[0], images[-1]),
            stepwise=(
                [evaluate(a, b) for a, b in zip(images, images[1:])]
                if len(images) > 2
                else []
            ),
            references=[refs[gt], refs[real]],
            remaining=note,
        )
        scenes_data[key] = dict(
            title=title,
            note=note,
            gt=refs[gt],
            real=refs[real],
            frames=[data(p) for p in paths],
            labels=labels,
            meta=meta,
        )
    (dest / "comparison.json").write_text(
        json.dumps(metrics, ensure_ascii=False, indent=2) + "\n"
    )
    if html:
        source = Path(__file__).with_name("third.html").read_text()
        html.write_text(
            source.replace(
                "/*REGISTERED*/", json.dumps(scenes_data, ensure_ascii=False)
            )
        )
    print("Registered", len(metrics), "scenes")
