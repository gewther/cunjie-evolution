// Node 24+, run with node tests/broken-promises.mjs from the checkout.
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
const {hunt}=await import(asset('src/hunt.js'));
const {dialogue}=await import(asset('src/radio.js'));
const origin=new T.Vector3();
const citizen=()=>({root:{position:new T.Vector3(3,0,6)}});
const decide=brain=>brain.decide(origin,0,1,4.48,false);
for(const hz of [15,30,60,120])for(const temper of ['bold','calm','wry']){
  const person=citizen(),brain=hunt([person],false,temper,{},()=>.8);
  brain.advance(3.1);
  const parts=nodes.map(n=>{
    const b=new T.Bone();b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const unit=new T.Group();unit.add(parts.find(b=>b.name==='Root'));
  const motion=createMotion(unit,()=>assert.fail('impact during a feint'));
  const at=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  const tick=dt=>{motion.restore();motion.update(dt,{brain,turn:0,forward:0},false);};
  tick(0);
  const feet=['FootL','FootR'],start=feet.map(at),hand=at('HandL');
  let reach=0;
  tick(1/hz);
  assert(brain.takeLine());assert.equal(brain.takeLine(),'');
  person.root.position.z=21;
  for(let i=0;i<hz*4;i++){
    tick(1/hz);
    feet.forEach((name,j)=>assert(at(name).distanceTo(start[j])<1e-5));
    reach=Math.max(reach,hand.distanceTo(at('HandL')));
    if(i===5){
      const before=at('Head');for(let j=0;j<hz;j++)tick(0);
      assert(before.distanceTo(at('Head'))<1e-6);
      assert.equal(brain.takeLine(),'');
    }
    if(brain.status==='失兴')break;
  }
  assert(reach>1);
  assert.equal(brain.status,'失兴');
  assert(!brain.marked&&!person.locked);
  assert(brain.takeLine());assert.equal(brain.takeLine(),'');
  motion.cancel();
}
for(const temper of ['bold','calm','wry']){
  const person=citizen(),brain=hunt([person],false,temper,{},()=>.84);
  brain.advance(4);
  const first=decide(brain);
  assert.equal(first.gesture.dare,temper);
  const line=brain.takeLine();
  const result=decide(brain);
  assert.equal(result.strike,person);
  assert(line&&brain.takeLine());
  const toy=hunt([citizen()],true,temper,{},()=>.1);
  toy.advance(9);decide(toy);assert(!toy.takeLine());
  const lost=citizen(),other=hunt([lost],false,temper,{},()=>.5);
  other.advance(4);decide(other);other.takeLine();lost.locked=true;
  assert(!decide(other).strike);assert(!other.takeLine());
}
const log=[],button={setAttribute(){}},panel={dataset:{},querySelector:()=>({})};
globalThis.document={getElementById:id=>id==='radio'?panel:button};
const radio=dialogue({speak:(...v)=>log.push(v),stop(){}});
radio.taunt('calm','first');radio.appeal();
assert.deepEqual(log,[['first',false,'冷酷']]);
radio.taunt('wry','second');assert.equal(log.at(-1)[2],'傲慢');
radio.peace(true);radio.taunt('bold','third');assert.equal(log.length,2);
radio.peace(false);button.onclick();radio.taunt('bold','fourth');assert.equal(log.length,2);
console.log('12 rig simulations, escape, loss, interruption and voice priorities passed');
