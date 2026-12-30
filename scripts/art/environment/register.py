"""Sparse landmark alignment audit. No warping or changing the rendered images."""

import os, sys, json
from pathlib import Path
import cv2 as cv
import numpy as np

cv.setNumThreads(1)
fs = Path(os.environ["OUT"]) / "views"
det = cv.SIFT_create(nfeatures=1700, contrastThreshold=0.015)


def features(p):
    m = cv.imread(str(p), cv.IMREAD_GRAYSCALE)
    return det.detectAndCompute(cv.resize(m, (960, 540), interpolation=cv.INTER_AREA), None)


def compare(a, b):
    x, d = features(a)
    y, e = features(b)
    if d is None or e is None or len(e) < 2:
        return {}
    pairs = [
        (x[k.queryIdx].pt, y[k.trainIdx].pt)
        for k, l in cv.BFMatcher().knnMatch(d, e, k=2)
        if k.distance < 0.76 * l.distance
    ]
    if len(pairs) < 6:
        return {}
    a, b = np.array(pairs, dtype=np.float32).transpose(1, 0, 2).copy()
    t, inliers = cv.estimateAffinePartial2D(a, b, ransacReprojThreshold=2.0)
    if t is None or inliers.sum() < 6:
        return {}
    r = inliers.ravel() > 0
    return dict(
        landmarks=int(inliers.sum()),
        medianPixelOffset=round(float(2 * np.median(np.linalg.norm((a - b)[r], axis=1))), 2),
        scale=round(float(np.linalg.norm(t[0, :2])), 4),
    )


if __name__ == "__main__":
    results = {}
    for k in sys.argv[1:] or ["br", "rt"]:
        for n in range(1, 17):
            a, b = [fs / f"{x}{n:02}.png" for x in k]
            if not (a.exists() and b.exists()):
                continue
            info = compare(a, b)
            results[k + str(n)] = info
            print(k, n, *info.values(), flush=True)
    (Path(os.environ["T"]) / "landmarks.json").write_text(json.dumps(results, indent=2))
