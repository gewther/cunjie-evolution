import assert from 'node:assert/strict';
import {T,load,asset} from './helpers/rig.mjs';
const {createMotion}=await import(asset('src/motion.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact,mobileControls,endingFor}=await import(asset('src/contact.js'));
const {scene:model}=await load('fenrir_v3_rigged_web');
const unit=new T.Group();unit.add(model);
for(const hz of [30,60,120]){
  const dt=1/hz;
  for(const spared of [true,false]){
    unit.position.set(0,0,0);unit.rotation.set(0,0,0);
    const run=escapeRun(),c=contact(run,true),touch=mobileControls(run);
    run.locked=false;run.view(2,5,0,0);
    const motion=createMotion(unit,()=>({hits:0}));
    let press=false,down=false;
    if(!spared)c.talk('challenge');
    for(let i=0;i<8*hz;i++){
      run.sense(dt,unit.position,unit.rotation.y);
      motion.restore();motion.update(dt,{turn:0,forward:0,brain:run},false);
      if(c.down&&!press){
        const left=run.hunt.attack.remaining;
        run.locked=true;run.sense(1,unit.position,0);
        motion.restore();motion.update(0,{turn:0,forward:0,brain:run},false);
        assert.equal(run.hunt.attack.remaining,left);
        c.talk('yield');assert.equal(c.passes,0);
        run.locked=false;c.talk('yield');press=true;
        if(!spared)c.talk('radio');
      }
      if(c.fall>0)down=true;
    }
    assert(press&&down);
    assert.equal(run.time,90);
    assert.equal(c.ending,spared?null:'plea');
    if(spared){
      assert(!run.hunt.attack&&!run.hunt.caught&&c.truce>0);
      assert(touch.dodge(-1));assert(!touch.dodge(1));
      let distance=0;
      for(let i=0;i<hz;i++)distance+=touch.step(dt);
      assert(Math.abs(distance+2.726)<1e-5);
      touch.reset();assert.equal(touch.step(dt),0);
    }else{
      assert(c.signal&&c.post>1);
      assert(!touch.dodge(1));assert.equal(run.pace(dt,true,true),0);
    }
    motion.cancel();
  }
}
const run=escapeRun(),c=contact(run,true);
run.locked=false;run.view(0,19,0,0);
run.sense(130,unit.position,0);
assert.equal(run.time,90);assert(!c.engaged);
c.talk('wave');c.footDistance=2;c.talk('touch');assert(c.touched&&c.trust);
c.talk('pass');assert.equal(c.passes,1);
c.talk('challenge');c.talk('yield');assert(c.refused&&c.engaged);
c.refused=false;c.bearing=0;
assert.equal(endingFor(run,c),'signal');
run.yaw=Math.PI;assert.equal(endingFor(run,c),'back');
run.energy=.05;assert.equal(endingFor(run,c),'power');
c.corner=true;assert.equal(endingFor(run,c),'wall');
console.log('Free contact, five endings, signal, retreat, dodge and pause PASS');
const active=escapeRun(),life=contact(active,true);
active.locked=false;
const a=active.hunt.plan({x:active.player.x,z:active.player.z-4},0,1);
a.remaining=2;active.hunt.inside=true;life.down=true;
life.talk('stand');assert(life.stand>0&&active.pace(0,false,true)===6.4);
const left=active.energy;life.talk('stand');assert.equal(left,active.energy);
a.remaining=.7;life.talk('yield');assert(!a.retract&&life.refused);
