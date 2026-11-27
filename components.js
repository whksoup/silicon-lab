"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const model=ComponentsModel;
  const iconPaths={
    chip:'<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3"/>',
    cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
    cards:'<rect x="3" y="7" width="15" height="13" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v10"/>',
    layers:'<path d="m12 3 10 5-10 5L2 8zM3 12l9 4.8 9-4.8M3 16l9 4.8 9-4.8"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    orbit:'<ellipse cx="12" cy="12" rx="10" ry="5" transform="rotate(-26 12 12)"/><circle cx="12" cy="12" r="2"/><path d="m16 4 3 1-1 3"/>',
    reset:'<path d="M4 10a8 8 0 1 1 1.5 7M4 4v6h6"/>',
    replay:'<path d="M4 9a8 8 0 1 1 0 6M4 3v6h6"/>',
    pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',
    play:'<path d="m7 4 12 8-12 8z"/>',
    arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
    'arrow-up-right':'<path d="M6 18 18 6M7 6h11v11"/>',
    chevron:'<path d="m9 5 7 7-7 7"/>'
  };
  function icon(name) {return '<svg aria-hidden="true" class="icon" viewBox="0 0 24 24">'+iconPaths[name]+'</svg>';}
  document.querySelectorAll("[data-icon]").forEach(node=>node.outerHTML=icon(node.dataset.icon));
  const scenes=[
    {goal:"Find the silicon inside a packaged chip and point to the surface that a chip drawing maps.",question:"Which surface would you draw on?",hint:"SiliWiz is the workshop’s chip-drawing tool. Picture lifting the black cover. Which surface inside would you want to see from above?",duration:3.9,
     frames:[
       {at:0,name:"Board",title:"Find the chip on the board",cue:"Find the black package on the green board. The chip is inside.",color:"#386547"},
       {at:.42,name:"Package",title:"Lift the black lid",cue:"The pins stay on the board as the package opens.",color:"#414b44",copy:"Metal pins connect the package to the board."},
       {at:.72,name:"Die",title:"Look inside the package",cue:"Follow the fine gold wires to the patterned square. This piece of silicon is called the die.",color:"#a9b988",copy:"Tiny electronic components are built in and above the die’s surface."},
       {at:1,name:"Top view",title:"Look down onto the die",cue:"The pale outline frames one patch of the die as it turns toward you.",color:"#c4b778",copy:"A SiliWiz drawing maps this surface. Next you’ll use a rectangle on that map to place a resistor inside the silicon."}
     ]},
    {goal:"Choose the shape of a resistor so it will pass a small, predictable current when the switch closes.",question:"What will the factory make where you draw this rectangle?",hint:"You want a battery to deliver a small current. A resistor lets you set that amount. In SiliWiz you choose its shape on a magnified map of the chip.",duration:22,
     frames:[
       {at:0,name:"Drawing",title:"Choose where the resistor will go",cue:"Imagine looking straight down at the chip. The yellow block is silicon. The purple stripes mark your plan for a strip inside it.",color:model.C.diff},
       {at:.112,name:"Outline",action:"Mark the resistor on the map",title:"Draw the resistor’s footprint",cue:"Follow the edges of the striped rectangle. In SiliWiz you draw this shape on the layer called n diffusion.",color:model.C.diff,copy:"The silicon under the stripes is still the same as the silicon beside them. The factory will use your drawing to change just this region."},
       {at:.176,name:"Coat",action:"Cover the silicon",title:"Cover the whole surface with light-sensitive film",cue:"The drawing overlay disappears. Now watch the factory view. Both the future resistor and its surroundings get the same gray film.",color:"#829394",copy:"This temporary coating is called photoresist. The silicon underneath still has its original composition."},
       {at:.212,name:"Mask",action:"Align the mask",title:"Line up the mask with the future strip",cue:"The dark plate above the chip represents a photomask. Its clear rectangle has the shape from the drawing.",color:"#53665f",copy:"In this simplified view, the opening is directly above the coating it will expose. In a factory, optics project the mask’s pattern onto the chip."},
       {at:.256,name:"Expose",action:"Shine light through the mask",title:"The mask chooses which coating receives light",cue:"Follow the gold rays. The dark parts of the mask block them. Rays through the clear rectangle reach the coating below.",color:"#b5a365",copy:"This is one way to do lithography. With the positive photoresist shown here, light makes the exposed film easy to wash away. The light changes the coating’s chemistry."},
       {at:.368,name:"Open",action:"Wash out the window",title:"Wash away the exposed coating",cue:"The yellow floor of the window is the original, flat silicon surface. The step at its sides is the thickness of the coating.",color:"#829394",copy:"The mask has finished its job. The remaining gray coating now protects the silicon around the rectangle during the next step."},
       {at:.512,name:"Dope",action:"Add arsenic to the exposed silicon",title:"Make the strip by changing the silicon already here",cue:"Gold dots stand for arsenic atoms. They enter through the window and stop a short distance inside the silicon.",color:model.C.diff,copy:"Adding a little of another element is called doping. The model now colors that region purple so you can find it. Almost all of its atoms are still silicon."},
       {at:.656,name:"Slice",action:"Find the strip in the slice",title:"The finished n diffusion is the doped silicon strip",cue:"Follow the two drawing edges down to the shallow purple region. The yellow body continues underneath and on both sides.",color:model.C.body,copy:"“n diffusion” names the drawing layer and the region it produces. The finished resistor uses that very region as its conducting path."},
       {at:.8,name:"Electron",action:"Follow one mobile electron",title:"An arsenic atom can supply an electron to the strip",cue:"Four outer electrons help arsenic bond to neighboring silicon atoms. The teal minus sign follows its fifth electron as it moves away.",color:model.C.diff,copy:"These mobile electrons let charge move along the strip when a voltage is applied. How much current flows depends on how much resistance the strip offers."},
       {at:1,name:"Pattern",action:"Trace a bent strip",title:"Follow one strip around a bend",cue:"Watch three touching rectangles become one solid purple strip. The yellow dots trace a route for your eye from contact A to contact B.",color:model.C.diff,copy:"A and B are metal contacts. If you apply a voltage between them, charge can travel around the bend through the doped silicon itself."}
     ]},
    {goal:"Choose a resistor that draws 0.5 mA when a switch connects it across a 5 V battery.",question:"What job does the strip do when the switch closes?",hint:"A designer wants the battery to supply half a milliamp, a small amount of charge each second. In this test the resistor is the part using the battery’s energy. Predict what the meter will read with the switch open.",duration:14,
     frames:[
       {at:0,name:"Strip",title:"Find the part that sets the current",cue:"Silver contacts touch both ends of the straight purple strip from scene 2. The yellow silicon body is underneath.",color:model.C.diff},
       {at:.17,name:"Wire it",action:"Show the whole loop",title:"Connect the strip between the battery and the switch",cue:"VCC labels battery plus, 5 volts above battery minus. We call minus our zero-volt reference (0 V).",color:model.C.diff,copy:"A designer might limit current to protect an indicator light. Here we test the resistor on its own, so you can see exactly how much current its shape allows."},
       {at:.33,name:"Gap",action:"Compare the switch tips",title:"The open switch has 5 V across its gap",cue:"One tip connects through the strip to 5 V. The other connects to 0 V. The gap breaks the route.",color:"#c59c58",copy:"Voltage compares two points. Current measures charge passing each second. With the gap open, the meter shows zero steady current."},
       {at:.75,name:"Current",action:"Close the switch",title:"The narrow strip delivers the target current",cue:"The switch completes the loop. The green arrows show the direction assigned to current. Compare the meter with the 0.5 mA target.",color:"#298554",copy:"The strip provides a controlled path across the battery. At 5 V, its 10,000 ohms of resistance limit current to 0.5 mA. A wider strip lets more charge through each second."},
       {at:.87,name:"Heat",action:"Follow the battery’s energy",title:"Energy leaves the resistor as heat",cue:"The amber ripples mark energy moving into the strip’s surroundings. The current meter still reads 0.5 mA for the narrow strip.",color:"#ac772f",copy:"Here the designer chose the resistor to limit current. Heat is a consequence. The narrow strip transfers 2.5 milliwatts of power as heat. A heater would use that same effect deliberately."},
       {at:1,name:"Electrons",action:"Follow the electrons",title:"Electrons move through the strip",cue:"Track a teal electron from minus through the strip toward plus. Compare its motion with the green arrows.",color:"#007c86",copy:"Electrons carry negative charge, so their drift is opposite the direction assigned to current. Doubling the strip’s width gives charge more room to pass."}
     ]},
    {goal:"Connect the body of the workshop chip to the supply’s 0 V reference, then find the connection in SiliWiz.",question:"Can a metal plug and a silicon tap set their own voltage?",hint:"The starter has a wire called vss. The power supply sets that wire to zero volts, our reference. Follow the connection from that known point to the silicon body.",duration:20,
     frames:[
       {at:0,name:"Starter",title:"Find the starter’s ground wire",cue:"The lower-right blue pad is labeled vss. This is the wire the circuit uses as its zero-volt reference.",color:model.C.body},
       {at:.16,name:"Site",action:"Look beneath the pad",title:"The starter needs a stable body voltage",cue:"Find the blue vss pad in the starter drawing. We’ll take it apart in this model and reconnect it to the supply.",color:model.C.body,copy:"A body with no path to a fixed voltage can pick up charge and drift. Holding it at 0 V helps the tiny switches built here behave predictably."},
       {at:.24,name:"Tap window",action:"Pattern the tap window",title:"Use light to choose the tap site",cue:"The same coating-and-mask process now uses the p tap drawing. The lit film washes away only above the future tap.",color:"#829394",copy:"The yellow silicon already contains a little boron throughout. The window selects the small area that will receive extra boron."},
       {at:.34,name:"Boron",action:"Add boron to make the tap",title:"Make an easy electrical contact inside the p-type body",cue:"Pink dots represent extra boron atoms entering the window. The dark patch is still part of the silicon body.",color:model.C.tap,copy:"Arsenic supplied an extra electron in scene 2. Boron has three outer electrons for four bonds and can leave a movable gap called a hole. More holes here help charge cross the metal contact. That access point is the p tap."},
       {at:.48,name:"Insulate",action:"Cover the silicon",title:"Insulation separates wiring from silicon",cue:"A pale film forms over the tap. Look at the unbroken film in the slice.",color:model.C.oxide,copy:"Chipmakers build thin films directly on the silicon. This insulating film blocks charge between a wire above it and the tap below."},
       {at:.66,name:"Open",action:"Open a contact hole",title:"A small opening exposes the tap",cue:"The film clears above the purple tap. Insulation stays on either side.",color:model.C.oxide,copy:"The factory removes insulation where the drawing calls for a contact. An empty hole still needs a conductor."},
       {at:.77,name:"Fill",action:"Fill the opening with metal",title:"Build a real metal plug",cue:"Watch green fill the hole until it reaches the top of the pale insulation. The bottom of the plug touches the purple silicon tap.",color:model.C.via,copy:"In a chip, this plug is solid metal. SiliWiz calls it metal1 via. It gives charge a way through the insulating layer."},
       {at:.86,name:"Floating",action:"Inspect the disconnected wire",title:"What sets the voltage of these touching pieces?",cue:"Blue metal1 now touches the plug. Follow the yellow dots from the 0 V symbol on the right. For this experiment they stop short of the blue wire.",color:model.C.metal,copy:"The wire, plug, tap and body can already share charge. With the supply disconnected, their voltage can drift together. Engineers call this floating."},
       {at:.94,name:"Connect",action:"Connect the 0 V supply",title:"Give the body a path to a known voltage",cue:"The dotted link reaches the blue wire. It represents a connection to the power supply outside this slice. The touching layers already form the route down into the silicon.",color:model.C.metal,copy:"vss is the starter’s name for the wire connected to the supply’s 0 V terminal. Connecting this wire gives the supply a way to add or remove charge from the body."},
       {at:1,name:"Ground",action:"Let the body settle",title:"The body settles at 0 V",cue:"Follow the minus sign from the supply to the excess positive charge near the tap. The markers disappear when the body reaches the supply’s reference voltage.",color:model.C.metal,copy:"The supply can exchange charge again if the voltage drifts. Once the body has settled at 0 V, the connection can carry zero steady current. Trace the touching materials yourself."}
     ]}
  ];
  const traceSteps=[
    ["Start at vss.","The yellow ring is your pointer. The dots it leaves show where you’ve traced. Start on the blue wire labeled vss.","Follow metal1"],
    ["Along metal1.","This metal wiring carries the ground connection over the contact. Follow it down to the opening.","Enter metal1 via"],
    ["Through metal1 via.","The conductive plug crosses the insulation and touches the doped tap below.","Reach the p tap"],
    ["Into the p tap.","The contact touches the boron-rich patch. This patch is continuous with the silicon beneath it. Follow the connection into the body.","Reach the body"],
    ["You traced the body connection.","In the starter, choose Cross Section & DRC. Move the cross-section slider through the vss pad near the lower-right corner. Hover over the slice to find metal1, metal1 via, p tap, and p substrate."]
  ];
  const traceCues=[
    "Find the ring on the pad marked vss. This is the start of your route.",
    "Follow the ring sideways along the blue wire to the top of the contact.",
    "The ring travels down the green plug through the pale insulation.",
    "At the lower end of the plug, the ring enters the purple p tap.",
    "The pointer reaches the yellow silicon body. You’ve traced the connection that holds the body at 0 V."
  ];
  const entries=[
    ["vss",model.C.metal,"The starter’s name for the wire connected to the supply’s 0 V terminal. Other voltages in the circuit are measured from this reference."],
    ["metal1",model.C.metal,"The first layer of metal wiring. The vss label on this pad tells you which wire it belongs to."],
    ["Insulation",model.C.oxide,"Material between metal and silicon that prevents unwanted electrical contact."],
    ["metal1 via",model.C.via,"The metal plug that passes through an opening in the insulation."],
    ["p tap",model.C.tap,"A small part of the p-type body with extra boron atoms. It gives a metal contact a low-resistance path into the body."],
    ["p substrate",model.C.body,"The block of silicon in which the chip’s parts are made. The starter’s body is p-type. It contains movable gaps called holes that act like positive charge."],
    ["n diffusion",model.C.diff,"On the drawing, a shape selects where the factory will add donor atoms. In the chip, the result is a shallow region of silicon with mobile electrons. That region is the strip used by this resistor."],
    ["Dopant",model.C.diff,"An atom of another element deliberately introduced into silicon to change how it carries charge. This model uses arsenic in the n-type patch and boron in the p tap."],
    ["Silicon die","#90a58a","The piece of silicon inside the package. Its top surface is the drawing plane."]
  ];
  const state=scenes.map(()=>({revealed:false,t:0,step:0}));
  const seenMaterials=new Set();
  let completedStack=false;
  // Introduce each notebook entry when its material first appears in an inspected frame.
  const materialsByFrame=[
    [[],[],["Silicon die"],[]],
    [["p substrate","n diffusion"],[],[],[],[],[],["Dopant"],[],[],[]],
    [["p substrate","n diffusion"],[],[],[],[],[]],
    [["p substrate","vss","metal1"],[],[],["p tap","Dopant"],["Insulation"],[],["metal1 via"],[],[],[]]
  ];
  const motionPreference=matchMedia("(prefers-reduced-motion: reduce)");
  let reduced=motionPreference.matches;
  const view=new ComponentView($("model"),$("notes"),$("layoutHighlight"));
  let scene=0,playing=false,flowing=false,wide=false,travel=0,trace=-1,traceFrame=-1,request=0,last=null;
  let dirty=true,drag=null,frameKey="";
  let patternPlan=false;
  const tabs=[...document.querySelectorAll(".scene-tabs button")];
  const action=$("action"),playhead=$("playhead");
  const oldDraftKey="silicon-lab.components.review-draft";
  const draftKey=index=>oldDraftKey+"."+index;
  const editor=$("noteDraft"), status=$("noteStatus"), saveNote=$("saveNote");
  const notebooks=scenes.map(()=>({draft:null,saving:false,message:""}));
  let savedNotes=[],loadError="";
  const pendingResolutions=new Map();

  function readDraft(key){
    try {
      const value=JSON.parse(localStorage.getItem(key));
      if(value&&typeof value.text==="string"&&typeof value.id==="string"&&
         Number.isInteger(value.scene)&&notebooks[value.scene])return value;
    } catch { /* Browser storage is optional. */ }
    return null;
  }
  for(const [index,book] of notebooks.entries()){
    const draft=readDraft(draftKey(index));
    if(draft?.scene===index)book.draft=draft;
  }
  const legacy=readDraft(oldDraftKey);
  if(legacy&&!notebooks[legacy.scene].draft){
    notebooks[legacy.scene].draft=legacy;
    try {
      localStorage.setItem(draftKey(legacy.scene),JSON.stringify(legacy));
      localStorage.removeItem(oldDraftKey);
    } catch { /* Keep the original draft available if migration cannot finish. */ }
  }

  function sceneName(index){return tabs[index].querySelector("span").textContent;}
  function updateDraftControls(){
    const book=notebooks[scene],value=book.draft?.text??"";
    if(editor.value!==value)editor.value=value;
    $("noteScene").textContent=sceneName(scene);
    editor.readOnly=book.saving;
    saveNote.disabled=book.saving||!value.trim();
    status.textContent=book.message||loadError||(value?"Draft for this scene.":"");
  }
  function showSavedNotes(){
    const list=$("savedNotes"),notes=savedNotes.filter(note=>note.scene===scene);
    const existing=new Map([...list.children].map(item=>[item.dataset.noteId,item]));
    notes.forEach((note,index)=>{
      let item=existing.get(note.id);
      if(!item){
        item=document.createElement("li");item.dataset.noteId=note.id;
        const body=document.createElement("p"),label=document.createElement("label"),box=document.createElement("input");
        body.textContent=note.text;body.id="comment-"+note.id;
        box.type="checkbox";box.setAttribute("aria-describedby",body.id);
        box.addEventListener("click",e=>{if(pendingResolutions.has(note.id))e.preventDefault();});
        box.addEventListener("change",()=>setResolution(note,box.checked));
        label.append(box,"Resolved");item.append(body,label);
      }
      existing.delete(note.id);
      const box=item.querySelector("input");
      box.checked=pendingResolutions.get(note.id)??note.resolved;
      box.setAttribute("aria-disabled",String(pendingResolutions.has(note.id)));
      item.classList.toggle("resolved",box.checked);
      if(list.children[index]!==item)list.insertBefore(item,list.children[index]??null);
    });
    for(const item of existing.values())item.remove();
    const resolvedCount=notes.filter(note=>pendingResolutions.get(note.id)??note.resolved).length;
    $("noteCount").textContent=resolvedCount+" of "+notes.length+" resolved";
    $("noteCount").hidden=!notes.length;
  }
  function receiveNotes(notes){
    // A late save response can predate a checkbox change or a newly appended note.
    const known=new Map(savedNotes.map(note=>[note.id,note]));
    const ids=new Set(notes.map(note=>note.id));
    savedNotes=[...savedNotes.filter(note=>!ids.has(note.id)),...notes.map(note=>
      (known.get(note.id)?.revision??0)>(note.revision??0)?known.get(note.id):note)];
    loadError="";showSavedNotes();
  }
  async function setResolution(note,resolved){
    if(pendingResolutions.has(note.id)){showSavedNotes();return;}
    const book=notebooks[note.scene];
    pendingResolutions.set(note.id,resolved);showSavedNotes();
    try {
      const response=await fetch("/api/component-notes/resolution",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id:note.id,resolved})
      });
      if(!response.ok)throw Error();
      receiveNotes((await response.json()).notes);
      book.message=resolved?"Marked resolved.":"Reopened.";
    } catch {
      // A lost response can follow a committed write. Recover the saved state when reachable.
      await loadNotes();
      const saved=savedNotes.find(item=>item.id===note.id);
      book.message=!loadError&&saved?.resolved===resolved?"Status saved.":"Couldn’t confirm this change. Try the checkbox again.";
    }
    finally {pendingResolutions.delete(note.id);showSavedNotes();updateDraftControls();}
  }
  async function loadNotes(){
    try {
      const response=await fetch("/api/component-notes");
      if(!response.ok)throw Error();
      receiveNotes((await response.json()).notes);
    } catch {loadError="Reopen Silicon Lab with the launcher to load saved notes.";}
    updateDraftControls();
  }
  editor.addEventListener("input",()=>{
    const book=notebooks[scene];
    book.draft=editor.value?{id:crypto.randomUUID(),scene,text:editor.value}:null;
    try {
      if(book.draft)localStorage.setItem(draftKey(scene),JSON.stringify(book.draft));
      else localStorage.removeItem(draftKey(scene));
      book.message=book.draft?"Draft saved in this browser.":"";
    } catch {book.message="Use Save note to keep your text.";}
    updateDraftControls();
  });
  $("noteForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const book=notebooks[scene],draft=book.draft;
    if(!draft||!draft.text.trim()||book.saving)return;
    book.saving=true;book.message="Saving…";updateDraftControls();
    try {
      const response=await fetch("/api/component-notes",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)
      });
      if(!response.ok)throw Error(response.status===400?"This note is too long. Shorten it and save again.":"Couldn’t save. Reopen the launcher and try again.");
      receiveNotes((await response.json()).notes);
      try {
        const key=draftKey(draft.scene);
        if(readDraft(key)?.id===draft.id)localStorage.removeItem(key);
        if(readDraft(oldDraftKey)?.id===draft.id)localStorage.removeItem(oldDraftKey);
      } catch { /* The submitted note is already in the project. */ }
      book.draft=null;book.message="Saved to this scene.";
    } catch(error){
      book.message=error instanceof TypeError?"Couldn’t reach Silicon Lab. Try Save note again.":error.message;
    } finally {
      book.saving=false;updateDraftControls();
    }
  });
  loadNotes();
  window.addEventListener("pageshow",event=>{if(event.persisted)loadNotes();});
  function actionButton(label,disabled=false) {
    action.hidden=false;action.innerHTML=label+icon("arrow");action.setAttribute("aria-disabled",String(disabled));
  }
  function showNotebook(){
    const available=entries.filter(([name])=>seenMaterials.has(name));
    $("inspectStack").hidden=!completedStack;
    $("bookIntro").textContent=available.length?"Layers and materials from your reveals.":"Reveal a prediction to add its materials to your notebook.";
    $("layerList").replaceChildren();
    for(const [name,color,description] of available){
      const li=document.createElement("li"),swatch=document.createElement("i"),info=document.createElement("div");
      swatch.style.setProperty("--color",color);
      const title=document.createElement("strong"),desc=document.createElement("small");
      title.textContent=name;desc.textContent=description;info.append(title,desc);li.append(swatch,info);$("layerList").append(li);
    }
  }
  function stepAt(t){
    return scenes[scene].frames.findIndex(frame=>t<=frame.at);
  }
  function actionEnd(){
    return scene===0?1:scenes[scene].frames[state[scene].step].at;
  }
  function canToggleGuides(){
    return state[scene].t===1&&((scene===1&&!patternPlan)||(scene===3&&trace<0));
  }
  function guidesVisible(){
    return !canToggleGuides()||$("showGuides").checked;
  }
  function guideKeyAt(t){
    if(scene===1){
      if(t<.144||(t===1&&patternPlan))return "drawing";
      if(t>=.956)return "strip";
    }
    if(scene===3&&t>.67)return t<=.77?"plug":"supply";
    return "";
  }
  function syncGuideKey(kind){
    $("guideKey").hidden=!kind;
    if(!kind)return;
    const drawing=kind==="drawing",strip=kind==="strip";
    $("materialName").textContent=drawing?"Stripes · your drawing":strip?"Solid purple · doped silicon":"Solid green · metal plug";
    $("materialSwatch").classList.toggle("layout-swatch",drawing);
    $("materialSwatch").style.backgroundColor=drawing?"":strip?model.C.diff:model.C.via;
    $("dottedKey").hidden=drawing||kind==="plug"||!guidesVisible();
    $("guideName").textContent=strip?"Dots · route from A to B":trace>=0?"Dots · supply link and your trace":"Dots · connection diagram";
    $("pulseChoice").hidden=!drawing||reduced;
    $("guideChoice").hidden=!canToggleGuides();
  }
  function syncCard(frame) {
    const s=state[scene],content=scenes[scene];
    const tracing=scene===3&&trace>=0&&s.t===1;
    const heading=tracing?traceSteps[trace][0]:content.question;
    let copy=tracing?traceSteps[trace][1]:frame.copy||content.hint;
    if(scene===1&&s.t===1&&patternPlan)copy="The factory adds arsenic inside this footprint. Choose Finished silicon to see the conducting strip in exactly the same place.";
    if(scene===2&&wide&&frame.name==="Current")copy="The closed switch puts 5 V across the strip. The wide strip has 5,000 ohms of resistance (5 kΩ), so 1 milliamp (1 mA) flows. Choose Narrow to reach the design target of 0.5 mA.";
    if(scene===2&&wide&&frame.name==="Heat")copy="The wide strip draws 1 mA at 5 V. It releases 5 milliwatts (mW) as heat, twice the heating power of the narrow strip. Power measures energy transferred each second.";
    $("cardType").textContent=tracing?"Trace the connection":s.revealed?"Scene caption":"Prediction card";
    $("prompt").hidden=s.revealed&&!tracing;
    if($("prompt").textContent!==heading)$("prompt").textContent=heading;
    if($("cardCopy").textContent!==copy)$("cardCopy").textContent=copy;
    $("handoff").hidden=true;
    if(!s.revealed)actionButton("Reveal answer");
    else if(playing)actionButton("Finish this action");
    else if(s.t<actionEnd())actionButton("Resume action");
    else if(s.t<1)actionButton(content.frames[s.step+1].action||"Play reveal");
    else if(scene<3)actionButton("Next scene");
    else if(trace<0)actionButton("Trace from vss");
    else if(traceFrame<trace)actionButton("Tracing connection…",true);
    else if(trace<4)actionButton(traceSteps[trace][2]);
    else{
      const transferFocus=document.activeElement===action;
      action.hidden=true;$("handoff").hidden=false;
      if(transferFocus)$("handoff").focus({preventScroll:true});
    }
    $("comparison").hidden=scene!==2||!model.isClosed(s.t);
    $("patternCompare").hidden=scene!==1||s.t!==1;
    $("patternPlan").setAttribute("aria-pressed",String(patternPlan));
    $("patternSilicon").setAttribute("aria-pressed",String(!patternPlan));
    $("narrow").setAttribute("aria-pressed",String(!wide));$("wide").setAttribute("aria-pressed",String(wide));
    $("widthInfo").textContent=(wide?"Twice the width gives charge more room to pass. Current doubles to 1 mA. ":"The narrow strip carries 0.5 mA. Double its width and watch the meter. ")+"Material, thickness, length and the 5 V supply stay fixed.";
  }
  function syncFrame() {
    const s=state[scene],t=s.t,frames=scenes[scene].frames;
    if(scene===3&&t===1)completedStack=true;
    const active=scene===0?stepAt(t):s.step;
    const comparePlan=scene===1&&t===1&&patternPlan;
    const viewKind=comparePlan?"Layout drawing":model.viewName(scene,t);
    const guideKey=guideKeyAt(t);
    const key=[scene,s.revealed,active,viewKind,guideKey,guidesVisible(),playing,flowing,t===actionEnd(),t===1,wide,model.isClosed(t),trace,traceFrame<trace].join("/");
    playhead.value=Math.round(t*1000);
    if(key===frameKey)return;
    frameKey=key;
    syncGuideKey(guideKey);
    const frame=frames[active],stage=frame.name,tracing=scene===3&&trace>=0&&t===1;
    for(const names of materialsByFrame[scene].slice(0,active+1))for(const name of names)seenMaterials.add(name);
    let cue=tracing?traceCues[trace]:frame.cue;
    let title=tracing?["Start at the vss label","Trace along the blue metal1 wire","Go down through the metal1 via","Enter the boron-rich p tap","Reach the silicon body at 0 V"][trace]:frame.title;
    if(comparePlan){title="Read the drawing for the same bent strip";cue="Follow the purple stripes around the bend. The three touching rectangles tell the factory where the strip should go.";}
    else if(scene===1&&t===1)cue=guidesVisible()?"The yellow dots guide your eye from A to B. Turn off Show diagram guides, then follow the solid purple silicon around the same bend.":"Start at the silver contact A. Follow the solid purple silicon around both corners until you reach contact B.";
    if(scene===3&&t===1&&trace<0)cue=guidesVisible()?"The charge has settled. The yellow dots now mark the connection you can trace. Hide the guides to see the pieces that carry charge.":"Look at the slice on its own. The blue wire touches the green plug, the plug touches the purple p tap, and the tap is part of the yellow body.";
    if(scene===2&&wide&&stage==="Current")title="The wider strip draws twice the target current";
    if(scene===2&&wide&&stage==="Heat")cue="The amber ripples mark energy spreading into the surroundings. The wide strip draws 1 mA, which increases its heating power.";
    $("cueTitle").textContent=title;
    $("cueText").textContent=cue;
    $("cueSwatch").style.backgroundColor=tracing?"#f1cb59":frame.color;
    $("model").setAttribute("aria-label",cue+" Drag or use arrow keys to rotate. Press Home to reset.");
    $("frameName").textContent=s.revealed?stage:"Starting view";
    $("viewKind").textContent=viewKind;
    playhead.disabled=!s.revealed;playhead.setAttribute("aria-valuetext",stage);
    $("replay").disabled=!s.revealed;
    const running=playing||flowing;
    $("pause").disabled=!s.revealed||(t===1&&scene!==2);
    const playLabel=running?"Pause":s.revealed&&t<1&&t===actionEnd()?"Next action":"Play";
    $("pause").innerHTML=icon(running?"pause":"play")+" <span>"+playLabel+"</span>";
    [...$("stops").children].forEach((b,i)=>{b.disabled=!s.revealed;if(i===active)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current");});
    $("modelReadings").hidden=scene!==2;
    $("gapV").textContent=model.isClosed(t)?"0 V":"5 V";
    $("current").textContent=(model.currentMA(t,wide)||0)+" mA";
    $("resistorR").textContent=model.resistance(wide)/1000+" kΩ";
    $("heatPower").textContent=(5*model.currentMA(t,wide))+" mW";
    syncCard(frame);
  }
  function queue(){
    dirty=true;
    if(!request)request=requestAnimationFrame(draw);
  }
  function draw(now){
    request=0;
    const dt=last===null?0:Math.max(0,(now-last)/1000);last=now;
    const s=state[scene];
    if(playing){
      s.t=Math.min(actionEnd(),s.t+dt/scenes[scene].duration);
      if(s.t===actionEnd()){playing=false;flowing=scene===2&&s.t===1&&!reduced;}
      dirty=true;
    }
    if(scene===2&&flowing){travel+=dt;dirty=true;}
    const tracing=scene===3&&s.t===1&&trace>=0&&traceFrame<trace;
    if(tracing){traceFrame=reduced?trace:Math.min(trace,traceFrame+dt*2.8);dirty=true;}
    if(dirty){
      const motion=Math.max(0,s.t-.53)*scenes[scene].duration+travel;
      model.draw(view,scene,s.t,wide,motion,scene===3&&s.t===1?traceFrame:-1,patternPlan&&scene===1&&s.t===1,guidesVisible());syncFrame();dirty=false;
    }
    if(playing||flowing||(tracing&&traceFrame<trace))request=requestAnimationFrame(draw);else last=null;
  }
  function pause(){playing=false;flowing=false;last=null;queue();}
  function seek(t) {
    pause();state[scene].t=t;state[scene].step=stepAt(t);travel=0;
    if(scene===1)patternPlan=false;
    if(scene===3&&t<1){trace=-1;traceFrame=-1;}
    syncFrame();queue();
  }
  function choose(i){
    pause();scene=i;view.reset();frameKey="";last=null;
    $("showGuides").checked=true;
    updateDraftControls();showSavedNotes();
    const num=String(i+1).padStart(2,"0");
    $("sceneGoal").textContent=scenes[i].goal;
    tabs.forEach((b,j)=>{if(i===j)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");});
    $("modelTitle").textContent=model.titles[i];$("cardIndex").textContent=num+" / 04";
    $("stops").replaceChildren();
    for(const {at,name} of scenes[i].frames){
      const b=document.createElement("button");b.textContent=name;b.setAttribute("aria-label","Inspect "+name.toLowerCase());
      b.addEventListener("click",()=>seek(at));$("stops").append(b);
    }
    syncFrame();queue();
  }
  function playAction(replay=false){
    const s=state[scene],frames=scenes[scene].frames;
    if(!s.revealed){s.revealed=true;view.reset();}
    if(replay){
      if(scene===1)patternPlan=false;
      $("showGuides").checked=true;
      s.step=Math.max(1,s.step);
      s.t=scene===0?0:frames[s.step-1].at;
      if(scene===3){trace=-1;traceFrame=-1;}
    }else if(s.step===0||s.t===actionEnd()){
      s.step=Math.min(s.step+1,frames.length-1);
    }
    travel=0;last=null;flowing=false;
    playing=replay||!reduced;
    if(!playing)s.t=actionEnd();
    syncFrame();queue();
    if(matchMedia("(max-width:700px)").matches)document.querySelector(".viewer").scrollIntoView({block:"start"});
  }
  action.addEventListener("click",()=>{
    if(action.getAttribute("aria-disabled")==="true")return;
    const s=state[scene];
    if(playing)seek(actionEnd());
    else if(!s.revealed||s.t<1)playAction();
    else if(scene<3){
      choose(scene+1);tabs[scene].focus({preventScroll:true});
      if(matchMedia("(max-width:700px)").matches)document.querySelector(".viewer").scrollIntoView({block:"start"});
    }else if(trace<4){
      trace++;if(trace===0||reduced)traceFrame=trace;syncFrame();queue();
    }
  });
  tabs.forEach((tab,i)=>tab.addEventListener("click",()=>choose(i)));
  $("replay").addEventListener("click",()=>playAction(true));
  $("pause").addEventListener("click",()=>{
    if(playing||flowing){
      if(!$("layoutHighlight").hidden){$("pulseDrawing").checked=false;$("layoutHighlight").classList.add("held");}
      pause();
    }
    else if(state[scene].t<1)playAction();
    else if(scene===2){last=null;flowing=true;queue();}
  });
  playhead.addEventListener("input",()=>seek(Number(playhead.value)/1000));
  for(const [id,value] of [["narrow",false],["wide",true]])$(id).addEventListener("click",()=>{wide=value;syncFrame();queue();});
  for(const [id,value] of [["patternPlan",true],["patternSilicon",false]])$(id).addEventListener("click",()=>{patternPlan=value;syncFrame();queue();});
  $("showGuides").addEventListener("change",()=>{syncFrame();queue();});
  $("pulseDrawing").addEventListener("change",()=>$("layoutHighlight").classList.toggle("held",!$("pulseDrawing").checked));
  $("notebook").addEventListener("click",()=>{pause();showNotebook();$("layers").showModal();});
  $("closeLayers").addEventListener("click",()=>$("layers").close());
  $("inspectStack").addEventListener("click",()=>{
    $("layers").close();choose(3);trace=-1;traceFrame=-1;seek(1);
    action.focus({preventScroll:true});
  });
  $("layers").addEventListener("click",e=>{if(e.target===$("layers")&&(e.offsetX<0||e.offsetX>$("layers").clientWidth||e.offsetY<0||e.offsetY>$("layers").clientHeight))$("layers").close();});
  $("resetView").addEventListener("click",()=>{view.reset();queue();});
  const canvas=$("model");
  function rotate(x,y){view.turn+=x;view.tilt=Math.max(-1.5,Math.min(1.1,view.tilt+y));queue();}
  canvas.addEventListener("pointerdown",e=>{
    if(e.button!==0||drag)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!drag||e.pointerId!==drag.id)return;
    rotate((e.clientX-drag.x)*.009,(e.clientY-drag.y)*.007);drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener("lostpointercapture",()=>{drag=null;});
  canvas.addEventListener("keydown",e=>{
    const keys={ArrowLeft:[-.11,0],ArrowRight:[.11,0],ArrowUp:[0,.10],ArrowDown:[0,-.10]};
    if(keys[e.key]){e.preventDefault();rotate(...keys[e.key]);}
    if(e.key==="Home"){e.preventDefault();view.reset();queue();}
  });
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();});
  motionPreference.addEventListener("change",event=>{
    reduced=event.matches;
    if(reduced)pause();
    frameKey="";syncFrame();queue();
  });
  new ResizeObserver(queue).observe(canvas);
  choose(0);
})();
