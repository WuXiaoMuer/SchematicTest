"""Build the self-contained extension without bundling a third-party runtime."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parent


def source(name):
    return (root / name).read_text(encoding="utf-8")


# The EDA iframe loads its HTML from IndexedDB. Inline our own module for it.
html = source("review.html")
marker = 'import { locate, readReport } from "./locate.js";'
if html.count(marker) != 1:
    raise ValueError("Missing or duplicate review import")
contents = {
    "dist/index.js": source("entry.js"),
    "iframe/review.html": html.replace(marker, source("locate.js")),
    "extension.json": source("extension.json"),
}
output = root / "SchematicTest.eext"
with ZipFile(output, "w") as package:
    for name, content in contents.items():
        info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
        info.create_system = 3
        package.writestr(info, content.encode("utf-8"), compress_type=ZIP_DEFLATED)
with ZipFile(output) as package:
    if package.testzip() or any(package.read(k).decode() != v for k, v in contents.items()):
        raise ValueError("Extension integrity check failed")
print(output.name, output.stat().st_size, "bytes")
