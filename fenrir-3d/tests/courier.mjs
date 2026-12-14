// Node 24. Load the actual skin with Three's GLTFLoader, mocking only the
// browser bitmap handle, then check gameplay and animated joint coordinates.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))
    return {shortCircuit:true,url:asset('vendor/'+(name==='three'?'three/three.module.js':name)).href};
  return next(name,ctx);
}});
const T=await import('three');
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {courier}=await import(asset('src/courier.js'));
const {navigation}=await import(asset('src/navigation.js'));
const {crowd}=await import(asset('src/crowd.js'));
const {hunt}=await import(asset('src/hunt.js'));
const {mischief}=await import(asset('src/mischief.js'));
const scene=new T.Scene(),c=crowd(scene,true);
globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>{
 const raw=new Uint8Array(await blob.arrayBuffer());
 assert.equal(raw[0],137);assert.equal(raw[19],12);
 return {width:12,height:1};
};
const bytes=readFileSync(asset('assets/courier07.glb'));
const model=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene;
const mesh=model.getObjectByName('Courier07');
assert(mesh.material.map&&mesh.material.metalnessMap&&mesh.material.emissiveMap);
assert.equal(mesh.skeleton.bones.length,17);
const cam=new T.PerspectiveCamera(45,390/844,.08,600),unit=new T.Group();
const hero=courier(scene,()=>0);
hero.bind(model);
const bone=name=>model.getObjectByName(name);
function sample(){
 scene.updateMatrixWorld(true);mesh.skeleton.update();mesh.computeBoundingBox();
 assert(mesh.skeleton.boneMatrices.every(Number.isFinite));
 const box=mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
 assert(Math.abs(box.min.y)<.017,'ground contact '+box.min.y);
 assert(Math.abs(box.getCenter(new T.Vector3()).z-hero.position.z)<.65);
 return box;
}
hero.animate(.02,unit.position);
const rest=sample();
assert(rest.max.y>1.74&&rest.max.y<1.81);
console.log('skin and rest pose',rest.min.toArray(),rest.max.toArray());
class Element extends EventTarget{
 classList={toggle(k,on){this[k]=on;},remove(k){delete this[k];},contains(k){return !!this[k];}};
 firstElementChild={style:{}};
 setAttribute(){}
 setPointerCapture(){}
 getBoundingClientRect(){return {width:100,height:100,left:0,top:0};}
}
const ui=new Map();
globalThis.window=new Element();
globalThis.matchMedia=()=>({matches:true});
globalThis.document=Object.assign(new Element(),{
 querySelectorAll:()=>[],
 getElementById(id){if(!ui.has(id))ui.set(id,new Element());return ui.get(id);}
});
const state={hero,unit,camLerp:{},shakeOffset:new T.Vector3(),surface:()=>0,cars:[],showScale:true};
const canvas=new Element(), controls={target:new T.Vector3()};
const nav=navigation({camera:cam,canvas,controls,state});
nav.startActor();
const frame=(dt,feet=[])=>{
 nav.update(dt);
 nav.settle(state.paused?0:dt,feet,feet.map(f=>f.position),{scale:1,foot:1,toe:1});
 cam.updateMatrixWorld();
};
const key=(type,code)=>window.dispatchEvent(Object.assign(new Event(type),{code}));
const click=id=>ui.get(id).onclick();
frame(1/60);
assert(nav.thirdPerson&&hero.root.visible);
for(const aspect of [320/750,390/844,16/9,844/390]){
 cam.aspect=aspect;cam.updateProjectionMatrix();
 for(const p of [new T.Vector3(0,.03,22),new T.Vector3(0,1.77,22),new T.Vector3(0,29.8,0)]){
  p.project(cam);assert(Math.abs(p.y)<.79&&Math.abs(p.x)<.9,'out of frame '+p.toArray());
 }
}
click('viewPerson');frame(1/60);
assert(!hero.root.visible&&cam.position.y===1.7&&cam.position.z===22);
assert.equal(cam.fov,72);
key('keydown','KeyV');frame(1/60);
assert(hero.root.visible&&nav.thirdPerson);
const stick=ui.get('stick');
stick.onpointerdown({pointerId:1,clientX:50,clientY:16});
canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{pointerId:2,button:0,clientX:120,clientY:0}));
canvas.dispatchEvent(Object.assign(new Event('pointermove'),{pointerId:2,clientX:132,clientY:0}));
frame(.1);
assert(hero.position.z<21.7&&cam.rotation.y<0);
for(const [obj,type,pointerId] of [[stick,'pointercancel',1],[canvas,'lostpointercapture',2]])obj.dispatchEvent(Object.assign(new Event(type),{pointerId}));
const before=hero.position.clone();
for(const event of ['resize','orientationchange','blur']){
 stick.onpointerdown({pointerId:4,clientX:50,clientY:13});
 window.dispatchEvent(new Event(event));frame(.1);assert(hero.position.equals(before));
}
document.dispatchEvent(new Event('fullscreenchange'));
frame(.1);assert(hero.position.equals(before));
frame(.1);assert(hero.position.equals(before));
nav.leave();nav.resetActor();nav.startActor();
for(const hz of [30,60,120]){
 nav.resetActor();nav.startActor();
 key('keydown','KeyW');key('keydown','ShiftLeft');
 for(let i=0;i<hz;i++){
   frame(1/hz);
   if(i%6===0)sample();
 }
 key('keyup','KeyW');key('keyup','ShiftLeft');
 assert(Math.abs(hero.position.z-17.5)<.001);
 state.paused=true;key('keydown','KeyA');frame(.1);assert(Math.abs(hero.position.x)<.001);key('keyup','KeyA');state.paused=false;
 hero.signal();
 for(let i=0;i<hz;i++)frame(1/hz);
 sample();assert(bone('ElbowR').getWorldPosition(new T.Vector3()).y>1.37);
 const foot=new T.Object3D(),toes=new T.Object3D();
 foot.name='FootL';toes.name='ToesL';toes.position.z=3;foot.add(toes);
 foot.position.set(0,10,hero.position.z-1.52);
 for(let i=0;i<hz/2;i++)frame(1/hz,[foot]);
 assert(!hero.shield&&Math.abs(hero.position.z-17.5)<.001);
 foot.position.y=2.55;
 const npc=c.people[0];npc.root.position.copy(hero.position);npc.dead=false;
 const deaths=c.stats.deaths;
 c.strike(foot.position,toes.getWorldPosition(new T.Vector3()),1,1,1,false,1);
 assert(npc.dead&&c.stats.deaths===deaths+1&&!c.peace);
 hero.impact(hero.position,1,1);
 frame(1/hz,[foot]);
 assert(hero.shield&&hero.root.visible);
 for(let i=0;i<hz*2;i++){
  frame(1/hz,[foot]);if(i%8===0)sample();
 }
 assert(!hero.shield&&Math.abs(hero.position.x)>2.5);
 key('keydown','KeyW');frame(.05);key('keyup','KeyW');
 assert(hero.position.z<17.5);
 console.log(hz,'Hz • jog, signal, impact, shield exit and movement OK');
}
const ai=hunt(c.people,false);
ai.decide(unit.position,0,1,4.48,false);
assert(ai.marked&&ai.marked.root!==hero.root);
const brain=mischief([],null,()=>false,()=>{});
brain.call(hero.root);assert(brain.calling);
// Two planted feet shoulder to shoulder, with the closest exit obstructed.
hero.reset();state.cars=[{x:2.8,z:22},{x:0,z:25.65}];
const soles=[-.65,.65].map(x=>{
 const f=new T.Object3D(),t=new T.Object3D();
 f.name='FootR';f.position.set(x,2.55,20.48);
 t.name='ToesR';t.position.z=3;f.add(t);return f;
});
nav.resetActor();nav.startActor();
for(let i=0;i<180;i++){
 frame(1/60,soles);
 for(const car of state.cars){
   assert(Math.abs(car.x-hero.position.x)>=1.2 || Math.abs(car.z-hero.position.z)>=2.55);
 }
}
console.log("two sole",hero.position.toArray(),hero.shield);
assert(!hero.shield);
for(const f of soles){
 const pos=hero.position;
 assert(((pos.x-f.position.x)/2.53)**2+((pos.z-22)/3.28)**2>=1);
}
nav.leave();frame(1/60);assert(hero.root.visible);
nav.resetActor();assert(!hero.shield&&hero.position.z===22);

console.log('camera framing, input cancel, NPC isolation and reset PASS');
state.under={point:new T.Vector3(0,0,22),yaw:0};
nav.stage(state.under);
key('keydown','KeyW');frame(.2,soles);
assert(!nav.thirdPerson&&!hero.root.visible&&hero.position.z===22&&hero.position.x===0);
state.under=null;nav.release();
key('keydown','KeyW');frame(.2);
assert(hero.position.z<22);
console.log('Underfoot pin and free movement recovery PASS');
