import {MathUtils,Vector3,Quaternion} from 'three';

const clamp=MathUtils.clamp;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const fadeDuration=.24;

// Exact homogeneous solution of x'' + 2*d*x' + (d²+w²)*x = 0.
// A velocity impulse peaks at atan(w/d)/w = 123 ms, with < 2% rebound.
function damper(limit){
  const d=7,w=5;
  let x=0,v=0;
  return {
    step(dt,impulse){
      const c=Math.cos(w*dt),s=Math.sin(w*dt)/w,decay=Math.exp(-d*dt);
      const next=decay*(x*c+(v+d*x)*s);
      v=decay*(v*c-(d*v+(d*d+w*w)*x)*s);
      x=clamp(next,-limit,limit);
      if(x!==next)v=0;
      v=clamp(v+impulse,-20*limit,20*limit);
      return x;
    },
    reset(){x=v=0;}
  };
}

export function secondary({root,pelvis,spine,chest,head,tails,arms=[]}){
  const joints=[spine,chest,head,...tails,...arms].map(bone=>({
    bone,base:new Quaternion(),from:new Quaternion(),rendered:new Quaternion()
  }));
  const pitch=damper(.087),roll=damper(.047),yaw=damper(.075);
  const armPitch=damper(.14),armRoll=damper(.09),forearmPitch=damper(.12);
  const previous=new Vector3(),position=new Vector3(),velocity=new Vector3(),speed=new Vector3();
  const drag=new Float64Array(Math.max(0,tails.length-1));
  const dragX=new Float64Array(Math.max(0,tails.length-1));
  let oldYaw=0,oldTail=0,oldTailX=0,ready=false,lastPhase=null,elapsed=fadeDuration;
  let weight=0,interrupted=false,baseline=0,wasReduced=false;
  function reset(){
    pitch.reset();roll.reset();yaw.reset();
    armPitch.reset();armRoll.reset();forearmPitch.reset();
    drag.fill(0);dragX.fill(0);
    velocity.setScalar(0);
    ready=interrupted=false;lastPhase=null;weight=0;elapsed=fadeDuration;
  }
  function impact(power){
    // A pair landing together is a single compression of the chassis.
    weight=Math.max(weight,clamp(power,0,1.4));
  }
  function apply(dt,phase,{reduced=false,locked=false,constrained=false}={}){
    if(dt<=0){
      if(ready)for(const j of joints)j.bone.quaternion.copy(j.rendered);
      return;
    }
    if(wasReduced!==reduced){reset();wasReduced=reduced;}
    pelvis.getWorldPosition(position);
    const heading=root.rotation.y;
    if(!ready){
      previous.copy(position);oldYaw=heading;oldTail=tails[0].rotation.z;oldTailX=tails[0].rotation.x;
      baseline=spine.rotation.x+chest.rotation.x;
    }
    const transition=ready&&(interrupted||phase!==lastPhase);
    // V71 post-stop residual settle: coming to a halt injects gentle chassis momentum.
    const stopped=ready&&phase===null&&lastPhase!==null;
    if(transition){
      elapsed=0;
      for(const j of joints)j.from.copy(j.base);
    }
    interrupted=false;lastPhase=phase;
    elapsed=constrained?fadeDuration:Math.min(fadeDuration,elapsed+dt);
    const blend=MathUtils.smoothstep(elapsed,0,fadeDuration);
    // Crossfade the authored pose only. Adding the spring twice here would
    // accumulate tilt across repeated interruptions.
    for(const j of joints){
      const q=j.bone.quaternion;
      if(blend<1)q.slerp(j.from,1-blend);
      j.base.copy(q);
    }
    const authored=spine.rotation.x+chest.rotation.x;
    baseline+=(authored-baseline)*(1-Math.exp(-5*dt));
    speed.subVectors(position,previous).multiplyScalar(1/(dt*root.scale.x)).clampLength(0,35);
    const dx=speed.x-velocity.x,dz=speed.z-velocity.z;
    const sin=Math.sin(heading),cos=Math.cos(heading);
    const turn=wrap(heading-oldYaw);
    const forward=clamp(dx*sin+dz*cos,-10,10);
    const lateral=clamp(dx*cos-dz*sin,-10,10);
    const vertical=clamp(speed.y-velocity.y,-4,4);
    const stopPulse=stopped?clamp(velocity.length()*.045,0,.35):0;
    const lean=pitch.step(dt,1.15*weight-.063*forward+.018*vertical+stopPulse);
    const bank=roll.step(dt,.038*lateral-.45*turn);
    const twist=yaw.step(dt,-1.18*turn);
    const shoulderSwing=armPitch.step(dt,.85*weight-.085*forward+stopPulse*1.3);
    const shoulderRoll=armRoll.step(dt,.05*lateral-.52*turn);
    const elbowLag=forearmPitch.step(dt,.55*shoulderSwing+.45*weight);
    const tail=tails[0].rotation.z,tailX=tails[0].rotation.x;
    const drive=clamp(-.032*(wrap(tail-oldTail)+turn)/dt+lean*.65+bank*.7,-.07,.07);
    const driveX=clamp(-.024*wrap(tailX-oldTailX)/dt-lean*.78,-.055,.055);
    // Each hinge follows its upstream neighbour. The same short integration
    // step at every display rate preserves propagation along the blade.
    const steps=Math.min(120,Math.ceil(dt*240));
    for(let n=0;n<steps;n++){
      for(let i=drag.length-1;i>=0;i--){
        const source=i?drag[i-1]:drive;
        const rate=1-Math.exp(-dt/(steps*(.082+.012*i)));
        drag[i]+=(source-drag[i])*rate;
        const sourceX=i?dragX[i-1]:driveX;
        dragX[i]+=(sourceX-dragX[i])*rate;
      }
    }
    if(!reduced&&!constrained){
      spine.rotateX(lean*.43);chest.rotateX(lean*.57);
      spine.rotateZ(bank*.4);chest.rotateZ(bank*.6);
      chest.rotateY(twist);
      const vibration=locked?0:clamp(authored-baseline,-.046,.046);
      head.rotateX(-.43*(lean+vibration));
      if(!locked){
        // V71 optical head roll & yaw counter-stabilization against torso sway.
        head.rotateZ(-.34*bank);
        head.rotateY(-.28*twist);
      }
      for(let i=0;i<drag.length;i++){
        tails[i+1].rotateZ(drag[i]);
        tails[i+1].rotateX(dragX[i]);
      }
      // V71 shoulder & forearm heavy pendulum follow-through.
      for(let i=0;i<arms.length;i+=2){
        const s=i===0?1:-1;
        const upper=arms[i],fore=arms[i+1];
        if(upper){
          upper.rotateX(shoulderSwing*.85);
          upper.rotateZ(shoulderRoll*.55-s*Math.abs(lean)*.28);
        }
        if(fore)fore.rotateX(-Math.abs(elbowLag)*.65+elbowLag*.45);
      }
    }
    previous.copy(position);velocity.copy(speed);
    oldYaw=heading;oldTail=tail;oldTailX=tailX;ready=true;weight=0;
    for(const j of joints)j.rendered.copy(j.bone.quaternion);
  }
  return {apply,impact,reset,interrupt(){interrupted=true;}};
}
