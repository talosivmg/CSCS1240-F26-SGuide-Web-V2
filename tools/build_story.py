"""Prepare the two reviewed production gallery images.

Source checkout: .cache/source; tools: pdftoppm on PATH and Pillow.
The public gallery includes only the case-study cover and the evolution roadmap.
"""
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from PIL import Image, ImageOps


def webp(source, target, size):
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.thumbnail((size, size), Image.Resampling.LANCZOS)
        image.save(target, "WEBP", quality=90, method=6)


def main():
    root = Path(__file__).resolve().parents[1]
    sources = root / ".cache/source/documentation"
    gallery = root / "docs/media/story"
    gallery.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=root / ".cache") as temp:
        cover = Path(temp) / "cover"
        subprocess.run([
            "pdftoppm", "-f", "1", "-l", "1", "-scale-to", "1491", "-singlefile",
            "-png", str(sources / "AI_Study_Guide_Production_Case_Study.pdf"), str(cover),
        ], check=True)
        for key, source in [("case-study", cover.with_suffix(".png")),
                            ("evolution", sources / "AI Study Guide Evolution Roadmap.png")]:
            webp(source, gallery / (key + ".webp"), 1491)
            webp(source, gallery / (key + "-thumb.webp"), 480)


if __name__ == "__main__":
    main()

