"use strict";

(() => {
  const model = TwoGateModel;
  const el = id => document.getElementById(id);
  let circuit = model.prepared;
  let plan = [...model.sequence];
  let rows = [];
  let cursor = 0;
  let selectedWire = "";
  let importVersion = 0;
  let prediction = null;
  let replayInputs = [];
  let remainingFlips = [];
  let playback = null;
  let frameRequest = 0;
  const switches = [...document.querySelectorAll(".input-switch")];
  const gates = [...document.querySelectorAll(".gate")];
  const taps = [...document.querySelectorAll("[data-tap]")];
  const junctionDistance = Number(el("return-junction").dataset.distance);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  el("markers").checked = !reducedMotion.matches;

  function endpoints(wire) {
    switch (wire) {
      case "A": return [circuit.ports.A, "AND." + circuit.andTop];
      case "B": return [circuit.ports.B, "AND." + circuit.andBottom];
      case "C": return [circuit.ports.C, "OR." + circuit.orBottom];
      case "X": return ["AND.OUT", "OR." + circuit.orTop];
      case "Y": return ["OR.OUT", circuit.feedback
        ? circuit.output + " and AND." + circuit.andTop : circuit.output];
    }
  }

  function trace(wire) {
    if (playback) return;
    selectedWire = wire;
    const value = rows[cursor].state[wire];
    const [from, to] = endpoints(wire);
    el("wire-detail").textContent = wire + " = " + value + " · " + from + " connects to " + to + ".";
    document.querySelectorAll(".wire").forEach(group => group.classList.toggle("selected", group.dataset.net === wire));
    el("wire-buttons").querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", button.dataset.net === wire));
  }

  function setTap(tap, value) {
    tap.classList.toggle("high", value === 1);
    const bit = tap.querySelector("[data-bit]");
    if (bit && bit.textContent !== String(value)) bit.textContent = value;
  }

  function renderWires(state, event) {
    // A switch or gate has already changed at the source. Leave the wire
    // and its readouts at the previous value until the front reaches them.
    const arrived = { ...state };
    if (event?.kind === "signal") arrived[event.wire] = 1 - state[event.wire];
    if (event?.kind === "gate") arrived[event.output] = event.from;
    el("return-wire").toggleAttribute("hidden", !circuit.feedback);
    el("wire-a").toggleAttribute("hidden", circuit.feedback);
    document.querySelectorAll(".wire").forEach(group => group.classList.toggle("high", arrived[group.dataset.net] === 1));
    taps.forEach(tap => setTap(tap, arrived[tap.dataset.tap]));
    document.querySelectorAll("#guided-lesson .input-pin").forEach(pin => { pin.textContent = circuit[pin.dataset.pin]; });
    for (const control of switches) {
      const input = control.dataset.input;
      control.hidden = !(input in circuit.ports);
      control.disabled = !!playback || cursor !== rows.length - 1;
      control.setAttribute("aria-checked", String(!!state[input]));
      control.querySelector("b").textContent = state[input];
    }
    if (selectedWire && !playback) trace(selectedWire);
  }

  function button(text, click) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = text;
    control.addEventListener("click", click);
    return control;
  }

  function showHistory() {
    const columns = [...Object.keys(circuit.ports), "X", "Y"];
    const headings = document.createElement("tr");
    for (const label of ["Switch flip", ...columns]) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      headings.append(th);
    }
    el("columns").replaceChildren(headings);
    const body = document.createDocumentFragment();
    rows.forEach(({ state, input }, index) => {
      const row = document.createElement("tr");
      row.classList.toggle("current", index === cursor);
      const first = row.insertCell();
      const title = index ? input + (state[input] ? " on" : " off") : "Start";
      const jump = button(index + " · " + title, () => {
        cursor = index;
        prediction = null;
        render();
        el("rows").children[index].querySelector("button").focus({ preventScroll: true });
      });
      jump.disabled = !!playback;
      if (index === cursor) jump.setAttribute("aria-current", "step");
      first.append(jump);
      for (const signal of columns) {
        const cell = row.insertCell();
        cell.textContent = state[signal];
        if (index && state[signal] !== rows[index - 1].state[signal]) cell.className = "changed";
      }
      body.append(row);
    });
    el("rows").replaceChildren(body);
  }

  function explain(row) {
    const paragraphs = [];
    const state = row.state;
    if (row.changes.length) {
      paragraphs.push("After " + row.input + " switched " + (state[row.input] ? "on" : "off") + ", follow "
        + row.changes.map(change => change.wire + " (" + change.from + " → " + change.to + ")").join(", then ") + ".");
    } else {
      paragraphs.push("Only switch " + row.input + " changed on this flip. Both gate outputs held their values.");
    }
    const source = circuit.feedback ? "Y" : "A";
    paragraphs.push("At AND, " + source + " = " + state[source] + " and B = " + state.B
      + " give X = " + state.X + ". At OR, X = " + state.X + " and C = " + state.C + " give Y = " + state.Y + ".");
    if (circuit.feedback && state.B && !state.C) {
      paragraphs.push("Follow Y back to AND." + circuit.andTop + ". With B high and C low, the value already on that wire is the one the loop holds.");
    }
    return paragraphs.map(text => {
      const p = document.createElement("p");
      p.textContent = text;
      return p;
    });
  }

  function render() {
    const row = rows[cursor];
    const atEnd = cursor === rows.length - 1;
    const ready = !playback;
    const event = playback?.row.events[playback.index];
    renderWires(event?.state || row.state, event);
    showHistory();
    el("predict-controls").hidden = !atEnd || !ready;
    el("past-controls").hidden = atEnd || !ready;
    el("step-label").textContent = "Flip " + (playback ? playback.target : cursor);
    el("suggestion").textContent = plan[cursor] ? "Try flipping " + plan[cursor] + " next." : "Choose any input on the circuit.";
    el("replay").disabled = !replayInputs.length || !ready;
    el("pause-playback").disabled = ready;
    el("pause-playback").textContent = playback?.paused ? "Resume" : "Pause";
    el("wire-buttons").querySelectorAll("button").forEach(control => { control.disabled = !ready; });
    document.querySelectorAll("[data-guess]").forEach(control =>
      control.setAttribute("aria-pressed", Number(control.dataset.guess) === prediction));
    el("why").open = false;
    el("result-area").hidden = !cursor || !ready;
    el("reason").replaceChildren();
    if (cursor && ready) {
      el("prediction-result").textContent = row.guess == null ? "" : "You predicted " + row.guess + ". Y settled at " + row.state.Y + ".";
      el("reason").append(...explain(row));
    }
    if (ready) {
      el("activity").textContent = "Stable · Y = " + row.state.Y + (cursor ? ". Both gate outputs hold." : ". Click B or C to start.");
      showGateLog(row.events || []);
      clearHighlights();
    }
    el("trace-check").hidden = cursor < model.sequence.length || !ready;
    el("check-link").hidden = el("trace-check").hidden;
  }

  function gateText(event) {
    const readings = event.inputs.map(pin => pin + " = " + event.state[pin]).join(" and ");
    const result = event.from === event.to ? " stays " + event.to : " changes from " + event.from + " to " + event.to;
    return event.gate + " reads " + readings + ". " + event.output + result + ".";
  }

  function showGateLog(events) {
    const visible = events.filter((event, index) => index === 0 || event.kind === "gate");
    el("gate-log").replaceChildren(...visible.map(event => {
      const item = document.createElement("li");
      item.textContent = event.kind === "gate" ? gateText(event) : event.wire + " switched " + (event.state[event.wire] ? "on." : "off.");
      return item;
    }));
  }

  function clearHighlights() {
    document.querySelectorAll(".evaluating").forEach(node => node.classList.remove("evaluating"));
    document.querySelectorAll(".wire-front").forEach(front => front.remove());
    el("signal-marker").setAttribute("hidden", "");
    el("branch-marker").setAttribute("hidden", "");
    el("attempted-output").setAttribute("hidden", "");
    el("x-readout").removeAttribute("hidden");
  }

  function placeMarker(marker, path, distance, value) {
    const point = path.getPointAtLength(distance);
    marker.removeAttribute("hidden");
    marker.setAttribute("transform", "translate(" + point.x + " " + point.y + ")");
    marker.classList.toggle("high", value === 1);
    marker.querySelector("text").textContent = value;
  }

  function makeTrack(path, value) {
    const front = document.createElementNS(path.namespaceURI, "path");
    front.setAttribute("d", path.getAttribute("d"));
    front.setAttribute("class", value ? "wire-front high" : "wire-front");
    front.setAttribute("pathLength", "1");
    front.setAttribute("stroke-dashoffset", "1");
    path.after(front);
    return { path, front, length: path.getTotalLength() };
  }

  function drawPropagation() {
    const event = playback?.row.events[playback.index];
    if (event?.kind !== "signal") return;
    const { tracks, elapsed, duration } = playback;
    const [route, fork] = tracks;
    const distance = route.length * Math.min(1, elapsed / (duration * 0.9));
    const value = event.state[event.wire];
    for (const track of tracks) {
      track.front.setAttribute("stroke-dashoffset", 1 - Math.min(distance / track.length, 1));
    }
    for (const tap of taps) {
      if (tap.dataset.tap === event.wire) setTap(tap, distance >= Number(tap.dataset.distance) ? value : 1 - value);
    }
    const main = el("signal-marker"), branch = el("branch-marker");
    if (!el("markers").checked) {
      main.setAttribute("hidden", "");
      branch.setAttribute("hidden", "");
      return;
    }
    placeMarker(main, route.path, distance, value);
    if (fork && distance > junctionDistance && distance <= fork.length) {
      placeMarker(branch, fork.path, distance, value);
    } else branch.setAttribute("hidden", "");
  }

  // This preview belongs to the explanation. Only model events propagate
  // logic values into gate inputs, the lamp, and the settled history.
  function drawAttempt() {
    const { attempt, elapsed, duration } = playback;
    const { event, value, path, start, reach } = attempt;
    const progress = elapsed / duration;
    // Advance, hold, shake, then withdraw and leave time to read the result.
    const extension = Math.max(0, Math.min(1, progress / 0.30, (0.84 - progress) / 0.18));
    const distance = reach * extension;
    const tip = path.getPointAtLength(distance);
    const trail = el("attempt-trail"), label = el("attempt-value");
    const showValue = distance >= 20;
    const shaking = progress >= 0.45 && progress < 0.66 && !reducedMotion.matches;
    const offset = shaking ? 3.5 * Math.sin(4 * Math.PI * (progress - 0.45) / 0.21) : 0;
    el("attempted-output").toggleAttribute("hidden", extension === 0);
    trail.setAttribute("x2", tip.x);
    trail.setAttribute("y2", tip.y);
    label.toggleAttribute("hidden", !showValue);
    label.setAttribute("x", start.x + 25 + offset);
    el("x-readout").toggleAttribute("hidden", event.output === "X" && showValue);
    if (el("markers").checked && extension > 0) {
      placeMarker(el("signal-marker"), path, distance, value);
    } else el("signal-marker").setAttribute("hidden", "");
    if (progress >= 0.45 && !attempt.explained) {
      attempt.explained = true;
      const requirement = event.gate === "AND" ? "two high inputs to rise" : "two low inputs to fall";
      el("activity").textContent = attempt.other + " is " + event.state[attempt.other] + ". "
        + event.gate + " needs " + requirement + ", so " + event.output + " stays " + event.to + ".";
      showGateLog(playback.row.events.slice(0, playback.index + 1));
    }
  }

  function startAttempt(event, incoming) {
    const path = el("path-" + event.output);
    const start = path.getPointAtLength(0);
    const value = incoming.state[incoming.wire];
    const other = event.inputs.find(pin => pin !== incoming.wire);
    // Both output leads begin with a straight segment. Stop before X's bend
    // or Y's fan-out, so the preview can never reach a receiver.
    const reach = Math.min(path.getTotalLength() / 3, junctionDistance - 8);
    playback.attempt = { event, value, other, path, start, reach, explained: false };
    playback.duration = 2200;
    el("attempted-output").classList.toggle("high", value === 1);
    el("attempt-trail").setAttribute("x1", start.x);
    el("attempt-trail").setAttribute("y1", start.y);
    el("attempt-value").setAttribute("y", start.y - 33);
    el("attempt-value").textContent = event.output + " " + value + "?";
    el("activity").textContent = "Could " + incoming.wire + " make " + event.output + " = " + value
      + "? Follow the dashed preview while " + event.gate + " checks " + other + ".";
    drawAttempt();
  }

  function drawFrame() {
    if (playback?.attempt) drawAttempt();
    else drawPropagation();
  }

  function showEvent() {
    const { row, index } = playback;
    const event = row.events[index];
    clearHighlights();
    renderWires(event.state, event);
    playback.elapsed = 0;
    playback.attempt = null;
    if (event.kind === "signal") {
      const wire = event.wire;
      const paths = wire === "Y" && circuit.feedback ? [el("path-return"), el("path-Y")] : [el("path-" + wire)];
      playback.tracks = paths.map(path => makeTrack(path, event.state[wire]));
      playback.duration = 850 + Math.min(playback.tracks[0].length, 750);
      const [from, to] = endpoints(wire);
      el("activity").textContent = wire + " carries " + event.state[wire] + " from " + from + " to " + to + ".";
      drawPropagation();
    } else {
      playback.duration = 1400;
      gates.find(gate => gate.dataset.net === event.output).classList.add("evaluating");
      const incoming = row.events[index - 1];
      if (event.from === event.to && incoming.state[incoming.wire] !== event.to) {
        startAttempt(event, incoming);
      } else el("activity").textContent = gateText(event);
    }
    showGateLog(row.events.slice(0, playback.attempt ? index : index + 1));
  }

  function finishFlip() {
    const { row, target, append } = playback;
    playback = null;
    if (append) {
      rows.push(row);
      plan[target - 1] = row.input;
      if (!remainingFlips.length) replayInputs = rows.slice(1).map(step => step.input);
    }
    cursor = target;
    render();
    if (!selectedWire) el("wire-detail").textContent = "Select an output pin or wire to see where it leads.";
    if (append) {
      const scroll = document.querySelector(".table-scroll");
      scroll.scrollTop = scroll.scrollHeight;
    }
    if (remainingFlips.length) beginFlip(remainingFlips.shift());
  }

  function tick(now) {
    if (!playback || playback.paused) return;
    // A background tab resumes at the same teaching moment.
    playback.elapsed += Math.min(100, now - playback.lastTick) * Number(el("speed").value);
    playback.lastTick = now;
    if (playback.elapsed >= playback.duration) {
      if (playback.index + 1 === playback.row.events.length) {
        finishFlip();
        return;
      }
      playback.index++;
      showEvent();
    } else drawFrame();
    frameRequest = requestAnimationFrame(tick);
  }

  function play(row, target, append) {
    playback = { row, target, append, index: 0, elapsed: 0, lastTick: performance.now(), paused: false };
    document.querySelectorAll(".wire.selected").forEach(node => node.classList.remove("selected"));
    el("wire-detail").textContent = "Follow the highlighted wire and gate.";
    render();
    showEvent();
    frameRequest = requestAnimationFrame(tick);
  }

  function beginFlip(input) {
    if (playback || cursor !== rows.length - 1) return;
    const row = model.flip(circuit, rows[cursor].state, input);
    row.guess = prediction;
    prediction = null;
    play(row, cursor + 1, true);
  }

  function startRun() {
    cancelAnimationFrame(frameRequest);
    playback = null;
    remainingFlips = [];
    prediction = null;
    rows = [{ state: model.initial() }];
    cursor = 0;
    selectedWire = "";
    el("wire-detail").textContent = "Select an output pin or wire to see where it leads.";
    document.querySelectorAll(".wire.selected").forEach(wire => wire.classList.remove("selected"));
    const signals = [...Object.keys(circuit.ports), "X", "Y"];
    el("wire-buttons").replaceChildren(...signals.map(signal => {
      const key = button(signal, () => trace(signal));
      key.dataset.net = signal;
      key.setAttribute("aria-pressed", "false");
      key.setAttribute("aria-label", "Trace wire " + signal);
      return key;
    }));
    el("check-prompt").textContent = "Which wire carries the signal into AND." + circuit.andTop + "?";
    el("check-feedback").textContent = "";
    el("check-choices").replaceChildren(...signals.map(signal => button(signal, () => {
      const correct = circuit.feedback ? "Y" : "A";
      if (signal === correct) {
        trace(signal);
        el("check-feedback").textContent = "Correct. Follow the highlighted wire from " + endpoints(signal)[0] + " to AND." + circuit.andTop + ".";
      } else {
        trace(signal);
        el("check-feedback").textContent = "That wire reaches " + endpoints(signal)[1] + ". Find the wire that ends at AND." + circuit.andTop + " and try again.";
      }
    })));
    render();
  }

  switches.forEach(control => control.addEventListener("click", () => beginFlip(control.dataset.input)));
  document.querySelectorAll("[data-guess]").forEach(control => control.addEventListener("click", () => {
    const value = Number(control.dataset.guess);
    prediction = prediction === value ? null : value;
    document.querySelectorAll("[data-guess]").forEach(option =>
      option.setAttribute("aria-pressed", Number(option.dataset.guess) === prediction));
  }));
  document.querySelectorAll("svg [data-net]").forEach(node => node.addEventListener("click", () => trace(node.dataset.net)));
  function updateGateRule() {
    const available = gates.filter(gate => !gate.classList.contains("rule-dismissed"));
    const active = available.find(gate => gate.matches(":hover")) || available.find(gate => gate === document.activeElement);
    gates.forEach(gate => el(gate.getAttribute("aria-describedby")).classList.toggle("visible", gate === active));
  }

  for (const gate of gates) {
    for (const type of ["pointerenter", "focus"]) {
      gate.addEventListener(type, () => {
        gate.classList.remove("rule-dismissed");
        updateGateRule();
      });
    }
    for (const type of ["pointerleave", "blur"]) {
      gate.addEventListener(type, updateGateRule);
    }
    gate.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        trace(gate.dataset.net);
      }
    });
  }
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    gates.forEach(gate => {
      if (gate.matches(":hover,:focus")) gate.classList.add("rule-dismissed");
    });
    updateGateRule();
  });
  el("follow").addEventListener("click", () => {
    if (!playback && cursor) play(rows[cursor], cursor, false);
  });
  el("replay").addEventListener("click", () => {
    const inputs = [...replayInputs];
    startRun();
    remainingFlips = inputs;
    if (remainingFlips.length) beginFlip(remainingFlips.shift());
  });
  el("latest").addEventListener("click", () => {
    cursor = rows.length - 1;
    render();
    switches.find(control => !control.hidden).focus();
  });
  el("speed").addEventListener("input", () => {
    const rate = el("speed").value + "×";
    el("rate").textContent = rate;
    el("speed").setAttribute("aria-valuetext", rate);
  });
  el("markers").addEventListener("change", drawFrame);
  el("pause-playback").addEventListener("click", () => {
    if (!playback) return;
    playback.paused = !playback.paused;
    el("pause-playback").textContent = playback.paused ? "Resume" : "Pause";
    if (playback.paused) cancelAnimationFrame(frameRequest);
    else {
      playback.lastTick = performance.now();
      frameRequest = requestAnimationFrame(tick);
    }
  });
  function useCircuit(next, name) {
    circuit = next;
    plan = plan.filter(input => input in circuit.ports);
    replayInputs = replayInputs.filter(input => input in circuit.ports);
    if (!plan.length) plan = [...model.sequence];
    el("circuit-origin").textContent = name;
    el("restore").hidden = circuit === model.prepared;
    startRun();
  }
  el("import-file").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;
    const version = ++importVersion;
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a two-gate diagram smaller than 1 MB.");
      const next = model.readDiagram(JSON.parse(await file.text()));
      if (version !== importVersion) return;
      useCircuit(next, file.name);
      el("file-status").textContent = "Loaded. Replay the switch sequence above. " +
        Object.entries(next.ports).map(([key, port]) => key + " = " + port).join(" · ");
    } catch (error) {
      if (version === importVersion) el("file-status").textContent = error instanceof SyntaxError
        ? "This file could not be read as JSON. Choose the saved Wokwi diagram.json." : error.message;
    } finally {
      if (version === importVersion) event.target.value = "";
    }
  });
  el("restore").addEventListener("click", () => {
    importVersion++;
    useCircuit(model.prepared, "Prepared example");
    el("file-status").textContent = "Prepared circuit loaded.";
  });
  startRun();
})();
