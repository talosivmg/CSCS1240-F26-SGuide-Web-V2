"""Restore the pinned, same-origin Python runtime used by the static studio."""
import base64
import hashlib
import io
from pathlib import Path
import tarfile
from urllib.request import urlopen

VERSION = "0.29.5"
TARBALL = f"https://registry.npmjs.org/pyodide/-/pyodide-{VERSION}.tgz"
SHA512 = "TkYrUv9m8QmfImADKRmpwZulL48E0uUaBSO+dvRQKyAJc0qh9gu7jn8btyHPh3NZm1r2IH2YrJhIr7Q2B9urAw=="
TARGET = Path(__file__).resolve().parents[1] / "docs/vendor/pyodide"
ASSETS = (
    "pyodide.mjs", "pyodide.asm.js", "pyodide.asm.wasm",
    "pyodide-lock.json", "python_stdlib.zip", "README.md",
)


def main():
    with urlopen(TARBALL, timeout=90) as response:
        archive = response.read()
    if base64.b64encode(hashlib.sha512(archive).digest()).decode() != SHA512:
        raise ValueError("The Pyodide distribution failed its integrity check.")
    TARGET.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as distribution:
        for name in ASSETS:
            member = distribution.extractfile(f"package/{name}")
            (TARGET / name).write_bytes(member.read())
    # Preserve upstream license notices alongside the redistributed binaries.
    for name, url in {
        "LICENSE-PYODIDE": f"https://raw.githubusercontent.com/pyodide/pyodide/{VERSION}/LICENSE",
        "LICENSE-PYTHON": "https://raw.githubusercontent.com/python/cpython/v3.13.2/LICENSE",
        "LICENSE-EMSCRIPTEN": "https://raw.githubusercontent.com/emscripten-core/emscripten/4.0.9/LICENSE",
    }.items():
        with urlopen(url, timeout=30) as response:
            (TARGET / name).write_bytes(response.read())
    print(f"Installed Pyodide {VERSION} in {TARGET}")


if __name__ == "__main__":
    main()

