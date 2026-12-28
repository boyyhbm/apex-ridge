from pathlib import Path
from PIL import Image, ImageFilter
import sys

a, b = Image.frombytes("LA", (224, 224), Path(sys.argv[1]).read_bytes()).split()
Image.merge("RGB", (a, b, b)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).filter(
    ImageFilter.GaussianBlur(0.82)
).save("living/media/bounce.png")
