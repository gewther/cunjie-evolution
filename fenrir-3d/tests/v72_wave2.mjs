import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {registerHooks} from 'node:module';

const assets=[
  'facade-night-color.jpg','facade-night-emissive.jpg','facade-night-rough.jpg','facade-night-normal.jpg',
  'asphalt-wet-color.jpg','asphalt-wet-normal.jpg','street-signs-atlas.jpg','night-harbor.webp'
];
for(const file of assets){
  const stat=statSync(new URL('../dist/assets/district/'+file,import.meta.url));
  assert(stat.isFile()&&stat.size>0,file);
}

registerHooks({resolve(name,context,next){
  if(name==='three'||name.startsWith('three/addons/')){
    const file=name==='three'?'three/three.module.js':name;
    return {shortCircuit:true,url:new URL('../dist/vendor/'+file,import.meta.url).href};
  }
  return next(name,context);
}});
const T=await import('three');
const {buildRainyCityScene}=await import('../dist/src/environment.js');
const {addRouteMap}=await import('../dist/src/district.js');
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromScene=()=>({texture:new T.Texture()});
T.PMREMGenerator.prototype.dispose=()=>{};
const ctx=new Proxy({},{get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.window={innerWidth:390,innerHeight:844};
globalThis.innerWidth=390;
globalThis.fetch=async url=>({ok:true,arrayBuffer:async()=>new Uint8Array(readFileSync(new URL(url))).buffer});
const queue=new Map();
T.TextureLoader.prototype.load=(url,done,progress,fail)=>{
  const name=url.split('/').pop(),tex=new T.Texture({name});
  if(assets.includes(name)){
    assert(!queue.has(name),'duplicate request for '+name);
    queue.set(name,{done:()=>done(tex),fail});
  }else done(tex);
  return tex;
};

const scene=new T.Scene(),env=buildRainyCityScene(scene,{});
await window.__V72_ASSETS_PROMISE__;
assert.equal(queue.size,0);
const car=env.scaleGroup.getObjectByName('sedanDark');
const geometryByMaterial=new Map(),bounds=new T.Box3();
for(const part of car.children){
  assert(part.isMesh&&part.children.length===0&&!Array.isArray(part.material));
  if(geometryByMaterial.has(part.material))assert.equal(geometryByMaterial.get(part.material),part.geometry,part.name);
  geometryByMaterial.set(part.material,part.geometry);
  part.updateMatrix();
  part.geometry.computeBoundingBox();
  if(!part.material.transparent)bounds.union(part.geometry.boundingBox.clone().applyMatrix4(part.matrix));
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-4,a+' != '+b);
const size=bounds.getSize(new T.Vector3());
near(size.x,1.72);near(size.y,1.44);near(size.z,4.50);
for(const name of ['body','headlight','tail','beam'])assert(car.getObjectByName(name),name);
const width=name=>car.getObjectByName(name).geometry.boundingBox.getSize(new T.Vector3()).x;
assert(width('cabin')<width('body'));
near(width('body'),1.68);near(width('cabin'),1.40);near(width('roof'),1.32);
assert(car.getObjectByName('body').material.isMeshPhysicalMaterial);
const {reactorLight:core,reactorStreetWash:wash,soleBounceFill:fill}=env;
assert(core.distance>=40&&!wash.castShadow);
const rig=new T.Group();
rig.position.set(3,7,-5);rig.add(core);scene.add(rig);
core.position.set(1,19,2);
const focus=new T.Vector3();
for(const hex of [0xff1425,0xffab32,0x48e5ff]){
  core.color.setHex(hex);
  env.updateAtmosphere(1/60,focus);
  assert(wash.color.equals(core.color));
  assert(!fill.color.equals(core.color));
  for(let i=0;i<120;i++)env.updateAtmosphere(1/60,focus);
  for(const c of ['r','g','b'])near(fill.color[c],core.color[c]);
}
assert.deepEqual(wash.position.toArray(),[4,6.2,-3]);
core.position.y=-6;core.intensity=300;
env.updateAtmosphere(.5,focus);
near(wash.position.y,2.6);
assert(wash.intensity>26&&wash.intensity<=52);
const high=wash.intensity;
env.setDetail(0);assert(wash.intensity>0&&wash.intensity<high);
env.daylight(false,true);env.updateAtmosphere(.1,focus);
for(const light of [wash,fill])assert(!light.visible&&light.intensity===0);
env.daylight(false,false);
for(const light of [wash,fill])assert(light.visible&&light.intensity>0);
console.log('V72 assets, sedan geometry, traffic instancing and reactor lighting PASS');

// Hold image callbacks until daytime to reproduce a switch during loading.
globalThis.Image=class {};
const city=new T.Scene(),browser=buildRainyCityScene(city,{});
const shelter=new T.Group();
addRouteMap(shelter);
assert.deepEqual(new Set(queue.keys()),new Set(assets));
const walls=[];
city.traverse(o=>{if(o.isMesh&&Array.isArray(o.material)&&o.material[0].bumpMap)walls.push(o.material[0]);});
assert.equal(walls.length,8);
const transforms=walls.map(m=>[m.map.repeat.clone(),m.map.offset.clone()]);
const road=city.children.find(o=>o.material?.alphaMap&&o.material.normalMap).material;
const masks=[road.map,road.alphaMap,road.roughnessMap];
browser.daylight(false,true);
const daylight=walls.map(m=>m.map);
let ready=false;
window.__V72_ASSETS_PROMISE__.then(()=>{ready=true;});
for(const name of assets.slice(0,-1))queue.get(name).done();
await new Promise(resolve=>setImmediate(resolve));
assert(!ready,'must also wait for the night panorama');
queue.get('night-harbor.webp').done();
await window.__V72_ASSETS_PROMISE__;
assert(ready);
for(const [i,m] of walls.entries()){
  assert.equal(m.map,daylight[i]);assert.equal(m.map,m.emissiveMap);
  assert(!m.normalMap&&m.bumpMap&&m.emissiveIntensity===.26);
}
browser.daylight(false,false);
browser.wear.reset();
for(const [i,m] of walls.entries()){
  assert.equal(m.bumpMap,null);assert.equal(m.emissiveIntensity,1.35);
  assert.deepEqual(m.normalScale.toArray(),[.85,.85]);
  for(const [j,layer] of [m.map,m.emissiveMap,m.roughnessMap,m.normalMap].entries()){
    assert.equal(layer.image.name,assets[j]);
    assert.equal(layer.colorSpace,j<2?T.SRGBColorSpace:T.NoColorSpace);
    assert(layer.repeat.equals(transforms[i][0])&&layer.offset.equals(transforms[i][1]));
  }
}
assert.deepEqual([road.map,road.alphaMap,road.roughnessMap],masks);
assert.equal(road.bumpMap.image.name,assets[4]);assert.equal(road.normalMap.image.name,assets[5]);
assert.deepEqual(road.normalMap.repeat.toArray(),[22,26]);
assert.deepEqual(road.normalScale.toArray(),[.7,.7]);near(road.bumpScale,.018);
const shader={fragmentShader:T.ShaderLib.standard.fragmentShader};
road.onBeforeCompile(shader);assert.match(shader.fragmentShader,/roadMask/);
assert.match(shader.fragmentShader,/perturbNormalArb\(-vViewPosition, normal, gritSlope/);
const signs=city.getObjectByName('Signboard emissive faces');
const vending=city.getObjectByName('Vending machine display panels');
const route=shelter.children[0].children[0];
for(const panel of [signs,vending,route]){
  assert.equal(panel.material.map,signs.material.map);
  assert.equal(panel.material.emissiveMap.image.name,assets[6]);
}
const {uv,normal}=signs.geometry.attributes;
for(const [i,u] of [.006,.131,.256,.381].entries()){
  near(uv.getX(i*8),u);near(uv.getX(i*8+4),u);
  near(normal.getZ(i*8),-1);near(normal.getZ(i*8+4),1);
}
near(vending.geometry.attributes.uv.getY(0),.508);
near(route.geometry.attributes.uv.getY(0),.006);
console.log('V72 delayed atlas, day/night transition, road masks, two-sided signage and shelter PASS');

// A missing window mask must keep the isolated procedural windows intact.
queue.clear();
const failed=new T.Scene();
buildRainyCityScene(failed,{});
const fallbackRoad=failed.children.find(o=>o.material?.alphaMap&&o.material.normalMap).material;
const originalNormal=fallbackRoad.normalMap;
const fallbackWalls=[];
failed.traverse(o=>{if(o.isMesh&&Array.isArray(o.material)&&o.material[0].bumpMap)fallbackWalls.push(o.material[0]);});
const warnings=[],warn=console.warn;
try{
  console.warn=message=>warnings.push(message);
  for(const [name,request] of queue){
    if([assets[1],assets[4],assets[5],assets[7]].includes(name))request.fail();
    else request.done();
  }
  await window.__V72_ASSETS_PROMISE__;
}finally{console.warn=warn;}
assert.equal(warnings.length,3);
assert.equal(fallbackWalls.length,8);
for(const m of fallbackWalls)assert(m.map.isCanvasTexture&&m.emissiveMap!==m.map&&m.bumpMap&&!m.normalMap);
assert.equal(fallbackRoad.normalMap,originalNormal);
assert.equal(fallbackRoad.bumpMap,null);
console.log('V72 failed texture fallback PASS');
