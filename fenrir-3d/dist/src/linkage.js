import {soleSuspension} from './sole.js';
import * as T from 'three';

// The add-on's identity-bind joints sit in model space. Copy the source skin's
// transforms, including the adjusted inverse binds used by the body editor.
export function linkage(unit,model,hardware,heightAt=()=>0){
  let skin,mesh;
  model.traverse(o=>{
    if(o.isSkinnedMesh&&o.skeleton.getBoneByName('ShinL'))skin=o.skeleton;
  });
  hardware.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});
  const joints=mesh.skeleton;
  const inverse=new T.Matrix4();
  const part=name=>{
    const bone=joints.getBoneByName(name);
    bone.matrixAutoUpdate=false;
    return bone.matrix;
  };
  function mount(source,name){
    const bone=skin.getBoneByName(source);
    const index=skin.bones.indexOf(bone);
    const matrix=part(name);
    return ()=>{
      bone.updateWorldMatrix(true,false);
      return matrix.multiplyMatrices(inverse,bone.matrixWorld).multiply(skin.boneInverses[index]);
    };
  }
  function side(suffix,sign){
    const shin=mount('Shin'+suffix,'Cuff'+suffix);
    const foot=mount('Foot'+suffix,'Socket'+suffix);
    const toes=mount('Toes'+suffix,'Claw'+suffix);
    const barrel=part('Barrel'+suffix), ram=part('Ram'+suffix);
    const top=new T.Vector3(sign*5.84,3.04,-1.31), bottom=new T.Vector3(sign*6.55,1.42,1.11);
    const rest=bottom.clone().sub(top),length=rest.length();
    rest.normalize();
    const a=new T.Vector3(),b=new T.Vector3(),axis=new T.Vector3(),q=new T.Quaternion();
    const shift=new T.Matrix4(),orient=new T.Matrix4(),along=new T.Matrix4();
    const z=new T.Vector3(0,0,1);
    const basis=new T.Matrix4().makeRotationFromQuaternion(q.setFromUnitVectors(z,rest));
    const back=basis.clone().transpose();
    function fit(matrix,from,to,ratio){
      // Slide rigid parts past each other over the ordinary range. At the
      // extremes adjust axial length only, never the diameter of a seal.
      along.makeScale(1,1,ratio);
      matrix.makeTranslation(to).multiply(orient).multiply(basis).multiply(along).multiply(back)
        .multiply(shift.makeTranslation(-from.x,-from.y,-from.z));
    }
    return ()=>{
      a.copy(top).applyMatrix4(shin());
      b.copy(bottom).applyMatrix4(foot());
      toes();
      axis.subVectors(b,a);
      const span=axis.length()/length;
      orient.makeRotationFromQuaternion(q.setFromUnitVectors(rest,axis.normalize()));
      const sleeve=T.MathUtils.clamp(1,span*.91,span*1.18);
      fit(barrel,top,a,sleeve);
      // Use a fixed-length chrome rod while it fits between the gland and eye.
      const rod=T.MathUtils.clamp(1,(span-.47*sleeve)/.6075,(span-.15*sleeve)/.6075);
      fit(ram,bottom,b,rod);
    };
  }
  const left=side('L',1),right=side('R',-1);
  mesh.material.metalness=.56;
  mesh.material.roughness=.34;
  mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  hardware.visible=false;
  unit.add(hardware);
  const settle=soleSuspension(hardware,unit,heightAt);
  const point=new T.Vector3();
  return (camera,level,inspect=false)=>{
    unit.updateWorldMatrix(true,false);
    const distance=point.setFromMatrixPosition(unit.matrixWorld).distanceTo(camera.position)/unit.scale.x;
    const limit=(level===2?70:42)+(hardware.visible?4:0);
    hardware.visible=inspect||(level>0&&distance<limit);
    if(!hardware.visible)return;
    inverse.copy(unit.matrixWorld).invert();
    left();right();
    hardware.updateMatrixWorld(true);
    settle();
  };
}

// Follow one leg rather than jumping from side to side with every step.
export function legView(){
  const target=new T.Vector3(),pos=new T.Vector3(),offset=new T.Vector3();
  const pose={target,pos,fov:44};
  return (unit,ankle,side,size,aspect)=>{
    ankle.getWorldPosition(target);
    offset.set(0,.96,1.1*size.foot).multiplyScalar(size.scale).applyQuaternion(unit.quaternion);
    target.add(offset);
    const radius=size.scale*Math.max(12,10.5*size.foot/Math.max(.34,aspect),10*size.foot);
    pos.set(.94*side,.105,.325).multiplyScalar(radius).applyQuaternion(unit.quaternion).add(target);
    return pose;
  };
}
