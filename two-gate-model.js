"use strict";

// One switch changes per step. Begin each evaluation at the previous settled
// output so that the closed loop can retain its state across steps.
const TwoGateModel = (() => {
  const prepared = {
    feedback: true, ports: { B: "IN1", C: "IN2" }, output: "OUT0",
    andTop: "A", andBottom: "B", orTop: "A", orBottom: "B"
  };
  const initial = () => ({ A: 0, B: 0, C: 0, X: 0, Y: 0 });
  const sequence = ["B", "C", "C", "B", "B"];

  function flip(circuit, before, input) {
    if (!(input in circuit.ports)) throw new Error("Choose a switch wired to this circuit.");
    const state = { ...before, [input]: 1 - before[input] };
    const changes = [];
    const events = [];
    let wire = input;
    // Follow only the receiver of the changed wire. A receiving gate that
    // holds its output still gets an evaluation event, then propagation ends.
    while (wire) {
      events.push({ kind: "signal", wire, state: { ...state } });
      if (wire === "Y" && !circuit.feedback) break;
      const isOr = wire === "C" || wire === "X";
      const inputs = isOr ? ["X", "C"] : [circuit.feedback ? "Y" : "A", "B"];
      const output = isOr ? "Y" : "X";
      const [a, b] = inputs.map(pin => state[pin]);
      const from = state[output];
      const to = isOr ? a | b : a & b;
      state[output] = to;
      events.push({ kind: "gate", gate: isOr ? "OR" : "AND", inputs, output, from, to, state: { ...state } });
      if (from === to) break;
      changes.push({ wire: output, from, to });
      wire = output;
    }
    return { state, input, changes, events };
  }

  function readDiagram(data) {
    if (!Array.isArray(data?.parts) || !Array.isArray(data.connections))
      throw new Error("Choose a Wokwi diagram.json containing parts and connections.");
    const parts = new Map();
    for (const part of data.parts) {
      if (typeof part?.type !== "string" || typeof part.id !== "string" || parts.has(part.id))
        throw new Error("Each Wokwi part needs a unique ID and a type.");
      parts.set(part.id, part);
    }
    const unique = type => {
      const matches = data.parts.filter(part => part.type === type);
      if (matches.length !== 1) throw new Error("Use one AND, one OR, and one pair of Tiny Tapeout input/output blocks.");
      return matches[0].id;
    };
    const and = unique("wokwi-gate-and-2"), or = unique("wokwi-gate-or-2");
    const ttIn = unique("board-tt-block-input"), ttOut = unique("board-tt-block-output");
    if (data.parts.filter(p => p.type.startsWith("wokwi-gate-")).length !== 2)
      throw new Error("This pilot accepts exactly two gates. The downloadable example is ready to edit.");

    // Wire row order and direction are arbitrary. Walk each electrical net,
    // including junctions and fan-out, before interpreting any gate pins.
    const neighbors = new Map();
    for (const row of data.connections) {
      if (!Array.isArray(row) || !row.slice(0, 2).every(p => typeof p === "string" && parts.has(p.split(":")[0])) || row.length < 2)
        throw new Error("A wire in this diagram has a missing endpoint.");
      const [a, b] = row;
      if (!neighbors.has(a)) neighbors.set(a, []);
      if (!neighbors.has(b)) neighbors.set(b, []);
      neighbors.get(a).push(b);
      neighbors.get(b).push(a);
    }
    function terminals(start) {
      const pins = new Set([start]);
      for (const pin of pins) {
        for (const next of neighbors.get(pin) || []) pins.add(next);
      }
      return [...pins].filter(pin => parts.get(pin.split(":")[0]).type !== "wokwi-junction");
    }
    const x = and + ":OUT", y = or + ":OUT";
    const topNet = terminals(x), outputNet = terminals(y);
    const orInput = ["A", "B"].find(pin => topNet.includes(or + ":" + pin));
    const outPins = outputNet.filter(pin => pin.startsWith(ttOut + ":") && /^OUT[0-7]$/.test(pin.split(":")[1]));
    const layoutError = () => new Error("Wire AND.OUT into one OR input and OR.OUT into a Tiny Tapeout output. Drive each remaining input from its own switch, or return OR.OUT to one AND input.");
    if (!orInput || topNet.length !== 2 || outPins.length !== 1) throw layoutError();
    const other = pin => pin === "A" ? "B" : "A";
    const feedbackPin = ["A", "B"].find(pin => outputNet.includes(and + ":" + pin));
    if (outputNet.length !== (feedbackPin ? 3 : 2)) throw layoutError();
    function inputPort(pin) {
      const net = terminals(pin);
      const input = net.find(p => p.startsWith(ttIn + ":") && /^IN[0-7]$/.test(p.split(":")[1]));
      if (!input || net.length !== 2) throw layoutError();
      return input.split(":")[1];
    }
    const andTop = feedbackPin || "A";
    const ports = {};
    if (!feedbackPin) ports.A = inputPort(and + ":" + andTop);
    ports.B = inputPort(and + ":" + other(andTop));
    ports.C = inputPort(or + ":" + other(orInput));
    if (new Set(Object.values(ports)).size !== Object.keys(ports).length) throw layoutError();
    return { feedback: !!feedbackPin, ports, output: outPins[0].split(":")[1],
      andTop, andBottom: other(andTop), orTop: orInput, orBottom: other(orInput) };
  }
  return { prepared, initial, sequence, flip, readDiagram };
})();
