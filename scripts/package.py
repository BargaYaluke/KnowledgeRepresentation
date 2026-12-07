"""Build the coursework submission from the current project sources."""
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
TYPES = {
    "src": {".pl", ".pddl", ".py"},
    "web": {".html", ".css", ".js", ".webp", ".svg", ".woff2", ".txt"},
    "tests": {".py", ".pl", ".cjs", ".json"},
    "scripts": {".py", ".pl", ".ps1"},
    "docs": {".md", ".png"},
}


def inputs():
    yield ROOT / "README.md"
    yield ROOT / "start.ps1"
    for directory, extensions in TYPES.items():
        for path in (ROOT / directory).rglob("*"):
            if (path.is_file() and path.suffix in extensions
                    and not any(p.startswith(".") or p == "__pycache__"
                                for p in path.relative_to(ROOT).parts)):
                yield path


def main():
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    target = dist / "Abyss-Archive.zip"
    with NamedTemporaryFile(dir=dist, suffix=".tmp", delete=False) as handle:
        temp = Path(handle.name)
    try:
        with ZipFile(temp, "w") as archive:
            for path in sorted(inputs()):
                rel = path.relative_to(ROOT).as_posix()
                info = ZipInfo(rel)  # Fixed timestamp keeps repeated builds identical.
                info.compress_type = ZIP_DEFLATED
                archive.writestr(info, path.read_bytes())
        with ZipFile(temp) as check:
            if check.testzip() is not None:
                raise ValueError("Archive verification failed")
            count = len(check.namelist())
        temp.replace(target)
        print(f"{target} ({count} files)")
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
