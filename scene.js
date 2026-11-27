"use strict";
// Orthographic model in chip coordinates. Y is height, +Z is the cut face.
const GateLens = (() => {
 // The poses separate overlapping physical events for instruction.
 // Each pose specifies gate charge, hole displacement, inversion charge and drift.
 const steps=[
  {title:'Start with the gate off',copy:'Watch the teal electrons jiggle in the source and drain. Pink plus signs mark holes in the silicon between them. The electrons have no continuous conducting path across that gap.',pose:[0,0,0,0]},
  {title:'Charge the gate',copy:'Watch the input wire on the left. Electrons leave the orange gate through that wire. The gate gains positive charge, and the brown arrows show its electric field reaching through the oxide.',pose:[.66,.03,0,0]},
  {title:'Push holes away',copy:'Follow the outlined plus signs under the gate. A hole is a missing electron that acts like a positive charge. The positive gate pushes holes deeper, leaving fewer mobile charges near the surface.',pose:[.87,1,0,0]},
  {title:'Form the electron channel',copy:'Follow the teal electrons entering from the source and drain. They gather along the silicon surface just beneath the oxide. That thin electron-rich strip is the “bridge,” called an inversion channel.',pose:[1,1,1,0]},
  {title:'Follow the electrons across',copy:'Watch one teal dot travel to the right. The gate field keeps the channel populated. The voltage difference between source and drain gives the electrons a net drift along it, pulling the output low.',pose:[1,1,1,1]},
  {title:'Discharge the gate',copy:'Switch the input low and watch the wire again. Electrons return to the gate through the wire. Its positive charge shrinks, the field weakens, and electrons begin leaving the channel through the silicon.',pose:[.22,.76,.45,0]},
  {title:'Watch the channel disappear',copy:'The remaining excess electrons spread back toward the source and drain. Holes return to the surface. Electrons still jiggle on each side, but the bridge is gone and the resistor pulls the output high.',pose:[0,0,0,0]}
 ];
 const endpoints=[
  ['Gate at 0 V','Output stays high'],
  ['Gate is neutral','Gate is positively charged'],
  ['Holes near the surface','Holes deeper in silicon'],
  ['Two electron pools','One continuous bridge'],
  ['Channel ready','Electrons flowing'],
  ['Gate fully charged','Gate charge reduced'],
  ['Bridge fading','Bridge gone · output high']
 ];
 const duration=2.4,cueTime=1.35,afterHold=1.8;
 let index=0,pose=steps[0].pose.slice(),start=pose.slice(),elapsed=-cueTime,travel=0,wireTravel=0,autoEnd=null;
 let looping=true;
 // Allow the tracked electron to traverse the channel before the after hold.
 function motionEnd(){return index===4?5.0:duration}
 function length(){return cueTime+motionEnd()+afterHold}
 function sample(time){
  elapsed=Math.max(-cueTime,Math.min(motionEnd()+afterHold,time));
  const t=Math.max(0,Math.min(1,elapsed/duration)),s=t*t*(3-2*t);
  const end=steps[index].pose;
  pose=start.map((v,i)=>v+(end[i]-v)*s);
  wireTravel=-1.8*(pose[0]-start[0]);
  // Integral of the smoothstep velocity. Sampling a frame works equally in
  // either direction, including seeking directly to the tracked crossing.
  const rampArea=duration*(t*t*t-.5*t*t*t*t);
  travel=2*(start[3]*duration*t+(end[3]-start[3])*rampArea+end[3]*Math.max(0,elapsed-duration));
 }
 function select(next,instant=false){
  autoEnd=null;index=next;start=steps[Math.max(0,next-1)].pose.slice();
  sample(instant?motionEnd()+afterHold:-cueTime);
 }
 function drive(high,instant){
  const end=high?4:6;
  if(instant){select(end,true);return}
  if(!high&&(index===0||index===6)&&pose[2]===0){select(6,true);return}
  if(high&&index===4&&pose[3]===1)return;
  const next=high?(index>=1&&index<4?index+1:1):(index===5?6:5);
  select(next);autoEnd=end
 }
 function replay(instant){
  select(index,instant)
 }
 function advance(dt){
  const time=elapsed+dt,limit=motionEnd()+afterHold;
  if(time>=limit&&autoEnd!==null&&index<autoEnd){
   const end=autoEnd;select(index+1);autoEnd=end;return
  }
  if(time>=limit)autoEnd=null;
  sample(time>limit&&looping?-cueTime+(time-limit)%length():time)
 }
 function seek(fraction){autoEnd=null;sample(fraction>=1?motionEnd()+afterHold:fraction*length()-cueTime)}
 function track(){
  const total=length(),position=elapsed>=motionEnd()+afterHold?total:elapsed+cueTime;
  return {position,total,fraction:position/total,stage:elapsed<0?'Before':elapsed<motionEnd()?'In motion':'After',
   before:endpoints[index][0],after:endpoints[index][1],cueEnd:cueTime/total,afterStart:(cueTime+motionEnd())/total}
 }
 const modelNotes=[
  'Find the outlined window in the front of the chip. Purple silicon fills the gap between the two blue regions. Teal dots are electrons. The hollow rings in the silicon are holes.',
  'Follow the teal electrons along the narrow input lead as they leave the orange gate. Positive signs appear on the gate. The amber arrows show its electric field pointing down through the oxide.',
  'Follow the hollow rings down inside the window. The positive gate repels holes, pushing them away from the surface. The fine trails show where they started.',
  'Watch the upper edge of the same purple silicon. Electrons gather from both sides until a teal band connects source and drain. The silicon stays in place as its surface becomes conductive.',
  'Follow the ringed electron from source to drain along the green channel. The gate field keeps the channel populated, while the voltage difference along it drives electron flow.',
  'Watch electrons return along the input lead to the orange gate. Its positive charge decreases. The field arrows shorten and electrons leave the channel for the source and drain.',
  'The teal band fades from the window as excess electrons leave. Holes return to the surface. Follow the highlighted pull-up resistor to the drain, where the output settles at 5 V.'
 ];
 function describe(view){return [steps[index].title,view==='3d'?modelNotes[index]:steps[index].copy]}
 function draw(g,w,h,phase,hits,high){
  const left=w*.055,right=w*.945,a=w*.285,b=w*.715,mid=w*.5;
  const top=h*.41,gateTop=h*.21,oxide=Math.max(12,h*.054),bottom=h*.86;
  const junction=top+(bottom-top)*.63,small=w<480,r=small?4.5:5.6;
  const [field,depletion,channel,driftStrength]=pose;
  function rect(x,y,width,height,color){g.fillStyle=color;g.fillRect(x,y,width,height)}
  function label(s,x,y,color='#253d32',size=small?12:14){
   g.font='600 '+size+'px "Segoe UI", sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y)
  }
  function line(x1,y1,x2,y2,color,width=1){
   g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=width;g.stroke()
  }
  function carrier(x,y,hole=false){
   g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=hole?'#fff2eb':'#076374';g.fill();
   if(hole){g.strokeStyle='#af5749';g.lineWidth=1.35;g.stroke()}
   const c=hole?'#a34e42':'#fff';line(x-r*.5,y,x+r*.5,y,c,1.4);if(hole)line(x,y-r*.5,x,y+r*.5,c,1.4)
  }
  function target(id,x,y,width,height){hits.push({id,rect:[x,y,width,height]})}
  rect(left,top,right-left,bottom-top,'#c6b9da');
  rect(left,top,a-left,junction-top,'#87cace');rect(b,top,right-b,junction-top,'#87cace');
  target('body',left,top,right-left,bottom-top);target('source',left,top,a-left,junction-top);target('drain',b,top,right-b,junction-top);
  rect(a,gateTop,b-a,top-oxide-gateTop,'#e9a775');rect(a,top-oxide,b-a,oxide,'#f4e9bb');
  target('gate',a,gateTop,b-a,top-oxide-gateTop);target('oxide',a,top-oxide,b-a,oxide);
  const wireY=(gateTop+top-oxide)/2,wireX=left+8,wireEnd=a+6;
  line(wireX,wireY,wireEnd,wireY,'#8e776a',3);
  label(high?'Input · 5 V':'Input · 0 V',(wireX+wireEnd)/2,wireY-15,'#625043',small?11:13);
  if(elapsed<duration&&Math.abs(start[0]-steps[index].pose[0])>.0001){
   const distance=wireEnd-wireX;
   for(let i=0;i<3;i++){
    const position=((wireTravel+i/3)%1+1)%1;
    carrier(wireX+position*distance,wireY)
   }
  }
  label('Gate',mid,gateTop-12);label('Source',(left+a)/2,junction-10);label('Drain',(b+right)/2,junction-10);
  label('p-type silicon',mid,bottom-10,'#544360',small?11:13);
  label('Oxide',b+24,top-oxide/2,'#6a603c',small?11:13);line(b-3,top-oxide/2,b+6,top-oxide/2,'#88794a');
  g.save();g.globalAlpha=field;
  for(let i=0;i<5;i++){
   const x=a+(b-a)*(i+.5)/5,y=top-oxide/2,end=top+2+field*4;
   const cy=gateTop+(top-oxide-gateTop)*.5;
   line(x-3.5,cy,x+3.5,cy,'#713a1d',1.7);line(x,cy-3.5,x,cy+3.5,'#713a1d',1.7);
   line(x,top-oxide-2,x,end,'#885121',1.5);line(x-3,end-4,x,end,'#885121',1.5);line(x+3,end-4,x,end,'#885121',1.5)
  }
  g.restore();
  const row=top+r*2.4;
  if(channel>0){
   g.save();g.globalAlpha=.5*channel;
   rect(a,row-r*1.5,(b-a)*channel/2,r*3,'#40bda7');rect(b-(b-a)*channel/2,row-r*1.5,(b-a)*channel/2,r*3,'#40bda7');g.restore()
  }
  if(channel>.02)target('channel',a,row-r*1.5,b-a,r*3);
  for(let j=0;j<2;j++)for(let i=0;i<(small?5:8);i++){
   const n=small?5:8,k=i+j*n,x=a+(b-a)*(i+.5+(j?.13:0))/n;
   const depth=(bottom-top)*(j?.43:.11)+((k*11)%7);
   carrier(x+Math.sin(phase*1.4+k*2)*1.8,top+depth+depletion*(bottom-top)*(j?.24:.42)+Math.cos(phase*1.3+k)*1.7,true)
  }
  for(let side=0;side<2;side++){
   const lo=side?b:left,hi=side?right:a;
   for(let i=0;i<(small?5:8);i++){
    const n=small?3:4,x=lo+(hi-lo)*(.12+.73*(i%n)/(n-1)),y=top+(junction-top)*(.30+.28*Math.floor(i/n));
    carrier(x+Math.sin(1.9*phase+i*2+side)*2.1,y+Math.cos(phase*1.6+i)*2.1)
   }
  }
  // Populate the surface from the two doped regions. Reverse the motion at turn-off.
  const count=small?10:16,gap=(b-a)/count;
  for(let i=0;i<count;i++){
   const fromLeft=i<count/2,bank=fromLeft?a:b;
   const index=i%(count/2),columns=small?3:4;
   const startX=bank+(fromLeft?-1:1)*(a-left)*(.10+.71*(index%columns)/(columns-1));
   const startY=top+(junction-top)*(.14+.30*Math.floor(index/columns));
   const u=channel;
   const drift=(travel%1)*gap*channel,endX=a+(i+.5)*gap;
   carrier(startX+(endX-startX)*u+drift,startY+(row-startY)*u+1.1*Math.sin(phase*1.5+i))
  }
  if(driftStrength>.05){
   if(channel>.99){
    const tracked=Math.floor(travel)%count;
    const x=a+(tracked+.5+travel%1)*gap,y=row+1.1*Math.sin(phase*1.5+tracked);
    g.beginPath();g.arc(x,y,r+2.4,0,2*Math.PI);g.strokeStyle='#004954';g.lineWidth=1.7;g.stroke()
   }
   const y=gateTop-12,x=b+13,length=Math.min(64,(right-b)*.66);
   line(x,y,x+length,y,'#176a73',2);line(x+length-5,y-4,x+length,y,'#176a73',2);line(x+length-5,y+4,x+length,y,'#176a73',2);
   label('electron drift',x+length/2,y-13,'#176a73',small?10:12)
  }
 }
 return {advance,describe,draw,select,drive,replay,seek,track,get autoPlaying(){return autoEnd!==null},get looping(){return looping},setLoop(value){looping=value},
  get index(){return index},get count(){return steps.length},get progress(){return pose[2]},get drift(){return pose[3]},get holeDepth(){return pose[1]},get field(){return pose[0]},get driftTravel(){return travel},get wireTravel(){return wireTravel},get cue(){return elapsed<0},get time(){return elapsed},get wireMoving(){return elapsed>=0&&elapsed<duration&&Math.abs(start[0]-steps[index].pose[0])>.0001},get moving(){return elapsed<duration&&index!==0}}
})();
const ChipView = (() => {
 const surface=document.getElementById('surface'), g=surface.getContext('2d');
 const palette={body:'#a89ac8',source:'#5dbbc1',drain:'#5dbbc1',gate:'#e59d65',oxide:'#e5e6c8',channel:'#55c7a0',metal:'#95a6aa',resistor:'#d89b51',ground:'#85959d',supply:'#d3b473'};
 const faces=[], hits=[];
 const def={yaw:-.44,pitch:.47,zoom:1.15,px:0,py:0};
 const camera={...def};
 let W=0,H=0,scale=1,phase=0,last=0,schedule=0,dirty=true,pan=false,drag=null,pinch=null;
 const pointers=new Map();
 let state={high:false,flow:'electrons',paused:false,view:'3d',lifted:true,selected:''}, choose=()=>{}, onStage=()=>{}, onTimeline=()=>{}, previousStage='';
 const anchors=[
  ['source','Source',[-2.35,-.23,1.56],[-.33,-.02]],['drain','Drain',[2.3,-.23,1.56],[.32,.14]],
  ['gate','Gate',[0,.38,.95],[-.14,-.35]],['resistor','Pull-up resistor',[2.48,.27,-.95],[.30,-.33]],
  ['body','Silicon body',[-.7,-1.02,1.56],[-.20,.34]],
  ['inputLead','Input lead',[0,.65,-1.55],[.17,-.34]],
  ['oxide','Gate oxide',[.62,.085,.95],[.31,.06]],
  ['holes','Holes',[0,-.20,1.34],[-.21,.34]],
  ['channel','Electron channel',[0,-.13,1.19],[-.10,.35]],
  ['window','Silicon inspection window',[0,-.48,1.19],[-.12,.36]]
 ];
 const phaseParts=[
  ['source','window'],['inputLead','window'],['holes'],['source','window'],
  ['source','channel'],['inputLead','window'],['resistor','window']
 ];
 const cues=[
  ['window','Find the purple silicon'],['inputLead','Watch the input lead'],['holes','Watch the rings'],
  ['window','Watch the bridge form'],['channel','Follow one electron'],['inputLead','Watch electrons return'],['window','Watch the bridge fade']
 ];
 function face(v,color,id,light){faces.push({v,color,id,light})}
 function box(x0,x1,y0,y1,z0,z1,color,id){
  const v=[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]];
  for(const [idx,light] of [[[4,7,6,5],1.08],[[0,1,2,3],.64],[[0,4,5,1],.72],[[3,2,6,7],.90],[[0,3,7,4],.76],[[1,5,6,2],.83]]) face(idx.map(i=>v[i]),color,id,light)
 }
 function B(id,...dims){box(...dims,palette[id],id)}
 // A shallow notch exposes a fixed silicon section beneath the gate. The
 // back wall keeps the same coordinates and material at every gate voltage.
 const section={left:-1.48,right:1.48,z:1.19,bottom:-.96};
 B('body',-3.9,3.9,-1.44,section.bottom,-2,1.55);
 B('body',-3.9,section.left,section.bottom,-.4,-2,1.55);
 B('body',section.right,3.9,section.bottom,-.4,-2,1.55);
 B('body',section.left,section.right,section.bottom,-.4,-2,section.z);
 B('body',-3.9,3.9,-.4,0,-2,-.52);
 for(const [a,b,id] of [[-3.9,-2.95,'body'],[-2.95,section.left,'source'],[section.left,-.74,'source'],[-.74,.74,'body'],[.74,section.right,'drain'],[section.right,2.95,'drain'],[2.95,3.9,'body']]) B(id,a,b,-.4,0,-.52,a>=section.left&&b<=section.right?section.z:1.55);
 B('oxide',-.77,.77,.002,.12,-.62,section.z);
 B('gate',-.74,.74,.12,.37,-.62,section.z);
 B('metal',-.28,.28,.37,.54,-.60,-.23);
 B('gate',-.21,.21,.54,.64,-1.89,-.22);
 // Lift the complete gate assembly together, leaving the oxide over the channel.
 for(const f of faces){
  if(f.id==='gate'||f.id==='metal')f.layer='gate';
  if(f.id==='oxide')f.layer='oxide'
 }
 for(const [x,id] of [[-2.1,'ground'],[2.1,'metal']]){
  for(let iz=0;iz<2;iz++)for(let ix=0;ix<2;ix++)B('metal',x-.34+ix*.43,x-.12+ix*.43,0,.23,.20+iz*.43,.42+iz*.43);
  B(id,x-.53,x+.53,.23,.37,.08,1.0);
 }
 B('ground',-3.72,-2.1,.23,.37,.38,.67);
 B('metal',1.96,2.24,.23,.37,-.56,.48);
 B('metal',1.06,2.24,.23,.37,-.58,-.39);
 B('oxide',.72,3.6,.02,.15,-1.78,-.38);
 // The folded resistor connects the output metal to the positive supply pad.
 const resistor=[[1.16,-.49],[1.16,-1.53],[1.68,-1.53],[1.68,-.77],[2.22,-.77],[2.22,-1.53],[2.77,-1.53],[2.77,-.77],[3.27,-.77],[3.27,-1.63]];
 for(let i=1;i<resistor.length;i++){
  let [a,b]=resistor[i-1],[c,d]=resistor[i];
  B('resistor',Math.min(a,c)-.097,Math.max(a,c)+.097,.15,.29,Math.min(b,d)-.097,Math.max(b,d)+.097)
 }
 B('supply',3.05,3.53,.28,.42,-1.88,-1.56);
 const path=[[-3.66,.39,.52],[-2.10,.39,.52],[-2.10,.02,.52],[-2.10,-.06,section.z],[-.74,-.078,section.z],[.74,-.078,section.z],[2.10,-.06,section.z],[2.10,.02,.52],[2.10,.39,.52],[2.10,.39,-.49],...resistor.map(([x,z])=>[x,.34,z]),[3.27,.43,-1.81]];
 function shade(hex,m){let h=parseInt(hex.slice(1),16);return 'rgb('+[h>>16,(h>>8)&255,h&255].map(v=>Math.min(255,Math.round(v*m))).join(',')+')'}
 function project([x,y,z]){
  // Magnify the active region and leave the outer footprint fixed.
  const ax=Math.abs(x);
  if(ax<3.9)x=Math.sign(x)*(ax<=1.48?ax*1.35:1.998+(ax-1.48)*(3.9-1.998)/(3.9-1.48));
  let c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),e=Math.sin(camera.pitch),f=Math.cos(camera.pitch);
  const u=c*x+s*z,v=-s*x+c*z;
  return [W/2+camera.px+u*scale,H*.51+camera.py+(-f*(y+.42)+e*v)*scale, e*y+f*v]
 }
 function line(p,q,color,width=1){g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.strokeStyle=color;g.lineWidth=width;g.stroke()}
 function poly(points,fill,edge){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=.6;g.stroke()}}
 function dot(p,r,color){g.beginPath();g.arc(p[0],p[1],r,0,2*Math.PI);g.fillStyle=color;g.fill()}
 function pill(x,y,label,id,anchor,focus=false){
  g.font='600 '+(W<440?11:13)+'px "Segoe UI",sans-serif';const w=g.measureText(label).width+20,h=W<440?21:24;
  x=Math.max(6,Math.min(W-w-6,x-w/2));y=Math.max(33,Math.min(H-h-34,y-h/2));
  if(state.view==='3d'&&y<79)x=Math.min(x,W-w-52);
  if(anchor){let px=Math.max(x,Math.min(x+w,anchor[0])),py=Math.max(y,Math.min(y+h,anchor[1]));line(anchor,[px,py],'#526358',1);dot(anchor,2.4,'#344b3c')}
  const active=focus||state.selected===id;
  g.beginPath();g.roundRect(x,y,w,h,5);g.fillStyle=active?'#234f42':'#fbfcf8';g.fill();g.strokeStyle=active?'#234f42':'#b0bdb1';g.lineWidth=.9;g.stroke();g.fillStyle=active?'#ffffff':'#324638';g.textAlign='left';g.textBaseline='middle';g.fillText(label,x+10,y+h/2);
  hits.push({id,rect:[x,y,w,h]})
 }
 function particles(points,dist,period,r,col){
  const lengths=points.slice(1).map((p,i)=>Math.hypot(...p.map((v,j)=>v-points[i][j]))),total=lengths.reduce((a,b)=>a+b,0);
  for(let t=(dist%period+period)%period;t<total;t+=period){
   let d=t,i=0;while(i<lengths.length-1&&d>lengths[i])d-=lengths[i++];const u=d/(lengths[i]||1);
   let p=points[i].map((v,j)=>v+(points[i+1][j]-v)*u);p=p.length===3?project(p):p;dot(p,r+1.4,'#ffffffc9');dot(p,r,col)
  }
 }
 // Slice vertical faces at every material boundary. From above, any point
 // that hides another at the same pixel is higher in chip coordinates.
 const levels=[...new Set(faces.flatMap(f=>f.v.map(p=>p[1])).concat([-.087,-.01]))].sort((a,b)=>a-b);
 const slabs=faces.flatMap(f=>{
  const heights=f.v.map(p=>p[1]),lo=Math.min(...heights),hi=Math.max(...heights);
  if(lo===hi)return [{...f,level:lo}];
  return levels.filter(y=>y>=lo&&y<hi).map(y=>{
   const top=levels[levels.indexOf(y)+1];
   return {...f,v:f.v.map(([x,h,z])=>[x,h===lo?y:top,z]),level:(y+top)/2}
  })
 });
 let cachedKey='',mapped=[];
 function drawInspection(){
  const front=section.z+.006;
  const wall=(left,right,top,bottom)=>[[left,top,front],[right,top,front],[right,bottom,front],[left,bottom,front]].map(project);
  const opening=wall(section.left,section.right,0,section.bottom);
  poly(opening,'#b6a2cb','#514263');
  poly(wall(section.left,-.74,0,-.4),'#7cbfc3');poly(wall(.74,section.right,0,-.4),'#7cbfc3');
  const charge=GateLens.progress;
  if(charge>0){
   for(const side of [-1,1]){
    const edge=.74*side,tip=edge*(1-charge);
    poly(wall(edge,tip,-.014,-.16),'rgba(0,137,117,'+charge+')');
   }
  }
  for(let i=0;i<4;i++){line(opening[i],opening[(i+1)%4],'#eae6d9',2)}
  hits.push({id:'window',p:opening})
 }
 function drawCarriers(gateLift,drawGateAssembly){
  const channel=GateLens.progress,field=GateLens.field;
  const chargeMarks=[],radius=Math.max(3.2,Math.min(7.2,scale*.087));
  function mark(world,type,tracked=false){
   chargeMarks.push({p:project(world),type,tracked})
  }
  // Two inversion fronts extend over the physical width of the channel. The
  // charge paths are shown through materials, like an X-ray, during the lesson.
  const frontVisible=Math.cos(camera.yaw)>.04;
  if(frontVisible)drawInspection();
  for(const side of [-1,1]){
   const edge=side*.74,tip=edge*(1-channel);
   if(channel>.005){
    const corners=[[edge,-.065,-.48],[tip,-.065,-.48],[tip,-.065,section.z],[edge,-.065,section.z]].map(project);
    poly(corners,'rgba(41,200,158,'+(.18+.55*channel)+')','#258774');
    hits.push({id:'channel',p:corners})
   }
   for(let i=0;i<4;i++){
    const x=side*(1.4+.41*(i%2)),z=.12+.94*Math.floor(i/2);
    mark([x+.045*Math.sin(phase*1.9+i),-.15+.035*Math.cos(phase*1.6+i),z],'electron')
   }
  }
  const rows=[-.20,section.z+.008],perRow=6;
  for(const [row,z] of rows.entries()){
   for(let i=0;i<perRow;i++){
    const side=i<perRow/2?-1:1;
    const startX=side*(1.04+.31*(i%3)),startY=-.21-.085*(i%2);
    const offset=((i+(GateLens.index===4?GateLens.driftTravel:0)+row*.15)%perRow)/perRow;
    const endX=-.74+1.48*offset,noise=(1-channel)*Math.sin(phase*1.8+i+row)*.035;
    const hero=i===0&&row===1&&GateLens.index===4;
    if(row===1&&(GateLens.index===3||GateLens.index===5||GateLens.index===6)&&i%3===1){
     const leaving=GateLens.index>=5,origin=project([leaving?endX:startX,leaving?-.062:startY,z]);
     const end=project([startX+(endX-startX)*channel,startY+(-.062-startY)*channel,z]);
     line(origin,end,'#146b7590',1.3);g.beginPath();g.arc(...origin.slice(0,2),radius*.75,0,2*Math.PI);g.strokeStyle='#317a7d80';g.stroke()
    }
    mark([startX+(endX-startX)*channel+noise,startY+(-.078-startY)*channel,z+noise],'electron',hero)
   }
   for(let i=0;i<4;i++){
    const x=-.60+.40*i+.018*Math.sin(phase*1.8+i+row);
    const y=-.18-.09*row-GateLens.holeDepth*(.60+.06*(i%2));
    const hz=row===1?z:z+.16;
    if(row===1&&GateLens.index===2){
     line(project([x,-.27,hz]),project([x,y,hz]),'#ad625980',1.2)
    }
    mark([x,y+.022*Math.cos(phase*1.4+i),hz],'hole')
   }
  }
  if(field>.015){
   const base=.12+gateLift;
   g.save();g.globalAlpha=.28+.72*field;
   for(const z of [.10,.88])for(const x of [-.39,.39]){
    const width=.093,top=-.045+(base+.045)*field;
    poly([[x-width,top,z],[x+width,top,z],[x+width*.56,-.025,z],[x-width*.56,-.025,z]].map(project),'rgba(222,142,24,.43)');
    const tail=project([x,-.045+(base+.045)*field,z]),head=project([x,-.045,z]);
    const angle=Math.atan2(head[1]-tail[1],head[0]-tail[0]);
    const arrow=Math.min(radius*1.35,Math.hypot(head[0]-tail[0],head[1]-tail[1])*.55);
    line(tail,head,'#9d4d0e',Math.max(1.3,radius*.36));
    poly([head,[head[0]-arrow*Math.cos(angle-.55),head[1]-arrow*Math.sin(angle-.55)],[head[0]-arrow*Math.cos(angle+.55),head[1]-arrow*Math.sin(angle+.55)]],'#9d4d0e')
   }
   g.restore();
   for(const z of [-.13,1.05])for(const x of [-.42,.42])mark([x,.385+gateLift,z],'gate')
  }
  if(GateLens.wireMoving){
   // The input lead runs from the rear of the chip to its gate contact.
   for(let i=0;i<3;i++){
    const u=((GateLens.wireTravel+i/3)%1+1)%1;
    mark([0,.665+gateLift,-1.89+1.63*u],'wire')
   }
  }
  const aboveGate=type=>type==='gate'||type==='wire';
  chargeMarks.sort((a,b)=>Number(aboveGate(a.type))-Number(aboveGate(b.type))||a.p[2]-b.p[2]);
  let assemblyDrawn=false;
  for(const {p,type,tracked} of chargeMarks){
   if(!assemblyDrawn&&aboveGate(type)){drawGateAssembly();assemblyDrawn=true}
   const isHole=type==='hole',isGate=type==='gate',r=radius*(isGate?.85:1);
   g.save();if(isGate)g.globalAlpha=field;
   if(tracked){dot(p,r+4.5,'#164e50');dot(p,r+3,'#fff8ae')}
   if(isHole){
    g.beginPath();g.arc(p[0],p[1],r*.87,0,2*Math.PI);g.strokeStyle='#fff6ee';g.lineWidth=3.3;g.stroke();g.strokeStyle='#a54147';g.lineWidth=1.7;g.stroke();g.restore();continue
   }
   if(type==='electron'&&GateLens.index===4&&!tracked)g.globalAlpha=.42;
   dot(p,r+.9,isGate?'#9a552a':'#e3faf1');
   dot(p,r,isGate?'#ffdaa2':tracked?'#028e88':'#086679');
   const ink=isHole?'#a03e39':isGate?'#824217':'#fff',s=r*.52;
   line([p[0]-s,p[1]],[p[0]+s,p[1]],ink,1.35);
   if(isHole||isGate)line([p[0],p[1]-s],[p[0],p[1]+s],ink,1.35);
   g.restore()
  }
  if(!assemblyDrawn)drawGateAssembly()
 }
 function draw3(){
  scale=Math.min(W*.091,H*.166)*camera.zoom;
  const gateLift=state.lifted?.88:0,oxideLift=state.lifted?.22:0;
  for(let i=-18;i<=18;i++){line(project([i,-1.52,-18]),project([i,-1.52,18]),'#ced8cc',.55);line(project([-18,-1.52,i]),project([18,-1.52,i]),'#ced8cc',.55)}
  const conducting=GateLens.progress>=.98;
  const key=[W,H,camera.yaw,camera.pitch,camera.px,camera.py,scale,gateLift].join('/');
  if(key!==cachedKey){
   mapped=slabs.map(f=>{
    const lift=f.layer==='gate'?gateLift:f.layer==='oxide'?oxideLift:0;
    return {...f,level:f.level+lift,p:f.v.map(([x,y,z])=>project([x,y+lift,z]))}
   }).filter(f=>{const [a,b,c]=f.p;return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0}).sort((a,b)=>a.level-b.level||a.p.reduce((s,p)=>s+p[2],0)-b.p.reduce((s,p)=>s+p[2],0));
   cachedKey=key
  }
  function drawFace(f){
   const heat=f.id==='resistor'&&state.flow==='power'&&GateLens.drift>.05;
   const remote=!f.layer&&['resistor','supply','ground','metal','oxide'].includes(f.id);
   const dim=remote&&(GateLens.index===3||GateLens.index===4&&GateLens.driftTravel<6);
   const pullUp=f.id==='resistor'&&GateLens.index===6;
   poly(f.p,shade(dim?'#c9cebf':pullUp?'#f3ab49':heat?'#ff743e':f.color,f.light*(f.id===state.selected?1.12:1)),pullUp?'#a3641c':f.id===state.selected?'#4e5e48':'#29392e32');hits.push({id:f.id,p:f.p})
  }
  for(const f of mapped)if(!f.layer)drawFace(f);
  if(conducting&&GateLens.driftTravel>=6&&GateLens.drift>.05&&state.high&&state.flow!=='power'){
   const col=state.flow==='electrons'?'#007b8c':'#a1441b';
   const pp=path.map(project);g.setLineDash([2,4]);for(let i=1;i<pp.length;i++)line(pp[i-1],pp[i],col,.9);g.setLineDash([]);
   particles(path,(state.flow==='electrons'?1:-1)*phase*1.1,.73,Math.max(2.5,scale*.054),col)
  }
  if(state.flow==='power'&&GateLens.drift>.05){
   for(let i=0;i<8;i++){let [x,z]=resistor[i+1],t=(phase*.55+i*.41)%1;let p=project([x,.3+t*.48,z]);dot(p,2.3,'rgba(199,70,26,'+(1-t)*.9+')')}
  }
  drawCarriers(gateLift,()=>{
   g.save();
   if(state.lifted){
    g.setLineDash([2,4]);
    for(const x of [-.74,.74])line(project([x,0,1.55]),project([x,.12+gateLift,1.55]),'#9b917f',1);
    g.setLineDash([])
   }
   for(const f of mapped)if(f.layer){
    g.globalAlpha=f.layer==='oxide'?.32:f.id==='gate'&&f.level<.40+gateLift?(state.lifted?.78:.38):1;
    drawFace(f)
   }
   g.restore()
  });
  if((GateLens.index===1||GateLens.index===5)&&!GateLens.cue){
   const returning=GateLens.index===5;
   const a=project([.14,.674+gateLift,returning?-1.57:-.57]),b=project([.14,.674+gateLift,returning?-.57:-1.57]);
   const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
   line(a,b,'#155f6fc4',2);
   poly([b,[b[0]-7*Math.cos(angle-.5),b[1]-7*Math.sin(angle-.5)],[b[0]-7*Math.cos(angle+.5),b[1]-7*Math.sin(angle+.5)]],'#155f6f')
  }
  for(const [id,label,pos,offset] of anchors){
   if(id!=='gate'&&id!=='drain'&&!phaseParts[GateLens.index].includes(id))continue;
   const lift=id==='gate'||id==='inputLead'?gateLift:id==='oxide'?oxideLift:id==='holes'?-.6*GateLens.holeDepth:0;
   let a=project([pos[0],pos[1]+lift,pos[2]]);if(a[0]<0||a[0]>W||a[1]<0||a[1]>H)continue;
   const spread=Math.min(W,850),center=W/2+camera.px;
   const sideOffset=id==='source'||id==='drain'?Math.sign(a[0]-center)*Math.abs(offset[0]):offset[0];
   const ax=center+sideOffset*spread,ay=H*.50+camera.py+offset[1]*H;
   const focused=GateLens.cue&&id===cues[GateLens.index][0];
   const settled=GateLens.index===0||((GateLens.index===4||GateLens.index===6)&&!GateLens.moving);
   const terminal=id==='gate'?'Gate · input '+(state.high?'5 V':'0 V'):id==='drain'?'Drain · output '+(settled?(state.high?'LOW · 0.05 V':'HIGH · 5 V'):'switching'):label;
   if(focused){
    g.beginPath();g.arc(a[0],a[1],9+3*Math.sin(phase*5),0,2*Math.PI);g.strokeStyle='#147b67';g.lineWidth=2;g.stroke()
   }
   pill(ax,ay,focused?cues[GateLens.index][1]:terminal,id,a,focused)
  }
 }
 function drawCircuit(){
  const unit=Math.min(W/595,H/336),ox=W/2-295*unit,oy=H/2-159*unit;
  const at=(x,y)=>[ox+unit*x,oy+unit*y],wire=(a,b)=>line(at(...a),at(...b),'#344e40',2.6*unit);
  const route=[[330,56],[330,72],[318,78],[342,86],[318,94],[342,102],[318,110],[330,117],[330,145],[330,173],[304,173],[304,215],[330,215],[330,256]];
  route.slice(1).forEach((p,i)=>{if(i!==10||state.high)wire(route[i],p)});
  wire([330,145],[440,145]);wire([143,194],[288,194]);wire([288,170],[288,218]);
  for(let i=0;i<3;i++)wire([330-15+i*5,256+i*5],[330+15-i*5,256+i*5]);
  wire([316,56],[344,56]);dot(at(330,145),4*unit,'#29583c');
  const label=(x,y,txt)=>{g.fillStyle='#344d3e';g.font='600 '+Math.max(12,14*unit)+'px "Segoe UI"';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,...at(x,y))};
  label(330,41,'Supply · 5 V');label(330,283,'Ground · 0 V');
  pill(...at(432,94),'Pull-up resistor','resistor',at(341,93));pill(...at(104,194),state.high?'Gate · 5 V':'Gate · 0 V','gate',at(147,194));
  pill(...at(472,145),state.high?'Output · Low':'Output · High','drain',at(440,145));pill(...at(423,215),state.high?'Channel · On':'Channel · Off','channel',at(304,204));
  if(state.high&&state.flow!=='power'){const pts=route.map(p=>at(...p));particles(pts,(state.flow==='electrons'?-1:1)*phase*42*unit,27*unit,Math.max(2.2,3*unit),state.flow==='electrons'?'#007b8c':'#a1441b')}
  if(state.high&&state.flow==='power'){for(let i=0;i<4;i++){const t=(phase*.55+i/4)%1;dot(at(317-t*12,91-t*20),2.8,'rgba(207,72,30,'+(1-t)+')')}label(214,94,'Resistor warms')}
 }
 function frame(now){schedule=0;const elapsed=Math.min(.08,(now-last)/1000);last=now;if(!state.paused){phase+=elapsed;GateLens.advance(elapsed)}
  if(state.view!=='circuit')phase=GateLens.track().position;
  const rect=surface.getBoundingClientRect();W=rect.width;H=rect.height;if(!W||!H)return;
  const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(W*dpr),h=Math.round(H*dpr);if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h}
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);hits.length=0;
  if(state.view==='lens')GateLens.draw(g,W,H,phase,hits,state.high);else if(state.view==='3d')draw3();else drawCircuit();dirty=false;
  const stage=GateLens.index+'/'+GateLens.moving;if(previousStage!==stage){previousStage=stage;onStage()}
  if(state.view!=='circuit')onTimeline();
  if((state.view!=='circuit'||state.high||GateLens.moving||GateLens.autoPlaying)&&!state.paused&&!document.hidden)invalidate()
 }
 function invalidate(){dirty=true;if(!schedule)schedule=requestAnimationFrame(frame)}
 function reset(){Object.assign(camera,def);invalidate()}
 function zoom(f){camera.zoom=Math.max(.55,Math.min(2.7,camera.zoom*f));invalidate()}
 function rotate(dx,dy){camera.yaw+=dx*.009;camera.pitch=Math.max(.09,Math.min(1.38,camera.pitch+dy*.007));invalidate()}
 function move(dx,dy){camera.px=Math.max(-W*.43,Math.min(W*.43,camera.px+dx));camera.py=Math.max(-H*.38,Math.min(H*.38,camera.py+dy));invalidate()}
 function hit(x,y){for(let i=hits.length-1;i>=0;i--){let h=hits[i];if(h.rect){const [a,b,w,k]=h.rect;if(x>=a&&x<=a+w&&y>=b&&y<=b+k)return h.id}else{const path=new Path2D();h.p.forEach((p,j)=>j?path.lineTo(...p.slice(0,2)):path.moveTo(...p.slice(0,2)));path.closePath();g.save();g.resetTransform();let inside=g.isPointInPath(path,x,y);g.restore();if(inside)return h.id}}return ''}
 surface.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==1&&e.button!==2)return;surface.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);drag={x:e.clientX,y:e.clientY,dist:0,pan:pan||e.shiftKey||e.button!==0};if(pointers.size===2){let [a,b]=pointers.values();pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);drag.dist=10}});
 surface.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!drag)return;const prev=pointers.get(e.pointerId),dx=e.clientX-prev[0],dy=e.clientY-prev[1];pointers.set(e.pointerId,[e.clientX,e.clientY]);drag.dist+=Math.hypot(dx,dy);if(state.view!=='3d')return;if(pointers.size===2){let [a,b]=pointers.values();let next=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch>0&&next>0)zoom(next/pinch);pinch=next;move(dx/2,dy/2)}else if(drag.pan)move(dx,dy);else rotate(dx,dy)});
 function end(e){if(!pointers.has(e.pointerId))return;if(drag&&drag.dist<5&&e.type==='pointerup'){let r=surface.getBoundingClientRect();choose(hit(e.clientX-r.left,e.clientY-r.top))}pointers.delete(e.pointerId);pinch=null;if(!pointers.size)drag=null}
 surface.onpointerup=end;surface.onpointercancel=end;surface.oncontextmenu=e=>e.preventDefault();
 surface.addEventListener('wheel',e=>{if(state.view==='3d'){e.preventDefault();zoom(Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.002))}},{passive:false});
 surface.onkeydown=e=>{if(state.view!=='3d')return;const arrows={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  if(arrows[e.key]){(e.shiftKey?move:rotate)(...arrows[e.key])}else if(['+','='].includes(e.key))zoom(1.13);else if(e.key==='-')zoom(1/1.13);else if(e.key==='Home')reset();else return;e.preventDefault()};
 new ResizeObserver(invalidate).observe(surface);document.addEventListener('visibilitychange',invalidate);
 return {set:s=>{state=s;invalidate()},onStage:f=>onStage=f,onTimeline:f=>onTimeline=f,onPick:f=>choose=f,reset,zoom,setPan:p=>{pan=p},context:()=>({rotationDegrees:Math.round(camera.yaw*180/Math.PI),elevationDegrees:Math.round(camera.pitch*180/Math.PI),zoom:Number(camera.zoom.toFixed(2)),panPixels:[Math.round(camera.px),Math.round(camera.py)]})}
})();

