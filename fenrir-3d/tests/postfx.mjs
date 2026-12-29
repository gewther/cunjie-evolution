import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))return {shortCircuit:true,url:new URL('../dist/vendor/'+(name==='three'?'three/three.module.js':name),import.meta.url).href};
  return next(name,ctx);
}});
const T=await import('three');
const {createPostFX}=await import('../dist/src/postfx.js');
const calls=[];
const renderer={capabilities:{isWebGL2:true},toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,
  setRenderTarget(target){calls.push(target);},render(scene,camera){calls.push([scene,camera]);}};
const fx=createPostFX(renderer);
let direct=0;const scene=new T.Scene(),camera=new T.PerspectiveCamera();
fx.render(scene,camera);direct=calls.length;assert.equal(fx.active,false);
fx.setDetail(1);assert.equal(fx.active,true);fx.setNight(true);fx.resize(640,360,2);fx.render(scene,camera);assert(calls.length>direct+1);
const activeCalls=calls.length;fx.setNight(false);fx.setDetail(2);fx.render(scene,camera);assert(calls.length>activeCalls);
fx.dispose();assert.equal(fx.active,false);const disposedCalls=calls.length;fx.render(scene,camera);assert(calls.length>disposedCalls);
const fallback=createPostFX({capabilities:{isWebGL2:false},toneMapping:T.ACESFilmicToneMapping,render(){}});
fallback.setDetail(2);assert.equal(fallback.active,false);
console.log('postfx bypass, HDR active modes, night/day, resize and dispose PASS');

const {buildRainyCityScene}=await import('../dist/src/environment.js');
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromScene=()=>({texture:new T.Texture()});
T.PMREMGenerator.prototype.dispose=()=>{};
T.TextureLoader.prototype.load=(path,cb)=>{const tex=new T.Texture({});cb?.(tex);return tex;};
globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new Uint8Array().buffer});
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>({addColorStop(){}})})})};
globalThis.window={innerWidth:390,innerHeight:844};globalThis.innerWidth=390;
const district=new T.Scene(),env=buildRainyCityScene(district,{});env.daylight(false,false);env.setDetail(1);
const lamps=env.scaleGroup.children.filter(o=>o.name==='lamp');assert.equal(lamps.length,6);
for(const lamp of lamps)assert.equal(lamp.children.length,6);
assert(lamps[0].children[5].visible);
env.circuit(0,0);assert.equal(lamps.find(l=>l.position.z===21).children[5].visible,false);
env.restoreStreet();env.setDetail(1);assert(lamps.find(l=>l.position.z===21).children[5].visible);
env.storyOutage(lamps[0].position.x,lamps[0].position.z,.1);assert.equal(lamps[0].children[5].visible,false);
env.daylight(false,true);for(const lamp of lamps)assert.equal(lamp.children[5].visible,false);
env.daylight(false,false);env.setDetail(0);for(const lamp of lamps)assert.equal(lamp.children[5].visible,false);
console.log('streetlamp child-5 volumetric cone night, circuit, story blackout and daytime sync PASS');
