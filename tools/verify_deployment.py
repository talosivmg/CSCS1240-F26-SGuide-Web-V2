"""Compare every published site file with the Git object from a given revision."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import Request, urlopen

parser = argparse.ArgumentParser()
parser.add_argument("site")
parser.add_argument("--commit", default="HEAD")
parser.add_argument("--report", type=Path, required=True)
args = parser.parse_args()
revision = subprocess.check_output(["git", "rev-parse", args.commit], text=True).strip()
tree = subprocess.check_output(["git", "ls-tree", "-rz", revision, "docs"]).decode("utf-8")
files = []
for line in tree.rstrip("\0").split("\0"):
    meta, path = line.split("\t", 1)
    sha = meta.split()[-1]
    path = path.removeprefix("docs/")
    if path != ".nojekyll":
        files.append((sha, path))

def verify(record):
    sha, path = record
    url = args.site.rstrip("/") + "/" + quote(path) + "?verify=" + revision[:12]
    try:
        with urlopen(Request(url, headers={"User-Agent": "Python-Learning-Studio-release-QA"}), timeout=60) as res:
            body = res.read()
            digest = hashlib.sha1(b"blob " + str(len(body)).encode() + b"\0" + body).hexdigest()
            return {"path":path, "match": sha == digest, "bytes":len(body), "status":res.status,
                    "contentType":res.headers.get_content_type(), "cacheControl":res.headers.get("cache-control")}
    except Exception as exc:
        return {"path":path, "match":False, "error":str(exc)}

with ThreadPoolExecutor(6) as pool:
    checked = list(pool.map(verify, files))
failed = [r for r in checked if not r["match"]]
samples = [r for r in checked if r["path"] in ("index.html", "app.js", "vendor/pdfjs/pdf.min.mjs",
           "vendor/pyodide/pyodide.asm.wasm", "data/search.json","originals/s25-comprehensive.pdf")]
report = {"checkedUTC":datetime.now(timezone.utc).isoformat(), "site":args.site, "commit":revision,
          "filesCompared":len(checked), "bytesCompared":sum(x.get("bytes",0) for x in checked),
          "omittedControlFile":".nojekyll", "failures":failed, "responseSamples":samples}
args.report.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
print(f"{len(checked)} public assets checked against {revision}; {len(failed)} differences.")
raise SystemExit(bool(failed))
