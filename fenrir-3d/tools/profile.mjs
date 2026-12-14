import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
const base='file://'+process.cwd()+'/dist/';
registerHooks({resolve(n,c,next){return n==='three'?{shortCircuit:true,url:base+'vendor/three/three.module.js'}:next(n,c)}});
const T=await import('three'),{crowd}=await import(base+'src/crowd.js');
globalThis.window={};
globalThis.fetch=async()=>({arrayBuffer:async()=>new Uint8Array(readFileSync('dist/assets/crew.bin')).buffer});
for(const [name,phone,x,y,z,aspect] of [['street',true,-14,1.7,28,.46],['wide',true,11,11,48,.46],['desktop',false,11,11,45,1.77]]){
 const group=new T.Group(),batch=crowd(group,phone);
 await new Promise(r=>setImmediate(r));
 batch.setDetail(phone?1:2);
 const camera=new T.PerspectiveCamera(name==='street'?72:48,aspect,.1,600),unit=new T.Vector3();
 camera.position.set(x,y,z);camera.lookAt(0,y+3,0);camera.updateMatrixWorld();
 const samples=[];let tris=0;
 for(let j=0;j<8;j++){
  let start=performance.now();
  for(let i=0;i<300;i++){
   batch.update(1/60,unit,[],1,null,true,camera);
   for(const m of group.children)if(m.isSkinnedMesh&&m.visible)m.skeleton.update();
   if(j)for(const m of group.children)if(m.visible)tris+=m.geometry.index.count/3*(m.isInstancedMesh?m.count:1);
  }
  if(j)samples.push((performance.now()-start)/300);
 }
 console.log(name,samples.sort((a,b)=>a-b)[3].toFixed(3),Math.round(tris/2100));
}
const {pavement}=await import(base+'src/damage.js');
for(const compact of [true,false]){
 const patch=pavement(new T.Mesh(new T.PlaneGeometry(140,160)),false,compact);
 const samples=[];
 for(let i=0;i<8;i++){
   const start=performance.now();
   for(let j=0;j<60;j++)patch.press({x:j%9-4,z:j%31-15},j*.4,1,1);
   if(i)samples.push((performance.now()-start)/60);
 }
 console.log('road',compact?'mobile':'desktop',samples.sort((a,b)=>a-b)[3].toFixed(3));
}
