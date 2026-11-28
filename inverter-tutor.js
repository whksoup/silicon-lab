"use strict";
const tutorHistory=[];let working=false,connected=false;
function circuitState(){return {input:state.high?'HIGH (5 V)':'LOW (0 V)',settledOutput:state.high?'LOW (0.050 V)':'HIGH (5 V)',settledSupplyCurrent:state.high?'0.495 mA':'0 mA',settledSupplyPower:state.high?'2.475 mW':'0 mW',layers:state.view==='3d'?(state.lifted?'gate and oxide lifted for visibility':'assembled'):undefined,flowOverlay:state.view==='3d'?'3D electron and hole markers, gate charge, electric field, inversion sheet; circuit overlay '+state.flow:state.view==='lens'?'electrons, holes and gate electric field':state.flow,motion:state.paused?'paused':'running',view:state.view,gateMechanism:state.view==='circuit'?undefined:{step:GateLens.index+1,total:GateLens.count,playback:GateLens.track().stage,progressPercent:Math.round(GateLens.track().fraction*100),loop:GateLens.looping,title:GateLens.describe(state.view)[0],explanation:GateLens.describe(state.view)[1],transition:GateLens.cue?'attention cue before motion':GateLens.moving?'in progress':'step reached'},selectedPart:parts[state.selected]?.[0]||'whole view',camera:state.view==='3d'?ChipView.context():undefined}}
function updateTutorSuggestions(guided){
 $('suggestions').firstElementChild.textContent='Why is the output '+(state.high?'low':'high')+'?';
 $('suggestions').lastElementChild.textContent=state.flow==='power'?'Where does the heat come from?':state.high?'What are the moving dots?':'Why did the dots stop?';
 if(guided){$('suggestions').firstElementChild.textContent='Explain this step in simpler words.';$('suggestions').lastElementChild.textContent='What should I watch move?'}
}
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
 let res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,context:ctx,history:tutorHistory.slice(-6)})});
 let data=await res.json();if(!res.ok||!data.reply)throw Error(data.error||'The tutor could not reply. Try again.');
 reply.textContent=data.reply;tutorHistory.push({question:message,view:ctx,answer:data.reply});if(tutorHistory.length>6)tutorHistory.shift()
 }catch(e){reply.textContent=e.message;$('question').value=message}
 finally{working=false;$('send').disabled=false;reply.parentElement.scrollIntoView({block:'nearest'})}
}
$('suggestions').onclick=e=>{if(e.target.tagName==='BUTTON')ask(e.target.textContent)};
$('ask').onsubmit=e=>{e.preventDefault();ask($('question').value)};
$('question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask($('question').value)}};
status();

updateTutorSuggestions(state.view!=='circuit');
