"use strict";

const WireWorkshop = (() => {
  // Checkpoints use settled values from the active board's simulation history.
  const seen = (history, match) => history.some(({values}) =>
    Object.entries(match).every(([id,bit]) => values[id] === bit));
  function transition(history, id, predicate) {
    return history.some(row => row.id === id && row.before &&
      row.before[id]!==row.values[id] && predicate(row.before,row.values));
  }
  function holdsUntilNextRise(history) {
    const actions=history.filter(row=>row.before && (row.id==="d" || row.id==="clk"));
    return actions.some((dataChange,index)=>{
      const clockLow=actions[index+1], nextRise=actions[index+2];
      if(dataChange.id!=="d" || clockLow?.id!=="clk" || nextRise?.id!=="clk") return false;
      const held=dataChange.values, prepared=clockLow.values, captured=nextRise.values;
      return dataChange.before.d===1 && dataChange.before.q===1 &&
        held.d===0 && held.clk===1 && held.m===1 && held.q===1 &&
        prepared.d===0 && prepared.clk===0 && prepared.m===0 && prepared.q===1 &&
        captured.d===0 && captured.clk===1 && captured.m===0 && captured.q===0;
    });
  }
  const isBit=value=>value===0 || value===1;
  function loopShows(values,q) {
    return values.q===q && values.qLamp===q && values.qBar===1-q && values.barLamp===1-q;
  }
  // Record both ends of a learner's flip. The starting row alone earns no credit.
  function selectorTrials(history) {
    const lanes=[0,1].map(()=>({outputs:Array(4).fill(undefined),flipped:new Set()}));
    for(const row of history) {
      if(!["a","b","s"].includes(row.id) || !row.before || row.before[row.id]===row.values[row.id]) continue;
      for(const v of [row.before,row.values]) {
        if(![v.a,v.b,v.s].every(isBit)) continue;
        const outputs=lanes[v.s].outputs, pair=v.a*2+v.b, expected=v.s?v.b:v.a;
        // A wrong result stays visible even if a stateful circuit later happens to agree.
        if(outputs[pair]===undefined || outputs[pair]===expected) outputs[pair]=v.q ?? null;
      }
      if(row.id!=="s" && isBit(row.values.s) && row.before.s===row.values.s) lanes[row.values.s].flipped.add(row.id);
    }
    return lanes;
  }
  function testedLane(lanes,s) {
    const {outputs,flipped}=lanes[s];
    return flipped.has("a") && flipped.has("b") &&
      outputs.every((q,pair)=>q===(s?pair%2:Math.floor(pair/2)));
  }
  function counterCycle(history) {
    let rises=0,loaded=false;
    for(const row of history) {
      if(row.id!=="clk" || row.before.clk!==0 || row.values.clk!==1) continue;
      const a=row.before,b=row.values;
      if(b.run===0) {loaded=b.q1===0 && b.q0===0;rises=0;continue;}
      if(!loaded) continue;
      if(b.run!==1 || ![a.q1,a.q0,b.q1,b.q0].every(isBit)) {rises=0;continue;}
      const from=2*a.q1+a.q0,to=2*b.q1+b.q0;
      if(to!==(from+1)%4) rises=0;
      else if(from===0) rises=1;
      else rises=rises===from?rises+1:0;
      if(rises===4) return true;
    }
    return false;
  }
  function feedbackEnding(steps) {
    if(!steps || steps.length<2) return null;
    const first=steps[0],last=steps.at(-1);
    if(first.b!==0 || first.c!==0 || first.y!==0 || first.q!==0 || last.b!==1 || last.c!==0) return null;
    let held=0;
    for(const step of steps) {
      if(!isBit(step.b) || !isBit(step.c)) return null;
      held=step.c | (step.b & held);
      if(step.y!==held || step.q!==held || step.x!==(step.b & held)) return null;
    }
    return held;
  }
  // Older boards saved traces without identifying the wiring they came from.
  // Replay the recorded B/C changes on the saved circuit before crediting them.
  function restoreFeedbackRuns(graph) {
    if(graph.lesson!=="feedback" || !graph.runs?.length || graph.runStart!==undefined) return;
    const initial=WireModel.initialize(graph).values;
    for(const run of graph.runs) {
      let values=initial;
      run.earlierAttempt=!isBit(run.q) || feedbackEnding(run.steps)!==run.q || !run.steps.every(step=>{
        const changed=["b","c"].filter(id=>values[id]!==step[id]);
        if(changed.length>1) return false;
        if(changed.length) {
          const id=changed[0];
          if(!graph.nodes.some(n=>n.id===id && (n.type==="SWITCH" || n.type==="BUTTON"))) return false;
          values=WireModel.drive(graph,values,id,step[id]).values;
        }
        return ["x","y","q"].every(id=>values[id]===step[id]);
      });
    }
    graph.runStart=0;
  }
  const lessons = [
    {id:"lamp",title:"Light a lamp",challenge:"Connect the switch to the lamp. Can you light it, then send it dark again?",
      objective:"Use a wire to carry both switch values to a lamp.",takeaway:"You sent 1 and then 0 down the wire. The lamp followed the switch in both directions.",
      hints:[{text:"Which part lets you choose a value, and which part lets you see it?"},
        {text:"Imagine turning the switch on and then off. What two changes would you look for to tell whether the lamp follows the switch?"},
        {text:"Find the filled dot on the switch and the hollow dot on the lamp. Click one, then the other, or drag between them."},{text:"Press the colored face of the switch. The number on the lamp shows what reached it."}],
      checks:[["Turn the switch on to light the lamp",h=>transition(h,"s",(a,b)=>a.q===0 && b.s===1 && b.q===1)],["Turn it off to darken the lamp",h=>transition(h,"s",(a,b)=>a.q===1 && b.s===0 && b.q===0)]]},
    {id:"gate",title:"Try two inputs",challenge:"Wire A and B into AND and take its output to the lamp. Try all four switch settings.",
      objective:"Find out when an AND gate outputs 1.",takeaway:"You tested all four settings. Both switches had to be on to light the lamp.",
      coverage:"This board connects switches and lamps directly to gates. The Wokwi template adds numbered chip input and output blocks and a seven-segment display. Pin assignment and lighting a letter still need those parts.",
      hints:[{text:"Imagine a game that starts only when both players press ready. What should happen if just one player is ready?"},
        {text:"List the four settings for A and B. For each one, predict whether the lamp should light. Which pair of tests would tell you if B matters?"},
        {text:"Take A to the upper input of X. Which switch could drive its lower input?",pins:["x:A"]},
        {text:"Take X’s output to the lamp. Try A by itself, then raise B. Compare their history rows.",pins:["q:IN"]}],
      checks:[["Keep the lamp dark with both switches off, A alone and B alone",h=>
        [[0,0],[1,0],[0,1]].every(([a,b])=>seen(h,{a,b,x:0,q:0}))],
        ["Turn on the second switch to light the lamp",h=>["a","b"].some(id=>transition(h,id,(a,b)=>a.q===0 && b.a===1 && b.b===1 && b.x===1 && b.q===1))]]},
    {id:"chain",title:"Follow two gates",challenge:"Light Y with switch C. Keep Y lit while changing the output of the AND gate, X. Can you then lower C and keep the lamp on?",
      objective:"Trace how either input to OR can keep the lamp lit while the other input changes.",takeaway:"C lit the lamp first. You raised X while C held the lamp on, then X kept it lit when C fell.",
      coverage:"Download the prepared AND–OR circuit and import edits made in Wokwi. To try another sandbox design in Wokwi, rebuild its wiring there.",
      hints:[{text:"The last gate is OR. If one of its inputs is already 1, what could happen at the other input without changing the lamp?"},
        {text:"Imagine C is keeping the lamp lit. Before you turn C off, what must be true about X if the lamp is to stay lit?"},
        {text:"Wire switches A and B to X. Follow X’s output across to the upper input of Y.",pins:["x:A","x:B","y:A"]},
        {text:"Give C its own path into Y. Connect the lamp and look for two rows where X changes while Y stays high.",pins:["y:B"]}],
      checks:[["Raise C with X low and light the lamp",h=>transition(h,"c",(a,b)=>a.q===0 && b.x===0 && b.c===1 && b.y===1 && b.q===1)],
        ["Raise X while C holds the lamp on",h=>["a","b"].some(id=>transition(h,id,(a,b)=>a.x===0 && b.x===1 && a.q===1 && b.q===1 && b.y===1 && b.c===1))],
        ["Lower C while X keeps the lamp on",h=>transition(h,"c",(a,b)=>a.q===1 && b.c===0 && b.x===1 && b.y===1 && b.q===1)]]},
    {id:"feedback",title:"Same switches, different lamp",challenge:"Start each run with both switches low. Finish with B on and C off. Save a dark ending and a lit ending using the same wiring.",
      objective:"Show that feedback lets one circuit remember different values at the same switch setting.",takeaway:"Both runs ended at B = 1 and C = 0 on the same circuit. The feedback path held the value set by each run’s switch history.",
      hints:[{text:"Two runs end with the same switch settings but different lamp readings. What could be different about the moment just before each run ends?"},
        {text:"Start with the lamp lit and imagine taking away the switch signal that first lit it. What signal from inside the circuit could help it stay lit?"},
        {text:"Start with a chain from X to Y to the lamp. That leaves an unused input on each gate for a switch.",pins:["y:A","q:IN"]},
        {text:"Bring Y back to the upper input of X. Connect B to X and C to Y. Try raising B before C in one run.",pins:["x:A"]},
        {text:"With B on, briefly raise C. Lower C and inspect the return wire before saving the ending."}],
      checks:[["Save a dark ending",(h,r)=>r.includes(0)],["Save a lit ending",(h,r)=>r.includes(1)]]},
    {id:"selector",title:"Choose a signal",challenge:"Hold S low and try all four A/B settings. Repeat with S high. Then leave A and B different and flip only S.",
      objective:"Use S to choose which switch controls the lamp. At S = 0 the lamp follows A. At S = 1 it follows B.",
      takeaway:"You changed both data switches in each position of S. Across all eight settings, the lamp followed A with S low and B with S high.",
      after:"To reuse your selector, Shift-click its four gates and choose Group as component. Name the exposed pins, compact it, then try a second copy from Add part.",
      hints:[{text:"Imagine A and B are both 1. If the lamp lights, can you tell which switch it followed? Choose a better pair of test values."},
        {text:"Keep S still and change one data switch at a time. Which change should show up at the lamp? What would you expect after flipping S?"},
        {text:"A and B each need their own AND gate. Feed S into the inverter so you have both S and its opposite.",pins:["low:A","high:B","inv:IN"]},
        {text:"Use inverted S to open the A path and S to open the B path. Bring both paths together at the OR gate, then drive the lamp.",pins:["low:B","high:A"]},
        {text:"Set A high and B low. Flip S and follow the branch that carries the 1."}],
      checks:[["With S low, flip A and B and verify that the lamp follows A for all four settings",(_h,_r,lanes)=>testedLane(lanes,0)],
        ["With S high, flip A and B and verify that the lamp follows B for all four settings",(_h,_r,lanes)=>testedLane(lanes,1)],
        ["Flip only S to change the lamp while A and B differ",h=>transition(h,"s",(a,b)=>
          isBit(b.a) && isBit(b.b) && b.a!==b.b && a.a===b.a && a.b===b.b && a.q===(a.s?a.b:a.a) && b.q===(b.s?b.b:b.a))]]},
    {id:"loop",title:"Trace a feedback loop",
      objective:"Trace a change around two gates. The loop has settled when one more trip leaves both outputs unchanged.",
      challenge:"Give each NAND a switch and a lamp. Wire Q into Q bar, then Q bar back into Q. Leave Upper at 0 and turn Lower on. A 0 on either NAND input forces its output to 1. Start at Q. What bit goes out, and what bit comes back? Predict both lamps before turning Upper on.",
      takeaway:"With both switches at 1, you saw Q hold each bit. When Q was 1, Q bar returned 0 and kept Q at 1. When Q was 0, Q bar returned 1 and kept Q at 0.",
      hints:[{text:"A NAND gate gives 0 only when both inputs are 1. If you know one input is 0, can you predict its output before you know the other input?"},
        {text:"Pick a gate whose output you can predict. Use that value to work out the other gate’s output, then come back to the first. Would its answer change on a second trip?"},
        {text:"Connect Upper to Q’s A input and Lower to Q bar’s B input. Give each gate its own lamp so you can see both outputs.",pins:["q:A","qBar:B"]},
        {text:"Follow Q’s output to the A input of Q bar. Now follow Q bar’s output back to the B input of Q. One trip around the loop visits both gates.",pins:["qBar:A","q:B"]},
        {text:"With both switches off, both NANDs have a 0 input and both lamps light. Leave Upper off and turn Lower on. Q still sends 1 to Q bar. Q bar now has two 1s, so it returns 0. What will that 0 do when you turn Upper on?"},
        {text:"With both switches at 1, turn Lower off. Start your prediction at Q bar this time. Use Replay last flip to watch the change reach Q and return. Turn Lower on again and compare the two history rows with both switches at 1."}],
      checks:[["With Upper at 0, turn Lower on. See Q stay lit and Q bar go dark",h=>transition(h,"lower",(a,b)=>b.upper===0 && b.lower===1 && a.qLamp===1 && a.barLamp===1 && loopShows(b,1))],
        ["Raise Upper. See the returning 0 keep Q lit",h=>transition(h,"upper",(a,b)=>b.upper===1 && b.lower===1 && loopShows(a,1) && loopShows(b,1))],
        ["With Upper at 1, turn Lower off. See Q bar light and Q go dark",h=>transition(h,"lower",(a,b)=>b.upper===1 && b.lower===0 && loopShows(a,1) && loopShows(b,0))],
        ["Raise Lower again. See the returning 1 keep Q dark",h=>transition(h,"lower",(a,b)=>b.upper===1 && b.lower===1 && loopShows(a,0) && loopShows(b,0))]]},
    {id:"latch",title:"Hold a bit",challenge:"Find the Q and Q bar loop again. This time D and Enable control its two inputs. Write a 1, close the latch and lower D. Reopen it to write a 0. Can you keep that 0 when D goes high again?",
      objective:"Use Enable to choose when Q follows D and when Q holds a stored bit.",takeaway:"Q followed D while Enable was high. With Enable low, both the stored 1 and the stored 0 survived a change at D.",
      hints:[{text:"Suppose Q and D both read 1. How could you tell whether Q is remembering the 1 or simply following D?"},
        {text:"Imagine changing D from 1 to 0 twice, once with Enable on and once with it off. In which trial should Q keep its old value?"},
        {text:"Trace one round trip with your finger. Start at Q’s output and go to Q bar’s A input. Then start at Q bar’s output and return to Q’s B input.",pins:["lb:A","lq:B"]},
        {text:"Enable drives both input gates. Send D to Set and its inverse to Reset. Feed Set to Q, Reset to Q bar, and Q to the lamp.",pins:["ls:B","lr:B","ln:IN","lr:A"]},
        {text:"Raise Enable and D. Lower Enable first, then D. What happens when you open Enable again?"}],
      checks:[["Raise D with Enable high and see Q rise",h=>transition(h,"d",(a,b)=>a.q===0 && b.d===1 && b.en===1 && b.q===1)],["Keep Q high as D falls with Enable low",h=>transition(h,"d",(a,b)=>b.d===0 && b.en===0 && a.q===1 && b.q===1)],
        ["Reopen Enable to write a 0",h=>transition(h,"en",(a,b)=>a.q===1 && b.en===1 && b.d===0 && b.q===0)],
        ["Keep Q low as D rises with Enable low",h=>transition(h,"d",(a,b)=>a.q===0 && b.en===0 && b.d===1 && b.q===0)]]},
    {id:"edge",title:"Catch a rising edge",
      objective:"Build a flip-flop that saves one bit at a clock tick and holds it until the next tick.",
      context:"D is the data input. Set it to the 0 or 1 you want to save. Q is the saved bit. The Master lamp is an inside view of the first latch, which gets the next value ready while Clock is at 0.",
      challenge:"A clock is a repeating 0 and 1 signal that lets several circuits update together. Here you flip Clock by hand. Going from 0 to 1 is a rising edge. That is when Q takes the value at D. Flip back to 0 so you can make another rising edge.",
      takeaway:"Q saved 1 when Clock went from 0 to 1. It held that 1 while D changed and while Clock went back to 0. Only the next rising edge saved the new 0.",
      after:"D flip-flop is now in Add part. In the next exercise, two copies share one clock to move a bit from one stage to the next.",
      coverage:"You can change D on either side of a manual clock edge. Each input settles before the next one. Comparing closely spaced changes needs a timed input sequence and a shared waveform.",
      hints:[{text:"D is 1 and Clock is 0. Clock goes up to 1 and stays there. If you change D while Clock is still at 1, should Q take the new value or remember the value from the tick?"},
        {text:"Suppose Q has just saved 1. You turn D to 0 and then turn Clock to 0. Before the next tick, which lamp could show the new 0 while the other still shows the saved 1?"},
        {text:"Wire the D switch to D on the Master latch. Connect that latch’s Q output to both the Master lamp and the D input on the Slave latch.",pins:["group1:D","group2:D","m:IN"]},
        {text:"Wire Clock to Invert CLK and its output to Enable on the Master latch. Wire Clock directly to Enable on the Slave latch. Connect the Slave latch’s Q output to the Q lamp.",pins:["fk:IN","group1:Enable","group2:Enable"]},
        {text:"Watch Master while Clock is at 0. Then watch Q as Clock moves to 1. Which lamp shows the bit before the tick, and which one shows it afterward?"}],
      checks:[["Save a 1 on a rising edge",h=>transition(h,"clk",(a,b)=>
        a.clk===0 && a.d===1 && a.m===1 && a.q!==1 && b.clk===1 && b.d===1 && b.m===1 && b.q===1),
        "With Clock at 0, set D to 1. Master lights first. Flip Clock to 1. Q lights and Master stays lit."],
        ["Keep that 1 until the next rising edge",holdsUntilNextRise,
          "Leave Clock at 1 and set D to 0. Q stays lit. Flip Clock to 0. Master goes dark and Q stays lit. Flip Clock to 1 again. Q now goes dark."]]},
    {id:"shift",title:"Shift a bit",
      objective:"Link two flip-flops so a bit moves one position per clock tick. This chain is called a shift register.",
      context:"In the previous exercise, one flip-flop stored one bit. Here you add one more copy, giving you two storage positions. The D switch feeds Stage 1, and Stage 1 feeds Stage 2. The Q1 and Q2 lamps show what each stage has saved.",
      challenge:"Both stages share Clock. On each flip from 0 to 1, Stage 1 saves a new bit from D and Stage 2 saves what Stage 1 held just before the flip. Send in a 1, then a 0 on the next tick. Watch the same 1 move from Q1 to Q2.",
      takeaway:"Q1 saved a 1. On the next tick, Q2 took that same 1 while Q1 saved the new 0. Add more copies on the same clock to make a longer chain. You can feed in one new bit per tick, and each saved bit moves one position per tick.",
      hints:[{text:"Think of the instant before a tick. What value is waiting for Stage 1? What value is waiting for Stage 2? Both stages save their answers at the same instant."},
        {text:"Suppose Q1 is lit, Q2 is dark and D is 0. Write down those three values before the tick. Use that snapshot to predict which lamp will light after the tick."},
        {text:"Wire the Clock switch to the CLK input on each stage. Both stages save a bit on the same change from 0 to 1.",pins:["group1:CLK","group2:CLK"]},
        {text:"Wire the D switch to D on Stage 1. Connect Q on Stage 1 to D on Stage 2 and to the Q1 lamp. Connect Q on Stage 2 to the Q2 lamp.",pins:["group1:D","group2:D"]},
        {text:"Before the second tick, compare the D switch with the Q1 lamp. Which value reaches the D input of Stage 2?"}],
      checks:[["Save 1 in Q1",h=>transition(h,"clk",(a,b)=>a.q1===0 && a.q2===0 && b.d===1 && b.clk===1 && b.q1===1 && b.q2===0),
        "Start with D and Clock at 0. Flip Clock to 1 and back to 0 twice to clear both stages. Both lamps should be off. Now set D to 1 and flip Clock to 1. Q1 lights and Q2 stays dark."],
        ["Move that 1 to Q2 on the next tick",h=>
          transition(h,"d",(a,b)=>b.d===0 && a.q1===1 && b.q1===1 && a.q2===0 && b.q2===0) &&
          transition(h,"clk",(a,b)=>a.q1===1 && a.q2===0 && b.d===0 && b.clk===1 && b.q1===0 && b.q2===1),
        "Set D back to 0. Q1 stays lit. Flip Clock back to 0, then to 1 again. Q2 takes the old 1 from Q1 and lights up. Q1 takes the new 0 from D and goes dark."]]},
    {id:"counter",title:"Count four ticks",
      objective:"Build a scoreboard that counts your clock ticks. With Count on, it should go from 0 to 1, then 2, then 3, then back to 0.",
      context:"The Ones lamp is worth 1 when it lights up. The Twos lamp is worth 2. Add up just the lamps that are on to read your score.",
      challenge:"Clock is a switch you flip by hand. Each flip from 0 to 1 is one tick. On that tick, the counter looks at the Count switch. Count on means add one. Count off means start again at zero. Between ticks, the lamps keep showing the last score.",
      takeaway:"Your lamps counted 1, 2, 3, then 0. Two lamps have just four different patterns. One more tick after 3 brought you back to the starting pattern.",
      coverage:"You make each tick by hand. To count on its own, the board would need a part that keeps ticking. To check a pattern you invent, it would need a place to enter your guesses.",
      hints:[{text:"Write the scores 0, 1, 2, 3, then 0 again. Under each score, sketch the Ones and Twos lamps. Which lamps need to be lit to make each score?"},
        {text:"Compare each sketch with the next. When does Ones change? Look only at the steps where Twos changes. What did Ones show just before each of those ticks?"},
        {text:"Start with the clock and the lamps. Take one wire from Clock to CLK on each memory box. Q shows what a box remembers. Follow each Q wire to its matching lamp.",pins:["group1:CLK","group2:CLK","q0:IN","q1:IN"]},
        {text:"A Q pin can feed a lamp and a gate at the same time. Trace the new wires from Ones memory back to Flip ones (NOT) and Carry (XOR). Which memory box feeds the other input of Carry?",pins:["toggle:IN","carry:A","carry:B"]},
        {text:"Count goes to B on both Next gates. Each Next gate sends its answer to D on its own memory box. Two A pins are still empty. Look at the outputs of Flip ones and Carry. Which result belongs to the ones, and which to the twos?",pins:["group1:D","group2:D","d0:B","d1:B"]}],
      checks:[["Start your score at zero",h=>transition(h,"clk",(_a,b)=>b.clk===1 && b.run===0 && b.q1===0 && b.q0===0),
        "Turn Count off and flip Clock from 0 to 1. Both lamps should be dark. Now your score is zero, ready for the first point."],
        ["Count four ticks",counterCycle,
          "Turn Count on and leave it on. Flip Clock down to 0, then up to 1. Read your score. Do this four times in all. Does your scoreboard count up and come back to zero?"]]},
  ];

  function assess(lesson,history,endings=[]) {
    const lanes=lesson.id==="selector"?selectorTrials(history):null;
    const checks=lesson.checks.map(([label,test,detail])=>({label,detail,done:test(history,endings,lanes)}));
    return {checks,lanes,complete:checks.every(c=>c.done)};
  }

  function build(id) {
    const graph={nodes:[],wires:[],preset:"workshop",lesson:id};
    const add=(id,type,label,x,y)=>{graph.nodes.push({id,type,label,x,y});return id;};
    const link=(from,to,pin=0)=>graph.wires.push({from,to,pin});
    const input=(key,label,x,y)=>add(key,"SWITCH",label,x,y);
    const lamp=(key,label,from,x,y)=>{add(key,"LAMP",label,x,y);link(from,key);};

    function wireStoragePair(q,nq,set,reset) {
      link(set,q);link(nq,q,1);link(q,nq);link(reset,nq,1);
    }
    // The latch drives the same storage pair that learners wired by hand.
    function latch(prefix,data,enable,x,y) {
      const gate=(suffix,type,label,dx,dy)=>add(prefix+suffix,type,label,x+dx,y+dy);
      const inv=gate("n","NOT","Invert D",0,125);
      const set=gate("s","NAND","Set gate",175,0), reset=gate("r","NAND","Reset gate",175,125);
      const q=gate("q","NAND","Q",385,0), nq=gate("b","NAND","Q bar",385,125);
      link(data,inv);link(data,set);link(enable,set,1);link(inv,reset);link(enable,reset,1);
      wireStoragePair(q,nq,set,reset);
      return {q,ids:[inv,set,reset,q,nq]};
    }
    function flipflop(prefix,data,clock,x,y) {
      const inverted=add(prefix+"k","NOT","Invert CLK",x,y+150);link(clock,inverted);
      const master=latch(prefix+"m",data,inverted,x+170,y);
      const slave=latch(prefix+"s",master.q,clock,x+780,y);
      for(const [label,stage] of [["Master",master],["Slave",slave]])
        for(const n of graph.nodes) if(stage.ids.includes(n.id)) n.stage=label;
      return {q:slave.q,master,slave,ids:[inverted,...master.ids,...slave.ids]};
    }
    function block(ids,label,x,y,names) {
      const def=WireComponents.describe(graph,ids);
      for (const pin of def.inputs) pin.label=names[pin.label] || pin.label;
      return WireComponents.compact(graph,def,label,x,y);
    }
    if (id==="lamp") {
      input("s","Switch",110,130);add("q","LAMP","Lamp",375,130);
    } else if (["gate","chain","feedback"].includes(id)) {
      if (id!=="feedback") input("a","A",90,80);
      input("b","B",90,190);
      add("x","AND","X",310,135);link(id==="feedback"?"y":"a","x");link("b","x",1);
      if (id==="gate") lamp("q","Lamp","x",525,135);
      else {
        input("c","C",90,310);add("y","OR","Y",525,145);link("x","y");link("c","y",1);
        lamp("q","Lamp","y",728,145);
      }
    } else if (id==="selector") {
      input("a","A",90,80);input("s","S",90,205);input("b","B",90,325);
      add("inv","NOT","Invert S",280,160);link("s","inv");
      add("low","AND","A path",460,90);link("a","low");link("inv","low",1);
      add("high","AND","B path",460,285);link("s","high");link("b","high",1);
      add("out","OR","Selected",665,180);link("low","out");link("high","out",1);lamp("q","Lamp","out",850,180);
    } else if (id==="loop") {
      input("upper","Upper",85,85);input("lower","Lower",85,275);
      add("q","NAND","Q",325,99);add("qBar","NAND","Q bar",518,261);
      wireStoragePair("q","qBar","upper","lower");
      lamp("qLamp","Q lamp","q",755,99);lamp("barLamp","Q bar lamp","qBar",755,261);
    } else if (id==="latch") {
      input("d","D",80,95);input("en","Enable",80,300);
      const stage=latch("l","d","en",255,105);lamp("q","Q lamp",stage.q,837,105);
    } else if (id==="edge") {
      input("d","D",80,85);input("clk","Clock",80,260);
      const stage=flipflop("f","d","clk",291,115);
      lamp("m","Master",stage.master.q,465,58);lamp("q","Q",stage.q,850,165);
      block(stage.master.ids,"Master latch",400,170,{"Invert CLK":"Enable"});
      block(stage.slave.ids,"Slave latch",635,170,{Q:"D",Clock:"Enable"});
      graph.nodes.find(n=>n.id==="fk").x=220;
    } else if (id==="shift" || id==="counter") {
      const shift=id==="shift";
      input(shift?"d":"run",shift?"D":"Count",88,85);input("clk","Clock",88,290);
      if (!shift) {
        add("toggle","NOT","Toggle Q0",245,70);add("carry","XOR","Carry",245,210);
        add("d0","AND","Next Q0",450,70);add("d1","AND","Next Q1",450,210);
        link("fsq","toggle");link("fsq","carry");link("gsq","carry",1);
        link("toggle","d0");link("run","d0",1);link("carry","d1");link("run","d1",1);
      }
      const first=flipflop("f",shift?"d":"d0","clk",200,90);
      const second=flipflop("g",shift?first.q:"d1","clk",200,90);
      lamp(shift?"q1":"q0",shift?"Q1":"Q0",first.q,shift?435:870,70);
      lamp(shift?"q2":"q1",shift?"Q2":"Q1",second.q,shift?695:870,215);
      block(first.ids,shift?"Stage 1":"Low bit",shift?335:645,shift?170:78,{Clock:"CLK","Next Q0":"D"});
      block(second.ids,shift?"Stage 2":"High bit",shift?565:645,shift?200:228,{Clock:"CLK",Q:"D","Next Q1":"D"});
    }
    updateCounterNames(graph);
    return graph;
  }

  // Apply the same labels to new boards and earlier saved counters. Keep learner names.
  function updateCounterNames(graph) {
    if(graph.lesson!=="counter") return;
    const names={q0:["Q0","Ones lamp"],q1:["Q1","Twos lamp"],toggle:["Toggle Q0","Flip ones"],
      d0:["Next Q0","Next ones"],d1:["Next Q1","Next twos"]};
    for(const node of graph.nodes) {
      const pair=names[node.id];
      if(pair && node.label===pair[0]) node.label=pair[1];
    }
    for(const group of graph.groups || []) {
      if(group.members.includes("fsq") && group.label==="Low bit") group.label="Ones memory";
      if(group.members.includes("gsq") && group.label==="High bit") group.label="Twos memory";
    }
  }

  function isInsideComponent(graph,wire) {
    const owner=WireComponents.owner(graph,wire.from);
    return !!owner && owner===WireComponents.owner(graph,wire.to) &&
      !WireComponents.terminal(owner,wire.to,wire.pin);
  }

  function starter(id) {
    const graph=build(id);
    // A latch or flip-flop is supplied as a working part. Only wiring on the
    // learner's side of its exposed pins belongs to the exercise.
    graph.wires=graph.wires.filter(w=>isInsideComponent(graph,w));
    graph.starter=true;
    return graph;
  }

  // Hints name a visible destination socket. Resolve its real driver from the
  // worked circuit, coalescing fan-out to the internals of a compound input.
  function diagram(id,hintCount=0) {
    const graph=build(id), parts=WireComponents.visible(graph);
    const lesson=lessons.find(l=>l.id===id);
    const pins=new Set(lesson.hints.slice(0,hintCount).flatMap(h=>h.pins || []));
    const wires=[];
    for(const w of graph.wires) {
      if(isInsideComponent(graph,w)) continue;
      const source=WireComponents.owner(graph,w.from) || graph.nodes.find(n=>n.id===w.from);
      const target=WireComponents.owner(graph,w.to) || graph.nodes.find(n=>n.id===w.to);
      let input=w.pin,output=0;
      let pinName=WireModel.types[target.type]?.inputs===1?"IN":w.pin===0?"A":"B";
      if(target.type==="GROUP") {
        const pin=WireComponents.terminal(target,w.to,w.pin);
        input=target.inputs.indexOf(pin);pinName=pin.label;
      }
      if(!pins.delete(target.id+":"+pinName)) continue;
      if(source.type==="GROUP") output=source.outputs.indexOf(WireComponents.terminal(source,w.from,-1));
      const current=lesson.hints[hintCount-1]?.pins?.includes(target.id+":"+pinName);
      wires.push({source,target,input,output,pinName,current});
    }
    return {parts,wires,lesson:id};
  }
  function initialize(graph) {
    let result=WireModel.initialize(graph);
    // Clock zeros through the actual gates so a fresh register has a known
    // starting state. The same switches can reproduce this startup by hand.
    if (!graph.starter && ["shift","counter"].includes(graph.lesson) && graph.nodes.some(n=>n.id==="clk" && n.type==="SWITCH")) {
      const pulses=graph.lesson==="shift"?2:1;
      for(let i=0;i<pulses;i++) for(const level of [1,0]) result=WireModel.drive(graph,result.values,"clk",level);
    }
    return result;
  }
  return {lessons,build,starter,diagram,initialize,assess,feedbackEnding,restoreFeedbackRuns,updateCounterNames};
})();
