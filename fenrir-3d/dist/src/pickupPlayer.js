const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};
export const holdTime={calm:12,wry:14,bold:9.5};
export const gravity=9.8,fallTime=Math.sqrt(2*(23-.24)/gravity);
const duration={stoop:1.4,lift:2.4,putdown:2.65,withdraw:1.22,miss:.94,drop:fallTime,crush:2.6,devour:3.8};
const failure={calm:'devour',wry:'drop',bold:'crush'};
const key='fenrir.archive.v1',types=['stomp','drop','crush','devour'];
export function deathArchive(type,storage){
  try{
    storage??=globalThis.localStorage;
    let saved;
    try{saved=JSON.parse(storage?.getItem(key));}catch{}
    const list=types.filter(k=>Array.isArray(saved)&&saved.includes(k)||k===type);
    if(types.includes(type))storage?.setItem(key,JSON.stringify(list));
    return list;
  }catch{return [];}
}

export function beginPickup(run,pos,yaw){
  const c=run.contact;
  const {x,z}=run.player,heading=Math.atan2(x-pos.x,z-pos.z);
  const side=Math.sin(heading-yaw)<0?'R':'L';
  const marks=[{x,z,w:1.82,d:1.82,yaw:heading},...[-1.2,-.4,.4,1.2].map(u=>({
    x:x+Math.cos(heading)*u+1.15*Math.sin(heading),z:z-Math.sin(heading)*u+1.15*Math.cos(heading),
    yaw:heading,w:.38,d:.96
  }))];
  const p={stage:'stoop',time:0,temper:holdTime[run.hunt.temper]?run.hunt.temper:'calm',
    side,start:{x,z},yaw,heading,marks,remaining:1.4,balance:1,pressure:0,gazes:0,
    grip:0,look:0,push:0,struggles:0,previous:'',steady:false,loose:false};
  c.pickup=p;c.gesture=null;c.request=false;c.curious=false;c.interest=false;
  c.down=false;c.fall=0;c.truce=0;
  run.sprint=false;c.say('掌影落下了，往外闪！',1.4);
  return p;
}

function enter(run,p,stage){
  const c=run.contact;
  p.stage=stage;p.time=0;
  if(stage==='hold')c.say({
    calm:'格维，看着我。再确认两次身份。',wry:'手滑了可别怪我。抓稳，再叫我的名字。',
    bold:'想让我停？先喊，再抓稳。'
  }[p.temper],3.8);
  if(stage==='putdown')c.say(p.escape?'松了！顺着掌沿滚出去！':
    {calm:'身份确认。走吧。',wry:'哈，原来你记得我的名字。',bold:'收到。站稳了！'}[p.temper]);
  if(stage==='miss'){c.dodges++;c.say('躲开了！',1);}
  if(stage==='withdraw'){c.truce=6;c.stumble=.72;}
  if(stage==='drop')c.say(p.temper==='wry'?'哎呀，没接住。':'松手。',1.3);
  if(stage==='devour')c.say('最后一次呼叫，到此为止。',1.9);
  if(stage==='crush')c.say('我说过，别乱动！',1.4);
}

export function respond(run,action){
  const c=run.contact,p=c.pickup;
  if(run.locked||p?.stage!=='hold')return false;
  const {temper,previous}=p;
  p.previous=action;
  if(action==='grip'){
    if(run.energy<.06){p.previous=previous;c.say('耐力不足，等一口气。',.7);return false;}
    run.energy-=.06;p.grip=1;p.steady=true;p.balance=Math.min(1,p.balance+.55);
    if(temper==='bold'&&previous==='look')enter(run,p,'putdown');
    else c.say(temper==='wry'?'稳住了。喊他的名字！':'抓紧了。',1);
  }else if(action==='look'){
    p.look=1;c.action='radio';c.actionTime=1.2;c.actionId++;
    p.gazes=previous==='look'?p.gazes+1:1;
    if(temper==='calm'&&p.gazes>=2||temper==='wry'&&p.steady)enter(run,p,'putdown');
    else c.say(temper==='calm'?'信使 07，再说一遍。':temper==='bold'?'我听见了，抓紧！':'先抓稳啊，格维。',1.6);
  }else if(action==='fight'){
    p.push=.85;p.struggles++;p.steady=false;
    if(temper==='bold'){
      if(p.loose){p.escape=true;enter(run,p,'putdown');}
      else enter(run,p,'crush');
    }else if(p.struggles>=2)enter(run,p,temper==='calm'?'drop':'devour');
    else {p.balance-=.51;c.say('别乱动。',1.2);}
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
    else if(stage==='putdown')enter(run,p,'withdraw');
    else if(stage==='withdraw'||stage==='miss'){
      c.pickup=null;c.cool=4;c.gesture=null;
    }else{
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
