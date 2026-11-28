"""Exercise a static project site and the launcher with disposable browser and notebook data."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
import subprocess
import sys
import tempfile
from threading import Thread
from contextlib import ExitStack

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.build_pages import build
from scripts.verify_public import verify
import server

# The original launcher predates Pages. Its actual reader/writer is the first
# rollback baseline. Set PAGES_BASELINE to test another released revision.
BASELINE = os.environ.get("PAGES_BASELINE", "56e0cc0a8f26463ec68627fb298ccc5cfc5dfec4")


class StaticFiles(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


def serve(stack, handler):
    http = stack.enter_context(server.LabServer(("127.0.0.1", 0), handler))
    http.address = f"127.0.0.1:{http.server_port}"
    thread = Thread(target=http.serve_forever, daemon=True)
    thread.start()
    stack.callback(thread.join)
    stack.callback(http.shutdown)
    return http


def main():
    with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
        work = Path(tmp)
        site = work / "www" / "silicon-lab"
        build(site)
        # Also exercise the original single-page asset names, at the same
        # origin, path and port as the candidate. Only browser assets are read.
        baseline = work / "baseline"
        baseline.mkdir()
        names = subprocess.check_output(["git", "ls-tree", "--name-only", BASELINE], cwd=ROOT, text=True)
        for name in names.splitlines():
            if Path(name).suffix in {".html", ".js", ".css"} or name == "diagram.json":
                (baseline / name).write_bytes(subprocess.check_output(["git", "show", f"{BASELINE}:{name}"], cwd=ROOT))
        static = serve(stack, partial(StaticFiles, directory=site.parent))
        base = f"http://{static.address}/silicon-lab/"
        verify(base, site)
        for asset in site.iterdir():
            if asset.suffix not in {".html", ".css", ".js"} and asset.name != "diagram.json":
                raise ValueError(f"Unexpected public asset: {asset.name}")
            if asset.suffix in {".html", ".js"} and "/api/" in asset.read_text(encoding="utf-8"):
                raise ValueError(f"Local API in public asset: {asset.name}")
        server.NOTES_DB = work / "synthetic-notes.sqlite3"
        launcher = serve(stack, server.Handler)
        # Exercise the real HTTP chat handler and browser context without
        # contacting a model, reading credentials, or depending on a CLI login.
        launcher.codex = "test-double"
        server.tutor = lambda data, executable: f"Demo reply for {data['context']['view']}: {data['message']}"
        subprocess.run([os.environ.get("NODE", "node"), "tests/pages-browser.cjs",
                        base, f"http://{launcher.address}/", tmp],
                       cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
