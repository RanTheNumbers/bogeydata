"""Stamp every script import with a version so browsers fetch new code after each deploy.

GitHub Pages lets browsers cache files for 10 minutes; a changed ?v= forces a fresh copy.
Run from the repo root before committing: python3 tools/stamp.py
"""
import hashlib
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
js = sorted((root / "js").glob("*.js"))
strip = re.compile(r'(\.js)\?v=[0-9a-f]+(")')
digest = hashlib.sha256()
for f in js:
    digest.update(strip.sub(r"\1\2", f.read_text()).encode())
version = digest.hexdigest()[:10]

for f in js + [root / "index.html"]:
    text = strip.sub(r"\1\2", f.read_text())
    text = re.sub(r'(from "\./[\w-]+\.js)(")', rf"\1?v={version}\2", text)
    text = re.sub(r'(src="js/app\.js)(")', rf"\1?v={version}\2", text)
    f.write_text(text)
print(version)
