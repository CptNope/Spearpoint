"""Pack the itch.io version: dist/spearpoint-itch.zip.

    python3 tools/build_itch.py [path/to/three.module.min.js]

The game runs from its source files, so this only leaves out what players don't need (docs, tests, tools) and puts
three.js (its minified copy) inside the zip, so the game doesn't depend on another site. Without a path, three.js is downloaded.
"""
import os, re, sys, urllib.request, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'dist', 'spearpoint-itch.zip')
read = lambda p: open(os.path.join(ROOT, p), 'rb').read()
page = lambda p: re.sub(r'https://cdn\.jsdelivr\.net/npm/three@[\d.]+/build/three\.module\.js', './vendor/three.module.js', read(p).decode())
url = re.search(r'https://cdn\.jsdelivr\.net/npm/three@[\d.]+/build/three\.module\.js', read('index.html').decode())[0]
three = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen(url.replace('.module.js', '.module.min.js')).read()
version = re.search(r'three@([\d.]+)', url)[1].split('.')[1]
assert re.search(rb'''["']%s["']''' % version.encode(), three), f'that three.js is not revision {version}'

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in ('index.html', 'editor.html'): z.writestr(p, page(p))
    z.writestr('vendor/three.module.js', three); z.writestr('LICENSE', read('LICENSE'))
    for top in ('src', 'css', 'assets'):
        for d, _, files in os.walk(os.path.join(ROOT, top)):
            for f in sorted(files):
                p = os.path.relpath(os.path.join(d, f), ROOT)
                if f != 'share.jpg': z.write(os.path.join(ROOT, p), p)
print(f'wrote dist/spearpoint-itch.zip, {os.path.getsize(OUT) / 1e6:.1f} MB, {len(zipfile.ZipFile(OUT).namelist())} files')
