"""Local preview server with caching turned off, so edited modules always reload.

Run:  python3 tools/serve.py [port]   then open http://127.0.0.1:8000
"""

from __future__ import annotations

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(NoCache, directory=str(ROOT)))
    print(f"Serving {ROOT.name} at http://127.0.0.1:{port}")
    server.serve_forever()
