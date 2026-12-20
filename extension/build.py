from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).parent
with ZipFile(root / 'SchematicTest.eext', 'w', ZIP_DEFLATED) as z:
    for source, target in [('entry.js','dist/index.js'),('review.html','iframe/review.html'),('extension.json','extension.json')]:
        z.writestr(target, (root / source).read_bytes())
with ZipFile(root / 'SchematicTest.eext') as z:
    assert z.testzip() is None

