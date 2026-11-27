"use strict";
const ComponentsModel = (() => {
  const C={body:"#e0c871",diff:"#8d8ce8",tap:"#6567ce",metal:"#84a8ed",via:"#88cd89",oxide:"#dbe6e4"};
  const mix=(a,b,t)=>a+(b-a)*t;
  function blendColor(a,b,t){
    return "#"+[1,3,5].map(i=>Math.round(mix(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),t)).toString(16).padStart(2,"0")).join("");
  }
  function ramp(t,a,b) {const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);}
  const titles=["Board assembly","A patch of the silicon die","A battery, resistor and switch","The starter’s body connection"];
  function viewName(scene,t){
    if(scene===0)return t===1?"Top view":"3D model";
    if(scene===2)return t<.12?"Resistor detail":"3D circuit";
    if(scene===1){
      if(t>.8)return "Bent strip example";
      if(t<=.112)return "Layout · top view";
      return t<.32?"Factory example":"Cross-section";
    }
    if(t<=.10)return "Top view";
    return t<.23?"Silicon detail":"Cross-section";
  }
  const lerpPoint=(a,b,t)=>a.map((n,i)=>mix(n,b[i],t));
  function line(g,points,color,width) {
    g.strokeStyle=color;g.lineWidth=width;g.lineJoin="round";g.lineCap="round";g.beginPath();
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke();
  }
  function boardPrint(v) {
    return v.texture("pcb",1140,660,g=>{
      g.scale(150,150);g.translate(3.8,2.2);
      // Copper routing under the solder mask, with staggered fan-outs from the IC.
      for (const side of [-1,1])for(let i=0;i<11;i++) {
        const z=(i-5)*.152, edge=side*(1.52+.035*(i%4)), end=side*(2.2+(i%4)*.22);
        const way=[[side*1.20,z],[edge,z],[end,z+side*.35],[side*3.25,z+side*.35]];
        line(g,way,"#467d58",.035);line(g,way,"#6d986c",.010);
        for(const [x,y] of [way[2],way[3]]){g.fillStyle="#c7b773";g.beginPath();g.arc(x,y,.045,0,6.29);g.fill();g.fillStyle="#365b40";g.beginPath();g.arc(x,y,.021,0,6.29);g.fill();}
      }
      for(let i=0;i<11;i++)for(const side of [-1,1]){
        const x=(i-5)*.15,offset=(i-5)*.12;
        line(g,[[x,side*.87],[x,side*1.13],[x+offset,side*(1.36+Math.abs(offset)*.24)],[x+offset,side*1.77]],"#648b65",.025);
      }
      g.lineWidth=.013;g.strokeStyle="#d8e0c5";
      g.strokeRect(-1.33,-1.20,2.66,2.40);
      for(const [x,z] of [[-3.43,-1.83],[3.43,-1.83],[-3.43,1.83],[3.43,1.83]]){
        g.fillStyle="#bcab6a";g.beginPath();g.arc(x,z,.183,0,7);g.fill();
        g.fillStyle="#e4d4a2";g.beginPath();g.arc(x,z,.14,0,7);g.fill();
        g.fillStyle="#19392d";g.beginPath();g.arc(x,z,.112,0,7);g.fill();
      }
      g.fillStyle="#e1e9d4";g.font="bold .19px Arial";g.fillText("SILICON LAB",-2.86,1.82);
      g.font=".095px monospace";
      for(const [s,x,z] of [["U1",-1.34,1.35],["J1",-2.84,-1.84],["J2",-3.40,-.68],["R1",2.57,.50],["C3",1.92,1.24],["POWER",1.90,-1.21],["GND",1.14,1.93],["REV A",2.76,1.82]]) g.fillText(s,x,z);
      for(let i=0;i<8;i++){g.fillStyle="#d0b978";g.fillRect(-.67+i*.19,1.83,.102,.28);}
      line(g,[[-3.13,1.47],[-1.52,1.47],[-1.27,1.71],[-.89,1.71]],"#d9e4c7",.014);
    });
  }
  function packagePrint(v) {
    return v.texture("package",410,350,(g,w,h)=>{
      g.fillStyle="#c7d3bf";g.font="bold 47px Arial";g.fillText("SL",52,139);
      g.fillStyle="#a6b5a4";g.font="21px monospace";g.fillText("SILICON LAB",55,180);
      g.font="16px monospace";g.fillText("U1   •   QFP",55,209);
      g.fillStyle="#57625b";g.beginPath();g.arc(36,h-39,12,0,7);g.fill();g.strokeStyle="#788176";g.stroke();
    });
  }
  function diePrint(v) {
    return v.texture("die",650,570,(g,w,h)=>{
      g.fillStyle="#748e82";g.fillRect(0,0,w,h);g.strokeStyle="#b5d2a3";g.lineWidth=2;
      for(let row=0;row<7;row++)for(let col=0;col<8;col++){
        const x=18+col*78,y=15+row*78;
        g.fillStyle=["#a7bc8c","#879caa","#91ada7","#b8ac8a"][(row*3+col*7)%4];g.fillRect(x,y,68,66);
        g.fillStyle="#79958e";g.fillRect(x+6,y+7,26,51);g.fillStyle="#c4bb93";g.fillRect(x+36,y+10,25,20);
        for(let k=0;k<5;k++)line(g,[[x+7,y+10+k*9],[x+23,y+10+k*9],[x+26,y+13+k*9]],"#c6c9a7",1.8);
      }
      g.strokeStyle="#d8c38b";g.lineWidth=3;for(let n=0;n<3;n++){g.strokeRect(4+n*3,4+n*3,w-8-n*6,h-8-n*6);}
    });
  }
  function passives(v) {
    // Two rows of soldered headers, the USB shell, and surface-mount components.
    for(const x0 of [-2.7,.52]){
      v.block(x0,x0+2.15,-1.99,-1.56,.11,.32,"#333e37",.06);
      for(let i=0;i<7;i++){
        const x=x0+.14+i*.31;
        v.block(x-.067,x+.067,-1.855,-1.72,.31,.65,"#d9bd77",.012);
      }
    }
    v.block(-3.91,-2.98,-.48,.53,.11,.54,"#bfcac3",.07);
    v.block(-3.926,-3.908,-.395,.444,.17,.46,"#263c35",.018);
    v.block(-3.94,-3.91,-.31,.36,.235,.285,"#b8b4a1");
    for(const x of [1.78,2.27,2.74]) for(const z of [-.66,-.21,.23,.78]){
      v.block(x-.17,x+.17,z-.082,z+.082,.109,.172,"#c7c9b5",.025);
      v.block(x-.097,x+.097,z-.092,z+.092,.154,.234,z<0?"#b79e68":"#566055",.015);
    }
    for(let i=0;i<4;i++){
      const z=-.87+i*.48;v.block(-2.72,-2.34,z-.085,z+.085,.109,.16,"#c8c9ac");
      v.block(-2.65,-2.41,z-.09,z+.09,.15,.235,"#c8b187",.02);
    }
    v.block(-2.48,-1.56,.99,1.37,.11,.22,"#8a958c",.06);v.block(-2.43,-1.61,1.02,1.34,.21,.32,"#ccd2bd",.08);
    for(let i=0;i<3;i++){const x=2.04+i*.37;v.block(x-.11,x+.11,-1.10,-.93,.115,.22,i===0?"#c3e981":"#d5ba7e",.03);}
  }
  function findSilicon(v,t) {
    const approach=ramp(t,0,.37),intoDie=ramp(t,.47,.78),patch=ramp(t,.72,1),lift=ramp(t,.20,.59);
    const span=10.0-5.65*approach-2.70*intoDie-1.02*patch;
    v.start({yaw:.46*(1-patch),pitch:.66+.19*intoDie+.721*patch,width:span,height:span*(.55+.28*patch),center:[.06*patch,.19+.22*approach+.05*intoDie,-.015]});
    v.shadow(.18,.24,9.7,7,-.26);v.block(-3.8,3.8,-2.2,2.2,-.08,.085,"#b39463",.14);
    v.block(-3.8,3.8,-2.2,2.2,.057,.11,"#386547",.14);
    v.print(-3.8,3.8,-2.2,2.2,.113,boardPrint(v));
    if(t<.78)passives(v);
    // Gull-wing leads turn down from the package shoulder onto the board pads.
    for(const side of [-1,1])for(let i=-5;i<=5;i++){
      const p=i*.15;
      for(const swap of [false,true]){
        const pin=(lo,hi,w,y0,y1,mat)=>{
          const a=side>0?lo:-hi,b=side>0?hi:-lo;
          if(swap)v.block(p-w,p+w,a,b,y0,y1,mat);else v.block(a,b,p-w,p+w,y0,y1,mat);
        };
        pin(1.08,1.33,.05,.115,.142,"#b7ae85");pin(.96,1.15,.039,.24,.292,"#c4cec8");pin(1.11,1.175,.04,.14,.28,"#b7c0b7");pin(1.16,1.29,.04,.141,.185,"#d9ded1");
      }
    }
    v.block(-1.04,1.04,-1.04,1.04,.162,.324,"#38403a",.105);
    v.block(-.95,.95,-.95,.95,.323,.36,"#928159",.07);
    v.block(-.64,.64,-.59,.59,.358,.397,"#4e5453",.035);
    v.block(-.51,.51,-.45,.45,.397,.461,"#919e95",.012);
    v.print(-.50,.50,-.44,.44,.463,diePrint(v));
    if(t>.13&&t<.90){
      for(const side of [-1,1])for(let i=-3;i<=3;i++)for(const swap of [false,true]){
        const pos=(d,y,s)=>swap?[s,y,d*side]:[d*side,y,s];
        const a=pos(.455,.47,i*.10),b=pos(.63,.55,i*.115),c=pos(.85,.365,i*.128);
        v.rod(a,b,.008,"#e5cb7d",4);v.rod(b,c,.008,"#e5cb7d",4);
      }
    }
    if(lift<1){
      const y=lift*2.25,z=-lift*1.3;
      v.block(-1.014,1.014,z-1.014,z+1.014,.32+y,.53+y,"#313c36",.105);
      v.block(-.971,.971,z-.971,z+.971,.526+y,.554+y,"#414b44",.10);
      v.print(-.96,.96,z-.96,z+.96,.555+y,packagePrint(v));
    }
    if(t<.24){v.label([.50,.557,-.36],"Chip package\nProtects the chip",1,-43);v.label([-2.45,.113,1.12],"Circuit board\nConnects the parts",-1,30);}
    else if(t<.53){v.label([-.66,.54+2.25*lift,-1.3*lift],"Package lid",-1,-24);v.label([.28,.465,.10],"Silicon die\nThe chip inside",1,30);}
    else if(t<.84)v.label([.32,.465,.12],"Silicon die\nCircuits form at the surface",1,-25);
    if(patch>.12){
      const b=.125,y=.47;
      const rect=[[-b,y,-b],[b,y,-b],[b,y,b],[-b,y,b],[-b,y,-b]];
      for(let i=0;i<4;i++)v.rod(rect[i],rect[i+1],.004,"#fcf9cd",5);
      v.label([b,.475,-b],"SiliWiz canvas\nThis patch seen from above",1,-26);
    }
  }
  function cutLine(v,x0,x1,y,z) {
    for(let x=x0;x<x1;x+=.29)v.rod([x,y,z],[Math.min(x+.16,x1),y,z],.018,"#324c46",5);
  }
  function drawOutline(v,points,progress,color,radius) {
    for(let i=0;i<points.length-1;i++){
      const part=Math.max(0,Math.min(1,progress*(points.length-1)-i));
      if(part>0)v.rod(points[i],lerpPoint(points[i],points[i+1],part),radius,color);
    }
  }
  function traceGuide(v,route,position){
    const whole=Math.floor(position);
    const points=route.slice(0,whole+1);
    if(position>whole)points.push(lerpPoint(route[whole],route[whole+1],position-whole));
    if(points.length>1)v.dottedGuide(points);
    return points[points.length-1];
  }
  function diffusionPattern(v,t,plan,guidesVisible){
    const tilt=ramp(t,.45,.80);
    v.start({yaw:.14*tilt,pitch:1.5-.60*tilt,width:7.2,height:4.2,center:[0,-.18,0]});
    v.shadow(.12,.14,6.5,4.1,-.69);
    v.block(-2.65,2.65,-1.24,1.24,-.60,-.18,C.body);
    // The upper slab is tiled so the bent strip replaces silicon at the surface.
    const xs=[-2.65,-1.63,-1.19,1.19,1.63,2.65],zs=[-1.24,-.78,-.34,.80,1.24];
    const drawn=ramp(t,0,.38)*3,doped=plan?0:ramp(t,.49,.65);
    const mask=.12*ramp(t,.38,.46)*(1-ramp(t,.65,.72));
    for(let ix=0;ix<xs.length-1;ix++)for(let iz=0;iz<zs.length-1;iz++){
      const leg=iz===2&&ix===1?0:iz===1&&ix>=1&&ix<=3?1:iz===2&&ix===3?2:-1;
      const color=leg<0?C.body:blendColor(C.body,C.diff,doped);
      v.block(xs[ix],xs[ix+1],zs[iz],zs[iz+1],-.18,0,color);
      if(leg<0&&mask>0)v.block(xs[ix],xs[ix+1],zs[iz],zs[iz+1],0,mask,"#a0b1af");
    }
    const rectangles=[[-1.63,-1.19,-.34,.80],[-1.63,1.63,-.78,-.34],[1.19,1.63,-.34,.80]];
    for(const [i,[left,right,back,front]] of rectangles.entries()){
      const fraction=Math.min(1,Math.max(0,drawn-i));
      if(!fraction||doped===1)continue;
      const points=[[left,.012,front],[left,.012,back],[right,.012,back],[right,.012,front],[left,.012,front]];
      drawOutline(v,points,fraction,"#6966b8",.027);
    }
    if(plan){
      const footprint=[[-1.63,.80],[-1.63,-.78],[1.63,-.78],[1.63,.80],[1.19,.80],[1.19,-.34],[-1.19,-.34],[-1.19,.80]];
      v.layoutArea(footprint.map(([x,z])=>[x,.012,z]));
      v.label([0,.02,-.56],"n diffusion drawing\nPlanned path",1,-35,"#625fa5");
      v.label([-1.65,-.30,.99],"p substrate\nOriginal silicon",-1,25);
      return;
    }
    if(t>.46&&t<.66){
      const targets=[[-1.41,.55],[-1.41,0],[-1.41,-.56],[-.70,-.56],[0,-.56],[.70,-.56],[1.41,-.56],[1.41,0],[1.41,.55]];
      for(const [i,[x,z]] of targets.entries()){
        const y=mix(.79,-.11,ramp(t,.46+(i%3)*.016,.61+(i%3)*.016));
        v.cylinder(x,z,.055,y,y+.064,"#ffdf71");
      }
    }
    const ends=ramp(t,.68,.78);
    if(ends>0)for(const x of [-1.41,1.41])v.block(x-.20,x+.20,.47,.76,0,.095*ends,"#acb9ba",.025);
    if(t<=.44){
      v.label([-.94,.02,-.56],"n diffusion layout\nJoin the rectangle edges",1,-37,"#625fa5");
      v.label([-1.45,.01,.5],"First leg",-1,26);
    }else if(t<=.72){
      v.label([.20,.02,-.56],"One patterned opening\nDope the whole route",1,-33,"#625fa5");
    }else{
      const route=[[-1.41,.115,.62],[-1.41,.035,-.56],[1.41,.035,-.56],[1.41,.115,.62]];
      const along=ramp(t,.78,1);
      if(guidesVisible&&t>=.78)v.marker(traceGuide(v,route,along*3),"#987126","",true);
      v.label(route[0],"Contact A",-1,24);v.label(route[3],"Contact B",1,24);
      v.label([0,.015,-.58],"n diffusion\nThe doped strip itself",1,-33,"#625fa5");
    }
  }
  function diffusion(v,progress,plan,guidesVisible) {
    if(progress>.8){diffusionPattern(v,(progress-.8)*5,plan,guidesVisible);return;}
    const t=progress*1.25;
    const halfLength=1.24,halfWidth=.37;
    const tilt=.60*ramp(t,.14,.25)+.40*ramp(t,.32,.45);
    const maskView=ramp(t,.19,.255)*(1-ramp(t,.32,.375));
    const cut=ramp(t,.34,.44),front=mix(1.52,0,cut),end=Math.min(halfWidth,front);
    const magnify=ramp(t,.82,.90);
    v.start({yaw:.17*tilt,pitch:mix(Math.PI/2-1.20*tilt,.30,maskView),width:mix(7.7,6.4,magnify),height:mix(4.3,3.2,magnify),center:[0,-.18*tilt+.60*maskView,-.12]});
    v.shadow(.2,0,7.3,4.6,-1.04);
    v.block(-2.69,2.69,-1.52,front,-.92,-.32,C.body);
    v.block(-2.69,-halfLength,-1.52,front,-.32,0,C.body);
    v.block(halfLength,2.69,-1.52,front,-.32,0,C.body);
    v.block(-halfLength,halfLength,-1.52,-halfWidth,-.32,0,C.body);
    if(front>halfWidth)v.block(-halfLength,halfLength,halfWidth,front,-.32,0,C.body);
    const doped=ramp(t,.53,.64);
    v.block(-halfLength,halfLength,-halfWidth,end,-.32,0,blendColor(C.body,C.diff,doped));
    if(t<.18){
      const boundary=mix(-halfWidth,halfWidth,ramp(t,.14,.18));
      v.layoutArea([[-halfLength,.004,boundary],[halfLength,.004,boundary],[halfLength,.004,halfWidth],[-halfLength,.004,halfWidth]]);
    }
    if(t<=.17||t>=.66){
      const outline=[[-halfLength,.016,-halfWidth],[halfLength,.016,-halfWidth],[halfLength,.016,end],[-halfLength,.016,end],[-halfLength,.016,-halfWidth]];
      drawOutline(v,outline,ramp(t,0,.14),t<=.17?"#68609b":"#ffedb1",.025);
    }
    const thickness=.16*ramp(t,.18,.22)*(1-ramp(t,.64,.68));
    if(thickness>.001){
      const protectedAreas=[[-2.69,-halfLength,-1.52,1.52],[halfLength,2.69,-1.52,1.52],
        [-halfLength,halfLength,-1.52,-halfWidth],[-halfLength,halfLength,halfWidth,1.52]];
      for(const [x0,x1,z0,z1] of protectedAreas)if(z0<front)v.block(x0,x1,z0,Math.min(z1,front),.004,.004+thickness,"#a0b1af");
      const remaining=1-ramp(t,.34,.45);
      if(remaining>0)v.block(-halfLength,halfLength,-halfWidth,end,.004,.004+thickness*remaining,
        blendColor("#a0b1af","#ffea9f",ramp(t,.27,.313)));
    }
    // Project light onto the coating; a separate later beat introduces dopant atoms.
    const maskHeight=1.12;
    const maskOffset=5.8*(1-ramp(t,.22,.258)+ramp(t,.32,.355));
    if(t>.22&&t<.355){
      const plate=[[-2.52,-halfLength,-1.27,1.27],[halfLength,2.52,-1.27,1.27],
        [-halfLength,halfLength,-1.27,-halfWidth],[-halfLength,halfLength,halfWidth,1.27]];
      for(const [x0,x1,z0,z1] of plate)v.block(x0+maskOffset,x1+maskOffset,z0,z1,maskHeight,maskHeight+.075,"#4c605c");
    }
    const exposure=ramp(t,.265,.299)*(1-ramp(t,.32,.33));
    if(exposure>0){
      for(const x of [-1.88,-.96,0,.96,1.88]){
        const through=Math.abs(x)<halfLength,tip=mix(1.95,through?.17:maskHeight+.08,exposure);
        v.rod([x,1.95,0],[x,tip,0],.027,"#f6c64f");
        v.rod([x-.075,tip+.11,0],[x,tip,0],.022,"#e9b43f");
        v.rod([x+.075,tip+.11,0],[x,tip,0],.022,"#e9b43f");
      }
    }
    for(let i=0;i<9;i++){
      const start=.465+i*.009,arrive=start+.085;
      if(t<start||t>.65)continue;
      const x=-.91+(i%5)*.44,z=i%2===0?0:-.19;
      const y=mix(1.1,-.15,ramp(t,start,arrive));
      v.cylinder(x,z,.066,y,y+.078,"#ffdf71");
      if(t<arrive)v.rod([x,y+.06,z],[x,y+.18,z],.012,"#d7aa4b");
    }
    if(t>.32&&t<=.44)cutLine(v,-2.72,mix(-2.72,2.72,ramp(t,.32,.36)),thickness+.021,0);
    if(t>=.44&&t<=.65)cutLine(v,-2.61,2.61,.002,.016);
    for(const x of [-halfLength,halfLength]){
      if(t>=.10&&(t<=.17||t>=.68))v.cylinder(x,0,.053,.032,.056,"#fff9e9");
      if(t>=.65&&front<halfWidth)v.rod([x,.012,front+.012],[x,-.32,front+.012],.025,"#fff3c9");
    }
    const atoms=ramp(t,.82,.90);
    if(atoms>0){
      // A planar bond diagram on the cut face counts the donor's four neighbors.
      const sites=[[0,-.16],[-.42,-.055],[.42,-.055],[-.42,-.269],[.42,-.269]];
      for(const [x,y] of sites.slice(1))v.rod([0,-.16,.017],[x,y,.017],.014*atoms,"#dae2eb");
      for(const [i,[x,y]] of sites.entries()){
        const r=.052*atoms;
        v.face(Array.from({length:16},(_,j)=>[x+r*Math.cos(j*Math.PI/8),y+r*Math.sin(j*Math.PI/8),front+.035]),i===0?"#ffdf71":"#d2d6dc");
      }
    }
    if(t<=.14){
      v.label([.84,.02,-.1],"n diffusion drawing\nScreen highlight",1,-33,"#625fa5");
      v.label([-1.55,.01,.64],"p substrate\nThe block of silicon",-1,26);
    }else if(t<=.32){
      v.label([-1.63,.004+thickness,.7],"Photoresist\nLight-sensitive film",-1,27);
      if(t>=.25){
        v.label([-1.88+maskOffset,maskHeight+.08,-.10],"Dark photomask\nBlocks light",-1,-30);
        v.label([.68+maskOffset,maskHeight,-halfWidth],"Clear rectangle\nLight passes here",1,-28,"#936719");
      }
    }else if(t<=.46){
      v.label([.68,.006,0],"Window floor\nOriginal silicon surface",1,-30);
      v.label([-1.54,.004+thickness,Math.min(.50,front)],"Unexposed coating\nStays to protect silicon",-1,24);
    }else if(t<=.64){
      v.label([.42,.012,-.05],t<.62?"Arsenic enters here\nAdds mobile electrons":"n diffusion\nSilicon with added arsenic",1,-40,"#69649d");
      v.label([-1.63,-.11,front+.008],"Protected silicon\nKeeps its original doping",-1,22);
    }else if(t<=.90){
      v.label([.65,front<halfWidth?-.14:.02,Math.min(front,.12)+.015],"n diffusion\nSilicon with added arsenic",1,-39,"#6465ac");
      v.label([-1.44,-.55,front+.012],"p substrate\nContinues below the strip",-1,26);
    }else{
      const u=ramp(t,.90,.99),donor=[0,-.16,front+.038];
      const electron=[donor[0]-.88*u,donor[1]-.05*Math.sin(Math.PI*u),front+.075];
      v.marker(electron,"#007783","−");
      v.label(donor,"Arsenic atom\nFour shared bonds",1,-43,"#946a17",4);
      if(u>.25)v.label(electron,"Fifth outer electron\nFree to carry charge",-1,-27,"#007783",6);
      v.label([.42,-.269,front+.036],"Neighboring silicon",1,29,"#57745a",4);
    }
  }
  const loop=[[ -2.36,.22,-.63],[-2.36,.22,-1.05],[-1.43,.22,-1.05],[.44,.22,-1.05],[1.91,.22,-1.05],[1.91,.22,-.30],[1.91,.22,.72],[1.91,.22,1.14],[-2.36,.22,1.14],[-2.36,.22,.63]];
  function alongLoop(distance) {
    const seg=loop.slice(1).map((p,i)=>Math.hypot(...p.map((x,j)=>x-loop[i][j]))),total=seg.reduce((a,b)=>a+b);
    let d=((distance%1)+1)%1*total;
    for(let i=0;i<seg.length;i++){if(d<seg[i])return lerpPoint(loop[i],loop[i+1],d/seg[i]);d-=seg[i];}
    return loop.at(-1);
  }
  const isClosed=t=>t>=.53;
  const resistance=wide=>wide?5000:10000;
  const currentMA=(t,wide)=>isClosed(t)?5000/resistance(wide):0;
  function circuit(v,t,wide,motion) {
    const closure=ramp(t,.34,.53),closed=isClosed(t),w=wide?.56:.28;
    const zoomOut=ramp(t,0,.17);
    v.start({yaw:mix(.14,.03,zoomOut),pitch:mix(.56,1.05,zoomOut)-.26*ramp(t,.2,1),
      width:mix(4.7,8.35,zoomOut),height:mix(2.65,4.7,zoomOut),center:[mix(-.50,-.12,zoomOut),.13,mix(-1.05,.02,zoomOut)],cy:.53});
    v.shadow(.16,.23,7.8,4.7,-.26);v.block(-3.28,3.12,-1.72,1.70,-.15,.02,"#c7d4be",.12);
    v.block(-3.28,3.12,-1.72,1.70,.018,.10,"#e0e6d4",.12);
    for(let i=0;i<loop.length-1;i++){
      if(i===2||i===5)continue;
      const from=i===3?[.89,.22,-1.05]:loop[i],to=i===1?[-1.88,.22,-1.05]:loop[i+1];
      v.rod(from,to,.065,"#8b9b89",8);
    }
    // A cut edge shows the same shallow diffusion embedded in the substrate.
    const back=-1.77,near=-.46,stripEdge=-1.05+w;
    v.block(-1.75,.76,back,near,.102,.20,C.body);
    v.block(-1.75,-1.43,back,near,.20,.32,C.body);
    v.block(.44,.76,back,near,.20,.32,C.body);
    v.block(-1.43,.44,back,-1.05-w,.20,.32,C.body);
    v.block(-1.43,.44,stripEdge,near,.20,.32,C.body);
    v.block(-1.43,.44,-1.05-w,stripEdge,.20,.32,C.diff);
    for(const [edge,inward] of [[-1.43,1],[.44,-1]]){
      const inner=edge+inward*.12;
      v.block(Math.min(edge,inner),Math.max(edge,inner),-1.05-w,stripEdge,.32,.38,"#aab6b6",.015);
      const x=edge+inward*.06,outer=edge-inward*.45;
      v.rod([outer,.22,-1.05],[outer,.40,-1.05],.061,"#9daaaa");
      v.rod([outer,.40,-1.05],[x,.40,-1.05],.061,"#9daaaa");
    }
    v.block(-2.74,-1.98,-.68,.68,.10,.47,"#516858",.09);
    v.block(-2.70,-2.02,-.62,.62,.46,.50,"#6d816d",.05);
    const signs=v.texture("supply",120,190,g=>{
      g.textAlign="center";g.fillStyle="#f2f4d6";g.font="bold 46px Arial";g.fillText("+",60,57);g.font="bold 36px Arial";g.fillText("5 V",60,106);g.fillText("−",60,167);
    });v.print(-2.67,-2.05,-.60,.60,.503,signs);
    for(const z of [-.30,.72])v.cylinder(1.91,z,.15,.105,.236,"#ac9a65");
    const angle=(1-closure)*1.67;
    const lever=[1.91,.256+Math.sin(angle)*1.02,-.30+Math.cos(angle)*1.02];
    v.rod([1.91,.255,-.30],lever,.073,"#c99f59");v.cylinder(1.91,-.30,.095,.23,.32,"#d8bb7f");
    // A reference symbol branches from the return wire at ground potential.
    v.rod([-1.52,.14,1.14],[-1.52,.14,1.44],.024,"#5b705f");
    for(let i=0;i<3;i++)v.rod([-1.75+i*.055,.14,1.44+i*.068],[-1.29-i*.055,.14,1.44+i*.068],.020,"#5b705f");
    if(t<.12){
      v.label([-.50,.323,-1.05],"n diffusion\nThe resistor strip",1,-45,"#605c9f");
      v.label([-.73,.15,near+.007],"p substrate\nBody under the strip",-1,36);
      v.label([-1.43,.381,-1.03],"Metal end contact",-1,-38);
      return;
    }
    v.label([-2.38,.51,-.35],"VCC · battery +5 V",-1,-25);v.label([-1.52,.14,1.53],"0 V · battery minus",-1,17);
    const heating=t>.75&&t<=.87;
    let stripLabel="Silicon resistor";
    if(closed)stripLabel=wide?"Wide strip · 1 mA\nTwice the target":"Narrow strip · 0.5 mA\nMeets the target";
    if(heating)stripLabel="Energy released as heat\n"+(wide?"5 mW":"2.5 mW");
    v.label([-.58,.323,-1.05],stripLabel,1,-29,heating?"#9e6726":"#57745a");
    if(t>.17&&!closed){
      v.label(lever,"Tip at 5 V",1,-16);
      v.label([1.91,.24,.72],"Tip at 0 V",1,25);
      for(const [p,color] of [[lever,"#ad6b23"],[[1.91,.24,.72],"#39638b"]])v.marker(p,color);
    }else v.label(lever,closed?"Closed switch":"Open gap",1,closed?17:-17);
    if(closed){
      const electrons=t>.87;
      const count=wide?12:6;
      for(let i=0;i<count;i++){
        const u=i/count+(electrons?-1:1)*motion*.092,p=alongLoop(u);
        p[1]=.40;
        if(electrons){v.marker(p,"#007783","−",i===0);continue;}
        const q=alongLoop(u+.004),dx=q[0]-p[0],dz=q[2]-p[2],len=Math.hypot(dx,dz);
        if(len<.001||len>.20)continue;
        const x=dx/len,z=dz/len;
        v.face([[p[0]+x*.14,.40,p[2]+z*.14],[p[0]-x*.10-z*.09,.40,p[2]-z*.10+x*.09],[p[0]-x*.10+z*.09,.40,p[2]-z*.10-x*.09]],"#0e714b");
      }
      // Offset the direction arrows beside the wires so charge markers cannot cover them.
      for(const [x,z,d] of [[-.49,-.26,1],[.1,.76,-1]]){
        v.rod([x-.35*d,.14,z],[x+.14*d,.14,z],.030,"#247845");
        v.face([[x+.10*d,.15,z-.12],[x+.36*d,.15,z],[x+.10*d,.15,z+.12]],"#267846");
      }
      if(heating){
        // A schematic ripple marks energy transfer from the resistor.
        const spread=ramp(t,.75,.87);
        for(const x of [-.95,-.50,-.05]){
          const bottom=.37+spread*.15,top=bottom+.31*spread;
          v.rod([x,bottom,-1.13],[x+.07,top-.13*spread,-1.13],.018,"#ca853b");
          v.rod([x+.07,top-.13*spread,-1.13],[x,top,-1.13],.018,"#ca853b");
        }
      }
    }
  }
  // Crop around the starter's lower-right pad. The real preset rectangles are
  // 50, 49 and 52 drawing units wide for metal1, metal1 via and p tap.
  const tapPath=[[.13,.67],[-.52,.67],[-.52,.23],[-.52,-.17],[-.52,-.65]];
  function layoutHatch(v,key,fill) {
    return v.texture(key,192,96,(g,w,h)=>{
      g.fillStyle=fill;g.fillRect(0,0,w,h);
      for(let x=-h;x<w;x+=15)line(g,[[x,0],[x+h,h]],"#f6f5df",4);
    });
  }
  function starter(v,t,trace,guidesVisible) {
    // Begin with the finished layout, then replay the build at its lower-right pad.
    const focus=ramp(t,0,.16),tilt=ramp(t,.12,.31),cut=ramp(t,.19,.29);
    const left=mix(-13.26,-2.65,focus),right=1.46,backEdge=mix(-12.86,-1.55,focus);
    const front=mix(1.14,0,cut),showSupply=ramp(t,.77,.84);
    v.start({yaw:.17*tilt,pitch:Math.PI/2-1.21*tilt,width:mix(19,6.3,focus)+1.8*showSupply,height:mix(16.2,3.85,focus),
      center:[mix(-5.90,-.50,focus)+.73*showSupply,mix(.18,-.02,tilt),mix(-5.86,-.12,focus)]});
    v.shadow((left+right)/2+.12,(backEdge+front)/2+.10,right-left+2,front-backEdge+2,-1.02);
    v.block(left,right,backEdge,front,-.91,-.30,C.body);
    v.block(left,-.98,backEdge,front,-.30,0,C.body);v.block(1.10,right,backEdge,front,-.30,0,C.body);
    v.block(-.98,1.10,backEdge,-.70,-.30,0,C.body);
    if(front>1.02)v.block(-.98,1.10,1.02,front,-.30,0,C.body);
    const boron=ramp(t,.268,.325);
    v.block(-.98,1.10,-.70,Math.min(front,1.02),-.30,0,blendColor(C.body,C.tap,boron));
    const word=v.texture("vss",220,90,g=>{g.textAlign="center";g.fillStyle="#213d67";g.font="bold 62px monospace";g.fillText("vss",110,61);});
    if(t<.16){
      // A wipe removes the drawing ink to show the silicon at this location.
      const wipe=ramp(t,.10,.16),boundary=mix(backEdge,front,wipe);
      if(boundary<front)v.print(left,right,boundary,front,.004,layoutHatch(v,"substrate mask","#d8c66e"));
      if(boundary<1.02)v.print(-.98,1.10,Math.max(-.70,boundary),1.02,.008,layoutHatch(v,"tap mask",C.tap));
      if(boundary<.90)v.block(-1.02,.98,Math.max(-.86,boundary),.90,.010,.03,C.metal);
      if(!wipe)v.print(-.72,.66,-.63,-.15,.034,word);
    }
    // Replay the selective implant through a temporary patterned coating.
    const mask=.13*ramp(t,.16,.195)*(1-ramp(t,.31,.34));
    if(mask>0){
      v.block(left,-.98,backEdge,front,0,mask,"#a0b1af");v.block(1.10,right,backEdge,front,0,mask,"#a0b1af");
      v.block(-.98,1.10,backEdge,-.70,0,mask,"#a0b1af");
      if(front>1.02)v.block(-.98,1.10,1.02,front,0,mask,"#a0b1af");
      const centerFilm=mask*(1-ramp(t,.213,.239));
      if(centerFilm>0)v.block(-.98,1.10,-.70,Math.min(front,1.02),0,centerFilm,
        blendColor("#a0b1af","#ffea9f",ramp(t,.191,.207)));
      const exposure=ramp(t,.185,.20)*(1-ramp(t,.21,.22));
      if(exposure>0)for(const x of [-.68,0,.68]){
        const y=mix(.96,mask+.008,exposure);
        v.rod([x,1.10,.06],[x,y,.06],.023,"#f6c64f");
      }
      for(let i=0;i<7;i++){
        const start=.241+i*.006,drop=ramp(t,start,start+.043);
        if(t<start)continue;
        const x=-.72+i*.245,y=mix(1.03,-.16,drop);
        v.cylinder(x,-.012,.054,y,y+.064,"#d885ad");
        if(drop<1)v.rod([x,y+.05,-.012],[x,y+.17,-.012],.012,"#d39bb1");
      }
    }
    const ol=-1.02,or=.94,back=-.86,plugFront=Math.min(front,.86);
    const film=.46*ramp(t,.35,.48),remaining=1-ramp(t,.49,.65);
    if(film>0){
      v.block(left,ol,backEdge,front,0,film,C.oxide);v.block(or,right,backEdge,front,0,film,C.oxide);
      v.block(ol,or,backEdge,back,0,film,C.oxide);
      if(front>.86)v.block(ol,or,.86,front,0,film,C.oxide);
      if(remaining>0)v.block(ol,or,back,plugFront,0,film*remaining,C.oxide);
    }
    const plugHeight=.46*ramp(t,.67,.765);
    if(plugHeight>0)v.block(ol,or,back,plugFront,0,plugHeight,C.via);
    const metal=.21*ramp(t,.77,.85),metalTop=.46+metal;
    const tied=t>=.94;
    if(metal>0){
      v.block(-1.02,.98,-.86,Math.min(front,.90),.46,metalTop,C.metal);
      if(tied)v.print(-.72,.66,-.63,-.15,metalTop+.003,word);
    }
    // The supply lies outside the cropped stack. Its link belongs to the diagram overlay.
    const leadZ=-.12,leadY=.62,supplyX=2.94;
    if(showSupply>0&&guidesVisible){
      const outer=supplyX+1.45*(1-showSupply),tipX=mix(1.91,.94,ramp(t,.865,.94));
      const supplyPoint=[outer,leadY,leadZ];
      v.dottedGuide([supplyPoint,[tipX,leadY,leadZ]]);
      v.groundReference(supplyPoint);
      v.label(supplyPoint,"Supply 0 V\nOutside this slice",1,-44,"#916d35");
      if(t>=.84&&t<.925)v.label([(tipX+.98)/2,leadY,leadZ],"Gap to supply",1,34,"#916d35");
    }
    if(t<.16){
      v.label([.10,.035,0],"vss · 0 V wire",1,-26);
      v.label([mix(-9.4,-1.95,focus),.01,mix(-7.6,-.98,focus)],"p substrate\nThe chip’s silicon body",-1,-25);
    }else if(t<.20){
      v.label([.48,.01,-.4],"Tap site\nSelected by the drawing",1,-30,"#5558a7");
      v.label([-1.40,-.25,front],"p substrate\nLightly doped silicon",-1,28);
    }else if(t<=.24){
      v.label([.48,mask*(1-ramp(t,.213,.239)),0],"Tap window\nExpose this silicon",1,-34);
      v.label([-1.31,mask,0],"Coating shields the rest",-1,22);
    }else if(t<=.34){
      if(t<.315){
        v.label([.40,.25,.005],"Boron enters here\nThrough a patterned window",1,-34,"#986078");
        v.label([-1.31,mask,.0],"Protective coating",-1,21);
      }else{
        v.label([.48,.015,-.4],"p tap\nBoron-rich silicon",1,-30,"#5558a7");
        v.label([-1.40,-.25,front],"p substrate\nSame body under the tap",-1,28);
      }
    }else if(t<=.48){
      v.label([-.94,film,front],"Insulation\nBlocks charge here",-1,-31);
      v.label([.32,-.13,front+.01],"p tap\nNo path to vss yet",1,25,"#5558a7");
    }else if(t<=.66){
      v.label([-.50,film*remaining+.018,front+.01],"Contact opening\nExposes the tap",-1,-34);
      v.label([1.22,.25,front+.01],"Insulation stays here",1,24);
    }else if(t<=.77){
      v.label([-.50,plugHeight*.65,front+.015],"metal1 via\nSolid metal plug",-1,-33);
      v.label([.32,-.12,front+.016],"p tap\nTouches the plug",1,26,"#5558a7");
    }else{
      const labels=[
        [[.35,metalTop,-.04],tied?"metal1 · vss\nWire at 0 V":"metal1\nTouches the plug",-1,-47],
        [[-.48,.25,.008],"metal1 via\nSolid metal plug",-1,-22],
        [[.36,-.14,.008],"p tap\nContact into silicon",1,12],
        [[-.75,-.64,.008],t>=.995?"p substrate\nBody held at 0 V":!tied?"Floating body\nVoltage can drift":"Body settling toward 0 V",-1,33]
      ];
      const transferring=trace<0&&tied&&t<.995;
      for(const [i,args] of labels.entries()){
        if((transferring||!tied)&&(i===1||i===2))continue;
        if(trace<0||trace>=4||i===Math.max(0,Math.ceil(trace)-1))v.label(...args);
      }
      if(trace<0&&t>=.995&&guidesVisible){
        const path=tapPath.map(([x,y])=>[x,y+.012,.024]);
        traceGuide(v,path,ramp(t,.995,1)*4);
      }
      if(trace<0&&t<.995){
        const meet=[-.52,-.14,.04],u=ramp(t,.94,.995);
        const hole=lerpPoint([-.75,-.64,.04],meet,u);
        v.marker(hole,"#a46439","+");
        if(tied){
          const contact=[.94,leadY,leadZ],bend=[-.52,.68,.04];
          const electron=u<.39?lerpPoint([supplyX,leadY,leadZ],contact,u/.39):
            u<.71?lerpPoint(contact,bend,(u-.39)/.32):lerpPoint(bend,meet,(u-.71)/.29);
          v.marker(electron,"#007783","−",true);
          v.label(electron,"Electron from vss",-1,-31,"#007783",6);
          v.label(hole,"Excess positive charge",1,19,"#995b2d",6);
        }
      }
    }
    if(trace>=0){
      // Trace over the front face like an inspection probe. This marks connectivity.
      const route=tapPath.map(([x,y])=>[x,y+.012,.024]);
      v.marker(traceGuide(v,route,Math.min(4,trace)),"#9c7316","",true);
    }
  }
  function draw(view,index,t,wide,travel,trace,plan,guidesVisible=true) {
    if(index===0)findSilicon(view,t);
    if(index===1)diffusion(view,t,plan,guidesVisible);
    if(index===2)circuit(view,t,wide,travel);
    if(index===3)starter(view,t,trace,guidesVisible);
    view.render();
  }
  return {draw,titles,viewName,isClosed,currentMA,resistance,C};
})();
