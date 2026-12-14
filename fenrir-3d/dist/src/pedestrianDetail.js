import * as T from 'three';
import {dress} from './crew.js';

// Reserve a small pool of skinned figures for close-ups. The rest share
// instanced body parts with the same joints, accessories and simulation.
export function pedestrianDetail(group,people,compact,solo){
  const cap=solo?1:compact?10:18;
  let pool=[],level=2,elapsed=0;
  const order=people.slice(),origin=new T.Vector3(),facing=new T.Vector3();
  function load(data){
    pool=dress(group,people.slice(0,cap),data);
    const suits=pool.map(m=>m.material);
    for(const p of people){
      p.joints=[p.hip,p.body,p.head,...p.limbs.flatMap(l=>[l.leg,l.knee,l.arm,l.elbow]),...p.limbs.map(l=>l.ankle)];
      p.suit=suits[p.variant%6];
    }
    elapsed=1;
  }
  function select(dt,camera){
    if(!pool.length)return;
    elapsed+=dt;
    if(elapsed<.15)return;
    elapsed=0;
    if(camera){camera.getWorldPosition(origin);camera.getWorldDirection(facing);}
    for(const p of order){
      const pos=p.root.position;
      const behind=camera&&(pos.x-origin.x)*facing.x+(pos.z-origin.z)*facing.z< -2;
      p.rank=(behind?1e5:0)+pos.distanceToSquared(origin)*(p.detail?.84:1);
      p.detail=false;
    }
    order.sort((a,b)=>a.rank-b.rank);
    const budget=level===0?Math.ceil(cap*.5):cap;
    pool.forEach((mesh,i)=>{
      const p=order[i];
      mesh.visible=i<budget&&p.rank<1e5;
      if(!mesh.visible)return;
      p.detail=true;mesh.material=p.suit;
      mesh.skeleton.bones=p.joints;
    });
  }
  return {load,select,setLevel(value){level=value;elapsed=1;}};
}
