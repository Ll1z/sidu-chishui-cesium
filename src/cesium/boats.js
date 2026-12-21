import { assetUrl } from "./assets.js";

// 物件仅在二郎滩微缩沙盘中显示，不代表实测阵位。
export function furnishBank(add, local, orient, riverZ) {
  const C=window.Cesium;
  const box=(x,z,y,w,d,h,material,heading=0)=>{
    const position=local(x,z,y);
    add({position,orientation:orient(heading,0,0,position),
      box:{dimensions:new C.Cartesian3(w,d,h),material:C.Color.fromCssColorString(material)}});
  };
  const sack=(x,z,y,heading,color)=>{
    const position=local(x,z,y);
    add({position,orientation:orient(heading,0,0,position),
      ellipsoid:{radii:new C.Cartesian3(1.65,.88,.64),stackPartitions:8,slicePartitions:12,
        material:C.Color.fromCssColorString(color)}});
  };
  // Boat origins are at the waterline. Keep the channel by the bridge clear.
  for(const [id,x,offset,heading,scale] of [
    [1,-69,23,-14,1.02], [2,55,-23,168,1.12],
    [3,-43,-22,178,.96], [4,42,24,-21,1.18],
  ]){
    const position=local(x,riverZ(x)+offset,1.55);
    add({position,orientation:orient(heading,0,0,position),
      model:{uri:assetUrl("assets/naval/fishboat-"+id+".glb"),scale,
        shadows:C.ShadowMode.DISABLED,allowPicking:false}});
  }
  // Alternating seams keep the stacked sacks legible in a low oblique view.
  for(let level=0;level<3;level++)for(let i=0;i<7-level;i++) {
    const j=i+level*.5;
    sack(-27+j*3,-68+Math.sin(j*.6)*2,.55+level*.93, -18*Math.cos(j*.6),
      (i+level)%2?"#afa077":"#c1ae82");
  }
  // Timber trestles carry both approach spans clear of the hulls.
  for(const z of [-54,-42,53]){
    for(const x of [-2.36,2.36]) box(x,z,2.55,.88,1.1,5.5,"#503828");
    box(0,z,5.54,7.1,1.35,.8,"#805534");
  }
  for(const end of [-1,1])for(let i=0;i<9;i++){
    const z=end*(56+i*1.65),height=6-i*.64;
    box(0,z,height,6.45,1.72,.64,i%2?"#935c36":"#ad7745");
    for(const x of [-2.42,2.42])box(x,z,(height-.32)/2,.59,1.65,height-.32,"#654127");
  }
}
