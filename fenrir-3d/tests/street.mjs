import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {traffic,crossings}=await import(asset('src/traffic.js'));
const {crowd}=await import(asset('src/crowd.js'));
for(const hz of [30,60,120]){
 const flow=traffic(hz===30);
 const group=new T.Group(),c=crowd(group,hz===30),unit=new T.Vector3();
 const feet=[new T.Vector3(-2.25,2.5,0),new T.Vector3(2.25,2.5,0)];
 let waits=0,wraps=0,walks=0,prev=flow.phase;
 const dt=1/hz;
 for(let i=0;i<hz*105;i++){
   flow.update(dt,c.people,feet,null);
   c.update(dt,unit,feet,1,flow);
   if(prev!==flow.phase&&flow.phase==='walk')walks++;
   prev=flow.phase;
   for(const car of flow.cars){
     if(car.last&&Math.abs(car.z-car.last)>100)wraps++;
     car.last=car.z;
     assert(car.v>=0&&car.v<=8.21);
     for(const b of flow.cars)if(b!==car&&car.dir===b.dir)assert(Math.abs(b.z-car.z)>6.39);
     for(const p of c.people){
       const v=p.root.position;
       assert(Math.abs(car.z-v.z)>2.56||Math.abs(car.x-v.x)>1.27,'contact '+i);
       if(p.waiting)waits++;
     }
     if(flow.phase==='walk')assert(!crossings.some(z=>Math.abs(z-car.z)<4.4));
   }
 }
 console.log(hz,walks,wraps,waits,flow.phase);
 assert(waits>0&&walks>=2&&wraps>3);
 const car=flow.cars[0];
 flow.shock(car.x,car.z,1);assert(car.alarm>1);
}
for(const kind of ['foot','camera']){
  const sim=traffic(false),car=sim.cars[0];
  const point={x:car.x,z:car.z+16};
  const tick=()=>sim.update(.033,[],kind==='foot'?[point]:[],kind==='camera'?point:null);
  for(let i=0;i<160;i++)tick();
  assert(car.v<.1&&car.z<point.z-4);
  point.x=20;
  for(let i=0;i<70;i++)tick();
  assert(car.v>1);
}
