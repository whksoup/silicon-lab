const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const scripts = ["wire-model.js","wire-components.js","wire-workshop.js"];
const core = scripts.map(name => fs.readFileSync(path.join(__dirname,"..",name),"utf8")).join("\n");
const {WireModel,WireComponents,WireWorkshop} = vm.runInNewContext(core+";({WireModel,WireComponents,WireWorkshop})");

function run(graph, switches) {
  let {values} = WireWorkshop.initialize(graph);
  const rows = [{values}];
  for(const id of switches) {
    const before = values, target = 1 - values[id];
    const result = WireModel.drive(graph,values,id,target);
    assert.notEqual(result.status,"unstable");
    values=result.values;
    rows.push({id,target,before,values});
  }
  return rows;
}

test("every starter keeps the visible parts, ports and internal component wiring",()=>{
  for(const lesson of WireWorkshop.lessons) {
    const solved=WireWorkshop.build(lesson.id), copy=WireWorkshop.starter(lesson.id);
    const membersOnly=solved.wires.filter(w=>{
      const group=WireComponents.owner(solved,w.from);
      return group && group.members.includes(w.to);
    });
    assert.deepEqual(copy.nodes,solved.nodes,lesson.id);
    assert.deepEqual(copy.groups,solved.groups,lesson.id);
    assert.deepEqual(copy.wires,membersOnly,lesson.id);
    assert.ok(WireComponents.valid(copy));
    copy.wires.push({from:"new",to:"wire",pin:0});
    assert.deepEqual(WireWorkshop.starter(lesson.id).wires,membersOnly,"independent copy");
  }
});

test("hints reveal only the requested sockets and never the complete circuit",()=>{
  for(const lesson of WireWorkshop.lessons) {
    const solved=WireWorkshop.build(lesson.id), start=WireWorkshop.diagram(lesson.id);
    assert.equal(start.wires.length,0);
    assert.deepEqual(start.parts,WireComponents.visible(solved));
    const shown=new Set();
    assert.ok(lesson.hints.length>2,lesson.id);
    for(const hint of lesson.hints.slice(0,2)) {
      assert.ok(hint.text.trim(),lesson.id);
      assert.equal(hint.pins?.length || 0,0,lesson.id+" reasoning hint");
    }
    for(const [i,hint] of lesson.hints.entries()) {
      for(const pin of hint.pins || []) shown.add(pin);
      const diagram=WireWorkshop.diagram(lesson.id,i+1);
      assert.deepEqual(new Set(diagram.wires.map(w=>w.target.id+":"+w.pinName)),shown,lesson.id);
      assert.deepEqual(diagram.parts,start.parts);
    }
    // Count sockets at the component boundary. A bundled input can feed multiple gates inside.
    const visibleInputs=start.parts.reduce((n,p)=>n+(p.type==="GROUP"?p.inputs.length:WireModel.types[p.type].inputs),0);
    assert.ok(shown.size<visibleInputs,lesson.id);
  }
});

test("the first lamp responds only after the learner connects it",()=>{
  const g=WireWorkshop.build("lamp");
  assert.equal(run(g,["s"]).at(-1).values.q,null);
  g.wires.push({from:"s",to:"q",pin:0});
  assert.deepEqual(run(g,["s","s"]).map(r=>r.values.q),[0,1,0]);
});

test("opposite feedback endings with identical final switches",()=>{
  const g=WireWorkshop.build("feedback");
  const ending = sequence => {
    const {b,c,q}=run(g,sequence).at(-1).values;
    return [b,c,q];
  };
  assert.deepEqual(ending(["b"]),[1,0,0]);
  assert.deepEqual(ending(["b","c","c"]),[1,0,1]);
});

test("all later challenges can be completed through switch actions",()=>{
  const experiments={
    gate:["a","b","a"], chain:["c","a","b","c"], selector:["a","b","a","s","b","a","b"],
    loop:["lower","upper","lower","lower"],latch:["en","d","en","d","en","en","d"],edge:["d","clk","d","clk","clk"],
    shift:["d","clk","clk","d","clk"],counter:["clk","clk","run","clk","clk","clk","clk","clk","clk","clk"]
  };
  for(const [id,switches] of Object.entries(experiments)) {
    const graph=WireWorkshop.build(id), rows=run(graph,switches);
    assert.ok(WireComponents.valid(graph),id);
    const lesson=WireWorkshop.lessons.find(l=>l.id===id);
    for(const check of WireWorkshop.assess(lesson,rows).checks) assert.ok(check.done,id+" · "+check.label);
    assert.ok(WireWorkshop.assess(lesson,rows.slice(0,1)).checks.every(c=>!c.done),id+" at startup");
  }
});

test("the flip-flop credits holding a bit only after the next rising edge",()=>{
  const lesson=WireWorkshop.lessons.find(l=>l.id==="edge"), graph=WireWorkshop.build("edge");
  const rows=run(graph,["d","clk","d","clk","clk"]);
  const passed=rows.map((_,i)=>WireWorkshop.assess(lesson,rows.slice(0,i+1)).checks.filter(c=>c.done).length);
  assert.deepEqual(passed,[0,0,1,1,1,2]);
  assert.equal(WireWorkshop.assess(lesson,rows.filter((_,i)=>i!==4)).complete,false);
});

test("the NAND loop holds opposite lamp pairs at identical switch settings",()=>{
  const lesson=WireWorkshop.lessons.find(l=>l.id==="loop"), graph=WireWorkshop.build("loop");
  const actions=["lower","upper","lower","lower"];
  const rows=run(graph,actions);
  assert.deepEqual(rows.map(({values:v})=>[v.upper,v.lower,v.qLamp,v.barLamp]),[
    [0,0,1,1],[0,1,1,0],[1,1,1,0],[1,0,0,1],[1,1,0,1]
  ]);
  assert.deepEqual(rows.map((_,i)=>WireWorkshop.assess(lesson,rows.slice(0,i+1)).checks.filter(c=>c.done).length),[0,1,2,3,4]);
  for(const target of ["q","qBar","qLamp","barLamp"]) {
    const broken=WireWorkshop.build("loop");
    broken.wires=broken.wires.filter(w=>!(w.to===target && ["q","qBar"].includes(w.from)));
    assert.equal(WireWorkshop.assess(lesson,run(broken,actions)).complete,false,target);
  }
  // Swap the NAND input pins. The observed loop still demonstrates the objective.
  graph.wires.filter(w=>["q","qBar"].includes(w.to)).forEach(w=>w.pin=1-w.pin);
  assert.ok(WireWorkshop.assess(lesson,run(graph,actions)).complete);
});

test("a NAND wired to itself cannot pass as a two-gate return path",()=>{
  const lesson=WireWorkshop.lessons.find(l=>l.id==="loop"), graph=WireWorkshop.build("loop");
  graph.wires.find(w=>w.from==="qBar" && w.to==="q").from="q";
  const forced=run(graph,["lower"]), before=forced.at(-1).values;
  const release=WireModel.drive(graph,before,"upper",1);
  assert.equal(release.status,"unstable");
  const result=WireWorkshop.assess(lesson,[...forced,{id:"upper",before,values:release.values}]);
  assert.equal(result.checks[1].done,false);
  assert.equal(result.complete,false);
});

test("selector requires B and rejects a lamp driven only by the A branch",()=>{
  const lesson=WireWorkshop.lessons.find(l=>l.id==="selector"), graph=WireWorkshop.build("selector");
  const actions=["a","b","a","s","b","a","b"];
  assert.equal(WireWorkshop.assess(lesson,run(graph,["a","s"])).complete,false);
  // Both AND gates receive inverted S, the OR inputs are open, and A's AND drives the lamp.
  graph.wires=graph.wires.filter(w=>w.to!=="out" && w.to!=="q" && !(w.to==="high" && w.pin===0));
  graph.wires.push({from:"inv",to:"high",pin:0},{from:"low",to:"q",pin:0});
  for(const switches of [["a","s"],actions]) assert.equal(WireWorkshop.assess(lesson,run(graph,switches)).complete,false);
  const result=WireWorkshop.assess(lesson,run(graph,actions));
  assert.equal(result.lanes[1].outputs[1],0,"A=0 B=1 S=1 gives the wrong lamp value");
  assert.equal(result.checks[1].done,false);
});

test("selector accepts an equivalent, rearranged circuit and requires flips in each position of S",()=>{
  const lesson=WireWorkshop.lessons.find(l=>l.id==="selector"), graph=WireWorkshop.build("selector");
  graph.wires.filter(w=>["low","high","out"].includes(w.to)).forEach(w=>w.pin=1-w.pin);
  const result=WireWorkshop.assess(lesson,run(graph,["a","b","a","s","b","a","b"]));
  assert.ok(result.complete);
  assert.deepEqual(Array.from(result.lanes[0].outputs),[0,0,1,1]);
  assert.deepEqual(Array.from(result.lanes[1].outputs),[0,1,0,1]);
  // Visit all eight combinations by flipping S at each pair but change data only at S=0.
  const switches=["s","s","a","s","s","b","s","s","a","s"];
  assert.equal(WireWorkshop.assess(lesson,run(graph,switches)).checks[1].done,false);
});

test("AND, chain and edge lessons need observations on their actual lamps",()=>{
  for(const [id,switches,from,to] of [
    ["gate",["a","b","a"],"a","q"],["chain",["c","a","b","c"],null,"q"],
    ["edge",["d","clk","d","clk","clk"],null,"m"]
  ]) {
    const lesson=WireWorkshop.lessons.find(l=>l.id===id), graph=WireWorkshop.build(id);
    graph.wires=graph.wires.filter(w=>w.to!==to);
    if(from) graph.wires.push({from,to,pin:0});
    assert.equal(WireWorkshop.assess(lesson,run(graph,switches)).complete,false,id);
  }
});

test("feedback requires a demonstrated ending and counting starts with a known zero",()=>{
  const g=WireWorkshop.build("feedback");
  const ending=actions=>WireWorkshop.feedbackEnding(run(g,actions).map(r=>r.values));
  assert.equal(ending([]),null);
  assert.equal(ending(["b"]),0);
  assert.equal(ending(["b","c","c"]),1);
  g.wires=g.wires.filter(w=>w.to!=="q");
  assert.equal(ending(["b","c","c"]),null);
  const counter=WireWorkshop.build("counter"),l=WireWorkshop.lessons.find(l=>l.id==="counter");
  const count=["run","clk","clk","clk","clk","clk","clk","clk"];
  assert.equal(WireWorkshop.assess(l,run(counter,count)).complete,false);
  const unknown=run(counter,["clk","clk",...count]);
  unknown.find(r=>r.id==="clk" && r.target===1 && r.before.run===1).before.q1=null;
  assert.equal(WireWorkshop.assess(l,unknown).complete,false);
});
test("a synchronous clear reloads the counter from every reachable count",()=>{
  const g=WireWorkshop.build("counter");
  for(let count=0;count<4;count++) {
    const cycles=Array.from({length:2*count},()=>"clk");
    const rows=run(g,["run",...cycles,"run","clk"]), last=rows.at(-1).values;
    assert.deepEqual([rows[0].values.q1,rows[0].values.q0],[0,0]);
    assert.deepEqual([last.q1,last.q0],[0,0]);
  }
});

test("saved feedback runs earn credit only if the saved circuit reproduces their signals",()=>{
  const g=WireWorkshop.build("feedback");
  const runs=[["b"],["b","c","c"]].map(keys=>{
    const steps=run(g,keys).map(r=>r.values);
    return {steps,q:steps.at(-1).q};
  });
  g.runs=structuredClone(runs);
  WireWorkshop.restoreFeedbackRuns(g);
  assert.ok(g.runs.every(r=>!r.earlierAttempt));
  const edited=WireWorkshop.build("feedback");
  edited.runs=structuredClone(runs);
  edited.wires.find(w=>w.to==="x" && w.pin===0).from="c";
  WireWorkshop.restoreFeedbackRuns(edited);
  assert.deepEqual(edited.runs.map(r=>r.earlierAttempt),[false,true]);
});

test("compacting a live latch preserves external fan-out, stored state and connections",()=>{
  const g=WireWorkshop.build("latch"), ids=g.nodes.filter(n=>n.type==="NAND" || n.type==="NOT").map(n=>n.id);
  const before=run(g,["en","d","en","d"]).at(-1).values;
  const def=WireComponents.describe(g,ids), wiring=JSON.stringify(g.wires);
  const group=WireComponents.compact(g,def,"D latch");
  assert.equal(JSON.stringify(g.wires),wiring);
  assert.equal(group.inputs.find(p=>p.label==="Enable").ends.length,2);
  assert.equal(before.q,1);
  assert.equal(WireModel.evaluate(g,before).values.q,1);
  assert.equal(WireModel.drive(g,before,"en",1).values.q,0);
});

test("placing a definition twice gives two independently writable latches",()=>{
  const source=WireWorkshop.build("latch");
  const def=WireComponents.describe(source,source.nodes.filter(n=>["NOT","NAND"].includes(n.type)).map(n=>n.id));
  def.label="D latch";
  const graph={nodes:[],wires:[]};
  for(const prefix of ["a","b"]) {
    const group=WireComponents.place(graph,def,100,100);
    for(const port of group.inputs) {
      const id=prefix+port.label;
      graph.nodes.push({id,type:"SWITCH",label:id,x:0,y:0});
      port.ends.forEach(e=>graph.wires.push({from:id,to:e.id,pin:e.pin}));
    }
    graph.nodes.push({id:prefix,type:"LAMP",label:prefix,x:0,y:0});
    graph.wires.push({from:group.outputs[0].ends[0].id,to:prefix,pin:0});
  }
  assert.ok(WireComponents.valid(graph));
  const steps=["aEnable","bEnable","aD","aEnable","aD","bD","bD"];
  const rows=run(graph,steps), v=rows.at(-1).values;
  assert.deepEqual([v.a,v.b],[1,0]);
  assert.deepEqual([rows.at(-2).values.a,rows.at(-2).values.b],[1,1]);
});
