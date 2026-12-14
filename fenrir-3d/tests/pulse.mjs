// Node 24+, run with node tests/pulse.mjs from the checkout.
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
const {pulseField}=await import(asset('src/pulse.js'));
const {bodyRig,profiles}=await import(asset('src/body.js'));
const jsonLength=file.readUInt32LE(12);
const {nodes,animations,accessors,bufferViews}=JSON.parse(file.subarray(20,20+jsonLength));
const values=index=>{
  const a=accessors[index],view=bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);
  return new Float32Array(file.buffer,file.byteOffset+28+jsonLength+(view.byteOffset||0)+(a.byteOffset||0),
    a.count*({SCALAR:1,VEC3:3,VEC4:4})[a.type]);
};
const idle=animations.find(a=>a.name==='Idle_Breathing');
const clip=new T.AnimationClip('Idle_Breathing',-1,idle.channels.map(({sampler,target})=>{
  const s=idle.samplers[sampler],rot=target.path==='rotation';
  const Track=rot?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack;
  const name=T.PropertyBinding.sanitizeNodeName(nodes[target.node].name);
  const path=rot?'quaternion':target.path==='translation'?'position':'scale';
  return new Track(name+'.'+path,values(s.input),values(s.output),T.InterpolateDiscrete);
}));
for(const hz of [10,30,60,120])for(const spec of Object.values(profiles)){
  const parts=nodes.map(n=>{
    const b=new T.Bone();
    b.name=T.PropertyBinding.sanitizeNodeName(n.name);
    if(n.translation)b.position.fromArray(n.translation);
    if(n.rotation)b.quaternion.fromArray(n.rotation);
    return b;
  });
  nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
  const scene=new T.Scene(),unit=new T.Group(),hits=[],steps=[];
  unit.add(parts.find(b=>b.name==='Root'));
  scene.add(unit);
  unit.rotation.y=.59;unit.position.set(1,0,-3);
  const mixer=new T.AnimationMixer(unit);
  mixer.clipAction(clip).play();
  const rig=bodyRig(unit);
  let motion,size;
  rig.resize(spec,d=>{size=d;motion=createMotion(unit,(...a)=>steps.push(a),d);});
  const field=pulseField(scene,unit,(id,p,c)=>hits.push([id,c]));
  field.begin(size);
  const layer=scene.getObjectByName('Starstring'),count=layer.children.length;
  const input={turn:0,forward:0,plaza:true,onPulse:field.sample};
  const pos=name=>unit.getObjectByName(name).getWorldPosition(new T.Vector3());
  function tick(dt){
    motion.restore();rig.restore();mixer.update(dt);rig.apply();
    field.advance(dt);input.overdrive=field.drive.active;motion.update(dt,input,false);field.follow();
  }
  const advance=d=>{while(d>1e-9){const dt=Math.min(1/hz,d);tick(dt);d-=dt;}};
  tick(0);
  const left=pos('FootL'),right=pos('FootR');
  assert(!field.ready(2)&&field.ready(0)&&field.ready(1));
  assert(!motion.cast(3)&&motion.cast(0)&&!motion.cast(1));
  advance(.33);
  assert.equal(motion.casting,0);
  assert(motion.cast(1)&&!motion.cast(2));
  for(let i=0;i<30;i++)tick(0);
  assert.equal(hits.length,0);
  tick(.18);
  assert(!field.ready(0)&&!field.ready(2));
  assert.equal(hits.length,1);
  assert(layer.children.some(o=>o.position.distanceTo(pos('HandR'))<1e-6));
  assert(pos('HandR').y>pos('HandL').y+3*size.scale);
  assert(pos('FootL').distanceTo(left)<.002&&pos('FootR').distanceTo(right)<.002);
  advance(.91);
  assert(pos('HandL').y>pos('HandR').y+3*size.scale);
  assert.equal(motion.casting,1);
  assert(motion.linking&&field.ready(2)&&!field.ready(1)&&!field.ready(0));
  assert(motion.cast(2));
  advance(1.26);
  assert.equal(motion.casting,2);
  assert.deepEqual(hits,[[0,1],[1,2],[2,3]]);
  assert.equal(steps.length,0);
  // First buffered before contact, second during recovery (+50).
  assert.equal(field.score,625);
  assert(field.hint.includes('合拍'));
  assert(!field.ready(2));
  assert(pos('FootL').distanceTo(left)<.002&&pos('FootR').distanceTo(right)<.002);
  advance(1.1);
  assert(!motion.busy&&field.wave===2&&field.ready(0));
  const remaining=field.remaining;
  tick(0);
  assert.equal(field.remaining,remaining);
  advance(1.6);
  assert.equal(field.chain,0);
  motion.cast(1);tick(.62);
  assert.deepEqual(hits.at(-1),[1,1]);
  motion.cast(0);advance(.73);motion.cancel();field.end();
  advance(.72);
  assert(!layer.visible&&!motion.busy&&hits.length===4&&!field.ready(0));
  field.begin(size);
  unit.position.x-=29;
  motion.cancel();motion.cast(0);advance(.88);
  assert(field.hint.includes('落空')&&field.score===0&&field.ready(0));
  field.reframe();motion.cast(0);advance(.88);
  assert.equal(field.score,100);
  for(let i=0;i<3;i++){
    if(i){assert(motion.cast(0));advance(.89);}
    assert(motion.cast(1));advance(1.04);
    assert(field.ready(2));
    assert(motion.cast(2));advance(1.9);
    assert.equal(field.wave,i+2);
  }
  assert.equal(layer.children.length,count);
  const d=field.drive;
  assert(d.ready&&d.activate()&&!d.activate()&&d.active);
  tick(0);assert.equal(d.seconds,12);
  assert(motion.cast(0));advance(.35);
  assert.equal(hits.at(-1)[0],0);
  assert(!field.ready(0)&&d.energy===0);
  advance(.33);assert(!motion.busy);
  assert(motion.cast(1));advance(.83);
  assert(field.ready(2));
  assert(motion.cast(2));advance(1.94);
  assert(field.wave===5);
  const oldScore=field.score;
  advance(8.15);
  assert(d.active&&motion.cast(0));
  advance(.38);
  assert.equal(field.score,oldScore+200);
  advance(.31);
  assert(!motion.busy&&!d.active&&d.energy===0);
  assert(motion.cast(1));advance(1.1);
  assert.equal(d.energy,25);
  field.reframe();assert(!d.ready&&d.energy===0&&field.score===0);
  field.end();
  // Long phrases use the same real skeleton and freeze while the game is paused.
  field.begin(size,true);input.far=true;
  const relay=scene.getObjectByName('SkyEcho');
  assert(!relay.visible&&field.far);
  const {skyPose}=await import(asset('src/skyEcho.js'));
  const crystals=layer.children.slice(0,3);
  for(const aspect of [.41,.65,1,2.3]){
    const {pos,target,fov}=skyPose(unit,aspect,size);
    const camera=new T.PerspectiveCamera(fov,aspect,.08,600);
    camera.position.copy(pos);camera.lookAt(target);camera.updateMatrixWorld();
    for(const g of crystals){
      const v=g.position.clone().project(camera);
      assert(Math.abs(v.x)<.8&&v.y>0&&v.y<.75&&v.z<1,'crystal outside camera');
    }
  }
  const priorHits=hits.length,priorSteps=steps.length;
  assert(motion.cast(0));advance(.76);
  assert(relay.visible&&field.repeatable===0&&!field.score&&!field.drive.energy);
  assert(field.repeat(0)&&!field.repeat(0)&&!field.repeat(2));
  assert(motion.cast(1));
  const paused=relay.children[1].position.clone();
  for(let i=0;i<60;i++)tick(0);
  assert.equal(paused.distanceTo(relay.children[1].position),0);
  advance(.58);
  assert.equal(field.score,180);assert.equal(field.drive.energy,25);
  advance(1.1);
  assert.equal(field.repeatable,1);assert(!field.ready(2));
  advance(.65);
  assert(field.ready(2)&&motion.cast(2));
  advance(1.12);
  assert(field.repeat(2));advance(.8);
  assert.equal(field.score,180+175+430);
  assert.equal(hits.length,priorHits+3);
  assert.equal(steps.length,priorSteps);
  assert(field.drive.ready&&field.drive.activate());
  advance(1.1);
  assert(field.wave===2&&motion.cast(0));
  advance(.65);
  assert(field.repeatable===0&&field.repeat(0));
  advance(.62);
  assert.equal(field.score,785+2*(100+75+80));
  assert(motion.cast(1));advance(.75);
  assert(relay.visible);
  motion.cancel();field.reframe();advance(1);
  assert(!relay.visible&&!field.score&&!field.drive.energy&&!field.drive.active);
  unit.rotation.y+=Math.PI;motion.cancel();
  assert(motion.cast(1));advance(1.7);
  assert(!field.score&&field.hint.includes('偏离'));
  field.reframe();
  assert(motion.cast(1));advance(.88);
  assert(relay.visible);motion.cancel();field.end();
  field.begin(size);input.far=false;
  advance(1.2);
  assert(!field.far&&!relay.visible&&!field.score&&!field.repeat(1));
  assert(motion.cast(0));advance(.5);
  assert.equal(field.score,100);
  assert.equal(steps.length,priorSteps);
  field.end();
}
console.log('Starstring close and far: 4 simulation rates × 5 rig profiles with GLB idle track passed');
