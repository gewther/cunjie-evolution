import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))return {shortCircuit:true,url:new URL('../dist/vendor/'+(name==='three'?'three/three.module.js':name),import.meta.url).href};
  return next(name,ctx);
}});
const T=await import('three');
const {buildRainyCityScene}=await import('../dist/src/environment.js');
const {streetFronts}=await import('../dist/src/district.js');
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromScene=()=>({texture:new T.Texture()});
T.PMREMGenerator.prototype.dispose=()=>{};
T.TextureLoader.prototype.load=(path,cb)=>{const tex=new T.Texture({});cb?.(tex);return tex;};
const ctx=new Proxy({},{get:(_,key)=>{
  if(key==='getImageData')return ()=>({});
  if(key==='createImageData')return ()=>({});
  if(key==='putImageData')return ()=>{};
  return ()=>({addColorStop(){}});
}});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.window={innerWidth:390,innerHeight:844};globalThis.innerWidth=390;

const scene=new T.Scene();
const env=buildRainyCityScene(scene,{});
const road=scene.children.find(o=>o.isMesh&&o.material?.normalMap);
assert(road,'road material exists');
assert(road.material.normalMap&&road.material.roughnessMap,'road has normal and roughness maps');
assert.equal(road.material.normalMap.colorSpace,T.NoColorSpace);
assert.deepEqual(road.material.normalScale.toArray(),[.55,.55]);

const walls=[];scene.traverse(o=>{if(o.isMesh&&Array.isArray(o.material)&&o.material[0]?.bumpMap)walls.push(o);});
assert.equal(walls.length,8);
const wall=walls[0].material[0];
assert(wall.roughnessMap&&wall.bumpMap);
assert.equal(wall.roughnessMap.colorSpace,T.NoColorSpace);
const night=wall.map;
env.daylight(false,true);const day=wall.map;assert.notEqual(day,night);assert(wall.roughnessMap&&wall.bumpMap);
env.daylight(false,false);assert.equal(wall.map,night);assert(wall.bumpScale>.04&&wall.bumpScale<.05);

const cables=[];let instanced=0;scene.traverse(o=>{if(o.isLineSegments&&o.name==='Overhead utility cables')cables.push(o);if(o.isInstancedMesh)instanced++;});
assert.equal(cables.length,1);assert(cables[0].geometry.attributes.position.count>30);assert(instanced>=10);
const direct=new T.Group();streetFronts(direct,[[-24,-24,13,22,18],[24,20,14,19,18]]);
assert(direct.getObjectByName('Overhead utility cables'));assert([...direct.children].some(o=>o.isInstancedMesh&&o.name==='Rain-night vending machines'));

const cone=env.scaleGroup.children[0].children[5];
assert.match(cone.material.fragmentShader,/pow\(abs\(dot\(normalize\(vN\),normalize\(vV\)\)\),2\.5\)/);
assert.match(cone.material.fragmentShader,/smoothstep\(0\.0,0\.50,vY\).*smoothstep\(1\.0,0\.84,vY\)/);
assert.equal(cone.material.uniforms.opacity.value,.15);
console.log('art overhaul PBR maps, props, cables and softened volumetric cone PASS');
