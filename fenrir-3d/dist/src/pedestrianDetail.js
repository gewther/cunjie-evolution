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
  // Use a generous envelope for arm swing, umbrellas and between-frame
  // movement. Mirror-only figures must still populate the puddle pass.
  const frustum=new T.Frustum(),vp=new T.Matrix4(),sphere=new T.Sphere();
  function visibility(camera,mirror){
    if(camera){
      camera.updateWorldMatrix(true,false);
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for(const p of people){
      let visible=true;
      if(camera&&!p.locked){
        sphere.center.copy(p.root.position);
        sphere.center.y+=.95;
        sphere.radius=p.dead?4.8:2.1;
        visible=frustum.intersectsSphere(sphere);
        if(!visible&&mirror){
          sphere.center.y=-.04-sphere.center.y;
          visible=frustum.intersectsSphere(sphere);
        }
      }
      if(p.consumed)visible=false;
      p.culled=!visible;
      if(p.rig)p.rig.visible=visible;
    }
  }
  function select(dt,camera,mirror){
    visibility(camera,mirror);
    if(!pool.length)return;
    elapsed+=dt;
    if(elapsed<.15)return;
    elapsed=0;
    if(camera){camera.getWorldPosition(origin);camera.getWorldDirection(facing);}
    // Below the projected size cutoff, the shared body parts are cheaper.
    // Keep the existing distance bias to avoid toggling near the boundary.
    const range=camera&&!solo ? .88*camera.projectionMatrix.elements[5]/(level===0?.065:level===1?.046:.032) : Infinity;
    for(const p of order){
      const pos=p.root.position;
      const behind=p.culled||camera&&(pos.x-origin.x)*facing.x+(pos.z-origin.z)*facing.z< -2;
      p.rank=(behind?1e5:0)+pos.distanceToSquared(origin)*(p.detail?.84:1);
      p.detail=false;p.rig=null;
    }
    order.sort((a,b)=>a.rank-b.rank);
    const budget=level===0?Math.ceil(cap*.5):cap;
    pool.forEach((mesh,i)=>{
      const p=order[i];
      mesh.visible=i<budget&&p.rank<Math.min(1e5,range*range);
      if(!mesh.visible)return;
      p.detail=true;p.rig=mesh;mesh.material=p.suit;
      mesh.skeleton.bones=p.joints;
    });
  }
  return {load,select,setLevel(value){level=value;elapsed=1;}};
}
