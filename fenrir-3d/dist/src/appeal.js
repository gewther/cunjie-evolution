import {MathUtils} from 'three';

export const reactions=['合手求饶','举手示意','抱头躲避'];
const smooth=(t,a,b)=>MathUtils.smoothstep(t,a,b);
const mix=MathUtils.lerp;

// Applied on top of the standing/running pose. The hip is solved from the
// folded knees so the supporting shoe stays on the ground through recovery.
export function appealPose(p,t,style){
  const {body,head,hip,limbs}=p;
  const w=smooth(t,0,.19)*(1-smooth(t,.79,1));
  const crouch=smooth(t,.18,.42)*(1-smooth(t,.71,.96));
  const bow=smooth(t,.37,.52)*(1-smooth(t,.54,.65));
  const tremor=Math.sin(62*t+p.variant)*.031+Math.sin(41*t)*.021;
  const cover=style===2,reach=style===1;
  const gather=smooth(t,.19,.38);
  const dip=cover?.91:reach?.32:.80;
  body.rotation.x=mix(body.rotation.x,-.16+crouch*(cover?.72:.32)+bow*(reach?.12:.31)+tremor*.6,w);
  body.rotation.y=mix(body.rotation.y,.07*Math.sin(14*t),w);
  head.rotation.y=mix(head.rotation.y,.23*Math.sin(22*t)*crouch,w);
  head.rotation.x=mix(head.rotation.x,cover&&crouch>.001?-.51+.77*crouch:-.68+.55*bow+tremor,w);
  let support=0;
  for(const {leg,knee,arm,elbow,s,ankle} of limbs){
    const pulse=Math.sin(19*t+s*.43);
    const fold=.16+dip*crouch;
    leg.rotation.x=mix(leg.rotation.x,-fold,w);
    knee.rotation.x=mix(knee.rotation.x,fold+Math.asin(Math.min(.985,.414*Math.sin(fold)/.366)),w);
    const a=leg.rotation.x,b=a+knee.rotation.x;
    ankle.rotation.x=-b*w;
    const sole=b+ankle.rotation.x;
    support=Math.max(support,.414*Math.cos(a)+.366*Math.cos(b)+.09*Math.cos(sole)+.048*Math.sin(sole)+.132*Math.abs(Math.sin(sole)));
    const upper=reach?-1.94+.24*pulse:cover?-2.68:-1.29+.09*pulse;
    const lower=reach?-.94+.11*pulse:cover?-1.51:-1.61+.085*pulse;
    arm.rotation.x=mix(arm.rotation.x,mix(-1.57,upper,gather)+tremor*s,w);
    elbow.rotation.x=mix(elbow.rotation.x,mix(-1.17,lower,gather)+tremor,w);
    arm.rotation.z=w*s*mix(.31,reach?.4:cover?.19:-.295,gather);
    elbow.rotation.z=w*s*mix(-.08,reach?.09:cover?-.68:-.684,gather);
  }
  hip.position.y=support;
  if(p.umbrella)p.gear.rotation.z=-w*1.17;
}

export function resetAppeal(p){
  p.appeal=null;
  if(p.umbrella)p.gear.rotation.z=0;
  for(const {arm,elbow,ankle} of p.limbs)ankle.rotation.x=arm.rotation.z=elbow.rotation.z=0;
}

// Only high lifts qualify. Keep the path clear for people already trying
// to cross and let people directly underneath continue escaping.
export function considerAppeal(p,feet,scale,dt,flow,available){
  p.cooldown=Math.max(0,p.cooldown-dt);
  if(available<=0||p.appeal||p.cooldown||!dt||p.greeting>0)return false;
  const v=p.root.position;
  if(flow&&p.cross&&Math.abs(v.x)<11.9)return false;
  for(const foot of feet){
    const distance=Math.hypot(v.x-foot.x,v.z-foot.z)/scale;
    if(foot.y/scale<6.6||distance<4.8||distance>14.7)continue;
    const style=(p.variant+p.encounters++)%3;
    p.appeal={age:-.046*(p.variant%5),style,duration:1.86+.11*(p.variant%4)};
    p.cooldown=7+p.variant%4;
    return true;
  }
  return false;
}
