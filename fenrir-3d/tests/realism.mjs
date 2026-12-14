// Node 24+, run with node tests/gait.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {createMotion}=await import(asset('src/motion.js'));
const file=readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
for(const hz of [30,60,120]){
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group(),contacts=[];
  unit.add(parts.find(b=>b.name==='Root'));
  const pos=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  let depth=0,gradient=0;
  const motion=createMotion(unit,(bone,p)=>contacts.push(p),{},undefined,(x,z)=>x>0?depth+gradient*z:0);
  function frame(dt,forward=0){
    motion.restore();motion.update(dt,{forward,turn:0},false);
  }
  frame(0);
  const a=pos('FootL'),b=pos('FootR');
  depth=-.24;
  for(let i=0;i<hz;i++)frame(1/hz);
  console.log(hz,a.y-pos('FootL').y,b.y-pos('FootR').y);
  assert(Math.abs(pos('FootL').y-a.y-depth)<.002);
  assert(b.distanceTo(pos('FootR'))<.002);
  depth=-.10;gradient=.02;frame(0);
  const slope=pos('ToesL').sub(pos('FootL'));
  gradient=0;frame(0);
  assert(slope.y>pos('ToesL').sub(pos('FootL')).y);
  motion.command('heavy');
  for(let i=0;i<3*hz;i++)frame(1/hz);
  assert.deepEqual(contacts,[1]);
  depth=0;frame(0);
  assert(a.distanceTo(pos('FootL'))<.001);
}
const {plumes}=await import(asset('src/plume.js'));
const {foley,listener}=await import(asset('src/foley.js'));
const camera=new T.PerspectiveCamera(),p=new T.Vector3(3,0,0);
camera.position.y=1.7;
const near=listener(camera,p),far=listener(camera,new T.Vector3(-47,0,0));
assert(far.gain<near.gain&&far.cutoff<near.cutoff&&far.delay>near.delay);
assert(far.vibration<near.vibration&&near.pan>0&&far.pan<0);
camera.rotation.y=Math.PI;assert(listener(camera,p).pan<0);
const scene=new T.Scene(),fx=plumes(scene,true),batch=scene.children[0];
for(let i=0;i<20;i++)fx.emit(p,i,1,1,i%2,2,false);
fx.update(.1,camera);assert.equal(batch.count,32);
const before=batch.instanceMatrix.array.slice();
assert(before.every(Number.isFinite));
fx.update(0,camera);assert.deepEqual(before,batch.instanceMatrix.array);
fx.update(3,camera);assert.equal(batch.count,0);
fx.emit(p,0,1,1,true,0,false);fx.update(.1,camera);assert.equal(batch.count,7);
fx.clear();assert.equal(batch.count,0);
const starts=[],volumes=[];
const param=()=>({setTargetAtTime(v){volumes.push(v);},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
const node=()=>({frequency:param(),Q:param(),pan:param(),gain:param(),connect(n){return n;},
  start(t){starts.push(t);},stop(){}});
globalThis.AudioContext=class{
  sampleRate=8000;currentTime=3;
  createBuffer(){return {getChannelData:()=>new Float32Array(8000)};}
  resume(){this.state='running';}suspend(){this.state='suspended';}
  createBiquadFilter=node;createOscillator=node;createGain=node;createBufferSource=node;createStereoPanner=node;
};
const btn={setAttribute(){}},play=foley(btn);
play(near,1);assert.equal(starts.length,0);
await btn.onclick();play(near,1,{wet:true,broken:true});
assert.equal(starts.length,6);assert.equal(starts[0],3+near.delay);
for(let note=0;note<3;note++)play(near,1,{note});
assert.equal(starts.length,15);
await btn.onclick();play(far,.5);play(near,1,{note:2});assert.equal(starts.length,15);
console.log('spatial cues, audio switch, plume limits and pause PASS');

await btn.onclick();
for(const streetMask of [15,15,13,1,0])play(near,1,{streetMask});
assert.equal(starts.length,19);
assert.equal(volumes.length,16);
assert(volumes.slice(0,4).every(v=>v>0));
assert.equal(volumes[5],0);
assert(volumes[8]>0&&volumes.slice(9).every(v=>v===0));
for(const ferry of ['horn','bell','click','static','radio','hum'])play(near,1,{ferry});
assert.equal(starts.length,30);
console.log('Rain, circuit ambience, pause and last ferry cues PASS');

const {voices}=await import(asset('src/voices.js'));
const spoken=[];
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
let cancelled=0;
const synth={getVoices:()=>[{lang:'zh-CN',localService:false},{lang:'zh-CN',localService:true},{lang:'zh-TW',localService:true}],
  speak:u=>spoken.push(u),cancel:()=>cancelled++};
const toggle={setAttribute(){}},temper={value:'calm'};
const v=voices(toggle,temper,synth);
v.speak('静音');assert.equal(spoken.length,0);
toggle.onclick();assert(spoken[0].voice.localService);
v.speak('走吧',true);assert.equal(spoken[1].voice.lang,'zh-TW');
v.pause(true);v.speak('暂停');assert.equal(spoken.length,2);
v.pause(false);temper.value='bold';v.speak('出发');
assert(spoken[2].rate>spoken[0].rate);
toggle.onclick();assert.equal(cancelled,3);
synth.getVoices=()=>[];toggle.onclick();assert.equal(spoken.length,3);
console.log('Local voices, personality, pause, mute and fallback PASS');

const played=[];
let loads=0;
globalThis.fetch=async()=>{loads++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};};
globalThis.AudioContext=class extends AudioContext{
  decodeAudioData(){return {duration:5.55};}
  createBufferSource=()=>({...node(),playbackRate:{},start(...args){if(args.length===3)played.push(args);}});
};
const people={setAttribute(){}},mix=foley(btn,people);
await btn.onclick();await new Promise(resolve=>setImmediate(resolve));
for(const cue of ['grip','open','lock','drive'])mix(near,1,{cue});
assert.deepEqual(played.map(s=>s[1]),[1.251,.565,1.6983,0]);
mix(near,.3,{hits:1});mix(near,.3,{hits:2});
assert.equal(played.length,5);
await btn.onclick();await btn.onclick();people.onclick();
mix(near,.3,{hits:1});assert.equal(played.length,5);
for(let i=0;i<20;i++)mix(near,1,{cue:'drive'});
assert.equal(played.length,13);assert.equal(loads,1);
console.log('One atlas load, distinct events, voice cooldown, reaction mute and source cap PASS');
