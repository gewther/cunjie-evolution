
// Pad centres in sole.js coordinates. Include the shoe around each tread.
// Project the actual Foot / Toes transforms after IK, including body edits.
const pads=[[0,.36,1.32,1.62],[.12,2.56,1.36,1.05],
  [-.61,4.04,.49,.96],[.26,4.15,.53,1.05],[1.26,3.95,.54,.94]];
export function footprint(leg,T,scale,shape){
  const sign=Math.sign(leg.home.x),v=new T.Vector3();
  const marks=pads.map(([x,z,w,d],i)=>{
    const bone=i<2?leg.foot:leg.toes;
    const size=scale*(shape.foot||1),length=size*(i<2?1:shape.toe||1);
    return {x,z,w:w*size,d:d*length,bone,anchor:new T.Vector3(),
      offset:new T.Vector3(sign*(.97014*x+.24254*z)*size,-leg.home.y,
        (.97014*z-.24254*x)*length),yaw:0};
  });
  const q=new T.Quaternion(),inverse=leg.rotation.clone().invert();
  // Toes have a different bind basis. Record the ankle-relative rest
  // transformation in createMotion, before any procedural toe articulation.
  return ()=>{
    for(const pad of marks){
      if(pad.bone===leg.toes){
        leg.toes.getWorldQuaternion(q).multiply(leg.toeBindInverse);
        v.copy(pad.offset).sub(leg.toeOffset);
      }else{
        leg.foot.getWorldQuaternion(q).multiply(inverse);
        v.copy(pad.offset);
      }
      v.applyQuaternion(q).add(pad.bone.getWorldPosition(pad.anchor));
      pad.x=v.x;pad.z=v.z;pad.y=v.y;
      v.set(sign*.24254,0,.97014).applyQuaternion(q);
      pad.yaw=Math.atan2(v.x,v.z);
    }
    return marks;
  };
}
export function clearance(p,marks){
  let distance=Infinity,height=Infinity;
  for(const m of marks){
    const x=p.x-m.x,z=p.z-m.z,c=Math.cos(m.yaw),s=Math.sin(m.yaw);
    const u=(x*c-z*s)/m.w,v=(x*s+z*c)/m.d;
    const gap=(Math.hypot(u,v)-1)*Math.min(m.w,m.d);
    distance=Math.min(distance,gap);
    if(gap<=0)height=Math.min(height,m.y);
  }
  return {distance,height};
}
