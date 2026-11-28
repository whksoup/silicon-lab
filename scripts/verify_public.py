"""Compare anonymous project-site responses with an allowlisted Pages build."""
import argparse
from pathlib import Path
import time
from urllib.error import URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen


def verify(base, expected):
    files = {p.name: p.read_bytes() for p in expected.iterdir() if p.is_file()}
    files[""] = files["index.html"]
    deadline = time.monotonic() + 120
    pending = dict(files)
    problems = {}
    while pending:
        for name, content in list(pending.items()):
            url = urljoin(base.rstrip("/") + "/", name)
            try:
                with urlopen(Request(url, headers={"Cache-Control": "no-cache"}), timeout=10) as response:
                    if response.geturl() != url or response.read() != content:
                        raise ValueError("redirect or content mismatch")
                del pending[name]
                problems.pop(url, None)
            except (URLError, OSError, ValueError) as error:
                problems[url] = str(error)
        if pending and time.monotonic() >= deadline:
            raise SystemExit(f"Public verification failed: {problems}")
        if pending:
            time.sleep(5)
    print(f"Verified {len(files)} anonymous URLs against {expected}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base")
    parser.add_argument("expected", type=Path)
    args = parser.parse_args()
    verify(args.base, args.expected)
