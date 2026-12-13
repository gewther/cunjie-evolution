import * as T from 'three';

// Bounded pools shared by all impacts and drag samples.
export function scuffs(scene,heightAt=()=>0){
  const dummy=new T.Object3D(),color=new T.Color();
  function batch(capacity,opacity){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
      transparent:true,opacity,depthWrite:false
    }),capacity);
    mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=2;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    let cursor=0;
    const slots=Array.from({length:capacity},()=>({age:0,life:0}));
    return {mesh,slots,add(data){
      Object.assign(slots[cursor],data,{age:0});
      cursor=(cursor+1)%capacity;
    }};
  }
  const lines=batch(128,.78),chips=batch(72,.91);
  function burst(p,k,wet,n){
    for(let i=0;i<n;i++){
      const a=Math.random()*Math.PI*2;
      const speed=(2+Math.random()*5)*Math.sqrt(k);
      const size=(.045+Math.random()*.105)*k;
      chips.add({x:p.x+Math.sin(a)*k,z:p.z+Math.cos(a)*k,vx:Math.sin(a)*speed,vz:Math.cos(a)*speed,
        vy:2+Math.random()*4,wet,size,life:1.3,color:wet?0x9fdbef:i%2?0x615c54:0xd7c7a8});
    }
  }
  function hit(p,k,wet,splash=false){
    if(splash){burst(p,k,true,52);return;}
    burst(p,k,wet,24);
    for(let i=0;i<9;i++){
      let a=i*2.4,x=p.x,z=p.z;
      for(let j=0;j<3;j++){
        a+=Math.random()-.5;
        const d=(.6+Math.random()*.9)*k;
        const dx=Math.cos(a)*d,dz=-Math.sin(a)*d;
        lines.add({x:x+dx/2,z:z+dz/2,yaw:a,w:d+.035,d:(.095-j*.029)*k,life:20,color:wet?0x030910:0x403d39});
        x+=dx;z+=dz;
      }
    }
  }
  function drag(a,b,k,wet,yaw,pull=false,power=1,priorYaw=yaw){
    // Follow the actual toe lanes on a rake and the edges of the sole on a roll.
    const sin=Math.sin(yaw),cos=Math.cos(yaw),ps=Math.sin(priorYaw),pc=Math.cos(priorYaw);
    const tracks=pull?3:4;
    for(let j=0;j<tracks;j++){
      const side=pull?(j-1)*.91*k:0;
      const front=pull?3.95*k:(j*1.29-.56)*k;
      const x=a.x+side*pc+front*ps,z=a.z-side*ps+front*pc;
      const dx=b.x+side*cos+front*sin-x,dz=b.z-side*sin+front*cos-z;
      lines.add({x:x+dx*.5,z:z+dz*.5,yaw:Math.atan2(-dz,dx),
        w:Math.hypot(dx,dz)+.055*k,d:(.062+.108*power)*k,life:8+7*power,
        color:wet?0x7899a9:0x51483d});
    }
    burst({x:b.x+sin*(pull?3.95:1.4)*k,z:b.z+cos*(pull?3.95:1.4)*k},k,wet,Math.ceil(4*power));
  }
  function update(dt){
    for(const {mesh,slots} of [lines,chips]){
      mesh.count=0;
      for(const s of slots){
        if(s.age>=s.life)continue;
        s.age+=dt;
        if(s.age>=s.life)continue;
        const t=s.age;
        if(mesh===lines.mesh){
          const dx=Math.cos(s.yaw)*s.w*.5,dz=-Math.sin(s.yaw)*s.w*.5;
          const l=heightAt(s.x-dx,s.z-dz),r=heightAt(s.x+dx,s.z+dz);
          dummy.position.set(s.x,.027+(l+r)/2,s.z);
          dummy.rotation.set(0,s.yaw,Math.atan2(r-l,s.w),'YXZ');
          dummy.scale.set(s.w,.004,s.d*Math.min(1,(s.life-t)/4));
        }else{
          const y=.09+s.vy*t-6*t*t;
          if(y<0){s.life=0;continue;}
          dummy.position.set(s.x+s.vx*t,y,s.z+s.vz*t);
          dummy.rotation.set(t*6,t*3,0);
          dummy.scale.set(s.size,s.size*(s.wet?2:.82),s.size);
        }
        dummy.updateMatrix();
        mesh.setColorAt(mesh.count,color.setHex(s.color));
        mesh.setMatrixAt(mesh.count++,dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  return {hit,drag,update,clear(){for(const pool of [lines,chips])for(const s of pool.slots)s.life=0;update(0);}};
}

// Cover the toe arc as well as the ankle path. Stats count only the
// original landing. Dust and scuff density depend on distance, not FPS.
export function sweepSole(from,to,toe,s,g,size,crowd,fx,wet){
  const k=size.scale*size.foot;
  const yaw=Math.atan2(toe.x-to.x,toe.z-to.z);
  const delta=Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw));
  const path=Math.hypot(to.x-from.x,to.z-from.z)+Math.abs(delta)*5.5*k;
  const steps=Math.max(1,Math.ceil(path/(.2*k)));
  const travel=to.clone().sub(from).divideScalar(steps);
  const a=new T.Vector3(),tip=new T.Vector3();
  let hits=0;
  for(let i=1;i<=steps;i++){
    const angle=s.yaw+delta*i/steps;
    a.lerpVectors(from,to,i/steps);
    tip.set(Math.sin(angle),0,Math.cos(angle)).add(a);
    if(path>1e-6)hits+=crowd.strike(a,tip,size.scale,size.foot,size.toe||1,true,s.power,travel);
    const distance=Math.hypot(a.x-s.mark.x,a.z-s.mark.z)/k+3.4*Math.abs(angle-s.markYaw);
    if(distance>=.32||(g>=1&&i===steps&&distance>.025)){
      fx.drag(s.mark,a,k,wet,angle,s.kind==='pull',s.power,s.markYaw);
      s.mark.copy(a);s.markYaw=angle;
    }
  }
  s.yaw+=delta;
  return hits;
}
