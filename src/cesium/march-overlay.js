// Screen-space tactical map. Coordinates and route order always come from the stage.
const C = window.Cesium;
const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
const mix = (a,b,k) => ({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});
const colors = ["#af2b20","#985406","#11618b","#763970"];

function simplify(p, tolerance) {
  const keep = new Set([0,p.length-1]), stack = [[0,p.length-1]];
  while (stack.length) {
    const [i,j]=stack.pop(), a=p[i], b=p[j], x=b.x-a.x, y=b.y-a.y;
    let max=tolerance, pivot=-1;
    for (let k=i+1;k<j;k++) {
      const t=((p[k].x-a.x)*x+(p[k].y-a.y)*y)/(x*x+y*y||1);
      const d=distance(p[k],mix(a,b,Math.max(0,Math.min(1,t))));
      if (d>max) { max=d; pivot=k; }
    }
    if (pivot>=0) { keep.add(pivot); stack.push([i,pivot],[pivot,j]); }
  }
  return p.filter((_,i)=>keep.has(i));
}

// Clip before drawing, so a long route outside the viewport cannot create
// a false diagonal across the screen or a giant off-screen arrowhead.
function clip(a,b,w,h) {
  let l=0,r=1;
  for(const [x,dx,bound] of [[a.x,b.x-a.x,w],[a.y,b.y-a.y,h]]) {
    if (!dx) { if(x<0||x>bound)return; continue; }
    const u=-x/dx,v=(bound-x)/dx;
    l=Math.max(l,Math.min(u,v)); r=Math.min(r,Math.max(u,v));
  }
  if(r>l)return [mix(a,b,l),mix(a,b,r)];
}

function sample(p,s) {
  let i=1;
  while(i<p.length-1 && p[i].s<s)i++;
  const a=p[i-1],b=p[i];
  return mix(a,b,(s-a.s)/(b.s-a.s||1));
}

function curve(points,local) {
  const p=simplify(points,local?10:3);
  const out=[{...p[0],s:0}];
  function push(q) {
    const last=out.at(-1), d=distance(q,last);
    if(d>0.35)out.push({...q,s:last.s+d});
  }
  for(let i=1;i<p.length-1;i++) {
    const a=p[i-1],b=p[i],c=p[i+1];
    const radius=Math.min(local?66:24,distance(a,b)*.48,distance(b,c)*.48);
    const u=mix(b,a,radius/(distance(a,b)||1)),v=mix(b,c,radius/(distance(b,c)||1));
    push(u);
    for(let j=1;j<=10;j++) {
      const t=j/10;
      push(mix(mix(u,b,t),mix(b,v,t),t));
    }
  }
  push(p.at(-1));
  return out;
}

function glyph(p,end,width,tip,tail) {
  const path=new Path2D(), head=tip?Math.min(end*.32,width*1.9):0;
  const neck=end-head, a=sample(p,0), b=sample(p,Math.min(neck,width));
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
  // The spine has a rounded join, the head is a separate symmetric wedge.
  const shaft=new Path2D();
  shaft.moveTo(a.x,a.y);
  for(const q of p)if(q.s<neck)shaft.lineTo(q.x,q.y);
  const n=sample(p,neck);
  shaft.lineTo(n.x,n.y);
  if(tail){
    const x=dx/d*width,y=dy/d*width;
    path.moveTo(a.x,a.y);
    for(const [u,v] of [[-.94,.84],[.2,.5],[.2,-.5],[-.94,-.84]])
      path.lineTo(a.x+x*u-y*v,a.y+y*u+x*v);
    path.closePath();
  }
  if(tip) {
    const t=sample(p,end),angle=Math.atan2(t.y-n.y,t.x-n.x);
    const x=Math.cos(angle),y=Math.sin(angle),r=Math.min(width*1.12,head*.72);
    path.moveTo(t.x,t.y);
    path.lineTo(n.x-x*r*.26-y*r,n.y-y*r*.26+x*r);
    path.lineTo(n.x-x*r*.12,n.y-y*r*.12);
    path.lineTo(n.x-x*r*.26+y*r,n.y-y*r*.26-x*r);
    path.closePath();
  }
  if(!tip && end>115 && width>=3) {
    const a=sample(p,end*.62), b=sample(p,end*.62-width*1.8);
    const angle=Math.atan2(a.y-b.y,a.x-b.x);
    const x=Math.cos(angle)*width,y=Math.sin(angle)*width;
    path.moveTo(a.x,a.y);
    path.lineTo(a.x-2*x-y,a.y-2*y+x);
    path.lineTo(a.x-2*x+y,a.y-2*y-x);
    path.closePath();
  }
  return {shaft,path};
}

export class MarchOverlay {
  constructor(battle) {
    this.battle=battle;
    const scene=this.scene=battle.viewer.scene;
    this.routes=[];this.overview=[];this.active=null;
    this.canvas=document.createElement("canvas");
    this.canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    this.canvas.setAttribute("aria-hidden","true");
    scene.canvas.parentElement.append(this.canvas);
    this.ctx=this.canvas.getContext("2d");
    scene.postRender.addEventListener(()=>this.draw());
  }
  clear(){this.routes=[];this.dirty=true;this.hits=[];}
  add(feature,category,line,stage=null){
    if(line.length<2)return;
    const vertices=line.map(([x,y])=>[x,y,this.battle.elevation(x,y)]);
    // Suppress intermediate height ripples without moving either geographic endpoint.
    const anchors=vertices.map(([x,y,z],i)=>{
      const t=i/(vertices.length-1);
      const h=vertices[0][2]*(1-t)+vertices.at(-1)[2]*t;
      return [x,y,h*.9+z*.1];
    });
    (stage===null?this.routes:this.overview).push({feature,category,anchors,stage});
    this.dirty=true;
  }
  pick({x,y}){
    const ctx=this.ctx;
    ctx.save();ctx.resetTransform();
    const hit=this.hits?.findLast(o=>{
      ctx.lineWidth=o.width+7;
      return ctx.isPointInStroke(o.shaft,x,y)||ctx.isPointInPath(o.path,x,y);
    });
    ctx.restore();return hit?.feature;
  }
  draw(){
    const {scene,battle,canvas,ctx}=this, cam=scene.camera;
    const w=scene.canvas.clientWidth,h=scene.canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(2,window.devicePixelRatio||1);
    const wide=this.overview.length>0;
    const routes=wide?this.overview:this.routes;
    const zoom=scene.verticalExaggeration??1;
    const progress=(!wide && battle.animation.moving && battle.revealActive &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches)
      ? Math.min(1,battle.revealElapsed/1550) : 1;
    const stamp=[w,h,scale,zoom,this.active,progress,battle.sceneMode,
      ...Array.from(battle.layers.values(),s=>Number(s.show))].join("|");
    if(!this.dirty && this.stamp===stamp && this.selection===battle.selected &&
      C.Matrix4.equals(this.matrix,cam.viewMatrix) && C.Matrix4.equals(this.projection,cam.frustum.projectionMatrix))return;
    this.dirty=false;this.stamp=stamp;this.selection=battle.selected;
    this.matrix=C.Matrix4.clone(cam.viewMatrix,this.matrix);
    this.projection=C.Matrix4.clone(cam.frustum.projectionMatrix,this.projection);
    if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    }
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,w,h);
    this.hits=[];
    if(!routes.length)return;
    const level=Math.max(0,Math.min(1,(90000-cam.positionCartographic.height)/56000));
    const local=!wide&&level>.4;
    const parts=[];
    for(const route of routes){
      if(!wide&&!battle.layers.get(route.category)?.show)continue;
      if(route.zoom!==zoom){
        route.zoom=zoom;
        route.world=route.anchors.map(([lon,lat,z])=>C.Cartesian3.fromDegrees(lon,lat,z*zoom+26));
      }
      let prev,chunk=[];
      const flush=()=>{
        if(chunk.length>1){
          const p=curve(chunk,local),len=p.at(-1).s;
          if(len>7)parts.push({route,p,len,muted:wide&&this.active!==null&&this.active!==route.stage});
        }
        chunk=[];
      };
      for(const v of route.world){
        const forward=C.Cartesian3.dot(C.Cartesian3.subtract(v,cam.positionWC,new C.Cartesian3()),cam.directionWC)>1;
        const q=forward?scene.cartesianToCanvasCoordinates(v):null;
        const pair=prev&&q&&clip(prev,q,w,h);
        if(pair){
          if(chunk.length&&distance(chunk.at(-1),pair[0])>1)flush();
          if(!chunk.length)chunk.push(pair[0]);
          chunk.push(pair[1]);
        }else flush();
        prev=q;
      }
      flush();
    }
    parts.sort((a,b)=>Number(b.muted)-Number(a.muted)||b.len-a.len);
    const labels=[];
    for(const {p,len,route,muted} of parts){
      const {category,feature,stage}=route,red=category.startsWith("红军");
      const attack=category.includes("进攻"), retreat=category.includes("撤退");
      const width=wide?(muted?1.4:this.active===null?3:5):
        Math.min(len*.12,(red?4:3)+Math.min(w/76,17)*level*(attack?1:red?.72:.48));
      const end=len*(red?progress:1);
      if(end<5)continue;
      const edge=q=>Math.min(q.x,w-q.x,q.y,h-q.y)<2;
      const tip=!muted&&end>26&&(!edge(p.at(-1))||end<len);
      const {shaft,path}=glyph(p,end,width,tip,local&&!edge(p[0])&&end>60&&!retreat);
      const ink=wide?colors[stage]:red?(attack?"#bd2419":"#cb3922"):"#245783";
      ctx.save();ctx.lineJoin="round";ctx.lineCap="butt";
      ctx.globalAlpha=muted?.27:.95;
      if(retreat)ctx.setLineDash([width*1.9,width*.85]);
      for(const [extra,color] of [[3.5,"#32251590"],[2.1,"#ffebbc"],[0,ink]]){
        if(muted&&extra)continue;
        ctx.strokeStyle=ctx.fillStyle=feature===battle.selected&&!extra?"#f7ac22":color;
        ctx.lineWidth=width+extra;ctx.stroke(shaft);
        if(extra){ctx.lineWidth=extra;ctx.stroke(path);}
        ctx.fill(path);
      }
      ctx.restore();
      if(!wide){
        this.hits.push({shaft,path,width,feature});
        if(end>125)labels.push({p,end,ink,name:feature.properties.name||category,width});
      }
    }
    this.label(ctx,labels,w,h);
  }
  label(ctx,labels,w,h){
    const names=new Set(),occupied=[];
    const {battle,scene}=this;
    ctx.save();
    const card=document.querySelector(".step-intro")?.getBoundingClientRect();
    if(card) {
      const box=this.canvas.getBoundingClientRect();
      occupied.push([card.left-box.left-5,card.top-box.top-5,card.right-box.left+6,card.bottom-box.top+6]);
    }
    ctx.globalCompositeOperation="destination-out";
    for(const {entity,position,text,category} of battle.labelEntries){
      if(!battle.layers.get(category)?.show||!entity.show||!entity.label?.show?.getValue(battle.viewer.clock.currentTime))continue;
      const q=scene.cartesianToCanvasCoordinates(position);
      if(!q)continue;
      const r=Math.min(100,text.length*6.5+3);
      occupied.push([q.x,q.y-18,q.x+2*r+6,q.y+6]);
      ctx.fillStyle="rgba(0,0,0,.76)";
      ctx.fillRect(q.x+1,q.y-15,r*2,18);
    }
    for(const source of [battle.sceneOverlaySource,battle.stepMarkerSource]){
      for(const entity of source.entities.values){
        if(!entity.position||!entity.show)continue;
        const world=entity.position.getValue(battle.viewer.clock.currentTime);
        const q=world&&scene.cartesianToCanvasCoordinates(world);
        if(q && source.show && entity.label){
          const time=battle.viewer.clock.currentTime;
          const label=entity.label;
          const text=label.text?.getValue(time);
          if(text && label.show?.getValue(time)!==false){
            const offset=label.pixelOffset?.getValue(time)??C.Cartesian2.ZERO;
            const x=q.x+offset.x,y=q.y+offset.y;
            ctx.save();
            ctx.font=label.font?.getValue(time)||"15px sans-serif";
            const r=Math.ceil(ctx.measureText(text).width/2)+9;
            const top=label.verticalOrigin?.getValue(time)===C.VerticalOrigin.TOP?y-3:y-15;
            ctx.clearRect(x-r,top,2*r,30);
            occupied.push([x-r,top,x+r,top+30]);
            ctx.restore();
          }
        }
        if(q && entity.billboard && source.show){
          ctx.beginPath();ctx.arc(q.x,q.y-19,18,0,Math.PI*2);ctx.fillStyle="#000";ctx.fill();
        }
        if(q)occupied.push([q.x-65,q.y-43,q.x+65,q.y+35]);
      }
    }
    ctx.restore();
    ctx.font='600 '+(w<600?12:14)+'px "Microsoft YaHei",sans-serif';
    ctx.textBaseline="middle";ctx.textAlign="center";
    for(const {p,end,ink,name,width} of labels){
      if(names.size>=(w<600?2:5)||names.has(name))continue;
      const r=ctx.measureText(name).width/2+10;
      for(const f of [.53,.35,.71,.22]){
        const q=sample(p,end*f),x=q.x,y=q.y-width/2-19;
        if(x<r+12||x>w-r-42||y<70||y>h-110||
          (x<w*.37&&y<h*.35)||occupied.some(([l,t,b,d])=>x+r>l&&x-r<b&&y+17>t&&y-17<d))continue;
        ctx.fillStyle="#fff5da";ctx.fillRect(x-r,y-12,r*2,24);
        ctx.fillStyle=ink;ctx.fillRect(x-r,y-12,4,24);
        ctx.fillStyle="#241f1a";ctx.fillText(name,x+2,y);
        names.add(name);occupied.push([x-r-10,y-18,x+r+10,y+18]);break;
      }
    }
  }
}
