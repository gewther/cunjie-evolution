// Node 24+, run with node tests/appeal.mjs from the checkout.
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
for(const hz of [30,60,120]){
 const group=new T.Group(),c=crowd(group,true);
 const [actor]=c.people;
 const meshes=dress(group,c.people,new Uint8Array(readFileSync(asset('assets/crew.bin'))).buffer);
 const unit=new T.Vector3(0,0,0),foot=new T.Vector3(0,10,0);
 actor.root.position.set(11,0,0);
 for(let style=0;style<3;style++){
   actor.root.position.set(11,0,0);actor.cooldown=actor.panic=0;
   assert(c.update(1/hz,unit,[foot]));
   assert.equal(actor.appeal.style,style);
   const z=actor.root.position.z;
   for(let i=1;i<hz;i++)c.update(1/hz,unit,[foot]);
   assert.equal(z,actor.root.position.z);
   const a=actor.appeal.age;
   c.update(0,unit,[foot]);assert.equal(actor.appeal.age,a);
   meshes[0].skeleton.update();meshes[0].computeBoundingBox();
   assert(Number.isFinite(meshes[0].boundingBox.max.y));
   assert(actor.hip.position.y<.87);
   for(let i=0;i<2*hz;i++)c.update(1/hz,unit,[]);
   assert(!actor.appeal&&actor.panic>0&&actor.root.position.z!==z);
   assert(actor.limbs.every(l=>l.arm.rotation.z===0&&l.elbow.rotation.z===0));
 }
 c.clearReactions();c.peace=true;c.update(.05,unit,[foot]);assert(!actor.appeal);
 c.peace=false;actor.locked=true;c.update(.05,unit,[foot]);assert(!actor.appeal);
 actor.locked=false;actor.root.position.set(0,0,1);
 c.update(.05,unit,[foot]);assert(!actor.appeal);
 actor.root.position.set(11,0,0);c.update(.05,unit,[foot]);assert(actor.appeal);
 actor.locked=true;c.update(.05,unit,[foot]);assert(!actor.appeal);
 console.log(hz,'Hz reactions, interruption and recovery PASS');
}
