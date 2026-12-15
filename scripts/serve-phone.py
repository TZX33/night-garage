"""Serve the public site files of night-garage-v2 over LAN (and localhost)."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv


class SiteFiles(SimpleHTTPRequestHandler):
    def send_head(self):
        root = Path(self.directory).resolve()
        file = Path(self.translate_path(self.path)).resolve()
        if file == root:
            file = root / "index.html"

        is_site_file = file.parent == root and (
            file.name in {"index.html", "manifest.json"} or file.suffix in {".css", ".js"}
        )
        asset_dir = root / "assets"
        is_image = asset_dir in file.parents and file.suffix in {
            ".jpg", ".jpeg", ".png", ".webp", ".avif", ".svg",
        }
        if not (is_site_file or is_image) or not file.is_file():
            self.send_error(404)
            return None
        return super().send_head()


class ReusableServer(ThreadingHTTPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    address = argv[1] if len(argv) > 1 else "0.0.0.0"
    port = int(argv[2]) if len(argv) > 2 else 8765
    directory = argv[3] if len(argv) > 3 else str(Path(__file__).resolve().parent.parent)
    with ReusableServer((address, port), partial(SiteFiles, directory=directory)) as server:
        print(f"Serving night-garage-v2 on http://{address}:{port}/", flush=True)
        server.serve_forever()
