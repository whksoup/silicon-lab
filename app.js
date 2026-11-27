"use strict";
const $=id=>document.getElementById(id);
const state={high:false,flow:'electrons',view:'3d',lifted:true,paused:matchMedia('(prefers-reduced-motion: reduce)').matches,selected:''};
const history=[];let working=false,connected=false;
const parts={
 window:['Silicon inspection window','#987da9','This shallow opening exposes the same slice of silicon at every step. Look along its upper edge. The teal band appears there when enough electrons gather to connect source and drain.'],
 inputLead:['Gate input lead','#e59d65','This conductor joins the input to the gate. Electrons leave the gate along it when the input rises and return along it when the input falls.'],
 holes:['Holes in the silicon','#ad6259','A hole marks a missing electron that behaves like positive charge. The gate field pushes holes deeper into the silicon when the input rises.'],
 gate:['Gate','#e59d65','The orange gate is the input. A thin insulating layer separates it from the silicon. Raising its voltage attracts electrons to the surface underneath.'],
 source:['Source','#5dbbc1','This blue-green region connects to ground at 0 V. When the channel opens, electrons enter the channel here.'],
 drain:['Drain and output','#5dbbc1','The drain joins the transistor to the pull-up resistor. This junction is where we read the output voltage.'],
 ground:['Ground contact','#85959d','This metal contact holds the source at 0 V, the reference used for every voltage in this model. The body is also grounded in the circuit.'],
 supply:['Supply contact','#d3b473','This end of the resistor connects to the 5 V supply. The resistor limits current when the transistor is on.'],
 body:['Silicon body','#a89ac8','The purple base is p-type silicon. At high input voltage, electrons gather at its surface under the gate, connecting the source and drain.'],
 channel:['Channel','#55c7a0','The channel is the narrow path just beneath the insulated gate. It conducts when the input is high and closes when the input is low.'],
 metal:['Metal contact','#95a6aa','Metal contacts join the chip regions to the rest of the circuit. The drain contact connects the output to the resistor.'],
 oxide:['Insulating oxide','#c1c2a0','Oxide separates conductors from the silicon. Under the gate, it lets an electric field control the channel while blocking steady gate current.'],
 resistor:['Pull-up resistor','#d89b51','The folded strip joins the output to 5 V. It raises the output when the switch is off and limits current when the switch is on.']
};
function circuitState(){return {input:state.high?'HIGH (5 V)':'LOW (0 V)',settledOutput:state.high?'LOW (0.050 V)':'HIGH (5 V)',settledSupplyCurrent:state.high?'0.495 mA':'0 mA',settledSupplyPower:state.high?'2.475 mW':'0 mW',layers:state.view==='3d'?(state.lifted?'gate and oxide lifted for visibility':'assembled'):undefined,flowOverlay:state.view==='3d'?'3D electron and hole markers, gate charge, electric field, inversion sheet; circuit overlay '+state.flow:state.view==='lens'?'electrons, holes and gate electric field':state.flow,motion:state.paused?'paused':'running',view:state.view,gateMechanism:state.view==='circuit'?undefined:{step:GateLens.index+1,total:GateLens.count,playback:GateLens.track().stage,progressPercent:Math.round(GateLens.track().fraction*100),loop:GateLens.looping,title:GateLens.describe(state.view)[0],explanation:GateLens.describe(state.view)[1],transition:GateLens.cue?'attention cue before motion':GateLens.moving?'in progress':'step reached'},selectedPart:parts[state.selected]?.[0]||'whole view',camera:state.view==='3d'?ChipView.context():undefined}}
function explain(){
 const part=parts[state.selected];
 document.querySelector('.explain').classList.toggle('phase-note',state.view!=='circuit'&&!part);
 if(state.view!=='circuit'&&!part){
  const [title,copy]=GateLens.describe(state.view);$('partTitle').textContent=title;$('partCopy').textContent=copy;$('swatch').style.background='#168180';return
 }
 const desc=state.flow==='power'?(state.high?'The supply delivers 2.48 mW. About 2.45 mW becomes heat in the resistor and 0.025 mW in the conducting transistor.':'The switch is open. In this ideal steady state, supply current and dissipated power are zero.'):
 state.flow==='current'?(state.high?'Conventional current runs from the 5 V supply through the resistor, drain and channel to ground. The output sits near 0 V.':'The switch is open. Once the output reaches 5 V, steady current stops.'):
 state.high?'The gate is high. Electrons drift from source to drain through the channel. The transistor pulls the output close to ground.':'The gate is low. The channel is closed, so steady electron flow stops. The resistor pulls the output up to 5 V.';
 $('partTitle').textContent=part?part[0]:state.flow==='power'?'Where the energy goes':state.flow==='current'?'Following conventional current':state.high?'A conducting channel pulls the output low':'With the transistor off, the output rises';
 $('partCopy').textContent=part?part[2]:desc;$('swatch').style.background=part?part[1]:'#518a60'
}
function showStep(){
 $('stepNumber').textContent='Step '+(GateLens.index+1)+' of '+GateLens.count;
 $('stepName').textContent=GateLens.describe(state.view)[0];
 const track=GateLens.track();
 $('beforeText').textContent=track.before;$('afterText').textContent=track.after;
 $('timeline').style.setProperty('--cue',track.cueEnd*100+'%');
 $('timeline').style.setProperty('--after',track.afterStart*100+'%');
 $('prevStep').disabled=$('replay').disabled=GateLens.index===0;
 $('nextStep').textContent=GateLens.index===GateLens.count-1?'Start over':'Next step';
 document.querySelectorAll('.step-track i').forEach((el,i)=>{el.className=i<GateLens.index?'past':i===GateLens.index?'now':''})
}
function updatePlayhead(){
 const track=GateLens.track(),slider=$('playhead');
 slider.value=Math.round(track.fraction*1000);
 const stamp=track.stage+' · '+track.position.toFixed(1)+' / '+track.total.toFixed(1)+' s';
 if(stamp!==$('timeReadout').textContent){
  $('timeReadout').textContent=stamp;slider.setAttribute('aria-valuetext',stamp)
 }
 if(!GateLens.looping&&!GateLens.autoPlaying&&track.fraction>=1&&!state.paused){
  state.paused=true;$('pause').textContent='Resume motion';$('pause').setAttribute('aria-pressed','true')
 }
}
function updateReadings(){
 const step=GateLens.index,waiting=state.view!=='circuit'&&step>0&&(step!==4&&step!==6||GateLens.moving);
 $('out').innerHTML=waiting?'— <small>Switching</small>':state.high?'0 <small>Low · 0.05 V</small>':'1 <small>High · 5 V</small>';
 $('metric').innerHTML=waiting?'—':(state.high?'2.48':'0')+' <small>mW</small>'
}
function render(){
 for(const [id,active] of [['low',!state.high],['high',state.high],['lens',state.view==='lens'],['three',state.view==='3d'],['circuit',state.view==='circuit'],['pause',state.paused]])$(id).setAttribute('aria-pressed',active);
 updateReadings();
 const lens=state.view==='lens',guided=state.view!=='circuit';
 $('timeline').hidden=!guided;
 const playbackControls=guided?document.querySelector('.timeline-head'):document.querySelector('.flowbar');
 if($('pause').parentElement!==playbackControls)playbackControls.append($('pause'));
 $('loopStep').setAttribute('aria-pressed',GateLens.looping);
 $('loopStep').textContent=GateLens.looping?'Loop on':'Loop off';
 $('holeKey').textContent=lens?'+':'';
 const note=document.querySelector('.explain');
 if(guided&&note.parentElement!==$('phaseControls'))$('phaseControls').insertBefore(note,document.querySelector('.step-track'));
 if(!guided&&note.parentElement===$('phaseControls'))document.querySelector('.lab').append(note);
 $('phaseControls').hidden=!guided;showStep();
 $('stageTitle').textContent=lens?'Enlarged cross-section':state.view==='3d'?(state.lifted?'3D X-ray · layers lifted':'3D X-ray · assembled'):'Circuit schematic';
 $('legend').hidden=$('replay').hidden=!guided;$('flow').hidden=document.querySelector('label[for="flow"]').hidden=lens;
 $('liftLayers').hidden=state.view!=='3d';$('liftLayers').setAttribute('aria-pressed',state.lifted);
 $('cameraHelp').textContent=state.view==='3d'?'Drag to '+($('pan').getAttribute('aria-pressed')==='true'?'pan':'rotate')+' · Scroll to zoom':'Select a label to inspect';
 $('pause').textContent=state.paused?'Resume motion':'Pause motion';
 if(lens)$('cameraHelp').textContent='Slow motion · Select a layer to inspect';
 $('surface').setAttribute('aria-label',lens?'Enlarged cross-section under the gate. Switch the gate input to see the charge distribution change.':state.view==='3d'?'Interactive 3D model. Drag to rotate, Shift-drag to pan, scroll to zoom.':'Circuit schematic');
 $('pan').hidden=$('reset').hidden=document.querySelector('.zoom').hidden=state.view!=='3d';
 $('suggestions').firstElementChild.textContent='Why is the output '+(state.high?'low':'high')+'?';
 $('suggestions').lastElementChild.textContent=state.flow==='power'?'Where does the heat come from?':state.high?'What are the moving dots?':'Why did the dots stop?';
 if(guided){$('suggestions').firstElementChild.textContent='Explain this step in simpler words.';$('suggestions').lastElementChild.textContent='What should I watch move?'}
 explain();if(guided)updatePlayhead();ChipView.set(state)
}
for(const [id,high] of [['low',false],['high',true]])$(id).onclick=()=>{state.high=high;GateLens.drive(high,state.paused);state.selected='';render()};
for(const [id,v] of [['lens','lens'],['three','3d'],['circuit','circuit']])$(id).onclick=()=>{state.view=v;state.selected='';render()};
function selectStep(index){state.high=index>=1&&index<=4;state.selected='';GateLens.select(index,state.paused);render()}
$('prevStep').onclick=()=>selectStep(Math.max(0,GateLens.index-1));
$('nextStep').onclick=()=>selectStep((GateLens.index+1)%GateLens.count);
$('replay').onclick=()=>{GateLens.replay(false);state.paused=false;state.selected='';render()};
$('flow').onchange=e=>{state.flow=e.target.value;state.selected='';render()};
$('pause').onclick=()=>{
 if(state.paused&&state.view!=='circuit'&&GateLens.track().fraction>=1)GateLens.seek(0);
 state.paused=!state.paused;render()
};
function scrub(fraction){state.paused=true;GateLens.seek(fraction);render()}
$('playhead').oninput=e=>scrub(Number(e.target.value)/1000);
$('playhead').onpointerdown=()=>{state.paused=true;render()};
$('beforeFrame').onclick=()=>scrub(0);$('afterFrame').onclick=()=>scrub(1);
$('loopStep').onclick=()=>{GateLens.setLoop(!GateLens.looping);render()};
$('pan').onclick=()=>{let p=$('pan').getAttribute('aria-pressed')!=='true';$('pan').setAttribute('aria-pressed',p);ChipView.setPan(p);render()};
$('liftLayers').onclick=()=>{state.lifted=!state.lifted;render()};
$('reset').onclick=ChipView.reset;$('zoomIn').onclick=()=>ChipView.zoom(1.15);$('zoomOut').onclick=()=>ChipView.zoom(1/1.15);
ChipView.onTimeline(updatePlayhead);
ChipView.onStage(()=>{showStep();updateReadings();if(state.view!=='circuit')explain()});
ChipView.onPick(id=>{state.selected=id===state.selected?'':id;render()});render();
$('guide').onclick=()=>$('help').showModal();document.querySelector('.close').onclick=()=>$('help').close();
function bubble(who,body){
 let el=document.createElement('div');el.className='bubble '+(who==='You'?'user':'agent');let b=document.createElement('b');b.textContent=who.toUpperCase();let txt=document.createElement('span');txt.textContent=body;el.append(b,txt);$('messages').append(el);el.scrollIntoView({block:'nearest'});return txt
}
async function status(){
 try{if(location.protocol==='file:')throw Error();let res=await fetch('/api/status',{cache:'no-store'});if(!res.ok)throw Error();let data=await res.json();connected=data.ready;$('connection').textContent=data.ready?'Connected to local Codex':data.message}
 catch{$('connection').textContent='Open the app launcher to connect'}
 $('connection').dataset.live=connected
}
async function ask(message){
 if(working||!message.trim())return;message=message.trim().slice(0,1600);const ctx=circuitState();working=true;$('send').disabled=true;$('question').value='';document.querySelector('.welcome')?.remove();bubble('You',message);
 const reply=bubble('Codex tutor','Thinking about this view…');
 try{if(!connected)await status();if(!connected)throw Error('Open “Open Silicon Lab.cmd” in the downloaded folder. The launcher connects this panel to the signed-in Codex CLI.');
 let res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,context:ctx,history:history.slice(-6)})});
 let data=await res.json();if(!res.ok||!data.reply)throw Error(data.error||'The tutor could not reply. Try again.');
 reply.textContent=data.reply;history.push({question:message,view:ctx,answer:data.reply});if(history.length>6)history.shift()
 }catch(e){reply.textContent=e.message;$('question').value=message}
 finally{working=false;$('send').disabled=false;reply.parentElement.scrollIntoView({block:'nearest'})}
}
$('suggestions').onclick=e=>{if(e.target.tagName==='BUTTON')ask(e.target.textContent)};
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value)};
$('question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask($('question').value)}};
status();

