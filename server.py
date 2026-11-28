"""Loopback-only server for Silicon Lab. The optional tutor uses the Codex CLI."""
import argparse
from contextlib import closing
import json
import mimetypes
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from uuid import UUID

ROOT = Path(__file__).resolve().parent
NOTES_DB = ROOT / "components-notes.sqlite3"
ASSETS = {"index.html", "app.js", "inverter-tutor.js", "scene-review.js", "scene.js", "style.css", "two-gates.html",
          "wire-explainers.html", "wire-explainers.css", "wire-explainers.js", "wire-model.js",
          "wire-components.js", "wire-workshop.js", "wire-camera.js", "wire-gesture.js", "wire-workspace.js", "lesson-embed.js",
          "components.html", "components.css", "components.js", "component-model.js", "model-view.js",
          "two-gates.css", "two-gate-model.js", "diagram.json",
          "latch.html", "flip-flop.html"}
HIDDEN = getattr(subprocess, "CREATE_NO_WINDOW", 0)
BUSY = threading.BoundedSemaphore(1)
INSTRUCTIONS = """You are the Codex tutor inside Silicon Lab, a beginner's 3D experiment.
Answer the user's question conversationally in plain text, normally 2-5 sentences.
Ground the answer in the CURRENT VIEW JSON below. Point to a visible part or a control if helpful.
You receive structured scene state, not a screenshot. Do not claim to see exact pixels.
Use the history only for follow-ups. Settings can change between questions.
The purple body is p-type silicon. Blue-green n+ source and drain, orange insulated gate,
folded gold pull-up resistor. Body and source grounded. VDD 5 V, pull-up 10 kΩ.
State is steady, unloaded. The ideal switch is open at 0 V input and 100 ohms at 5 V input.
In the on state current is 0.495 mA. The supply delivers 2.475 mW, about 2.45 mW
dissipated in the resistor and 0.025 mW in the transistor. Input HIGH gives output 0.050 V.
At input LOW the output is 5 V and modeled DC supply current is zero.
Electron dots trace ground/source to drain, resistor, and supply. Conventional current
travels oppositely. Dots are a direction overlay, with buried sections made visible.
Heat mode highlights resistor dissipation. Dot speeds, distances and colors are illustrative.
The default 3D model animates all seven phases inside the chip. Its X-ray charge markers and inversion sheet rotate with the geometry. Lift layers separates the gate and oxide for teaching. The Cross-section view (lens) shares the same switching phase. Teal minus dots are
mobile electrons. Hollow rings in 3D and outlined plus dots in the cross-section represent holes (missing electrons). The 3D front inspection window exposes a fixed silicon wall. Its teal band represents inversion charge. Each step gives a brief attention cue before movement. In step five the bright tracked electron crosses before the full circuit overlay appears. The drain callout shows settled output voltage.
Plus signs on the orange gate mean excess positive electrode charge. Brown arrows
across the oxide show the gate electric field direction, not particle trajectories.
Positive gate bias pushes holes away, then draws electrons from source and drain
to the silicon surface. This inversion layer allows electron drift from source to drain
under positive drain bias. Lowering gate bias disperses the channel charge and holes return.
Off-state carriers still move locally; the ideal circuit has zero steady drain current.
The sequence is slowed and schematic. Timing and individual paths are illustrative.
The selected input and settled numeric values in the context describe the requested
endpoint. The 3D model and cross-section show dashes while switching. Consult gateMechanism for the
step actually on screen, especially during pause or replay. Describe that step's motion.
Next step and Back move through the seven phases in either the 3D model or cross-section. The circuit view shows the schematic. Replay step repeats
the motion in the current phase. Each guided step loops by default with a before and an after hold. The animation playhead scrubs and pauses. Before and After jump to those frames. Loop off plays once. The Low and High buttons play through phases automatically. Pause motion freezes the animation.
Do not run commands, inspect files or use tools. Answer as a tutor."""
def find_codex():
    found = shutil.which("codex.exe" if os.name == "nt" else "codex")
    if found:
        return found
    if os.name == "nt":
        try:
            result = subprocess.run(
                ["powershell", "-NoProfile", "-Command",
                 "(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation"],
                capture_output=True, text=True, timeout=12, creationflags=HIDDEN)
            candidate = Path(result.stdout.strip()) / "app" / "resources" / "codex.exe"
            if candidate.is_file():
                return str(candidate)
        except (OSError, subprocess.TimeoutExpired):
            pass
    return None

def tutor(data, executable):
    with tempfile.TemporaryDirectory(prefix="silicon-tutor-") as empty:
        prompt = INSTRUCTIONS + "\nConversation data:\n" + json.dumps(data, ensure_ascii=False)
        command = [executable, "-a", "never", "exec", "--ephemeral", "--ignore-user-config",
                   "--disable", "shell_tool", "--disable", "multi_agent", "-c", 'web_search="disabled"',
                   "--sandbox", "read-only", "--skip-git-repo-check", "--json", "-"]
        run = subprocess.run(command, input=prompt, text=True, encoding="utf-8", errors="replace",
                             capture_output=True, cwd=empty, timeout=150, creationflags=HIDDEN)
        messages = []
        failure = ""
        for raw in run.stdout.splitlines():
            try:
                event = json.loads(raw)
            except ValueError:
                continue
            item = event.get("item") or {}
            if event.get("type") == "item.completed" and item.get("type") == "agent_message":
                messages.append(item.get("text", ""))
            if event.get("type") in ("error", "turn.failed"):
                failure = str(event.get("message") or event.get("error") or "")
        if run.returncode or not messages:
            failure = (failure + " " + run.stderr).lower()
            if any(s in failure for s in ("401", "unauthorized", "log in", "not logged in", "refresh token")):
                raise ValueError("Codex needs a sign-in. Run codex login, then send your question again.")
            if "limit" in failure or "quota" in failure:
                raise ValueError("Codex reached a usage limit. Try again once your account has capacity.")
            raise ValueError("Codex could not finish the reply. Check your internet connection and Codex sign-in, then retry.")
        return "\n\n".join(messages).strip()

def lesson_notes(note=None, resolution=None):
    """Return the project notebook, optionally appending or updating one comment."""
    if note is None and resolution is None and not NOTES_DB.exists():
        return []
    with closing(sqlite3.connect(NOTES_DB)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS notes
                      (id TEXT PRIMARY KEY, scene INTEGER NOT NULL, text TEXT NOT NULL)""")
        columns = {row["name"] for row in db.execute("PRAGMA table_info(notes)")}
        if "resolved" not in columns:
            db.execute("ALTER TABLE notes ADD COLUMN resolved INTEGER NOT NULL DEFAULT 0")
        if "revision" not in columns:
            db.execute("ALTER TABLE notes ADD COLUMN revision INTEGER NOT NULL DEFAULT 0")
        if note is not None:
            db.execute("INSERT INTO notes (id, scene, text) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING",
                       (note["id"], note["scene"], note["text"]))
        if resolution is not None:
            if not db.execute("SELECT 1 FROM notes WHERE id = ?", (resolution["id"],)).fetchone():
                raise KeyError(resolution["id"])
            db.execute("""UPDATE notes SET resolved = ?, revision = revision + 1
                          WHERE id = ? AND resolved != ?""",
                       (resolution["resolved"], resolution["id"], resolution["resolved"]))
        return [dict(row, resolved=bool(row["resolved"])) for row in
                db.execute("SELECT id, scene, text, resolved, revision FROM notes ORDER BY rowid DESC")]


class LabServer(ThreadingHTTPServer):
    # A reload can request the board's scripts and styles at the same time.
    request_queue_size = 64


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_body(self, status, body, content_type, module_view=False):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        ancestors = "'self'" if module_view else "'none'"
        self.send_header("Content-Security-Policy", f"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors {ancestors}; base-uri 'none'; form-action 'self'")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (ConnectionError, OSError):
            pass

    def reply(self, status, obj):
        self.send_body(status, json.dumps(obj).encode(), "application/json; charset=utf-8")

    def host_ok(self):
        return self.headers.get("Host") == self.server.address

    def do_GET(self):
        if not self.host_ok():
            return self.reply(403, {"error": "Local access only."})
        path = urlsplit(self.path).path
        if path == "/api/component-notes":
            try:
                return self.reply(200, {"notes": lesson_notes()})
            except sqlite3.Error:
                return self.reply(503, {"error": "The notes file could not be opened."})
        if path == "/api/status":
            return self.reply(200, {"ready": bool(self.server.codex), "message": "Codex CLI found" if self.server.codex else "Codex CLI unavailable"})
        if path == "/favicon.ico":
            return self.send_body(204, b"", "image/x-icon")
        name = "wire-explainers.html" if path == "/" else path[1:]
        if name not in ASSETS:
            return self.reply(404, {"error": "Page not found."})
        mime = "text/javascript" if name.endswith(".js") else mimetypes.guess_type(name)[0]
        module_view = name in {"components.html", "index.html"} and urlsplit(self.path).query == "view=module"
        self.send_body(200, (ROOT / name).read_bytes(), mime + "; charset=utf-8", module_view)

    def do_POST(self):
        if (not self.host_ok() or self.headers.get("Origin") != "http://" + self.server.address or
                self.headers.get_content_type() != "application/json"):
            return self.reply(403, {"error": "Please use the local Silicon Lab window."})
        if self.path in ("/api/component-notes", "/api/component-notes/resolution"):
            updating = self.path.endswith("/resolution")
            try:
                size = int(self.headers.get("Content-Length", 0))
                if not 0 < size <= 1024 * 1024:
                    raise ValueError()
                note = json.loads(self.rfile.read(size))
                if not isinstance(note, dict) or not isinstance(note.get("id"), str):
                    raise ValueError()
                note["id"] = str(UUID(note["id"]))
                if updating:
                    if type(note.get("resolved")) is not bool:
                        raise ValueError()
                else:
                    if (type(note.get("scene")) is not int or not 0 <= note["scene"] < 4
                            or not isinstance(note.get("text"), str) or not note["text"].strip()):
                        raise ValueError()
                    note["text"].encode("utf-8")
            except (ValueError, TypeError, UnicodeError):
                message = "Select a valid comment and status." if updating else "Enter a comment or question under 1 MB."
                return self.reply(400, {"error": message})
            try:
                notes = lesson_notes(resolution=note) if updating else lesson_notes(note)
                return self.reply(200, {"notes": notes})
            except KeyError:
                return self.reply(404, {"error": "Comment not found."})
            except sqlite3.Error:
                return self.reply(503, {"error": "The note could not be saved to the project."})
        if self.path != "/api/chat":
            return self.reply(404, {"error": "Unknown request."})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 64000:
                raise ValueError()
            data = json.loads(self.rfile.read(size))
            if (not isinstance(data, dict) or not isinstance(data.get("message"), str) or
                    not 0 < len(data["message"].strip()) <= 1600 or not isinstance(data.get("context"), dict)
                    or not isinstance(data.get("history"), list) or len(data["history"]) > 6):
                raise ValueError()
        except (ValueError, TypeError, UnicodeError):
            return self.reply(400, {"error": "Please shorten the question and try again."})
        if not self.server.codex:
            return self.reply(503, {"error": "Install the Codex CLI and sign in with codex login. Then reopen the launcher."})
        if not BUSY.acquire(blocking=False):
            return self.reply(429, {"error": "A tutor reply is already in progress. Try again in a moment."})
        try:
            answer = tutor({k: data[k] for k in ("message", "context", "history")}, self.server.codex)
            self.reply(200, {"reply": answer})
        except ValueError as error:
            self.reply(502, {"error": str(error)})
        except subprocess.TimeoutExpired:
            self.reply(504, {"error": "Codex took too long to answer. Please try again."})
        except OSError:
            self.reply(503, {"error": "Could not start Codex. Check your Codex CLI installation and reopen the lab."})
        finally:
            BUSY.release()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--module", choices=("lamp", "components", "inverter"),
                        help="Open this prototype in the module picker.")
    args = parser.parse_args()
    with LabServer(("127.0.0.1", args.port), Handler) as server:
        server.codex = find_codex()
        server.address = "127.0.0.1:" + str(server.server_port)
        url = "http://" + server.address
        if args.module:
            url += "/#" + args.module
        print("Silicon Lab is running at " + url, flush=True)
        print("Keep this window open while using the tutor. Close it to end the lab.", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
if __name__ == "__main__":
    main()

