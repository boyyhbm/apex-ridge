"""Preserve the beta.6 verification entry point for the current Pages gallery."""

import subprocess
import sys
from pathlib import Path

checks = Path(__file__).resolve().parents[1] / "alpine"
target = Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
subprocess.check_call([sys.executable, checks / "live.py", sys.argv[1], target / "delivery.json"])
subprocess.check_call(
    [sys.executable, checks / "review.py", "https://boyyhbm.github.io/apex-ridge/living/", target]
)
