"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const names = ["Run A", "Run B"];
  const orders = [["D", "E"], ["E", "D"]];
  // Within a flip, slow down the input, selector and output for inspection.
  // The waveform edges and the schematic use the same playhead.
  const inputEdge = 0.16, selectEdge = 0.42, outputEdge = 0.68;
  const msPerFlip = 3000;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const start = { D: 0, E: 1, Q: 0, action: null };
  let frames, position, revealed, playing, guesses, captures, traces;
  let nextFrame = 0, lastTime = 0;

  function flip(previous, action) {
    const next = { ...previous, [action]: 1 - previous[action], action };
    next.Q = next.E ? next.D : previous.Q;
    return next;
  }

  function appendFlip(actions) {
    frames.push(frames.at(-1).map((state, lane) => flip(state, actions[lane])));
  }

  function part(progress, from, to) {
    return Math.max(0, Math.min(1, (progress - from) / (to - from)));
  }

  function valueAt(before, after, signal, fraction) {
    return fraction >= (signal === "Q" ? outputEdge : inputEdge) ? after[signal] : before[signal];
  }

  function createLane(lane) {
    const card = $("run-template").content.firstElementChild.cloneNode(true);
    const get = selector => card.querySelector(selector);
    const all = selector => [...card.querySelectorAll(selector)];
    get("h2").textContent = names[lane];
    card.setAttribute("aria-label", names[lane]);
    get(".sequence").textContent = lane === 0 ? "1. D on   2. Enable off" : "1. Enable off   2. D on";
    const nets = Object.fromEntries(all("[data-net]").map(path => [path.dataset.net, path]));
    const view = { card, get, all, nets, chartKey: "" };
    all("[data-guess]").forEach(button => button.onclick = () => {
      guesses[lane] = Number(button.dataset.guess);
      render();
    });
    all("[data-input]").forEach(button => button.onclick = () => {
      if (playing || !revealed || position !== frames.length - 1 || position < 2) return;
      appendFlip([button.dataset.input, button.dataset.input]);
      traces.fill(null);
      play();
    });
    all("[data-capture]").forEach(button => button.onclick = () => {
      captures[lane] = Number(button.dataset.capture);
      render();
    });
    function selectWire(wire) {
      if (!revealed || playing || position < 2) return;
      traces[lane] = traces[lane] === wire ? null : wire;
      render();
    }
    all("[data-trace]").forEach(button => button.onclick = () => selectWire(button.dataset.trace));
    for (const wire of ["D", "return"]) nets[wire].onclick = () => selectWire(wire);
    $("runs").append(card);
    return view;
  }
  const lanes = names.map((name, lane) => createLane(lane));

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function highlight(element, value) {
    element.classList.toggle("high", value === 1);
  }

  function front(overlay, path, fraction, bit) {
    const visible = fraction > 0 && fraction < 1;
    overlay.toggleAttribute("hidden", !visible);
    if (!visible) return;
    overlay.setAttribute("d", path.getAttribute("d"));
    overlay.setAttribute("pathLength", "1");
    overlay.setAttribute("stroke-dashoffset", 1 - fraction);
    highlight(overlay, bit);
  }

  function marker(element, path, fraction, bit) {
    if (reduceMotion.matches || fraction <= 0 || fraction >= 1) return;
    const p = path.getPointAtLength(path.getTotalLength() * fraction);
    element.removeAttribute("hidden");
    element.setAttribute("transform", "translate(" + p.x + " " + p.y + ")");
    highlight(element, bit);
    setText(element.querySelector("text"), String(bit));
  }

  function drawBoard(view, lane, before, after, fraction) {
    const { get, all, nets } = view;
    const action = after.action;
    const inputTravel = part(fraction, inputEdge, selectEdge);
    const contactTravel = part(fraction, selectEdge, 0.54);
    const outputTravel = part(fraction, 0.54, outputEdge);
    const returnTravel = part(fraction, 0.62, 0.96);
    const selected = fraction >= selectEdge ? after.E : before.E;
    const q = valueAt(before, after, "Q", fraction);
    const change = after.Q !== before.Q;
    const contact = get(".contact"), dot = get(".bit-marker");
    const regular = get(".net-front"), feedback = get(".feedback-front");
    const canFlip = revealed && !playing && position === frames.length - 1 && position >= 2;
    for (const control of all("[data-input]")) {
      const key = control.dataset.input;
      const value = valueAt(before, after, key, fraction);
      control.setAttribute("aria-checked", String(!!value));
      setText(control.querySelector("b"), String(value));
      control.disabled = !canFlip;
      highlight(nets[key], inputTravel === 1 ? after[key] : before[key]);
    }
    contact.setAttribute("d", "M202 " + (selected ? 126 : 73) + " L278 99");
    highlight(contact, fraction >= 0.54 ? after.Q : before.Q);
    highlight(nets.out, q);
    highlight(nets.return, returnTravel === 1 ? after.Q : before.Q);
    highlight(get(".junction"), fraction >= 0.62 ? after.Q : before.Q);
    highlight(get(".lamp"), q);
    for (const node of [nets.out, nets.return, get(".lamp"), get(".junction")]) node.classList.toggle("unknown", !revealed);
    setText(get(".lamp-bit"), revealed ? String(q) : "?");

    dot.setAttribute("hidden", "");
    regular.setAttribute("hidden", "");
    feedback.setAttribute("hidden", "");
    if (action && revealed) {
      front(regular, nets[action], inputTravel, after[action]);
      marker(dot, nets[action], inputTravel, after[action]);
      if (change) {
        marker(dot, contact, contactTravel, after.Q);
        if (outputTravel > 0) front(regular, nets.out, outputTravel, after.Q);
        marker(dot, nets.out, outputTravel, after.Q);
        front(feedback, nets.return, returnTravel, after.Q);
        marker(dot, nets.return, returnTravel, after.Q);
      } else if (action === "E" && !after.E) {
        // Trace one lap of the already-present stored value when hold is selected.
        marker(dot, nets.return, part(fraction, selectEdge, 0.78), q);
        marker(dot, contact, part(fraction, 0.78, 0.91), q);
        marker(dot, nets.out, part(fraction, 0.91, 1), q);
      }
    }
    const activePath = selected ? "D" : "return";
    const traced = traces[lane];
    const showHold = action === "E" && !after.E && fraction >= selectEdge && fraction < 1;
    get(".return-direction").toggleAttribute("hidden", !(traced === "return" || showHold));
    for (const wire of ["D", "return"]) {
      nets[wire].classList.toggle("traced", wire === traced || (wire === "return" && showHold));
    }
    const connected = traced === activePath || showHold;
    contact.classList.toggle("traced", connected);
    nets.out.classList.toggle("traced", connected);
  }

  function caption(before, after, fraction) {
    if (!revealed) return "The slanted contact starts on D. Where will it point after the two flips?";
    if (!after.action || fraction < inputEdge) return "D = " + before.D + ", Enable = " + before.E + ", Q = " + before.Q + ".";
    const action = after.action;
    if (fraction < selectEdge) return (action === "E" ? "Enable" : "D") + " switches to " + after[action] + ". Follow its wire to the selector.";
    if (!after.E && action === "E") return "Enable falls with D = " + after.D + ". The selector connects Q back to itself and holds " + after.Q + ".";
    if (!after.E) return "D reaches the open contact. The Q return still supplies " + after.Q + ".";
    return "Enable is high. The selector connects D to Q. " + (before.Q === after.Q
      ? "Both read " + after.Q + "." : "Q follows D to " + after.Q + ".");
  }

  const svgNS = "http://www.w3.org/2000/svg";
  function svg(tag, attributes, text) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text != null) node.textContent = text;
    return node;
  }

  function drawWaves(view, lane, description) {
    const chart = view.get(".waves"), total = frames.length - 1;
    // Keep recent flips legible in open exploration. Rewinding also scrolls the chart.
    const first = Math.min(Math.max(0, Math.floor(position) - 3), Math.max(0, total - 5));
    const last = Math.min(total, first + 5);
    const x = time => 80 + (time - first) * 364 / (last - first);
    const key = [total, first, revealed, captures[lane]].join("/");
    if (key !== view.chartKey) {
      view.chartKey = key;
      chart.replaceChildren();
      const clip = svg("clipPath", { id: "wave-window-" + lane });
      view.window = svg("rect", { x: 61, y: 17, height: 101 });
      clip.append(view.window);
      const defs = svg("defs", {});
      defs.append(clip);
      const tracesGroup = svg("g", { "clip-path": "url(#wave-window-" + lane + ")" });
      chart.append(defs);
      for (let t = first; t <= last; t++) {
        chart.append(svg("line", { class:"grid", x1:x(t), x2:x(t), y1:18, y2:114 }));
        if (t > first) chart.append(svg("text", { x:x(t - 0.5), y:13, "text-anchor":"middle" }, "Flip " + t));
      }
      ["D", "E", "Q"].forEach((signal, band) => {
        const y = bit => 45 + band * 32 - bit * 16;
        const label = signal === "E" ? "Enable" : signal;
        chart.append(svg("text", { class:"name", x:2, y:y(0) - 3 }, label));
        let value = frames[first][lane][signal], startX = 62;
        function level(toX) {
          tracesGroup.append(svg("path", { class:"level", d:"M" + startX + " " + y(value) + " H" + toX,
            stroke:value ? "var(--high)" : "var(--low)" }));
        }
        for (let t = first + 1; t <= last; t++) {
          const next = frames[t][lane][signal];
          if (next === value) continue;
          const edge = x(t - 1 + (signal === "Q" ? outputEdge : inputEdge));
          level(edge);
          tracesGroup.append(svg("path", { class:"level", d:"M" + edge + " " + y(value) + " V" + y(next),
            stroke:next ? "var(--high)" : "var(--low)" }));
          startX = edge;
          value = next;
        }
        level(x(last));
      });
      const capture = orders[lane].indexOf("E") + 1;
      if (captures[lane] === capture && capture > first) {
        const edge = x(capture - 1 + inputEdge);
        tracesGroup.append(svg("line", { class:"capture", x1:edge, x2:edge, y1:17, y2:114 }));
      }
      view.cursor = svg("line", { class:"cursor", y1:17, y2:114 });
      chart.append(tracesGroup, view.cursor);
      for (let t = first + 1; t <= Math.min(last, 2); t++) {
        const target = svg("rect", { class:"capture-target", x:x(t - 1), y:0, width:x(t) - x(t - 1), height:115 });
        target.onclick = () => {
          if (revealed && !playing && position >= 2) {
            captures[lane] = t;
            render();
          }
        };
        chart.append(target);
      }
    }
    const at = x(position);
    view.window.setAttribute("width", at - 61);
    view.cursor.setAttribute("x1", at);
    view.cursor.setAttribute("x2", at);
    chart.setAttribute("aria-label", description);
    chart.classList.toggle("inspectable", !playing && position >= 2);
  }

  function render() {
    const last = frames.length - 1, step = Math.ceil(position);
    const fraction = step ? position - step + 1 : 1;
    const finishedPuzzle = position >= 2;
    const canExplore = finishedPuzzle && !playing && position === last;
    $("play").disabled = !revealed && guesses.includes(null);
    setText($("play"), !revealed ? "Reveal and replay" : playing ? "Pause" : position === last ? "Replay both" : "Play both");
    $("back").hidden = $("next").hidden = $("reset").hidden = !revealed;
    $("back").disabled = position === 0;
    $("next").disabled = position === last;
    $("explore").hidden = !canExplore;
    setText($("position"), !revealed ? "Predict both final lamps" : step ? "Flip " + step + " of " + last : "Starting state");
    lanes.forEach((view, lane) => {
      const { get, all } = view;
      const before = frames[Math.max(0, step - 1)][lane], after = frames[step][lane];
      drawBoard(view, lane, before, after, fraction);
      setText(get(".caption"), caption(before, after, fraction));
      all("[data-guess]").forEach(button => {
        button.disabled = revealed;
        button.setAttribute("aria-pressed", Number(button.dataset.guess) === guesses[lane]);
      });
      get(".prediction .choices").hidden = revealed;
      setText(get(".prediction strong"), revealed ? "Your prediction · " + guesses[lane] : "Predict final Q");
      setText(get(".verdict"), finishedPuzzle ? "Q after flip 2 · " + frames[2][lane].Q : "");
      const bits = ["D", "E", "Q"].map(signal => (signal === "E" ? "Enable" : signal) + " " +
        valueAt(before, after, signal, fraction)).join(", ");
      drawWaves(view, lane, names[lane] + " timing traces at flip " + step + ". " + bits + ".");
      get(".check").hidden = !finishedPuzzle || playing;
      const capture = orders[lane].indexOf("E") + 1, answer = captures[lane];
      all("[data-capture]").forEach(button => button.setAttribute("aria-pressed", Number(button.dataset.capture) === answer));
      setText(get(".capture-note"), answer == null ? "Choose a flip on the chart or use the buttons." : answer === capture
        ? "Yes. Enable fell on flip " + capture + " with D = " + frames[capture][lane].D + "."
        : "That flip changed D. Find where Enable went from 1 to 0.");
      all("[data-trace]").forEach(button => button.setAttribute("aria-pressed", button.dataset.trace === traces[lane]));
      const selectedEnable = fraction >= selectEdge ? after.E : before.E;
      const connected = selectedEnable ? "D" : "return";
      const shownQ = valueAt(before, after, "Q", fraction);
      const wire = traces[lane];
      setText(get(".trace-note"), wire == null ? "Which wire supplies the bit at this moment?" : wire === "return"
        ? "Q branches at the dot and returns to the upper contact. " + (connected === wire ? "The selector holds " + shownQ + " through that path." : "The selector currently takes D.")
        : "D reaches the lower contact. " + (connected === wire ? "Enable is high, so D drives Q." : "Enable is low, so the selector takes the Q return."));
    });
  }

  function stop() {
    cancelAnimationFrame(nextFrame);
    playing = false;
  }
  function play() {
    stop();
    if (position === frames.length - 1) position = 0;
    playing = true;
    lastTime = performance.now();
    render();
    function tick(now) {
      position = Math.min(frames.length - 1, position + Math.min(100, now - lastTime) * Number($("speed").value) / msPerFlip);
      lastTime = now;
      if (position === frames.length - 1) playing = false;
      render();
      if (playing) nextFrame = requestAnimationFrame(tick);
    }
    nextFrame = requestAnimationFrame(tick);
  }
  function reset() {
    stop();
    frames = [[start, start]];
    appendFlip(orders.map(order => order[0]));
    appendFlip(orders.map(order => order[1]));
    position = 0;
    revealed = false;
    guesses = [null, null];
    captures = [null, null];
    traces = [null, null];
    lanes.forEach(view => { view.chartKey = ""; });
    render();
  }
  $("play").onclick = () => {
    if (playing) { stop(); render(); return; }
    revealed = true;
    play();
  };
  $("back").onclick = () => { stop(); position = Math.max(0, Math.ceil(position) - 1); render(); };
  $("next").onclick = () => { stop(); position = Math.min(frames.length - 1, Math.floor(position) + 1); render(); };
  $("speed").oninput = () => {
    const rate = $("speed").value + "×";
    setText($("rate"), rate);
    $("speed").setAttribute("aria-valuetext", rate);
  };
  $("reset").onclick = reset;
  reset();
})();
