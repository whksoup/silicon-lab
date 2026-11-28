"""Build only the public lessons into a fresh directory for GitHub Pages."""
import argparse
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
ASSETS = (
    "wire-explainers.html", "wire-explainers.css", "wire-explainers.js",
    "wire-model.js", "wire-components.js", "wire-workshop.js", "wire-camera.js",
    "wire-gesture.js", "wire-workspace.js", "two-gate-model.js", "two-gates.css",
    "components.html", "components.css", "components.js", "component-model.js",
    "model-view.js", "index.html", "style.css", "app.js", "scene.js", "lesson-embed.js",
    "two-gates.html", "latch.html", "flip-flop.html", "diagram.json",
)
ENTRIES = {"index.html": "inverter.html", "wire-explainers.html": "index.html"}
# Rewrite relative lesson references in links, redirects, and picker maps.
# Pathname checks also recognize legacy bookmarks and must keep their aliases.
ENTRY_REFERENCE = re.compile(r"(?<![/\w-])(?:wire-explainers|index)\.html\b")
LOCAL_ONLY = re.compile(r"<!-- local-only -->.*?<!-- /local-only -->", re.DOTALL)


def build(output):
    output.mkdir(parents=True, exist_ok=True)
    if any(output.iterdir()):
        raise ValueError(f"Choose an empty output directory: {output}")
    for name in ASSETS:
        target = output / ENTRIES.get(name, name)
        source = ROOT / name
        if source.suffix not in {".html", ".js"}:
            target.write_bytes(source.read_bytes())
            continue
        content = source.read_text(encoding="utf-8")
        if source.suffix == ".html":
            content = LOCAL_ONLY.sub("", content)
            if "local-only -->" in content:
                raise ValueError(f"Unpaired local-only marker in {name}")
            content = content.replace('<html lang="en"', '<html data-edition="pages" lang="en"')
        content = ENTRY_REFERENCE.sub(lambda m: ENTRIES[m.group()], content)
        target.write_text(content, encoding="utf-8")
    # Keep existing workshop bookmarks, including arbitrary exercise fragments.
    (output / "wire-explainers.html").write_bytes((output / "index.html").read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
