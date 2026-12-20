// Node 24+, run with node tests/secondary.mjs from the checkout.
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
const {secondary}=await import(asset("src/secondary.js"));
const file=readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
for(const hz of [10,30,60,120]){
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
  const idle={turn:0,forward:0,plaza:true},run={...idle,forward:1,run:true};
  const dt=1/hz;
  const motion=createMotion(unit,(foot,power)=>contacts.push(power));
  const foot=side=>unit.getObjectByName('Foot'+side).getWorldPosition(new T.Vector3());
  const tick=input=>{motion.restore();motion.update(dt,input,false);};
  const walk={...idle,forward:1};
  for(let i=0;i<hz;i++)tick(walk);
  let left=foot('L'),right=foot('R'),drift=0;
  for(let i=0;i<3*hz;i++){
    tick(walk);
    const l=foot('L'),r=foot('R');
    drift=Math.max(drift,Math.min(l.distanceTo(left),r.distanceTo(right)));
    left=l;right=r;
  }
  assert(drift<1e-9&&contacts.length>=4);
  for(let i=0;i<hz;i++)tick(run);
  const chest=unit.getObjectByName('Chest');
  const paused=chest.quaternion.clone();
  motion.restore();motion.update(0,idle,false);
  assert(chest.quaternion.equals(paused));
  motion.cancel();
  tick(idle);
  assert(chest.quaternion.angleTo(paused)<.4);
  motion.cancel(true);
  tick(idle);
  const pinned=[foot('L'),foot('R')];
  assert(motion.cast(0));
  for(let i=0;i<hz;i++){
    tick({...idle,onPulse:()=>true});
    for(const [j,side] of ['L','R'].entries()){
      drift=Math.max(drift,foot(side).distanceTo(pinned[j]));
    }
  }
  assert(drift<1e-9,'casting disturbed support');
  motion.command('leap');
  const advance=seconds=>{
    while(seconds>1e-9){
      const slice=Math.min(seconds,dt);
      motion.restore();motion.update(slice,idle,false);seconds-=slice;
    }
  };
  advance(1.5);
  const landed=foot('L');
  advance(.16);
  drift=Math.max(drift,foot('L').distanceTo(landed));
  assert(drift<1e-9,'landing rebound disturbed support');
  testLayer(hz,drift);
}
function testLayer(hz,drift){
  const root=new T.Group(),pelvis=new T.Bone(),spine=new T.Bone();
  const chest=new T.Bone(),head=new T.Bone();
  root.add(pelvis);pelvis.add(spine);spine.add(chest);chest.add(head);
  const tails=Array.from({length:5},()=>new T.Bone());
  tails.forEach((bone,i)=>(tails[i-1]??pelvis).add(bone));
  const layer=secondary({root,pelvis,spine,chest,head,tails});
  const dt=1/hz,joints=[spine,chest,head,...tails];
  function clear(){for(const bone of joints)bone.quaternion.identity();}
  function frame(phase=null,options={}){
    layer.apply(dt,phase,options);
    for(const bone of joints)assert(bone.quaternion.toArray().every(Number.isFinite));
  }
  frame();
  layer.impact(1);frame();
  assert(chest.rotation.x===0);
  let peak=0,at=0;
  const tailPeaks=tails.map(()=>({value:0,time:0}));
  for(let i=1;i<=hz*3;i++){
    clear();
    if(i===1)tails[0].rotateZ(.16);
    frame();
    const amplitude=spine.rotation.x+chest.rotation.x;
    if(amplitude>peak){peak=amplitude;at=i/hz;}
    assert(Math.abs(head.rotation.x+.43*amplitude)<1e-10);
    assert(Math.abs(chest.rotation.x-.57*amplitude)<1e-10);
    if(i===Math.ceil(.12*hz)){
      const snapshot=joints.map(b=>b.quaternion.clone());
      clear();layer.apply(0,'new');
      joints.forEach((bone,j)=>assert(bone.quaternion.equals(snapshot[j])));
    }
    tails.forEach((bone,j)=>{
      const value=Math.abs(bone.rotation.z);
      if(j)assert(value<=.070001);
      if(value>tailPeaks[j].value)tailPeaks[j]={value,time:i/hz};
    });
  }
  assert(peak>.045&&peak<.087&&at>=.1&&at<=.16);
  assert(joints.every(b=>b.quaternion.angleTo(new T.Quaternion())<1e-6));
  tailPeaks.slice(1).forEach(({time,value},i)=>{
    assert(time>tailPeaks[i].time&&value>.0005,JSON.stringify(tailPeaks));
  });
  layer.impact(1);frame();clear();frame();
  layer.reset();clear();frame();
  assert(joints.every(b=>b.quaternion.equals(new T.Quaternion())));
  for(let i=0;i<hz;i++){
    clear();layer.impact(1);frame(null,{reduced:true});
    assert(chest.rotation.x===0);
  }
  layer.reset();clear();frame();
  // Root yaw alone must drive drag, even with a stationary authored tail.
  let yawPeak=0;
  const peaks=tails.map(()=>0);
  for(let i=0;i<hz*3;i++){
    clear();
    root.rotation.y=Math.min(1,(i+1)*dt*2);
    frame();
    yawPeak=Math.max(yawPeak,Math.abs(chest.rotation.y));
    tails.forEach((bone,j)=>peaks[j]=Math.max(peaks[j],Math.abs(bone.rotation.z)));
  }
  assert(yawPeak>.01&&yawPeak<=.076);
  assert(peaks.slice(1).every(x=>x>.01&&x<=.070001));
  assert(tails.every(b=>Math.abs(b.rotation.z)<1e-6));
  // Drive forward, then stop without an impact. Inertia must carry the
  // chest forward even when the authored rotations are exactly neutral.
  root.rotation.y=0;layer.reset();
  for(let i=0;i<2*hz;i++){
    clear();pelvis.position.z+=6*dt;frame();
  }
  clear();frame();clear();frame();
  assert(chest.rotation.x>0);
  layer.reset();clear();frame();
  let jump=0;
  const previous=new T.Quaternion(),target=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),1);
  const raw=previous.angleTo(target);
  layer.interrupt();
  for(let i=0;i<Math.ceil(.26*hz);i++){
    clear();chest.quaternion.copy(target);frame('inspect');
    jump=Math.max(jump,previous.angleTo(chest.quaternion));
    previous.copy(chest.quaternion);
  }
  assert(jump<raw*.6&&previous.angleTo(target)<1e-7);
  console.log(hz+' Hz', 'peak',Math.round(at*1000)+'ms',peak.toFixed(5)+'rad',
    'tail peaks (ms)',tailPeaks.map(p=>Math.round(1000*p.time)).join('/'),
    'max jump',raw.toFixed(2),'->',jump.toFixed(4),'rad','stance drift',drift.toExponential(3)+'m');
}
