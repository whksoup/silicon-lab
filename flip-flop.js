"use strict";

(() => {
  const $ = id => document.getElementById(id);
  // Teaching positions on a 0–100 timeline. The two D edits are strictly
  // ordered around the edge; the same event stream drives both devices.
  const when = { before:24, rise:32, after:40, compare:48, fall:64, nextRise:88, end:100 };
  const stops = [0, when.before, when.rise, when.after, when.fall, when.nextRise, when.end];
  const labels = ["Start", "D just before the rise", "First rising edge", "D just after the rise",
    "Falling edge", "Next rising edge"];
  let before = 0, after = 1, run, position = 0, destination = 0;
  let playing = false, animation = 0, lastTime = 0;
  const saved = new Set();

  function buildRun() {
    const events = [{ at:0, clk:0, d:0, ff:0, latch:0 }];
    function record(at, inputs) {
      const previous = events.at(-1);
      const state = { ...previous, ...inputs, at };
      if (!previous.clk && state.clk) state.ff = state.d;
      if (state.clk) state.latch = state.d;
      events.push(state);
    }
    record(when.before, { d:before });
    record(when.rise, { clk:1 });
    record(when.after, { d:after });
    record(when.fall, { clk:0 });
    record(when.nextRise, { clk:1 });
    return events;
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  function createDevice(flipFlop) {
    const card = $("device-template").content.firstElementChild.cloneNode(true);
    const get = selector => card.querySelector(selector);
    const title = flipFlop ? "Rising-edge flip-flop" : "Active-high D latch";
    setText(get("h2"), title);
    card.setAttribute("aria-label", title);
    get(".clock-pin").toggleAttribute("hidden", !flipFlop);
    setText(get(".control-label"), flipFlop ? "CLK" : "EN");
    $("devices").append(card);
    return { card, mode:get(".mode"), note:get(".device-note"), data:get("[data-signal=d]"),
      clock:get("[data-signal=clk]"), output:get("[data-signal=output]"), lamp:get(".lamp-value") };
  }
  const ff = createDevice(true), latch = createDevice(false);

  function drawDevice(view, state, isFlipFlop) {
    const q = isFlipFlop ? state.ff : state.latch;
    const sampled = (state.at === when.rise || state.at === when.nextRise) && position - state.at < 4;
    view.data.classList.toggle("high", !!state.d);
    view.clock.classList.toggle("high", !!state.clk);
    view.output.classList.toggle("high", !!q);
    setText(view.data.querySelector("tspan"), String(state.d));
    setText(view.clock.querySelector("tspan"), String(state.clk));
    setText(view.lamp, String(q));
    view.card.classList.toggle("sampling", isFlipFlop ? sampled : !!state.clk);
    setText(view.mode, isFlipFlop ? (sampled ? "Sampling" : "Holding") : (state.clk ? "Open" : "Holding"));
    let message;
    if (isFlipFlop) {
      message = position < when.rise ? "Q = 0. Waiting for the first rising edge."
        : "Q = " + q + ". Sampled D at the " + (position < when.nextRise ? "first" : "second") + " rising edge.";
    } else {
      message = "Q = " + q + (state.clk ? ". CLK is high, so Q follows D." : ". CLK is low, so the latch holds its bit.");
    }
    setText(view.note, message);
  }

  function explanation(index, state) {
    switch (index) {
      case 0: return "Both outputs start low. Play the first edge or flip a D switch to try a different timing.";
      case 1: return "D is " + state.d + " before the edge. With CLK still low, both devices hold 0.";
      case 2: return "CLK rises from 0 to 1. The flip-flop captures D = " + state.d + " and the latch opens.";
      case 3: return "CLK is still high. The flip-flop holds the " + state.ff + " it sampled at the rise. The open latch reads D = " + state.latch + ".";
      case 4: return "CLK falls. The latch closes on " + state.latch + ". The flip-flop keeps its earlier " + state.ff + ".";
      case 5: return "At the second rising edge, the flip-flop samples D = " + state.d + ". The latch opens again. Both outputs now read " + state.ff + ".";
    }
  }

  const svgNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, text) {
    const element = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    if (text != null) element.textContent = text;
    return element;
  }
  const chart = $("waves");
  let chartWidth, left, right, windowRect, cursor;
  const x = time => left + (right - left) * time / when.end;

  function drawChart() {
    chartWidth = Math.max(280, Math.round(chart.getBoundingClientRect().width));
    left = chartWidth < 480 ? 97 : 118;
    right = chartWidth - 14;
    chart.setAttribute("viewBox", "0 0 " + chartWidth + " 226");
    chart.replaceChildren();
    const defs = svg("defs", {});
    const clip = svg("clipPath", { id:"played-window" });
    windowRect = svg("rect", { x:left - 9, y:25, height:196 });
    clip.append(windowRect);
    defs.append(clip);
    chart.append(defs);
    for (const [start, end] of [[when.rise, when.fall], [when.nextRise, when.end]]) {
      chart.append(svg("rect", { x:x(start), y:27, width:x(end) - x(start), height:190, fill:"#edf4e9" }));
    }
    for (const [at, label] of [[when.rise,"First rise"], [when.nextRise,"Next rise"]]) {
      chart.append(svg("line", { class:"edge-guide", x1:x(at), x2:x(at), y1:22, y2:218 }));
      chart.append(svg("text", { class:"edge-label", x:x(at), y:17, "text-anchor":"middle" }, label));
    }
    const played = svg("g", { "clip-path":"url(#played-window)" });
    const signals = [["clk","CLK"], ["d","D"], ["ff","Flip-flop Q"], ["latch","Latch Q"]];
    signals.forEach(([signal, label], i) => {
      const lowY = 64 + i * 49;
      const y = bit => lowY - bit * 19;
      chart.append(svg("text", { class:"signal-name", x:10, y:lowY - 4 }, label));
      chart.append(svg("line", { class:"grid", x1:left - 9, x2:right, y1:lowY + 10, y2:lowY + 10 }));
      let bit = run[0][signal], startX = left - 9;
      let planned = "M" + startX + " " + y(bit);
      function line(d, value) {
        played.append(svg("path", { class:"wave" + (value ? " high" : ""), d, "data-trace":signal }));
      }
      for (const state of run.slice(1)) {
        if (state[signal] === bit) continue;
        const at = x(state.at);
        line("M" + startX + " " + y(bit) + " H" + at, bit);
        line("M" + at + " " + y(bit) + " V" + y(state[signal]), state[signal]);
        planned += " H" + at + " V" + y(state[signal]);
        startX = at;
        bit = state[signal];
      }
      line("M" + startX + " " + y(bit) + " H" + right, bit);
      if (signal === "clk" || signal === "d") {
        chart.append(svg("path", { class:"planned", d:planned + " H" + right }));
      }
    });
    cursor = svg("line", { class:"cursor", y1:25, y2:218 });
    chart.append(played, cursor);
    drawCursor();
  }
  function drawCursor() {
    const here = x(position);
    windowRect.setAttribute("width", here - left + 9);
    cursor.setAttribute("x1", here);
    cursor.setAttribute("x2", here);
  }

  function rememberComparison() {
    const key = before + "/" + after;
    if (saved.has(key)) return;
    const sample = run.find(state => state.at === when.after);
    saved.add(key);
    const row = $("trials").insertRow();
    for (const bit of [before, after, sample.ff, sample.latch]) {
      const cell = row.insertCell();
      cell.textContent = bit;
      cell.dataset.bit = bit;
    }
    const revisit = document.createElement("button");
    revisit.textContent = "Revisit";
    revisit.setAttribute("aria-label", "Revisit D " + before + " before and " + after + " after");
    const trialBefore = before, trialAfter = after;
    revisit.onclick = () => {
      applySettings(trialBefore, trialAfter);
      seek(when.compare);
    };
    row.insertCell().append(revisit);
    $("trials-panel").hidden = false;
  }

  function render() {
    const index = run.findLastIndex(event => event.at <= position);
    const state = run[index];
    drawCursor();
    drawDevice(ff, state, true);
    drawDevice(latch, state, false);
    $("playhead").value = position;
    $("playhead").setAttribute("aria-valuetext", labels[index] + ". Flip-flop Q " + state.ff + ", latch Q " + state.latch);
    chart.setAttribute("aria-label", labels[index] + ". CLK " + state.clk + ", D " + state.d + ", flip-flop Q " + state.ff + ", latch Q " + state.latch + ".");
    setText($("moment"), labels[index]);
    setText($("explanation"), explanation(index, state));
    $("previous").disabled = position <= 0;
    $("next").disabled = position >= when.end;
    let action = "Play first edge";
    if (playing) action = "Pause";
    else if (position >= when.end) action = "Replay";
    else if (position >= when.nextRise) action = "Finish replay";
    else if (position >= when.compare) action = "Continue to next rise";
    else if (position > 0) action = "Play to comparison";
    setText($("play"), action);
    if (position >= when.after) rememberComparison();
  }

  function stop() {
    cancelAnimationFrame(animation);
    playing = false;
  }
  function seek(time) {
    stop();
    position = Math.max(0, Math.min(time, when.end));
    render();
  }
  function tick(now) {
    // Returning to a backgrounded page resumes the same teaching moment.
    const elapsed = Math.min(100, now - lastTime);
    lastTime = now;
    position = Math.min(destination, position + elapsed * Number($("speed").value) / 85);
    if (position >= destination) playing = false;
    render();
    if (playing) animation = requestAnimationFrame(tick);
  }
  function playTo(target) {
    stop();
    destination = target;
    playing = true;
    lastTime = performance.now();
    render();
    animation = requestAnimationFrame(tick);
  }
  function applySettings(nextBefore, nextAfter) {
    stop();
    before = nextBefore;
    after = nextAfter;
    for (const [id, value] of [["before",before], ["after",after]]) {
      $(id).setAttribute("aria-checked", String(!!value));
      setText($(id).querySelector("b"), String(value));
    }
    run = buildRun();
    drawChart();
  }
  function toggle(which) {
    position = when.before - 6;
    applySettings(which === "before" ? 1 - before : before, which === "after" ? 1 - after : after);
    playTo(when.compare);
  }

  $("before").onclick = () => toggle("before");
  $("after").onclick = () => toggle("after");
  $("play").onclick = () => {
    if (playing) { stop(); render(); return; }
    if (position >= when.end) position = 0;
    playTo(position < when.compare ? when.compare : when.end);
  };
  $("previous").onclick = () => seek(stops.findLast(time => time < position) ?? 0);
  $("next").onclick = () => seek(stops.find(time => time > position) ?? when.end);
  $("playhead").oninput = () => seek(Number($("playhead").value));
  $("speed").oninput = () => {
    const speed = $("speed").value + "×";
    setText($("rate"), speed);
    $("speed").setAttribute("aria-valuetext", speed);
  };
  function scrub(event) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(chart.getScreenCTM().inverse());
    const onEvent = stops.find(time => Math.abs(x(time) - point.x) <= 2);
    seek(onEvent ?? (point.x - left) * when.end / (right - left));
  }
  chart.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    chart.setPointerCapture(event.pointerId);
    scrub(event);
  };
  chart.onpointermove = event => { if (chart.hasPointerCapture(event.pointerId)) scrub(event); };
  $("reset").onclick = () => {
    position = 0;
    saved.clear();
    $("trials").replaceChildren();
    $("trials-panel").hidden = true;
    applySettings(0, 1);
    render();
  };
  applySettings(before, after);
  render();
  new ResizeObserver(() => {
    if (Math.round(chart.getBoundingClientRect().width) !== chartWidth) drawChart();
  }).observe(chart);
})();
