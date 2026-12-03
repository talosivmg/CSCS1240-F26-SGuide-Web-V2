"""Refresh the small visual assets used by the studio. Run from the repo root."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen, Request
import re
import xml.etree.ElementTree as ET

out = Path("docs/vendor/ui")
out.mkdir(parents=True, exist_ok=True)
def get(url):
    return urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"}), timeout=45).read()
icons = "panels-top-left panel-left book-open library search square-terminal workflow waypoints history graduation-cap menu x play file-text book-copy headphones scan-line code-xml chevron-right chevron-left external-link layers binary list-tree monitor corner-down-left notebook-pen list-video expand shrink pause skip-forward rotate-ccw link book-marked arrow-up-right chevrons-up-down circle-help".split()
base = "https://cdn.jsdelivr.net/npm/lucide-static@0.468.0/"
def symbol(name):
    root = ET.fromstring(get(base + "icons/" + name + ".svg"))
    for n in root.iter():
        n.tag = n.tag.split("}")[-1]
    return f'<symbol id="{name}" viewBox="0 0 24 24">' + "".join(ET.tostring(n, encoding="unicode") for n in root) + "</symbol>"
with ThreadPoolExecutor(8) as pool:
    svg = list(pool.map(symbol, icons))
(out / "icons.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg">' + "".join(svg) + "</svg>", encoding="utf-8")
(out / "Lucide-LICENSE").write_bytes(get(base + "LICENSE"))
for slug, family, query in [("bricolage", "bricolagegrotesque", "Bricolage+Grotesque:wght@400..800"), ("dm-sans", "dmsans", "DM+Sans:wght@400..750")]:
    css = get("https://fonts.googleapis.com/css2?family=" + query + "&display=swap").decode()
    url = re.findall(r"url\((https:[^)]+)\)", css)[-1]
    (out / (slug + ".woff2")).write_bytes(get(url))
    (out / (slug + "-OFL.txt")).write_bytes(get("https://raw.githubusercontent.com/google/fonts/main/ofl/" + family + "/OFL.txt"))
