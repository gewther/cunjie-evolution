import assert from 'node:assert/strict';
import {T,asset,load} from './helpers/rig.mjs';
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {fitJaw}=await import(asset('src/jaw.js'));
const {fitHardware}=await import(asset('src/hardware.js'));
const {finish}=await import(asset('src/finish.js'));
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group(),camera=new T.PerspectiveCamera();
unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
const count=shell.geometry.index.count;
fitJaw(model);
const jaw=model.getObjectByName('Mandible');
assert.equal((count-shell.geometry.index.count)/3,49);
const armor=finish(),registered=new Set();
const mirror=camera.clone();
mirror.layers.enableAll();
const {root,update}=fitHardware(unit,model,{add(m){registered.add(m);armor.add(m);}},{getReflectionCamera:()=>mirror});
const get=name=>root.getObjectByName(name);
const metal=get('Machined');
assert(registered.has(metal.material));
assert.equal(shell.skeleton.bones.length,27);
const joints=new Map();
let tris=0;
for(const mesh of root.children){
  assert.equal(mesh.skeleton,shell.skeleton);
  assert(!Array.isArray(mesh.material)&&!mesh.geometry.groups.length);
  assert(!mesh.material.transparent||mesh.material.side===T.FrontSide);
  const a=mesh.geometry.attributes,bones=new Set();
  assert(a.position.count>0&&a.position.array.every(Number.isFinite));
  tris+=a.position.count/3;
  for(let i=0;i<a.position.count;i++){
    let sum=0;
    for(let k=0;k<4;k++){
      const w=a.skinWeight.getComponent(i,k);
      if(w>0)bones.add(mesh.skeleton.bones[a.skinIndex.getComponent(i,k)].name);
      sum+=w;
    }
    assert(Math.abs(sum-1)<.001);
  }
  joints.set(mesh.name,[...bones].sort());
}
assert(tris<=12000&&root.children.length<=10);
console.log('triangles',tris,'batches incl. Canvas',root.children.length);
for(const name of ['PulseRing','CoreRing','Sapphire','XM-048'])assert.deepEqual(joints.get(name),['Chest']);
assert.deepEqual(joints.get('JetHeat'),['ShoulderL','ShoulderR']);
assert.deepEqual(joints.get('CAUTION // HYDRAULIC'),['ShinL','ShinR']);
assert(joints.get('Scars').includes('ShoulderL')&&!get('Scars').visible);
assert.deepEqual(joints.get('01'),['ShoulderR']);
for(const name of ['ToesL','ToesR','ShinL','ShinR','FootL','FootR','Tail_02','Tail_03','Tail_04','Tail_05'])
  assert(joints.get('Machined').includes(name),name);

// Guard the bind-space silhouette independently of the camera and presets.
const bounds={Chest:new T.Box3(),Tail_05:new T.Box3()};
const {position,skinIndex,skinWeight}=metal.geometry.attributes;
const point=new T.Vector3();
for(let i=0;i<position.count;i++){
  if(skinWeight.getX(i)!==1)continue;
  const box=bounds[metal.skeleton.bones[skinIndex.getX(i)].name];
  if(box===bounds.Chest&&position.getZ(i)<4)continue; // Exclude the lateral ID plate.
  if(box)box.expandByPoint(point.fromBufferAttribute(position,i));
}
assert(bounds.Chest.max.z>4.36&&bounds.Chest.max.z<=4.62);
assert(bounds.Chest.getSize(point).x<=2.05);
assert(bounds.Tail_05.getSize(point).x<=1.17);
assert(bounds.Tail_05.min.y>.45&&bounds.Tail_05.min.y<.55);

const cyan=new T.Color(0x32eaff);
for(const q of [2,0,1,2]){
  armor.detail(q);update(camera,q,.016,cyan);
  assert.equal(root.visible,q>0);
}
camera.position.z=66;update(camera,2,0,cyan);assert.equal(metal.material.opacity,.5);
camera.position.z=72;update(camera,2,0,cyan);assert(!root.visible);
camera.position.z=10;
const core=get('CoreRing').material.color,jet=get('JetHeat').material.color;
update(camera,2,.1,cyan,0,'',true,true);
assert(core.b>core.r&&jet.b>2);
const pulse=get('PulseRing').material.color.clone();
update(camera,2,0,cyan);
assert(pulse.equals(get('PulseRing').material.color));
update(camera,2,.1,cyan,0,'',true,false,true);assert(jet.b>2);

for(const mesh of root.children)assert(mesh.layers.test(camera.layers)&&!mesh.layers.test(mirror.layers));
update(camera,2,1,cyan);assert(jet.b<.1);
update(camera,2,.1,cyan,0,'暴怒');assert(core.r>core.b&&jet.r>2);
update(camera,2,.1,cyan,1,'暴怒');assert(core.r>core.g&&core.g>1&&core.g>core.b);
const hot=core.r;
update(camera,2,.1,cyan,1,'',false);assert(core.r<hot);

const rig=bodyRig(unit),v=new T.Vector3();
for(const [name,values] of Object.entries(profiles)){
  rig.resize(values,()=>{});rig.apply();unit.updateMatrixWorld(true);
  const chest=new T.Box3();
  let lowest=Infinity;
  for(const mesh of [metal,get('Sapphire'),get('CoreRing'),get('PulseRing')]){
    const a=mesh.geometry.attributes;
    for(let i=0;i<a.position.count;i++){
      const joint=mesh.skeleton.bones[a.skinIndex.getX(i)].name;
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      if(joint==='Chest')chest.expandByPoint(v);
      if(joint.startsWith('Toes'))lowest=Math.min(lowest,v.y);
    }
  }
  assert(lowest>.19*unit.scale.y,name+' claw height '+lowest);
  for(let i=0;i<=40;i++){
    jaw.userData.articulate(i/40);
    jaw.updateWorldMatrix(true,true);
    assert(!new T.Box3().setFromObject(jaw,true).intersectsBox(chest),name+' jaw '+i);
  }
  jaw.userData.articulate(0);rig.restore();
}
console.log('V73 hardware PASS');
