"""Stamp a content version onto every script and stylesheet URL in index.html.

GitHub Pages lets browsers cache files for about ten minutes, and they don't all
expire together. After a deploy a phone could run new HTML with old JavaScript
and hang on the loader. This script hashes styles.css and src/*.js and writes
that hash into index.html: the stylesheet link, the main script tag, and an
import map entry per module, so every import inside the modules (including the
dynamic one) resolves to the same version. Whatever index.html a browser has,
it loads one matching set of files.

Run before each commit that changes styles.css or src/:  python3 tools/stamp_version.py
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
THREE = "https://cdn.jsdelivr.net/npm/three@0.170.0/"


def main() -> None:
    modules = sorted((ROOT / "src").glob("*.js"))
    digest = hashlib.sha1()
    for f in [ROOT / "styles.css", *modules]:
        digest.update(f.name.encode())
        digest.update(f.read_bytes())
    v = digest.hexdigest()[:8]

    imports = {"three": THREE + "build/three.module.js", "three/addons/": THREE + "examples/jsm/"}
    imports |= {f"./src/{m.name}": f"./src/{m.name}?v={v}" for m in modules}
    importmap = json.dumps({"imports": imports}, indent=1)

    html = INDEX.read_text()
    html, n1 = re.subn(r'(<script type="importmap">\s*).*?(\s*</script>)', lambda m: m[1] + importmap + m[2], html, count=1, flags=re.S)
    html, n2 = re.subn(r'href="styles\.css(\?v=[0-9a-f]+)?"', f'href="styles.css?v={v}"', html)
    html, n3 = re.subn(r'src="src/main\.js(\?v=[0-9a-f]+)?"', f'src="src/main.js?v={v}"', html)
    if (n1, n2, n3) != (1, 1, 1):
        raise SystemExit(f"index.html did not match the expected tags (importmap={n1}, css={n2}, main={n3})")
    INDEX.write_text(html)
    print(f"stamped version {v} on styles.css and {len(modules)} modules")


if __name__ == "__main__":
    main()
