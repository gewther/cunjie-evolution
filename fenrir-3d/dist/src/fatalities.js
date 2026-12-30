const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};

export const ARCHIVE_CATALOG=[
  {id:'stomp',code:'01',title:'悬压窒息',tag:'地面重踏',
    clue:'在阴影倒计时内未能脱离落点，直面金色三趾压黑。',
    note:'调度台连续呼叫三次，信使 07 没有应答。'},
  {id:'drop',code:'02',title:'掌沿失手',tag:'23m 高空',
    clue:'被拎上 23 米高空时失衡滑落，或被冷静型推下掌沿。',
    note:'高度表最后一次回传，距湿柏油二十四厘米。'},
  {id:'crush',code:'03',title:'掌中静默',tag:'23m 高空',
    clue:'被狂飙型拎上高空时压力超限，或在紧握期强行挣扎。',
    note:'最后一段录音里，只有液压加压与雨滴声。'},
  {id:'devour',code:'04',title:'狼颚之下',tag:'23m 高空',
    clue:'高空沉默超时或反复激怒戏谑型，被掌心送向机械下颚。',
    note:'通信终结前 0.3 秒，拾音器录到一段极近的炉芯嗡鸣。'},
  {id:'tail',code:'05',title:'尾刃横扫',tag:'近距绕后',
    clue:'追猎或挑衅后绕到 30 米机体背后 11 米内停留。',
    note:'巷侧防撞墙留下一道三米长的湿滑刮痕，信标碎裂。'},
  {id:'kick',code:'06',title:'足尖抛掷',tag:'正面拦截',
    clue:'在机体正前方 4.5–10 米冲刺逃离时未闪开低扫挑击。',
    note:'加速度计录下 9.6 米抛物线最高点，落地后信号中断。'},
  {id:'car',code:'07',title:'街车倾覆',tag:'环境波及',
    clue:'紧贴路边停放轿车躲避重踏时，被震翻的车体侧压。',
    note:'双闪警报持续了六秒，车底定位器未能再次回传。'},
  {id:'reactor',code:'08',title:'炉芯过载',tag:'胸口热浪',
    clue:'高空持续激怒过载炉芯，或近距直视暴怒胸口八角反应堆。',
    note:'光学传感器出现瞬时白曝，护目镜遥测温度突破上限。'},
  {id:'drag',code:'09',title:'湿街拖行',tag:'贴地摩擦',
    clue:'体力耗尽跌倒在脚掌外缘时，被金色脚爪按着贴地向后拖行。',
    note:'湿柏油路面上留下一道十一米长的鞋底擦痕与耳麦残片。'},
  {id:'betray',code:'10',title:'失约回头',tag:'心理陷阱',
    clue:'获准放行后未走远，在背后听见他唤名字时忍不住回头看他。',
    note:'录音只剩下他轻叫的一声「格维」，随后频道陷入雨声。'}
];

export const ARCHIVE_IDS=ARCHIVE_CATALOG.map(x=>x.id);
const ARCHIVE_KEY='fenrir.archive.v1';
const COUNTS_KEY='fenrir.archive.counts.v1';

export function readArchive(storage){
  try{
    storage??=globalThis.localStorage;
    let list=[],counts={};
    try{const raw=JSON.parse(storage?.getItem(ARCHIVE_KEY));if(Array.isArray(raw))list=raw;}catch{}
    try{const raw=JSON.parse(storage?.getItem(COUNTS_KEY));if(raw&&typeof raw==='object')counts=raw;}catch{}
    const unlocked=ARCHIVE_IDS.filter(id=>list.includes(id));
    const cleanCounts={};
    for(const id of ARCHIVE_IDS){
      const n=Number(counts[id])||0;
      cleanCounts[id]=n||(unlocked.includes(id)?1:0);
    }
    return {unlocked,counts:cleanCounts,total:ARCHIVE_IDS.length};
  }catch{
    return {unlocked:[],counts:Object.fromEntries(ARCHIVE_IDS.map(id=>[id,0])),total:ARCHIVE_IDS.length};
  }
}

export function recordArchive(type,storage){
  try{
    storage??=globalThis.localStorage;
    const state=readArchive(storage);
    if(ARCHIVE_IDS.includes(type)){
      if(!state.unlocked.includes(type))state.unlocked=ARCHIVE_IDS.filter(id=>state.unlocked.includes(id)||id===type);
      state.counts[type]=(state.counts[type]||0)+1;
      storage?.setItem(ARCHIVE_KEY,JSON.stringify(state.unlocked));
      storage?.setItem(COUNTS_KEY,JSON.stringify(state.counts));
    }
    return state.unlocked;
  }catch{return [];}
}

export const HAZARD_KINDS=['tail','kick','car','reactor','drag','betray'];
const WINDUP={tail:1.15,kick:1.05,car:.95,reactor:.85,drag:1.0,betray:0};
const IMPACT={tail:2.25,kick:2.15,car:2.25,reactor:2.65,drag:2.2,betray:2.35};
const moodFor=t=>t==='calm'?'冷酷':t==='wry'?'傲慢':t==='bold'?'暴怒':'';

// Parked sedans from navigation/environment layout for authentic roadside crush checks.
export const PARKED_CARS=[
  {x:-9.4,z:7.4},{x:9.4,z:24},{x:-9.4,z:-16},{x:9.4,z:-10}
];

export function nearestCar(player,cars=PARKED_CARS){
  let best=null,dist=Infinity;
  for(const car of cars){
    const d=Math.hypot(player.x-car.x,player.z-car.z);
    if(d<dist){dist=d;best=car;}
  }
  return {car:best,dist};
}

export function beginHazard(run,kind,pos,yaw,opts={}){
  if(!HAZARD_KINDS.includes(kind))return null;
  const c=run.contact,picker=c.picker;
  const temper=run.hunt.temper||'calm',mood=moodFor(temper);
  const {x,z}=run.player;
  const heading=Math.atan2(x-pos.x,z-pos.z);
  const side=Math.sin(heading-yaw)<0?-1:1;
  const instant=!!opts.instant||WINDUP[kind]===0;
  const hz={
    kind,stage:instant?'impact':'windup',time:0,
    windup:WINDUP[kind],impact:IMPACT[kind],
    temper,side,yaw,heading,
    origin:{x:pos.x,z:pos.z},
    start:{x,z},
    carPos:opts.carPos||{x:x+side*3.2,z:z-1.2},
    rehearsal:!!opts.rehearsal,
    voiced:false
  };
  c.hazard=hz;c.pickup=null;c.gesture=null;c.down=false;c.fall=0;c.truce=0;c.betrayWindow=0;
  run.sprint=false;run.hunt.attack=null;run.hunt.inside=false;run.hunt.roof=Infinity;
  if(hz.stage==='windup'){
    const hints={
      tail:'尾刃贴地横扫！立刻向侧外闪避！',
      kick:'足尖低扫挑击！立刻横移闪避！',
      car:'重踏震斜轿车！快远离车身！',
      reactor:'炉芯进入过载态！',
      drag:'脚爪贴地扣压！快冲出边缘！'
    };
    c.hint?.(hints[kind],hz.windup);
    if(picker)c.say(picker.pick(`hazard_${kind}_windup`,temper),1.8,'fenrir',mood);
  }else{
    enterImpact(run,hz);
  }
  return hz;
}

function enterImpact(run,hz){
  const c=run.contact,picker=c.picker,mood=moodFor(hz.temper);
  hz.stage='impact';hz.time=0;hz.start={...run.player};
  run.touch?.reset();
  if(!picker)return;
  const fen=picker.pick(`death_${hz.kind}_fenrir`,hz.temper);
  const gevi=picker.pick(`death_${hz.kind}_gevi`);
  const delay=hz.kind==='betray'?1.1:hz.kind==='reactor'?1.2:.85;
  if(c.exchange)c.exchange(
    {speaker:'fenrir',text:fen,seconds:1.5,mood},
    {speaker:'gevi',text:gevi,seconds:1.2,mood:'urgent'},
    delay
  );
  else c.say(fen,1.6,'fenrir',mood);
}

export function advanceHazard(run,dt){
  const c=run.contact,hz=c.hazard;
  if(run.locked||!hz)return;
  while(dt>1e-10&&c.hazard){
    const end=hz.stage==='windup'?hz.windup:hz.impact;
    const step=Math.max(0,Math.min(dt,end-hz.time));
    dt-=step;hz.time+=step;
    c.stepDialogue?.(step);
    if(hz.stage==='windup'&&!hz.rehearsal){
      const moved=Math.hypot(run.player.x-hz.start.x,run.player.z-hz.start.z);
      if(run.cover||moved>3.4){
        c.hazard=null;c.cool=4;c.dodges++;
        c.hint?.('躲开了！',1);
        if(c.picker)c.say(c.picker.pick('miss_fenrir',hz.temper),2,'fenrir',moodFor(hz.temper));
        return;
      }
    }
    if(hz.time<end-1e-9)break;
    if(hz.stage==='windup')enterImpact(run,hz);
    else{
      c.hazard=null;
      c.die(hz.kind);
    }
  }
}

// Procedural pose overrides on Fenrir's 27-bone rig for the 6 new fatalities.
// Caller restores bones each frame via motion.restore().
export function poseHazard(hz,root,bones){
  const {pelvis,spine,head,tails,legs}=bones;
  const u=hz.stage==='windup'?ease(hz.time/Math.max(.01,hz.windup)):ease(hz.time/Math.max(.01,hz.impact));
  const imp=hz.stage==='impact'?ease(hz.time/Math.max(.01,hz.impact)):0;
  const s=hz.side||1;
  if(hz.kind==='tail'){
    const sweep=hz.stage==='windup'?-1.15*u:-1.15+2.65*ease(hz.time/.58);
    spine.rotation.y+=s*.48*sweep;
    head.rotation.y-=s*.35*sweep;
    pelvis.position.y-=2.4*(hz.stage==='windup'?u:1-.4*imp);
    tails.forEach((b,i)=>{
      b.rotation.y+=s*sweep*(.48+.12*i);
      b.rotation.x+=(-.26+.08*i)*(hz.stage==='windup'?u:1);
    });
  }else if(hz.kind==='kick'){
    const leg=legs[s>0?0:1];
    const cock=hz.stage==='windup'?u:1-ease(hz.time/.34);
    const kick=hz.stage==='impact'?ease(hz.time/.36)*(1-.35*ease((hz.time-.75)/1.2)):0;
    leg.hip.rotation.x+=-.55*cock+1.15*kick;
    leg.knee.rotation.x+=.72*cock-.62*kick;
    spine.rotation.x-=.22*kick;
    head.rotation.x+=.35*kick;
  }else if(hz.kind==='car'){
    const leg=legs[s>0?0:1];
    const lift=hz.stage==='windup'?u:1-ease(hz.time/.35);
    leg.hip.rotation.x-=.78*lift;
    leg.knee.rotation.x+=.92*lift;
    pelvis.position.y-=1.6*(hz.stage==='impact'?ease(hz.time/.35):0);
    head.rotation.x+=.42;
  }else if(hz.kind==='reactor'){
    // Lean slightly forward exposing the octagonal chest reactor core.
    pelvis.position.y-=1.4;
    spine.rotation.x+=.24;
    head.rotation.x+=.48;
  }else if(hz.kind==='drag'){
    const leg=legs[s>0?0:1];
    const pull=hz.stage==='windup'?-.45*u:-.45+1.05*imp;
    pelvis.position.y-=2.2;
    leg.hip.rotation.x+=pull;
    leg.knee.rotation.x+=.55*(1-.4*imp);
    head.rotation.x+=.62;
  }else if(hz.kind==='betray'){
    const lunge=ease(hz.time/1.35);
    pelvis.position.y-=3.8*lunge;
    spine.rotation.x+=.52*lunge;
    head.rotation.x+=.68*lunge;
    const leg=legs[0];
    leg.hip.rotation.x-=.75*ease(hz.time/.85)*(1-ease((hz.time-1.25)/.7));
    leg.knee.rotation.x+=.85*ease(hz.time/.85)*(1-ease((hz.time-1.25)/.7));
  }
}

