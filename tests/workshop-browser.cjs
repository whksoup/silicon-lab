// Run with Playwright on NODE_PATH and an installed Chrome (or set CHROME_CHANNEL).
// The launcher chooses a disposable port. All browser contexts are temporary.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { chromium } = require("playwright");

const sequences = {
  lamp:["s","s"], gate:["a","b","a"], chain:["c","a","b","c"], feedback:["b"],
  selector:["a","b","a","s","b","a","b"], loop:["lower","upper","lower","lower"],
  latch:["en","d","en","d","en","en","d"], edge:["d","clk","d","clk","clk"],
  shift:["clk","clk","clk","clk","d","clk","clk","d","clk"],
  counter:["clk","clk","run","clk","clk","clk","clk","clk","clk","clk"]
};
const storageKey="silicon-lab.wire-boards.v1";
const tap=(p,id)=>p.locator("#"+id).tap();
const see=(p,selector)=>p.locator(selector).isVisible();
const pin=(p,selector)=>p.locator("#wx-board "+selector);
async function tapPin(p,selector) {
  const jack=pin(p,selector), label=await jack.getAttribute("aria-label");
  await jack.tap();
  if(await see(p,"#wx-pin-dialog[open]")) {
    await p.locator("#wx-pin-choices").getByRole("button",{name:label,exact:true}).tap();
    return true;
  }
  return false;
}
async function wiring(p,id) {
  // Read the target schematic. Every connection below is made through the UI.
  return p.evaluate(id=>{
    const graph=WireWorkshop.build(id);
    if(id==="lamp") graph.wires.push({from:"s",to:"q",pin:0});
    function endpoint(id,pin) {
      const group=WireComponents.owner(graph,id);
      if(!group) return `[data-node="${id}"] [data-pin="${pin}"]`;
      const term=WireComponents.terminal(group,id,pin), first=term?.ends[0];
      return first && `[data-node="${group.id}"] [data-terminal="${first.id}"][data-pin="${first.pin}"]`;
    }
    const links=new Map();
    for(const w of graph.wires) {
      const group=WireComponents.owner(graph,w.from);
      if(group && group===WireComponents.owner(graph,w.to) && !WireComponents.terminal(group,w.to,w.pin)) continue;
      const pair=[endpoint(w.from,-1),endpoint(w.to,w.pin)];
      links.set(JSON.stringify(pair),pair);
    }
    return [...links.values()];
  },id);
}
async function flip(p,id,finish=true) {
  await p.locator(`#wx-switches [data-switch="${id}"]`).tap();
  if(finish && await see(p,"#wx-finish")) await tap(p,"wx-finish");
}
async function live(p) {
  await p.waitForFunction(()=>typeof window.WireBench==="object");
  return p.evaluate(()=>({snapshot:WireBench.snapshot(),history:WireBench.evidence().history,
    values:WireBench.evidence().values,live:WireBench.evidence().live}));
}
async function open(p,base,id) {
  await p.goto(base+"#"+id);
  await p.waitForFunction(id=>document.querySelector("#wx-module").value===id,id);
  await tap(p,"wx-open-board");
}
async function phoneExercises(p,base) {
  let choices=0;
  for(const [id,actions] of Object.entries(sequences)) {
    await open(p,base,id);
    const links=await wiring(p,id);
    for(const [from,to] of links) {
      choices+=Number(await tapPin(p,from));
      assert.equal(await pin(p,".pending").count(),1,id+" source "+from);
      choices+=Number(await tapPin(p,to));
      assert.equal(await pin(p,".pending").count(),0,id+" destination "+to);
    }
    await tap(p,"wx-to-lesson");await tap(p,"wx-restart");await tap(p,"wx-open-board");
    if(id==="counter") {
      await tap(p,"wx-fit");
      const fits=await p.evaluate(()=>{
        const r=document.querySelector("#wx-viewport").getBoundingClientRect();
        return ["clk","q0","q1"].every(id=>{
          const b=document.querySelector('#wx-board [data-node="'+id+'"]').getBoundingClientRect();
          return b.left>=r.left && b.top>=r.top && b.bottom<=r.bottom && b.right<=r.right;
        });
      });
      assert.ok(fits,"Fit includes clock, ones and twos");
    }
    const counts=[];
    for(const [i,s] of actions.entries()) {
      if(id==="counter" && i===3) {
        const before=await live(p);
        await flip(p,s,false);
        await p.reload();
        const after=await live(p);
        assert.equal(after.history.length,before.history.length+1);
        assert.ok(after.live);
        assert.deepEqual([after.values.clk,after.values.q1,after.values.q0],[1,0,1]);
        await p.reload();assert.equal((await live(p)).history.length,after.history.length);
        if(await see(p,"#wx-open-board")) await tap(p,"wx-open-board");
      } else await flip(p,s);
      if(id==="counter") {
        const v=(await live(p)).values;
        if(s==="clk" && v.clk===1) counts.push(2*v.q1+v.q0);
      }
    }
    if(id==="feedback") {
      await tap(p,"wx-to-lesson");await tap(p,"wx-keep");await tap(p,"wx-open-board");
      for(const s of ["b","c","c"]) await flip(p,s);
      await tap(p,"wx-to-lesson");await tap(p,"wx-keep");await tap(p,"wx-open-board");
    }
    if(id==="counter") assert.deepEqual(counts,[0,1,2,3,0]);
    assert.match(await p.locator("#wx-board-objective").innerText(),/Objective demonstrated/,id);
    await tap(p,"wx-show-history");
    assert.ok(await see(p,"#wx-history-dialog #wx-rows"));
    await tap(p,"wx-history-close");
    console.log(id+": wired "+links.length+" connections and demonstrated objective");
  }
  assert.ok(choices>0,"labeled touch disambiguation exercised");
}
async function mobileNavigation(p,base) {
  await open(p,base,"gate");
  await tap(p,"wx-in");
  await tapPin(p,'[data-node="a"] [data-pin="-1"]');
  await tap(p,"wx-board-hint");
  for(let i=0;i<2;i++) {
    await tap(p,"wx-dialog-next");
    assert.equal(await p.locator("#wx-enlarged-diagram .reference-wire").count(),0);
  }
  await tap(p,"wx-close-diagram");
  const before=(await live(p)).snapshot;
  await tap(p,"wx-to-lesson");
  const reading=await p.locator("#wx-references").evaluate(el=>{el.scrollTop=180;return el.scrollTop;});
  assert.ok(reading>0);await tap(p,"wx-open-board");await tap(p,"wx-to-lesson");
  assert.equal(await p.locator("#wx-references").evaluate(el=>el.scrollTop),reading);
  await p.setViewportSize({width:844,height:390});
  await tap(p,"wx-open-board");
  assert.deepEqual((await live(p)).snapshot,before);
  await tap(p,"wx-board-hint");assert.match(await p.locator("#wx-enlarged-title").innerText(),/Hint 2/);
  await tap(p,"wx-close-diagram");
  await tap(p,"wx-tools-open");await p.locator('[data-model="components"]').tap();
  const scenes=p.locator(".scene-tabs button");
  for(let i=0;i<4;i++) {
    await scenes.nth(i).tap();await tap(p,"action");await tap(p,"resetView");
    assert.equal(await scenes.nth(i).getAttribute("aria-current"),"step");
  }
  await p.getByRole("link",{name:"Back to workshop"}).tap();
  await p.waitForSelector("#wx-to-lesson");
  assert.deepEqual((await live(p)).snapshot,before);
  await tap(p,"wx-tools-open");await p.locator('[data-model="inverter"]').tap();
  await tap(p,"nextStep");await tap(p,"circuit");
  await tap(p,"high");assert.match(await p.locator("#out").innerText(),/Low/);
  await tap(p,"low");assert.match(await p.locator("#out").innerText(),/High/);
  await p.goBack();await p.waitForSelector("#wx-to-lesson");
  assert.deepEqual((await live(p)).snapshot,before);
  await p.goto(base+"components.html");
  assert.ok(await p.getByRole("link",{name:"Open workshop"}).isVisible());
}
async function parallelAttempts(p,base) {
  const other=await p.context().newPage();
  try {
    await p.goto(base+"#lamp");await other.goto(base+"#gate");
    await other.waitForFunction(()=>window.WireBench?.lesson()==="gate");
    await other.click("#wx-copy-starter");const gate=(await live(other)).snapshot.boardId;
    await p.click("#wx-copy-starter");const lamp=(await live(p)).snapshot.boardId;
    assert.notEqual(gate,lamp);
    await p.goto(base+"#gate");await p.waitForFunction(()=>WireBench.lesson()==="gate");assert.equal((await live(p)).snapshot.boardId,gate);
    await other.goto(base+"#lamp");await other.waitForFunction(()=>WireBench.lesson()==="lamp");assert.equal((await live(other)).snapshot.boardId,lamp);
  } finally {await other.close();}
}
async function landscape(p,base) {
  await open(p,base,"gate");await tap(p,"wx-fit");
  const source='[data-node="a"] [data-pin="-1"]';
  await tapPin(p,source);await tapPin(p,source);
  assert.equal((await live(p)).snapshot.firstPin,null);
  await tapPin(p,source);
  await p.locator("#wx-viewport").scrollIntoViewIfNeeded();
  const area=await p.locator("#wx-viewport").boundingBox();
  const x=area.x+25,y=area.y+20;
  await p.touchscreen.tap(x,y);
  const initial=(await live(p)).snapshot;
  assert.equal(initial.firstPin.id,"a");
  const cdp=await p.context().newCDPSession(p);
  const touch=(type,points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
  await touch("touchStart",[{x,y,id:1}]);
  await touch("touchMove",[{x:x+25,y:y+15,id:1}]);
  await touch("touchEnd",[]);
  await touch("touchStart",[{x,y,id:1},{x:x+80,y,id:2}]);
  await touch("touchMove",[{x,y,id:1},{x:x+105,y,id:2}]);
  await touch("touchEnd",[]);await cdp.detach();
  const navigated=(await live(p)).snapshot;
  assert.notEqual(navigated.camera.scale,initial.camera.scale);
  assert.notEqual(navigated.camera.centerX,initial.camera.centerX);
  assert.deepEqual(navigated.firstPin,initial.firstPin);
  await tap(p,"wx-fit");
  await tapPin(p,'[data-node="x"] [data-pin="1"]');
  assert.equal((await live(p)).history.length,1);
  assert.doesNotMatch(await p.locator("#wx-board-objective").innerText(),/demonstrated/);
  await tap(p,"wx-undo");
  for(const s of ["a","b","a","b","a"]) await flip(p,s);
  await open(p,base,"selector");
  await tap(p,"wx-tools-open");await tap(p,"wx-multiple");
  const shell=id=>pin(p,`[data-node="${id}"] .shell`).tap();
  await shell("low");await shell("high");await shell("low");
  assert.equal(await p.locator("#wx-selection-count").innerText(),"1 selected");
  await tap(p,"wx-cancel-selection");assert.equal(await see(p,"#wx-selection"),false);
  await tap(p,"wx-tools-open");await tap(p,"wx-multiple");await shell("low");await shell("high");
  await tap(p,"wx-selection-tools");await tap(p,"wx-group");
  await p.fill("#wx-group-name","Paths");await p.locator("#wx-group-form button.wx-primary").tap();
  assert.equal(await pin(p,'[aria-label="Paths component"]').count(),1);
  await tap(p,"wx-rename-board");await p.fill("#wx-board-name","My selector");await tap(p,"wx-confirm-name");
  await p.locator("#wx-import").setInputFiles("diagram.json");
  await p.locator("#wx-file-status").getByText(/Opened diagram.json/).waitFor();
  await tap(p,"wx-tools-close");
  assert.match(await p.locator("#wx-sandbox-heading").innerText(),/Wokwi diagram/);
}
async function desktop(p,base) {
  await p.goto(base);
  assert.ok(await see(p,"#wx-divider"));
  assert.equal(await see(p,"#wx-continue"),false);
  const out=pin(p,'[data-node="s"] .jack'), input=pin(p,'[data-node="q"] .jack');
  const a=await out.boundingBox(),b=await input.boundingBox();
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await p.mouse.up();
  for(let i=0;i<2;i++) {await pin(p,'.wx-input-face').press("Enter");await p.click("#wx-finish");}
  const old=await live(p);assert.deepEqual(old.history.map(r=>r.values.q),[0,1,0]);
  await p.click("#wx-copy-starter");
  assert.equal((await live(p)).values.q,null);
  const fresh=(await live(p)).snapshot.boardId;
  await p.goto(base+"#gate");await p.goto(base+"#lamp");
  assert.equal((await live(p)).snapshot.boardId,fresh);
  await p.locator(`#wx-boards [data-board="${old.snapshot.boardId}"]`).click();
  assert.match(await p.locator("#wx-objective-heading").innerText(),/demonstrated/);
  await p.goto(base);
  assert.match(await p.locator("#wx-continue").innerText(),/Light a lamp/);
  await p.click("#wx-continue");
  await p.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:new URL(base).origin});
  await p.goto(base+"?private=test#lamp");await p.click("#wx-copy-link");
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),base+"#lamp");
  await p.click("#wx-restart");assert.deepEqual((await live(p)).history.map(r=>r.values.q),[0]);
  await p.setViewportSize({width:980,height:820});assert.equal(await see(p,"#wx-divider"),false);
  await p.evaluate(key=>{
    const data=JSON.parse(localStorage.getItem(key)),entry=data.boards.find(b=>b.id===data.active);
    delete entry.simulation;delete entry.graph.starter;delete entry.graph.workedExample;
    entry.graph.nodes.find(n=>n.id==="s").label="Legacy switch";
    entry.graph.nodes.find(n=>n.id==="s").x=175;localStorage.setItem(key,JSON.stringify(data));
  },storageKey);
  await p.reload();await p.click("#wx-restart");
  assert.equal(await pin(p,'[data-node="s"]').getAttribute("transform"),"translate(175 130)");
  assert.equal((await live(p)).values.q,0);
}
async function main() {
  const server=spawn(process.env.PYTHON || "python",["server.py","--no-browser","--module","lamp"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
  let browser;
  try {
    const [line]=await once(server.stdout,"data"), base=new URL(String(line).match(/http:\/\/\S+/)[0]).origin+"/";
    browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome",args:["--no-proxy-server"]});
    const errors=[];
    async function page(options) {
      const context=await browser.newContext({...options,reducedMotion:"reduce"});
      context.on("page",tab=>{
        tab.setDefaultTimeout(6500);
        tab.on("pageerror",e=>{errors.push(e.message);console.error(tab.url(),e);});
        tab.on("requestfailed",r=>{if(r.failure()?.errorText!=="net::ERR_ABORTED") console.error(r.url(),r.failure());});
      });
      const p=await context.newPage();
      return p;
    }
    await parallelAttempts(await page({viewport:{width:1440,height:900}}),base);
    const phone=await page({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    await phone.goto(base);assert.ok(await see(phone,"#wx-open-board"));
    assert.equal(await see(phone,"#wx-continue"),false);
    await phoneExercises(phone,base);await mobileNavigation(phone,base);await landscape(phone,base);
    await desktop(await page({viewport:{width:1440,height:900}}),base);
    const failure=await page({viewport:{width:390,height:844},hasTouch:true});
    await failure.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new Error("Quota exceeded");};});
    await open(failure,base,"lamp");await tapPin(failure,'[data-node="s"] .jack');await tapPin(failure,'[data-node="q"] .jack');
    await flip(failure,"s");await flip(failure,"s");
    assert.ok(await see(failure,"#wx-save-warning"));assert.match(await failure.locator("#wx-board-objective").innerText(),/demonstrated/);
    await tap(failure,"wx-tools-open");await failure.locator('[data-model="components"]').tap();
    await failure.getByRole("link",{name:"Back to workshop"}).tap();
    await failure.waitForSelector("#wx-to-lesson");assert.match(await failure.locator("#wx-board-objective").innerText(),/demonstrated/);
    assert.deepEqual(errors,[]);console.log("Chrome "+browser.version()+": navigation, layouts, attempts, gestures, tools and storage failure passed.");
  } finally {if(browser) await browser.close();server.kill();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
