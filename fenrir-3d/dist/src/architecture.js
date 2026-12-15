import * as T from 'three';

// Street coordinates in metres. Bake the building and its fittings together so
// occlusion, tremors and map switches cannot detach the upper storeys.
const cube=new T.BoxGeometry(), drum=new T.CylinderGeometry(.5,.5,1,12);
const types=['works','terrace','office','office','terrace','works','office','terrace'];
export function architecture([x,,w,h,d],id){
  const type=types[id],side=-Math.sign(x),front=side*w/2;
  const floors=Math.round(h/3.3),pitch=h/floors;
  const steel=0x344754,stone=0x97a7ac,slate=0x1b2a39,trim=0xb9c6c5;
  const accent=[0xcc6934,0x497773,0x597b91,0xa08555,0x994d39,0xd79c43,0x477086,0x988572][id];
  const p=[],n=[],uv=[],colors=[],indices=[];
  const point=new T.Vector3(),tint=new T.Color();
  function part(color,a,b,c,sx,sy,sz,angle=0,shape=cube){
    const base=p.length/3,cs=Math.cos(angle),sn=Math.sin(angle);
    tint.setHex(color);
    const {position,normal}=shape.attributes;
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i);
      p.push(a+sx*point.x,b-h/2+sy*point.y*cs-sz*point.z*sn,c+sy*point.y*sn+sz*point.z*cs);
      point.fromBufferAttribute(normal,i);
      n.push(point.x,point.y*cs-point.z*sn,point.y*sn+point.z*cs);
      colors.push(tint.r,tint.g,tint.b);
      if(base===0){
        const span=point.x?d:w;
        uv.push(cube.attributes.uv.getX(i)*Math.round(span/2.55)/8,cube.attributes.uv.getY(i));
      }else uv.push(0,0);
    }
    for(const i of shape.index.array)indices.push(base+i);
  }
  part(slate,0,h/2,0,w,h,d);
  // Move roof and soffit behind all four window walls for two material groups.
  indices.push(...indices.splice(12,12));
  const face=(color,out,y,z,depth,height,width,angle)=>part(color,front+out*side,y,z,depth,height,width,angle);
  part(steel,0,h+.14,0,w+.46,.28,d+.46);
  for(const s of [-1,1]){
    part(stone,0,h+.45,s*(d/2-.1),w,.36,.2);
    part(stone,s*(w/2-.1),h+.45,0,.2,.36,d-.4);
  }
  if(type==='works'){
    // Three north-light monitors with vertical glazing and a sloping zinc roof.
    const run=(d-2)/3,rise=1.85,angle=Math.atan2(rise,run);
    for(let i=-1;i<=1;i++){
      const z=i*run;
      face(accent,-1,h+.94+rise/2,z+run/2-.08,.16,rise,.16);
      part(steel,0,h+.61,z,w-2,.66,run-.03);
      part(0x52849a,0,h+.94+rise/2,z+run/2-.08,w-2,rise,.14);
      part(stone,0,h+.94+rise/2,z,w-1.6,.18,Math.hypot(run,rise),-angle);
      for(const s of [-1,1]){
        part(steel,s*(w/2-1),h+.94+rise/2,z,.17,.25,Math.hypot(run,rise),-angle);
      }
    }
    for(let j=-2;j<=2;j++)face(steel,.17,h/2+1.91,j*(d-.7)/4,.42,h-3.82,.38);
    for(let j=1;j<=2;j++){
      const y=h-2*pitch+(j-1)*pitch;
      face(accent,.23,y,0,.52,.32,d+.1);
    }
  }else if(type==='terrace'){
    part(steel,-side*w*.21,h+1.94,-2,4,3.32,5);
    part(trim,-side*w*.21,h+3.67,-2,4.42,.2,5.42);
    for(let f=2;f<floors;f++){
      for(const s of [-1,1]){
        const z=s*d*.286,span=d*.35;
        face(stone,.63,f*pitch,z,1.32,.24,span);
        face(accent,1.21,f*pitch+.49,z,.13,.8,span);
        face(trim,1.21,f*pitch+1,z,.15,.09,span);
        for(const end of [-1,1])face(steel,.6,f*pitch+.55,z+end*(span-.14)/2,1.21,.94,.14);
      }
    }
  }else{
    const top=h+2.9;
    part(steel,0,h+1.45,0,w*.62,2.42,d*.64);
    part(accent,0,top-.17,0,w*.68,.34,d*.7);
    for(let j=-3;j<=3;j++)face(stone,.28,(top+3.9)/2,j*(d-.6)/6,.67,top-3.9,.19);
    face(steel,.31,top,0,.74,.5,d);
    for(const end of [-1,1]){
      const rise=h-4,run=w-.4;
      part(stone,0,4+rise/2,end*(d/2+.2),w+.3,.43,.49);
      for(const s of [-1,1]){
        // Brace the return walls in the XY plane using a stack-free rotation.
        const start=p.length;
        part(accent,0,4+rise/2,end*(d/2+.2),Math.hypot(run,rise),.39,s>0?.33:.37);
        const ca=run/Math.hypot(run,rise),sa=s*rise/Math.hypot(run,rise);
        for(let k=start;k<p.length;k+=3){
          for(const a of [p,n]){
            const y0=a===p?2:0,u=a[k],v=a[k+1]-y0;
            a[k]=u*ca-v*sa;a[k+1]=y0+u*sa+v*ca;
          }
        }
      }
    }
  }
  const low=indices.length;
  // Secondary fittings are culled as one contiguous range on low quality.
  if(type==='terrace'){
    for(const z of [2.4,5]){
      part(steel,0,h+1.48,z,2,2.4,2,0,drum);
      for(const y of [.51,1.65,2.64])part(trim,0,h+y,z,2.11,.12,2.11,0,drum);
    }
  }else if(type==='works'){
    for(let j=-1;j<=1;j++){
      const z=j*(d-2)/3;
      for(const s of [-1,1])part(steel,s*w*.19,h+1.85,z+(d-2)/6-.17,.12,1.85,.17);
    }
  }else{
    for(let j=-2;j<=2;j++)face(trim,-w*.19,h+1.45+j*.34,0,.21,.15,d*.55);
    part(slate,0,h+5,0,.18,4.2,.18);
    part(accent,0,h+7.16,0,.27,.26,.27);
  }
  for(let f=2;f<floors;f++)for(const s of [-1,1]){
    part(steel,0,f*pitch,s*(d/2+.09),w,.17,.18);
  }
  const geo=new T.BufferGeometry();
  geo.parameters={width:w,height:h,depth:d};
  geo.userData={type,low};
  for(const [key,array,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',colors,3]])
    geo.setAttribute(key,new T.Float32BufferAttribute(array,size));
  geo.setIndex(indices);
  geo.addGroup(0,24,0);geo.addGroup(24,indices.length-24,1);
  return geo;
}
