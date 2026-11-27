"use strict";

// A small, buildless logic simulator. Wires run from a component output to a
// component input; pin numbers are zero-based and wires may fan out.
const WireModel = (() => {
  const types = Object.freeze({
    SWITCH: { inputs: 0, output: true, rule: "Set by the user." },
    BUTTON: { inputs: 0, output: true, rule: "Set by the user." },
    LAMP: { inputs: 1, output: false, rule: "On when its input is high." },
    NOT: { inputs: 1, output: true, rule: "High when its input is low." },
    AND: { inputs: 2, output: true, rule: "High only when both inputs are high." },
    OR: { inputs: 2, output: true, rule: "High when either input or both inputs are high." },
    NAND: { inputs: 2, output: true, rule: "High unless both inputs are high." },
    NOR: { inputs: 2, output: true, rule: "High only when both inputs are low." },
    XOR: { inputs: 2, output: true, rule: "High when exactly one input is high." },
    XNOR: { inputs: 2, output: true, rule: "High when both inputs have the same value." }
  });

  function prepare(graph) {
    if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.wires))
      throw new Error("A circuit needs nodes and wires arrays.");
    const nodes = new Map();
    for (const node of graph.nodes) {
      if (!node || (typeof node.id !== "string" && typeof node.id !== "number") || nodes.has(node.id))
        throw new Error("Each circuit node needs a unique ID.");
      if (!types[node.type]) throw new Error(`Unknown component type: ${node.type}`);
      nodes.set(node.id, node);
    }
    const incoming = new Map(), outgoing = new Map();
    for (const id of nodes.keys()) { incoming.set(id, []); outgoing.set(id, []); }
    for (const wire of graph.wires) {
      if (!wire || !nodes.has(wire.from) || !nodes.has(wire.to) || !Number.isInteger(wire.pin))
        throw new Error("Each wire needs valid from/to node IDs and a zero-based pin.");
      const source = nodes.get(wire.from), target = nodes.get(wire.to);
      if (!types[source.type].output || wire.pin < 0 || wire.pin >= types[target.type].inputs)
        throw new Error("A wire must connect an output to a valid input pin.");
      if (incoming.get(wire.to).some(edge => edge.pin === wire.pin))
        throw new Error("Each input pin can have only one wire.");
      const edge = { from: wire.from, to: wire.to, pin: wire.pin };
      incoming.get(wire.to).push(edge);
      outgoing.get(wire.from).push(edge);
    }
    // Input order and fan-out order must not depend on the JSON wire order.
    for (const edges of outgoing.values()) edges.sort((a, b) => String(a.to).localeCompare(String(b.to)) || a.pin - b.pin);
    for (const edges of incoming.values()) edges.sort((a, b) => a.pin - b.pin || String(a.from).localeCompare(String(b.from)));
    return { nodes, incoming, outgoing };
  }

  function gateValue(type, inputs) {
    const [a, b] = inputs;
    switch (type) {
      case "NOT": return a === null ? null : 1 - a;
      case "AND": return a === 0 || b === 0 ? 0 : a === 1 && b === 1 ? 1 : null;
      case "OR": return a === 1 || b === 1 ? 1 : a === 0 && b === 0 ? 0 : null;
      case "NAND": return a === 0 || b === 0 ? 1 : a === 1 && b === 1 ? 0 : null;
      case "NOR": return a === 1 || b === 1 ? 0 : a === 0 && b === 0 ? 1 : null;
      case "XOR": return a === null || b === null ? null : a ^ b;
      case "XNOR": return a === null || b === null ? null : 1 - (a ^ b);
    }
    return null;
  }

  function run(graph, previousValues, changedId, bit, initializing, evaluateAll = false) {
    const model = prepare(graph), values = {};
    for (const id of model.nodes.keys()) values[id] = previousValues && id in previousValues ? previousValues[id] : null;
    if (initializing) {
      for (const [id, node] of model.nodes) if (node.type === "SWITCH" || node.type === "BUTTON") values[id] = 0;
    } else if (!evaluateAll) {
      const source = model.nodes.get(changedId);
      if (!source || (source.type !== "SWITCH" && source.type !== "BUTTON"))
        throw new Error("Only a switch or button can be driven.");
      if (bit !== 0 && bit !== 1) throw new Error("A switch value must be 0 or 1.");
    }

    const events = [], queue = [], pinState = new Map();
    for (const [id, node] of model.nodes) {
      const pins = Array(types[node.type].inputs).fill(null);
      if (!initializing && previousValues) {
        for (const edge of model.incoming.get(id)) pins[edge.pin] = previousValues[edge.from] ?? null;
      }
      pinState.set(id, pins);
    }
    let status = "stable", visits = 0;
    const maxVisits = Math.max(2000, model.nodes.size * Math.max(1, graph.wires.length) * 80);
    const gateChanges = [], seenStates = new Map();
    const unchecked = new Set();
    const scheduled = new Map();
    function emit(id, from, value) {
      if (from !== value) queue.push({ kind: "signal", id, from, value });
    }
    function scheduleGate(id, pin) {
      if (!scheduled.has(id)) scheduled.set(id, new Set());
      scheduled.get(id).add(pin);
    }
    function flushScheduled() {
      for (const [id, pins] of scheduled) queue.push({ kind: "evaluate", id, via: pins.size === 1 ? [...pins][0] : null });
      scheduled.clear();
    }
    function stateKey() {
      const valueKey = [...model.nodes.keys()].sort((a,b)=>String(a).localeCompare(String(b))).map(id => `${String(id)}=${values[id]}`).join("|");
      const pinsKey = [...model.nodes.keys()].sort((a,b)=>String(a).localeCompare(String(b))).map(id => `${String(id)}:${pinState.get(id).join(",")}`).join("|");
      const queueKey = queue.map(task => task.kind === "signal" ? `s:${String(task.id)}:${task.from}:${task.value}` : `g:${String(task.id)}:${task.via}`).join("|");
      return `${valueKey}#${pinsKey}#${queueKey}#${unchecked.size}`;
    }
    function markUnstable(roots) {
      const changing = new Set(roots), affected = new Set(), pending = [...changing];
      while (pending.length) {
        const id = pending.pop();
        if (affected.has(id)) continue;
        affected.add(id);
        for (const edge of model.outgoing.get(id) || []) pending.push(edge.to);
      }
      for (const id of affected) {
        const node = model.nodes.get(id);
        if (node && node.type !== "SWITCH" && node.type !== "BUTTON") values[id] = null;
      }
      // A fixed input can determine a downstream gate even while its other input oscillates.
      const waiting = [...affected].filter(id => !changing.has(id));
      for (let i = 0; i < waiting.length; i++) {
        const id = waiting[i], node = model.nodes.get(id);
        if (values[id] !== null) continue;
        const pins = Array(types[node.type].inputs).fill(null);
        for (const wire of model.incoming.get(id)) pins[wire.pin] = values[wire.from];
        const value = node.type === "LAMP" ? pins[0] : gateValue(node.type,pins);
        if (value === null) continue;
        values[id] = value;
        for (const wire of model.outgoing.get(id)) if (!changing.has(wire.to)) waiting.push(wire.to);
      }
      status = "unstable";
    }
    function enqueueSourceChange(id, value) {
      const from = values[id];
      values[id] = value;
      emit(id, from, value);
    }

    if (evaluateAll) {
      for (const [id,node] of model.nodes) {
        const type = types[node.type];
        if (!type.inputs) {
          values[id] = values[id] === 1 ? 1 : 0;
          queue.push({kind:"signal",id,from:values[id],value:values[id]});
        } else if (type.output) {
          unchecked.add(id);
        } else if (!model.incoming.get(id).length) {
          if (values[id] !== null) events.push({kind:"lamp",id,from:values[id],value:null});
          values[id] = null;
        }
      }
    } else if (initializing) {
      // All controls begin low; enqueue in ID order for reproducible startup.
      [...model.nodes.keys()].filter(id => {
        const type = model.nodes.get(id).type;
        return type === "SWITCH" || type === "BUTTON";
      }).sort((a, b) => String(a).localeCompare(String(b))).forEach(id => {
        values[id] = null;
        enqueueSourceChange(id, 0);
      });
    } else enqueueSourceChange(changedId, bit);

    while ((queue.length || unchecked.size) && visits++ < maxVisits) {
      // Also inspect disconnected gates and feedback-only sections.
      if (!queue.length) queue.push({kind:"evaluate",id:unchecked.values().next().value,via:null});
      const key = stateKey();
      if (seenStates.has(key)) {
        const cycleStart = seenStates.get(key);
        markUnstable(gateChanges.slice(cycleStart));
        break;
      }
      seenStates.set(key, gateChanges.length);
      const task = queue.shift();
      if (task.kind === "signal") {
        events.push({ kind: "signal", id: task.id, from: task.from, value: task.value });
        for (const edge of model.outgoing.get(task.id)) {
          const target = model.nodes.get(edge.to);
          pinState.get(edge.to)[edge.pin] = task.value;
          if (target.type === "LAMP") {
            const from = values[edge.to], value = task.value;
            values[edge.to] = value;
            events.push({ kind: "lamp", id: edge.to, from, value });
          } else {
            scheduleGate(edge.to, edge.pin);
          }
        }
        flushScheduled();
      } else {
        const node = model.nodes.get(task.id), inputs = pinState.get(task.id).slice(), from = values[task.id];
        const value = gateValue(node.type, inputs);
        const firstCheck = unchecked.delete(task.id);
        events.push({ kind: "gate", id: task.id, inputs, from, value, via: task.via });
        values[task.id] = value;
        if (from !== value) {
          gateChanges.push(task.id);
          emit(task.id, from, value);
        } else if (firstCheck) queue.push({kind:"signal",id:task.id,from,value});
      }
    }
    if (status !== "unstable" && queue.length) {
      const roots = new Set(queue.map(task => task.id));
      for (const id of gateChanges.slice(-Math.max(1, model.nodes.size))) roots.add(id);
      markUnstable(roots);
    }
    if (status !== "unstable" && [...model.nodes.keys()].some(id => values[id] === null ||
      pinState.get(id).some((value, pin) => value === null && model.incoming.get(id).some(edge => edge.pin === pin)) ||
      Array.from({ length: types[model.nodes.get(id).type].inputs }, (_, pin) => pin).some(pin => !model.incoming.get(id).some(edge => edge.pin === pin)))) status = "incomplete";
    return { values, status, events };
  }

  function initialize(graph) { return run(graph, null, null, null, true); }
  function drive(graph, previousValues, id, bit) { return run(graph, previousValues, id, bit, false); }
  function evaluate(graph, values) { return run(graph, values, null, null, false, true); }
  return { types, initialize, drive, evaluate };
})();
