// Three.js scene integration without a GPU. Stub rasterization and IBL only.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))return {shortCircuit:true,url:new URL('../dist/vendor/'+(name==='three'?'three/three.module.js':name),import.meta.url).href};
  return next(name,ctx);
}});
const T=await import('three');
const {buildRainyCityScene}=await import('../dist/src/environment.js');
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromScene=()=>({texture:new T.Texture()});
T.PMREMGenerator.prototype.dispose=()=>{};
T.TextureLoader.prototype.load=(path,cb)=>{const tex=new T.Texture({});cb?.(tex);return tex;};
globalThis.fetch=async path=>({ok:true,arrayBuffer:async()=>new Uint8Array(readFileSync(new URL(path))).buffer});
const ctx=new Proxy({},{get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.window={innerWidth:390,innerHeight:844};
globalThis.innerWidth=390;
const scene=new T.Scene(),env=buildRainyCityScene(scene,{});
await new Promise(resolve=>setImmediate(resolve));
const facades=[];
scene.traverse(o=>{
  if(o.isMesh&&Array.isArray(o.material)&&o.material[0]?.emissiveMap)facades.push(o);
});
assert.equal(facades.length,8);
const sources=new Set();
const car=env.traffic.flow.cars[0];
assert.equal(env.traffic.flow.cars.length,6);
for(const [square,day] of [[false,true],[true,true],[false,false],[false,true]]){
  env.daylight(square,day);
  env.setDetail(day?0:2);
  assert.equal(scene.getObjectByName('daySky').visible,day);
  assert.equal(scene.getObjectByName('nightSky').visible,!day);
  for(const block of facades){
    const {map,emissiveMap}=block.material[0];
    const storey=block.geometry.parameters.height/(8*map.repeat.y);
    assert(storey>=2.9&&storey<=3.7);
    assert.equal(map,emissiveMap);
    sources.add(map.source);
  }
  if(!day)assert.equal(sources.size,2);
  const last=car.z;
  env.traffic.update(.1,env.pedestrians.people,[],null);
  assert.equal(car.z===last,square);
  scene.updateMatrixWorld();
  scene.traverseVisible(o=>{if(o.isInstancedMesh)assert(o.instanceMatrix.array.every(Number.isFinite));});
}
assert.equal(sources.size,2);
console.log('district scene pass');

// Integration with the real street geometry, including a crouched/idle
// no-op, repeated impacts at a single location and a far facade.
const wear=env.wear;
const shops=scene.getObjectByName('Rainport • shopfronts');
const tint=shops.geometry.attributes.color;
const center={x:2.29,z:3.55};
assert(!wear.hit(center,.21,0,1));
assert.equal(wear.depth,0);
assert(!wear.hit(center,1,0,1));
assert(wear.depth>.08&&wear.depth<.1);
assert(wear.heightAt(center.x,center.z)<-.07);
assert(wear.heightAt(-10,22)===0);
assert(wear.damaged>=1&&wear.shattered===0);
const first=wear.depth;
assert(wear.hit(center,1,0,1));
assert(wear.shattered>0&&wear.depth>first);
for(let j=0;j<70;j++)wear.update(1/30);
assert(tint.getX(4*8)<.8);
assert.equal(tint.getX(0),1);
wear.hit(center,1,0,1);
assert.equal(wear.depth,.24);
const carA=env.traffic.flow.cars[0];
carA.z=-12;
wear.hit({x:carA.x,z:-12},1,0,1);
env.traffic.update(.01,[],[],null);
assert(carA.height<0&&Number.isFinite(carA.pitch));
wear.reset();
assert.equal(wear.depth,0);
assert.equal(wear.damaged,0);
assert.equal(wear.shattered,0);
assert(tint.array.every(x=>x===1));
env.daylight(true,true);
for(const angle of [0,Math.PI*.5]){
  wear.reset();
  const u=Math.sin(angle),v=Math.cos(angle);
  for(let i=0;i<3;i++)wear.hit({x:0,z:0},1,angle,1);
  assert(wear.heightAt(3*u,3*v)<-.15);
  assert.equal(wear.heightAt(-3*v,3*u),0);
  assert.equal(wear.damaged,0);
}
env.daylight(false,false);
assert.equal(wear.depth,0);
assert.equal(wear.heightAt(0,0),0);
console.log('surface, facade stages, traffic, repair and map cleanup PASS');
const shards=scene.children.find(o=>o.isInstancedMesh&&o.geometry.type==='TetrahedronGeometry');
for(let i=0;i<60;i++){
  wear.hit({x:Math.cos(i)*8,z:Math.sin(i)*24},1,i*.72,1);
  wear.update(1/30);
}
assert.equal(shards.count,72);
assert(shards.instanceMatrix.array.every(Number.isFinite));
assert(wear.depth<=.24);
wear.reset();assert.equal(shards.count,0);
console.log('compact debris cap PASS');
