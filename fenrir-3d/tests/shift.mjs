import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {createMotion}=await import(asset('src/motion.js'));
const {nightShift,companion,stops,face}=await import(asset('src/nightShift.js'));
const file=readFileSync(asset('assets/fenrir_v3_rigged_web.glb'));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
for(const hz of [15,30,60,120]){
 const parts=nodes.map(n=>{
   const b=new T.Bone();
   b.name=T.PropertyBinding.sanitizeNodeName(n.name);
   if(n.translation)b.position.fromArray(n.translation);
   if(n.rotation)b.quaternion.fromArray(n.rotation);
   return b;
 });
 nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
 const unit=new T.Group(),camera=new T.Camera(),events=[];
 unit.add(parts.find(b=>b.name==='Root'));
 unit.position.set(2,0,stops[0].park);unit.rotation.y=face(stops[0]);
 let steps=0;
 const motion=createMotion(unit,(f,power)=>{assert(power<.5);steps++;});
 const game=nightShift((...args)=>events.push(args));
 const brain=companion(game,camera);
 const left=unit.getObjectByName('HandL');
 const pos=()=>left.getWorldPosition(new T.Vector3());
 function tick(distance=0){
   game.update(1/hz,distance);
   motion.restore();motion.update(1/hz,{brain},false);
   assert(Number.isFinite(pos().length()));
 }
 function until(test,limit=19){
   for(let t=0;t<limit*hz;t++){if(test())return;tick();}
   assert.fail('Timed out in '+game.phase+' at '+unit.position.toArray()+' yaw '+unit.rotation.y);
 }
 for(let i=0;i<3;i++){
   camera.position.set(-14,1.7,stops[i].z);
   for(let j=0;j<hz;j++)tick(4);
   assert.equal(game.phase,'walk');
   events.length=0;
   until(()=>game.phase==='listen');
   assert(Math.abs(unit.position.z-game.stop.park)<.56);
   assert(Math.abs(unit.position.x-2)<.8);
   game.press(0);assert(!game.matched);
   until(()=>game.phase==='echo');
   assert.equal(game.pattern.length,2+i);
   assert.deepEqual(events.filter(e=>e[0]==='note').map(e=>e[1]),game.pattern);
   game.press(game.pattern[0]);game.press((game.pattern[1]+1)%3);
   assert.equal(game.matched,1);assert(game.miss>0);
   const original=game.pattern.slice();
   game.repeat();game.update(0,0);assert(!game.time);
   until(()=>game.phase==='echo');
   assert.deepEqual(original,game.pattern);
   const before=pos();
   game.pattern.forEach(game.press);game.press(0);game.repeat();
   assert.equal(game.phase,'light');
   until(()=>game.lit>i);
   assert(pos().distanceTo(before)>3);
   until(()=>game.phase!=='light');
   assert.equal(events.filter(e=>e[0]==='light').length,1);
 }
 until(()=>game.phase==='end');
 assert(steps>9&&!motion.busy);
 console.log(hz,'Hz • 3 relays, retry, walking, arm gesture, bow OK;',steps,'steps');
}
