import {strollPose} from './palmStroll.js';
import {palmY,palmDepth} from './handRig.js';
import {pickupPose} from './pickupPlayer.js';
import {poseHazard} from './fatalities.js';
import {pressure,pressurePose} from './pressure.js';
import {footprint,clearance} from './footprint.js';
import {secondary} from './secondary.js';
import {signalTime,pleaDuration,beat,strikes,release as tossTime} from './finale.js';
import {levels,full,fury} from './stamps.js';
import {flair} from './flair.js';
import * as T from 'three';
const V=T.Vector3, Q=T.Quaternion, clamp=T.MathUtils.clamp;
const smooth=t=>t*t*(3-2*t);
const up=new V(0,1,0);

// Scratch vectors never escape these synchronous, non-recursive IK solves.
const pivotPos=new V(),childDir=new V(),targetDir=new V();
const delta=new Q(),world=new Q(),parentRotation=new Q();
const line=new V(),bend=new V(),startPos=new V();
const pitchAxis=new V(),pitchDelta=new Q();
function aim(bone,child,to){
  bone.getWorldPosition(pivotPos);
  child.getWorldPosition(childDir).sub(pivotPos).normalize();
  delta.setFromUnitVectors(childDir,targetDir.subVectors(to,pivotPos).normalize());
  bone.getWorldQuaternion(world).premultiply(delta);
  bone.parent.getWorldQuaternion(parentRotation).invert();
  bone.quaternion.multiplyQuaternions(parentRotation,world);
}
function plant(leg,target,root,kneeBias=0){
  const {hip,knee,foot,a,b,rotation}=leg;
  hip.getWorldPosition(startPos);
  line.subVectors(target,startPos);
  const d=clamp(line.length(),Math.abs(a-b)+.001,a+b-.001);
  line.normalize();
  const along=(a*a-b*b+d*d)/(2*d);
  bend.set(kneeBias,0,1).applyQuaternion(root.quaternion);
  bend.addScaledVector(line,-bend.dot(line)).normalize();
  const joint=startPos.addScaledVector(line,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
  aim(hip,knee,joint);
  aim(knee,foot,target);
  foot.quaternion.copy(knee.getWorldQuaternion(parentRotation).invert().multiply(leg.contactRotation).multiply(rotation));
}
const lateral=new V(1,0,0);
const wave=t=>Math.sin(Math.PI*t);
const ease=t=>smooth(clamp(t,0,1));
const facing=yaw=>new Q().setFromAxisAngle(up,yaw);
const forward=yaw=>new V(Math.sin(yaw),0,Math.cos(yaw));

// Apply a pitch about the character's transverse axis, independent of bone roll.
function pitchBone(bone,axis,angle){
  pitchAxis.copy(axis).applyQuaternion(bone.parent.getWorldQuaternion(parentRotation).invert());
  bone.quaternion.premultiply(pitchDelta.setFromAxisAngle(pitchAxis,angle));
}
export function createMotion(root,impact,shape={},scrape=()=>{},heightAt=null){
  const scale=root.scale.x;
  const bone=name=>root.getObjectByName(name);
  const spine=bone('Spine'),pelvis=bone('Pelvis'), chest=bone('Chest'), head=bone('Head'),tail=bone('Tail_01');
  const legs=['L','R'].map(side=>{
    const hip=bone('Thigh'+side), knee=bone('Shin'+side), foot=bone('Foot'+side);
    const home=root.worldToLocal(foot.getWorldPosition(new V())).multiplyScalar(scale);
    // The asset is bound in a wide display stance. Its ankle-to-claw
    // centreline diverges ~14 degrees, even when the root faces straight ahead.
    const sign=Math.sign(home.x);
    const toeIn=-sign*.195;
    const width=Math.max(2.29,1.86*(shape.foot||1)+.32);
    home.x=sign*width*scale;
    return {hand:bone('Hand'+side),toeIn,hip,knee,foot,toes:bone('Toes'+side),arm:bone('UpperArm'+side),forearm:bone('Forearm'+side),
      contact:new V(),contactRotation:new Q(),home,pos:home.clone().applyQuaternion(root.quaternion).add(root.position),orientation:facing(root.rotation.y+toeIn),
      rotation:root.quaternion.clone().invert().multiply(foot.getWorldQuaternion(new Q())),
      a:knee.position.length()*scale,b:foot.position.length()*scale};
  });
  for(const leg of legs){
    leg.toeBindInverse=leg.toes.getWorldQuaternion(new Q()).invert().multiply(root.quaternion);
    leg.toeOffset=leg.toes.getWorldPosition(new V()).sub(leg.foot.getWorldPosition(new V()))
      .applyQuaternion(root.quaternion.clone().invert());
    leg.project=footprint(leg,T,scale,shape);
  }
  // Keep gait destinations on their reference plane. Adjust the IK target
  // separately, so a planted foot never accumulates offsets between frames.
  const track=new Q(),tilt=new Q(),axisX=new V(),axisZ=new V();
  const width=scale*(shape.foot||1);
  function ground(l){
    const target=l.contact.copy(l.pos);
    l.contactRotation.copy(l.orientation);
    if(!heightAt)return target;
    const blend=1-ease((l.pos.y-l.home.y)/(.86*scale));
    if(blend===0)return target;
    track.copy(l.orientation).multiply(facing(-l.toeIn));
    axisZ.set(0,0,1).applyQuaternion(track);
    const yaw=Math.atan2(axisZ.x,axisZ.z),sn=Math.sin(yaw),cs=Math.cos(yaw);
    const sample=(x,z)=>heightAt(l.pos.x+width*(x*cs+z*sn),l.pos.z+width*(z*cs-x*sn));
    const rear=sample(0,-.56),frontC=sample(0,3.42),frontL=sample(-.95,3.25),frontR=sample(.95,3.25);
    const front=frontC*.5+Math.max(frontL,frontR)*.3+Math.min(frontL,frontR)*.2;
    const left=sample(-1.15,1.45),right=sample(1.15,1.45);
    const center=sample(0,1.4);
    const pad=(rear+front+left+right+center*2)/6;
    const pitch=clamp(Math.atan2(rear-front,3.98*width),-.105,.105)*blend;
    const roll=clamp(Math.atan2(right-left,2.3*width),-.095,.095)*blend;
    target.y+=pad*blend+1.4*width*pitch;
    axisX.set(cs,0,-sn);axisZ.set(sn,0,cs);
    l.contactRotation.premultiply(tilt.setFromAxisAngle(axisX,pitch))
      .premultiply(tilt.setFromAxisAngle(axisZ,roll));
    return target;
  }
  function fitReach(){
    for(const l of legs){
      const offset=l.hip.getWorldPosition(new V()).sub(ground(l));
      const reach=Math.sqrt(Math.max(0,(l.a+l.b-.005*scale)**2-offset.x**2-offset.z**2));
      pelvis.position.y-=Math.max(0,offset.y-reach)/scale;
    }
  }
  const tails=[tail,...[2,3,4,5].map(i=>bone('Tail_0'+i))].filter(Boolean);
  const style=flair({head,chest,spine,tails,legs,root});
  const bones=[spine,pelvis,chest,head,...tails,...legs.flatMap(l=>[l.hip,l.knee,l.foot,l.toes,l.arm,l.forearm,l.hand])];
  const follow=secondary({root,pelvis,spine,chest,head,tails,arms:legs.flatMap(l=>[l.arm,l.forearm])});
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reducedQuery=new URLSearchParams(globalThis.location?.search).has('reduced');
  function weightedImpact(foot,power,event){
    follow.impact(power);
    return impact(foot,power,event);
  }
  function finishPose(dt,p,input){
    // Continuous alternating strides share a blend. Targeted hand poses must
    // agree with the exact wrist coordinates used by the gameplay callbacks.
    const constrained=p?.kind==='pulse'||p?.tease;
    const key=p?.kind==='walk'?(p.sprint?'sprint':'walk'):p;
    follow.apply(dt,key,{
      reduced:input.reduced||reducedQuery||reducedMotion?.matches,
      constrained,locked:input.scripted||input.observer||p?.gesture||p?.under
    });
  }
  const saved=bones.map(b=>[b,new V(),new Q()]);
  let posed=false,phase=null,next=0,queued=[],patrolZ=17;
  let velocity=new V(),spin=0,drive=0,effort=0,runIn=false,runTime=.46;
  const stride=Math.min(5.2,4.48*scale*(shape.leg||1));
  const period=1;
  function restore(){
    if(!posed)return;
    for(const [b,p,q] of saved){b.position.copy(p);b.quaternion.copy(q);}
    posed=false;
  }
  const home=(leg,pos,yaw)=>leg.home.clone().applyAxisAngle(up,yaw).add(pos);
  // Transfer weight once, then tuck the trailing foot under the new heading.
  // Both arcs are sampled from their original anchors, never from last frame.
  function turnPose(p,t,input,dt){
    const hop=p.kind==='about';
    if(dt>0&&!hop&&!p.guided&&t<.27&&!queued.length&&input.turn*p.angle>0&&Math.abs(input.forward)<.3){
      // A thumb often starts near the centre. Accept the rest of that flick.
      if(Math.abs(input.turn)>Math.abs(p.stick)){
        p.stick=input.turn;
        p.angle=Math.PI*.5*p.stick*Math.abs(p.stick);
      }
    }
    const weight=wave(t)**2,dir=Math.sign(p.angle);
    const travel=t*(2-t)*.5;
    const spin=p.guided?ease((t-.145)/.76):ease((t-.08)/.81);
    const finish=p.yaw+p.spin*.5+p.angle;
    root.rotation.y=p.yaw+p.spin*travel+p.angle*spin;
    root.position.copy(p.from).addScaledVector(p.initial,travel);
    const flight=clamp((t-.16)/.61,0,1);
    const rise=hop?4.905*(p.duration*.61)**2*flight*(1-flight):0;
    const strength=Math.min(1,Math.abs(p.angle)/1.4);
    const reach=scale*(shape.leg||1);
    for(const a of p.anchors){
      const l=a.leg,lead=l===p.leg;
      const u=hop?flight:clamp((t-(lead?.04:.55))/.41,0,1);
      const blend=ease(u),lift=wave(u)**2;
      const dest=home(l,p.center,finish);
      l.pos.lerpVectors(a.pos,dest,blend);
      const arc=p.yaw+(finish-p.yaw)*blend;
      const radial=home(l,p.center,arc);
      // Keep the ankles separated even at the midpoint of a reversal.
      l.pos.lerp(radial,lift);
      l.pos.y+=rise+reach*lift*(hop?(lead?1.76:1.05):(.34+strength*(lead?1.14:.53)));
      l.orientation.copy(facing(arc+l.toeIn));
      if(u<1)l.orientation.slerp(a.rot,1-ease(u*3));
    }
    const lead=dir*strength;
    const anticipation=wave(clamp(t/.67,0,1))**2;
    const spinePhase=wave(clamp((t-.07)/.66,0,1))**2;
    const settle=wave(clamp((t-.68)/.32,0,1))**2;
    const tailWhip=wave(clamp((t-.14)/.78,0,1))**2;
    pelvis.position.y+=rise/scale-.65*weight-.48*settle-(hop?.85*wave(clamp(t/.24,0,1))**2:0);
    pelvis.position.x-=p.sign*.62*Math.sin(2*Math.PI*t)*weight;
    spine.rotateY(lead*(.16*spinePhase-.09*settle));
    chest.rotateY(lead*(.32*anticipation-.18*settle));
    const glance=p.guided?ease(t/.18)*(1-ease((t-.23)/.43)):wave(clamp(t/.57,0,1))**2;
    head.rotateY(lead*.46*glance);
    chest.rotateX(.16*weight+.11*settle);
    tail.rotateZ(-lead*(.62*tailWhip-.22*settle));
    tail.rotateX(.35*tailWhip-.14*settle);
    for(const l of legs){
      l.arm.rotateZ(-Math.sign(l.home.x)*weight*(hop?.72:.38));
      l.forearm.rotateX(-.48*weight);
    }
    fitReach();
    for(const l of legs)plant(l,l.contact,root);
    if(hop&&!p.hit&&t>=.77-1e-9){
      p.hit=true;
      for(const l of legs)weightedImpact(l.foot,.42,'leap');
    }
  }
  let flick=0;
  // Project a predicted forefoot centre back to a reachable ankle position.
  function landingMark(p,aim){
    const goal=new V(aim.x,p.origin.y,aim.z).sub(p.from).applyAxisAngle(up,-p.yaw);
    goal.x=p.sign*clamp(goal.x*p.sign,.55*scale,5.9*scale);
    goal.z=clamp(goal.z-2.35*width,-1.1*scale,6.4*scale*(shape.leg||1));
    return goal.applyAxisAngle(up,p.yaw).add(p.from);
  }
  function start(input,auto){
    let {turn,forward:push}=input;
    const yaw=root.rotation.y,from=root.position.clone();
    let aiTurn=0,tempo=1,look=null;
    let gesture=null,aimAt=null,tease=false,run=!!input.run&&!auto;
    if(input.brain&&!queued.length){
      const choice=input.brain.decide(from.clone().addScaledVector(velocity,.5),yaw+spin*.5,scale,stride,effort>0);
      run=!!choice.run;turn=choice.turn;push=choice.forward;
      aiTurn=choice.pivot||0;tempo=choice.tempo??1;
      look=choice.look?.root.position.clone()??null;
      if(choice.attack){
        next=choice.attack.side;
        queued.push({kind:'heavy',pressure:pressure(choice.attack),stamp:{...full,drop:.48,height:3.55,toe:0}});
      }
      if(choice.gesture&&!effort){
        gesture=choice.gesture;next=choice.side;
        queued.push(gesture.act==='bluff'||gesture.act==='splash'?'heavy':'gesture');
      }
      if(choice.strike&&!effort){
        tease=choice.tease;next=choice.side;aimAt=choice.strike;
        const action=choice.action;
        if(action==='devour')queued.push({kind:action,stroke:action,crowd:choice.crowd,person:aimAt,finish:input.onIntake});
        else queued.push({kind:'heavy',stroke:['roll','pull'].includes(action)?action:null});
      }
    }else if(auto){
      if(Math.abs(from.z-patrolZ)<Math.max(2.1,stride*.68))patrolZ=-patrolZ;
      const diff=Math.atan2(-from.x,patrolZ-from.z)-yaw;
      const angle=Math.atan2(Math.sin(diff),Math.cos(diff));
      turn=clamp(angle/.42,-1,1);
      push=Math.abs(angle)<.47?clamp((Math.abs(from.z-patrolZ)-stride*.5)/stride,.45,1):0;
    }
    if(flick&&!queued.length&&!auto&&!input.brain&&!input.scripted&&Math.abs(push)<.26&&Math.abs(turn)<.12)turn=flick;
    flick=0;
    const reverse=queued[0]?.kind==='about';
    const snap=!queued.length&&!input.brain&&!input.scripted&&!auto&&
      (input.steering==='quick'||input.steering==='fast')&&Math.abs(turn)>=.12&&Math.abs(push)<.26;
    if(reverse||snap||aiTurn){
      if(reverse)queued.shift();
      const sign=(aiTurn||turn)<0?-1:1;
      const angle=aiTurn||(reverse?sign*Math.PI:Math.PI*.5*turn*Math.abs(turn));
      const index=effort?next:sign>0?0:1;
      const center=from.clone().addScaledVector(velocity,.5);
      const fast=input.steering==='fast';
      // The head acquires the heading first. A larger turn needs more
      // time for a single weight transfer, not a sequence of tiny steps.
      const aiDuration=(.58+.16*Math.abs(aiTurn))*tempo;
      phase={guided:!!aiTurn,kind:reverse||Math.abs(aiTurn)>2?'about':'pivot',stroke:reverse?'about':null,leg:legs[index],
        sign:index?-1:1,angle,stick:turn,center,from,yaw,initial:velocity,spin,time:0,
        duration:aiTurn?aiDuration:reverse?.84:fast?.48:.62,
        anchors:legs.map(leg=>({leg,pos:leg.pos.clone(),rot:leg.orientation.clone()}))};
      next=1-index;
      velocity=new V();spin=drive=effort=0;runIn=false;
      return;
    }
    if(queued.length||Math.hypot(push,turn)<.12)push=turn=0;
    // Shorter pivot steps keep the planted foot fixed. Leave AI cadence alone.
    const manual=!auto&&!input.brain&&Math.abs(turn)>.05;
    const agility=input.brain&&!input.brain.playful?.68:manual?(input.steering==='fast'?1:input.steering==='quick'?.7:0):0;
    const pivot=Math.abs(turn)*(1-Math.min(1,Math.abs(push)));
    const omega=turn*(.34+agility*(.16+.12*pivot));
    const endYaw=yaw+(spin+omega)*.5;
    const delta=forward(endYaw).multiplyScalar(push*stride);
    // A step integrates the incoming and outgoing velocities. Reserve the next
    // half step for braking so the leading foot is already at the stop pose.
    const mid=from.clone().addScaledVector(velocity,.5);
    for(const k of ['x','z']){
      const bound=input.plaza?32:k==='x'?8:input.brain?31:22;
      // A narrower map or handing control back from AI must not invent
      // a corrective step and detach a queued gesture from its phase.
      delta[k]=clamp(mid[k]+delta[k],Math.min(mid[k],-bound),Math.max(mid[k],bound))-mid[k];
    }
    const end=mid.clone().addScaledVector(delta,.5);
    const amount=Math.min(1,Math.hypot(delta.length()/stride,turn));
    const pending=amount>.001?'walk':effort?'close':queued.shift();
    const kind=pending?.kind??pending;
    const stamp=pending?.stamp??full;
    if(!kind)return;
    // Pick one reachable mark after braking. Flight tracking ends on the
    // first downswing. Later strokes never retarget a passing pedestrian.
    if(kind==='devour'){
      if(pending.crowd.peace){pending.notify?.('免伤模式中，吞噬已关闭。');return;}
      let best=Infinity;
      for(const n of pending.crowd.people){
        if(pending.person&&n!==pending.person)continue;
        if(n.dead||n.locked)continue;
        const v=root.worldToLocal(n.root.position.clone());
        const score=(Math.abs(v.x)-3.4)**2+(v.z-6)**2;
        if(v.z<3||score>12.25||score>=best)continue;
        best=score;aimAt=n;next=v.x>=0?0:1;
      }
      if(!aimAt){pending.notify?.('够不着。让路人站在我前方六米左右。');return;}
    }
    if(pending?.rage){
      let best=Infinity;
      for(const person of pending.people){
        if(person.dead||person.locked)continue;
        const v=person.root.position.clone().sub(from).applyAxisAngle(up,-yaw);
        const side=v.x>=0?0:1;
        const dx=Math.abs(v.x)-Math.abs(legs[side].home.x);
        const z=v.z-legs[side].home.z-1.65*scale*(shape.foot||1);
        if(Math.abs(dx)>2.4*scale||z<0||z>5.5*scale*(shape.leg||1))continue;
        const score=dx*dx+(z-3.2*scale)**2;
        if(score<best){best=score;aimAt=person;next=side;}
      }
    }

    const leg=legs[next];
    const landingYaw=endYaw+omega*.5;
    const dest=home(leg,end.clone().addScaledVector(delta,.5),landingYaw);
    if(kind==="heavy")dest.copy(leg.pos); // Preserve the wider stance after a pivot.
    // Make room for the inside toe during a pivot without widening straight strides.
    dest.addScaledVector(lateral.clone().applyAxisAngle(up,landingYaw),
      Math.sign(leg.home.x)*Math.abs(turn)*.62*scale*(shape.foot||1));
    const signed=delta.dot(forward(endYaw))/stride;
    // Change cadence, keeping the same world-space footholds.
    const corner=manual&&run&&signed>.53&&Math.abs(turn)>=.72;
    const sprint=kind==='walk'&&run&&signed>.53&&(Math.abs(turn)<.72||corner);
    const brake=runIn&&kind==='close'&&!input.scripted;
    runIn=sprint;
    phase={stamp,brake,look,runTime,stroke:pending?.stroke,scripted:input.scripted,sprint,aimAt,kind,leg,sign:next?-1:1,from,yaw,dest,origin:leg.pos.clone(),orientation:leg.orientation.clone(),
      finalFacing:facing(landingYaw+leg.toeIn),time:0,hit:false,initial:velocity,delta,spin,omega,
      oldDrive:drive,signed,oldEffort:effort,amount,
      duration:kind==='heavy'?stamp.seconds:kind==='squat'?1.9:brake?.64:sprint?(corner?.59:.46):period*(1-.38*agility*pivot)};
    if(pending?.pressure){
      phase.press=pending.pressure;
      phase.duration=phase.press.land+1.2;
      const attack=phase.press.attack;
      if(attack){
        phase.mark=landingMark(phase,attack);
        phase.correction=(attack.style?.shift??1.8)*scale;
      }
    }
    if(pending?.under){
      phase.under=pending.under;
      phase.duration=phase.under.fatal?18+pleaDuration:8;
    }
    if(pending?.rage)phase.beat=0;
    if(kind==='pulse'){
      phase.cast=pending.cast;
      phase.linked=pending.linked;
      // Latch the tempo at the start of the action. Changing the mode
      // mid-gesture must never skip the contact boundary or extend recovery.
      phase.solar=!!input.overdrive;
      phase.far=!!input.far;
      phase.duration=(phase.far?[1.45,1.63,2.05]:[.83,1.02,1.48])[phase.cast]*(phase.solar?.8:1);
    }
    if(sprint)runTime=phase.duration;
    if(kind==='leap'){
      // Freeze the direction on button-down, even if the preceding run
      // still has to finish its planted step before takeoff.
      const {turn:x,forward:z}=pending.vector;
      const reach=Math.min(6,4.8*scale)/Math.max(1,Math.hypot(x,z));
      const offset=new V(x,0,z).multiplyScalar(reach).applyAxisAngle(up,yaw);
      for(const k of ['x','z']){
        const limit=input.plaza?32:k==='x'?8:22;
        // If arriving from an AI-only lane, never teleport back into bounds.
        offset[k]=clamp(from[k]+offset[k],Math.min(-limit,from[k]),Math.max(limit,from[k]))-from[k];
      }
      phase.offset=offset;
      phase.bank=offset.dot(lateral.clone().applyAxisAngle(up,yaw))/Math.max(.01,reach);
      phase.anchors=legs.map(l=>({pos:l.pos.clone(),rotation:l.orientation.clone()}));
      phase.flight=1.08*Math.sqrt(scale);
      phase.touch=.42+phase.flight;
      phase.duration=phase.touch+.57;
    }
    if(gesture){phase.gesture=gesture;phase.duration=gesture.duration;}
    if(kind==='devour'){
      aimAt.locked=true;
      phase.devour=pending;
      phase.tease={start:aimAt.root.position.clone(),size:aimAt.root.scale.clone()};
      phase.duration=6.2;
    }
    if(aimAt&&tease){
      aimAt.locked=true;
      const land=root.localToWorld(new V(phase.sign*2.4,0,4.55*(shape.leg||1)));
      phase.tease={brain:input.brain,start:aimAt.root.position.clone(),land};
      phase.duration=6.3+1.21+4.8+.32*2.24;
    }
    if(kind!=='squat'&&kind!=='pulse')next=1-next;
    velocity=delta;spin=omega;drive=signed;effort=amount;
  }
  // Solve shoulder and elbow against the actual wrist joint of the loaded rig.
  const articulate=head.getObjectByName('Mandible')?.userData.articulate;
  const aperture=s=>ease((s-3.42)/.58)*(1-ease((s-4.56)/.34));
  let halo=head.getObjectByName('IntakeHalo');
  function intake(s){
    if(!halo){
      halo=new T.Mesh(new T.RingGeometry(.88,1,40),new T.MeshBasicMaterial({
        color:0x52eeff,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending
      }));
      halo.name='IntakeHalo';
      halo.position.set(0,-.765,2.83);
      head.add(halo);
    }
    halo.visible=s>3.78&&s<4.94;
    halo.material.opacity=.85*ease((s-3.78)/.35)*(1-ease((s-4.55)/.39));
    halo.scale.setScalar(.36-.34*ease((s-4.04)/.59));
    return halo.getWorldPosition(new V());
  }
  // Pin the courier underfoot with live leg IK so the ten-joint sole and three
  // gold claws hover or press right above the courier's face without clipping.
  let intimateActive=false;
  const claw=new V(),eyeAxis=new V(),rear=new V();
  function playerIntimate(s,input){
    const sign=s.side==='L'?1:-1,leg=legs[sign>0?0:1],other=legs[sign>0?1:0];
    const diff=s.heading-s.yaw,t=s.elapsed,wry=s.temper==='wry';
    const entry=s.stage==='approach'?ease(s.time/s.duration):1;
    root.rotation.y=s.yaw+Math.atan2(Math.sin(diff),Math.cos(diff))*entry;
    const axis=axisX.copy(lateral).applyQuaternion(root.quaternion);
    const forward=axisZ.set(0,0,1).applyQuaternion(root.quaternion);
    const sway=input.reduced?0:Math.sin(t*1.7);
    for(const l of legs){
      l.pos.copy(l.home).applyQuaternion(root.quaternion).add(root.position);
      l.orientation.setFromAxisAngle(up,root.rotation.y+l.toeIn);
    }
    articulate?.(s.jawOpen);
    if(s.mode==='inspect'){
      const k=ease(s.kneel),lean=s.lean,length=shape.leg||1;
      pelvis.position.y-=length*(8.4*k+.55*lean);
      pelvis.position.z+=length*(.8*k+.65*lean);
      pelvis.rotateZ(.11*k*sign);
      pitchBone(spine,axis,.56*k+.16*lean);
      pitchBone(chest,axis,.34*k+.10*lean);
      pitchBone(head,axis,-.58*k-.12*lean);
      // Cancel residual neck pitch against the optical axis of the fitted visor.
      eyeAxis.set(0,0,1).applyQuaternion(head.getWorldQuaternion(world));
      pitchBone(head,axis,(Math.asin(clamp(eyeAxis.y,-1,1))+.085)*k);
      head.rotateZ((wry?.14:.035)*k);
      pitchBone(tail,axis,.7*k);
      tails[1]?.rotateZ(.12*k*sway);
      leg.pos.addScaledVector(forward,4.8*scale*k);
      other.pos.addScaledVector(forward,-8.4*scale*k*length);
      pitchBone(other.arm,axis,-.95*k);
      pitchBone(other.forearm,axis,-.42*k);
      pitchBone(leg.arm,axis,-.48*k);
      pitchBone(leg.forearm,axis,-.84*k);
      fitReach();
      plant(leg,leg.contact,root,sign*.32);
      plant(other,other.contact,root,-sign*.1);
    }else{
      const press=s.toeDepth;
      pelvis.position.y-=1.65*press;
      pitchBone(spine,axis,.34*entry+.12*press);
      pitchBone(head,axis,.54*entry+.14*press);
      if(wry)head.rotateZ(.12*entry);
      const angle=-.34-.18*press;
      // Middle digit ridge in hardware.js relative to Toes in the bind pose.
      // Use the ankle's inward transverse axis so negative flexion lowers the tip.
      const width=shape.foot||1,reach=width*(shape.toe||1);
      claw.set(sign*1.18*width,-.5,2.77*reach).multiplyScalar(scale);
      rear.copy(axis).negate();
      leg.orientation.setFromAxisAngle(up,root.rotation.y-sign*Math.atan2(1.18*width,2.77*reach))
        .premultiply(tilt.setFromAxisAngle(rear,angle));
      const gap=s.gapWindow>0?Math.sin(Math.PI*s.gapWindow/(wry?1.4:1.15)):0;
      leg.pos.addScaledVector(forward,scale*(3.9*entry+.13*sway*gap));
      leg.pos.addScaledVector(axis,-sign*.5*scale*entry);
      const height=clamp(1.06-.34*press+.16*gap,.62,.92);
      leg.pos.y=height-claw.add(leg.toeOffset).applyQuaternion(leg.orientation).y;
      fitReach();
      plant(other,other.contact,root,0);
      plant(leg,leg.contact,root,sign*.16);
    }
  }
  function playerPinned(pin,input){
    const sign=pin.side==='L'?1:-1,leg=legs[sign>0?0:1],other=legs[sign>0?1:0];
    const diff=pin.heading-pin.yaw;
    root.rotation.y=pin.yaw+Math.atan2(Math.sin(diff),Math.cos(diff));
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    const press=clamp((1.15-pin.height)/.9,0,1);
    const wobble=input.reduced?0:pin.temper==='wry'?.06*Math.sin(pin.time*4.5):
      pin.temper==='bold'?.022*Math.sin(pin.time*26):0;
    pelvis.position.y-=2.1*press;
    pitchBone(spine,axis,.28+.18*press);
    pitchBone(head,axis,.52+.22*press);
    head.rotateY(sign*.14);
    if(pin.temper==='wry')head.rotateZ(.11);
    pitchBone(tail,axis,-.38*press);
    other.pos.copy(home(other,root.position,root.rotation.y));
    other.orientation.copy(facing(root.rotation.y+other.toeIn));
    const localStart=root.worldToLocal(new V(pin.start.x,0,pin.start.z));
    const forwardZ=clamp(localStart.z,5.4,8.6);
    const pinLocal=new V(sign*1.85,Math.max(.05,pin.height+wobble)/scale+leg.home.y/scale,forwardZ);
    leg.pos.copy(root.localToWorld(pinLocal));
    leg.orientation.copy(facing(root.rotation.y+leg.toeIn))
      .multiply(new Q().setFromAxisAngle(lateral,-.14-.08*(1-press)));
    fitReach();
    plant(other,other.contact,root,0);
    plant(leg,leg.pos,root,sign*.18);
  }
  // Solve the wrist from the desired eye centre, not the other way round.
  // Keep the elbow outside the chest and the camera on the distal side.
  function playerStroll(st,input){
    root.position.x=clamp(st.walkPos.x,-4.5,4.5);
    root.position.z=clamp(st.walkPos.z,-22,22);
    playerPickup(st,input,strollPose(st,input.reduced));
  }
  // Three touchdowns per block. The support ankle stays in world space
  // while the opposite foot catches up at the viewing stop.
  function strideFoot(l,s,weight){
    const phase=Math.min(3,Math.max(0,s.stepPhase-3*s.beat));
    const i=Math.min(2,Math.floor(phase)),u=phase-i;
    const swing=legs[(3*s.beat+i)%2]===l;
    const from=i===2?4.5:0,to=i===0?4.5:9;
    const at=swing?from+(to-from)*ease(u):[0,4.5,9][i];
    l.pos.z+=s.dir*(at-3*phase)*weight;
    if(swing)l.pos.y+=2.4*scale*wave(u)**2*weight;
  }
  function playerPickup(p,input,stroll=null){
    const pose=p.pose=stroll||pickupPose(p,input.reduced);
    const {reach,up:lift,offer,open,sway}=pose;
    const sign=p.side==='L'?1:-1,leg=legs[sign>0?0:1];
    const diff=(stroll?p.walkYaw:p.heading)-p.yaw;
    const turn=stroll&&p.stage==='lift'?lift:p.stage==='stoop'?ease(p.time/1.1):p.stage==='miss'?p.dip:1;
    root.rotation.y=p.yaw+Math.atan2(Math.sin(diff),Math.cos(diff))*turn;
    const walking=stroll?(p.stage==='stroll'?1:p.stage==='verdict'?1-ease(p.time/.65):0):0;
    const gait=walking?Math.sin(Math.PI*p.stepPhase)*walking:0;
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    const dip=reach*(1-lift),rise=shape.rise||0;
    pelvis.position.y-=(9.25+rise)*dip;
    pelvis.position.z-=.65*dip;
    pitchBone(spine,axis,1.49*dip+.134*lift);
    pitchBone(tail,axis,-1.26*dip);
    if(stroll){
      pelvis.position.y+=.28*gait*gait-.19*walking;
      spine.rotateY(.052*gait);tail.rotateY(-.17*gait);
      const attention=p.beatAnswered||p.stage==='verdict';
      head.rotateY(sign*(attention?.19:.09+.07*Math.sin(p.elapsed*1.5))*lift);
      pitchBone(head,axis,(attention?.11:.04*Math.sin(p.elapsed*1.5))*lift);
    }
    const nod=p.stage==='hold'?(p.temper==='bold'?.06:p.temper==='wry'?.045:.018)*Math.sin(2*p.time):0;
    pitchBone(head,axis,-.84*dip+(.27+nod-.42*offer)*lift+
      (p.stage==='drop'?.61*ease(p.time/.95):0));
    head.rotateY(sign*(.065*lift+.21*dip));
    if(p.temper==='wry')head.rotateZ(.09*lift);
    articulate?.(open);
    for(const l of legs){
      l.pos.copy(home(l,root.position,root.rotation.y));
      if(walking)strideFoot(l,p,walking);
      l.orientation.copy(facing(root.rotation.y+l.toeIn));
    }
    fitReach();
    for(const l of legs){
      plant(l,l.contact,root,Math.sign(l.home.x)*.68*dip);
      if(l!==leg)pitchBone(l.arm,axis,-1.3*dip);
    }
    const {arm,forearm,hand}=leg;
    const qa=arm.quaternion.clone(),qb=forearm.quaternion.clone(),qc=hand.quaternion.clone();
    const a=forearm.position.length()*scale,b=hand.position.length()*scale;
    const shoulder=arm.getWorldPosition(new V());
    const groundPoint=p.landing||p.start;
    const start=root.worldToLocal(new V(groundPoint.x,0,groundPoint.z));
    const groundZ=clamp(start.z,8.85,13.55);
    const goal=new V(sign*(.55+sway),23+rise,7.78);
    if(stroll){
      const blend=p.stage==='verdict'&&['crush','drop','devour'].includes(p.outcome)?1-ease(p.time/2):1;
      goal.x+=sign*1.35*blend;
      goal.y+=.17*gait*gait+2.2*pose.perch;
      goal.z=Math.min(goal.z-.85*pose.perch,(33-p.dir*p.walkPos.z)/scale-1.2*p.lookDown);
    }
    // Arc forward around the flexed knees before returning to chest level.
    goal.lerp(new V(0,1.7/scale,groundZ),1-lift);
    goal.z+=2.15*Math.sin(Math.PI*lift);
    const release=p.stage==='drop'?ease(p.time/.48):0;
    goal.x+=sign*release*5.1;goal.y-=release*.68;
    goal.x+=sign*offer*1.95;goal.y+=offer*1.32;goal.z-=offer*1.53;
    root.localToWorld(goal);
    const wrist=facing(root.rotation.y-sign*1.53*lift)
      .multiply(new Q().setFromAxisAngle(lateral,Math.PI/2+(input.handTilt??pose.tilt)))
      .multiply(facing(sign*1.94*(1-lift)));
    goal.sub(new V(0,palmY,-palmDepth).applyQuaternion(wrist).multiplyScalar(scale));
    const dir=goal.sub(shoulder);
    const d=clamp(dir.length(),Math.abs(a-b)+.001,a+b-.001);
    dir.normalize();
    const pole=new V(sign,-.42,-.24).applyQuaternion(root.quaternion);
    pole.addScaledVector(dir,-pole.dot(dir)).normalize();
    const along=(a*a-b*b+d*d)/(2*d);
    const elbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    aim(arm,forearm,elbow);
    aim(forearm,hand,shoulder.addScaledVector(dir,d));
    hand.quaternion.copy(forearm.getWorldQuaternion(new Q()).invert().multiply(wrist));
    arm.quaternion.slerp(qa,1-reach);forearm.quaternion.slerp(qb,1-reach);hand.quaternion.slerp(qc,1-reach);
  }
  function pickup(p){
    const {time:s,sign,leg,aimAt:n,tease:h}=p;
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    const dip=ease(s/1.35)*(1-ease((s-1.55)/1.8));
    const hold=ease(s/1.25)*(1-ease((s-5.1)/1.1));
    pelvis.position.y-=(9.1+(shape.rise||0))*dip;
    pelvis.position.z-=.8*dip;
    pitchBone(spine,axis,1.48*dip);
    pitchBone(tail,axis,-1.26*dip);
    const open=p.devour?aperture(s):0;
    if(p.devour)articulate?.(open);
    pitchBone(head,axis,.54*hold-.68*dip-.58*open);
    head.rotateY(sign*.34*hold);
    fitReach();
    for(const l of legs){
      plant(l,l.contact,root,Math.sign(l.home.x)*.55*dip);
      if(l!==leg)pitchBone(l.arm,axis,-1.33*dip);
    }
    const {arm,forearm,hand}=leg;
    const a=forearm.position.length()*scale,b=hand.position.length()*scale;
    const shoulder=arm.getWorldPosition(new V());
    const goal=root.localToWorld(new V(sign*3.4,23.3+(shape.rise||0),7.1));
    goal.lerp(h.start.clone().addScaledVector(up,1.6*scale),dip);
    const mouth=p.devour?intake(s):null;
    if(mouth){
      const offer=mouth.clone().addScaledVector(up,1.02*scale)
        .add(new V(sign*1.08,0,1.55).applyQuaternion(root.quaternion).multiplyScalar(scale));
      goal.lerp(offer,ease((s-3.29)/1.06)*(1-ease((s-4.76)/.86)));
    }
    const line=goal.sub(shoulder);
    const d=clamp(line.length(),Math.abs(a-b)+.001,a+b-.001);
    line.normalize();
    const pole=new V(sign,-.7,-.3).applyQuaternion(root.quaternion);
    pole.addScaledVector(line,-pole.dot(line)).normalize();
    const along=(a*a-b*b+d*d)/(2*d);
    const elbow=shoulder.clone().addScaledVector(line,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    const qa=arm.quaternion.clone(),qb=forearm.quaternion.clone();
    aim(arm,forearm,elbow);
    aim(forearm,hand,shoulder.addScaledVector(line,d));
    arm.quaternion.slerp(qa,1-hold);
    forearm.quaternion.slerp(qb,1-hold);
    const v=n.root.position;
    if(mouth&&p.hit)return;
    if(mouth||s<4.9){
      const grip=hand.getWorldPosition(new V()).addScaledVector(up,-1.6*scale);
      grip.y=Math.max(0,grip.y);
      v.lerpVectors(h.start,grip,ease((s-1.32)/.24));
      if(mouth){
        const pull=ease((s-4.02)/.53);
        v.lerp(mouth,pull);
        n.root.scale.copy(h.size).multiplyScalar(1-.98*pull);
        if(s>=4.55-1e-9){
          p.hit=true;
          n.root.scale.copy(h.size);
          if(p.devour.crowd.consume(n))p.devour.finish?.(mouth);
          else release(p);
        }
      }
    }else{
      h.release??=v.clone();
      const t=clamp((s-4.9)/1.2,0,1);
      v.lerpVectors(h.release,h.land,t*t);
    }
  }
  function release(p){
    const n=p.aimAt;
    n.locked=false;
    if(p.devour){
      n.root.position.copy(p.tease.start);
      n.root.scale.copy(p.tease.size);
    }else n.root.position.y=0;
    n.panic=2;
  }
  function perform(p,t){
    const {act,spectator,invitation}=p.gesture;
    if(invitation)t=clamp((p.duration*t-.85)/(p.duration-.85),0,1);
    if(act==='bluff'){
      // Reverse the existing lift before its descent/contact threshold.
      const lift=ease(t/.43)*(1-ease((t-.61)/.39));
      pose(p,.48*lift);
      return;
    }
    const w=ease(t/.28)*(1-ease((t-.69)/.31));
    const beat=Math.sin(t*Math.PI*6);
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    if(p.gesture.dare){
      // Feet stay anchored. The eyes turn back before the shoulders do.
      const style=p.gesture.dare,side=p.sign;
      const turn=ease((t-.1)/.26)*(1-ease((t-.63)/.34));
      const peek=ease((t-.5)/.17)*(1-ease((t-.82)/.18));
      const hand=ease((t-.05)/.23)*(1-ease((t-.57)/.32));
      const nod=ease((t-.14)/.22)*(1-ease((t-.52)/.3));
      if(style==='wry'){
        chest.rotateY(-side*.56*turn);
        head.rotateY(side*(-.65*turn+1.08*peek));
        head.rotateZ(side*.26*peek);
        head.rotateX(.36*peek);
        pitchBone(p.leg.arm,axis,-.8*hand);
        pitchBone(p.leg.forearm,axis,-1.58*hand);
        p.leg.forearm.rotateZ(.4*beat*hand);
      }else if(style==='calm'){
        pelvis.position.y-=1.76*turn;
        chest.rotateX(.34*turn);
        head.rotateX(.4*nod+.24*peek);
        head.rotateZ(-side*.17*nod);
        pitchBone(p.leg.arm,axis,-.58*hand);
        pitchBone(p.leg.forearm,axis,-1.2*hand);
        p.leg.forearm.rotateZ(side*(.25*hand-.65*peek));
      }else{
        const count=Math.sin(4*Math.PI*t)*hand;
        head.rotateX(.25*w+.15*count);
        chest.rotateX(.22*peek);
        pitchBone(p.leg.arm,axis,-1.12*hand);
        pitchBone(p.leg.forearm,axis,-1.62*hand+.36*count);
        p.leg.forearm.rotateZ(side*.28*count);
      }
      tail.rotateZ(side*(.32*turn-.52*peek));
      fitReach();
      for(const l of legs)plant(l,l.contact,root);
      return;
    }
    if(act==='encore'){
      // Open both arms, dip into a bow, then flick one wrist on the rise.
      const spread=ease(t/.22)*(1-ease((t-.31)/.27));
      const dip=ease((t-.27)/.25)*(1-ease((t-.59)/.26));
      const salute=ease((t-.63)/.17)*(1-ease((t-.86)/.14));
      pelvis.position.y-=1.35*dip;
      chest.rotateX(.62*dip);
      head.rotateX(.21*w);
      head.rotateZ(.18*salute);
      tail.rotateZ(.36*beat*w);
      for(const l of legs){
        l.arm.rotateZ(Math.sign(l.home.x)*.86*spread);
        pitchBone(l.arm,axis,.36*dip-(l===p.leg?1.25*salute:0));
        pitchBone(l.forearm,axis,-.58*spread-(l===p.leg?1.42*salute:0));
      }
      p.leg.forearm.rotateZ(.48*Math.sin(t*32)*salute);
      fitReach();
      for(const l of legs)plant(l,l.contact,root);
      return;
    }
    if(act==='notice'){
      const {style,angle}=p.gesture;
      const startle=style==='alarm',quiet=style==='calm',wave=style==='wry';
      const glance=ease(t/.18)*(1-ease((t-.6)/.4));
      const follow=ease((t-.09)/.29)*(1-ease((t-.62)/.38));
      const nod=ease((t-.22)/.18)*(1-ease((t-.4)/.22));
      const yaw=clamp(angle,-1.32,1.32);
      head.rotateY(.68*yaw*glance);
      head.rotateX((startle?.43:.31)*glance+(quiet?.12:.25)*nod);
      head.rotateZ(p.sign*(wave?.24:startle?.17:.06)*w);
      chest.rotateY(.32*yaw*follow);
      chest.rotateX((quiet?.32:.08)*follow);
      pelvis.position.y-=(quiet?1.45:.25)*follow;
      tail.rotateZ(-p.sign*.3*follow);
      if(wave||startle){
        const hand=ease((t-.14)/.2)*(1-ease((t-.64)/.26));
        pitchBone(p.leg.arm,axis,(wave?-1.12:-.36)*hand);
        pitchBone(p.leg.forearm,axis,-1.3*hand);
        p.leg.forearm.rotateZ((wave?.48*beat:.28)*hand);
      }
      fitReach();
      for(const l of legs)plant(l,l.contact,root);
      return;
    }
    if(act==='inspect'){
      // Lean down towards a hand on the shin without shifting either ankle.
      const low=ease(t/.35)*(1-ease((t-.60)/.4));
      pelvis.position.y-=2.2*low;
      spine.rotateX(.18*low);head.rotateX(.11*low);
      for(const limb of legs)limb.arm.rotateZ(-Math.sign(limb.home.x)*.14*low);
      fitReach();
      for(const limb of legs)plant(limb,limb.contact,root);
      return;
    }
    if(act==='scan'||act==='listen'||act==='breathe'){
      const look=ease(t/.22)*(1-ease((t-.56)/.44));
      const lag=ease((t-.12)/.31)*(1-ease((t-.64)/.36));
      const sweep=act==='scan'?.63:act==='listen'?.19:0;
      head.rotateY(p.sign*sweep*look);
      head.rotateX((act==='listen'?.33:.08)*w);
      head.rotateZ(p.sign*(act==='listen'?.21:.035)*look);
      chest.rotateY(p.sign*sweep*.4*lag);
      chest.rotateX(-.06*w);
      pelvis.position.y-=.18*lag;
      tail.rotateZ(-p.sign*.18*lag);
      for(const l of legs){
        l.arm.rotateZ(-Math.sign(l.home.x)*.055*w);
        l.forearm.rotateX(-.14*lag);
      }
      fitReach();
      for(const l of legs)plant(l,l.contact,root);
      return;
    }
    let gaze=0;
    if(spectator){
      const v=spectator.root.position.clone().sub(root.position).applyAxisAngle(up,-p.yaw);
      gaze=clamp(Math.atan2(v.x,v.z),-.8,.8);
    }
    head.rotateY(gaze*w);
    head.rotateX((act==='inspect'?.55:.27)*w);
    head.rotateZ(p.sign*(act==='inspect'?.31:.09)*w);
    tail.rotateZ(.28*beat*w);
    if(act==='turnAway'){
      const turn=ease((t-.18)/.44)*w;
      chest.rotateY(.52*turn);
      head.rotateY(.62*turn);
      head.rotateX(-.35*turn);
      pitchBone(p.leg.arm,axis,-.54*w);
      pitchBone(p.leg.forearm,axis,-1.46*w);
      p.leg.forearm.rotateZ(.44*Math.sin(9*t)*w);
      tail.rotateZ(-.52*turn);
    }else if(act==='dismiss'){
      // An idle wrist flick after leaning in to listen, then turn away.
      const flick=ease((t-.26)/.09)*(1-ease((t-.39)/.24));
      pelvis.position.y-=1.2*w;
      chest.rotateX(.18*w);
      head.rotateZ(-.26*w);
      head.rotateY(-.57*ease((t-.37)/.3)*w);
      pitchBone(p.leg.arm,axis,-.64*w);
      pitchBone(p.leg.forearm,axis,-1.32*w);
      p.leg.forearm.rotateZ(.29*w-.66*flick);
      tail.rotateZ(.38*flick);
    }else if(act==='light'){
      // Dip towards the viewer and extend the signal hand palm first.
      pelvis.position.y-=2.35*w;
      pitchBone(chest,axis,.32*w);
      pitchBone(p.leg.arm,axis,-1.07*w);
      pitchBone(p.leg.forearm,axis,-.43*w);
      p.leg.forearm.rotateZ(-.36*w);
      pitchBone(tail,axis,-.26*w);
    }else if(act==='inspect'){
      pelvis.position.y-=3.8*w;
      chest.rotateX(.43*w);
      chest.rotateY(gaze*.38*w);
    }else if(act==='bow'){
      pelvis.position.y-=1.4*w;
      chest.rotateX(.69*w);
      head.rotateX(.18*w);
      for(const l of legs)pitchBone(l.arm,axis,.37*w);
    }else if(act==='wave'){
      pitchBone(p.leg.arm,axis,-1.32*w);
      pitchBone(p.leg.forearm,axis,-1.48*w);
      p.leg.forearm.rotateZ(.58*beat*w);
      chest.rotateY(-p.sign*.21*w);
    }else{
      chest.rotateY(.48*p.sign*w);
      chest.rotateX(-.14*w);
      for(const l of legs){
        l.arm.rotateZ(Math.sign(l.home.x)*.72*w);
        pitchBone(l.forearm,axis,-1.06*w);
      }
    }
    fitReach();
    for(const l of legs)plant(l,l.contact,root);
  }
  // Keep the world root at street level for cameras. The pelvis follows
  // a ballistic arc while each ankle independently folds under the chassis.
  // Starstring. One planted pose, two independent timings and a longer
  // two-handed cadence. The mixer supplies the neutral pose every frame.
  function pulse(p,t,input){
    const both=p.cast===2,side=p.cast===0?-1:1;
    const ramp=(a,b)=>smooth(clamp((t-a)/(b-a),0,1));
    const wind=ramp(0,.28)*(1-ramp(.28,.51));
    const release=ramp(.27,.51)*(1-ramp(.58,.97));
    const recoil=ramp(.5,.63)*(1-ramp(.63,1));
    const flare=p.solar?wind+recoil*.58:0;
    const twist=both?0:side*(.23*wind-.37*release+.11*recoil);
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    pelvis.position.y-=.48*flare+(both?1.37:.62)*wind+.32*release+.21*recoil;
    pelvis.position.x+=both?0:side*(.43*wind-.31*release);
    spine.rotateX((both?.18:.08)*wind+.12*release-.11*recoil);
    chest.rotateY(twist);
    chest.rotateZ(both?0:side*(.1*wind-.08*release));
    head.rotateY(-twist*.8);
    head.rotateX(-.13*flare+.09*wind-(both?.26:.11)*release);
    if(p.far){
      // Tilt up as the constellation rises. Settle the knees before the
      // upward flourish and carry the follow-through into the tail.
      spine.rotateX(-.24*release);
      head.rotateX(-.35*wind-.24*release);
      pelvis.position.y-=.73*wind;
      tail.rotateZ(.26*side*recoil);
    }
    for(const l of legs){
      const s=Math.sign(l.home.x);
      if(both||side===s){
        // Wind the elbow in, then lead with the wrist. Right: rising arc.
        // Left: outward flourish. The last chord opens both arms together.
        const rise=p.far?(both?1.86:side<0?1.78:1.62):both?1.58:side<0?1.38:1.03;
        if(p.far)l.arm.rotateY(-s*.43*wind);
        l.arm.rotateZ(-s*(.32*flare+(both?.08:.42)*wind+(both?.52:side>0?.46:.12)*release));
        pitchBone(l.arm,axis,(both?-.61:.34)*wind-rise*release+.18*recoil);
        pitchBone(l.forearm,axis,-(both?1.58:1.23)*wind-.32*release-.55*recoil);
      }else{
        pitchBone(l.arm,axis,-.57*wind+.46*release);
        pitchBone(l.forearm,axis,-1.08*wind-.86*release);
      }
    }
    tails.forEach((b,i)=>{
      const wave=ramp(.13+i*.055,.4+i*.055)*(1-ramp(.57+i*.04,1));
      b.rotateX(-(both?.16:.07)*wave-.074*flare);
      b.rotateZ((both?.075:side*.135)*wave);
    });
    fitReach();
    for(const l of legs)plant(l,l.contact,root);
    const fire=!p.hit&&t>=.51-1e-9;
    if(fire)p.hit=true;
    const result=input.onPulse?.(p.cast,t,legs[1].hand,legs[0].hand,fire,p.linked);
    if(fire)p.connected=!!result;
  }
  function leap(p){
    const t=p.time,land=p.touch,air=clamp((t-.42)/p.flight,0,1);
    const wind=ease(t/.245)*(1-ease((t-.245)/.175));
    const tuck=wave(air)**2;
    const push=ease((t-.215)/.24)*(1-ease((air-.28)/.59));
    const sink=ease((t-land)/.16)*(1-ease((t-land-.16)/.41));
    const rise=4.905*p.flight*p.flight*air*(1-air)/scale;
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    root.position.copy(p.from).addScaledVector(p.offset,air);
    pelvis.position.y+=rise-1.73*wind-2.14*sink;
    pelvis.position.x+=p.bank*(.58*wind-.41*sink);
    pelvis.rotateZ(-.085*p.bank*tuck);
    chest.rotateX(.34*wind-.14*push+.15*tuck+.39*sink);
    chest.rotateZ(-p.bank*(.16*push-.09*sink));
    head.rotateX(-.19*wind+.32*tuck-.21*sink);
    head.rotateY(p.bank*.48*ease(t/.2)*(1-ease((air-.66)/.34)));
    tail.rotateX(-.74*wind-.34*tuck-.85*sink);
    tail.rotateZ(-.32*p.bank*push);
    for(let i=1;i<tails.length;i++){
      const lag=t-i*.063;
      tails[i].rotateX(-.075*ease(lag/.26)*(1-ease((lag-.43)/.46)));
      tails[i].rotateZ(-.11*p.bank*ease(lag/.41)*(1-ease((lag-.58)/.54)));
    }
    for(let i=0;i<2;i++){
      const l=legs[i],side=i?-1:1,lead=l===p.leg;
      l.pos.copy(p.anchors[i].pos).addScaledVector(p.offset,air);
      l.orientation.copy(p.anchors[i].rotation);
      const flex=(lead?-.24:.4)*tuck;
      l.orientation.premultiply(new Q().setFromAxisAngle(axis,flex));
      pitchBone(l.toes,axis,-.12*tuck);
      l.pos.y+=scale*(rise+(lead?3.4:2.1)*tuck);
      l.pos.addScaledVector(forward(p.yaw),scale*(lead?2.54:-1.97)*tuck);
      pitchBone(l.arm,axis,.92*wind-(lead?.49:1.64)*push-.73*sink);
      l.arm.rotateZ(-side*(.65*tuck+.38*sink));
      pitchBone(l.forearm,axis,-.6*wind-.82*push-.55*sink);
    }
    fitReach();
    for(const l of legs)plant(l,l.contact,root,l===p.leg?.11*tuck:-.11*tuck);
    if(!p.hit&&t>=land-1e-9){
      p.hit=true;
      // Two actual footprints, one coordinated landing. Share the energy.
      for(const l of legs)weightedImpact(l.foot,.72,'leap');
    }
  }
  function finishSignal(p){
    const v=p.under,a=v.elapsed,leg=p.leg,other=legs.find(l=>l!==leg);
    const {dir,travel}=v,axis=lateral.clone().applyQuaternion(root.quaternion);
    const rise=ease((a-8.62)/1.2),flick=ease((a-9.46)/.44);
    const down=ease((a-9.9)/.89),step=ease((a-11)/1.25);
    const coil=beat(a),stride=ease((a-10.45)/2.05);
    const hook=rise*(1-down);
    v.lift=coil.lift;
    root.position.copy(p.from).addScaledVector(dir,travel*stride);
    other.pos.copy(v.support).addScaledVector(dir,travel*step);
    other.pos.y+=scale*1.55*Math.sin(Math.PI*step);
    leg.pos.copy(p.origin).addScaledVector(dir,p.stamp.land*scale*(shape.leg||1)
      +scale*(-2.44*ease((a-8.2)/.55)+1.1*flick+1.34*down)+travel*ease((a-12.3)/1.01));
    leg.pos.y+=scale*(4.05*hook+coil.lift);
    leg.orientation.copy(p.finalFacing).premultiply(new Q().setFromAxisAngle(axis,-.37*hook-.026*coil.lift));
    pitchBone(leg.toes,axis,-.24*hook);
    const weight=coil.lift*.1+hook*.56;
    pelvis.position.y-=.77*coil.brace+.29*Math.sin(Math.PI*step);
    pelvis.position.x-=p.sign*(weight*.85-.47*Math.sin(Math.PI*step));
    head.rotateX(.34);
    chest.rotateX(.13+.29*coil.brace-.15*weight);
    chest.rotateY(.16*p.sign*weight);
    tail.rotateZ(-.31*p.sign*weight);
    tail.rotateX(-.33*weight);
    for(const l of legs){
      pitchBone(l.arm,axis,(l===leg?1:-1)*(.44*weight-.19*coil.brace));
      pitchBone(l.forearm,axis,-.34*weight);
    }
    fitReach();
    for(const l of legs)plant(l,l.contact,root,l===leg?.18*weight*p.sign:0);
    leg.toes.getWorldPosition(v.tip);
    v.tip.addScaledVector(dir,scale*(shape.foot||1)*1.35);
    if(a<=tossTime+1e-8){v.throwFrom.copy(v.tip);v.throwFrom.y+=.16;}
    if(a>=strikes[v.hits]-1e-9){
      v.hits++;
      weightedImpact(leg.foot,.85+.12*v.hits,'under');
    }
  }
  function pose(p,t){
    const {leg,sign,kind,stamp}=p;
    const heavy=kind==='heavy',squat=kind==='squat',walking=!heavy&&!squat;
    const blend=ease(t),weight=wave(t)**2;
    const load=T.MathUtils.lerp(p.oldEffort,p.amount,blend);
    const travel=T.MathUtils.lerp(p.oldDrive,p.signed,blend);
    const swing=-sign*Math.cos(Math.PI*t);
    const axis=lateral.clone().applyQuaternion(root.quaternion);
    const contact=heavy?.68:.88;
    // Load the support leg first. Hold the raised sole still before accelerating down.
    const liftUp=ease((t-.105)/.325);
    const fall=clamp((t-stamp.drop)/(contact-stamp.drop),0,1);
    const raised=liftUp*(1-(p.tease||p.under||p.press?smooth(fall):fall**stamp.curve));
    const reach=ease((t-.2)/.26);
    const driveDown=ease(fall);
    const repeat=p.beat>0;
    const returnStep=p.beat!=null&&p.beat<fury.length-1?0:clamp((t-.81)/.19,0,1);
    const g=p.grind?(p.time>=p.slideEnd-1e-9?1:clamp((p.time-p.slideStart)/p.extra,0,1)):0;
    const pull=p.stroke==='pull',roll=p.stroke==='roll';
    // The sole bites, slides out, then rolls partway back. A rearward
    // rake instead stays parallel to the chassis and brakes at the heel.
    const sweep=pull?ease((g-.08)/.88):roll?
      ease((g-.07)/.45)-.64*ease((g-.55)/.36):
      ease(g/.62)-.36*ease((g-.62)/.38);
    const drag=sweep*(1-ease(returnStep));
    const loadDown=wave(g)**2*stamp.power;
    const u=clamp((t-.09)/(contact-.09),0,1);
    const step=Math.min(1,p.dest.distanceTo(p.origin)/(stride*1.45));
    if(!squat){
      const lift=wave(u)**2;
      leg.pos.lerpVectors(p.origin,p.dest,ease(u));
      leg.orientation.slerpQuaternions(p.orientation,p.finalFacing,ease(u));
      if(heavy){
        const length=scale*(shape.leg||1);
        const toeUp=stamp.toe*ease((t-.22)/.225)*(1-ease(fall/.89));
        const land=stamp.land+(pull?.55:0);
        const extension=(repeat?land+(stamp.apex-land)*raised:p.tease?3.2*reach:Math.max(land,stamp.apex)*reach-
          (Math.max(land,stamp.apex)-land)*driveDown)*(1-ease(returnStep));
        leg.pos.addScaledVector(forward(p.yaw),length*extension);
        if(p.mark){
          leg.pos.lerpVectors(p.origin,p.mark,reach*(1-ease(returnStep)));
          leg.orientation.slerpQuaternions(p.orientation,p.finalFacing,reach);
        }
        if(p.aimAt){
          // Track during lift only. Lock the destination before the foot descends.
          if(!p.offset || (!repeat&&t<stamp.drop&&!p.aimAt.dead)){
            const local=p.aimAt.root.position.clone().sub(p.origin).applyAxisAngle(up,-p.yaw);
            const side=clamp(local.x*sign,-1.8*scale,3.1*scale)*sign;
            const along=clamp(local.z-1.65*scale*(shape.foot||1),-.4*length,6.1*length);
            p.offset=new V(side,0,along-3.2*length).applyAxisAngle(up,p.yaw);
          }
          leg.pos.addScaledVector(p.offset,(repeat?1:ease((t-.15)/.39))*(1-ease(returnStep)));
        }
        if(p.grind){
          pelvis.position.y-=.33*loadDown;
          if(pull){
            leg.pos.addScaledVector(forward(p.yaw),-length*stamp.pull*drag);
            pelvis.position.z-=.69*drag*stamp.power;
            chest.rotateX(-.28*loadDown);
            chest.rotateY(sign*.18*loadDown);
            tail.rotateX(-.25*loadDown);
            pitchBone(leg.arm,axis,.57*loadDown);
            pitchBone(leg.forearm,axis,-.82*loadDown);
          }else{
            leg.pos.addScaledVector(axis,sign*drag*p.width*scale);
            const twist=.19*drag+(roll?.18*Math.sin(g*2*Math.PI)*loadDown:0);
            leg.orientation.premultiply(facing(sign*twist));
            pelvis.position.x+=sign*.54*drag;
            chest.rotateY(-sign*(.12*drag+.17*loadDown));
            chest.rotateZ(-sign*.13*loadDown);
            tail.rotateZ(sign*.21*drag);
          }
        }
        leg.pos.y+=length*(stamp.height*raised+(.37+.4*stamp.power)*wave(returnStep)**2);
        leg.orientation.premultiply(new Q().setFromAxisAngle(axis,-toeUp));
        const preGrip=ease((t-stamp.drop)/(contact-stamp.drop))*(1-ease((t-contact)/.08));
        pitchBone(leg.toes,axis,-.13*raised+.055*preGrip*stamp.power);
      }else leg.pos.y+=scale*lift*(.28+step*(p.sprint?1.65:.84));
      if(walking){
        // Rock from toe to heel, holding the active pivot against the pavement.
        const direction=Math.sign(p.signed||p.oldDrive);
        const pitch=direction*step*(.17*ease((t-.065)/.205)*(1-ease((t-.27)/.36))
          -.105*ease((t-.53)/.29)*(1-ease((t-.88)/.12)));
        const footSize=shape.foot||1;
        const pivot=(pitch>0?5.42+2.5*((shape.toe||1)-1):-1.22)*scale*footSize;
        const offset=new V(0,leg.home.y,-pivot);
        const roll=new Q().setFromAxisAngle(lateral,pitch);
        // Roll down the travel lane, not along the splayed bind-pose axis.
        const track=leg.orientation.clone().multiply(facing(-leg.toeIn));
        leg.pos.add(offset.clone().applyQuaternion(roll).sub(offset).applyQuaternion(track));
        leg.orientation.copy(track).multiply(roll).multiply(facing(leg.toeIn));
        pitchBone(leg.toes,axis,-.045*direction*lift);
      }
    }
    if(walking){
      if(p.sprint){
        if(p.scripted){
          chest.rotateX(.19*weight);
          for(const l of legs)pitchBone(l.forearm,axis,-.84*weight);
        }
        pelvis.position.y+=.22*weight;
        tail.rotateX(-.23*weight);
      }
      if(p.brake){
        // Spread the arms, bend the support knee and let the torso catch up.
        const stop=ease(t/.32)*(1-ease((t-.46)/.54));
        pelvis.position.y-=1.04*stop;
        pelvis.position.z-=.48*stop;
        chest.rotateX(-.32*stop+.16*wave(t)**2);
        tail.rotateX(-.52*stop);
        for(const l of legs){
          l.arm.rotateZ((l===legs[0]?-1:1)*.49*stop);
          pitchBone(l.forearm,axis,-.5*stop);
        }
      }
      if(p.sprint&&!p.scripted){
        // Load the outside leg, banking into the turn before toe-off.
        const lean=clamp(p.omega*2.4,-1,1)*weight;
        pelvis.position.x+=.56*lean;
        pelvis.position.y-=.39*Math.abs(lean);
        chest.rotateZ(-.11*lean);
        head.rotateZ(.14*lean);
        tail.rotateZ(-.22*lean);
      }
      if(p.look){
        // Keep the eyes on the selected position as the chassis decelerates.
        const angle=Math.atan2(p.look.x-root.position.x,p.look.z-root.position.z)-root.rotation.y;
        const glance=ease(t/.31)*(1-ease((t-.66)/.34));
        head.rotateY(clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.55,.55)*glance);
        head.rotateX(.34*glance);
      }
      const intensity=Math.max(p.oldEffort,p.amount);
      // V71 asymmetric gait dynamics: shift weight onto support leg before toe-off,
      // compress on touchdown, and propagate torque pelvis -> spine -> chest -> forearm.
      const preShift=ease(t/.24)*(1-ease((t-.54)/.38));
      const supportLoad=ease(t/.20)*(1-ease((t-.32)/.30));
      const touchSettle=ease((t-.82)/.08)*(1-ease((t-.90)/.10));
      const spineLag=ease((t-.06)/.24)*(1-ease((t-.58)/.36));
      const forearmSwing=-sign*Math.cos(Math.PI*clamp(t-.09,0,1));
      pelvis.position.x-=sign*(.46*preShift+.12*weight)*intensity;
      pelvis.position.y-=load*(.64-.30*weight)+(.30*supportLoad+.26*touchSettle)*intensity;
      pelvis.rotateY(-swing*.068*travel);
      pelvis.rotateZ(sign*(.026*preShift-.014*touchSettle)*intensity);
      spine.rotateY(swing*.048*travel);
      spine.rotateZ(-sign*.018*spineLag*intensity);
      chest.rotateY(swing*.118*travel);
      chest.rotateX(.067*travel+.028*touchSettle*intensity);
      head.rotateY(-swing*.06*travel);
      head.rotateX(-.052*travel);
      tail.rotateZ(sign*(.082*wave(clamp(t-.05,0,1)))*intensity);
      tail.rotateX(-.12*load-.045*touchSettle*intensity);
      for(const limb of legs){
        const side=limb===legs[0]?1:-1;
        pitchBone(limb.arm,axis,side*swing*.255*travel);
        pitchBone(limb.forearm,axis,-.14*load+side*forearmSwing*.068*travel);
      }
    }else{
      if(heavy){
        const preLoad=ease(t/.16)*(1-ease((t-.22)/.24))*stamp.power;
        const balance=ease(t/.24)*(1-ease((t-.56)/.27))*(.28+.72*stamp.power);
        const brace=ease((t-stamp.drop+.02)/(.67-stamp.drop))*(1-ease((t-.78)/.22))*stamp.power;
        const compression=ease((t-contact)/.055)*(1-ease((t-.735)/.19))*stamp.power;
        pelvis.position.x-=sign*(1.52*balance+.26*preLoad+.38*wave(returnStep)**2);
        pelvis.position.y-=.52*stamp.power*wave(clamp(t/.24,0,1))**2+.24*preLoad+.22*balance+.70*brace+1.04*compression;
        pelvis.position.z+=.86*brace;
        pelvis.rotateZ(-sign*.028*balance);
        spine.rotateY(-sign*.075*preLoad+sign*.06*balance);
        spine.rotateX(.065*compression);
        if(p.beat!=null){
          // Stay coiled between hits. Unwind through the planted side.
          const tension=(repeat?1:ease(t/.38))*(1-ease(returnStep));
          spine.rotateX(.14*tension);
          chest.rotateY(sign*(.21*raised-.17*compression));
          head.rotateX(.22*tension);
          for(const limb of legs) pitchBone(limb.forearm,axis,-.49*tension);
        }
        chest.rotateY(sign*.14*balance);
        chest.rotateX(-.095*balance+.24*brace+.09*compression);
        head.rotateX(.32*balance+.09*brace);
        if(p.under?.fatal){
          const {clock:c,side,lane}=p.under;
          const cue=(start,end)=>ease((c-start)/(end-start));
          const listen=cue(2.4,5.4)-cue(14.6,18.4);
          const nod=cue(14.35,14.85)-cue(14.85,15.6);
          const watch=cue(16.5,18.6)-cue(25.3,28.2);
          const call=cue(22.35,23.1)-cue(24.1,26);
          chest.rotateX(.09*listen+.055*watch);
          head.rotateX(.18*listen+.15*nod+.42*watch);
          head.rotateZ(side*(.13*listen-.16*call));
          head.rotateY(side*(.12*listen+watch*(.07+.095*lane*cue(19.8,22.6))));
          tail.rotateZ(side*(.12*nod+.19*call));
        }
        tail.rotateZ(-sign*.24*balance);
        tail.rotateX(-.38*(balance+.8*brace));
        for(const limb of legs){
          const side=limb===leg?1:-1;
          pitchBone(limb.arm,axis,side*(.39*balance-.2*brace));
          pitchBone(limb.forearm,axis,-.42*balance-.21*brace);
        }
      }else{
        pelvis.position.y-=3.4*weight;
        chest.rotateX(.38*weight);
      }
    }
    fitReach();
    for(const l of legs)plant(l,l.contact,root,heavy&&l===leg?sign*.23*raised:0);
    if(!p.hit&&!squat&&t>=contact-1e-9){
      if(p.press){
        p.hit=true;
        weightedImpact(leg.foot,1,p.mark?'under':'pressure');
        return;
      }
      if(p.under){
        p.hit=true;
        p.under.contact=true;
        weightedImpact(leg.foot,1,'under');
        return;
      }
      const count=weightedImpact(leg.foot,heavy?stamp.power:p.sprint?.56:p.brake?.44:.14+.13*step,p.brake?'brake':p.beat!=null?'rage':undefined)?.hits;
      if(p.tease)release(p);
      if(heavy&&p.beat==null&&!p.gesture&&!p.tease&&(p.stroke||(stamp===full&&typeof count==='number'&&count>0))){
        p.grind=true;
        p.extra=p.stroke?stamp.hold+(pull?.18:0):count>1?1.04:.84;
        p.width=roll?stamp.width:count>1?1.85:1.45;
        p.slideStart=stamp.seconds*.76;
        p.slideEnd=p.slideStart+p.extra;
        p.duration+=p.extra;
        p.last=leg.foot.getWorldPosition(new V());
        const toe=leg.toes.getWorldPosition(new V()).sub(p.last);
        p.strokeState={yaw:Math.atan2(toe.x,toe.z),power:stamp.power,kind:p.stroke,
          mark:p.last.clone(),second:false};
        p.strokeState.markYaw=p.strokeState.yaw;
        p.progress=0;
      }
      p.hit=true;
    }
    if(p.grind&&g>p.progress){
      const now=leg.foot.getWorldPosition(new V());
      scrape(leg.foot,p.last,now,p.progress===0,p.strokeState,g);
      p.last=now;p.progress=g;
    }
  }
  function update(dt,input,auto,idleWeight=1){
    const stroll=input.brain?.contact?.stroll;
    const intimate=input.brain?.contact?.intimate;
    if(intimateActive&&!intimate&&!stroll){
      restore();
      articulate?.(0);
      for(const l of legs){
        l.pos.copy(home(l,root.position,root.rotation.y));
        l.orientation.copy(facing(root.rotation.y+l.toeIn));
      }
    }
    intimateActive=!!(intimate||stroll);
    if(intimate||stroll){
      if(phase||queued.length||effort)api.cancel();
      restore();
      for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
      posed=true;
      if(stroll)playerStroll(stroll,input);else playerIntimate(intimate,input);
      return;
    }
    const pin=input.brain?.contact?.pinned;
    if(pin){
      if(phase||queued.length||effort)api.cancel();
      for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
      posed=true;
      playerPinned(pin,input);
      return;
    }
    const hazard=input.brain?.contact?.hazard;
    if(hazard){
      if(phase||queued.length||effort)api.cancel();
      for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
      posed=true;
      poseHazard(hazard,root,{pelvis,spine,head,tails,legs});
      return;
    }
    const player=input.brain?.contact?.pickup;
    if(player){
      if(phase||queued.length||effort)api.cancel();
      for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
      posed=true;
      playerPickup(player,input);
      return;
    }
    input.brain?.advance?.(dt);
    if(dt>0&&phase&&(phase.kind==='walk'||phase.kind==='close')&&!auto&&!input.brain&&!input.scripted&&
        !queued.length&&['quick','fast'].includes(input.steering)){
      if(Math.abs(input.forward)>=.26)flick=0;
      else if(Math.abs(input.turn)>=.12&&(input.turn*flick<=0||Math.abs(input.turn)>Math.abs(flick)))flick=input.turn;
    }
    if(!phase&&dt>0)start(input,auto);
    if(!phase && idleWeight<=0){
      if(dt>0){style.reset();follow.reset();}
      return;
    }
    for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
    posed=true;
    if(!phase){
      // Blend the standing track with authored GLB clips; never snap the feet
      // back to the display stance on the frame after braking.
      style.update(dt,input,null,idleWeight);
      fitReach();
      for(const l of legs)plant(l,l.contact,root);
      if(idleWeight<1){
        for(const [b,p,q] of saved){
          b.position.lerp(p,1-idleWeight);b.quaternion.slerp(q,1-idleWeight);
        }
      }
      finishPose(dt,null,input);
      return;
    }
    do{
      const p=phase;
      // A long frame can cross contact, change direction or start recovery.
      // Resolve each boundary on the ground before consuming leftover time.
      if(p.mark&&p.press.attack.retract&&!p.retreat){
        p.retreat={start:p.time,pose:pressurePose(p.time,p.press.land)};
        p.hit=true;p.press.attack.hit=true;
        p.duration=p.time+1.36;
      }
      if(p.press?.held){
        p.press.land=Math.max(p.press.land,p.time+dt+2.1);
        p.duration=p.press.land+1.2;
      }
      let until=p.duration;
      if(p.press&&!p.hit)until=p.press.land;
      if(p.kind==='about'&&!p.hit)until=p.duration*.77;
      if(p.kind==='leap'&&!p.hit)until=p.touch;
      if(p.kind==='pulse'&&!p.hit)until=p.duration*.51;
      if(p.under&&!p.hit)until=p.under.fatal?pleaDuration+7.75:5.25;
      else if(p.under?.fatal)until=pleaDuration+(p.time<pleaDuration+tossTime-1e-9?tossTime:(strikes[p.under.hits]??18));
      if(p.kind==='heavy'&&!p.gesture&&!p.tease&&!p.under&&!p.press){
        if(!p.hit)until=p.stamp.seconds*.68;
        else if(p.grind&&p.progress<1){
          const turnAt=p.slideStart+p.extra*.53;
          until=p.stroke==='roll'&&p.time<turnAt-1e-9?turnAt:p.slideEnd;
        }
      }
      const slice=Math.min(dt,Math.max(0,until-p.time));
      const before=p.time;
      dt-=slice;p.time+=slice;
      if(slice>0&&input.onMechanism){
        const crossed=t=>before<t&&p.time>=t;
        if(p.tease){
          if(crossed(1.38))input.onMechanism('grip');
          if(p.devour&&crossed(3.42))input.onMechanism('open');
          if(p.devour&&crossed(4.87))input.onMechanism('lock');
        }else if((p.kind==='leap'||p.kind==='about'||p.kind==='heavy')&&crossed(.09)){
          input.onMechanism('drive');
        }
      }
      const elapsed=p.grind?p.time-clamp(p.time-p.slideStart,0,p.extra):p.time;
      let t=Math.min(1,elapsed/(p.grind?p.stamp.seconds:p.duration));
      if(p.press)t=pressurePose(p.time,p.press.land);
      if(p.retreat)t=p.retreat.pose*(1-ease((p.time-p.retreat.start)/1.36));
      // Limit steering speed and stop all correction 0.8 s before contact.
      if(p.mark&&!p.retreat&&slice>0&&before<p.press.land-.8){
        const goal=landingMark(p,input.brain.hunt.predict()).sub(p.mark);
        // Split frames at lift, feint and lock boundaries so slow frames get no extra travel.
        const end=Math.min(p.time,p.press.land-.8);
        const lift=Math.max(0,Math.min(end,1.6)-before)*2.7*scale;
        const resume=p.press.attack.style?.resume??1.6;
        const shift=Math.max(0,end-Math.max(before,resume))*2.7*scale;
        goal.clampLength(0,lift+Math.min(shift,p.correction));
        p.correction=Math.max(0,p.correction-Math.max(0,goal.length()-lift));
        p.mark.add(goal);
      }
      if(p.under){
        // Run the actual lift in reverse to clear the observer before retraction.
        p.under.clock=p.time;
        p.under.elapsed=p.under.fatal?signalTime(p.time):p.time;
        const a=p.under.fatal?Math.min(15.5,p.under.elapsed*2):p.time;
        // Hold overhead, descend to a second hesitation, then settle.
        const s=!p.under.fatal?a:a<3?1.85*a/3:a<5?1.85:
          a<11?1.85+2.15*(a-5)/6:a<12?4:
          a<15.5?4+1.25*(a-12)/3.5:5.25+.36*(a-15.5)/2.5;
        t=s<1.85?.48*s/1.85:s<5.25?.48+.2*(s-1.85)/3.4:
          s<6.05?.68:s<6.95?.68-.2*(s-6.05)/.9:.48*(8-s)/1.05;
        if(!p.under.fatal&&s<5.25)t=s<1.6?.48*s/1.6:s<3.4?.48:.48+.2*(s-3.4)/1.85;
        p.under.time=s;
      }
      if(p.tease&&!p.devour){
        const s=p.time-6.3;
        if(s<0){style.reset();pickup(p);finishPose(slice,p,input);break;}
        if(!p.hit)p.aimAt.root.position.copy(p.tease.land);
        t=s<1.21?.54*s/1.21:s<6.01?.54+.14*(s-1.21)/4.8:Math.min(1,.68+(s-6.01)/2.24);
      }
      if(p.kind==='pivot'||p.kind==='about')turnPose(p,t,input,slice);
      else{
        // Incoming velocity was measured per sprint stride. Brake over that
        // stride's actual duration, leaving a short stationary recoil.
        const travel=p.brake?Math.min(1,p.time/p.runTime):t;
        const acc=.5*travel*travel;
        root.position.copy(p.from).addScaledVector(p.initial,travel-acc).addScaledVector(p.delta,acc);
        root.rotation.y=p.yaw+p.spin*(travel-acc)+p.omega*acc;
        if(p.under?.fatal&&p.under.elapsed>8.2)finishSignal(p);
        else if(p.devour)pickup(p);
        else if(p.kind==='pulse')pulse(p,t,input);
        else if(p.kind==='leap')leap(p);
        else if(p.gesture&&p.gesture.act!=='splash')perform(p,t);
        else pose(p,t);
      }
      if(p.devour)style.reset();else style.update(slice,input,p,idleWeight);
      finishPose(slice,p,input);
      if(p.under&&!p.under.fatal){
        p.under.roof=clearance(p.under.point,p.leg.project()).height;
      }
      if(p.mark){
        const hunt=input.brain.hunt;
        if(p.retreat){hunt.inside=false;hunt.roof=Infinity;}
        else if(slice>0)hunt.sample(p.press.attack,p.leg.project(),p.time,p.press.land,input.brain.cover);
        if(hunt.caught)break;
        if(p.time>=p.duration-1e-9)hunt.finish();
      }
      if(p.time<p.duration-1e-9){
        if(dt<=1e-9)break;
        restore();posed=true;
        continue;
      }
      if(p.beat!=null&&p.beat<fury.length-1){
        p.stamp=fury[++p.beat];
        p.duration=p.stamp.seconds;
        p.hit=false;p.time=0;
        if(dt<=1e-9)break;
        restore();posed=true;
        continue;
      }
      if(!p.scripted&&!input.brain)style.finish(p);
      if(p.tease?.brain?.playful)p.tease.brain.done=true;
      phase=null;
      if(dt>1e-9){
        start(input,auto);
        if(phase){restore();posed=true;}
      }
    }while(phase&&dt>1e-9);
  }
  // Entry is sampled independently of the action queue. Only temporary IK
  // contacts move, leaving the standing anchors untouched even on a skip.
  function arrive({tuck,brace,kneel,step,look,settle}){
    for(const [b,p,q] of saved){p.copy(b.position);q.copy(b.quaternion);}
    posed=true;
    const leg=shape.leg||1;
    pelvis.position.y-=leg*(1.55*brace+5.75*kneel+.35*step);
    pelvis.position.z+=leg*(-.8*brace-1.15*kneel);
    pelvis.position.x-=.64*kneel;
    pelvis.rotateZ(.18*kneel);
    spine.rotateX(.21*tuck+.31*kneel);
    chest.rotateX(.18*brace+.22*kneel);
    chest.rotateY(-.26*kneel+.12*tuck);
    head.rotateX(.27*tuck-.14*kneel-.36*look+.13*settle);
    head.rotateY(.27*look);
    tail.rotateX(.54*brace+.54*tuck+.62*kneel);
    for(let j=1;j<tails.length;j++)tails[j].rotateZ(.09*kneel+.05*tuck);
    for(let i=0;i<2;i++){
      const l=legs[i],s=i?-1:1;
      l.contact.copy(l.home).add(root.position);
      l.contact.y+=scale*((i?3.45:1.55)*tuck+(i?1.5*step:0));
      l.contact.z+=scale*leg*(i?-8.5*brace:2.35*tuck);
      l.contactRotation.copy(l.orientation);
      l.contactRotation.premultiply(tilt.setFromAxisAngle(lateral,(i?.36:-.16)*tuck+.12*i*step));
      pitchBone(l.arm,lateral,-.95*tuck+(i?-.38:.69)*kneel);
      l.arm.rotateZ(-s*(.72*tuck+.36*brace));
      pitchBone(l.forearm,lateral,-.58*tuck-(i?.16:.85)*kneel);
      const offset=l.hip.getWorldPosition(pivotPos).sub(l.contact);
      const reach=Math.sqrt(Math.max(0,(l.a+l.b-.005*scale)**2-offset.x**2-offset.z**2));
      pelvis.position.y-=Math.max(0,offset.y-reach)/scale;
    }
    for(const l of legs)plant(l,l.contact,root,Math.sign(l.home.x)*.19*kneel);
  }
  function storyFoot(side,point,lift){
    const leg=legs[side==='L'?0:1];
    const target=point.clone().addScaledVector(forward(root.rotation.y),-1.45*scale);
    target.y=leg.home.y+(heightAt?.(point.x,point.z)??0)+lift*scale;
    leg.contactRotation.copy(facing(root.rotation.y+leg.toeIn));
    if(heightAt&&lift<.85){
      const blend=1-ease(lift/.85);
      const yaw=root.rotation.y,sn=Math.sin(yaw),cs=Math.cos(yaw);
      const rear=heightAt(target.x-.56*width*sn,target.z-.56*width*cs);
      const front=heightAt(target.x+3.42*width*sn,target.z+3.42*width*cs);
      const leftH=heightAt(target.x-1.1*width*cs+1.4*width*sn,target.z+1.1*width*sn+1.4*width*cs);
      const rightH=heightAt(target.x+1.1*width*cs+1.4*width*sn,target.z-1.1*width*sn+1.4*width*cs);
      const pitch=clamp(Math.atan2(rear-front,3.98*width),-.105,.105)*blend;
      const roll=clamp(Math.atan2(rightH-leftH,2.2*width),-.095,.095)*blend;
      axisX.set(cs,0,-sn);axisZ.set(sn,0,cs);
      leg.contactRotation.premultiply(tilt.setFromAxisAngle(axisX,pitch))
        .premultiply(tilt.setFromAxisAngle(axisZ,roll));
    }
    plant(leg,target,root);
  }
  const api={restore,update,arrive,storyFoot,show:style.show,
    suspend(){
      const handle=pressure();
      queued.push({kind:'heavy',pressure:handle,stamp:{...full,apex:4,land:4,drop:.48,height:3.55,toe:0}});
      return handle;
    },
    get pressure(){return phase?.press??queued.find(p=>p.pressure)?.pressure;},
    underfoot(clear,fatal=false){
      if(phase||effort||queued.length)return null;
      const yaw=root.rotation.y,dir=forward(yaw);
      const length=scale*(shape.leg||1),width=scale*(shape.foot||1);
      for(const land of [5.7,4.7,3.8])for(const index of [next,1-next]){
        const leg=legs[index];
        const point=leg.pos.clone().addScaledVector(dir,land*length+1.5*width);
        if(!clear(point.x,point.z)||land*length<3.8*width)continue;
        next=index;
        const under={fatal,clock:0,elapsed:0,point,yaw,time:0,foot:leg.foot,ankle:leg.home.y};
        if(fatal){
          let travel=5.6*scale;
          const landing=point.clone();
          while(travel>.25*scale){
            landing.copy(point).addScaledVector(dir,travel);
            if(clear(landing.x,landing.z))break;
            travel*=.75;
          }
          if(travel<=.25*scale)continue;
          landing.y=(heightAt?.(landing.x,landing.z)||0)+.23;
          // Keep the existing contact anchor. Approach it sideways from a clear lane.
          const across=lateral.clone().applyQuaternion(root.quaternion).multiplyScalar(Math.sign(leg.home.x));
          let lane=0;
          for(let i=1;i<=6;i++){
            const d=i*Math.min(.26,.32*scale);
            if(!clear(point.x-across.x*d,point.z-across.z*d))break;
            lane=d;
          }
          Object.assign(under,{across,lane,steps:0,side:Math.sign(leg.home.x),dir,travel,landing,hits:0,lift:0,
            start:root.position.clone(),support:legs[1-index].pos.clone(),actorPos:new V(),throwFrom:new V(),tip:new V()});
        }
        queued.push({kind:'heavy',under,stamp:{...full,drop:.48,land,apex:land,height:fatal?full.height:3.55,toe:fatal?.32:0}});
        return under;
      }
      return null;
    },
    get linking(){return !!phase?.connected&&phase.cast!==2;},
    get casting(){return phase?.cast??null;},
    get buffered(){return queued[0]?.cast??null;},
    cast(id){
      // Only one follow-up may be buffered. Never replace a queued jump.
      if(![0,1,2].includes(id)||queued.length)return false;
      queued.push({kind:'pulse',cast:id,linked:!!phase?.connected});
      return true;
    },
    get stroke(){return phase?.kind==='leap'?'leap':phase?.stroke??null;},
    get airborne(){return phase?.kind==='about'?phase.time>.16*phase.duration&&!phase.hit:phase?.kind==='leap'&&phase.time>.42&&!phase.hit;},
    get braking(){return !!phase?.brake;},
    get photoPose(){
      if(!phase?.gesture?.personal)return null;
      const {act,take,retry}=phase.gesture;
      return {act,take,retry,t:phase.time/phase.duration};
    },get responding(){return !!phase?.gesture?.personal;},get supportFoot(){return legs[phase?.leg===legs[0]?1:0].foot;},get running(){return !!phase?.sprint;},get grinding(){return !!phase?.grind&&phase.progress<1;},get raisedFoot(){return phase?.kind==='heavy'?phase.leg.foot:null;},command(kind,level=2,input={}){
      if(kind==='devour'){
        if(input.crowd&&!phase?.devour)queued=[{kind,stroke:kind,crowd:input.crowd,notify:input.notify,finish:input.finish}];
        return;
      }
      if(kind==='leap'){
        const vector={turn:input.turn??0,forward:input.forward??0};
        queued=[{kind,vector}];
        return;
      }
      if(kind==='rage'){
        if(phase?.beat==null)queued=[{kind:'heavy',rage:true,stroke:'rage',stamp:fury[0],people:input.people??[]}];
        return;
      }
      const stroke=kind==='roll'||kind==='pull'?kind:null;
      const move={kind:stroke||kind==='double'?'heavy':kind,stroke,stamp:levels[level]??full};
      queued=kind==='double'?[move,move]:[move];
    },
    get sceneBeat(){
      if(phase?.devour)return phase.time<1.5?'俯身':phase.time<3.4?'拾起':phase.time<4.9?'吞噬':'收势';
      if(!phase?.tease)return '';
      const s=phase.time;
      return s<1.55?'俯身':s<3.1?'拾起':s<4.9?'对视':s<6.3?'抛落':s<7.51?'抬足':s<10?'悬停':s<12.31?'缓降':'收势';
    },
    cancel(reset=false){
      if(reset)follow.reset();else follow.interrupt();
      articulate?.(0);
      if(halo)halo.visible=false;
      if(phase?.tease&&!phase.hit)release(phase);
      style.reset();restore();phase=null;queued=[];flick=0;velocity=new V();spin=drive=effort=0;runIn=false;
      for(const l of legs){l.pos.copy(home(l,root.position,root.rotation.y));l.orientation.copy(facing(root.rotation.y+l.toeIn));}
    },get busy(){return !!phase||queued.length>0||effort>0;}};
  return api;
}
