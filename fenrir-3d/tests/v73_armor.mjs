import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three/three.module.js';
import {finish} from '../dist/src/finish.js';

const asset=file=>new URL('../dist/'+file,import.meta.url);
const files=['armor-micro-normal.jpg','armor-micro-detail.jpg'];
for(const file of files){
  const stat=statSync(asset('assets/'+file));
  assert(stat.isFile()&&stat.size>0,file);
}

function compile(material){
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  const pairs={')':'(',']':'[','}':'{'};
  for(const source of [shader.vertexShader,shader.fragmentShader]){
    const stack=[];
    for(const ch of source.replace(/\/\/.*$/gm,'')){
      if('({['.includes(ch))stack.push(ch);
      if(pairs[ch])assert.equal(stack.pop(),pairs[ch]);
    }
    assert.equal(stack.length,0);
  }
  return shader;
}

assert.equal(typeof Image,'undefined');
const armor=finish(),body=new T.MeshStandardMaterial({emissiveMap:new T.Texture()});
const sole=new T.MeshStandardMaterial({name:'MAT_Fenrir_Sole_HD',normalMap:new T.Texture()});
const original=body.onBeforeCompile,soleMap=sole.normalMap;
armor.add(body);
armor.add(sole);
armor.detail(2);
const {vertexShader:vs,fragmentShader:fs,uniforms:u}=compile(body);
assert.match(vs,/#include <beginnormal_vertex>\s+vArmorBindPos = position;\s+vArmorBindNormal = normalize\(objectNormal\);/);
for(const chunk of ['skinnormal_vertex','skinning_vertex']){
  assert(vs.indexOf('vArmorBindNormal =')<vs.indexOf('#include <'+chunk+'>'));
}
for(const name of ['vArmorBindPos','vArmorBindNormal','armorMicroNormal','armorMicroDetail',
  'armorClock','armorRain','armorMicroOn','isGold','isWhite','isDark','fwidth','triPerturb']){
  assert(fs.includes(name),name);
}
assert(fs.replace(/\s/g,'').includes('inversesqrt(max(dot(T,T),dot(B,B))+1e-6)'));
assert(fs.indexOf('float isGold')>fs.indexOf('#include <color_fragment>'));
assert(fs.indexOf('normal = normalize(w.x')>fs.indexOf('#include <normal_fragment_maps>'));
assert.equal(u.armorMicroOn.value,0);
assert.equal(armor.update(0,false,false),22);
assert.equal(armor.update(1,true,true),25+2.2*Math.sin(2.5));
assert(u.armorRain.value>0&&u.armorClock.value===1);
armor.update(0,true,false,0,false);
assert.equal(u.armorRain.value,0);
armor.update(0,false,false,0,true);
assert.equal(u.armorRain.value,0);
armor.detail(0);
assert.equal(body.onBeforeCompile,original);
assert.equal(sole.normalMap,null);
armor.update(1,true,false);
assert.equal(u.armorRain.value,0);
armor.detail(2);
assert.equal(sole.normalMap,soleMap);
assert.equal(sole.onBeforeCompile,original);
assert(u.armorRain.value>0&&body.emissiveMap);
const cuff=new T.MeshStandardMaterial({roughness:.34,vertexColors:true});
armor.add(cuff);
armor.detail(2);
assert.equal(compile(cuff).uniforms.armorRain,u.armorRain);
armor.update(60,false,false);
assert(Math.abs(cuff.roughness-.34)<1e-5);

// A single chin triangle exercises fitMask through the public jaw entry point.
registerHooks({resolve(name,context,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,context);
}});
const {fitJaw}=await import('../dist/src/jaw.js');
const model=new T.Group(),head=new T.Bone(),geometry=new T.BufferGeometry();
head.name='Head';
geometry.setAttribute('position',new T.Float32BufferAttribute([-.1,-.8,2.5,.1,-.8,2.5,0,-.9,2.5],3));
geometry.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(6),2));
for(const key of ['skinIndex','skinWeight'])geometry.setAttribute(key,new T.Float32BufferAttribute(new Float32Array(12),4));
geometry.setIndex([0,1,2]);
geometry.computeVertexNormals();
const shell=new T.SkinnedMesh(geometry,body);
shell.name='Fenrir_30m_Mesh';
shell.bind(new T.Skeleton([head]));
model.add(head,shell);
fitJaw(model);
const optics=model.getObjectByName('Optics').material;
assert(optics.isMeshBasicMaterial&&optics.vertexColors&&optics.color.toArray().every(c=>c>1.2));
for(const name of ['VisorFrame','ChinGuard']){
  const mat=model.getObjectByName(name).material;
  assert.equal(mat.metalness,.72);
  assert.equal(mat.roughness,.28);
}

const queue=[];
const prev=Promise.withResolvers();
globalThis.window={__V72_ASSETS_PROMISE__:prev.promise};
globalThis.Image=class {};
T.TextureLoader.prototype.load=(url,done,progress,fail)=>{
  const tex=new T.Texture();
  queue.push({url,done:()=>done(tex),fail});
  return tex;
};
const browser=finish(),plate=new T.MeshStandardMaterial();
browser.add(plate);
browser.detail(2);
// r187 only runs onBeforeCompile on a cache miss, with one uniform table per material.
const programs=new Set();
let table;
plate.addEventListener('dispose',()=>programs.clear());
function renderPlate(){
  const key=plate.customProgramCacheKey();
  if(!programs.has(key)){
    programs.add(key);
    table=compile(plate).uniforms;
  }
  return table;
}
const uniforms=renderPlate();
assert.deepEqual(queue.map(q=>q.url),files.map(file=>asset('assets/'+file).href));
let ready=false;
const gate=window.__V72_ASSETS_PROMISE__.then(()=>{ready=true;});
queue[0].done();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(uniforms.armorMicroOn.value,0);
browser.detail(0);
assert.equal(renderPlate().armorMicroOn,undefined);
queue[1].done();
await new Promise(resolve=>setImmediate(resolve));
assert(!ready,'export must still wait for the previous environment promise');
assert.equal(uniforms.armorMicroOn.value,0);
prev.resolve();
await gate;
browser.detail(1);
assert.equal(renderPlate().armorMicroOn,uniforms.armorMicroOn);
browser.detail(2);
assert.equal(uniforms.armorMicroOn.value,1);
for(const {value:map} of [uniforms.armorMicroNormal,uniforms.armorMicroDetail]){
  assert.equal(map.colorSpace,T.NoColorSpace);
  assert.equal(map.wrapS,T.RepeatWrapping);
  assert.equal(map.wrapT,T.RepeatWrapping);
  assert.equal(map.anisotropy,4);
}
browser.detail(0);
assert.equal(uniforms.armorMicroOn.value,0);

const fallback=finish();
fallback.add(plate);
fallback.detail(2);
let settled=false;
const failedGate=window.__V72_ASSETS_PROMISE__.then(()=>{settled=true;});
queue[2].fail(new Error('missing texture'));
await new Promise(resolve=>setImmediate(resolve));
assert(!settled,'export must wait for both maps even if the first fails');
queue[3].done();
await failedGate;
assert.equal(compile(plate).uniforms.armorMicroOn.value,0);
console.log('V73 bind-space armor, rain, quality switches, HDR optics and export readiness PASS');
