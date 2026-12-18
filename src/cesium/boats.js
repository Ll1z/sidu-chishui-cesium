// 物件仅在二郎滩微缩沙盘中显示，不代表实测阵位。
export function furnishBank(add, local, orient) {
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
  // Narrow timber cargo boat with raised ends, ribs, cargo and a pole.
  function boat(x,z) {
    const row=[[-16,.15,6],[-11,3.7,4.2],[-6,4.4,3.7],[6,4.4,3.7],[12,3.5,4.5],[16,.15,6]];
    const face=(points,color)=>add({polygon:{
      hierarchy:new C.PolygonHierarchy(points.map(([a,b,c])=>local(x+a,z+b,c))),
      perPositionHeight:true,arcType:C.ArcType.NONE,material:C.Color.fromCssColorString(color)
    }});
    for(let i=1;i<row.length;i++){
      const [a,b,c]=row[i-1],[d,e,f]=row[i];
      for(const side of [-1,1]){
        face([[a,b*side,c],[d,e*side,f],[d,e*side*.64,1],[a,b*side*.64,1]],i%2?"#673922":"#79462b");
        face([[a,b*side,c],[d,e*side,f],[d,e*side,f-.42],[a,b*side,c-.42]],"#e0aa61");
      }
      face([[a,b*.85,2.4],[d,e*.85,2.4],[d,-e*.85,2.4],[a,-b*.85,2.4]],"#422b1c");
    }
    for(const a of [-9,-5,0,5,9])box(x+a,z,3.35,.56,7,.4,"#bc8047");
    for(let i=0;i<3;i++)for(let j=-1;j<2;j++)
      sack(x-3.7+i*3.4,z+j*1.95,3.96,j*3,i%2?"#dbc591":"#bea77a");
    box(x+8,z,6,.45,.45,9,"#663f27");
    box(x-1,z-3.5,4.4,19,.35,.35,"#d5a461",-6);
  }
  boat(-40,19);
  boat(52,-12);
  // Alternating seams keep the stacked sacks legible in a low oblique view.
  for(let level=0;level<3;level++)for(let i=0;i<7-level;i++) {
    const j=i+level*.5;
    sack(-27+j*3,-68+Math.sin(j*.6)*2,.55+level*.93, -18*Math.cos(j*.6),
      (i+level)%2?"#afa077":"#c1ae82");
  }
  for(const end of [-1,1])for(let i=0;i<9;i++)
    box(0,end*(56+i*1.65),6-i*.64,6.45,1.72,.64,i%2?"#935c36":"#c1864b");
}
