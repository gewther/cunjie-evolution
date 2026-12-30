import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {T,asset,load} from './helpers/rig.mjs';
const {escapeRun}=await import(asset('src/escape.js'));
const {contact,mobileControls}=await import(asset('src/contact.js'));
const {beginStroll,advanceStroll:step,respondStroll:choose,strollChoices,strollPose}=await import(asset('src/palmStroll.js'));
const {beginPinned,respondPinned,advancePinned}=await import(asset('src/pinned.js'));
const {beginIntimate,respondIntimate,advanceIntimate,tryIntimateMove}=await import(asset('src/intimate.js'));
const {BANK}=await import(asset('src/dialogueBank.js'));
const {bondKey,readBond,recordBond,resetBond,bondPersona}=await import(asset('src/bond.js'));
const origin={x:0,z:0};
function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
function setup(temper,db=storage()){
  const r=escapeRun();contact(r,true,()=>0,db);
  r.touch=mobileControls(r);r.locked=false;r.hunt.temper=temper;
  Object.assign(r.player,{x:0,z:8});
  return r;
}
for(const f of ['bond','palmStroll','contact','escape','pickupPlayer','pinned','intimate','fatalities','dialogueBank'])
  assert(!readFileSync(asset('src/'+f+'.js'),'utf8').includes("'three'"));
const db=storage(),clean=readBond(db);
assert.equal(bondKey,'fenrir.bond.v1');assert.equal(clean.encounters,0);
assert.equal(bondPersona(clean).id,'stranger');
db.setItem(bondKey,'bad json');assert.deepEqual(readBond(db),clean);
db.setItem(bondKey,'{"encounters":-1,"defiance":"9","lastTemper":"bad"}');assert.deepEqual(readBond(db),clean);
const broken=new Proxy({},{get(){throw Error('blocked');}});
for(const s of [broken,null]){
  assert.deepEqual(readBond(s),clean);assert.equal(recordBond({encounters:1},s).encounters,1);
  assert.deepEqual(resetBond(s),clean);
}
const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('denied');}});
assert.deepEqual(readBond(),clean);resetBond();recordBond({escapes:1});
if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;
for(const [id,stats] of Object.entries({pet:{obedience:3},rebel:{defiance:3},survivor:{escapes:3},familiar:{},stranger:{}})){
  if(id!=='stranger'){
    recordBond({encounters:1},db);recordBond({encounters:1,...stats},db);
  }
  assert.equal(bondPersona(readBond(db)).id,id);
  for(const entry of [r=>r.contact.talk('call'),r=>beginPinned(r,origin,0),
    r=>beginIntimate(r,'inspect',origin),r=>beginStroll(r,origin)]){
    const r=setup('calm',db);entry(r);
    const text=r.contact.queued?.text||r.contact.reply;
    assert(text);
    if(id!=='stranger')assert.equal(text,BANK['bond_'+id].calm[0]);
    else assert(!Object.keys(BANK).some(k=>k.startsWith('bond_')&&BANK[k].calm.includes(text)));
  }
  const r=setup('wry',db),s=beginStroll(r,origin,0,{skipLift:true});
  step(r,.5);
  for(let i=0;i<3;i++){
    assert(choose(r,'talk_bond'));assert.equal(r.contact.reply,BANK['stroll_g_'+id][0]);
    assert.equal(r.contact.queued.text,BANK['stroll_t_'+id].wry[0]);step(r,s.duration);
  }
  assert.equal(s.outcome,id==='pet'?'perch':'putdown');
  assert.deepEqual(resetBond(db),clean);assert(!db.getItem(bondKey));
}
const {beginPickup,advancePickup}=await import(asset('src/pickupPlayer.js'));
{
  const r=setup('calm',db);
  beginPinned(r,origin,0);respondPinned(r,'name');respondPinned(r,'calm_yield');advancePinned(r,2);
  assert.equal(readBond(db).lastOutcome,'pinned_escape');
  beginIntimate(r,'inspect',origin);advanceIntimate(r,1.5);respondIntimate(r,'submit');
  respondIntimate(r,'obey');advanceIntimate(r,4);
  assert.equal(readBond(db).lastOutcome,'inspect_release');
  const p=beginPickup(r,origin,0);p.stage='putdown';advancePickup(r,4);
  assert.equal(readBond(db).lastOutcome,'pickup_putdown');
  assert.equal(readBond(db).escapes,3);
  beginIntimate(r,'toe',origin);advanceIntimate(r,1.1);respondIntimate(r,'grovel');
  tryIntimateMove(r,1,0,.05);tryIntimateMove(r,1,0,.05);
  assert.equal(readBond(db).lastOutcome,'toe_violation');
  assert.equal(readBond(db).defiance,1);
  const other=setup('calm',db);
  beginPinned(other,origin,0);respondPinned(other,'push');respondPinned(other,'break');advancePinned(other,4);
  assert.deepEqual(readBond(db),{...clean,encounters:4,escapes:3,obedience:3,defiance:2,deaths:1,
    lastOutcome:'pinned_crush',lastTemper:'calm'});
  resetBond(db);
}
function play(t,actions,hz){
  const r=setup(t),c=r.contact,s=beginStroll(r,{x:6,z:2});
  assert(!strollChoices(s));assert.equal(r.pace(.1,true,true),0);assert(!r.touch.dodge(1));
  let next=0,frames=0,deathStage='';
  while(c.stroll||c.pickup){
    if(strollChoices(s)&&next===s.beat){
      assert.equal(strollChoices(s).length,4);
      const action=actions[next++];
      if(action){assert(choose(r,action));assert(!choose(r,action));}
    }
    c.tick(1/hz,s.walkPos,s.walkYaw);
    if(c.pickup)deathStage=c.pickup.stage;
    assert(Math.abs(s.walkPos.x)<=4.5&&Math.abs(s.walkPos.z)<=22);
    assert(++frames<45*hz);
  }
  const b=readBond(c.storage);
  assert.equal(b.encounters,1);assert.equal(b.strolls,+s.completed);
  if(s.completed){assert.equal(s.walkDist,27);assert.equal(s.stepCount,9);}
  if(deathStage){
    assert.equal(c.death,deathStage);assert.equal(b.deaths,1);assert.equal(b.lastOutcome,deathStage);
  }else{
    assert.equal(b.escapes,1);assert.equal(b.favors,+(s.outcome==='perch'));
    assert.equal(b.lastOutcome,'stroll_'+s.outcome);assert(Math.abs(c.truce-(b.favors?8:6))<.101);
  }
  return {outcome:s.outcome,deathStage,b,dist:s.walkDist,steps:s.stepCount,elapsed:+s.elapsed.toFixed(6)};
}
const rim='struggle_rim',lean='lean_in',watch='watch_street';
for(const [t,death] of Object.entries({calm:'devour',bold:'crush',wry:'drop'})){
  for(const [actions,outcome] of [[[lean,lean,watch],'perch'],[[watch,rim,watch],'putdown'],
    [[rim,rim],death],[[rim,watch,rim],death],[[],t==='wry'?'drop':'putdown']]){
    const baseline=play(t,actions,10);
    assert.equal(baseline.outcome,outcome);
    assert.equal(baseline.b.defiance,actions.filter(a=>a===rim).length);
    assert.equal(baseline.b.obedience,actions.filter(a=>a===lean).length);
    for(const hz of [30,60,120])assert.deepEqual(play(t,actions,hz),baseline);
  }
}
const {bodyRig,profiles}=await import(asset('src/body.js'));
const {fitJaw}=await import(asset('src/jaw.js'));
const {createMotion}=await import(asset('src/motion.js'));
const {embodiment,strollCamera}=await import(asset('src/embodiment.js'));
assert.equal(createHash('sha256').update(readFileSync(asset('assets/fenrir_v3_rigged_web.glb'))).digest('hex'),
  '86d2dafd6ce6c60cbebf48a5b6641a360be5dcfe020cf3a53ed7bf89a037e49b');
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
const shell=model.getObjectByName('Fenrir_30m_Mesh');
assert.equal(shell.skeleton.bones.length,27);fitJaw(model);
const {fitHardware}=await import(asset('src/hardware.js'));
const hardware=fitHardware(unit,model,{add(){}});
{
  const r=setup('wry'),c=r.contact;
  r.player.z=25;c.range=25;c.talk('stroll');
  const motion=createMotion(unit,()=>({hits:0}));
  for(let i=0;i<600&&!c.stroll;i++){
    r.sense(1/60,unit.position,unit.rotation.y);
    motion.restore();motion.update(1/60,{turn:0,forward:0,brain:r},false);
    assert(!r.hunt.attack);
  }
  assert.equal(c.stroll?.stage,'lift','summon walks into contact range');
  motion.cancel();unit.position.set(0,0,0);unit.rotation.set(0,0,0);unit.updateMatrixWorld(true);
}
const rig=bodyRig(unit),scene=new T.Scene(),cam=new T.PerspectiveCamera(72,16/9,.08,600);
scene.add(unit,cam);
const canvas={style:{}},effects={},sounds=[];
const body=embodiment(cam,scene,()=>{},{style:{setProperty(k,v){effects[k]=Number(v);}}});

const {handRig}=await import(asset('src/handRig.js'));
const hands=handRig(unit),drive=strollCamera(unit,hands,(k,v)=>sounds.push([k,v]));
const point=new T.Vector3();
function counts(){
  let meshes=0,draws=0;
  scene.traverse(o=>{if(o.isMesh)meshes++;});
  scene.traverseVisible(o=>{if(o.isMesh)draws+=Array.isArray(o.material)?o.geometry.groups.length:1;});
  return {meshes,draws};
}
const carried=setup('calm'),pickup=beginPickup(carried,origin,0);
pickup.stage='hold';
hands.update(0,pickup.side,Infinity);body.update(.1,carried);
const before=counts();
for(const [name,profile] of Object.entries(profiles)){
  let motion;
  unit.rotation.set(0,0,0);unit.position.set(0,0,0);
  rig.resize(profile,d=>{motion=createMotion(unit,()=>{},d);});
  const scale=unit.scale.x;
  let chest=Infinity,head=Infinity,low=Infinity,high=0,maxZ=0;
  for(const sign of [1,-1]){
    const r=setup('calm');r.player.x=sign;
    const s=beginStroll(r,{x:0,z:sign},0);
    const input={brain:r,reduced:false};
    sounds.length=0;
    step(r,2);
    for(let i=0;i<3;i++){
      choose(r,[watch,lean,lean][i]);
      for(let j=0;j<85;j++){frame();step(r,.1);}
    }
    for(let j=0;j<23;j++){frame();step(r,.1);}
    function frame(){
      motion.restore();rig.restore();rig.apply();
      hands.setPose(s.side,strollPose(s));hands.update(0,s.side,Infinity);
      motion.update(.1,input,false);unit.updateMatrixWorld(true);
      drive(cam,r,canvas);body.update(.1,r);cam.updateMatrixWorld();
      assert(body.arms.mesh.visible&&body.legs.mesh.visible&&hands.hands[s.side].mesh.visible);
      assert.deepEqual(counts(),before);
      const visible=v=>v.project(cam).toArray().every(n=>Math.abs(n)<1);
      if(s.stage==='stroll'&&s.beat===0&&Math.abs(s.time-1.5)<.01){
        for(const x of [-.142,.142])assert(visible(body.legs.mesh.localToWorld(new T.Vector3(x,.14,0))));
        const glove=hands.hands[s.side].mesh,{color,position}=glove.geometry.attributes;
        let gold=0;
        for(let j=0;j<color.count;j++){
          if(color.getY(j)>.41&&color.getZ(j)<.06&&visible(glove.localToWorld(point.fromBufferAttribute(position,j))))gold++;
        }
        assert(gold>0,'gold fingertips in view');
        const ray=new T.Raycaster();ray.layers.enableAll();ray.setFromCamera({x:0,y:0},cam);
        shell.skeleton.update();shell.boundingSphere=null;
        assert(!ray.intersectObject(unit,true).some(hit=>hit.object.visible),'street sightline');
      }
      if(s.stage==='verdict'&&s.time>2){
        for(const x of [-.32,.32])assert(visible(unit.getObjectByName('Head').localToWorld(point.set(x,.22,3.25))));
        assert(visible(unit.getObjectByName('Chest').localToWorld(point.set(0,0,3.25))));
      }
      const distance=k=>cam.position.distanceTo(unit.getObjectByName(k).getWorldPosition(point))/scale;
      chest=Math.min(chest,distance('Chest'));head=Math.min(head,distance('Head'));
      low=Math.min(low,cam.position.y/scale);high=Math.max(high,cam.position.y/scale);
      maxZ=Math.max(maxZ,Math.abs(cam.position.z));
      assert(Math.abs(unit.position.z)<=22&&Math.abs(unit.position.x)<=4.5&&Math.abs(cam.position.x)<15);
    }
    assert.equal(sounds.filter(([k,v])=>k==='soleThud'&&v===.45).length,9);
    assert.equal(sounds.filter(([k])=>k==='servoGrip').length,1);
    motion.restore();rig.restore();motion.cancel();
  }
  console.log(name,'Chest Head minY maxY maxAbsZ',...[chest,head,low,high,maxZ].map(n=>n.toFixed(3)));
  assert(chest>=3&&head>=2.6&&low>=18&&high<=28&&maxZ<=33.5);
}
console.log('V76.2 stroll + bond PASS',before);
