import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:new URL('../dist/vendor/three/three.module.js',import.meta.url).href};
  return next(name,ctx);
}});
const T=await import('three');
const {initialMap,harbor}=await import('../dist/src/horizon.js');
const {finish}=await import('../dist/src/finish.js');
assert.equal(initialMap(true,'day','avenue'),'night');
assert.equal(initialMap(false,'night','day'),'night');
assert.equal(initialMap(false,'bad','day'),'day');
assert.equal(initialMap(false,null,null),'avenue');
const queue=[],scene=new T.Scene();
const sky=harbor(scene,{load:(url,done,_,fail)=>queue.push({url,done,fail})});
const day=scene.getObjectByName('daySky'),night=scene.getObjectByName('nightSky');
assert.equal(day.geometry,night.geometry);
assert(!day.material.depthWrite&&!day.frustumCulled);
sky.setDay(true);sky.setDay(true);
assert.equal(queue.length,1);
queue[0].fail();
assert(!day.material.uniforms.loaded.value);
sky.setDay(true);sky.setDay(false);
assert.equal(queue.length,3);
for(const i of [2,1]){
  const {url,done}=queue[i];
  assert(url.endsWith(i===1?'day-harbor.webp':'night-harbor.webp'));
  const b=readFileSync(new URL(url));
  assert(b.length<110000&&b.readUInt32LE(4)+8===b.length);
  assert.equal(b.toString('ascii',8,12),'WEBP');
  const map=new T.Texture();
  done(map);
  assert.equal(map.colorSpace,T.SRGBColorSpace);
  assert(!day.visible&&night.visible);
  assert.equal((i===1?day:night).material.uniforms.skyMap.value,map);
}
for(let i=0;i<4000;i++){
  sky.setDay(i%2===0);
  sky.update(.05);
  assert(Math.abs(day.material.uniforms.wind.value)<=.017);
}
assert.equal(queue.length,3);
const {wind}=night.material.uniforms,at=wind.value;
sky.update(0);assert.equal(wind.value,at);

const armor=finish(),body=new T.MeshStandardMaterial(),sole=body.clone();
sole.name='MAT_Fenrir_Sole_HD';
const plain=body.onBeforeCompile;
armor.add(body);armor.add(sole);armor.detail(2);
assert.equal(sole.onBeforeCompile,plain);
const shader={...T.ShaderLib.standard,uniforms:{}};
body.onBeforeCompile(shader);
assert(shader.fragmentShader.includes('outgoingLight+=skyEdge'));
const edge=shader.uniforms.skyEdge.value;
armor.update(.1,false,false,0,true);
assert(edge[2]>edge[0]);
armor.update(.1,false,false,1);
assert(edge[0]>edge[2]);
armor.detail(0);assert.equal(body.onBeforeCompile,plain);
armor.detail(2);assert.notEqual(body.onBeforeCompile,plain);
console.log('Harbor map selection, lazy loading, stale callbacks, shader fallback and edge lighting PASS');
