// Node 24+, run with node tests/pressure.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {dress}=await import(asset('src/crew.js'));
const {crowd}=await import(asset('src/crowd.js'));
const up=new T.Vector3(),toe=new T.Vector3(0,0,3);
for(const hz of [30,60,120]){
  const group=new T.Group(),c=crowd(group,true);
  const meshes=dress(group,c.people,new Uint8Array(readFileSync(asset('assets/crew.bin'))).buffer);
  const [p,q]=c.people;
  p.root.position.set(0,0,2);
  q.root.position.set(4,0,2);
  assert.equal(c.strike(new T.Vector3(0,8,0),toe,1,1,1),0);
  assert.equal(c.strike(up,toe,1,1,1),1);
  for(let i=0;i<hz;i++)c.update(1/hz,up);
  meshes[0].computeBoundingBox();
  const box=meshes[0].boundingBox;
  console.log(hz,box.min.y,box.max.y);
  assert(box.min.y>=0&&box.max.y<.16);
  assert(!q.dead);
  assert.equal(c.stains.count,5);
  const travel=new T.Vector3(.3,0,0);
  assert.equal(c.strike(up,toe,1,1,1,true,1,travel),0);
  c.update(1/hz,up);
  assert(p.drag.x>0&&c.stats.deaths===1);
  c.stains.visible=false;c.update(.1,up);
  assert.equal(c.stains.count,0);
  c.stains.visible=true;c.update(.1,up);
  assert.equal(c.stains.count,5);
  c.update(23,up);assert.equal(c.stains.count,0);
}
function thickness(power,x){
  const c=crowd(new T.Group(),true);
  const p=c.people[0];
  p.root.position.set(x,0,2.68);
  assert.equal(c.strike(up,toe,1,1,1,false,power),1);
  c.update(.3,up);
  return p.press.scale.y;
}
assert(thickness(1,0)<thickness(1,1.5));
assert(thickness(1,0)<thickness(.56,0));
assert(thickness(.56,0)<thickness(.24,0));

const {initialMarks}=await import(asset('src/spatter.js'));
assert.equal(initialMarks('off','boost'),'off');
assert.equal(initialMarks(null,null),'boost');
assert.equal(initialMarks('on',null),'on');
for(const compact of [true,false]){
  const c=crowd(new T.Group(),compact),n=c.people.length;
  const camera=new T.PerspectiveCamera();
  camera.position.z=10;camera.updateMatrixWorld();
  c.surface(()=>-.12);
  c.setMarks('boost');
  for(const p of c.people)p.root.position.set(0,0,2);
  const tick=dt=>c.update(dt,up,[],1,null,true,camera);
  assert.equal(c.strike(up,toe,1,1,1),n);
  tick(.18);
  const m=c.stains,all=m.count;
  assert.equal(all,n*(compact?20:32));
  const ys=()=>Array.from({length:m.count},(_,i)=>m.instanceMatrix.array[16*i+13]);
  assert(Math.max(...ys())>.25);
  assert.equal(c.strike(up,toe,1,1,1,true,1,new T.Vector3(.8,0,0)),0);
  tick(.88);
  assert.equal(m.count,m.instanceMatrix.count);
  assert(ys().every(y=>Math.abs(y+.088)<.001));
  assert(m.instanceMatrix.array.every(Number.isFinite));
  c.setDetail(0);tick(.1);
  assert.equal(m.count,16*n);
  c.setMarks('off');assert(!m.visible&&m.count===0);
  c.setMarks('on');assert(m.visible&&m.count===n*5);
  c.setMarks('boost');tick(23);assert.equal(m.count,0);
  assert.equal(c.stats.deaths,n);
}
console.log('Spray flight, settlement, cap, drag, live settings and cleanup PASS');
