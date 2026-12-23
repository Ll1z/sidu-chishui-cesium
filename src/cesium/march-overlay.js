import {UnitArt, unitIds, placeUnits} from "./unit-art.js";
// Screen-space tactical map. Coordinates and route order always come from the stage.
const C = window.Cesium;
const distance = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
const mix = (a,b,k) => ({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,t:a.t+(b.t-a.t)*k});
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

function curve(p,level) {
  const out=[{...p[0],s:0}];
  function push(q) {
    const last=out.at(-1), d=distance(q,last);
    if(d>0.35)out.push({...q,s:last.s+d});
  }
  for(let i=1;i<p.length-1;i++) {
    const a=p[i-1],b=p[i],c=p[i+1];
    const radius=Math.min(24+42*level,distance(a,b)*.48,distance(b,c)*.48);
    const u=mix(b,a,radius/(distance(a,b)||1)),v=mix(b,c,radius/(distance(b,c)||1));
    push(u);
    for(let j=1;j<=10;j++) {
      const t=j/10;
      push(mix(mix(u,b,t),mix(b,v,t),t));
    }
  }
  push(p.at(-1));
  out.at(-1).t=p.at(-1).t;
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
    this.started=performance.now();
    this.battle=battle;
    const scene=this.scene=battle.viewer.scene;
    this.badgeHits=[];
    this.art=new UnitArt(()=>{
      if (scene.isDestroyed()) return;
      this.dirty=true;
      scene.requestRender();
    });
    this.routes=[];this.overview=[];this.ghosts=[];this.active=null;
    this.canvas=document.createElement("canvas");
    this.canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    this.canvas.setAttribute("aria-hidden","true");
    scene.canvas.parentElement.append(this.canvas);
    this.ctx=this.canvas.getContext("2d");
    scene.postRender.addEventListener(()=>this.draw());
  }
  clear(){this.badgeHits=[];this.routes=[];this.dirty=true;this.hits=[];}
  snapshotRedRoutes(){
    return this.routes
      .filter(r=>r.category?.startsWith("红军") && r.anchors?.length>=2)
      .map(r=>({category:r.category,anchors:r.anchors,stops:r.stops}));
  }
  setGhosts(routes=[]){
    this.ghosts=Array.isArray(routes)
      ? routes.map(r=>({...r,zoom:null,world:null}))
      : [];
    this.dirty=true;
  }
  add(feature,category,line,stage=null,options=null){
    if(line.length<2)return;
    const vertices=line.map(([x,y])=>[x,y,this.battle.elevation(x,y)]);
    // Suppress intermediate height ripples without moving either geographic endpoint.
    const anchors=vertices.map(([x,y,z],i)=>{
      const t=i/(vertices.length-1);
      const h=vertices[0][2]*(1-t)+vertices.at(-1)[2]*t;
      return [x,y,h*.9+z*.1];
    });
    const stops=[0], ids=unitIds(feature.properties,category);
    for(let i=1;i<line.length;i++){
      const [x,y]=line[i], [u,v]=line[i-1];
      stops.push(stops[i-1]+Math.hypot((x-u)*Math.cos(y*Math.PI/180),y-v));
    }
    const total=stops.at(-1);
    if(!total)return;
    // Select vertices once in geographic space. Zoom must not change the
    // segments used to interpolate the piece's distance along the route.
    const verticesKept=simplify(anchors.map(([lon,lat],i)=>({
      x:lon*.88,y:lat,i
    })),stage===null?0.00065:0.004);
    if(stage===null && this.art.pieces)for(const id of ids){
      this.art.get("T",id);
      this.art.get("C",id);
    }
    const name = feature.properties?.name || "";
    const tacticalState = options?.state || (
      (options?.dashed && /佯|牵制|诱|疑/.test(name)) ? "feint" :
      ((options?.alpha !== undefined && options.alpha <= 0.72) || /夜|潜|隐/.test(name)) ? "stealth" :
      (category.includes("进攻") || /突击|强攻|伏击|阻击|激战|围攻|夺/.test(name)) ? "combat" :
      "normal"
    );
    (stage===null?this.routes:this.overview).push({feature,category,stage,ids,
      dashed:Boolean(options?.dashed),
      alpha:options?.alpha,
      tacticalState,
      anchors:verticesKept.map(v=>anchors[v.i]),
      stops:verticesKept.map(v=>stops[v.i]/total),
      destination:line.at(-1).slice(0,2).join(","), offsets:new Map()});
    this.dirty=true;
  }
  pickBadge({x,y}){
    let closest=Infinity,feature;
    for(const b of this.badgeHits){
      const dx=Math.abs(x-b.x)/b.r, dy=Math.abs(y-b.y)/b.t;
      if(dx<=1 && dy<=1 && dx*dx+dy*dy<=closest){
        closest=dx*dx+dy*dy;
        feature=b.feature;
      }
    }
    return feature;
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
    // Keep the map clock independent of the number of visible, clipped segments.
    const [elapsed,duration,running]=this.clock?.() ?? [9000,9000,false];
    const animate=this.art.pieces && battle.animation.moving && !wide
      && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const marchSpan=battle.sceneMode
      ? Math.max(4800,Math.min(15500,duration*.86))
      : Math.min(7200,Math.max(4200,duration*.86));
    const phase=animate?Math.min(1,elapsed/marchSpan):1;
    const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
    const travel=smooth((phase-.04)/.85);
    this.turn=1-smooth((phase-.89)/.11);
    this.phase=phase;
    this.travel=travel;
    this.elapsed=elapsed;
    this.running=Boolean(running);
    this.camHeight=cam.positionCartographic.height;
    const hasLivePulse=animate && running && routes.some(r=>r.tacticalState==="combat");
    if(routes.length && running && (phase<1 || hasLivePulse))scene.requestRender();
    const pulseTick=hasLivePulse?Math.floor(elapsed/75):0;
    const stamp=[phase,pulseTick,w,h,scale,zoom,this.active,progress,battle.sceneMode,this.ghosts.length,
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
    this.hits=[];this.badgeHits=[];
    const hasGhosts=!wide && battle.sceneMode && this.ghosts.length>0;
    if(!routes.length && !hasGhosts)return;
    const level=Math.max(0,Math.min(1,(90000-cam.positionCartographic.height)/56000));
    const local=!wide&&level>.4;
    if(hasGhosts){
      for(const ghost of this.ghosts){
        if(ghost.zoom!==zoom){
          ghost.zoom=zoom;
          ghost.world=ghost.anchors.map(([lon,lat,z])=>C.Cartesian3.fromDegrees(lon,lat,z*zoom+18));
        }
        let prev,chunk=[];
        const drawGhost=()=>{
          if(chunk.length>1){
            const p=curve(chunk,level),len=p.at(-1).s;
            if(len>10){
              const gw=Math.min(len*.08,2.4+3.2*level);
              const {shaft,path}=glyph(p,len,gw,len>36,false);
              ctx.save();ctx.lineJoin="round";ctx.lineCap="butt";
              ctx.setLineDash([gw*2.4,gw*1.7]);
              ctx.globalAlpha=.16;
              ctx.strokeStyle=ctx.fillStyle="#ffebbc";
              ctx.lineWidth=gw+1.6;ctx.stroke(shaft);ctx.fill(path);
              ctx.globalAlpha=.28;
              ctx.strokeStyle=ctx.fillStyle="#d85a3f";
              ctx.lineWidth=gw;ctx.stroke(shaft);ctx.fill(path);
              ctx.restore();
            }
          }
          chunk=[];
        };
        for(const [index,v] of ghost.world.entries()){
          const forward=C.Cartesian3.dot(C.Cartesian3.subtract(v,cam.positionWC,new C.Cartesian3()),cam.directionWC)>1;
          const projected=forward?scene.cartesianToCanvasCoordinates(v):null;
          const q=projected&&{x:projected.x,y:projected.y,t:ghost.stops[index]};
          const pair=prev&&q&&clip(prev,q,w,h);
          if(pair){
            if(chunk.length&&distance(chunk.at(-1),pair[0])>1)drawGhost();
            if(!chunk.length)chunk.push(pair[0]);
            chunk.push(pair[1]);
          }else drawGhost();
          prev=q;
        }
        drawGhost();
      }
    }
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
          const p=curve(chunk,wide?0:level),len=p.at(-1).s;
          if(len>7)parts.push({route,p,len,muted:wide&&this.active!==null&&this.active!==route.stage});
        }
        chunk=[];
      };
      for(const [index,v] of route.world.entries()){
        const forward=C.Cartesian3.dot(C.Cartesian3.subtract(v,cam.positionWC,new C.Cartesian3()),cam.directionWC)>1;
        const projected=forward?scene.cartesianToCanvasCoordinates(v):null;
        const q=projected&&{x:projected.x,y:projected.y,t:route.stops[index]};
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
      const end=len*(red&&!this.art.pieces?progress:1);
      if(end<5)continue;
      const edge=q=>Math.min(q.x,w-q.x,q.y,h-q.y)<2;
      const tip=!muted&&end>26&&(!edge(p.at(-1))||end<len);
      const {shaft,path}=glyph(p,end,width,tip,local&&!edge(p[0])&&end>60&&!retreat&&!route.dashed);
      const ink=wide?colors[stage]:red?(attack?"#bd2419":"#cb3922"):"#245783";
      ctx.save();ctx.lineJoin="round";ctx.lineCap="butt";
      ctx.globalAlpha=muted?.27:(route.alpha??.95);
      if(retreat||route.dashed)ctx.setLineDash([width*1.9,width*.85]);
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
      }
      // The recap compares four strategic directions, not individual units.
      if(!wide && (route.ids.length ? this.art.pieces || end>53 : (this.art.pieces ? end>45 : end>125))){
        const along=t=>{
          if(t<p[0].t-1e-8 || t>p.at(-1).t+1e-8)return null;
          let i=1;
          while(i<p.length-1 && p[i].t<t)i++;
          const a=p[i-1],b=p[i];
          return a.s+(b.s-a.s)*(t-a.t)/(b.t-a.t||1);
        };
        labels.push({route,p,end,ink,pos:along(travel),along,travel,middle:along(.5)??end/2,name:feature.properties.name||category,ids:route.ids,feature,at:sample});
      }
    }
    const blend=Math.max(0,Math.min(1,(108000-cam.positionCartographic.height)/46000));
    this.label(ctx,labels,w,h,blend*blend*(3-2*blend));
  }
  label(ctx,labels,w,h,blend){
    const occupied=[];
    const {battle,scene}=this;
    ctx.save();
    const box=this.canvas.getBoundingClientRect();
    for(const node of document.querySelectorAll(".step-intro,.operation-player,.film-heading,.film-caption,.map-tools,.north,.rejoin")){
      const card=node.getBoundingClientRect();
      if(card.width && card.height)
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
        if(!source.show||!entity.position||!entity.show)continue;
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
        if(q && entity.billboard)occupied.push([q.x-26,q.y-43,q.x+26,q.y+6]);
      }
    }
    ctx.restore();
    if(labels.length)placeUnits(this,labels,occupied,w,h,blend);
  }
}
