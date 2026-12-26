"""Serve the built public site over LAN (and localhost). Run npm run build:site first."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv


class SiteFiles(SimpleHTTPRequestHandler):
    def send_head(self):
        root = Path(self.directory).resolve()
        target = Path(self.translate_path(self.path)).resolve()
        published = target / "index.html" if target.is_dir() else target
        if root not in published.parents or not published.is_file() or published.name.startswith("."):
            self.send_error(404)
            return None
        return super().send_head()


class ReusableServer(ThreadingHTTPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    address = argv[1] if len(argv) > 1 else "0.0.0.0"
    port = int(argv[2]) if len(argv) > 2 else 8765
    directory = Path(argv[3]) if len(argv) > 3 else Path(__file__).resolve().parent.parent / "dist"
    if not (directory / "index.html").is_file():
        raise SystemExit("Missing built site; run npm run build:site first.")
    with ReusableServer((address, port), partial(SiteFiles, directory=directory)) as server:
        print(f"Serving night-garage-v2 on http://{address}:{port}/", flush=True)
        server.serve_forever()
