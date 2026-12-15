// Node 24+, run with node tests/notice.mjs from the checkout.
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
const {mischief}=await import(asset('src/mischief.js'));
const origin=new T.Vector3(),player=new T.Vector3(6,0,12);
const decide=(brain,braking=false)=>brain.decide(origin,0,1,5,braking);
const make=(style='bold',say=()=>{})=>mischief([],style,()=>false,say,()=>.35);
for(const hz of [15,30,60,120])for(const style of ['bold','calm','wry','alarm']){
  const lines=[],brain=make(style==='alarm'?'bold':style,s=>lines.push(s));
  if(style==='alarm')brain.hear({x:-4,z:2});
  else for(let i=0;i<hz;i++)brain.observe(1/hz,player,origin,1);
  assert(!decide(brain,true).gesture);
  const choice=decide(brain);
  assert.equal(choice.gesture.style,style);
  assert.equal(choice.side,style==='alarm'?1:0);
  assert.equal(lines.length,1);
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group();unit.add(parts.find(b=>b.name==='Root'));
  const motion=createMotion(unit,()=>assert.fail('greeting caused impact'));
  const head=unit.getObjectByName('Head'),neutral=head.quaternion.clone();
  const feet=['FootL','FootR'].map(n=>unit.getObjectByName(n));
  const at=b=>b.getWorldPosition(new T.Vector3());
  motion.update(0,{forward:0,turn:0},false);
  const start=feet.map(at);
  let angle=0,drift=0;
  for(let i=0;i<Math.floor(hz*choice.gesture.duration);i++){
    motion.restore();
    motion.update(1/hz,{brain:{decide:()=>choice},turn:0,forward:0},false);
    angle=Math.max(angle,head.quaternion.angleTo(neutral));
    feet.forEach((foot,j)=>drift=Math.max(drift,at(foot).distanceTo(start[j])));
  }
  assert(angle>.25);
  assert(drift<1e-5,style+' foot drift '+drift);
  brain.observe(12,style==='alarm'?null:player,origin,1);
  assert.notEqual(decide(brain).gesture.act,'notice');
  brain.observe(1,null,origin,1);
  brain.observe(.1,player,origin,1);
  brain.observe(1,player,origin,1);
  assert.equal(decide(brain).gesture.act,'notice');
  if(style!=='alarm')assert.match(lines.at(-1),/回来|绕回/);
}
const brain=make();
brain.hear(player);brain.observe(4,null,origin,1);
assert.notEqual(decide(brain).gesture.act,'notice');
brain.hear(player);brain.observe(0,null,origin,1);
brain.call({position:new T.Vector3(0,0,13)});
assert(decide(brain).gesture.personal);
brain.observe(11,null,origin,1);
assert.notEqual(decide(brain).gesture.act,'notice');
const moving=make();
for(let i=0;i<100;i++)moving.observe(.05,{x:i%2,z:12},origin,1);
assert.notEqual(decide(moving).gesture.act,'notice');
console.log('Street greetings and planted poses passed');
const arrival=make('calm');
const spawn=new T.Vector3(0,0,22);
for(let frame=0;frame<60;frame++){
  arrival.observe(1/60,spawn,origin,1);
  const action=decide(arrival);
  if(frame<39)assert.deepEqual(action,{forward:0,turn:0});
  if(action.gesture){assert.equal(action.gesture.style,'calm');break;}
}
assert.equal(arrival.status,'俯身问候');
