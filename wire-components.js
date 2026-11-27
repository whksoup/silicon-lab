"use strict";

// A compact part is a view onto ordinary, uniquely identified gates. Each
// instance therefore participates in the same event queue as its neighbours.
const WireComponents = (() => {
  const copy = value => JSON.parse(JSON.stringify(value));
  function describe(graph, ids) {
    const members = new Set(ids);
    const nodes = graph.nodes.filter(n => members.has(n.id));
    const wires = graph.wires.filter(w => members.has(w.from) && members.has(w.to));
    const inputs = new Map(), outputs = [];
    for (const n of nodes) {
      for (let pin = 0; pin < WireModel.types[n.type].inputs; pin++) {
        const wire = graph.wires.find(w => w.to === n.id && w.pin === pin);
        if (wire && members.has(wire.from)) continue;
        const key = wire ? wire.from : n.id + ":" + pin;
        if (!inputs.has(key)) {
          const source = wire && graph.nodes.find(part => part.id === wire.from);
          inputs.set(key, {label:source ? source.label : n.label + "." + (pin ? "B" : "A"), ends:[]});
        }
        inputs.get(key).ends.push({id:n.id,pin});
      }
      const destinations = graph.wires.filter(w => w.from === n.id);
      if (!destinations.length || destinations.some(w => !members.has(w.to)))
        outputs.push({label:n.label,ends:[{id:n.id,pin:-1}]});
    }
    return copy({nodes,wires,inputs:[...inputs.values()],outputs});
  }

  function nextId(graph, prefix) {
    const taken = new Set([...graph.nodes,...(graph.groups || [])].map(n => n.id));
    let suffix = 1;
    while (taken.has(prefix + suffix)) suffix++;
    return prefix + suffix;
  }
  function compact(graph, def, label, x, y) {
    const members = def.nodes.map(n => n.id);
    const group = {id:nextId(graph,"group"),type:"GROUP",label,members,
      inputs:copy(def.inputs),outputs:copy(def.outputs),
      x:x ?? Math.round(def.nodes.reduce((a,n)=>a+n.x,0)/members.length),
      y:y ?? Math.round(def.nodes.reduce((a,n)=>a+n.y,0)/members.length)};
    (graph.groups ||= []).push(group);
    return group;
  }
  function place(graph, def, x, y) {
    const instance = copy(def), ids = new Map();
    for (const n of instance.nodes) {
      const id = nextId(graph,"cell");
      ids.set(n.id,id); n.id=id; graph.nodes.push(n);
    }
    for (const wire of instance.wires)
      graph.wires.push({from:ids.get(wire.from),to:ids.get(wire.to),pin:wire.pin});
    for (const port of [...instance.inputs,...instance.outputs])
      for (const end of port.ends) end.id = ids.get(end.id);
    return compact(graph,instance,def.label,x,y);
  }
  function owner(graph,id) {
    return graph.groups?.find(g => g.members.includes(id));
  }
  function terminal(group,id,pin) {
    return (pin < 0 ? group.outputs : group.inputs)
      .find(port => port.ends.some(end => end.id === id && end.pin === pin));
  }
  function visible(graph) {
    return [...graph.nodes.filter(n => !owner(graph,n.id)),...(graph.groups || [])];
  }
  function valid(graph) {
    if (graph.groups === undefined) return true;
    if (!Array.isArray(graph.groups)) return false;
    const nodes=new Map(graph.nodes.map(n=>[n.id,n])), members=new Set(), ids=new Set(nodes.keys());
    return graph.groups.every(g=>{
      if (!g || g.type!=="GROUP" || typeof g.label!=="string" || !/^[a-z][a-z0-9]*$/i.test(g.id) ||
          ids.has(g.id) || !Number.isFinite(g.x) || !Number.isFinite(g.y) || !Array.isArray(g.members) ||
          !g.members.length || !Array.isArray(g.inputs) || !Array.isArray(g.outputs)) return false;
      ids.add(g.id);
      if (!g.members.every(id=>nodes.has(id) && !members.has(id))) return false;
      g.members.forEach(id=>members.add(id));
      return [g.inputs,g.outputs].every((ports,side)=>ports.every(p=>typeof p.label==="string" &&
        Array.isArray(p.ends) && p.ends.length && p.ends.every(e=>g.members.includes(e.id) &&
          (side===1 ? e.pin===-1 : Number.isInteger(e.pin) && e.pin>=0 && e.pin<WireModel.types[nodes.get(e.id).type].inputs))));
    });
  }
  return {describe,compact,place,owner,terminal,visible,valid};
})();
