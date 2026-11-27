"use strict";

// Orthographic coordinates follow the inverter model: Y is height, +Z faces the viewer.
// Each scene supplies solid faces, printed surfaces and model-space callout anchors.
class ComponentView {
  constructor(canvas, overlay, layoutCanvas) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.pen = overlay.getContext("2d");
    this.layoutCanvas = layoutCanvas;
    this.layoutPen = layoutCanvas.getContext("2d");
    this.textures = new Map();
    this.colors = new Map();
    this.gl = canvas.getContext("webgl", {alpha:true, antialias:true, premultipliedAlpha:false});
    if (this.gl) this.initGL();
    else this.flat = canvas.getContext("2d");
    this.reset();
  }
  reset() { this.turn = 0; this.tilt = 0; this.zoom = 1; }
  initGL() {
    const gl = this.gl;
    const program = gl.createProgram();
    const sources = [
      [gl.VERTEX_SHADER, 'attribute vec3 position; attribute vec4 color; attribute vec2 uv; varying vec4 tint; varying vec2 tex; void main(){gl_Position=vec4(position,1.); tint=color; tex=uv;}'],
      [gl.FRAGMENT_SHADER, 'precision mediump float; varying vec4 tint; varying vec2 tex; uniform sampler2D ink; uniform bool printed; void main(){vec4 c=tint;if(printed)c*=texture2D(ink,tex);if(c.a<0.01)discard;gl_FragColor=c;}']
    ];
    for (const [type,source] of sources) {
      const shader = gl.createShader(type); gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name,size,offset] of [["position",3,0],["color",4,12],["uv",2,28]]) {
      const loc = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,size,gl.FLOAT,false,36,offset);
    }
    this.printed = gl.getUniformLocation(program,"printed");
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,0);
  }
  texture(name,w,h,paint) {
    if (!this.textures.has(name)) {
      const bitmap = document.createElement("canvas"); bitmap.width=w; bitmap.height=h;
      paint(bitmap.getContext("2d"), w, h);
      const material = {bitmap};
      if (this.gl) {
        const gl=this.gl; material.gpu=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,material.gpu);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
        for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
        for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      }
      this.textures.set(name,material);
    }
    return this.textures.get(name);
  }
  start(camera) {
    this.faces=[]; this.labels=[]; this.markers=[];
    this.layouts=[]; this.guides=[]; this.reference=null;
    const w=this.canvas.clientWidth, h=this.canvas.clientHeight, dpi=Math.min(devicePixelRatio||1,2);
    for (const c of [this.canvas,this.overlay,this.layoutCanvas]) {
      if (c.width!==Math.round(w*dpi)||c.height!==Math.round(h*dpi)) {
        c.width=Math.round(w*dpi); c.height=Math.round(h*dpi);
      }
    }
    this.w=w; this.h=h; this.dpi=dpi;
    const yaw=camera.yaw+this.turn, pitch=Math.max(.08,Math.min(Math.PI/2,camera.pitch+this.tilt));
    this.cos=Math.cos(yaw);this.sin=Math.sin(yaw);this.rise=Math.sin(pitch);this.run=Math.cos(pitch);
    this.center=camera.center || [0,0,0];
    this.scale=Math.min(w/camera.width,h/(camera.height||camera.width*.58))*this.zoom;
    this.cy=camera.cy??.50;
  }
  project(p) {
    const x=p[0]-this.center[0],y=p[1]-this.center[1],z=p[2]-this.center[2];
    const u=this.cos*x+this.sin*z, v=-this.sin*x+this.cos*z;
    return [this.w/2+u*this.scale,this.h*this.cy+(-this.run*y+this.rise*v)*this.scale,this.rise*y+this.run*v];
  }
  rgb(color,light) {
    light=Math.round(light*255)/255;
    const key=color+light;
    if (!this.colors.has(key)) {
      const v=parseInt(color.slice(1),16);
      this.colors.set(key,[(v>>16)&255,(v>>8)&255,v&255].map(n=>Math.min(1,n*light/255)).concat(1));
    }
    return this.colors.get(key);
  }
  face(points,color,light=1,texture=null) {
    this.faces.push({points:points.map(p=>this.project(p)),color:this.rgb(color,light),texture});
  }
  // Extrude a clockwise outline on the XZ plane; each side has its own illumination.
  prism(outline,bottom,top,color) {
    if (top<=bottom) return;
    const base=outline.map(([x,z])=>[x,bottom,z]), cap=outline.map(([x,z])=>[x,top,z]);
    this.face(base,color,.64);
    for (let i=0;i<cap.length;i++) {
      const j=(i+1)%cap.length,dx=cap[j][0]-cap[i][0],dz=cap[j][2]-cap[i][2],len=Math.hypot(dx,dz)||1;
      this.face([base[i],base[j],cap[j],cap[i]],color,.75+(.07*dx-.12*dz)/len);
    }
    this.face(cap,color);
  }
  block(x0,x1,z0,z1,bottom,top,color,bevel=0) {
    const r=Math.min(bevel,(x1-x0)/2,(z1-z0)/2);
    const outline=r?[[x0+r,z0],[x1-r,z0],[x1,z0+r],[x1,z1-r],[x1-r,z1],[x0+r,z1],[x0,z1-r],[x0,z0+r]]:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
    this.prism(outline,bottom,top,color);
  }
  cylinder(x,z,r,bottom,top,color,n=16) {
    this.prism(Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n)]),bottom,top,color);
  }
  rod(a,b,r,color,n=7) {
    const delta=b.map((v,i)=>v-a[i]),len=Math.hypot(...delta);
    if(len<.00001)return;
    const d=delta.map(v=>v/len), horizontal=Math.hypot(d[0],d[2]);
    const u=horizontal?[d[2]/horizontal,0,-d[0]/horizontal]:[1,0,0];
    const v=[d[1]*u[2],d[2]*u[0]-d[0]*u[2],-d[1]*u[0]];
    const ring=Array.from({length:n},(_,i)=>u.map((q,j)=>r*(q*Math.cos(i*2*Math.PI/n)+v[j]*Math.sin(i*2*Math.PI/n))));
    const low=ring.map(p=>p.map((q,j)=>a[j]+q)),high=ring.map(p=>p.map((q,j)=>b[j]+q));
    for (let i=0;i<n;i++) {
      const j=(i+1)%n, normal=ring[i];
      this.face([low[i],high[i],high[j],low[j]],color,.85+.14*normal[1]/r-.09*normal[0]/r);
    }
    this.face(low,color,.82);this.face(high,color,.91);
  }
  print(x0,x1,z0,z1,y,material) {
    this.face([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],"#ffffff",1,material);
  }
  shadow(x,z,w,h,y) {
    const mat=this.texture("soft shadow",256,256,(g,size)=>{
      const gradient=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
      gradient.addColorStop(0,"rgba(39,57,35,.30)");gradient.addColorStop(.60,"rgba(51,67,48,.19)");
      gradient.addColorStop(1,"rgba(51,67,48,0)");g.fillStyle=gradient;g.fillRect(0,0,size,size);
    });
    this.print(x-w/2,x+w/2,z-h/2,z+h/2,y,mat);
  }
  label(point,text,side,dy=-30,color="#57745a",symbolRadius=0) {
    this.labels.push({p:this.project(point),text,side,dy,color,symbolRadius});
  }
  marker(point,color,glyph="",tracked=false) {
    this.markers.push({p:this.project(point),color,glyph,tracked});
  }
  layoutArea(corners){
    this.layouts.push(corners.map(point=>this.project(point)));
  }
  dottedGuide(points){
    this.guides.push(points.map(point=>this.project(point)));
  }
  groundReference(point){
    this.reference=this.project(point);
  }
  paintLayout(){
    const canvas=this.layoutCanvas,g=this.layoutPen;
    canvas.hidden=!this.layouts.length;
    if(canvas.hidden)return;
    g.setTransform(this.dpi,0,0,this.dpi,0,0);g.clearRect(0,0,this.w,this.h);
    g.save();g.beginPath();
    for(const polygon of this.layouts){
      g.moveTo(polygon[0][0],polygon[0][1]);
      for(const [x,y] of polygon.slice(1))g.lineTo(x,y);
      g.closePath();
    }
    g.fillStyle="#8670c8";g.fill();g.clip();
    g.beginPath();for(let x=-this.h;x<this.w;x+=9){g.moveTo(x,0);g.lineTo(x+this.h,this.h);}
    g.strokeStyle="#eee4ff";g.lineWidth=2;g.stroke();g.restore();
  }
  paintGuides(g){
    g.save();g.lineCap="round";g.lineJoin="round";g.setLineDash([.1,8]);
    for(const points of this.guides){
      g.beginPath();g.moveTo(points[0][0],points[0][1]);
      for(const [x,y] of points.slice(1))g.lineTo(x,y);
      g.lineWidth=4.8;g.strokeStyle="#866019";g.stroke();
      g.lineWidth=2.8;g.strokeStyle="#ffdf78";g.stroke();
    }
    g.setLineDash([]);
    if(this.reference){
      const [x,y]=this.reference;
      g.strokeStyle="#3c5143";g.lineWidth=2;
      g.beginPath();g.moveTo(x,y);g.lineTo(x,y+8);
      for(let i=0;i<3;i++){const half=8-i*2.5;g.moveTo(x-half,y+8+i*3.5);g.lineTo(x+half,y+8+i*3.5);}
      g.stroke();g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fillStyle="#fcfff7";g.fill();g.stroke();
    }
    g.restore();
  }
  render() {
    if(this.gl)this.paintGL(); else this.paintFlat();
    this.paintLayout();
    const g=this.pen;g.setTransform(this.dpi,0,0,this.dpi,0,0);g.clearRect(0,0,this.w,this.h);
    this.paintGuides(g);
    for(const {p:[x,y],color,glyph,tracked} of this.markers){
      const radius=this.w<440?5:6.5;
      if(tracked){
        g.beginPath();g.arc(x,y,radius+3,0,2*Math.PI);g.strokeStyle=color;g.lineWidth=2;g.stroke();
      }
      g.beginPath();g.arc(x,y,radius,0,2*Math.PI);g.fillStyle=color;g.fill();g.strokeStyle="#ffffff";g.lineWidth=1.2;g.stroke();
      if(glyph){
        g.save();g.fillStyle="#ffffff";g.font="bold "+(radius*2)+"px Arial";g.textAlign="center";g.textBaseline="middle";g.fillText(glyph,x,y);g.restore();
      }
    }
    const placed=[];
    for(const {p,text,side,dy,color,symbolRadius} of this.labels) {
      if(p[0]<0||p[0]>this.w||p[1]<0||p[1]>this.h)continue;
      const [heading,detail]=text.split("\n"),font=this.w<440?11:12;
      const headingFont="600 "+font+"px 'Segoe UI', Arial, sans-serif",detailFont=font+"px 'Segoe UI', Arial, sans-serif";
      g.font=headingFont;const headingWidth=g.measureText(heading).width;
      g.font=detailFont;
      const length=Math.min(this.w-14,Math.ceil(Math.max(headingWidth,g.measureText(detail||"").width))+18);
      const h=detail?font*2+15:font+13;
      const x=Math.max(7,Math.min(this.w-length-7,p[0]+side*Math.min(65,this.w*.09)-(side<0?length:0)));
      const clampY=y=>Math.max(6,Math.min(this.h-h-8,y));
      const ideal=clampY(p[1]+dy-h/2);
      const neighbors=placed.filter(other=>x<other.x+other.length+4&&x+length+4>other.x);
      const slots=[ideal,...neighbors.flatMap(other=>[clampY(other.y-h-5),clampY(other.y+other.h+5)])];
      const cost=y=>Math.abs(y-ideal)+100*neighbors.reduce((n,r)=>n+Math.max(0,Math.min(y+h,r.y+r.h)-Math.max(y,r.y)),0);
      const y=slots.reduce((best,next)=>cost(next)<cost(best)?next:best,ideal);
      placed.push({x,y,length,h});
      const end=side>0?x:x+length;
      const dx=end-side*9-p[0],dyToLabel=y+h/2-p[1],lengthToBend=Math.hypot(dx,dyToLabel)||1;
      g.strokeStyle=color;g.lineWidth=1;g.beginPath();g.moveTo(p[0]+symbolRadius*dx/lengthToBend,p[1]+symbolRadius*dyToLabel/lengthToBend);g.lineTo(end-side*9,y+h/2);g.lineTo(end,y+h/2);g.stroke();
      if(!symbolRadius){g.fillStyle="#fafff5";g.beginPath();g.arc(p[0],p[1],3.1,0,Math.PI*2);g.fill();g.stroke();}
      g.fillStyle="rgba(252,254,248,.96)";g.strokeStyle="#a8baaa";g.beginPath();g.roundRect(x,y,length,h,4);g.fill();g.stroke();
      g.fillStyle="#2d4938";g.font=headingFont;g.textBaseline="middle";
      g.fillText(heading,x+9,y+h/2-(detail?(font+3)/2:0),length-18);
      if(detail){g.font=detailFont;g.fillStyle="#46594a";g.fillText(detail,x+9,y+h/2+(font+3)/2,length-18);}
    }
  }
  paintGL() {
    const gl=this.gl;gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const groups=new Map(),uv=[[0,0],[1,0],[1,1],[0,1]];
    for(const f of this.faces) {
      let data=groups.get(f.texture);if(!data){data=[];groups.set(f.texture,data);}
      for(let i=1;i+1<f.points.length;i++)for(const j of [0,i,i+1]){
        const [x,y,z]=f.points[j];
        data.push(x/this.w*2-1,1-y/this.h*2,-z/70,...f.color,...(f.texture?uv[j]:[0,0]));
      }
    }
    // Render solid geometry first. Transparent printed surfaces respect its depth.
    for(const [material,data] of [...groups].sort(([a],[b])=>Number(!!a)-Number(!!b))) {
      gl.uniform1i(this.printed,material?1:0);
      if(material)gl.bindTexture(gl.TEXTURE_2D,material.gpu);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,data.length/9);
    }
  }
  paintFlat() {
    const g=this.flat;g.setTransform(this.dpi,0,0,this.dpi,0,0);g.clearRect(0,0,this.w,this.h);
    for(const f of this.faces)f.depth=f.points.reduce((s,p)=>s+p[2],0)/f.points.length;
    for(const f of this.faces.sort((a,b)=>a.depth-b.depth)) {
      const p=f.points;g.save();g.beginPath();g.moveTo(p[0][0],p[0][1]);for(const q of p.slice(1))g.lineTo(q[0],q[1]);g.closePath();
      if(f.texture){
        const bmp=f.texture.bitmap;g.clip();
        g.transform((p[1][0]-p[0][0])/bmp.width,(p[1][1]-p[0][1])/bmp.width,(p[3][0]-p[0][0])/bmp.height,(p[3][1]-p[0][1])/bmp.height,p[0][0],p[0][1]);g.drawImage(bmp,0,0);
      }else{g.fillStyle="rgb("+f.color.slice(0,3).map(v=>Math.round(v*255)).join(",")+")";g.fill();}
      g.restore();
    }
  }
}
