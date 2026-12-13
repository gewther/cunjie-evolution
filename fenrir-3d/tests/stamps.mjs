// Node 24+, run with node tests/stamps.mjs from the checkout.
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
const {scuffs,sweepSole}=await import(asset('src/scuff.js'));
const {levels,stampControls}=await import(asset('src/stamps.js'));
const {crowd}=await import(asset('src/crowd.js'));
const input={forward:0,turn:0};
const size={scale:1,foot:1,toe:1};
for(const hz of [10,30,60,120])for(const kind of ['heavy','roll','pull'])for(const level of [0,1,2]){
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
  const preset=levels[level],scene=new T.Scene(),fx=scuffs(scene),c=crowd(scene,true,true);
  const pos=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  const local=v=>unit.worldToLocal(v.clone());
  const yaw=hz===30?Math.PI*.99:hz===10?-1.2:0;
  unit.rotation.y=yaw;
  let peak=0,slides=0,starts=0,last=0,side=0,back=0,impactPoint,paused=false;
  const motion=createMotion(unit,(foot,force)=>{
    contacts.push(force);
    const a=pos(foot.name),b=pos('ToesL');
    impactPoint=local(a);
    assert(Math.abs(a.y-rest.y)<.001);
    return {hits:c.strike(a,b,1,1,1,false,force)};
  },{},(foot,a,b,first,s,g)=>{
    assert(g>last);last=g;
    if(first)starts++;
    slides++;
    assert(Math.abs(b.y-rest.y)<.01,JSON.stringify({g,dy:b.y-rest.y}));
    const offset=local(b).sub(impactPoint);
    side=Math.max(side,offset.x);back=Math.max(back,-offset.z);
    sweepSole(a,b,pos('ToesL'),s,g,size,c,fx,false);
  });
  const frame=dt=>{motion.restore();motion.update(dt,input,false);};
  frame(0);
  const rest=pos('FootL'),support=pos('FootR');
  const target=local(rest);
  target.z+=preset.land;
  if(kind==='pull')target.z+=.55-preset.pull-1;
  else if(kind==='roll'){target.z+=2.5;target.x+=1.8;}
  else target.z+=30;
  target.y=0;
  c.people[0].root.position.copy(unit.localToWorld(target));
  motion.command(kind,level);
  for(let j=0;j<hz*5&&motion.busy;j++){
    frame(1/hz);
    assert(pos('FootR').distanceTo(support)<.002,'support drift');
    peak=Math.max(peak,pos('FootL').y-rest.y);
    if(motion.grinding&&last>.35&&!paused){
      const at=pos('FootL'),n=slides;
      frame(0);assert.equal(slides,n);assert(pos('FootL').distanceTo(at)<.001);paused=true;
    }
  }
  assert.deepEqual(contacts,[preset.power]);
  assert.equal(c.stats.steps,1);assert.equal(c.stats.deaths,kind==='heavy'?0:1);
  assert(!motion.busy&&pos('FootL').distanceTo(rest)<.002);
  assert(Math.abs(peak-preset.height)<.18);
  assert.equal(starts,kind==='heavy'?0:1);
  if(kind==='pull')assert(back>preset.pull-.03&&side<.01);
  if(kind==='roll')assert(side>preset.width-.12&&back<.01);
  fx.update(.01);
  const marks=scene.children[0].count;
  if(kind!=='heavy')assert(paused&&last===1&&marks>0&&marks<=128);
  fx.update(16);assert.equal(scene.children[0].count,0);
  console.log(hz,kind,level,peak.toFixed(2),side.toFixed(2),back.toFixed(2),marks);
}

// Bind the actual selectors to minimal button doubles, including both quick
// actions (pilot and first person). Switching force must not fire a step.
const html=readFileSync(asset('index.html'),'utf8');
const buttons=Array.from(html.matchAll(/<button [^>]*data-(motion|force)="(\w+)"[^>]*>/g),m=>({
  dataset:{[m[1]]:m[2]},setAttribute(k,v){this[k]=v;},
  classList:{toggle(k,v){this[k]=v;}}
}));
const force=buttons.filter(b=>b.dataset.force!=null);
const moves=buttons.filter(b=>b.dataset.motion);
const quick=moves.filter(b=>b.dataset.motion==='heavy');
const strokes=moves.filter(b=>['roll','pull'].includes(b.dataset.motion));
assert.equal(force.length,3);assert.equal(quick.length,2);assert.equal(strokes.length,2);
const selectors={'[data-motion]':moves,'[data-force]':force,'[data-motion="heavy"]':quick,'.stamp-row [data-motion]':strokes};
const calls=[];
const controls=stampControls({querySelectorAll:key=>selectors[key]},m=>calls.push([m,controls.level]));
assert.equal(controls.level,2);
force[0].onclick();assert.equal(calls.length,0);
assert(quick.every(b=>b.textContent==='轻踏'));
strokes[0].onclick();controls.key('Digit2');controls.key('KeyB');
controls.key('Digit3');controls.key('KeyG');quick[1].onclick();
assert.deepEqual(calls,[['roll',0],['pull',1],['roll',2],['heavy',2]]);
controls.show('pull');assert(strokes[1].classList.executing);
controls.show(null);assert(!strokes[1].classList.executing);
console.log('force buttons, quick labels and shortcuts passed');

assert(controls.key('KeyJ'));
assert.deepEqual(calls.at(-1),['leap',2]);
