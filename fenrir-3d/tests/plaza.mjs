import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {plazaScene}=await import(asset('src/plaza.js'));
const {hunt}=await import(asset('src/hunt.js'));
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
const group=plazaScene();
for(const o of group.children){
  o.geometry.computeBoundingSphere();
  assert(Number.isFinite(o.geometry.boundingSphere.radius));
}
const actors=[{root:{position:new T.Vector3(-2,0,4)}},{root:{position:new T.Vector3(0,0,21)}}];
const ai=hunt(actors);
const choose=brake=>ai.decide(new T.Vector3(),0,1,4.48,brake);
assert(!choose(true).strike);
assert.equal(choose(false).strike,actors[0]);
actors[0].dead=true;
assert(choose(false).forward>0);
actors[1].dead=true;
assert.equal(choose(false).forward,0);
assert(!ai.marked);
console.log('plaza geometry, brake, attack and retarget PASS');
