"""Small Windows kit. Only include tracked input formats, no credentials or dependencies."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import sys
root = Path(__file__).resolve().parents[2]
files = ['wrangler.jsonc', 'package.json', 'package-lock.json', 'ONLINE.md', 'Deploy-Grid.cmd',
         'scripts/delivery/verify-grid.mjs', 'scripts/validation/grid.mjs',
         'scripts/validation/grid-lap.mjs', 'scripts/validation/grid-driver.mjs', 'scripts/validation/capacity.mjs']
files.extend('src/' + s + '.js' for s in
             'contacts spa layouts pit condition sector-map ride spa-data models dynamics race tyre line'.split())
for pattern in ('licenses/*.txt', 'server/*.js', 'src/content/*.js', 'src/content/*/*.json'):
    files.extend(p.relative_to(root).as_posix() for p in sorted(root.glob(pattern)))
with ZipFile(sys.argv[1], 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for name in files:
        data = (root / name).read_bytes()
        if name.endswith('.cmd'):
            data = data.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
        entry = ZipInfo('apex-grid/' + name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
