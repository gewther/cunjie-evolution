// Node 24+, run with node tests/linkage.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
import {createRequire} from 'node:module';
const {GLTFLoader}=await import(asset('vendor/three/addons/loaders/GLTFLoader.js'));
const {linkage,legView}=await import(asset('src/linkage.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {bodyRig,profiles}=await import(asset('src/body.js'));
// Use production GLBs and decoder in Node. Bitmap display is outside this test.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const require=createRequire(import.meta.url);
const D=await require('../dist/vendor/three/draco/gltf/draco_wasm_wrapper.js')({
  wasmBinary:readFileSync(asset('vendor/three/draco/gltf/draco_decoder.wasm'))
});
const loader=new GLTFLoader().setDRACOLoader({
  preload(){},
  decodeDracoFile(data,done,ids,types){
    const dec=new D.Decoder(),mesh=new D.Mesh(),g=new T.BufferGeometry();
    try{
      const status=dec.DecodeArrayToMesh(new Uint8Array(data),data.byteLength,mesh);
      assert(status.ok(),status.error_msg());
      for(const [key,id] of Object.entries(ids)){
        const attr=dec.GetAttributeByUniqueId(mesh,id);
        const width=attr.num_components(),bytes=4*width*mesh.num_points();
        const ptr=D._malloc(bytes);
        dec.GetAttributeDataArrayForAllPoints(mesh,attr,D.DT_FLOAT32,bytes,ptr);
        g.setAttribute(key,new T.BufferAttribute(new globalThis[types[key]](new Float32Array(D.HEAPU8.buffer,ptr,bytes/4)),width));
        D._free(ptr);
      }
      const bytes=mesh.num_faces()*12,ptr=D._malloc(bytes);
      dec.GetTrianglesUInt32Array(mesh,bytes,ptr);
      g.setIndex(new T.BufferAttribute(new Uint32Array(D.HEAPU8.buffer,ptr,bytes/4).slice(),1));
      D._free(ptr);
      done(g);
    }finally{D.destroy(mesh);D.destroy(dec);}
  }
});
const load=name=>loader.parseAsync(Uint8Array.from(readFileSync(asset('assets/'+name+'.glb'))).buffer,'');
const {scene:model,animations}=await load('fenrir_v3_rigged_web');
const {scene:hardware}=await load('linkage');
const unit=new T.Group(),camera=new T.PerspectiveCamera();
unit.add(model);
const {fitJaw}=await import(asset('src/jaw.js'));
const shell=model.getObjectByName('Fenrir_30m_Mesh');
const count=shell.geometry.index.count;
fitJaw(model);fitJaw(model);
const jaw=model.getObjectByName('Mandible'),liner=model.getObjectByName('JawLiner');
assert(jaw.parent.name==='Head'&&jaw.material===shell.material);
assert.equal(count-shell.geometry.index.count,jaw.geometry.attributes.position.count);
assert(jaw.geometry.attributes.position.count>60);
console.log('chin triangles',jaw.geometry.attributes.position.count/3);
assert.equal(model.getObjectByName('ChinGuard').parent,jaw);
assert.equal(model.getObjectByName('Optics').parent,jaw.parent);
const sample=new T.Vector3(),verts=jaw.geometry.attributes.position;
for(let step=0;step<=40;step++){
  jaw.userData.articulate(step/40);
  jaw.updateMatrix();
  for(let i=0;i<verts.count;i++){
    sample.fromBufferAttribute(verts,i).applyMatrix4(jaw.matrix);
    assert(sample.z>=2.12+verts.getZ(i)-1e-6,'chin retreats into collar');
  }
}
jaw.userData.articulate(0);
const rig=bodyRig(unit);
let pavement=()=>0;
const refresh=linkage(unit,model,hardware,(x,z)=>pavement(x,z));
const tread=hardware.getObjectByName('SoleTreads');
assert.equal(tread.skeleton.bones.length,10);
const pads=tread.skeleton.bones;
refresh(camera,2);
for(const pad of pads){
  assert.equal(pad.parent.name,(pad.name.includes('Toe')?'Claw':'Socket')+pad.name.slice(-1));
  assert(Math.abs(pad.position.y-.045)<.001);
}
// A raised patch under one toe must leave the opposite contact free.
pavement=(x,z)=>x>5.8&&z>2?.2:-.2;
refresh(camera,2);
assert.equal(hardware.getObjectByName('OuterToePadL').position.y,.105);
assert.equal(hardware.getObjectByName('InnerToePadL').position.y,0);
assert.equal(hardware.getObjectByName('OuterToePadR').position.y,0);
pavement=()=>0;
const mesh=hardware.getObjectByName('LowerLinkage');
assert(mesh.isSkinnedMesh&&mesh.geometry.attributes.color.normalized);
let main;
model.traverse(m=>{if(m.isSkinnedMesh&&m.skeleton.getBoneByName('FootL'))main=m.skeleton;});
console.log('triangles',mesh.geometry.index.count/3);
const V=T.Vector3;
const closeup=legView(),preview=new T.PerspectiveCamera();
let dimensions=profiles.标准;
function viewTest(suffix,side,points){
  for(const aspect of [390/844,844/390]){
    const pose=closeup(unit,unit.getObjectByName('Foot'+suffix),side,dimensions,aspect);
    preview.position.copy(pose.pos);
    preview.aspect=aspect;preview.fov=pose.fov;
    preview.lookAt(pose.target);preview.updateMatrixWorld();preview.updateProjectionMatrix();
    for(const anchor of points){
      const ndc=anchor.clone().project(preview);
      assert(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1&&Math.abs(ndc.z)<1,'mounts outside view');
    }
  }
}
function check(){
  refresh(camera,2);
  assert(hardware.visible);
  for(const pad of pads){
    assert(pad.position.y>=0&&pad.position.y<=.105);
    assert(pad.matrixWorld.elements.every(Number.isFinite));
  }
  unit.updateMatrixWorld(true);
  for(const [suffix,s] of [['L',1],['R',-1]]){
    const a=new V(5.84*s,3.04,-1.31),b=new V(6.55*s,1.42,1.11);
    const locate=(point,name)=>point.clone().applyMatrix4(hardware.getObjectByName(name+suffix).matrixWorld);
    const source=(point,name)=>{
      const bone=main.getBoneByName(name+suffix);
      return point.clone().applyMatrix4(main.boneInverses[main.bones.indexOf(bone)]).applyMatrix4(bone.matrixWorld);
    };
    const top=source(a,'Shin'),bottom=source(b,'Foot');
    assert(locate(a,'Barrel').distanceTo(top)<.0001);
    assert(locate(b,'Ram').distanceTo(bottom)<.0001);
    assert(locate(b,'Claw').distanceTo(source(b,'Toes'))<.0001);
    viewTest(suffix,s,[top,bottom]);
    const line=bottom.clone().sub(top),span=line.length();
    line.normalize();
    const lip=locate(a.clone().lerp(b,.508),'Barrel').sub(top);
    const rod=locate(a.clone().lerp(b,.3925),'Ram').sub(top);
    assert(lip.clone().cross(line).length()<.0001&&rod.clone().cross(line).length()<.0001);
    assert(rod.dot(line)>0&&lip.dot(line)>rod.dot(line)&&lip.dot(line)<span);
  }
}
for(const [name,values] of Object.entries(profiles)){
  let motion;
  rig.resize(values,size=>{dimensions=size;motion=createMotion(unit,()=>{},size);});
  const tick=(forward,turn)=>{
    motion.restore();rig.restore();rig.apply();
    motion.update(1/30,{forward,turn,plaza:true,run:true},false);
    check();
  };
  const person={root:new T.Group()};
  const crowd={people:[person],consume(n){n.locked=false;return true;}};
  for(const cancel of [true,false]){
    person.root.position.set(3,0,6).multiplyScalar(dimensions.scale);
    motion.command('devour',2,{crowd});
    for(let i=0;i<126;i++)tick(0,0);
    assert(jaw.rotation.x>.79&&liner.visible&&person.locked);
    assert(liner.geometry.attributes.position.array.every(Number.isFinite));
    const angle=jaw.rotation.x;
    motion.restore();motion.update(0,{turn:0,forward:0},false);
    assert.equal(jaw.rotation.x,angle);
    if(cancel)motion.cancel();
    else for(let i=0;i<68;i++)tick(0,0);
    assert(!motion.busy&&!person.locked&&!liner.visible&&jaw.rotation.x===0);
  }
  for(let i=0;i<60;i++)tick(1,.22);
  motion.command('double');
  for(let i=0;i<190;i++)tick(0,0);
  assert(!motion.busy);
  motion.command("leap",2,{turn:-1});
  for(let i=0;i<100;i++)tick(0,0);
  assert(!motion.busy);
  motion.cancel();rig.restore();
  unit.rotation.y=0;unit.position.set(0,0,0);
  console.log(name,'anchors and travel PASS');
}
rig.resize(profiles.标准,size=>{dimensions=size;});
const mixer=new T.AnimationMixer(model);
for(const clip of animations){
  mixer.clipAction(clip).play();
  for(let i=0;i<60;i++){mixer.update(clip.duration/60);check();}
  mixer.stopAllAction();
}
refresh(camera,0);assert(!hardware.visible);
refresh(camera,0,true);assert(hardware.visible);
camera.position.z=100;refresh(camera,2);assert(!hardware.visible);
camera.position.z=10;refresh(camera,1);assert(hardware.visible);
console.log('clips and distance/quality switching PASS');
