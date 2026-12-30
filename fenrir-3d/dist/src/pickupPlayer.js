import {recordBond} from './bond.js';
import {createLinePicker} from './dialogueBank.js';
import {recordArchive} from './fatalities.js';

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};
export const holdTime={calm:12,wry:14,bold:9.5};
export const gravity=9.8,fallTime=Math.sqrt(2*(23-.24)/gravity);
const duration={stoop:1.4,lift:2.4,putdown:2.65,withdraw:1.22,miss:.94,drop:fallTime,crush:2.6,devour:3.8};
const failure={calm:'devour',wry:'drop',bold:'crush'};
const moodFor=t=>t==='calm'?'冷酷':t==='wry'?'傲慢':'';
const fallbackPicker=createLinePicker();

export function deathArchive(type,storage){
  return recordArchive(type,storage);
}

export function beginPickup(run,pos,yaw,stroll=null){
  const c=run.contact,picker=c.picker||fallbackPicker;
  const {x,z}=run.player,heading=Math.atan2(x-pos.x,z-pos.z);
  const side=Math.sin(heading-yaw)<0?'R':'L';
  const marks=[{x,z,w:1.82,d:1.82,yaw:heading},...[-1.2,-.4,.4,1.2].map(u=>({
    x:x+Math.cos(heading)*u+1.15*Math.sin(heading),z:z-Math.sin(heading)*u+1.15*Math.cos(heading),
    yaw:heading,w:.38,d:.96
  }))];
  const temper=holdTime[run.hunt.temper]?run.hunt.temper:'calm';
  const p={stage:'stoop',time:0,temper,
    side,start:{x,z},yaw,heading,marks,remaining:1.4,balance:1,pressure:0,gazes:0,
    grip:0,look:0,push:0,struggles:0,previous:'',steady:false,loose:false};
  c.pickup=p;c.gesture=null;c.request=false;c.curious=false;c.interest=false;
  c.down=false;c.fall=0;c.truce=0;
  run.sprint=false;
  if(stroll){
    Object.assign(p,{side:stroll.side,heading:yaw,temper:stroll.temper,strollComplete:stroll.completed});
    enter(run,p,stroll.outcome);
    return p;
  }
  c.hint?.('掌影落下，立刻向侧边闪避！',1.4);
  c.say(picker.pick('stoop_fenrir',temper),2.2,'fenrir',moodFor(temper));
  return p;
}

function enter(run,p,stage,leadGevi=null){
  const c=run.contact,picker=c.picker||fallbackPicker;
  const temper=p.temper,mood=moodFor(temper);
  p.stage=stage;p.time=0;
  const speakOrExchange=(fenText,seconds,fenMood=mood)=>{
    if(leadGevi&&c.exchange){
      c.exchange(
        {speaker:'gevi',text:leadGevi,seconds:1.1,mood:'urgent'},
        {speaker:'fenrir',text:fenText,seconds,mood:fenMood},
        .62
      );
    }else c.say(fenText,seconds,'fenrir',fenMood);
  };
  if(stage==='lift')c.say(picker.pick('lift_gevi'),1.8,'gevi','urgent');
  if(stage==='hold'){
    const deja=picker.dejavu(deathArchive(),temper);
    c.say(deja||picker.pick('hold_open',temper),4.2,'fenrir',mood);
  }
  if(stage==='putdown'){
    const text=p.escape?picker.pick('putdown_escape','bold'):picker.pick('putdown_fenrir',temper);
    speakOrExchange(text,3.1,temper==='bold'?'':mood);
  }
  if(stage==='miss'){
    c.dodges++;
    c.hint?.('脱离掌影！',1);
    c.say(picker.pick('miss_fenrir',temper),2.1,'fenrir',mood);
  }
  if(stage==='withdraw'){
    c.truce=6;c.stumble=.72;
    c.say(picker.pick('putdown_gevi'),2.1,'gevi');
  }
  if(stage==='drop'){
    const fen=picker.pick('death_drop_fenrir',temper),gevi=picker.pick('death_drop_gevi');
    if(c.exchange)c.exchange(
      {speaker:'fenrir',text:fen,seconds:1.3,mood},
      {speaker:'gevi',text:gevi,seconds:1.2,mood:'urgent'},
      .88
    );else c.say(fen,1.6,'fenrir',mood);
  }
  if(stage==='devour'){
    const fen=picker.pick('death_devour_fenrir',temper),gevi=picker.pick('death_devour_gevi');
    if(c.exchange)c.exchange(
      {speaker:'fenrir',text:fen,seconds:1.8,mood:temper==='calm'?'冷酷':mood},
      {speaker:'gevi',text:gevi,seconds:1.5,mood:'urgent'},
      1.35
    );else c.say(fen,2,'fenrir',mood);
  }
  if(stage==='crush'){
    const fen=picker.pick('death_crush_fenrir',temper),gevi=picker.pick('death_crush_gevi');
    if(c.exchange)c.exchange(
      {speaker:'fenrir',text:fen,seconds:1.5,mood:temper==='bold'?'暴怒':mood},
      {speaker:'gevi',text:gevi,seconds:1.2,mood:'urgent'},
      1.05
    );else c.say(fen,1.6,'fenrir',temper==='bold'?'暴怒':mood);
  }
}

export function respond(run,action){
  const c=run.contact,p=c.pickup,picker=c.picker||fallbackPicker;
  if(run.locked||p?.stage!=='hold')return false;
  const {temper,previous}=p,mood=moodFor(temper);
  p.previous=action;
  if(action==='grip'){
    if(run.energy<.06){p.previous=previous;c.hint?.('耐力不足，等一口气。',.9);return false;}
    run.energy-=.06;p.grip=1;p.steady=true;p.balance=Math.min(1,p.balance+.55);
    const gevi=picker.pick('grip_gevi');
    if(temper==='bold'&&previous==='look')enter(run,p,'putdown',gevi);
    else if(c.exchange)c.exchange(
      {speaker:'gevi',text:gevi,seconds:1.05,mood:'urgent'},
      {speaker:'fenrir',text:picker.pick('grip_fenrir',temper),seconds:2.4,mood},
      .72
    );
  }else if(action==='look'){
    p.look=1;c.action='radio';c.actionTime=1.2;c.actionId++;
    p.gazes=previous==='look'?p.gazes+1:1;
    const gevi=picker.pick('look_gevi');
    if(temper==='calm'&&p.gazes>=2||temper==='wry'&&p.steady)enter(run,p,'putdown',gevi);
    else if(c.exchange)c.exchange(
      {speaker:'gevi',text:gevi,seconds:1.15,mood:'urgent'},
      {speaker:'fenrir',text:picker.pick('look_fenrir_first',temper),seconds:2.5,mood},
      .75
    );
  }else if(action==='fight'){
    p.push=.85;p.struggles++;p.steady=false;
    const gevi=picker.pick('fight_gevi');
    if(temper==='bold'){
      if(p.loose){p.escape=true;enter(run,p,'putdown',gevi);}
      else enter(run,p,'crush');
    }else if(p.struggles>=2)enter(run,p,temper==='calm'?'drop':'devour');
    else{
      p.balance-=.51;
      if(c.exchange)c.exchange(
        {speaker:'gevi',text:gevi,seconds:1.0,mood:'urgent'},
        {speaker:'fenrir',text:picker.pick('fight_warn',temper),seconds:2.3,mood},
        .68
      );
    }
  }else return false;
  return true;
}

// Consume every boundary, including the remainder of a long mobile frame.
export function advancePickup(run,dt){
  const c=run.contact,p=c.pickup;
  if(run.locked||!p)return;
  while(dt>1e-10&&c.pickup){
    const {stage,temper}=p;
    if(stage==='stoop'&&(run.cover||p.marks.every(m=>{
      const x=run.player.x-m.x,z=run.player.z-m.z,s=Math.sin(m.yaw),a=Math.cos(m.yaw);
      return Math.hypot((x*a-z*s)/m.w,(x*s+z*a)/m.d)>1;
    }))){
      p.dip=ease(p.time/1.4);enter(run,p,'miss');continue;
    }
    let end=stage==='hold'?holdTime[temper]:duration[stage];
    const drain=temper==='wry'?.104:0;
    if(stage==='hold'&&drain)end=Math.min(end,p.time+Math.max(0,p.balance)/drain);
    const step=Math.max(0,Math.min(dt,end-p.time));
    dt-=step;p.time+=step;
    c.stepDialogue?.(step);
    for(const key of ['look','grip','push'])p[key]=Math.max(0,p[key]-step);
    if(stage==='stoop')p.remaining=1.4-p.time;
    if(stage==='hold'){
      run.energy=Math.min(1,run.energy+.042*step);
      p.balance=Math.max(0,p.balance-drain*step);
      const cycle=p.time%2.4;
      p.loose=temper==='bold'&&cycle>=1.8-1e-9&&cycle<2.25-1e-9;
      if(temper==='bold')p.pressure=clamp(.091*p.time+.19*ease((cycle-.55)/.64)*(1-ease((cycle-1.55)/.25)));
    }
    if(p.time<end-1e-9&&p.pressure<1)break;
    if(stage==='stoop'){
      p.start={...run.player};run.touch?.reset();enter(run,p,'lift');
    }else if(stage==='lift')enter(run,p,'hold');
    else if(stage==='hold')enter(run,p,failure[temper]);
    else if(stage==='putdown'){
      recordBond({encounters:1,escapes:1,lastOutcome:'pickup_putdown',lastTemper:temper},c.storage);
      enter(run,p,'withdraw');
    }
    else if(stage==='withdraw'||stage==='miss'){
      c.pickup=null;c.cool=4;c.gesture=null;
    }else{
      recordBond({encounters:1,deaths:1,strolls:p.strollComplete?1:0,lastOutcome:stage,lastTemper:temper},c.storage);
      c.pickup=null;c.die(stage);
    }
  }
}

export function pickupPose(p,reduced=false){
  const {time:t,stage,temper}=p;
  const up=stage==='lift'?ease(t/2.4):stage==='putdown'?1-ease(t/2.65):
    ['stoop','withdraw','miss'].includes(stage)?0:1;
  const reach=stage==='stoop'?ease(t/1.4):stage==='withdraw'?1-ease(t/1.22):
    stage==='miss'?p.dip*(1-ease(t/.94)):1;
  const offer=stage==='devour'?ease(t/2.85):0;
  const open=stage==='devour'?ease((t-.35)/1.5)*(1-ease((t-3.05)/.7)):0;
  const squeeze=stage==='crush'?ease(t/2.6):0;
  const wobble=reduced?.12:1;
  const hold=stage==='hold',wry=hold&&temper==='wry';
  const tilt=wry?ease(t/2)*(.436+.04*wobble*Math.sin(4*t))*(1-.6*p.grip):
    stage==='drop'?.56*ease(t/.45):0;
  const curl=stage==='crush'?.55+.45*squeeze:stage==='drop'?.55*(1-ease(t/.28)):
    stage==='devour'?.55-.46*offer:hold&&temper==='bold'?.55+.18*p.pressure:
    .12+.43*up;
  return {up,reach,offer,open,squeeze,curl,tilt,spread:clamp(.62*(1-curl)+(stage==='crush'?0:.14)),
    sway:hold?wobble*ease(t)*Math.sin(t*(wry?4:2))*(wry?.12:.023):0};
}
