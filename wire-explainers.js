"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const model = WireModel;
  const board = $("wx-board"), viewport = $("wx-viewport");
  const storeKey = "silicon-lab.wire-explainers.v1";
  const boardsKey = "silicon-lab.wire-boards.v1";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let undo = [], redo = [];
  let graph, selected = null, firstPin = null;
  let camera, wireGesture, library, activeId, drag = null, suppressClick = false;
  const sessions = new Map();
  let historyIndex = null;
  let multiple = false, returning = false;
  let storedLibrary=null;
  const unsavedBoards=new Set();
  const groupOwner = id => WireComponents.owner(graph,id);
  const visibleNodes = () => WireComponents.visible(graph);
  const displayValues = () => historyIndex === null ? values : history[historyIndex].values;
  const wireValue = w => historyIndex === null ? delivered.get(edgeKey(w)) : displayValues()[w.from];
  let values = {}, delivered = new Map(), history = [], status, playback = null;
  let held = null, releaseAfterFlip = null, raf = 0;
  let spaceTarget = null, facePointer = null;
  const parts = [
    ["SWITCH", "Switch"], ["BUTTON", "Pushbutton"], ["LAMP", "Lamp"],
    ...["AND","OR","NOT","NAND","NOR","XOR","XNOR"].map(type => [type, type])
  ];
  const edgeKey = wire => wire.to + ":" + wire.pin;
  const newBoardId=()=>"board-"+(crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"));
  const nodeById = id => graph.nodes.find(part => part.id === id) || graph.groups?.find(g=>g.id===id);
  const selectedIds = () => selected?.nodes || (selected?.node ? [selected.node] : []);
  function selectParts(ids) {
    selected = ids.length > 1 ? {nodes:ids} : ids.length ? {node:ids[0]} : null;
  }
  const name = id => nodeById(id).label;
  const bit = value => value == null ? "?" : String(value);
  const tone = value => value === 1 ? "one" : value === 0 ? "zero" : "unknown";
  const isGate = type => type !== "GROUP" && model.types[type].inputs > 0 && model.types[type].output;
  const message = text => { $("wx-message").textContent = text; };
  const pinName = (id, pin) => model.types[nodeById(id).type].inputs === 1 ? "IN" : (pin ? "B" : "A");
  function inputAddress(id,pin) {
    const group=groupOwner(id), terminal=group && WireComponents.terminal(group,id,pin);
    return terminal ? group.label+"."+terminal.label : name(id)+"."+pinName(id,pin);
  }
  const buildHelp = "Tap a pin, then a highlighted pin to connect. Tap the first pin again to cancel. You can also drag a wire.";
  function report() {
    if (!graph.nodes.length) return "Add a switch and a lamp to start a circuit.";
    if (status === "unstable") return "The circuit did not settle. Oscillating signals are marked ?.";
    if (status === "incomplete") return "Check open inputs or unresolved feedback. A ? means the value is unknown.";
    return "Stable. Press a switch or hold a pushbutton to trace a change.";
  }

  function preset(which) {
    const nodes = [], wires = [];
    const add = (id, type, label, x, y) => nodes.push({ id, type, label, x, y });
    const link = (from, to, pin = 0) => wires.push({ from, to, pin });
    if (which === "loop") {
      add("b","SWITCH","B",96,170); add("c","SWITCH","C",96,295);
      add("x","AND","X",330,150); add("y","OR","Y",565,150); add("light","LAMP","Lamp",777,150);
      link("y","x",0); link("b","x",1); link("x","y",0); link("c","y",1); link("y","light");
    } else if (which === "puzzle") {
      add("d","SWITCH","D",95,105); add("e","SWITCH","Enable",95,283);
      add("g7","OR","G7",322,105); add("g8","OR","G8",322,283);
      add("g9","OR","G9",574,105); add("g10","OR","G10",574,283);
      add("q","LAMP","Q",789,105); add("nq","LAMP","!Q",789,283);
      link("d","g7"); link("e","g7",1); link("g7","g8"); link("e","g8",1);
      link("g7","g9"); link("g10","g9",1); link("g9","g10"); link("g8","g10",1);
      link("g9","q"); link("g10","nq");
    }
    return { nodes, wires, preset:which };
  }

  function validGraph(saved) {
    try {
      if (!saved || !Array.isArray(saved.nodes) || !Array.isArray(saved.wires)) return false;
      const valid = saved.nodes.every(n => /^[a-z][a-z0-9]*$/i.test(n.id) &&
        typeof n.label === "string" && n.label.length <= 24 && Object.hasOwn(model.types, n.type) &&
        Number.isFinite(n.x) && Number.isFinite(n.y));
      if (!valid || !WireComponents.valid(saved)) return false;
      model.initialize(saved);
      return true;
    } catch { return false; }
  }
  function loadLibrary() {
    let original;
    try {
      try {storedLibrary=localStorage.getItem(boardsKey);} catch { /* Try the current history entry. */ }
      const data = window.history.state?.wireLibrary || JSON.parse(storedLibrary);
      if (data?.boards?.length && data.boards.every(b=>typeof b.id==="string" && typeof b.name==="string" && validGraph(b.graph))) {
        returning=true;
        for(const b of data.boards) {
          WireWorkshop.restoreFeedbackRuns(b.graph);
          WireWorkshop.updateCounterNames(b.graph);
        }
        if (!data.boards.some(b=>b.id===data.active)) data.active = data.boards[0].id;
        return data;
      }
    } catch { /* Individual browsers may disable storage. */ }
    try { original = JSON.parse(localStorage.getItem(storeKey)); } catch { /* Start with the example. */ }
    const legacy=validGraph(original);
    returning=legacy;
    if(legacy) WireWorkshop.updateCounterNames(original);
    return {active:"board-1",boards:[{id:"board-1",name:legacy?"Board 1":"Light a lamp",graph:legacy?original:WireWorkshop.starter("lamp")}]};
  }
  function circuitKey() {
    // Older versions can edit the graph without updating a newer checkpoint.
    return JSON.stringify([graph.nodes.map(n=>[n.id,n.type]),graph.wires.map(w=>[w.from,w.to,w.pin])]);
  }
  // A classroom link may open another attempt in a second tab. Merge its
  // boards before writing our active attempt back to the shared library.
  function syncLibrary() {
    const raw=localStorage.getItem(boardsKey);
    if(!raw || raw===storedLibrary) return;
    const incoming=JSON.parse(raw);
    if(!Array.isArray(incoming?.boards)) return;
    for(const entry of incoming.boards) {
      if(entry.id===activeId || unsavedBoards.has(entry.id) || !validGraph(entry.graph)) continue;
      const i=library.boards.findIndex(b=>b.id===entry.id);
      if(i<0) library.boards.push(entry);
      else if(JSON.stringify(library.boards[i])!==JSON.stringify(entry)) {
        library.boards[i]=entry;sessions.delete(entry.id);
      }
    }
    Object.assign(library.lastLessonBoard ||= {},incoming.lastLessonBoard);
    for(const def of incoming.components || []) {
      if(!(library.components ||= []).some(d=>JSON.stringify(d)===JSON.stringify(def))) library.components.push(def);
    }
    storedLibrary=raw;
    showBoards();showLibrary();
  }
  function save() {
    const entry=library.boards.find(b=>b.id===activeId);
    entry.graph = graph;
    // The animation illustrates an already computed transition. Checkpoint its
    // settled end and evidence together, even if the page closes mid-edge.
    let settled=playback?.returnValues || playback?.result.values || values;
    let settledStatus=playback?.returnStatus || playback?.result.status || status;
    const rows=history.slice();
    function record(id,target,before,after) {
      rows.push({id,target,before,values:after,action:name(id)+" → "+target});
    }
    if(playback?.id && !playback.replay) record(playback.id,playback.target,playback.before,settled);
    const release=held || releaseAfterFlip;
    if(release && settled[release]===1) {
      const result=model.drive(graph,settled,release,0);
      record(release,0,settled,result.values);
      settled=result.values; settledStatus=result.status;
    }
    entry.simulation={circuit:circuitKey(),values:settled,status:settledStatus,history:rows};
    library.active=activeId;unsavedBoards.add(activeId);
    const markLatest=()=>{if(graph.lesson) (library.lastLessonBoard ||= {})[graph.lesson]=activeId;};
    try {
      syncLibrary();markLatest();
      const raw=JSON.stringify(library);
      localStorage.setItem(boardsKey,raw);storedLibrary=raw;unsavedBoards.clear();
      $("wx-save-warning").hidden=true;
      if(window.history.state?.wireLibrary) {
        const state={...window.history.state};delete state.wireLibrary;window.history.replaceState(state,"");
      }
    } catch {
      markLatest();$("wx-save-warning").hidden=false;
      try {window.history.replaceState({...window.history.state,wireLibrary:library},"");} catch { /* The live board remains editable. */ }
    }
  }
  function restoreSignals(entry) {
    resetSignals();
    const sim=entry.simulation;
    const valid=v=>v && graph.nodes.every(n=>[0,1,null].includes(v[n.id]));
    if(!sim || sim.circuit!==circuitKey() || !valid(sim.values) || !Array.isArray(sim.history) || !sim.history.length ||
      !sim.history.every(row=>row && valid(row.values) && typeof row.action==="string" &&
        (!row.id || (nodeById(row.id) && valid(row.before))))) return;
    values={...sim.values}; status=sim.status; history=sim.history.slice(); syncWires();
  }
  function updateAfterEdit(kind) {
    historyIndex=null;
    if (kind === "preset") resetSignals();
    if (kind === "wiring") {
      if(graph.runs?.length) graph.runStart=graph.runs.length;
      const result = model.evaluate(graph,values);
      values=result.values; status=result.status; syncWires();
      history=[{action:"Wiring changed",values:{...values}}];
      $("wx-log").replaceChildren();
    }
    firstPin=null;
    save(); render();
  }
  function commit(before, kind = "wiring") {
    undo.push({graph:before,kind});
    if (undo.length > 80) undo.shift();
    redo.length = 0;
    if (kind !== "preset") graph.preset = "custom";
    updateAfterEdit(kind);
  }
  function travelHistory(source, destination) {
    if (!source.length) return;
    prepareEdit();
    const edit=source.pop();
    destination.push({graph:JSON.stringify(graph),kind:edit.kind});
    const previous=graph;
    graph = JSON.parse(edit.graph);
    if(edit.kind==="layout") {
      graph.runs=previous.runs;graph.runStart=previous.runStart;
    }
    selected = firstPin = null;
    updateAfterEdit(edit.kind); message(buildHelp);
  }
  function syncWires() {
    delivered = new Map(graph.wires.map(wire => [edgeKey(wire), values[wire.from]]));
  }
  function resetSignals() {
    cancelAnimationFrame(raf);
    playback = held = releaseAfterFlip = null;
    historyIndex=null;
    const initial = WireWorkshop.initialize(graph);
    values = { ...initial.values }; status = initial.status;
    syncWires();
    const start = graph.starter ? "Start" : graph.lesson==="shift" ? "Start · two zeros clocked in" : graph.lesson==="counter" ? "Start · 00 loaded" : "Start";
    history = [{ action:start, values:{ ...values } }];
    $("wx-log").replaceChildren();
  }

  function S(tag, attrs = {}, text) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function socketPosition(part,row,output) {
    if(part.type==="GROUP") {
      const ports=output?part.outputs:part.inputs;
      return {x:part.x+(output?76:-76),y:part.y+(row-(ports.length-1)/2)*25};
    }
    return {x:part.x+(output?54:-54),y:part.y+(output || model.types[part.type].inputs===1 ? 0 : row?14:-14)};
  }
  function port(part, pin, internal=false) {
    const group=!internal && groupOwner(part.id);
    if(!group) return socketPosition(part,pin,pin<0);
    const ports=pin<0?group.outputs:group.inputs;
    return socketPosition(group,ports.indexOf(WireComponents.terminal(group,part.id,pin)),pin<0);
  }
  function route(wire, members=null) {
    const source = nodeById(wire.from), target = nodeById(wire.to);
    const a = port(source,-1,!!members), b = port(target,wire.pin,!!members);
    const group=!members && groupOwner(wire.to);
    const input=group ? group.inputs.indexOf(WireComponents.terminal(group,wire.to,wire.pin)) : wire.pin;
    return routeBetween(a,b,input,members || visibleNodes());
  }
  function routeBetween(a,b,pin,obstacles) {
    const start = [a.x,a.y], finish = [b.x,b.y];
    const out = a.x+23, approach = b.x-(pin ? 36 : 18);
    const viaLane = y => [start,[out,a.y],[out,y],[approach,y],[approach,b.y],finish];
    let points;
    if (b.x - a.x >= 40) {
      const middle = Math.round((a.x + b.x) / 2) + (pin ? 9 : -9);
      points = [start,[middle,a.y],[middle,b.y],finish];
    } else {
      const sameRow = Math.abs(a.y - b.y) < 60;
      const lane = sameRow ? Math.min(a.y,b.y) - 76 - pin * 10 : Math.round((a.y + b.y) / 2) + (pin ? 8 : -8);
      points = viaLane(lane);
    }
    function crossings(path) {
      let count = 0;
      for (let i=1;i<path.length;i++) {
        const [x1,y1]=path[i-1], [x2,y2]=path[i];
        for (const n of obstacles) {
          if (Math.min(x1,x2)<n.x+46 && Math.max(x1,x2)>n.x-46 &&
              Math.min(y1,y2)<n.y+32 && Math.max(y1,y2)>n.y-52) count++;
        }
      }
      return count;
    }
    let hits = crossings(points);
    if (hits) {
      const lanes = new Set(obstacles.flatMap(n => [n.y-64-pin*6,n.y+44+pin*6]));
      const travel = y => Math.abs(a.y-y)+Math.abs(b.y-y);
      for (const y of [...lanes].sort((p,q)=>travel(p)-travel(q))) {
        const alternative = viaLane(y), otherHits = crossings(alternative);
        if (otherHits < hits) { points = alternative; hits = otherHits; }
        if (!hits) break;
      }
    }
    return points.map(([x,y],i)=>(i?"L":"M")+x+" "+y).join(" ");
  }
  function jack(part, pin) {
    const point = port(part,pin), output = pin === -1;
    const label = part.label + " " + (output ? "output" : "input " + pinName(part.id,pin));
    const pending = firstPin?.id === part.id && firstPin.pin === pin;
    const compatible=firstPin && (firstPin.pin===-1)!==output;
    const g = S("g", { class:"jack" + (output ? " output" : "") + (pending ? " pending" : "") + (compatible?" compatible":""),
      transform:`translate(${point.x-part.x} ${point.y-part.y})`, "data-pin":pin,
      tabindex:0, role:"button", "aria-label":label });
    g.append(S("title",{},label),S("circle",{r:12,fill:"transparent"}),S("circle",{class:"socket",r:5.5}));
    return g;
  }
  function referenceSocket(n,row,output) {
    const point=socketPosition(n,row,output);
    return S("circle",{cx:point.x-n.x,cy:point.y-n.y,r:5.5,class:"reference-socket"+(output?" output":"")});
  }
  function partView(n,internal=false,reference=false) {
    if (n.type==="GROUP") return groupView(n,reference);
    const def = model.types[n.type], value = reference?null:displayValues()[n.id], isInput = !def.inputs;
    const g = S("g", {class:"part " + tone(value) + (!reference && selectedIds().includes(n.id) ? " wx-selected" : "") +
      (!reference && playback?.current?.kind === "gate" && playback.current.id === n.id ? " checking" : ""),
      transform:`translate(${n.x} ${n.y})`, "data-node":n.id, tabindex:0,
      role:isInput ? "group" : "button",
      "aria-label":n.label + " " + n.type });
    g.append(S("text",{class:"part-label",y:-36},n.label));
    if (isGate(n.type)) {
      const ruleId = "wx-desc-" + n.id;
      if(!reference) {g.setAttribute("aria-describedby",ruleId);g.append(S("desc",{id:ruleId},def.rule));}
      const inverted = ["NOT","NAND","NOR","XNOR"].includes(n.type);
      let shape = "M-38 -26 H0 A26 26 0 0 1 0 26 H-38 Z";
      if (["OR","XOR","NOR","XNOR"].includes(n.type)) shape = "M-40 -26 Q7 -30 36 0 Q7 30 -40 26 Q-23 0 -40 -26 Z";
      if (n.type === "NOT") shape = "M-34 -25 L31 0 -34 25 Z";
      g.append(S("path",{d:shape,class:"shell"}));
      if (["XOR","XNOR"].includes(n.type)) g.append(S("path",{d:"M-46 -25 Q-30 0 -46 25",fill:"none",stroke:"#304537","stroke-width":2}));
      const tip = n.type.includes("AND") ? 26 : n.type === "NOT" ? 31 : 36;
      g.append(S("path",{d:`M${tip} 0 H54`,stroke:"currentColor","stroke-width":3}));
      if (inverted) g.append(S("circle",{cx:tip+5,cy:0,r:5,class:"shell"}));
      g.append(S("text",{class:"gate-name",x:-4,y:5},n.type));
      for (let p=0;p<def.inputs;p++) {
        const y=socketPosition(n,p,false).y-n.y;
        g.append(S("path",{d:`M-54 ${y} H${n.type==="NOT"?-34:n.type.includes("AND")?-38:-34}`,stroke:"#647768","stroke-width":2}));
        if (def.inputs > 1) g.append(S("text",{class:"pin-name",x:-54,y:y+(p?17:-10)},p?"B":"A"));
      }
      if(!reference) g.append(S("text",{class:"value-label",x:48,y:-12},bit(value)));
    } else if (isInput) {
      const toggle=n.type==="SWITCH";
      const face=S("g",{class:"wx-input-face",role:toggle?"switch":"button",tabindex:0,
        "aria-label":n.label+(toggle?" switch":" pushbutton"),[toggle?"aria-checked":"aria-pressed"]:value===1});
      face.append(S("title",{},toggle?"Flip "+n.label:"Hold "+n.label),
        S("rect",{x:-38,y:-14,width:62,height:28,rx:9,fill:"currentColor"}),
        S("text",{class:"source-bit",x:-7,y:6},reference?"0":bit(value)));
      const shell=S("rect",{x:-44,y:-20,width:88,height:40,rx:n.type==="BUTTON"?16:8,class:"shell wx-frame"});
      shell.append(S("title",{},"Drag "+n.label+" to move it"));
      g.append(shell,face,S("path",{class:"wx-grip",d:"M32 -6 v12 M36 -6 v12"}),
        S("path",{d:"M44 0 H54",stroke:"currentColor","stroke-width":3}));
    } else {
      g.append(S("path",{d:"M-54 0 H-20",stroke:"currentColor","stroke-width":3}),
        S("circle",{r:23,class:"shell"}),S("circle",{r:17,fill:"currentColor"}),
        S("text",{class:"source-bit",y:6},reference?"":bit(value)));
    }
    if(reference) {
      for(let p=0;p<def.inputs;p++) g.append(referenceSocket(n,p,false));
      if(def.output) g.append(referenceSocket(n,0,true));
    } else if(!internal) {
      for(let p=0;p<def.inputs;p++) g.append(jack(n,p));
      if(def.output) g.append(jack(n,-1));
    } else {
      g.removeAttribute("tabindex");g.removeAttribute("role");
    }
    return g;
  }
  const drawings = new Map();
  function groupView(group,reference=false) {
    const height=Math.max(60,Math.max(group.inputs.length,group.outputs.length)*25+18);
    const g=S("g",{class:"part component"+(!reference && selectedIds().includes(group.id)?" wx-selected":""),
      "data-node":group.id,transform:`translate(${group.x} ${group.y})`,tabindex:0,role:"button","aria-label":group.label+" component"});
    g.append(S("rect",{class:"shell",x:-76,y:-height/2,width:152,height,rx:6}),
      S("text",{class:"part-label",y:-height/2-9},group.label));
    for (const terminal of [...group.inputs,...group.outputs]) {
      const end=terminal.ends[0], output=end.pin<0;
      const index=(output?group.outputs:group.inputs).indexOf(terminal);
      const point=socketPosition(group,index,output);
      const labelAttrs={class:"wx-port-label",x:output?65:-65,y:point.y-group.y+4,"text-anchor":output?"end":"start"};
      if(reference) {
        g.append(S("text",labelAttrs,terminal.label),referenceSocket(group,index,output));continue;
      }
      const n=nodeById(end.id);
      const socket=jack(n,end.pin), label=group.label+" "+(output?"output ":"input ")+terminal.label;
      socket.dataset.terminal=n.id;
      socket.setAttribute("transform",`translate(${point.x-group.x} ${point.y-group.y})`);
      socket.setAttribute("aria-label",label);
      socket.querySelector("title").textContent=label;
      const driver=graph.wires.find(w=>w.to===end.id && w.pin===end.pin);
      const value=output?displayValues()[end.id]:driver?wireValue(driver):null;
      g.append(S("text",labelAttrs,terminal.label+" "+bit(value)),socket);
    }
    return g;
  }
  function drawReference(svg,diagram) {
    const {parts,wires}=diagram;
    const xs=parts.map(n=>n.x),ys=parts.map(n=>n.y);
    const x=Math.min(...xs)-88,y=Math.min(...ys)-90;
    svg.setAttribute("viewBox",[x,y,Math.max(...xs)+88-x,Math.max(...ys)+62-y].join(" "));
    const lines=wires.flatMap(({source,target,input,output,current})=>{
      const from=socketPosition(source,output,true), to=socketPosition(target,input,false);
      const stackedPair=source.x===target.x && source.y!==target.y &&
        wires.some(w=>w.source.id===target.id && w.target.id===source.id);
      let d;
      if(diagram.lesson==="counter" && source.id==="clk") {
        const trunk=to.x-45;
        d=`M${from.x} ${from.y} H${trunk} V${to.y} H${to.x}`;
      } else if(diagram.lesson==="counter" && source.id==="run") {
        const lane=source.y+69;
        d=`M${from.x} ${from.y} h18 V${lane} H${to.x-40} V${to.y} H${to.x}`;
      } else if(stackedPair) {
        // Put one leg between the gates and the other around the outside.
        // A shared vertical segment makes each wire look like a self-loop.
        const goesUp=source.y>target.y;
        const right=from.x+(goesUp?46:23), left=to.x-(goesUp?64:24);
        const lane=goesUp?from.y+48:(from.y+to.y)/2;
        d=`M${from.x} ${from.y} H${right} V${lane} H${left} V${to.y} H${to.x}`;
      } else {
        d=routeBetween(from,to,input,parts);
      }
      if(diagram.lesson==="counter") {
        const muted=current?"":" earlier";
        return [S("path",{class:"wire-gap",d}),S("path",{class:"edge reference-wire"+muted,d})];
      }
      return [S("path",{class:"edge reference-wire",d})];
    });
    const nodes=parts.map(n=>{
      const symbol=partView(n,false,true);
      symbol.removeAttribute("data-node");
      symbol.setAttribute("aria-hidden","true");
      // The reference is one labelled image. Only the workbench has interactive pins.
      for(const el of [symbol,...symbol.querySelectorAll("[tabindex],[role],title")]) {
        el.removeAttribute("tabindex");el.removeAttribute("role");
        if(el.localName==="title") el.remove();
      }
      return symbol;
    });
    svg.replaceChildren(...lines,...nodes);
    const inventory=parts.map(n=>n.label+" ("+(n.type==="GROUP"?"component":n.type.toLowerCase())+")").join(", ");
    const shown=wires.map(w=>w.source.label+" drives "+w.target.label+" input "+w.pinName+".").join(" ");
    svg.setAttribute("aria-label",inventory+". "+(shown || "All parts are unwired."));
  }
  function bounds() {
    if (!graph?.nodes.length) return {x:0,y:0,width:650,height:285};
    const parts=visibleNodes(), xs=parts.map(n=>n.x), ys=parts.map(n=>n.y);
    const x=Math.min(...xs)-92, y=Math.min(...ys)-100;
    return {x,y,width:Math.max(...xs)+92-x,height:Math.max(...ys)+64-y};
  }
  function renderBoard() {
    const focused = document.activeElement;
    const focusedNode = focused.closest?.("[data-node]")?.dataset.node;
    const focusedEdge = focused.closest?.("[data-edge]")?.dataset.edge;
    const focusedPin = focused.closest?.(".jack")?.dataset.pin;
    const focusedTerminal = focused.closest?.(".jack")?.dataset.terminal;
    const focusedFace = focused.closest?.(".wx-input-face");
    drawings.clear();
    const lines=S("g"), fronts=S("g",{id:"wx-fronts",class:"transient"}), nodes=S("g");
    const inputConnections=new Map();
    for(const w of graph.wires) {
      const targetGroup=groupOwner(w.to);
      const terminal=targetGroup && WireComponents.terminal(targetGroup,w.to,w.pin);
      if(targetGroup && targetGroup===groupOwner(w.from) && !terminal) continue;
      // A single exposed pin can fan out to several gates in the simulator.
      const bundle=terminal && JSON.stringify([w.from,targetGroup.id,targetGroup.inputs.indexOf(terminal)]);
      if(bundle && inputConnections.has(bundle)) {
        inputConnections.get(bundle).wires.push(w);
        continue;
      }
      const key=edgeKey(w), d=route(w);
      const text=name(w.from)+" to "+inputAddress(w.to,w.pin);
      const g=S("g",{"data-edge":key,class:tone(wireValue(w))+(selected?.edge===key?" wx-selected":""),
        tabindex:0,role:"button","aria-label":"Wire "+text});
      const path=S("path",{class:"edge",d});
      g.append(S("title",{},text),S("path",{class:"wire-gap",d}),path,S("path",{class:"hit",d}));
      const drawing={g,path,w,wires:[w]};
      lines.append(g);drawings.set(key,drawing);
      if(bundle) inputConnections.set(bundle,drawing);
    }
    for(const n of visibleNodes()) nodes.append(partView(n));
    board.replaceChildren(lines,fronts,nodes,S("g",{id:"wx-markers-layer",class:"transient"}));
    if (focusedNode || focusedEdge) {
      const selector = focusedNode ? `[data-node="${focusedNode}"]` +
        (focusedFace ? " .wx-input-face" : focusedPin === undefined ? "" : ` [data-pin="${focusedPin}"]`+(focusedTerminal?`[data-terminal="${focusedTerminal}"]`:"")) : `[data-edge="${focusedEdge}"]`;
      (board.querySelector(selector) || board).focus({preventScroll:true});
    }
    if(!graph.nodes.length) board.append(S("text",{x:325,y:142,"text-anchor":"middle",fill:"#546959"},"Add a switch, a gate, and a lamp to begin."));
  }
  function showInspector() {
    $("wx-selection").hidden=!multiple;
    $("wx-selection-count").textContent=selectedIds().length+" selected";
    $("wx-multiple").textContent=multiple?"Continue selecting · "+selectedIds().length:"Select multiple";
    const n = selected?.node && nodeById(selected.node);
    const w = selected?.edge && graph.wires.find(wire=>edgeKey(wire)===selected.edge);
    $("wx-label-field").hidden = !n;
    $("wx-type-field").hidden = !n || !isGate(n.type);
    $("wx-remove").hidden = !selected;
    const canGroup=selectedIds().length>0 && selectedIds().every(id=>{const n=nodeById(id);return n && (isGate(n.type)||n.type==="GROUP");});
    $("wx-group").hidden=!canGroup || n?.type==="GROUP";
    $("wx-inside").hidden=$("wx-duplicate").hidden=n?.type!=="GROUP";
    $("wx-rule").hidden = true;
    if(n) {
      $("wx-detail").textContent = n.label + (n.type==="GROUP"?" · "+n.members.length+" internal gates":" · "+n.type);
      $("wx-label").value = n.label; $("wx-type").value = n.type;
      if(isGate(n.type)) rule(n);
    } else if (selected?.nodes) $("wx-detail").textContent=selected.nodes.length+" parts selected. Drag a selected part to move the group.";
    else if(w) $("wx-detail").textContent = name(w.from)+" drives "+inputAddress(w.to,w.pin)+".";
    else $("wx-detail").textContent = "Select a gate to see its rule or change its type. Select a wire to inspect or remove it.";
  }
  function rule(n) {
    $("wx-rule").hidden = false; $("wx-rule").textContent = n.type+" · "+model.types[n.type].rule;
  }
  function showHistory() {
    const columns=visibleNodes().flatMap(n=>n.type==="GROUP"
      ? n.outputs.map(p=>({id:p.ends[0].id,label:n.label+"."+p.label}))
      : [n]);
    const heading=document.createElement("tr");
    for(const title of ["Input action",...columns.map(n=>n.label)]){const th=document.createElement("th");th.textContent=title;heading.append(th);}
    $("wx-columns").replaceChildren(heading);
    const body=document.createDocumentFragment();
    history.forEach((item,i)=>{
      const tr=document.createElement("tr"), pick=document.createElement("button");pick.textContent=i+" · "+item.action;
      pick.setAttribute("aria-pressed",i===historyIndex);
      pick.onclick=()=>{if(playback && !playback.paused) togglePause();historyIndex=i;render();};
      tr.insertCell().append(pick);
      for(const n of columns){const cell=tr.insertCell();cell.textContent=bit(item.values[n.id]);
        if(i && history[i-1].values[n.id]!==item.values[n.id])cell.className="changed";}
      body.append(tr);
    });
    $("wx-rows").replaceChildren(body);
    $("wx-history-cursor").hidden=historyIndex===null;
    if(historyIndex!==null) $("wx-history-cursor").querySelector("span").textContent="Inspecting step "+historyIndex+" · "+history[historyIndex].action;
  }
  function render() {
    $("wx-undo").disabled=!undo.length; $("wx-redo").disabled=!redo.length;
    $("wx-preset").value=graph.preset || "custom";
    $("wx-worked-example").hidden=!graph.lesson;
    $("wx-explain").hidden=!$("wx-log").childElementCount;
    playbackControls();
    renderBoard(); showInspector(); showHistory();
    showSwitches();
    document.dispatchEvent(new Event("wirestate"));
  }

  function addPart(type) {
    prepareEdit();
    const before=JSON.stringify(graph);
    let number=1;while(nodeById("p"+number))number++;
    const base=type==="SWITCH"?"Switch":type==="BUTTON"?"Button":type==="LAMP"?"Lamp":type;
    let suffix=1;while(graph.nodes.some(n=>n.label===base+" "+suffix))suffix++;
    let slot=0,x,y;
    do {x=95+(slot%5)*165;y=82+Math.floor(slot/5)*116;slot++;}
    while(visibleNodes().some(n=>Math.abs(n.x-x)<125 && Math.abs(n.y-y)<85));
    const n={id:"p"+number,type,label:base+" "+suffix,x,y};
    graph.nodes.push(n);selected={node:n.id};commit(before);
    camera.reveal(n.x,n.y);
    message("Added "+n.label+". Connect its pins or drag it into place.");
  }
  function connect(id,pin) {
    if(!firstPin || (firstPin.pin===-1)===(pin===-1)) {
      firstPin=firstPin?.id===id&&firstPin.pin===pin?null:{id,pin};
      renderBoard();
      message(firstPin ? (pin===-1?"Choose the destination input for ":"Choose an output to drive ")+name(id)+"." : buildHelp);
      return;
    }
    linkPins(firstPin,{id,pin});
  }
  function linkPins(a,b) {
    const from=a.pin===-1?a.id:b.id, to=a.pin===-1?b.id:a.id, input=a.pin===-1?b.pin:a.pin;
    const group=groupOwner(to);
    const ends=group?WireComponents.terminal(group,to,input).ends:[{id:to,pin:input}];
    const keys=new Set(ends.map(end=>edgeKey({to:end.id,pin:end.pin})));
    if(ends.every(end=>graph.wires.some(w=>w.to===end.id && w.pin===end.pin && w.from===from))){
      firstPin=null;renderBoard();message("Those pins are already connected.");return;}
    const before=JSON.stringify(graph);
    graph.wires=graph.wires.filter(wire=>!keys.has(edgeKey(wire)));
    for(const end of ends) graph.wires.push({from,to:end.id,pin:end.pin});
    selected={edge:edgeKey({to,pin:input})};commit(before);message(name(from)+" now drives "+inputAddress(to,input)+".");
  }
  function removeSelection() {
    if(!selected)return;
    prepareEdit();
    const before=JSON.stringify(graph);
    const ids = new Set(selectedIds());
    if(ids.size){
      for (const g of graph.groups || []) if(ids.has(g.id)) g.members.forEach(id=>ids.add(id));
      if(graph.groups) graph.groups=graph.groups.filter(g=>!ids.has(g.id));
      graph.nodes=graph.nodes.filter(n=>!ids.has(n.id));
      graph.wires=graph.wires.filter(w=>!ids.has(w.from)&&!ids.has(w.to));}
    else {
      const wire=graph.wires.find(w=>edgeKey(w)===selected.edge);
      const group=wire && groupOwner(wire.to);
      const ends=group?WireComponents.terminal(group,wire.to,wire.pin).ends:[];
      graph.wires=graph.wires.filter(w=>edgeKey(w)!==selected.edge && !ends.some(end=>end.id===w.to && end.pin===w.pin));
    }
    selected=null;commit(before);board.focus({preventScroll:true});message("Selection removed. Undo restores it.");
  }

  function log(text) {
    $("wx-explain").hidden=false;
    const line = document.createElement("li");
    line.textContent = text;
    $("wx-log").append(line);
    $("wx-log").scrollTop = $("wx-log").scrollHeight;
  }
  function playbackControls() {
    const running = playback && !playback.paused;
    $("wx-play-label").textContent=running?"Pause":playback?"Resume":"Play";
    $("wx-play-icon").textContent=running?"Ⅱ":"▶";
    $("wx-play").title=running?"Pause this trace":playback?"Resume this trace":"Trace the circuit with its current inputs";
    $("wx-play").disabled=!graph.nodes.length;
    $("wx-replay").disabled = !!playback || !(history[historyIndex ?? history.length-1]?.id);
    $("wx-replay").textContent=historyIndex===null?"Replay last flip":"Replay this step";
    $("wx-finish").hidden = !playback;
  }
  function outgoing(id) {
    return Array.from(drawings.values()).filter(item => item.w.from === id);
  }
  function describeGate(e, n) {
    const pins = e.inputs.map((value,pin) => {
      const w = graph.wires.find(edge => edge.to === e.id && edge.pin === pin);
      return (w ? name(w.from) : "Open pin") + " = " + bit(value);
    });
    const owner=groupOwner(n.id);
    const label=owner?owner.label+" / "+(owner.members.length>5 && n.stage?n.stage+" ":"")+n.label:n.label;
    return label + " (" + n.type + ") reads " + pins.join(" and ") +
      ". Its output " + (e.from === e.value ? "stays " + bit(e.value) : "changes from " + bit(e.from) + " to " + bit(e.value)) + ".";
  }
  function startEvent() {
    const p = playback, e = p.events[p.index], n = nodeById(e.id);
    p.current = e; p.elapsed = 0; p.tracks = []; p.preview = null; p.distance = 0;
    values[e.id] = e.value;
    updateReadings();
    renderBoard();
    if (e.kind === "gate") {
      const text = describeGate(e,n);
      log(text+" "+model.types[n.type].rule); message(text); rule(n);
      p.duration = 830;
      if (!groupOwner(n.id) && ["AND","OR"].includes(n.type) && e.from === e.value && e.via !== null &&
          e.inputs[e.via] != null && e.value != null && e.inputs[e.via] !== e.value) {
        const candidate = 1-e.value, group = S("g",{class:tone(candidate)});
        const label = S("text",{class:"preview-label",x:n.x+45,y:n.y-13},bit(candidate)+"?");
        group.append(label);
        const lines = outgoing(e.id).map(({path}) => {
          const prefix = S("path",{class:"edge","stroke-dasharray":"4 4",opacity:.9});
          group.append(prefix);
          return {path,prefix,limit:Math.min(48,path.getTotalLength()*.33)};
        });
        board.querySelector(`[data-node="${n.id}"] .value-label`).setAttribute("visibility","hidden");
        $("wx-markers-layer").append(group);
        p.preview = {label,lines}; p.duration = 1160;
        message(text+" The dashed "+candidate+"? shows the possibility being checked.");
      }
    } else if (e.kind === "signal") {
      const tracks = outgoing(e.id);
      const destinations=graph.wires.filter(w=>w.from===e.id);
      const text = n.label + " sends " + bit(e.value) +
        (destinations.length ? " to " + destinations.map(w=>name(w.to)+"."+pinName(w.to,w.pin)).join(", ") : " to its open output") + ".";
      log(text); message(text);
      for (const track of tracks) {
        const line = S("path",{class:"edge "+tone(e.value),d:track.path.getAttribute("d"),pathLength:1,
          "stroke-dasharray":"1 1","stroke-dashoffset":1});
        const marker = S("g",{class:tone(e.value)});
        marker.append(S("circle",{r:10,class:"wire-tip"}),S("text",{y:4.5,class:"signal-bit"},bit(e.value)));
        $("wx-fronts").append(line); $("wx-markers-layer").append(marker);
        const length = track.path.getTotalLength();
        p.tracks.push({...track,line,marker,length,arrived:false}); p.distance = Math.max(p.distance,length);
      }
      p.duration = Math.min(1400,420+p.distance*1.2);
    } else {
      const text = n.label + " now reads " + bit(e.value) + ".";
      log(text); message(text); p.duration = 260;
    }
    if (reducedMotion.matches) p.duration = Math.min(400,p.duration);
    if (groupOwner(e.id) && !p.tracks.length) p.duration=Math.min(90,p.duration);
    paintEvent(0);
  }
  function paintEvent(progress) {
    const p = playback, e = p.current;
    if (progress>=1 && e.kind==="signal")
      for(const w of graph.wires) if(w.from===e.id) delivered.set(edgeKey(w),e.value);
    for (const t of p.tracks) {
      const distance = Math.min(t.length,p.distance*progress);
      const fraction = t.length ? distance/t.length : 1;
      t.line.setAttribute("stroke-dashoffset",1-fraction);
      const pt = t.path.getPointAtLength(distance);
      t.marker.setAttribute("transform",`translate(${pt.x} ${pt.y})`);
      t.marker.style.display = $("wx-markers").checked && !reducedMotion.matches && fraction<1 ? "" : "none";
      if (fraction >= 1 && !t.arrived) {
        t.arrived = true;
        for(const w of t.wires) delivered.set(edgeKey(w),e.value);
        t.g.classList.remove("zero","one","unknown"); t.g.classList.add(tone(e.value));
        const target = nodeById(t.w.to);
        if (target.type === "LAMP") {
          values[target.id] = e.value;
          updateReadings();
          const lamp = board.querySelector(`[data-node="${target.id}"]`);
          lamp.classList.remove("zero","one","unknown"); lamp.classList.add(tone(e.value));
          lamp.querySelector(".source-bit").textContent = bit(e.value);
        }
      }
    }
    if (p.preview) {
      const stretch = Math.min(1,progress/.36,(1-progress)/.35);
      for (const {path,prefix,limit} of p.preview.lines) {
        const distance = limit*stretch, points = [];
        for (let i=0;i<=8;i++) {
          const pt = path.getPointAtLength(distance*i/8);
          points.push((i?"L":"M")+pt.x+" "+pt.y);
        }
        prefix.setAttribute("d",points.join(" "));
      }
      const shake = !reducedMotion.matches && progress>.43 && progress<.9 ? Math.sin(progress*80)*3 : 0;
      p.preview.label.setAttribute("transform",`translate(${shake} 0)`);
      p.preview.label.setAttribute("opacity",Math.min(1,stretch*2));
    }
  }
  function finishDrive(animateRelease = true) {
    const p = playback;
    historyIndex=null;
    values = {...(p.returnValues || p.result.values)}; status = p.returnStatus || p.result.status;
    if (p.id && !p.replay) history.push({id:p.id,target:p.target,before:p.before,action:name(p.id)+" → "+p.target,values:{...values}});
    if (p.truncated) log("Repeated changes are omitted after the first 30 events.");
    playback = null; syncWires(); save(); render(); log(report()); message(report());
    if (releaseAfterFlip) {
      const id = releaseAfterFlip;
      releaseAfterFlip = null;
      if (values[id] === 1) {
        beginDrive(id,0);
        if (!animateRelease) settlePlayback();
      }
    }
  }
  function settlePlayback() {
    if (!playback) return;
    cancelAnimationFrame(raf);
    finishDrive(false);
  }
  function prepareEdit() {
    historyIndex=null;
    cancelDrag();
    wireGesture?.cancel();
    settlePlayback();
  }
  function tick(now) {
    const p = playback;
    if (!p || p.paused) return;
    p.elapsed += Math.min(120,now-p.last)*Number($("wx-speed").value);
    p.last = now;
    const progress = Math.min(1,p.elapsed/p.duration);
    paintEvent(progress);
    if (progress === 1) {
      p.index++;
      if (p.index === p.events.length) { finishDrive(); return; }
      startEvent();
    }
    raf = requestAnimationFrame(tick);
  }
  function beginDrive(id,target,replayEntry) {
    const before = replayEntry ? {...replayEntry.before} : {...values};
    const result = model.drive(graph,before,id,target);
    const restore=replayEntry?{returnValues:{...values},returnStatus:status}:{};
    startTrace(result,before,{id,target,replay:!!replayEntry,...restore});
  }
  function startTrace(result,before,action={}) {
    if (!result.events.length) { message(report()); return; }
    historyIndex=null; values = {...before}; syncWires(); firstPin = null;
    showHistory();
    const truncated = result.status === "unstable" && result.events.length > 30;
    playback = {...action,before,result,events:truncated?result.events.slice(0,30):result.events,
      truncated,index:0,paused:false,last:performance.now()};
    $("wx-log").replaceChildren(); $("wx-rule").hidden = true;
    playbackControls(); startEvent(); raf = requestAnimationFrame(tick);
    save();
    document.dispatchEvent(new Event("wirestate"));
  }
  function togglePause() {
    if (!playback) return;
    playback.paused = !playback.paused;
    if (playback.paused) cancelAnimationFrame(raf);
    else { playback.last = performance.now(); raf = requestAnimationFrame(tick); }
    playbackControls();
  }

  function playCircuit() {
    if(historyIndex!==null) returnToLive();
    if (playback) { togglePause(); return; }
    cancelDrag();
    wireGesture.cancel();
    const before={...values};
    startTrace(model.evaluate(graph,before),before);
  }
  function pauseBoard() {
    spaceTarget=facePointer=null;
    wireGesture.cancel();
    cancelDrag();
    releaseButton();
    if (playback && !playback.paused) togglePause();
  }
  function showBoards() {
    const tabs = library.boards.map(b=>{
      const tab=document.createElement("button"); tab.textContent=b.name; tab.dataset.board=b.id;
      tab.setAttribute("aria-pressed",b.id===activeId); tab.onclick=()=>switchBoard(b.id);
      return tab;
    });
    $("wx-boards").replaceChildren(...tabs);
  }
  function switchBoard(id) {
    if (id===activeId) return;
    pauseBoard();
    const events = Array.from($("wx-log").children, item=>item.textContent);
    sessions.set(activeId,{selected,firstPin,multiple,undo,redo,values,delivered,history,historyIndex,status,playback,releaseAfterFlip,
      camera:camera.snapshot(),events,message:$("wx-message").textContent,speed:$("wx-speed").value,markers:$("wx-markers").checked});
    if (playback) { playback.tracks=[]; playback.preview=null; }
    const next=library.boards.find(b=>b.id===id), prior=sessions.get(id);
    activeId=id; graph=next.graph;
    selected=firstPin=playback=held=releaseAfterFlip=null;
    multiple=false;
    undo=[]; redo=[];
    if (prior) {
      ({selected,firstPin,multiple,undo,redo,values,delivered,history,historyIndex,status,playback,releaseAfterFlip}=prior);
      $("wx-speed").value=prior.speed; $("wx-markers").checked=prior.markers;
      render();
      if (playback && historyIndex===null) {
        const elapsed=playback.elapsed;
        startEvent(); playback.elapsed=elapsed; paintEvent(elapsed/playback.duration);
      }
      $("wx-log").replaceChildren(); prior.events.forEach(log);
      $("wx-explain").hidden=!prior.events.length; message(prior.message);
      sessions.delete(id);
    } else {
      $("wx-speed").value="1"; $("wx-markers").checked=!reducedMotion.matches;
      restoreSignals(next); render(); message(buildHelp);
    }
    $("wx-rate").textContent=$("wx-speed").value+"×";
    if (prior) camera.restore(prior.camera); else camera.fit();
    showBoards(); save();
    $("wx-boards").querySelector('[aria-pressed="true"]').focus({preventScroll:true});
  }
  function nameBoard(create) {
    const dialog=$("wx-board-dialog"), input=$("wx-board-name");
    dialog.dataset.action=create?"create":"rename";
    $("wx-dialog-title").textContent=create?"New board":"Rename board";
    $("wx-confirm-name").textContent=create?"Create board":"Save name";
    input.value=create?"Board "+(library.boards.length+1):library.boards.find(b=>b.id===activeId).name;
    dialog.showModal(); input.select();
  }
  $("wx-new-board").onclick=()=>nameBoard(true);
  $("wx-rename-board").onclick=()=>nameBoard(false);
  $("wx-cancel-name").onclick=()=>$("wx-board-dialog").close();
  $("wx-board-form").onsubmit=event=>{
    event.preventDefault();
    const input=$("wx-board-name"), title=input.value.trim();
    if (!title) { input.focus(); return; }
    const dialog=$("wx-board-dialog"), create=dialog.dataset.action==="create";
    dialog.close();
    if (create) {
      const id=newBoardId();
      library.boards.push({id,name:title,graph:preset("blank")}); switchBoard(id);
    } else {
      library.boards.find(b=>b.id===activeId).name=title;showBoards();save();
      document.dispatchEvent(new Event("wirestate"));
    }
  };
  function pressButton(id) {
    if (held) return;
    settlePlayback();
    if (values[id]===1) return;
    held = id; beginDrive(id,1);
  }
  function flipSwitch(id) {
    settlePlayback();
    beginDrive(id,1-values[id]);
  }
  function releaseButton() {
    if (!held) return;
    const id = held; held = null;
    if (playback) releaseAfterFlip = id;
    else if (values[id] === 1) beginDrive(id,0);
  }
  function showSwitches() {
    const controls=$("wx-switches");
    const switches=graph.nodes.filter(n=>n.type==="SWITCH");
    const key=JSON.stringify(switches.map(n=>[n.id,n.label]));
    if(controls.dataset.key!==key) {
      controls.dataset.key=key;
      controls.replaceChildren(...switches.map(n=>{
        const button=document.createElement("button");
        button.dataset.switch=n.id;
        button.onclick=()=>flipSwitch(n.id);
        return button;
      }));
    }
    const lamps=$("wx-lamps");
    const outputs=graph.nodes.filter(n=>n.type==="LAMP"), lampKey=JSON.stringify(outputs.map(n=>[n.id,n.label]));
    if(lamps.dataset.key!==lampKey) {
      lamps.dataset.key=lampKey;
      lamps.replaceChildren(...outputs.map(n=>{
        const output=document.createElement("span");output.dataset.lamp=n.id;return output;
      }));
    }
    updateReadings();
  }
  function updateReadings() {
    const bits=displayValues();
    for(const button of $("wx-switches").children) {
      const id=button.dataset.switch;
      button.textContent=name(id)+" · "+bit(bits[id]);
      button.setAttribute("aria-pressed",bits[id]===1);
    }
    for(const output of $("wx-lamps").children) {
      const id=output.dataset.lamp;
      output.textContent=name(id)+" · "+bit(bits[id]);output.className=tone(bits[id]);
    }
  }
  function setMultiple(enabled) {
    prepareEdit(); multiple=enabled; firstPin=selected=null;
    camera.setTool("select");renderBoard();showInspector();
  }
  $("wx-multiple").onclick=()=>{
    $("wx-tools-dialog").close();
    if(!multiple) setMultiple(true);
    message("Tap each part to select or deselect it. Open Board tools to group your selection.");
  };
  $("wx-cancel-selection").onclick=()=>setMultiple(false);
  function choosePin(start,choices) {
    firstPin=start;renderBoard();
    const dialog=$("wx-pin-dialog");
    $("wx-pin-choices").replaceChildren(...choices.map(end=>{
      const button=document.createElement("button");button.textContent=end.label;
      button.onclick=()=>{dialog.close();connect(end.id,end.pin);};
      return button;
    }));
    dialog.showModal();
  }
  $("wx-pin-cancel").onclick=()=>$("wx-pin-dialog").close();
  function touchPin(event) {
    if(multiple || !wireGesture) return false;
    const jack=event.target.closest(".jack");
    const exact=jack && {id:jack.dataset.terminal || jack.closest("[data-node]").dataset.node,pin:Number(jack.dataset.pin)};
    if(exact && firstPin?.id===exact.id && firstPin.pin===exact.pin) {
      connect(exact.id,exact.pin);return true;
    }
    const choices=wireGesture.nearby(event,firstPin);
    if(!choices.length) return false;
    historyIndex=null;settlePlayback();
    if(choices.length===1) connect(choices[0].id,choices[0].pin);
    else choosePin(firstPin,choices);
    return true;
  }
  function activate(target,extend=false) {
    const part = target.closest("[data-node]"), jack = target.closest(".jack"), edge = target.closest("[data-edge]");
    const n = part && nodeById(part.dataset.node);
    if(multiple && n) {
      const ids=selectedIds();
      selectParts(ids.includes(n.id)?ids.filter(id=>id!==n.id):[...ids,n.id]);
      renderBoard();showInspector();return;
    }
    if (jack) { historyIndex=null;settlePlayback();connect(jack.dataset.terminal || part.dataset.node,Number(jack.dataset.pin));return; }
    if(!part && !edge && firstPin) return;
    if (target.closest(".wx-input-face")) {
      if (n.type==="SWITCH") flipSwitch(n.id);
      else { pressButton(n.id); releaseButton(); }
      return;
    }
    if (playback && !playback.paused) togglePause();
    if (extend && n) {
      const ids=selectedIds(); selectParts(ids.includes(n.id)?ids.filter(id=>id!==n.id):[...ids,n.id]);
      firstPin=null; renderBoard(); showInspector(); return;
    }
    selected = n ? {node:n.id} : edge ? {edge:edge.dataset.edge} : null; firstPin = null;
    if (!playback || historyIndex!==null) renderBoard();
    else {
      for(const el of board.querySelectorAll("[data-node],[data-edge]"))
        el.classList.toggle("wx-selected",el.dataset.node===selected?.node && !!selected?.node || el.dataset.edge===selected?.edge && !!selected?.edge);
    }
    showInspector();
    if (edge && !n) {
      const w = drawings.get(edge.dataset.edge).w;
      message(name(w.from)+" drives "+inputAddress(w.to,w.pin)+" with "+bit(wireValue(w))+".");
    } else if(n?.type==="GROUP") message("Open "+n.label+" to inspect its gates at this moment.");
    else if (n) {
      const destinations = outgoing(n.id).map(t=>inputAddress(t.w.to,t.w.pin));
      message(n.label+" is "+bit(displayValues()[n.id])+"."+(destinations.length?" It drives "+destinations.join(", ")+".":""));
    } else message(buildHelp);
  }
  for (const [type,label] of parts) {
    const button = document.createElement("button");
    button.className = "wx-part"; button.textContent = label; button.onclick = () => addPart(type);
    $("wx-parts").append(button);
    if (isGate(type)) $("wx-type").add(new Option(label,type));
  }
  $("wx-play").onclick = playCircuit;
  $("wx-preset").onchange = event => {
    const choice=event.target.value;
    if(choice==="worked" && graph.lesson) {newLessonBoard(graph.lesson,true);return;}
    prepareEdit();
    const before = JSON.stringify(graph);
    graph = preset(choice); selected = null;
    commit(before,"preset"); camera.fit(); message(buildHelp);
  };
  $("wx-undo").onclick = () => travelHistory(undo,redo);
  $("wx-redo").onclick = () => travelHistory(redo,undo);
  $("wx-label").onchange = event => {
    const n = selected?.node && nodeById(selected.node), label = event.target.value.trim();
    if (!n) return;
    if (!label || label === n.label) { event.target.value = n.label; return; }
    prepareEdit();
    const before = JSON.stringify(graph); n.label = label; commit(before,"layout");
  };
  $("wx-type").onchange = event => {
    const n = selected?.node && nodeById(selected.node);
    if (!n || !isGate(n.type)) return;
    const type=event.target.value;
    prepareEdit();
    const before = JSON.stringify(graph); n.type = type;
    graph.wires = graph.wires.filter(w => w.to !== n.id || w.pin < model.types[n.type].inputs);
    commit(before); message(n.label+" now uses "+n.type+".");
  };
  $("wx-remove").onclick = removeSelection;
  $("wx-speed").oninput = () => { $("wx-rate").textContent = $("wx-speed").value+"×"; };
  $("wx-markers").onchange = () => { if (playback) paintEvent(playback.elapsed/playback.duration); };
  $("wx-replay").onclick = () => { const row=history[historyIndex ?? history.length-1]; if(row?.id) beginDrive(row.id,row.target,row); };
  $("wx-finish").onclick = () => settlePlayback();
  function returnToLive() {
    historyIndex=null;
    render();
    if (playback) {
      const elapsed=playback.elapsed, logCount=$("wx-log").children.length;
      startEvent(); playback.elapsed=elapsed;paintEvent(elapsed/playback.duration);
      while($("wx-log").children.length>logCount) $("wx-log").lastChild.remove();
    }
  }
  $("wx-live").onclick=returnToLive;
  $("wx-in").onclick = () => camera.zoomBy(1.25);
  $("wx-out").onclick = () => camera.zoomBy(1/1.25);
  $("wx-fit").onclick = () => camera.fit();
  for (const tool of ["select","hand"]) $("wx-"+tool).onclick=()=>{
    camera.setTool(tool); board.focus({preventScroll:true});
  };
  $("wx-device").onchange=()=>camera.setDevice($("wx-device").value);
  $("wx-sandbox").addEventListener("workspacehide",pauseBoard);
  function cancelDrag() {
    if (!drag) return;
    if (drag.moved) {
      for (const {id,x,y} of drag.parts) Object.assign(nodeById(id),{x,y});
      selected=drag.previous; renderBoard(); showInspector();
    }
    if (board.hasPointerCapture(drag.pointer)) board.releasePointerCapture(drag.pointer);
    drag=null;
  }
  function coordinates(event) {
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(board.getScreenCTM().inverse());
  }
  board.addEventListener("pointerdown",event => {
    const part = event.target.closest("[data-node]");
    if (!event.isPrimary || event.button!==0 || multiple) return;
    const n = part && nodeById(part.dataset.node);
    if (event.target.closest(".wx-input-face")) {
      event.preventDefault();
      facePointer=event.pointerId;
      event.target.closest(".wx-input-face").focus({preventScroll:true});
      board.setPointerCapture(event.pointerId);
      if (n.type==="SWITCH") flipSwitch(n.id); else pressButton(n.id);
      return;
    }
    if (event.target.closest(".jack,[data-edge]")) return;
    let ids=selectedIds();
    if (n && !ids.includes(n.id)) ids=event.shiftKey?[...ids,n.id]:[n.id];
    drag = {pointer:event.pointerId,origin:coordinates(event),previous:selected,moved:false,
      parts:n?ids.map(id=>{const {x,y}=nodeById(id);return {id,x,y};}):[],
      additive:event.shiftKey?selectedIds():[],before:n?JSON.stringify(graph):null};
    if (!n) board.focus({preventScroll:true});
  });
  board.addEventListener("pointermove",event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const point = coordinates(event), dx = point.x-drag.origin.x, dy = point.y-drag.origin.y;
    if (!drag.moved && Math.hypot(dx,dy)<5) return;
    if (!drag.moved) { settlePlayback(); board.setPointerCapture(event.pointerId); firstPin = null; }
    drag.moved = true;
    if (drag.parts.length) {
      selectParts(drag.parts.map(p=>p.id));
      for (const p of drag.parts) {
        const n=nodeById(p.id); n.x=p.x+Math.round(dx/5)*5; n.y=p.y+Math.round(dy/5)*5;
      }
      renderBoard();
    } else {
      const x=Math.min(point.x,drag.origin.x), y=Math.min(point.y,drag.origin.y);
      const width=Math.abs(dx), height=Math.abs(dy);
      const inside=visibleNodes().filter(n=>n.x+40>=x && n.x-40<=x+width && n.y+22>=y && n.y-22<=y+height);
      selectParts([...new Set([...drag.additive,...inside.map(n=>n.id)])]);
      renderBoard();
      board.append(S("rect",{x,y,width,height,class:"wx-marquee","pointer-events":"none"}));
    }
  });
  function endPointer(event) {
    if (!event.isPrimary) return;
    if (facePointer===event.pointerId) {
      facePointer=null; releaseButton();
      suppressClick=true; setTimeout(()=>{suppressClick=false;},0);
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const done = drag; drag = null;
    if (done.moved) {
      suppressClick = true; setTimeout(()=>{suppressClick=false;},0);
      if (done.parts.length) { commit(done.before,"layout"); message(done.parts.length===1?name(done.parts[0].id)+" moved.":done.parts.length+" parts moved."); }
      else { renderBoard(); showInspector(); message(selectedIds().length+" parts selected."); }
    }
  }
  window.addEventListener("pointerup",endPointer);
  window.addEventListener("pointercancel",()=>{cancelDrag();facePointer=null;releaseButton();});
  window.addEventListener("blur",()=>{cancelDrag();facePointer=null;releaseButton();});
  let lastPointerType="";
  board.addEventListener("pointerdown",event=>{lastPointerType=event.pointerType;},true);
  board.addEventListener("click",event => {
    if(suppressClick) return;
    if(event.detail && (event.pointerType || lastPointerType)==="touch" && !event.target.closest(".wx-input-face") && touchPin(event)) return;
    activate(event.target,event.shiftKey);
  });
  $("wx-sandbox").addEventListener("keydown",event=>{
    if (!(event.ctrlKey||event.metaKey) || event.target.closest("input,select,textarea") || event.altKey) return;
    const key=event.key.toLowerCase();
    if (key!=="z" && key!=="y") return;
    event.preventDefault();
    if (key==="y" || event.shiftKey) travelHistory(redo,undo); else travelHistory(undo,redo);
  });
  board.addEventListener("keydown",event => {
    const n = nodeById(event.target.closest("[data-node]")?.dataset.node);
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) {
        if (event.key === " ") spaceTarget=event.target;
        else if (event.target.closest(".wx-input-face") && n?.type==="BUTTON") pressButton(n.id);
        else activate(event.target,event.shiftKey);
      }
    } else if (["Delete","Backspace"].includes(event.key)) {
      event.preventDefault(); removeSelection();
    } else if (event.key === "Escape") {
      multiple=false;firstPin = selected = null;
      if (!playback) { renderBoard(); showInspector(); message(buildHelp); }
    } else if (n && event.key.startsWith("Arrow")) {
      event.preventDefault();
      prepareEdit();
      const before = JSON.stringify(graph);
      if (!selectedIds().includes(n.id)) selected={node:n.id};
      for (const id of selectedIds()) {
        const part=nodeById(id);
        part.x+=event.key==="ArrowLeft"?-10:event.key==="ArrowRight"?10:0;
        part.y+=event.key==="ArrowUp"?-10:event.key==="ArrowDown"?10:0;
      }
      commit(before,"layout");
    }
  });
  window.addEventListener("keyup",event => {
    if (event.key === " ") {
      const target=spaceTarget; spaceTarget=null;
      if (target && board.contains(target) && target===document.activeElement) {
        activate(target,event.shiftKey);
      }
    } else if (event.key === "Enter") releaseButton();
  });
  function showPartRule(event) {
    const id = event.target.closest("[data-node]")?.dataset.node;
    const n = id && nodeById(id);
    if (n && isGate(n.type)) rule(n);
  }
  board.addEventListener("pointerover",showPartRule); board.addEventListener("focusin",showPartRule);
  function definitionOf(group) {
    const def=WireComponents.describe(graph,group.members);
    def.wires=def.wires.filter(w=>!WireComponents.terminal(group,w.to,w.pin));
    return {...def,label:group.label,inputs:structuredClone(group.inputs),outputs:structuredClone(group.outputs)};
  }
  function placeComponent(def) {
    prepareEdit();
    const before=JSON.stringify(graph), parts=visibleNodes();
    const x=parts.length?Math.max(...parts.map(n=>n.x))+215:180;
    const group=WireComponents.place(graph,def,x,parts[0]?.y || 140);
    selected={node:group.id};commit(before);camera.reveal(group.x,group.y);message("Placed "+group.label+". Connect its exposed pins.");
  }
  function showLibrary() {
    const buttons=(library.components || []).map(def=>{
      const b=document.createElement("button");b.className="wx-part";b.textContent=def.label;
      b.title="Place "+def.label;b.onclick=()=>placeComponent(def);return b;
    });
    $("wx-library").replaceChildren(...buttons);
  }
  let draftGroup=null;
  $("wx-group").onclick=()=>{
    // Grouping only changes presentation. Keep gate IDs, simulation state,
    // external connections and the existing history.
    const selection=selectedIds().map(nodeById);
    const ids=selection.flatMap(n=>n.type==="GROUP"?n.members:[n.id]);
    const def=WireComponents.describe(graph,ids);
    const fields=$("wx-port-fields");fields.replaceChildren();
    const legend=document.createElement("legend");legend.textContent="Exposed pins";fields.append(legend);
    for(const [side,ports] of [["Input",def.inputs],["Output",def.outputs]]) {
      for(const p of ports) {
        const label=document.createElement("label"), input=document.createElement("input");
        label.textContent=side+" · "+p.ends.map(e=>name(e.id)+(e.pin<0?"":"."+pinName(e.id,e.pin))).join(", ");
        input.required=true;input.maxLength=16;input.value=p.label.slice(0,16);
        label.append(input);fields.append(label);
      }
    }
    draftGroup={def,selection};
    $("wx-group-name").value="Component "+((library.components?.length || 0)+1);
    $("wx-group-dialog").showModal();$("wx-group-name").select();
  };
  $("wx-cancel-group").onclick=()=>$("wx-group-dialog").close();
  $("wx-group-form").onsubmit=event=>{
    event.preventDefault();
    const {def,selection}=draftGroup;
    const fields=[$("wx-group-name"),...$("wx-port-fields").querySelectorAll("input")];
    if(fields.some(field=>!field.value.trim())) {fields.find(field=>!field.value.trim()).focus();return;}
    def.label=fields[0].value.trim();
    [...def.inputs,...def.outputs].forEach((port,i)=>port.label=fields[i+1].value.trim());
    prepareEdit();
    const before=JSON.stringify(graph);
    graph.groups=(graph.groups || []).filter(g=>!selection.includes(g));
    const x=selection.reduce((sum,n)=>sum+n.x,0)/selection.length, y=selection.reduce((sum,n)=>sum+n.y,0)/selection.length;
    const group=WireComponents.compact(graph,def,def.label,x,y);
    (library.components ||= []).push(def);
    multiple=false;selected={node:group.id};showLibrary();commit(before,"layout");
    $("wx-group-dialog").close();draftGroup=null;message("Saved "+group.label+" in Add part. Select it to inspect its gates.");
  };
  $("wx-duplicate").onclick=()=>placeComponent(definitionOf(nodeById(selected.node)));
  function openInstance(group) {
    if(playback && !playback.paused) togglePause();
    const snapshot=displayValues(), moment=historyIndex!==null?"History step "+historyIndex+" · "+history[historyIndex].action:
      playback?"Paused at event "+(playback.index+1)+" of "+playback.events.length:"Settled after "+history.at(-1).action;
    $("wx-inside-title").textContent=group.label;
    $("wx-inside-moment").textContent=moment;
    const table=document.createElement("table"), heading=table.createTHead().insertRow();
    for(const text of ["Internal gate","Input A","Input B","Output"]) {const th=document.createElement("th");th.textContent=text;heading.append(th);}
    const body=table.createTBody(), ids=new Set(group.members), members=group.members.map(nodeById);
    const internalName=id=>{
      const part=nodeById(id);
      return (group.members.length>5 && part.stage?part.stage+" ":"")+part.label;
    };
    const diagram=$("wx-inside-circuit"), lines=S("g");
    const xs=members.map(n=>n.x),ys=members.map(n=>n.y);
    diagram.setAttribute("viewBox",[Math.min(...xs)-86,Math.min(...ys)-95,
      Math.max(...xs)-Math.min(...xs)+172,Math.max(...ys)-Math.min(...ys)+165].join(" "));
    for(const w of graph.wires.filter(w=>ids.has(w.from) && ids.has(w.to))) {
      const d=route(w,members);
      lines.append(S("path",{class:"wire-gap",d}),S("path",{class:"edge "+tone(wireValue(w)),d}));
    }
    diagram.replaceChildren(lines,...members.map(n=>{
      const part=partView(n,true);part.querySelector(".part-label").textContent=internalName(n.id);return part;
    }));
    function inputText(w) {
      if(!w) return "Open · ?";
      const owner=groupOwner(w.from);
      const origin=ids.has(w.from)?internalName(w.from):owner?owner.label+"."+WireComponents.terminal(owner,w.from,-1).label:name(w.from);
      return origin+" · "+bit(wireValue(w));
    }
    for(const id of group.members) {
      const n=nodeById(id), row=body.insertRow();
      row.insertCell().textContent=internalName(id)+" · "+n.type;
      for(let pin=0;pin<2;pin++)
        row.insertCell().textContent=pin<model.types[n.type].inputs?inputText(graph.wires.find(w=>w.to===id && w.pin===pin)):"—";
      const output=row.insertCell();output.textContent=bit(snapshot[id]);output.className="wx-bit "+tone(snapshot[id]);
    }
    $("wx-inside-table").replaceChildren(table);
    $("wx-inside-dialog").showModal();
  }
  $("wx-inside").onclick=()=>openInstance(nodeById(selected.node));
  $("wx-close-inside").onclick=()=>$("wx-inside-dialog").close();
  board.addEventListener("dblclick",event=>{
    const n=nodeById(event.target.closest("[data-node]")?.dataset.node);
    if(n?.type==="GROUP" && !event.target.closest(".jack")) openInstance(n);
  });
  function newLessonBoard(id,worked=false) {
    const title=WireWorkshop.lessons.find(l=>l.id===id).title;
    const base=title+(worked?" · Example":"");
    let name=base, number=1;
    while(library.boards.some(b=>b.name===name)) name=base+" ("+(++number)+")";
    const circuit=worked?WireWorkshop.build(id):WireWorkshop.starter(id);
    if(worked && id==="lamp") circuit.wires.push({from:"s",to:"q",pin:0});
    if(worked) circuit.workedExample=true;
    const b={id:newBoardId(),name,graph:circuit};
    library.boards.push(b);switchBoard(b.id);
    return name;
  }
  function openLesson(id) {
    try {syncLibrary();} catch { /* Use the in-tab boards while storage is unavailable. */ }
    const lastId=library.lastLessonBoard?.[id];
    const existing=library.boards.find(b=>b.id===lastId && b.graph.lesson===id) ||
      library.boards.findLast(b=>b.graph.lesson===id);
    if(existing) switchBoard(existing.id);
    else newLessonBoard(id);
  }
  function restartLesson() {
    prepareEdit();
    delete graph.runs;delete graph.runStart;selected=firstPin=null;
    resetSignals();save();render();message("Simulation restarted. "+report());
  }
  function canSaveFeedback() {
    if(graph.lesson!=="feedback" || playback || historyIndex!==null || values.b!==1 || values.c!==0) return false;
    return WireWorkshop.feedbackEnding(history.map(row=>row.values))!==null;
  }
  window.WireBench={
    lesson:()=>graph.lesson,openLesson,restartLesson,drawReference,
    boardName:()=>library.boards.find(b=>b.id===activeId).name,
    returning:()=>returning,
    snapshot:()=>({boardId:activeId,camera:camera.snapshot(),firstPin}),
    restore:view=>{
      if(!view || !library.boards.some(b=>b.id===view.boardId)) return;
      switchBoard(view.boardId);
      camera.restore(view.camera);
      firstPin=view.firstPin && nodeById(view.firstPin.id)?view.firstPin:null;
      renderBoard();
    },
    copyStarter:id=>newLessonBoard(id),
    evidence:()=>{
      const runs=graph.runs || [], runStart=graph.runStart || 0;
      const endings=runs.slice(runStart).filter(run=>!run.earlierAttempt).map(run=>WireWorkshop.feedbackEnding(run.steps));
      return {history,runs,runStart,endings,canSaveEnding:canSaveFeedback(),live:!playback && historyIndex===null,values};
    },
    keepEnding:()=>{
      if(!canSaveFeedback()) return;
      const steps=history.map(({action,values:v})=>({action,b:v.b,c:v.c,x:v.x,y:v.y,q:v.q}));
      graph.runStart ??= 0;
      (graph.runs ||= []).push({q:values.q,steps});
      resetSignals();selected=firstPin=null;save();render();message("Ending saved. Both switches are low for the next run.");
    },
    unlockFlipflop:()=>{
      if(library.components?.some(d=>d.workshopFlipflop)) return;
      const example=WireWorkshop.build("shift"), part=example.groups[0], def=WireComponents.describe(example,part.members);
      (library.components ||= []).push({...def,label:"D flip-flop",inputs:part.inputs,outputs:part.outputs,workshopFlipflop:true});
      showLibrary();save();
    },
    openDiagram:circuit=>{
      const imported=WireWorkshop.build(circuit.feedback?"feedback":"chain");
      delete imported.lesson;imported.preset="custom";
      for(const [signal,label] of Object.entries(circuit.ports)) imported.nodes.find(n=>n.id===signal.toLowerCase()).label=signal+" · "+label;
      imported.nodes.find(n=>n.id==="q").label=circuit.output;
      const pins={x:[circuit.andTop,circuit.andBottom],y:[circuit.orTop,circuit.orBottom]};
      for(const wire of imported.wires) if(pins[wire.to]) wire.pin=pins[wire.to][wire.pin]==="B"?1:0;
      const b={id:newBoardId(),name:"Wokwi diagram",graph:imported};library.boards.push(b);switchBoard(b.id);
    }
  };
  library=loadLibrary(); activeId=library.active; graph=library.boards.find(b=>b.id===activeId).graph;
  camera=createWireCamera({board,viewport,getBounds:bounds,
    onBlankTap:touchPin,
    onToolChange:tool=>{
      viewport.dataset.tool=tool; $("wx-select").setAttribute("aria-pressed",tool==="select");
      $("wx-hand").setAttribute("aria-pressed",tool==="hand");
    },
    onZoom:scale=>{ $("wx-zoom-level").textContent=Math.round(scale*100)+"%"; },
    onNavigateStart:()=>{ spaceTarget=null; wireGesture?.cancel(); cancelDrag(); releaseButton(); }});
  wireGesture=createWireGesture({board,portPoint:end=>port(nodeById(end.id),end.pin),routeWire:route,
    disabled:()=>multiple,
    onStart:start=>{ settlePlayback(); firstPin=start; renderBoard(); message("Release on a highlighted pin to connect."); },
    onChoices:choosePin,onConnect:linkPins,onCancel:()=>{firstPin=null;renderBoard();message(buildHelp);}});
  restoreSignals(library.boards.find(b=>b.id===activeId)); render(); showBoards(); showLibrary(); camera.fit(); message(buildHelp); save();
  window.addEventListener("pagehide",()=>{releaseButton();settlePlayback();});
})();
