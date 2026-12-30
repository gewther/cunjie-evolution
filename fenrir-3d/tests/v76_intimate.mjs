import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {T,asset,load} from './helpers/rig.mjs';
const {escapeRun}=await import(asset('src/escape.js'));
const {contact,mobileControls}=await import(asset('src/contact.js'));
const {beginIntimate,advanceIntimate:step,respondIntimate:choose,intimateChoices:options,
  tryIntimateMove}=await import(asset('src/intimate.js'));
const origin={x:0,z:0};
function setup(temper,free=true){
  const run=escapeRun();
  contact(run,free,()=>0);
  run.touch=mobileControls(run);run.locked=false;run.hunt.temper=temper;
  Object.assign(run.player,{x:0,z:8});
  return run;
}
function start(mode,t){
  const run=setup(t),s=beginIntimate(run,mode,origin,0);
  assert.equal(options(s),null);assert(!choose(run,'still'));
  assert.equal(run.pace(.05,true,true),0);assert(!run.touch.dodge(1));
  assert.equal(s.lastCue,mode==='inspect'?'hydraulicKneel':'clawPress');
  step(run,mode==='inspect'?1.5:1.1);
  assert.equal(s.stage,'round1');assert.equal(options(s).length,4);
  return run;
}
for(const mode of ['inspect','toe']){
  const run=setup('wry'),c=run.contact;
  c.range=25;c.talk(mode);run.sense(.1,{x:0,z:-17},0);
  assert(c.summon&&c.engaged&&!c.intimate);
  run.sense(.1,{x:0,z:-8},0);assert.equal(c.intimate.mode,mode);
}
{
  const r=setup('calm',false);
  r.touch.track=true;r.sense(.6,origin,0);r.moving=true;r.sense(.2,origin,0);
  r.moving=false;r.sense(.74,origin,0);assert(!r.contact.intimate);
  r.sense(.01,origin,0);assert.equal(r.contact.intimate.mode,'inspect');
  assert(r.contact.intimateOnce);
}
const cases=[
  ['inspect','calm','touch_snout hold_breath name_soft submit','obey touch_snout plead_low flinch','release to_pickup to_toe to_toe'],
  ['inspect','wry','touch_snout hold_breath name_soft submit','back_step press_forehead stay_still call_bluff','release to_pickup to_toe to_pickup'],
  ['inspect','bold','touch_snout hold_breath name_soft submit','slip_away hold_gaze submit_deep touch_snout','gap to_pickup yield to_reactor'],
  ['toe','calm','call_name admit still grovel','still_final grovel_deep touch_claw defy_claw','release stomp to_pickup to_pinned'],
  ['toe','wry','call_name admit still grovel','roll_gap grovel_deep obey_stay defy_claw','release to_drag to_pinned to_pickup'],
  ['toe','bold','call_name admit still grovel','roll_gap grovel_deep stare_up defy_claw','gap yield to_pickup to_pinned']
];
const counts={};
for(const [mode,t,first,second,results] of cases){
  for(const [i,a] of first.split(' ').entries())for(const [j,b] of second.split(' ').entries()){
    const r=start(mode,t),c=r.contact,s=c.intimate;
    assert.equal(options(s)[i].id,a);assert(choose(r,a));assert(c.reply);
    assert.equal(s.firstChoice,a);assert.equal(s.stage,'round2');
    const gap=t==='wry'?1.4:t==='bold'&&i<2?1.15:0;
    assert.equal(s.gapWindow,gap);assert.equal(options(s)[j].id,b);
    if(gap)assert(options(s)[0].highlight);
    step(r,.6);
    if(mode==='inspect'&&t==='bold')assert.equal(s.heat,.92);
    if(mode==='toe'&&t==='calm')assert.equal(s.toeDepth,.78);
    assert(choose(r,b));assert(c.reply);assert.equal(options(s),null);
    let out=results.split(' ')[j];
    if(out==='gap')out=gap?'release':mode==='inspect'?'to_toe':'to_pinned';
    if(out==='yield')out=i===3?'release':mode==='inspect'?'to_toe':'to_pickup';
    assert.equal(s.outcome,out,[mode,t,a,b].join('/'));
    counts[out]=(counts[out]||0)+1;
    step(r,s.duration);
    assert.equal(c.intimate?.mode,out==='to_toe'?'toe':undefined);
    if(out==='release'){
      assert.equal(c.truce,{calm:6,wry:5,bold:4}[t]);assert.equal(c.cool,6);
      assert.equal(c.betrayArmed,t==='calm');
    }else if(out==='to_pickup')assert.equal(c.pickup.stage,'lift');
    else if(out==='to_pinned')assert.equal(c.pinned.stage,'round1');
    else if(out==='stomp')assert.equal(c.death,'stomp');
    else if(out!=='to_toe')assert.equal(c.hazard.kind,out.slice(3));
  }
  if(t!=='calm'){
    const r=start(mode,t),s=r.contact.intimate;
    choose(r,first.split(' ')[0]);step(r,s.gapWindow);
    assert(!options(s)[0].highlight);choose(r,options(s)[0].id);
    assert.equal(s.outcome,mode==='inspect'?'to_toe':'to_pinned');
  }
  for(const hz of [10,30,60,120]){
    const r=setup(t),s=beginIntimate(r,mode,origin,0);
    const expected=(mode==='inspect'?1.5+(t==='bold'?17.5:21):1.1+(t==='bold'?16.5:20));
    let frames=0;
    while(!s.outcome&&frames<25*hz){step(r,1/hz);frames++;}
    assert.equal(frames,Math.round(expected*hz));
    assert.equal(s.outcome,mode==='inspect'?'to_toe':'stomp');
    step(r,s.duration);
    if(mode==='toe')assert.equal(r.contact.death,'stomp');
    else assert.equal(r.contact.intimate.mode,'toe');
  }
}
for(const t of ['calm','wry','bold']){
  const r=start('toe',t),s=r.contact.intimate,depth=s.toeDepth,id=s.cueId;
  tryIntimateMove(r,1,0,.05);
  assert.equal(s.movedViolation,t!=='bold');assert.equal(s.movePulse,1);
  if(t!=='bold'){
    assert(s.toeDepth>depth&&s.cueId>id&&s.lastCue==='clawPress');
    assert(r.contact.hintText.includes('别动'));
  }
  if(t==='calm'){
    choose(r,'still');choose(r,'still_final');step(r,s.duration);assert(r.contact.pinned);
  }
}
for(const hz of [10,30,60,120]){
  const r=start('toe','wry'),s=r.contact.intimate;
  choose(r,'still');
  for(let i=0;i<1.6*hz;i++)step(r,1/hz);
  const f=.2/.42;
  assert(Math.abs(s.toeDepth-(.36+.41*f*f*(3-2*f)))<1e-8);
}
{
  const r=start('toe','calm');
  r.intimateMove(0,1,.02);choose(r,'still');choose(r,'touch_claw');
  assert.equal(r.contact.intimate.outcome,'to_pickup');
}
console.log('96 branch pairs',counts);

const {bodyRig,profiles}=await import(asset('src/body.js'));
const {fitJaw}=await import(asset('src/jaw.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {embodiment,intimateCamera}=await import(asset('src/embodiment.js'));
assert.equal(createHash('sha256').update(readFileSync(asset('assets/fenrir_v3_rigged_web.glb'))).digest('hex'),
  '86d2dafd6ce6c60cbebf48a5b6641a360be5dcfe020cf3a53ed7bf89a037e49b');
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
assert.equal(shell.skeleton.bones.length,27);fitJaw(model);
const {fitHardware}=await import(asset('src/hardware.js'));
const hardware=fitHardware(unit,model,{add(){}});
const metal=hardware.root.getObjectByName('Machined');
const ray=new T.Raycaster();ray.layers.enableAll();
{
  const r=setup('wry'),c=r.contact;
  r.player.z=26;c.range=26;c.talk('inspect');
  const motion=createMotion(unit,()=>({hits:0}));
  for(let i=0;i<600&&!c.intimate;i++){
    r.sense(1/60,unit.position,unit.rotation.y);
    motion.restore();motion.update(1/60,{turn:0,forward:0,brain:r},false);
    assert(!r.hunt.attack);
  }
  assert.equal(c.intimate?.mode,'inspect','summon walks into contact range');
  motion.cancel();unit.position.set(0,0,0);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
}
const rig=bodyRig(unit),scene=new T.Scene(),cam=new T.PerspectiveCamera(72,16/9,.08,600);
scene.add(unit,cam);
const canvas={style:{}},effects={},sounds=[];
const body=embodiment(cam,scene,()=>{},{style:{setProperty(k,v){effects[k]=Number(v);}}});
const drive=intimateCamera(unit,k=>sounds.push(k));
const V=T.Vector3,point=new V(),tip=new V();
const meshes=()=>{let n=0;scene.traverse(o=>{if(o.isMesh)n++;});return n;};
const before=meshes();
for(const [name,profile] of Object.entries(profiles)){
  let motion;
  unit.rotation.set(0,0,0);
  rig.resize(profile,d=>{motion=createMotion(unit,()=>{},d);});
  const scale=unit.scale.x,values={head:Infinity,toe:Infinity,low:Infinity,high:0,tip:Infinity};
  for(const mode of ['inspect','toe'])for(const t of ['calm','wry','bold']){
    for(const side of [-1,1]){
      const r=setup(t);r.player.x=side*1.5;
      const s=beginIntimate(r,mode,origin,0);
      const input={brain:r,reduced:false},inspect=mode==='inspect';
      function frame(){
        motion.restore();rig.restore();rig.apply();
        motion.update(1/60,input,false);unit.updateMatrixWorld(true);
        drive(cam,r,canvas,false);body.update(1/60,r,false);
      }
      const n=sounds.length;
      frame();frame();assert.equal(sounds.length,n+1);
      step(r,s.duration);
      for(const pose of ['brace','reach','chest_hold','submissive','freeze','radio','crawl']){
        if(pose==='reach'){choose(r,inspect?'touch_snout':'admit');step(r,.65);}
        s.armPose=pose;s.armTime=.5;
        frame();cam.updateMatrixWorld();
        assert(body.arms.mesh.visible&&!body.legs.mesh.visible);
        assert(Math.abs(cam.position.x)<=15.2&&Math.abs(cam.position.z)<=33.5);
        const bone=unit.getObjectByName(inspect?'Head':'Toes'+s.side);
        bone.getWorldPosition(point);
        const dist=cam.position.distanceTo(point)/scale;
        if(inspect){
          for(const sign of [-1,1]){
            const eye=bone.localToWorld(new V(sign*.32,.22,3.25)).project(cam);
            assert(Math.abs(eye.x)<1&&Math.abs(eye.y)<1&&Math.abs(eye.z)<1);
          }
          assert(dist>=3.8&&cam.position.y>=1.15);values.head=Math.min(dist,values.head);
          assert(effects['--steam']>=.28&&effects['--overheat']<=.34);
        }else{
          assert(dist>=2&&cam.position.y>=.25&&cam.position.y<=.50);
          values.toe=Math.min(dist,values.toe);
          values.low=Math.min(values.low,cam.position.y);values.high=Math.max(values.high,cam.position.y);
          const inv=shell.skeleton.boneInverses[shell.skeleton.bones.indexOf(bone)];
          tip.set(side*6.03,.35,4.42).applyMatrix4(inv).applyMatrix4(bone.matrixWorld);
          values.tip=Math.min(values.tip,tip.y);
          assert(cam.position.distanceTo(tip)>=1.35*scale,'claw tip clear of first-person hands: '+cam.position.distanceTo(tip)/scale);
          const projected=tip.clone().project(cam);
          assert(projected.toArray().every(v=>Math.abs(v)<1),'visible gold tip');
          if(pose==='reach'){
            const eye=unit.getObjectByName('Head').localToWorld(new V(.32,.22,3.25));
            ray.set(cam.position,eye.clone().sub(cam.position).normalize());
            ray.far=8*scale;metal.boundingSphere=null;
            assert.equal(ray.intersectObject(metal,false).length,0,'claw does not mask eye');
            assert(eye.project(cam).toArray().every(v=>Math.abs(v)<1));
          }
          assert(tip.y>=.419&&tip.y<=.921,'claw height '+tip.y);
        }
      }
      if(name==='标准'&&side===1&&t==='calm'&&process.argv.includes('--bench')){
        const samples=[];
        for(let i=0;i<8;i++){
          const start=performance.now();
          for(let j=0;j<300;j++)frame();
          if(i)samples.push((performance.now()-start)/300);
        }
        console.log(mode,'CPU ms',samples.sort((a,b)=>a-b)[3].toFixed(4));
      }
      unit.position.set(side*8,0,29);
      frame();
      assert(Math.abs(cam.position.x)<=15.2&&Math.abs(cam.position.z)<=33.5);
      const anchor=unit.getObjectByName(inspect?'Head':'Toes'+s.side).getWorldPosition(point);
      assert(cam.position.distanceTo(anchor)>=(inspect?3.8:2)*scale);
      unit.position.set(0,0,0);
      r.contact.intimate=null;
      motion.restore();motion.update(0,input,false,0);
      assert(!drive(cam,r,canvas,false));
      const jaw=unit.getObjectByName('Mandible');
      assert(Math.abs(jaw.rotation.x)<1e-6);
      motion.cancel();rig.restore();
    }
  }
  console.log(name,Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.toFixed(3)])));
}
assert.equal(meshes(),before);
console.log('V76.1 intimate PASS');
