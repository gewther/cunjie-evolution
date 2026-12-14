// Node 24+, run with node tests/arrival.mjs from the checkout.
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
const {crowd}=await import(asset('src/crowd.js'));
const {arrival,contact,duration,shouldPlay}=await import(asset('src/arrival.js'));
const {bodyRig,profiles}=await import(asset('src/body.js'));
for(const q of ['story=blackout','story=lights','view=hero','combat=1','form=corona','intro=off']){
  assert(!shouldPlay(new URLSearchParams(q),false,false));
}
assert(shouldPlay(new URLSearchParams(),false,false));
assert(!shouldPlay(new URLSearchParams(),false,true));
assert(!shouldPlay(new URLSearchParams(),true,false));
assert(shouldPlay(new URLSearchParams('intro=drop'),true,true));
const id=new Map();
globalThis.document={getElementById(name){
  if(!id.has(name))id.set(name,{style:{},parentNode:{append(){}},before(){}});
  return id.get(name);
}};
const shell={classList:new Set()};shell.classList.remove=shell.classList.delete;
globalThis.window=new EventTarget();
globalThis.fetch=async()=>({arrayBuffer:async()=>new Uint8Array(readFileSync(asset('assets/crew.bin'))).buffer});
async function run(hz,aspect,profile,skipAt=Infinity,mode="street"){
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera(45,aspect,.08,600);
  unit.add(parts.find(b=>b.name==='Root'));
  scene.add(unit);
  const rig=bodyRig(unit);
  let size,motion;
  rig.resize(profile,v=>{
    size=v;
    motion=createMotion(unit,()=>assert.fail('gameplay hit in prologue'),v);
  });
  const pos=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  const controls={target:new T.Vector3(),enabled:true,update(){camera.lookAt(this.target);}};
  const wide=()=>({pos:new T.Vector3(11,11,45).add(unit.position),target:new T.Vector3(0,14,0).add(unit.position),fov:45});
  let impacts=0,cues=0,planted;
  const group=new T.Group(),batch=crowd(group,hz!==30);
  batch.map(mode==='plaza');batch.peace=mode==='peace';
  await new Promise(r=>setImmediate(r));
  const original=batch.people.map(p=>p.root.position.clone());
  const hits=[],strike=batch.strike;
  batch.strike=(...args)=>{
    hits.push(strike(...args));
    return hits.at(-1);
  };
  const next=arrival({crowd:batch,unit,scene,camera,controls,shell,motion,rig,size,wide,
    cue(){cues++;},
    land(){
      impacts++;planted=pos('FootL');
      if(mode==='miss')assert(cast[0].root.position.equals(original[cast[0].variant]));
    }
  });
  const cast=batch.people.filter(p=>p.entry);
  assert.equal(cast.length,batch.peace?0:2);
  let maxSlip=0,peak=0,minY=100,kneeGap=0;
  for(let i=1;i<=hz*(duration+1);i++){
    const t=i/hz;
    if(t>=skipAt){
      if(skipAt===2)window.dispatchEvent(Object.assign(new Event('keydown'),{code:'Escape'}));
      else id.get('skipArrival').onclick();
    }
    if(mode==='miss'&&i===2*hz)cast[0].root.position.x+=6;
    if(!next(1/hz))break;
    batch.update(1/hz,unit.position,[],size.scale,null,true,camera);
    if(t<contact-1e-6)assert.equal(batch.stats.deaths,0);
    if(t>=2.58&&t<=3.21&&cast.length&&mode!=='miss'){
      const screen=cast.map(p=>p.root.position.clone().project(camera));
      assert(screen.every(p=>Math.abs(p.x)<.98&&Math.abs(p.y)<.98&&Math.abs(p.z)<1),JSON.stringify([aspect,t,profile,screen]));
      assert(Math.abs(screen[0].x-screen[1].x)>.15);
    }
    if(t>=1.08&&t<=4.48&&(!cast.length||t<2.55||t>3.24)){
      const head=pos('Head').project(camera);
      peak=Math.max(peak,Math.abs(head.x),Math.abs(head.y));
    }
    if(planted)maxSlip=Math.max(maxSlip,planted.distanceTo(pos('FootL')));
    minY=Math.min(minY,pos('Tail_05').y,pos('HandL').y,pos('HandR').y);
    if(t>3.15&&t<3.69)kneeGap=Math.max(kneeGap,pos('ShinL').y-pos('ShinR').y);
    if(i===2*hz)camera.aspect=1/aspect;
  }
  assert.equal(cues,skipAt>1.22?1:0);assert.equal(impacts,skipAt>contact?1:0);
  const expected=skipAt<=contact||batch.peace?[]:mode==='miss'?[0,1]:[1,1];
  assert.deepEqual(hits,expected);
  assert.equal(batch.stats.steps,expected.length);
  assert.equal(batch.stats.deaths,expected.filter(Boolean).length);
  assert.equal(batch.people.filter(p=>p.dead).length,batch.stats.deaths);
  assert(!batch.people.some(p=>p.entry));
  for(const p of cast){
    if(p.dead)assert(p.press.scale.y<.2);
    else if(skipAt<contact)assert(p.root.position.equals(original[p.variant]));
  }
  assert.equal(unit.position.y,0);assert(controls.enabled);
  assert(camera.position.equals(wide().pos));assert(controls.target.equals(wide().target));
  assert.equal(scene.children.length,1);assert.equal(shell.classList.size,0);
  rig.apply();motion.update(1/60,{forward:1,turn:0},false);
  assert(motion.busy);
  assert(maxSlip<.001);
  assert(peak<.9);
  assert(minY>0);
  if(skipAt>3.69)assert(kneeGap>2*size.scale);
}
await run(60,.46,profiles.标准);
for(const hz of [10,30,120])for(const profile of Object.values(profiles))await run(hz,1.78,profile);
for(const t of [.2,2,3.4,5])await run(30,.5,profiles.标准,t);
for(const mode of ['peace','miss','plaza'])await run(30,2.25,profiles.标准,Infinity,mode);
console.log('Arrival: paired hits, miss, peace, framing, profiles, grounded pose, skip and handoff PASS');
