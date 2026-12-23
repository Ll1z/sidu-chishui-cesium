import { assetUrl } from "./assets.js";

const corps = { 一:"r1", 三:"r3", 五:"r5", 九:"r9" };
const forces = { 川:"bSC", 湘:"bHN", 黔:"bGZ", 滇:"bYN", 中央军:"bC" };

// Campaign-specific display aliases. Keep original feature data intact for inspection.
export function unitIds(properties, category) {
  const name = (properties.name || "").trim();
  if (category.startsWith("红军")) {
    const ids = new Set();
    for (const [token] of name.matchAll(/军委纵队|[一三五九](?=、|军团)/g))
      ids.add(token === "军委纵队" ? "rHQ" : corps[token]);
    return [...ids];
  }
  if (!category.startsWith("国民党")) return [];
  // Wu Qiwei's first and Zhou Hunyuan's second columns, including routes
  // inconsistently tagged as 黔 in the source layer.
  if (/^(?:[12]纵队|中央军|吴奇伟|周浑元)/.test(name) ||
      /^(13|59|93|5、96)师$/.test(name)) return ["bC"];
  const id = forces[name[0]] || forces[properties.隶属];
  return id ? [id] : [];
}

export class UnitArt {
  constructor(refresh) {
    this.pieces = new URLSearchParams(location.search).get("pieces") !== "0";
    this.images = new Map();
    this.refresh = refresh;
  }
  get(style, id) {
    const key = style + "-" + id;
    if (!this.images.has(key)) {
      const image = new Image();
      this.images.set(key, image);
      image.onload = this.refresh;
      image.src = assetUrl("assets/insignia/" + key + ".png");
    }
    const image = this.images.get(key);
    return image.naturalWidth ? image : null;
  }
}

export function placeUnits(overlay, labels, occupied, width, height, reveal) {
  const {ctx, art, battle} = overlay;
  const narrow = width < 650;
  const limit = narrow ? 3 : 6;
  const seen = new Set();
  const flags = narrow ? 116 : 151;

  const shield = (narrow ? 34 : 43);
  const selected = battle.selected;
  const ordered = labels.sort((a,b) =>
    Number(b.feature===selected)-Number(a.feature===selected) ||
    Number(!!b.ids.length)-Number(!!a.ids.length) || b.end-a.end);
  if (art.pieces) return marchUnits(overlay,ordered,occupied,width,height);
  for (const item of ordered) {
    const {feature, ids, end, p, ink, name} = item;
    const key = ids.join("/") || name;
    if (seen.size >= limit || seen.has(key)) continue;
    const badges = ids.map(id=>art.get("B",id));
    const flag = ids.length===1 ? art.get("A",ids[0]) : null;
    const useArt = ids.length && badges.every(Boolean);
    if (!useArt && !name) continue;
    ctx.font = '600 14px "Microsoft YaHei",sans-serif';
    const step = shield * .89;

    const compact = useArt ? shield+step*(ids.length-1) : ctx.measureText(name).width+20;
    // Prefer the real origin. For clipped or crowded routes, move along the
    // visible shaft, leaving the arrowhead and geographic labels readable.
    const blend = flag ? reveal * Math.min(1,Math.max(0,(end-112)/75)) : 0;
    // A camera can stop at any distance. Never leave two text layers superimposed.
    const target = blend >= .5 ? Math.round(flags*(.72+.28*blend)) : compact;
    let placed = false;
    for (const span of target>compact ? [target,compact] : [compact]) {
      const h = useArt ? Math.max(shield*1.125,span>compact?span*.35:0) : 26;
      for (const frac of [0,.14,.29,.46,.62,.76]) {
        const q = item.at(p, end*frac);
        const x=Math.round(q.x), y=Math.round(q.y);
        const r=span/2, t=h/2;
        if (x<r+8 || x>width-r-8 || y<t+8 || y>height-t-8 ||
          occupied.some(([l,u,b,d])=>x+r>l&&x-r<b&&y+t>u&&y-t<d)) continue;
        ctx.save();
        ctx.shadowColor="#1b130eb0";ctx.shadowBlur=5;ctx.shadowOffsetY=2;
        if (useArt && span>compact) {
          ctx.drawImage(flag,x-r,y-span*.175,span,span*.35);
        } else if (useArt) {
          badges.forEach((im,i)=>ctx.drawImage(im,x-r+i*shield*.89,y-shield*.5625,shield,shield*1.125));
        } else {
          ctx.fillStyle="#fff1d3";ctx.fillRect(x-r,y-t,span,h);
          ctx.shadowColor="transparent";ctx.fillStyle=ink;
          ctx.fillRect(x-r,y-t,4,h);ctx.textAlign="center";
          ctx.textBaseline="middle";ctx.fillText(name,x+2,y);
        }
        ctx.restore();
        overlay.badgeHits.push({x,y,r,t,feature});
        occupied.push([x-r-6,y-t-5,x+r+6,y+t+5]);
        seen.add(key);placed=true;break;
      }
      if (placed) break;
    }
  }
}

function altitudeScale(camHeight) {
  if (!Number.isFinite(camHeight)) return 1;
  // Compact slightly at close-up valleys (<28km) and wide strategic views (>110km)
  // while keeping mid-range campaign shots (35–85km) at full crispness.
  if (camHeight < 32000) {
    const k = Math.max(0, Math.min(1, (camHeight - 10000) / 22000));
    return 0.79 + 0.17 * k;
  }
  if (camHeight > 95000) {
    const k = Math.max(0, Math.min(1, (camHeight - 95000) / 75000));
    return 1.0 - 0.2 * k;
  }
  return 0.96 + 0.04 * (1 - Math.abs(camHeight - 62000) / 33000);
}

function drawGenericToken(ctx, x, y, size, red, yaw, selected) {
  const lean = (yaw / 7) * 0.14;
  const w = size * 0.44;
  const h = size * 0.68;
  const baseY = y + size * 0.41;
  ctx.save();
  ctx.translate(x, baseY);
  ctx.transform(1, 0, lean, 1, 0, 0);

  // Tapered antique bronze/wood pedestal base
  ctx.fillStyle = selected ? "#e7a52a" : "#4a331d";
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.62, size * 0.068, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f4d799";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Pennant / shield body matching the vintage military-map palette
  const topY = -h;
  const bodyGrad = ctx.createLinearGradient(-w * 0.5, topY, w * 0.5, -size * 0.06);
  if (red) {
    bodyGrad.addColorStop(0, "#d93b2a");
    bodyGrad.addColorStop(1, "#8f1d14");
  } else {
    bodyGrad.addColorStop(0, "#3a7ab0");
    bodyGrad.addColorStop(1, "#1b4266");
  }
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.05);
  ctx.quadraticCurveTo(-w * 0.58, -h * 0.28, -w * 0.48, topY + h * 0.16);
  ctx.lineTo(0, topY);
  ctx.lineTo(w * 0.48, topY + h * 0.16);
  ctx.quadraticCurveTo(w * 0.58, -h * 0.28, 0, -size * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = selected ? "#ffe28a" : "#f6dfab";
  ctx.lineWidth = selected ? 2.1 : 1.5;
  ctx.stroke();

  // Emblem: five-point star for Red vanguard, double chevron for KMT unit
  const cy = topY + h * 0.46;
  ctx.fillStyle = red ? "#ffe296" : "#dceeff";
  if (red) {
    const outer = w * 0.23;
    const inner = outer * 0.44;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? outer : inner;
      const px = Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = "#dceeff";
    ctx.lineWidth = Math.max(1.6, size * 0.032);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const dy of [-size * 0.045, size * 0.045]) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.22, cy + dy + size * 0.035);
      ctx.lineTo(0, cy + dy - size * 0.045);
      ctx.lineTo(w * 0.22, cy + dy + size * 0.035);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function marchUnits(overlay,items,occupied,w,h) {
  const {ctx,art,turn,badgeHits,battle}=overlay;
  const elapsed=overlay.elapsed ?? 0;
  const phase=overlay.phase ?? 1;
  const travel=overlay.travel ?? 1;
  const running=overlay.running ?? false;
  const camScale=altitudeScale(overlay.camHeight);
  const nightScene=battle.sceneMode && (
    battle.currentMood==="night" ||
    battle.currentMood==="dawn" ||
    battle.currentSceneId==="S06" ||
    battle.currentSceneId==="S09" ||
    battle.currentSceneId==="S10" ||
    battle.currentSceneId==="S12"
  );
  const small=w<650 || overlay.overview.length>0;
  const tokens=[],seen=new Set();
  const overlaps=(x,y,r,t)=>occupied.some(([l,u,b,d])=>x+r>l&&x-r<b&&y+t>u&&y-t<d);
  ctx.save();
  ctx.imageSmoothingQuality="high";
  ctx.shadowColor="#1d120ab0";
  ctx.shadowBlur=5;
  ctx.shadowOffsetY=2;
  // Reserve the space over the shaft for passing pieces. The paper labels stay below it.
  for(const item of items){
    const {middle,end,at,p,ids,name,feature,ink}=item;
    const key=ids.join("/")||name;
    if(end<(small?88:108)||seen.has(key)||seen.size>=(small?4:7))continue;
    const plates=ids.map(id=>art.get("C",id));
    if(!plates.every(Boolean))continue;
    ctx.font='bold 14px "Microsoft YaHei",sans-serif';
    const width=ids.length?(small?99:128):Math.min(155,ctx.measureText(name).width+20);
    const row=ids.length?width*196/632:26;
    const r=width/2,t=row*Math.max(1,ids.length)/2;
    for(const offset of [0,-.1,.1,-.2,.2]){
      const s=Math.max(0,Math.min(end,middle+end*offset));
      const q=at(p,s),a=at(p,Math.max(0,s-24)),b=at(p,Math.min(end,s+24));
      const steep=Math.abs(b.y-a.y)>Math.abs(b.x-a.x)*.5;
      const options=steep?[[r+34,0],[-r-34,0],[0,t+22]]:[[0,t+22],[0,-t-90]];
      const slot=options.find(([dx,dy])=>{
        const x=q.x+dx,y=q.y+dy;
        return x>r+6&&x<w-r-6&&y>t+6&&y<h-t-6&&!overlaps(x,y,r,t);
      });
      if(!slot)continue;
      const x=q.x+slot[0],y=q.y+slot[1];
      ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(x,y);
      ctx.lineWidth=3;ctx.strokeStyle="#422e20";ctx.stroke();
      ctx.lineWidth=1.5;ctx.strokeStyle="#ffe6ad";ctx.stroke();
      if(ids.length)plates.forEach((im,i)=>ctx.drawImage(im,x-r,y-t+i*row,width,row));
      else{
        ctx.fillStyle="#fff1d3";ctx.fillRect(x-r,y-t,width,row);
        ctx.fillStyle=ink;ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.fillText(name,x,y,width-8);
      }
      occupied.push([x-r-4,y-t-4,x+r+4,y+t+4]);
      badgeHits.push({x,y,r,t,feature});
      seen.add(key);
      break;
    }
  }
  const hidePieces=battle.sceneMode && battle.hideScenePieces;
  // Stable draw order and scale even as other routes enter the viewport.
  const order=new Map(overlay.routes.map((route,i)=>[route,i]));
  items.sort((a,b)=>order.get(a.route)-order.get(b.route));
  let tokenIdx=0;
  for(const {route,p,pos,along,at,end,ids,feature} of items){
    if(hidePieces || pos===null)continue;
    const red=route.category.startsWith("红军");
    const state=route.tacticalState || "normal";
    const stateScale=(state==="feint"||state==="stealth")?.88:1;
    const baseSize=(small?60:overlay.routes.length>8?73:88)*camScale*stateScale;

    if(!ids.length){
      // Generic vanguard / detachment fallback piece so no active route is left headless.
      const q=at(p,pos),a=at(p,Math.max(0,pos-22)),b=at(p,Math.min(end,pos+22));
      const dx=b.x-a.x,dy=b.y-a.y,lenD=Math.hypot(dx,dy)||1;
      const yaw=7*turn*dx/lenD;
      if(!turn || route.yaw===undefined || Math.abs(yaw-route.yaw)>.68)
        route.yaw=Math.round(yaw);
      const depthScale=.93+.14*Math.max(0,Math.min(1,q.y/Math.max(1,h)));
      const size=baseSize*.84*depthScale;
      const x=q.x,y=q.y-size*.42;
      const r=size*.24,t=size*.44;
      tokens.push({generic:true,red,id:`generic:${route.destination}:${red?"r":"b"}`,
        q,x,y,size,yaw:route.yaw,tx:dx/lenD,ty:dy/lenD,r,t,feature,route,
        destination:route.destination,idx:tokenIdx++});
      continue;
    }

    const groupSize=baseSize/Math.sqrt(1+.28*(ids.length-1));
    const stagger=ids.length>1?Math.min(.11,.24/ids.length):0;
    ids.forEach((id,i)=>{
      const image=art.get("T",id);
      if(!image || tokens.some(o=>o.id===id && o.destination===route.destination && turn<1))return;
      // Staggered echelon column along the route curve while marching; blends cleanly into destination fan-out.
      const leadT=Math.max(.015,travel-i*stagger*turn);
      const samplePos=(i>0 && turn>.02 && along)?(along(leadT)??pos):pos;
      const q=at(p,samplePos);
      const a=at(p,Math.max(0,samplePos-22)),b=at(p,Math.min(end,samplePos+22));
      const dx=b.x-a.x,dy=b.y-a.y,lenD=Math.hypot(dx,dy)||1;
      const tx=dx/lenD,ty=dy/lenD;
      const yaw=7*turn*tx;
      if(i===0 && (!turn || route.yaw===undefined || Math.abs(yaw-route.yaw)>.68))
        route.yaw=Math.round(yaw);
      const tokenYaw=i===0?route.yaw:Math.round(yaw);
      const frame=8+Math.max(-7,Math.min(7,tokenYaw));
      const depthScale=.93+.14*Math.max(0,Math.min(1,q.y/Math.max(1,h)));
      const hqScale=id==="rHQ"?1.07:1;
      const size=groupSize*depthScale*hqScale;
      // Gentle alternating perpendicular offset during column march; converges into tight layered stack at destination.
      const colPerp=ids.length>1?((i%2?1:-1)*size*.11*turn):0;
      const x=q.x+(-ty*colPerp);
      const y=q.y+(tx*colPerp)-size*.42;
      const r=size*.27,t=size*.48;
      tokens.push({image,id,red,q,x,y,size,frame,yaw:tokenYaw,tx,ty,r,t,feature,route,
        destination:route.destination,idx:tokenIdx++,stackDepth:0});
    });
  }
  // At route destinations (turn < 1), neatly stack multiple converging pieces instead of scattering them with leader lines.
  if(turn<1 && tokens.length){
    const clusters=[];
    for(const token of tokens){
      const found=clusters.find(c=>{
        const rep=c[0];
        return rep.red===token.red && Math.hypot(rep.q.x-token.q.x,rep.q.y-token.q.y)<40;
      });
      if(found)found.push(token);
      else clusters.push([token]);
    }
    for(const cluster of clusters){
      if(cluster.length>1){
        // Lead piece (rHQ first, then route order) stands in front; trailing pieces tuck cleanly behind in a layered deck.
        cluster.sort((a,b)=>Number(b.id==="rHQ")-Number(a.id==="rHQ") || a.idx-b.idx);
        const cx=cluster.reduce((s,o)=>s+o.q.x,0)/cluster.length;
        const cy=cluster.reduce((s,o)=>s+o.q.y,0)/cluster.length;
        const maxSize=Math.max(...cluster.map(o=>o.size));
        const n=cluster.length;
        const stackStep=Math.min(maxSize*.24, (maxSize*.68)/Math.max(1,n-1));
        const halfW=maxSize*.28 + ((n-1)*stackStep)/2;
        const halfH=maxSize*.48 + (n-1)*maxSize*.035;
        const anchorX=Math.max(halfW+6,Math.min(w-halfW-6,cx));
        const anchorY=Math.max(halfH+6,Math.min(h-halfH-6,cy-maxSize*.42));
        occupied.push([anchorX-halfW,anchorY-halfH,anchorX+halfW,anchorY+halfH]);
        cluster.forEach((token,rank)=>{
          const targetX=anchorX+(rank-(n-1)/2)*stackStep;
          const targetY=anchorY-rank*token.size*.065;
          token.x+=(targetX-token.x)*(1-turn);
          token.y+=(targetY-token.y)*(1-turn);
          token.stackDepth=-rank;
        });
      }else{
        const token=cluster[0];
        const {x,y,r,t,q,size}=token;
        const step=2*r+5;
        const slots=[0,1,-1,2,-2].map(n=>[x+n*step,y]);
        slots.push([x,y+size+10],[x-step,y+size+10],[x+step,y+size+10]);
        const offsets=token.route.offsets;
        let offset=offsets.get(token.id);
        if(!offset || Math.abs(offset.size-size)>2){
          const [u,v]=slots.find(([u,v])=>u>r&&v>t&&u<w-r&&v<h-t&&!overlaps(u,v,r,t)) || [x,y];
          offset={dx:u-x,dy:v-y,size};
          offsets.set(token.id,offset);
        }
        const u=x+offset.dx,v=y+offset.dy;
        occupied.push([u-r,v-t,u+r,v+t]);
        token.x+=(u-x)*(1-turn);
        token.y+=(v-y)*(1-turn);
        if(Math.hypot(token.x-q.x,token.y+size*.41-q.y)>28){
          ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(token.x,token.y+size*.41);
          ctx.strokeStyle="#37210e";ctx.lineWidth=3;ctx.stroke();
          ctx.strokeStyle="#ffdf9e";ctx.lineWidth=1.4;ctx.stroke();
        }
      }
    }
  }
  const marching=travel>.015 && travel<.992 && running;
  for(const token of tokens.sort((a,b)=>(a.y-b.y) || (a.stackDepth-b.stackDepth))){
    const {image,id,red,x,y,size,frame,yaw,tx,ty,r,t,feature,route,generic,idx}=token;
    const state=route.tacticalState || "normal";
    const isNight=nightScene || state==="stealth";
    const isCombat=state==="combat" && phase>.72;
    const isSelected=feature===battle.selected;
    const drawX=x;
    const drawY=y;
    const baseAlpha=route.alpha!==undefined
      ? route.alpha
      : state==="feint" ? .78 : state==="stealth" ? .84 : 1;

    ctx.save();
    ctx.globalAlpha=baseAlpha;

    // Subtle march dust wake behind moving feet (skipped for stealth/feint).
    if(marching && state!=="stealth" && state!=="feint" && turn>.25){
      ctx.save();
      ctx.shadowColor="transparent";
      for(let d=1;d<=2;d++){
        const dist=size*(.22+.16*d);
        const px=x-tx*dist,py=y+size*.42-ty*dist;
        ctx.fillStyle=`rgba(238,214,162,${(.26-.09*d)*turn})`;
        ctx.beginPath();
        ctx.ellipse(px,py,r*(.46-.1*d),size*(.04-.008*d),0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Tactical state ground rings (HQ command halo, feint dashed ring, combat engagement pulse).
    if(id==="rHQ" || isSelected){
      ctx.save();
      ctx.shadowColor="transparent";
      ctx.strokeStyle=isSelected?"rgba(255,220,115,.92)":"rgba(246,208,118,.68)";
      ctx.lineWidth=isSelected?2.2:1.5;
      ctx.beginPath();
      ctx.ellipse(drawX,y+size*.42,r*1.16,size*.085,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    } else if(state==="feint"){
      ctx.save();
      ctx.shadowColor="transparent";
      ctx.setLineDash([4,3]);
      ctx.strokeStyle="rgba(255,230,173,.62)";
      ctx.lineWidth=1.2;
      ctx.beginPath();
      ctx.ellipse(drawX,y+size*.42,r*1.08,size*.072,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    } else if(isCombat){
      const pulse=.5+.5*Math.sin(elapsed*.009+idx);
      ctx.save();
      ctx.shadowColor="transparent";
      ctx.strokeStyle=red
        ? `rgba(232,64,44,${.42+.36*pulse})`
        : `rgba(56,128,196,${.40+.34*pulse})`;
      ctx.lineWidth=1.6;
      ctx.beginPath();
      ctx.ellipse(drawX,y+size*.42,r*(1.05+.22*pulse),size*(.072+.02*pulse),0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }

    // Night-march warm lantern pin-glow under Red Army feet.
    if(isNight && red){
      ctx.save();
      ctx.shadowColor="transparent";
      const glow=ctx.createRadialGradient(drawX,y+size*.36,1,drawX,y+size*.36,r*1.15);
      glow.addColorStop(0,"rgba(255,214,126,.46)");
      glow.addColorStop(1,"rgba(255,180,82,0)");
      ctx.fillStyle=glow;
      ctx.beginPath();
      ctx.arc(drawX,y+size*.36,r*1.15,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }

    // Ground shadow.
    ctx.fillStyle=isNight?"#121622a8":"#25170190";
    ctx.beginPath();
    ctx.ellipse(drawX+2,y+size*.42,r,size*.055,0,0,Math.PI*2);
    ctx.fill();

    if(generic){
      drawGenericToken(ctx,drawX,drawY,size,red,yaw,isSelected);
    }else{
      ctx.drawImage(image,144*frame,0,144,192,drawX-size*.375,drawY-size*.5,size*.75,size);
    }
    ctx.restore();
    badgeHits.push({x:drawX,y:drawY,r,t,feature,route});
  }
  ctx.restore();
}
