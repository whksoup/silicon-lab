"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const studio = byId("wx-studio"), sandbox = byId("wx-sandbox");
  const modules = byId("wx-module"), references = byId("wx-references");
  const pages = {components:"components.html", inverter:"index.html"};
  const bench=window.WireBench, lessons=WireWorkshop.lessons;
  const hintCounts=new Map();
  let referenceKey="",referenceDiagram=null;
  let current=null, activeLesson=bench.lesson();
  for (const lesson of lessons) byId("wx-lessons").append(new Option(lesson.title,lesson.id));
  const frames = new Map();
  const divider = byId("wx-divider"), compact = matchMedia("(max-width: 1000px), (max-height: 540px)");
  const workArea=sandbox.querySelector(".wx-sandbox-body");
  let reading=0,work=0;
  references.addEventListener("scroll",()=>{if(references.clientHeight) reading=references.scrollTop;});
  workArea.addEventListener("scroll",()=>{if(workArea.clientHeight) work=workArea.scrollTop;});
  let opening=false;
  function pane(next,focus=false) {
    if(references.clientHeight) reading=references.scrollTop;
    if(workArea.clientHeight) work=workArea.scrollTop;
    studio.dataset.pane=next;
    if(next==="board" && sandbox.hidden) layout(previousLayout);
    if(compact.matches && next==="lesson") sandbox.dispatchEvent(new Event("workspacehide"));
    if(references.clientHeight) references.scrollTop=reading;
    if(workArea.clientHeight) workArea.scrollTop=work;
    if(focus && compact.matches) byId(next==="board"?"wx-to-lesson":"wx-open-board").focus({preventScroll:true});
  }
  let previousLayout = "split";
  function syncDivider() {
    const ref = studio.querySelector(".wx-reference").getBoundingClientRect(), area = studio.getBoundingClientRect();
    const share=ref.width/area.width;
    divider.setAttribute("aria-orientation","vertical");
    divider.setAttribute("aria-valuenow",String(Math.round(share*100)));
    divider.setAttribute("aria-valuetext",Math.round(share*100)+" percent for learning modules");
  }
  function resizeSplit(percent) {
    const size=studio.clientWidth;
    const minShare=Math.max(18,100*225/size);
    const maxShare=Math.min(76,100*(1-320/size));
    const share=Math.max(minShare,Math.min(maxShare,percent));
    studio.style.setProperty("--reference-width",share+"%");
    layout("split");
  }
  divider.addEventListener("pointerdown",event=>{
    if (!event.isPrimary || event.button!==0) return;
    divider.setPointerCapture(event.pointerId); divider.focus({preventScroll:true}); event.preventDefault();
  });
  divider.addEventListener("pointermove",event=>{
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const rect=studio.getBoundingClientRect();
    resizeSplit(100*(event.clientX-rect.left)/rect.width);
  });
  divider.addEventListener("keydown",event=>{
    const keys=["ArrowLeft","ArrowRight"];
    if (!keys.includes(event.key)) return;
    event.preventDefault(); resizeSplit(Number(divider.getAttribute("aria-valuenow"))+(event.key===keys[0]?-5:5));
  });
  new ResizeObserver(syncDivider).observe(studio.querySelector(".wx-reference"));

  function layout(value, moveFocus = false) {
    if (value === "closed" && studio.dataset.layout !== "closed") previousLayout = studio.dataset.layout;
    studio.dataset.layout = value;
    sandbox.hidden = value === "closed";
    divider.hidden = sandbox.hidden;
    byId("wx-expand").textContent = value === "wide" ? "Restore split" : "Expand";
    byId("wx-expand").setAttribute("aria-pressed",value === "wide");
    byId("wx-open").hidden = !sandbox.hidden;
    byId("wx-open").setAttribute("aria-expanded",!sandbox.hidden);
    byId("wx-collapse").setAttribute("aria-expanded",!sandbox.hidden);
    if (sandbox.hidden) sandbox.dispatchEvent(new Event("workspacehide"));
    if (moveFocus) byId(sandbox.hidden ? "wx-open" : "wx-expand").focus({preventScroll:true});
  }
  function updateChallenge() {
    const lesson=lessons.find(l=>l.id===current);
    const boardLesson=lessons.find(l=>l.id===bench.lesson());
    const evidence=bench.evidence();
    const boardObjective=byId("wx-board-objective");
    const assessment=boardLesson && WireWorkshop.assess(boardLesson,evidence.history,evidence.endings);
    const boardDone=assessment?.complete;
    const text=boardLesson ? (boardDone?"✓ Objective demonstrated · "+boardLesson.takeaway:boardLesson.objective) : "";
    if(boardObjective.textContent!==text) boardObjective.textContent=text;
    boardObjective.classList.toggle("achieved",!!boardDone);
    byId("wx-sandbox-heading").textContent=bench.boardName();
    if(!byId("wx-continue").hidden) {
      byId("wx-continue").hidden=!!location.hash;
      byId("wx-continue").textContent="Continue · "+bench.boardName();
    }
    byId("wx-board-hint").hidden=!boardLesson;
    if(!lesson) return;
    const index=lessons.indexOf(lesson), onBoard=bench.lesson()===lesson.id;
    const {checks,lanes,complete}=onBoard?assessment:WireWorkshop.assess(lesson,[],[]);
    const objective=byId("wx-objective"), state=lesson.id+"/"+complete;
    if(objective.dataset.state!==state) {
      objective.dataset.state=state;objective.classList.toggle("achieved",complete);
      byId("wx-objective-heading").textContent=complete?"✓  Objective demonstrated":"Learning objective";
      byId("wx-objective-text").textContent=complete?lesson.takeaway:lesson.objective;
    }
    byId("wx-position").textContent="Wokwi workshop · "+(index+1)+" of "+lessons.length;
    byId("wx-challenge-title").textContent=lesson.title;
    byId("wx-lesson-context").hidden=!lesson.context;
    byId("wx-lesson-context").textContent=lesson.context || "";
    byId("wx-prompt").textContent=lesson.challenge;
    byId("wx-loop-practice").hidden=lesson.id!=="latch";
    const checkList=byId("wx-checks");
    const states=checks.map(c=>c.done?"1":"0").join("");
    if(checkList.dataset.state!==lesson.id+states) {
      checkList.dataset.state=lesson.id+states;
      checkList.replaceChildren(...checks.map(c=>{
        const li=document.createElement("li"), icon=document.createElement("span");
        li.classList.toggle("achieved",c.done); icon.setAttribute("aria-hidden","true");icon.textContent=c.done?"✓":"○";
        const status=c.done?", complete":", pending";
        li.append(icon);
        if(c.detail) {
          const instructions=document.createElement("div");
          const label=document.createElement("strong"), detail=document.createElement("p");
          label.textContent=c.label;
          detail.textContent=c.detail;
          instructions.append(label,detail);
          li.append(instructions);
        } else {
          li.append(document.createTextNode(c.label));
        }
        li.setAttribute("aria-label",c.label+status+(c.detail?". "+c.detail:""));
        return li;
      }));
    }
    showSelectorTrials(lanes);
    showReference(lesson,hintCounts.get(lesson.id) || 0);
    byId("wx-endings").hidden=lesson.id!=="feedback" || !onBoard;
    byId("wx-keep").disabled=!evidence.canSaveEnding;
    if(onBoard && lesson.id==="feedback") showRuns(evidence.runs,evidence.runStart);
    byId("wx-next").hidden=index===lessons.length-1;
    byId("wx-next").textContent="Next · "+(lessons[index+1]?.title || "");
    byId("wx-restart").textContent=onBoard?"Restart simulation":"Open exercise board";
    byId("wx-transfer").hidden=!["feedback","chain"].includes(lesson.id);
    byId("wx-after").hidden=!lesson.after || !complete;
    byId("wx-after").textContent=lesson.after || "";
    byId("wx-coverage").hidden=!lesson.coverage;
    byId("wx-coverage").querySelector("p").textContent=lesson.coverage || "";
    byId("wx-counter-example").hidden=lesson.id!=="counter";
    if(lesson.id==="edge" && complete) bench.unlockFlipflop();
  }
  function showSelectorTrials(lanes) {
    byId("wx-selector-results").hidden=!lanes;
    if(!lanes) return;
    const body=byId("wx-selector-rows");
    const key=lanes.map(l=>l.outputs.map(q=>q===undefined?"-":q===null?"?":q).join("")).join("/");
    if(body.dataset.state===key) return;
    body.dataset.state=key;
    body.replaceChildren(...lanes.map((lane,s)=>{
      const tr=document.createElement("tr"), th=document.createElement("th");
      th.scope="row";th.textContent=s?"S = 1 · B":"S = 0 · A";tr.append(th);
      lane.outputs.forEach((q,pair)=>{
        const cell=tr.insertCell(), expected=s?pair%2:Math.floor(pair/2);
        if(q===undefined) {cell.textContent="–";cell.setAttribute("aria-label","Untried");return;}
        const actual=q===null?"?":q, matches=q===expected;
        cell.textContent=actual+(matches?" ✓":" ×");
        cell.className=matches?"wx-match":"wx-mismatch";
        cell.title=cell.textContent+" · expected "+expected;
        cell.setAttribute("aria-label","Lamp "+actual+", expected "+expected);
      });
      return tr;
    }));
  }
  function showReference(lesson,count) {
    const key=lesson.id+"/"+count;
    if(key===referenceKey) return;
    referenceKey=key;
    referenceDiagram=WireWorkshop.diagram(lesson.id,count);
    bench.drawReference(byId("wx-start-diagram"),referenceDiagram);
    byId("wx-diagram-title").textContent=count?"Hint "+count+" of "+lesson.hints.length:"Start diagram";
    byId("wx-hint-text").textContent=count?lesson.hints[count-1].text:"";
    byId("wx-hint").hidden=count===lesson.hints.length;
    byId("wx-hint").textContent=count?"Next hint":"Show a hint";
    byId("wx-previous-hint").hidden=!count;
    byId("wx-previous-hint").textContent=count===1?"Back to start":"Previous hint";
    byId("wx-copy-result").textContent="";
  }
  let displayedRuns=null;
  function showRuns(runs,runStart) {
    const comparison=byId("wx-comparison");
    if(displayedRuns===runs && runs.length===comparison.children.length && comparison.dataset.start===String(runStart)) return;
    displayedRuns=runs;
    comparison.dataset.start=runStart;
    comparison.replaceChildren(...runs.map((run,index)=>{
      const detail=document.createElement("details"), summary=document.createElement("summary");
      const archived=index<runStart?" · Earlier wiring":run.earlierAttempt?" · Earlier attempt":"";
      summary.textContent="Run "+(index+1)+" · B 1, C 0 · Lamp "+run.q+archived;
      const table=document.createElement("table"), header=table.createTHead().insertRow();
      for(const label of ["Action","B","C","X","Y","Lamp"]) {
        const th=document.createElement("th");th.textContent=label;header.append(th);
      }
      const body=table.createTBody();
      for(const step of run.steps) {
        const row=body.insertRow();
        for(const key of ["action","b","c","x","y","q"]) row.insertCell().textContent=step[key] ?? "?";
      }
      detail.append(summary,table);return detail;
    }));
  }
  function showModule(id,openBoard=true) {
    const lesson=lessons.find(l=>l.id===id);
    if(!lesson && !Object.hasOwn(pages,id))return;
    if(id!==current) {
      reading=references.scrollTop=0;
      byId("wx-link-status").textContent="";
    }
    current=id;modules.value=id;byId("wx-challenge").hidden=!lesson;
    if(lesson) {
      if(openBoard) {
        if(sandbox.hidden) layout(previousLayout);
        opening=true;
        try {bench.openLesson(id);} finally {opening=false;}
      }
      updateChallenge();
    } else if(!frames.has(id)) {
      const frame=document.createElement("iframe");
      frame.title=modules.selectedOptions[0].text;frame.className="wx-module-frame";frame.src=pages[id]+"?view=module";
      references.append(frame);frames.set(id,frame);
    }
    for(const [key,frame] of frames) {
      if(key!==id && !frame.hidden) frame.contentWindow?.postMessage("silicon-lab-pause-module",location.origin==="null"?"*":location.origin);
      frame.hidden=key!==id;
    }
  }
  function fromHash() {
    const target=location.hash.slice(1);
    const id=({lesson:"feedback","trace-check":"feedback",sandbox:bench.lesson() || "lamp"})[target] || target;
    if(target==="sandbox" && sandbox.hidden) layout(previousLayout);
    const known=lessons.some(l=>l.id===id) || Object.hasOwn(pages,id);
    if(Object.hasOwn(pages,id) && compact.matches) {
      location.replace(pages[id]);return;
    }
    if(known && target!=="sandbox") pane("lesson");
    showModule(known?id:bench.lesson() || "lamp",known && target!=="sandbox");
    if(target==="sandbox") pane("board");
    const resume=byId("wx-continue");
    resume.hidden=!!target || !bench.returning();
    resume.textContent="Continue · "+bench.boardName();
  }
  function remember() {
    if(!current || Object.hasOwn(pages,current)) return;
    const view={lesson:current,pane:studio.dataset.pane,board:bench.snapshot(),layout:studio.dataset.layout,
      reading:references.clientHeight?references.scrollTop:reading,
      work:workArea.clientHeight?workArea.scrollTop:work,hints:Object.fromEntries(hintCounts)};
    history.replaceState({...history.state,workshop:view},"");
  }
  function restoreView() {
    const view=history.state?.workshop;
    if(!view || view.lesson!==current) return;
    if(view.board.boardId!==bench.snapshot().boardId && performance.getEntriesByType("navigation")[0]?.type!=="back_forward") return;
    bench.restore(view.board);
    for(const [id,count] of Object.entries(view.hints)) hintCounts.set(id,count);
    layout(view.layout);pane(view.pane);updateChallenge();
    reading=view.reading;work=view.work;
    if(references.clientHeight) references.scrollTop=reading;
    if(workArea.clientHeight) workArea.scrollTop=work;
  }
  function navigate(id) {
    if(!lessons.some(l=>l.id===id) && !Object.hasOwn(pages,id)) return;
    if(compact.matches && Object.hasOwn(pages,id)) {
      modules.value=current;
      remember();
      location.assign(pages[id]+"?from=workshop");return;
    }
    remember();
    if(location.hash==="#"+id)showModule(id);
    else location.hash=id;
  }
  document.addEventListener("wirestate",()=>{
    const next=bench.lesson();
    if(next!==activeLesson) {
      activeLesson=next;
      if(!opening && next && !Object.hasOwn(pages,current)) {
        history.replaceState(null,"","#"+next);
        showModule(next,false);return;
      }
    }
    updateChallenge();
  });
  window.addEventListener("message",event=>{
    if(!Array.from(frames.values()).some(frame=>frame.contentWindow===event.source) ||
      event.origin!==location.origin || event.data?.type!=="silicon-lab-module") return;
    navigate(event.data.module);
  });
  modules.onchange=()=>navigate(modules.value);
  byId("wx-open-board").onclick=()=>pane("board",true);
  byId("wx-to-lesson").onclick=()=>pane("lesson",true);
  byId("wx-continue").onclick=()=>{pane("board");byId("wx-continue").hidden=true;byId("wx-board").focus({preventScroll:true});};
  byId("wx-copy-link").onclick=async()=>{
    const url=new URL(location.href);
    url.search="";url.hash=current;
    const result=byId("wx-link-status");
    try {await navigator.clipboard.writeText(url.href);result.textContent="Exercise link copied.";}
    catch {
      const field=document.createElement("input");field.readOnly=true;field.value=url.href;
      field.setAttribute("aria-label","Exercise link");result.replaceChildren("Copy this exercise link ",field);field.select();
    }
  };
  function drawDialog() {
    const lesson=lessons.find(l=>l.id===dialogLesson), count=hintCounts.get(dialogLesson) || 0;
    byId("wx-enlarged-title").textContent=lesson.title+" · "+(count?"Hint "+count+" of "+lesson.hints.length:"Start diagram");
    bench.drawReference(byId("wx-enlarged-diagram"),WireWorkshop.diagram(dialogLesson,count));
    byId("wx-enlarged-hint").textContent=count?lesson.hints[count-1].text:"Predict what the parts will do before you wire them.";
    byId("wx-dialog-prev").disabled=count===0;
    byId("wx-dialog-next").disabled=count===lesson.hints.length;
  }
  let dialogLesson;
  function openHints(id) {
    dialogLesson=id;drawDialog();byId("wx-diagram-dialog").showModal();
  }
  for(const [id,delta] of [["wx-dialog-prev",-1],["wx-dialog-next",1]]) byId(id).onclick=()=>{
    hintCounts.set(dialogLesson,(hintCounts.get(dialogLesson)||0)+delta);drawDialog();updateChallenge();
  };
  function changeHint(delta) {
    hintCounts.set(current,(hintCounts.get(current) || 0)+delta);
    updateChallenge();
    if(byId(delta>0?"wx-hint":"wx-previous-hint").hidden)
      byId(byId("wx-hint").hidden?"wx-previous-hint":"wx-hint").focus({preventScroll:true});
  }
  byId("wx-hint").onclick=()=>changeHint(1);
  byId("wx-previous-hint").onclick=()=>changeHint(-1);
  byId("wx-copy-starter").onclick=()=>{
    if(sandbox.hidden) layout(previousLayout);
    const name=bench.copyStarter(current);
    pane("board",true);
    byId("wx-copy-result").textContent="Opened an unwired copy on “"+name+"”.";
  };
  byId("wx-enlarge").onclick=()=>openHints(current);
  byId("wx-board-hint").onclick=()=>openHints(bench.lesson());
  byId("wx-close-diagram").onclick=()=>byId("wx-diagram-dialog").close();
  byId("wx-next").onclick=()=>navigate(lessons[lessons.findIndex(l=>l.id===current)+1].id);
  byId("wx-restart").onclick=()=>bench.lesson()===current?bench.restartLesson():bench.openLesson(current);
  byId("wx-keep").onclick=()=>bench.keepEnding();
  byId("wx-import").onchange=async event=>{
    const file=event.target.files[0];if(!file)return;
    try {
      const circuit=TwoGateModel.readDiagram(JSON.parse(await file.text()));
      bench.openDiagram(circuit);byId("wx-file-status").textContent="Opened "+file.name+" on a new board.";
    } catch(error) {byId("wx-file-status").textContent=error.message;}
    event.target.value="";
  };
  byId("wx-expand").onclick = () => layout(studio.dataset.layout === "wide" ? "split" : "wide");
  byId("wx-collapse").onclick = () => layout("closed",true);
  byId("wx-open").onclick = () => layout(previousLayout,true);
  // Use the same controls in the dialog and split view so selection, events
  // and the history cursor stay attached to the live board.
  function movableDialog(id,container,selectors) {
    const dialog=byId(id), positions=new Map();
    dialog.addEventListener("close",()=>{
      for(const [element,marker] of positions) marker.replaceWith(element);
      positions.clear();
    });
    return ()=>{
      for(const selector of selectors) {
        const element=document.querySelector(selector), marker=document.createComment(selector);
        element.replaceWith(marker);positions.set(element,marker);byId(container).append(element);
      }
      dialog.showModal();
    };
  }
  const openTools=movableDialog("wx-tools-dialog","wx-tool-fields",[".wx-board-strip",".wx-palette",".wx-inspector","label[for=wx-preset]","#wx-preset",".wx-tools",".wx-gestures"]);
  byId("wx-tools-open").onclick=byId("wx-selection-tools").onclick=openTools;
  byId("wx-tools-close").onclick=()=>byId("wx-tools-dialog").close();
  for(const button of document.querySelectorAll("[data-model]")) button.onclick=()=>{
    byId("wx-tools-dialog").close();navigate(button.dataset.model);
  };
  const openHistory=movableDialog("wx-history-dialog","wx-history-content",["#wx-history"]);
  byId("wx-show-history").onclick=()=>{byId("wx-history").open=true;openHistory();};
  byId("wx-history-close").onclick=()=>byId("wx-history-dialog").close();
  compact.addEventListener("change",()=>{
    if(compact.matches && Object.hasOwn(pages,current)) {
      const id=current,lesson=bench.lesson() || "lamp";
      history.replaceState(null,"","#"+lesson);showModule(lesson,false);navigate(id);
    } else if(compact.matches && sandbox.hidden) pane("lesson");
  });
  window.addEventListener("pagehide",remember);
  window.addEventListener("pageshow",()=>{modules.value=current;});
  window.addEventListener("hashchange",()=>{fromHash();restoreView();});
  fromHash();restoreView();
})();
