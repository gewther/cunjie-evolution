const clamp=x=>Math.max(0,Math.min(1,x));
const ramp=(t,a,b)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u);};
export const strikes=[13.7,15.05,16.95];
export const release=9.9,groundTime=11;
export function beat(t){
  const i=t<=13.92?0:t<=15.25?1:2;
  const at=strikes[i],start=[12.28,13.92,15.25][i];
  const up=ramp(t,start,at-.46),fall=ramp(t,at-.34,at);
  return {lift:up*(1-fall)*[8.5,7.7,10][i],brace:fall*(1-ramp(t,at,at+.2))};
}
// Three hesitant steps, then a planted turn on hearing his name.
export function footsteps(t){
  return ramp(t,19.85,20.65)+ramp(t,20.75,21.45)+ramp(t,21.55,22.38);
}
// The hidden cut switches from the helmet to a fixed side of the action axis.
export function film(v,actor,scale,floor,camera,target,canvas,reduced){
  const a=v.elapsed;
  const fade=ramp(a,5.7,6.8)*(1-ramp(a,8.2,8.93));
  const blur=reduced?0:Math.round(6*fade);
  const filter=blur?'blur('+blur+'px)':'';
  if(canvas.style.filter!==filter)canvas.style.filter=filter;
  if(a<=8.2){
    const turn=ramp(a,5.75,6.76);
    const c=v.clock,steps=footsteps(c);
    const glance=ramp(c,18.4,20.3)-ramp(c,22.88,24.1);
    const sway=(!reduced&&v.lane>0)?Math.sin(Math.PI*steps):0;
    camera.position.addScaledVector(v.across,v.lane*(steps/3-1));
    camera.position.y+=.044*sway*sway;
    camera.rotation.z+=.018*sway*v.side;
    camera.rotation.x-=glance*(reduced?.32:.91);
    camera.rotation.y-=glance*v.side*(reduced?.38:1.47);
    camera.rotation.y+=turn*v.side*(reduced?.13:.86);
    camera.rotation.x-=turn*.54;
    camera.rotation.z+=turn*v.side*(reduced?.06:.88);
    camera.getWorldDirection(target).multiplyScalar(6).add(camera.position);
    return;
  }
  const s=scale,dir=v.dir,point=v.point;
  const toss=clamp((a-release)/(groundTime-release));
  const follow=ramp(a,9.45,11.75);
  const pad=.23,land=v.landing;
  const pos=v.actorPos;
  const hook=ramp(a,8.62,9.75);
  if(a<=release){
    pos.copy(v.tip);pos.y=Math.max(floor+pad,pos.y+.16);
  }else{
    pos.lerpVectors(v.throwFrom,land,toss);
    pos.y+=4.905*(groundTime-release)**2*toss*(1-toss);
  }
  const last=strikes[v.hits-1];
  const age=last?a-last:10;
  const shake=reduced?0:Math.sin(age*46)*Math.exp(-age*8);
  const rebound=.16*Math.sin(Math.PI*clamp((a-groundTime)/.32));
  if(actor){
    actor.visible=!v.dead;
    actor.position.copy(pos);
    actor.position.y+=rebound;
    actor.rotation.set(-Math.PI/2+.78*hook*(1-toss)+Math.PI*2*ramp(toss,0,1),v.yaw+.42*toss,.2*v.side,'YXZ');
    const drag=Math.sin(Math.PI*toss);
    actor.getObjectByName('Helmet').rotation.y=v.side*(.86-.35*drag);
    actor.getObjectByName('Body').rotation.x=.12+.42*drag;
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1;
      actor.getObjectByName('Arm'+side).rotation.z=sign*(.52+.63*drag);
      actor.getObjectByName('Elbow'+side).rotation.x=-.32-.44*drag;
      actor.getObjectByName('Thigh'+side).rotation.x=.1+(.25+sign*.16)*drag;
      actor.getObjectByName('Shin'+side).rotation.x=-.18-.48*drag;
    }
  }
  const zoom=Math.max(1, .58/Math.max(.38,camera.aspect));
  const radius=(6.7+4.2*follow)*s*zoom;
  target.copy(pos);
  target.y=floor+1.1*s+(pos.y-floor)*.75*(1-follow)+follow*(2.6*s+.16*v.lift*s);
  camera.position.lerpVectors(point,land,follow).addScaledVector(dir,radius*.78);
  camera.position.x+=v.side*dir.z*radius*.63;
  camera.position.z-=v.side*dir.x*radius*.63;
  camera.position.y=floor+s*(1.32+1.14*follow+.26*shake);
  camera.lookAt(target);
  canvas.style.opacity=String(ramp(a,8.2,8.93)*(1-ramp(a,17.16,17.94)));
}

// Dialogue follows the forward clock. Only the leg retraces its movement.
export const pleaDuration=27;
export function signalTime(t){
  if(t<2.5)return t;
  if(t>=2.5+pleaDuration)return t-pleaDuration;
  return 2.5+2.55*ramp(t,2.5,11)-4.85*ramp(t,14.5,18.7)+2.3*ramp(t,24.5,29.5);
}
const lines=[
  [0,'调度台','格维，报一下位置。'],
  [2.4,'格维','芬里尔，等一下！是我，格维。'],
  [5.6,'芬里尔','我知道啊。'],
  [7.6,'格维','你把脚挪开一点……就一点。'],
  [10.7,'格维','我害怕。求你了，放我走吧。'],
  [13.8,'',''],
  [14.5,'芬里尔','……好。'],
  [16.4,'',''],
  [18.5,'格维','谢谢你。'],
  [20,'格维','调度台，他让我走了。'],
  [22.6,'芬里尔','格维。'],
  [23.8,'格维','嗯？'],
  [25,'芬里尔','你怎么还跟以前一样。'],
  [27.4,'芬里尔','我一叫，你就回头。'],
  [29.7,'格维','可你刚才答应我了……'],
  [32.5,'格维','芬里尔，求你——'],
  [34.75,'','生命信号中断'],
  [36,'',''],
  [38.2,'调度台','格维，听见请回答。'],
  [40.6,'',''],
  [42.3,'调度台','……我还在听。']
];
export function signalDialogue(t){
  return lines.findLast(cue=>cue[0]<=t)??lines[0];
}
