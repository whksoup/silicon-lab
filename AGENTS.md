# Iterating on Silicon Lab

## Run locally

Clone the repository and start `python server.py --port 8765` from its root with Python 3.9 or later. A modern browser opens Wire Explainers. On Windows the three files in `launchers/` open the workshop, the components introduction, or the inverter directly. On other platforms pass `--module components` or `--module inverter` to the same server. Use `--no-browser` for automated checks. The base app uses the Python standard library and local JavaScript. Only the optional inverter tutor uses a signed-in Codex CLI.

## Find the implementation

- Edit workshop objectives, starter circuits, progressive hints and completion checks in `wire-workshop.js`. The first two hints invite predictions with no wires. Test changes using actual switch actions and lamp readings.
- `wire-model.js` simulates signals. `wire-components.js` groups gates. `wire-explainers.js` renders and edits the board, and `wire-workspace.js` manages the module picker and workshop panel. Preserve saved board and pin IDs when changing display names.
- `components.html`, `components.js`, `component-model.js` and `model-view.js` implement the SiliWiz-linked components introduction. `index.html`, `app.js` and `scene.js` implement the inverter. The hosted SiliWiz editor opens from the components lesson.
- `server.py` serves the app on loopback. Add new browser assets to its explicit allowlist. Keep learner notes, browser test output and local credentials out of commits.

## Verify a change

Run `node --test tests/workshop.test.cjs` with Node.js 20 or later. Then open the relevant module through the launcher. Use a fresh browser profile for newcomer checks. For circuit changes, wire a starter, flip its switches and check the signal history and completion message. For components or inverter changes, open the module through the picker and exercise its scene controls.

Boards live in the browser at the server’s origin. A fixed port keeps that origin consistent across restarts. Layer notebook entries live in the local `components-notes.sqlite3` database.
