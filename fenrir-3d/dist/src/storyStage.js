import * as T from 'three';
import {crowd} from './crowd.js';
import {addRouteMap} from './district.js';
import {appealPose} from './appeal.js';
import {actView} from './actClock.js';
import {footsteps} from './finale.js';

const V=T.Vector3;
const smooth=T.MathUtils.smoothstep;
const promiseSet={
  start:[-14.1,15.7],car:[-6.1,6.9],door:[-17,17.5],
  unit:[-.8,.65],yaw:-1.02,aim:-.8,reflection:[-11.1,13.5],item:[-11.25,14.2]
};
const verdictSet={
  start:[-10.1,-6.3],car:[-6.8,-17.3],witness:[-12.75,-13.35],exit:[-.65,-21.1],
  unit:[-6.9,-19.7],yaw:-.72,aim:.28,item:[-12.1,-13.5]
};
const point=([x,z],y=0)=>new V(x,y,z);
const fullEye=1.7;
export function storyLocation(chapter){return chapter==='promise'?promiseSet:verdictSet;}

export function storyStage({chapter,scene,env,unit,camera,nav,state,pose,mist,quality,sound,reduce,onLook}){
  const first=chapter==='promise',set=storyLocation(chapter);
  const prop=(width,height,depth,color,glow=false)=>{
    const material=glow?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.64});
    return new T.Mesh(new T.BoxGeometry(width,height,depth),material);
  };
  const car=env.storyCar(...set.car,!first);
  const exhibit=new T.Group();scene.add(exhibit);
  const mark=point(first?set.car:set.witness);
  const exit=first?null:point(set.exit,1.1);
  const propTarget=point(set.item,.065);
  const item=new T.Group();item.position.copy(propTarget);exhibit.add(item);
  const caseMesh=prop(.14,.042,.25,0x141e29);
  const display=prop(.109,.009,.207,0x8cdcff,true);display.position.y=.024;
  item.add(caseMesh,display);item.visible=!first;
  const glow=new T.PointLight(0x5cbfff,1.5,1.3,2);item.add(glow);
  if(first){
    const shelter=new T.Group();shelter.position.set(-10.95,0,7.4);exhibit.add(shelter);
    for(const z of [-1.5,1.5]){
      const post=prop(.09,2.65,.09,0x617487);post.position.set(0,1.32,z);shelter.add(post);
    }
    const roof=prop(1.42,.13,3.38,0x425767);roof.position.y=2.65;shelter.add(roof);
    const bench=prop(.43,.075,2.6,0x866251);bench.position.set(-.14,.47,0);shelter.add(bench);
    const glass=prop(.05,1.82,2.88,0x7599a5);
    glass.material.transparent=true;glass.material.opacity=.27;glass.material.depthWrite=false;
    glass.position.set(-.48,1.45,0);shelter.add(glass);
    addRouteMap(shelter);
    // A deep jamb frames the existing convenience-store frontage.
    for(const z of [set.door[1]-1.1,set.door[1]+1.1]){
      const jamb=prop(.92,2.9,.24,0x222c38);
      jamb.position.set(-17.3,1.45,z);exhibit.add(jamb);
    }
    const lintel=prop(1.5,.22,2.44,0x283440);
    lintel.position.set(-17.22,2.96,set.door[1]);exhibit.add(lintel);
  }
  const residentGroup=new T.Group();exhibit.add(residentGroup);
  const actor=first?null:crowd(residentGroup,true,true);
  actor?.surface(env.wear.heightAt);actor?.setDetail(2);
  const witness=actor?.people[0];
  const eyeDirection=new V(),towards=new V(),headPos=new V(),cameraYaw=new T.Euler();
  const head=unit.getObjectByName('Head'),tail=unit.getObjectByName('Tail_01');
  const optics=head.getObjectByName('Optics');
  const opticalBase=optics?.scale.clone();
  const unitStart=point(set.unit);
  const player=point(set.start);
  let time=0,step=0,travel=null,fallen=0,guard=false,finished=false;
  let alarm=null,ring=null,lastRing=-9,quiet=false,discarded=-1,focus=-9;
  let hear=-9,hitAt=-9,flee=-1,windup=Infinity,death=Infinity,deathPrep=Infinity,itemCrush=Infinity;
  let leftGround=Infinity,aside=Infinity,leave=Infinity,loom=Infinity,tailHit=-9;
  const fixed={gain:.78,delay:0,pan:0,cutoff:7300};
  const cue=(cue,power=1)=>sound(fixed,power,{cue});
  function move(to,duration){
    travel={from:player.clone(),to:point(to),at:time,duration};
  }
  function impact(p,power=1){
    hitAt=time;
    env.wear.hit(p,1.25,0,power);
    env.triggerStompWave(p.x,p.z,power);
    env.air(p.x,p.z);
    mist.emit(p,0,1,power,true,quality.level,false);
    cue('thud',power);
  }
  function cut(p){
    quiet=true;
    alarm?.();alarm=null;ring?.();ring=null;
    env.storyOutage(p.x,p.z,25);
    sound(fixed,1,{outage:true});
  }
  function event(type,value,at){
    time=at;
    switch(type){
      case 'reflection':cue('gasp',.42);break;
      case 'face':focus=time;break;
      case 'chuckle':head.rotation.z+=.07;cue('gasp',.22);focus=time;break;
      case 'mute':cue('lock',.42);break;
      case 'rush':move([-8.1,9.0],1.1);break;
      case 'carWindup':windup=time;break;
      case 'carHit':
        impact(mark,1.31);car.crush(.49);
        alarm=cue('sceneAlarm');
        if(value)fallen=time;
        break;
      case 'carCut':car.crush(.19);car.cut();cut(mark);break;
      case 'static':hear=time;sound(fixed,.54,{ferry:'radio'});break;
      case 'runSouth':move([-13.15,24],1.65);break;
      case 'tailStrike':tailHit=time;fallen=time;cue('thud',.72);break;
      case 'discard':
        discarded=time;item.visible=true;
        if(value==='headset'){caseMesh.scale.set(.62,1.8,.55);display.scale.set(.28,1,.27);}
        cue('chip',.36);break;
      case 'retreat':move(set.door,1.35);fallen=0;break;
      case 'guard':guard=true;break;
      case 'caught':guard=false;break;
      case 'prepareFatal':deathPrep=time;break;
      case 'fatal':death=time;break;
      case 'chip':
        itemCrush=time;item.scale.y=.15;display.visible=false;glow.intensity=0;
        cue('chip',.75);guard=false;break;
      case 'leave':leave=time;break;
      case 'witnessGasp':cue('gasp',.54);break;
      case 'openExit':aside=time;break;
      case 'witnessHit':
        leftGround=time;ring?.();ring=null;item.visible=false;
        impact(mark,1.17);break;
      case 'stepAside':leave=time;break;
      case 'trade':move([-11.9,-12.0],2.5);break;
      case 'releaseWitness':
        leftGround=time;flee=time;ring?.();ring=null;item.visible=false;cue('open',.7);break;
      case 'approach':loom=time;break;
      case 'smash':
        move([-7.9,-16.7],1.0);cue('chip',.95);alarm=cue('sceneAlarm');
        break;
      case 'defianceHit':
        leftGround=time;ring?.();ring=null;item.visible=false;
        impact(mark,1.5);car.crush(.29);car.cut();cut(mark);
        move([-14.3,-21.4],2.05);break;
      case 'walkExit':move(set.exit,4);break;
      case 'end':finished=true;guard=false;alarm?.();ring?.();break;
    }
  }
  const route={
    start:{x:player.x,z:player.z},startYaw:set.aim,startPitch:first?.045:-.03,
    get locked(){return state.paused||finished;},
    manual(){},
    // The stage marks are deterministic. The player retains raw look input.
    pace(){return 0;},
    get eye(){return fullEye+view.bob+view.shake-view.drop;},
    get roll(){return view.roll;},
    view(x,z,yaw,pitch){
      // Keep the input orientation available for the corner test.
      return {x:player.x,z:player.z,yaw,pitch};
    }
  };
  let view=actView();
  nav.escort(route);
  function facing(target,angle){
    return eyeDirection.dot(towards.subVectors(target,camera.position).normalize())>Math.cos(angle);
  }
  const reflection=first?point(set.reflection,.035):null;
  function advance(now,dt){
    time=now;step=dt;
    if(travel){
      player.lerpVectors(travel.from,travel.to,smooth(time,travel.at,travel.at+travel.duration));
    }else if(!first)player.z=set.start[1]-2.8*smooth(time,0,8.5);
    const down=fallen?smooth(time,fallen,fallen+.26)*(first?1:0):0;
    const steps=first?footsteps(21.55+Math.min(.83,time)):3*smooth(time,0,8.5);
    const hitAge=time-hitAt;
    view=actView({reduced:reduce(),steps,fallen:down,shake:Math.sin(hitAge*40)*Math.exp(-7*hitAge)*.13});
    if(!first&&time>6&&time<54&&leftGround===Infinity&&time-lastRing>=4.5&&dt>0){
      lastRing=time;ring=cue('phoneRing',.35);
    }
  }
  function inspect(dt){
    if(dt<=0)return;
    camera.getWorldDirection(eyeDirection);
    head.getWorldPosition(headPos);
    const yaw=cameraYaw.setFromQuaternion(camera.quaternion,'YXZ').y;
    onLook(dt,{yaw,
      reflection:first&&eyeDirection.y<-.28&&facing(reflection,.72),
      face:facing(headPos,.28),
      exit:!!exit&&facing(exit,.31)
    });
  }
  const fatalFoot=new V();
  const reserve=point([-5,5]);
  function animate(){
    unit.position.copy(unitStart);
    unit.position.x+= (first?0:1.4)*smooth(time,aside,aside+1.45);
    if(Number.isFinite(leave)){
      const walk=smooth(time,leave,leave+(first?4:2));
      unit.position.x+=walk*3.5;unit.position.z-=walk*(first?3.4:1.4);
    }
    if(Number.isFinite(loom))unit.position.z+=2*smooth(time,loom,loom+1.9);
    // Keep a stable planting origin while the two independently posed feet
    // move across the street marks.
    if(first){
      const closing=smooth(time,discarded,discarded+1.25)*(discarded>=0?1:0);
      unit.position.x-=closing*(1-smooth(time,leave,leave+4))*4.1;
      unit.position.z+=closing*(1-smooth(time,leave,leave+4))*3.4;
      const over=smooth(time,deathPrep,deathPrep+.75);
      unit.position.x=T.MathUtils.lerp(unit.position.x,player.x+5.3,over);
      unit.position.z=T.MathUtils.lerp(unit.position.z,player.z-4.7,over);
    }
    const left=first?(time<windup?0:4.1*smooth(time,windup,windup+.52)*(1-smooth(time,windup+.57,windup+.9))):
      (flee>=0?3.1+2.5*smooth(time,flee,flee+.5)*(1-smooth(time,flee+1,flee+2)):
        3.1*(1-smooth(time,leftGround-.32,leftGround)));
    if(!first&&time>=leave){
      const shift=smooth(time,leave,leave+1.85);
      const heel=mark.clone().add(new V(3.6*shift,0,-1.65*shift));
      pose('L',heel,.78*Math.sin(Math.PI*shift));
    }else if(!first||time>=windup&&time<leave&&time<deathPrep)pose('L',mark,left);
    if(first&&time<leave){
      const load=.84*smooth(time,2.5,9)+.88*smooth(time,33,41);
      const preparing=discarded>=0&&time>=discarded+.88&&time<itemCrush+.28;
      if(preparing){
        const reach=smooth(time,discarded+.88,discarded+1.9);
        const claw=reserve.clone().lerp(propTarget,reach);
        pose('R',claw,T.MathUtils.lerp(load,.08,reach)*(1-smooth(time,itemCrush-.16,itemCrush)));
      }else pose('R',reserve,load);
      if(time>=itemCrush&&time<itemCrush+.28)pose('R',propTarget,.025);
    }
    if(Number.isFinite(deathPrep)){
      fatalFoot.copy(player);
      pose('R',fatalFoot,8.4*smooth(time,deathPrep,deathPrep+.55)*(1-smooth(time,death+.3,death+.93)));
    }
    const gaze=Math.atan2(player.x-unit.position.x,player.z-unit.position.z)-set.yaw;
    head.rotation.y+=T.MathUtils.clamp(Math.atan2(Math.sin(gaze),Math.cos(gaze)),-.55,.55)*.64;
    head.rotation.y+=(8*Math.PI/180)*(1-smooth(time,hear+.21,hear+.48));
    head.rotation.x+=.23+.17*smooth(time,loom,loom+1.5)+.09*(1-smooth(time,focus,focus+.66));
    if(tail&&first)tail.rotation.y+=-.68+.91*smooth(time,tailHit,tailHit+.35)*(1-smooth(time,tailHit+.4,tailHit+.8));
    if(optics){
      const focusAmount=1-smooth(time,focus+.35,focus+1.1);
      optics.scale.copy(opticalBase);optics.scale.y*=1-.22*focusAmount;
    }
  }
  function render(){
    car.frame(time,!!alarm);
    display.visible=item.visible&&item.scale.y>.2;
    if(discarded>=0){
      item.position.copy(propTarget);
      item.position.y+=.8*Math.sin(Math.PI*smooth(time,discarded,discarded+.62));
    }
    if(witness){
      witness.root.position.copy(mark);
      if(flee>=0){
        const run=smooth(time,flee,flee+3.4);witness.root.position.z-=10.8*run;
        witness.entry={speed:run<1?4.4:0,yaw:Math.PI,alarm:0};
        residentGroup.visible=run<.99;
      }else residentGroup.visible=leftGround>=time;
      if(residentGroup.visible){
        actor.update(step,unit.position,[],1,null,true,camera,env.reflector.visible);
        if(flee<0)appealPose(witness,.43+Math.sin(time*2.4)*.021,0);
        actor.reframe(camera,env.reflector.visible);
      }
    }
    if(time>death+.32){
      const shade=smooth(time,death+.4,death+.99);
      return shade;
    }
    return 0;
  }
  function frameDeath(){
    if(reduce()||time<deathPrep)return;
    const tilt=smooth(time,deathPrep,deathPrep+.74);
    camera.rotateX((1.27-camera.rotation.x)*tilt*.8);
  }
  return {event,advance,animate,render,inspect,frameDeath,
    get quiet(){return quiet;},get guard(){return guard;},
    suspend(){alarm?.();ring?.();alarm=ring=null;}
  };
}
