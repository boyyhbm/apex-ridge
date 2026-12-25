"""Measure registered game frames. Reference photographs never enter image metrics."""

import argparse, base64, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

here = Path(__file__).resolve().parent
ap = argparse.ArgumentParser()
ap.add_argument("--root", type=Path, default=here.parents[1])
ap.add_argument("--html", type=Path)
ap.add_argument("--lpips", action="store_true")
ap.add_argument("--sector", action="store_true")
ap.add_argument("--third", action="store_true")
ap.add_argument(
    "--pack-sector",
    type=Path,
    help="Reuse stored measurements with verified PNG hashes",
)
args = ap.parse_args()
out = args.root
e = out / "evidence"
stages = ["before", "after", "seams", "final", "woodland"]


def read(p):
    return json.loads(p.read_text())


def store(p, d):
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def data(p):
    return "data:image/png;base64," + base64.b64encode(p.read_bytes()).decode("ascii")


if args.pack_sector:
    from sector_report import package

    package(out, args.pack_sector, data)
    raise SystemExit(0)

if args.lpips:
    import torch, lpips

    torch.set_num_threads(1)
    model = lpips.LPIPS(net="squeeze", verbose=False).eval()

    def tensor(x):
        return (
            torch.from_numpy(x.astype(np.float32)).permute(2, 0, 1).unsqueeze(0) * 2 - 1
        )


def evaluate(a, b):
    def blur(x):
        return gaussian_filter(x, sigma=1.5, radius=5, mode="reflect")

    y, z = (x @ np.array([0.2126, 0.7152, 0.0722]) for x in [a, b])
    u, v = blur(y), blur(z)
    c, d = 0.01**2, 0.03**2
    ssim = (
        (2 * u * v + c)
        * (2 * (blur(y * z) - u * v) + d)
        / ((u * u + v * v + c) * (blur(y * y) + blur(z * z) - u * u - v * v + d))
    )
    result = dict(
        ssim=float(ssim[5:-5, 5:-5].mean()),
        mae=float(np.abs(a - b).mean()),
        lpips=None,
        white=float(np.mean(z > 0.985)),
        black=float(np.mean(z < 0.015)),
    )
    if args.lpips:
        with torch.inference_mode():
            result["lpips"] = float(model(tensor(a), tensor(b)).item())
    return result


if args.third:
    from third import export

    export(out, args.html, evaluate, data)
    raise SystemExit(0)

if args.sector:
    from sector_report import export

    export(out, args.html, evaluate, data)
    raise SystemExit(0)

refs = read(e / "references.json")
env = {k: read(e / k / "environment.json") for k in stages}
samples = {k: [] for k in stages}
summary = {}
rows = []

for scene in read(here / "scenes.json"):
    key = scene["id"]
    record = [read(e / k / (key + ".json")) for k in stages]
    files = [e / k / (key + ".png") for k in stages]
    for k, r in zip(stages, record):
        if (
            r["scene"] != scene
            or env[k]["config"] != env["before"]["config"]
            or env[k]["viewport"] != env["before"]["viewport"]
        ):
            raise ValueError(f"Incompatible scene parameters {k}/{key}")
        for field in [
            "quality",
            "buffer",
            "time",
            "model",
            "wet",
            "sunset",
            "s",
            "x",
            "v",
            "gear",
            "shadows",
            "hdr",
        ]:
            if record[0]["meta"][field] != r["meta"][field]:
                raise ValueError(f"Mismatched {field} in {k}/{key}")
        samples[k].extend(s for s in r["samples"] if s["i"] >= 0)
    images = [
        np.asarray(Image.open(p).convert("RGB"), dtype=np.float64) / 255 for p in files
    ]
    result = summary[key] = dict(
        first=evaluate(images[0], images[1]),
        current=evaluate(images[0], images[-1]),
        iteration=evaluate(images[1], images[-1]),
        shell=evaluate(images[2], images[-1]),
        canopy=evaluate(images[3], images[-1]),
    )
    row = dict(
        id=key,
        **refs[key],
        meta=record[-1]["meta"],
        metrics=result,
        stats=[r["samples"][-1] for r in record],
    )
    if args.html:
        row["images"] = [data(p) for p in files]
    rows.append(row)
store(e / "visual.json", summary)


def fmt(x):
    return f"{x:.3f}" if x is not None else "—"


text = [
    "# Проверка игровых кадров Spa",
    "",
    "В каждой строке пять PNG из Chromium без интерфейса и две внешние ссылки. Источники для ручной проверки взяты из галерей [PlayStation](https://www.playstation.com/en-us/games/gran-turismo-7/) и [Circuit de Spa-Francorchamps](https://www.spa-francorchamps.be/en/). На них другие условия, машины или участки. Они не входят в игру или в расчёт метрик.",
    "",
    "Параметры заезда, выбранная камера, скорость и погода заданы в [scenes.json](scripts/visual/scenes.json). Все пять запусков используют одну машину игрока без повреждений. Положение камеры задано относительно машины или точки телеобъектива. Координаты в мире изменились вслед за высотами, местами поменялся и угол обзора. Метрики показывают размер изменения изображения, включая сдвиг проекции. Они не оценивают реализм.",
    "",
    "SSIM рассчитан по яркости Rec.709 в пространстве кодовых значений PNG с гауссовым окном 11×11 и σ 1,5. LPIPS использует SqueezeNet v0.1 на RGB в диапазоне от −1 до 1. В таблице приведены различия между исходной версией и 065c755. Исправление нормалей d79589d проверено отдельно на крупном плане 1080p ниже. [Все пять сравнений, MAE и доля крайних тонов](evidence/visual.json).",
    "",
    "| Сцена | Исходная | Итерация | До правки стыков | До правки леса | Текущая | Референсы | SSIM | LPIPS |",
    "|---|---|---|---|---|---|---|---:|---:|",
]
for row in rows:
    key = row["id"]
    m = row["metrics"]["current"]
    pictures = " | ".join(
        f"[{env[k]['revision'][:7]}](evidence/{k}/{key}.png)" for k in stages
    )
    text.append(
        f"| [{row['title']}](evidence/woodland/{key}.json) | {pictures} | [GT7]({row['gt']}) · [Spa]({row['real']}) | {fmt(m['ssim'])} | {fmt(m['lpips'])} |"
    )
text += [
    "",
    "## Цена детализации леса и рельефа",
    "",
    "Разница между 28371ee и 065c755. В двух версиях совпадают матрицы камер, режимы, погода и параметры движения. Изменения числа вызовов и треугольников учитывают все проходы, включая отражения. Их нельзя использовать для прямой оценки затрат времени на GPU.",
    "",
    "| Сцена | Изменение вызовов | Изменение треугольников | SSIM | LPIPS |",
    "|---|---:|---:|---:|---:|",
]
for row in rows:
    a, b = row["stats"][-2:]
    key = row["id"]
    previous = read(e / "final" / (key + ".json"))["meta"]
    for field in (
        "eye",
        "quaternion",
        "fov",
        "near",
        "far",
        "sunDirection",
        "traffic",
        "damage",
    ):
        if previous[field] != row["meta"][field]:
            raise ValueError(f"Different {field} for {key}")
    m = row["metrics"]["canopy"]
    text.append(
        f"| {row['title']} | {b['calls']-a['calls']:+d} | {b['triangles']-a['triangles']:+d} | {fmt(m['ssim'])} | {fmt(m['lpips'])} |"
    )
text += [
    "",
    "Воспроизведение описано в [ENGINE_ARCHITECTURE.md](ENGINE_ARCHITECTURE.md). Ручная оценка и дефекты разбиты [по категориям](VISUAL_GAP_ANALYSIS.md). Для вывода о мерцании нужны серии движущихся кадров, для независимой приёмки нужны наблюдатели и аппаратный рендер.",
]
hd = []
for row in rows:
    key = row["id"]
    png = e / "hd" / (key + ".png")
    if not png.exists():
        continue
    rec = read(png.with_suffix(".json"))
    condition = rec["meta"]
    hd_env = read(e / "hd/environment.json")
    assert hd_env["revision"] == env["woodland"]["revision"] and condition[
        "buffer"
    ] == [1920, 1080]
    assert (
        condition["quality"] == 2
        and rec["scene"] == read(e / "woodland" / (key + ".json"))["scene"]
    )
    with Image.open(png) as picture:
        assert picture.size == (1920, 1080)
    hd.append((key, row["title"], rec["samples"][-1]))
    if args.html:
        row["hd"] = data(png)
joints = e / "hd-joints" / "close.png"
if joints.exists():
    row = next(row for row in rows if row["id"] == "close")
    comparison = read(joints.with_suffix(".json"))
    original = read(e / "hd/close.json")
    assert original["meta"] == comparison["meta"]
    with Image.open(joints) as shot:
        assert shot.size == (1920, 1080)
    if args.html:
        row["original"] = row["hd"]
        row["hd"] = data(joints)
    text += [
        "",
        "## Контроль зазоров 911 на крупном плане",
        "",
        "Увеличение разрешения активировало углубления в геометрии, отсутствующие в основной серии. [До исправления](evidence/hd/close.png) видны зубчатые швы на двери и капоте. [Повторная съёмка d79589d](evidence/hd-joints/close.png) при тех же параметрах камеры, машины и света после правки шага нормалей. [Параметры кадра](evidence/hd-joints/close.json) и [проверка выбора геометрии](evidence/panel-lod.json).",
    ]
if hd:
    text += [
        "",
        "## Дополнительные кадры 1920 × 1080",
        "",
        "Дополнительные снимки 065c755 в WebGL 2 при нативном размере буфера, Ultra, Chromium SwiftShader. По одному прогревочному и одному записанному кадру. Сравнение SSIM и LPIPS выше использует только основную серию 640 × 360.",
        "",
    ]
    for key, title, sample in hd:
        text.append(
            f"- [{title}](evidence/hd/{key}.png) · [параметры](evidence/hd/{key}.json) · {sample['calls']} вызовов · {sample['triangles']} треугольников"
        )
(out / "VISUAL_REGRESSION_REPORT.md").write_text("\n".join(text) + "\n")
metrics = [
    "submitMs",
    "mainThreadMs",
    "gpuMs",
    "syncMs",
    "calls",
    "triangles",
    "heap",
    "geometries",
    "textures",
]
stats = {}
for k in stages:
    stats[k] = {}
    for field in metrics:
        values = [s[field] for s in samples[k] if s.get(field) is not None]
        if not values:
            continue
        stats[k][field] = dict(
            n=len(values),
            percentiles=np.percentile(values, [50, 95, 99]).tolist(),
            maximum=max(values),
        )
store(e / "percentiles.json", stats)
table = [
    "# Производительность Spa",
    "",
    f"Chromium {env['woodland']['browser']} · Three r{env['woodland']['three']} · {env['woodland']['gpu']} · консольный запуск без физического GPU. Сравнение ниже диагностическое. Цель RTX 4070, 1920×1080, Ultra, 60 FPS не проверена.",
    "",
    "В каждой версии 12 разных сцен, один прогревочный и один записанный кадр для каждой. Распределение описывает набор сцен. Это слишком короткая серия для оценки хвостов задержек в гонке. Некоторые фоновые проверки конкурировали за два CPU. Изменения времени нельзя уверенно приписывать конкретному исправлению.",
    "",
    "В ячейках указаны p50 / p95 / p99. Время дано в миллисекундах, JS heap в МиБ. [Машиночитаемые результаты](evidence/percentiles.json).",
    "",
    "| Показатель | "
    + " | ".join(
        f"[{env[k]['revision'][:7]}](evidence/{k}/environment.json)" for k in stages
    )
    + " |",
    "|---|---:|---:|---:|---:|---:|",
]
for field in metrics:

    def entry(k):
        if field not in stats[k]:
            return "—"
        nums = stats[k][field]["percentiles"]
        return " / ".join(
            (
                f"{n/1048576:.1f}"
                if field == "heap"
                else f"{n:.2f}" if field.endswith("Ms") else str(round(n))
            )
            for n in nums
        )

    table.append("| " + field + " | " + " | ".join(entry(k) for k in stages) + " |")
table += [
    "",
    "Время submitMs замерено вокруг вызова draw и включает ожидание драйвера. mainThreadMs получено по разнице CDP ThreadTime вокруг замера с учётом накладных расходов. В исходной серии этого счётчика не было. Таймер EXT_disjoint_timer_query_webgl2 измеряет выполнение команд SwiftShader. syncMs включает принудительное чтение пикселя. JS heap не охватывает видеопамять. Счётчики вызовов и треугольников суммируют все проходы, включая отражения, зеркала и тени.",
    "",
    "| Сцена · Ultra 640×360 | Вызовы | Треугольники | CPU потока | Таймер GL | С чтением | Кадр/с с чтением |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
for row in rows:
    s = row["stats"][-1]
    table.append(
        f"| [{row['title']}](evidence/woodland/{row['id']}.json) | {s['calls']} | {s['triangles']} | {fmt(s.get('mainThreadMs'))} | {fmt(s['gpuMs'])} | {fmt(s['syncMs'])} | {1000/s['syncMs']:.3f} |"
    )
table += [
    "",
    "Частное 1000 / syncMs показывает пропускную способность последовательного теста. Для обычного FPS нужен прогон через requestAnimationFrame без ежекадровой синхронизации. См. [план проверки](NEXT_ACTIONS.md).",
    "",
    "Проверка динамики на прямой для 911 дала 2,98 с до 100 км/ч и тормозной путь со 100 км/ч 29,69 м на сухом и 35,41 м на мокром покрытии. [Исходная](evidence/physics-before.txt) и [повторная](evidence/physics-after.txt) серии совпали. Это параметры симуляции. Для валидации нужны замеры реальной машины.",
]
table += [
    "",
    "## Физика круга и воспроизводимость",
    "",
    "Сценарий [simulation.mjs](scripts/visual/simulation.mjs) использует одинаковый закон руления и торможения с частотой 120 Гц. Частота выборки отображаемой позы задаётся независимо. Для каждой версии сравниваются координаты, скорость, ориентация и вращение колёс в каждую целую секунду. Контрольные значения программного водителя не характеризуют мастерство человека или реальную телеметрию GT.",
    "",
    "| Серия | Путь, м | Перепад, м | Подъём 1000–1040 м, м | Время круга, с | Пик суммы нагрузок 800–1280 м, Н | Совпавшие точки при 30, 60 и 144 Гц |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
for label in ["before", "final", "woodland"]:
    f = e / ("lap-" + label + ".json")
    if f.exists():
        d = read(f)
        t = d["results"][0]
        table.append(
            f"| [{d['revision'][:7]}](evidence/{f.name}) | {d['travel']:.3f} | {d['height']:.3f} | {d['sectionRise']:.3f} | {t['lapSeconds']:.3f} | {t['peakLoadN']:.0f} | {d['statesComparedPerRun']} |"
        )
table += [
    "",
    "## Отдельные прогоны",
    "",
    "На [статичном кадре Reference](evidence/reference/still.png) включён режим чистого изображения. [Метаинформация](evidence/reference/still.json) фиксирует буфер 1344×756 при окне 800×450, карту тени 4096² и четыре WebP высокого разрешения. Это проверка загрузки и прохождения графа. Синхронный программный кадр занимал десятки секунд. Отдельный снимок Reference предшествует работе над рельефом и ветвями.",
    "",
    "Имеются отдельные проверки [портретного кокпита](evidence/mobile/cockpit.json) при 390×844 и [последовательности движения](evidence/drive/speed.json) при 480×270. Они получены до изменения порога детализации стыков. [Проверка меню и камер](evidence/ui/smoke.txt) пройдена по локальному HTTP на HTML-экспорте одной из промежуточных версий.",
]
if (e / "live/day.json").exists():
    speed = read(e / "live/day.json")
    ticks = speed["p50_p95_p99"]["intervalMs"]
    table += [
        "",
        f"В сборке 28371ee выполнена короткая [непрерывная серия](evidence/live/day.json) через requestAnimationFrame в Low, окно 480×270, программный Chromium. После двух прогревочных кадров записано восемь интервалов. Средняя частота вызовов {speed['fps']:.2f} Гц. p50 / p95 / p99 составляют {ticks[0]:.1f} / {ticks[1]:.1f} / {ticks[2]:.1f} мс. Среднее по восьми кадрам зависит от очереди драйвера и не даёт устойчивой оценки скорости.",
    ]
if (e / "paced/eau-rouge.json").exists():
    paced = read(e / "paced/eau-rouge.json")
    limits = paced["simulation"]
    times = paced["p50_p95_p99"]["intervalMs"]
    table += [
        "",
        "## Проверка с реальным интервалом кадров",
        "",
        "В [заезде на Eau Rouge](evidence/paced/eau-rouge.json) в 065c755 используется программный рендерер, Low, 480×270. Автоматический водитель пересчитывает управляющие воздействия на каждом шаге симуляции. Тест использует интервалы между метками requestAnimationFrame в отличие от предыдущей короткой серии, в которой секундомер запускался после опроса очереди таймеров.",
        "",
        f"При двух прогревочных и восьми измеренных кадрах средняя частота вызовов в измеряемом окне составила {paced['fps']:.2f} Гц. Интервалы p50 / p95 / p99 равны {times[0]:.1f} / {times[1]:.1f} / {times[2]:.1f} мс. С учётом прогрева до последнего вызова отрисовки выполнено {limits['ticks']} шагов физики. Ограничитель 120 мс на один вызов отбросил {limits['clampedSeconds']:.3f} с. Поле wallMs включает ожидание вызова после последней отрисовки и исключает прогрев, поэтому границы этих двух интервалов различаются. Это функциональный тест регистратора, который выполнялся одновременно со съёмкой другой серии на CPU.",
    ]
(out / "PERFORMANCE_BENCHMARKS.md").write_text("\n".join(table) + "\n")
if args.html:
    page = (
        (here / "compare.html")
        .read_text()
        .replace("/*DATA*/", json.dumps(rows, ensure_ascii=False))
        .replace("/*REVS*/", json.dumps([env[k]["revision"][:7] for k in stages]))
    )
    args.html.write_text(page)
