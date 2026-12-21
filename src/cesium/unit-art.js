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

function marchUnits(overlay,items,occupied,w,h) {
  const {ctx,art,turn,badgeHits}=overlay;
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
  // Stable draw order and scale even as other routes enter the viewport.
  const order=new Map(overlay.routes.map((route,i)=>[route,i]));
  items.sort((a,b)=>order.get(a.route)-order.get(b.route));
  for(const {route,p,pos,at,end,ids,feature} of items){
    if(pos===null || !ids.length)continue;
    const q=at(p,pos),a=at(p,Math.max(0,pos-22)),b=at(p,Math.min(end,pos+22));
    const dx=b.x-a.x,dy=b.y-a.y;
    const yaw=7*turn*dx/(Math.hypot(dx,dy)||1);
    if(!turn || route.yaw===undefined || Math.abs(yaw-route.yaw)>.68)
      route.yaw=Math.round(yaw);
    const frame=8+route.yaw;
    const size=(small?60:overlay.routes.length>8?73:88)/Math.sqrt(1+.36*(ids.length-1));
    ids.forEach((id,i)=>{
      const image=art.get("T",id);
      if(!image || tokens.some(o=>o.id===id && o.destination===route.destination && turn<1))return;
      const x=q.x+(i-(ids.length-1)/2)*size*.54,y=q.y-size*.42;
      const r=size*.27,t=size*.48;
      tokens.push({image,id,q,x,y,size,frame,r,t,feature,route,
        destination:route.destination});
    });
  }
  // Only move off the route while turning at a congested destination.
  for(const token of tokens){
    if(turn===1)break;
    const {x,y,r,t,q,size}=token;
    const step=2*r+5;
    const direction=x<q.x?-1:1;
    const slots=[0,1,-1,2,-2,3,-3].map(n=>[x+n*step*direction,y]);
    slots.push([x,y+size+12],[x-step,y+size+12],[x+step,y+size+12]);
    // Store the offset, never the projected pixel coordinates. A camera
    // move can change label collisions every frame, but not the chosen side.
    const offsets=token.route.offsets;
    let offset=offsets.get(token.id);
    if(!offset || offset.size!==size){
      const [u,v]=slots.find(([u,v])=>u>r&&v>t&&u<w-r&&v<h-t&&!overlaps(u,v,r,t)) || [x,y];
      offset={dx:u-x,dy:v-y,size};
      offsets.set(token.id,offset);
    }
    const u=x+offset.dx,v=y+offset.dy;
    occupied.push([u-r,v-t,u+r,v+t]);
    token.x+=(u-x)*(1-turn);
    token.y+=(v-y)*(1-turn);
    if(u===x&&v===y)continue;
    ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(token.x,token.y+size*.41);
    ctx.strokeStyle="#37210e";ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle="#ffdf9e";ctx.lineWidth=1.4;ctx.stroke();
  }
  for(const token of tokens.sort((a,b)=>a.y-b.y)){
    const {image,x,y,size,frame,r,t,feature}=token;
    ctx.fillStyle="#25170190";
    ctx.beginPath();ctx.ellipse(x+2,y+size*.42,r,size*.055,0,0,Math.PI*2);ctx.fill();
    ctx.drawImage(image,144*frame,0,144,192,x-size*.375,y-size*.5,size*.75,size);
    badgeHits.push({x,y,r,t,feature,route:token.route});
  }
  ctx.restore();
}
