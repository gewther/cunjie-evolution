import {recordBond,recall} from './bond.js';
import {createLinePicker} from './dialogueBank.js';
import {beginPinned} from './pinned.js';
import {beginPickup} from './pickupPlayer.js';
import {beginHazard} from './fatalities.js';

export const INSPECT_ROUND1_TIME={calm:11,wry:11,bold:9};
export const INSPECT_ROUND2_TIME={calm:10,wry:10,bold:8.5};
export const TOE_ROUND1_TIME={calm:10.5,wry:10.5,bold:8.5};
export const TOE_ROUND2_TIME={calm:9.5,wry:9.5,bold:8};
const picker=createLinePicker();
const moods={calm:'冷酷',wry:'傲慢',bold:'暴怒'};
const poses={
  touch_snout:'reach',hold_breath:'freeze',name_soft:'radio',submit:'submissive',
  call_name:'radio',admit:'chest_hold',still:'freeze',grovel:'submissive',
  obey:'freeze',plead_low:'submissive',flinch:'brace',back_step:'crawl',
  press_forehead:'submissive',stay_still:'freeze',call_bluff:'radio',
  slip_away:'crawl',hold_gaze:'brace',submit_deep:'submissive',
  still_final:'freeze',grovel_deep:'submissive',touch_claw:'reach',defy_claw:'brace',
  roll_gap:'crawl',obey_stay:'freeze',stare_up:'chest_hold'
};
// Columns: id, caption, verdict, visual emphasis. Conditional verdicts are
// evaluated on input, never when the button first becomes visible.
const choices={
  inspect:{
    first:[['touch_snout','抬手触碰鼻甲'],['hold_breath','屏息纹丝不动'],['name_soft','低声叫他名字'],['submit','垂眼彻底服从',null,'danger']],
    calm:[['obey','听话不动','release'],['touch_snout','再碰鼻甲','to_pickup'],['plead_low','低声哀求','to_toe','danger'],['flinch','本能后退','to_toe']],
    wry:[['back_step','趁隙后撤！','gap','gap'],['press_forehead','把额头抵上去','to_pickup','danger'],['stay_still','照他说的闭眼','to_toe'],['call_bluff','拆穿他在逗你','to_pickup']],
    bold:[['slip_away','趁喷气退开！','gap','gap'],['hold_gaze','死盯不躲','to_pickup'],['submit_deep','彻底伏低认输','yield','danger'],['touch_snout','按住鼻甲稳住他','to_reactor']]
  },
  toe:{
    first:[['call_name','低声唤名'],['admit','开口认错'],['still','死忍一动不动'],['grovel','彻底俯首哀求',null,'danger']],
    calm:[['still_final','屏息听候发落','release'],['grovel_deep','彻底崩盘求饶','stomp','danger'],['touch_claw','轻触金色爪尖','to_pickup'],['defy_claw','用力推开爪尖','to_pinned']],
    wry:[['roll_gap','趁松劲滚出！','gap','gap'],['grovel_deep','贴着爪尖道谢','to_drag','danger'],['obey_stay','老实躺着不动','to_pinned'],['defy_claw','反手推开爪尖','to_pickup']],
    bold:[['roll_gap','趁晃脚滚走！','gap','gap'],['grovel_deep','哭喊彻底认输','yield','danger'],['stare_up','呛声死盯上面','to_pickup'],['defy_claw','死命推开爪尖','to_pinned']]
  }
};
function rows(s){
  return s?.stage==='round1'?choices[s.mode].first:s?.stage==='round2'?choices[s.mode][s.temper]:null;
}
export function intimateChoices(s){
  return rows(s)?.map(([id,label,,flag])=>({id,label,danger:flag==='danger',highlight:flag==='gap'&&s.gapWindow>0}))??null;
}
function cue(s,key){s.lastCue=key;s.cueId++;}
function speak(c,s,key,geviId=''){
  const p=c.picker||picker;
  const fen=key==='enter'&&recall(c,s.temper,p)||p.pick(s.mode+'_'+key,s.temper);
  const gKey=geviId?s.mode+'_gevi_'+geviId:'';
  const gText=gKey?p.pick(gKey):'';
  if(gText&&c.exchange){
    c.exchange(
      {speaker:'gevi',text:gText,seconds:1.15,mood:'urgent'},
      {speaker:'fenrir',text:fen,seconds:2.6,mood:moods[s.temper]},
      .72
    );
  }else c.say(fen,2.6,'fenrir',moods[s.temper]);
}
const channels=['kneel','lean','jawOpen','toeDepth','heat'];
function transition(s,stage,duration,target,blend=.55){
  s.stage=stage;s.time=0;s.blendStart=0;s.duration=duration;s.blend=blend;
  for(const key of channels)s.from[key]=s[key];
  Object.assign(s.target,target);
}
export function beginIntimate(run,mode,pos,yaw=0){
  const c=run.contact,h=run.hunt,{x,z}=run.player;
  const heading=Math.atan2(x-pos.x,z-pos.z),inspect=mode==='inspect';
  const s={
    mode,temper:moods[h.temper]?h.temper:'calm',side:Math.sin(heading-yaw)<0?'R':'L',
    start:{x,z},origin:{x:pos.x,z:pos.z},yaw,heading,elapsed:0,
    kneel:0,lean:0,jawOpen:0,toeDepth:0,heat:0,from:{},target:{},
    gapWindow:0,stillRequired:false,movedViolation:false,movePulse:0,moveX:0,moveZ:0,moveCool:0,
    armPose:inspect?'brace':'chest_hold',armTime:0,firstChoice:'',submitted:false,touched:false,
    outcome:'',truceOut:0,betrayAfter:false,cueId:0,lastCue:''
  };
  Object.assign(c,{intimate:s,intimateOnce:true,intimateGaze:0,pickup:null,hazard:null,pinned:null,
    gesture:null,curious:false,hintTime:0,down:false,fall:0,truce:0,request:false,requestPin:false,requestInspect:false,requestToe:false,
    approach:0,summon:0,actionTime:0,stumble:0,betrayArmed:false,betrayWindow:0,engaged:!c.free});
  Object.assign(h,{attack:null,inside:false,roof:Infinity});
  run.sprint=false;run.touch?.reset();
  const duration=inspect?1.5:1.1;
  transition(s,'approach',duration,{kneel:inspect?1:0,lean:inspect?.64:0,jawOpen:inspect?.08:0,toeDepth:inspect?0:.56,heat:inspect?.52:0},duration);
  cue(s,inspect?'hydraulicKneel':'clawPress');
  speak(c,s,'enter');
  return s;
}
function second(c,s,id){
  const inspect=s.mode==='inspect',t=s.temper,bold=t==='bold',wry=t==='wry';
  s.firstChoice=id;s.stillRequired=t==='calm';
  s.gapWindow=wry?1.4:bold&&(inspect?['touch_snout','hold_breath']:['call_name','admit']).includes(id)?1.15:0;
  const target=inspect?{
    lean:wry?.43:.9,heat:bold?.92:wry?.48:.75,
    jawOpen:bold?.36:wry?.28:s.touched?.16:.09
  }:{toeDepth:wry?.36:s.gapWindow?.41:.78};
  if(!inspect&&s.movedViolation&&t==='calm')target.toeDepth=.88;
  if(!id){
    if(inspect)target.lean=.98;
    else target.toeDepth=.86;
  }
  transition(s,'round2',(inspect?INSPECT_ROUND2_TIME:TOE_ROUND2_TIME)[t],target);
  if(inspect&&bold)cue(s,'reactorHum');
  else if(s.gapWindow)cue(s,'hydraulicRelease');
  else if(!inspect)cue(s,'clawPress');
  speak(c,s,id?'r1_'+id:'silence',id);
  c.hint?.(s.gapWindow?(inspect?'趁间隙退开！':'趁松劲滚出！'):s.stillRequired?'不要乱动 · 按 1–4 回应':'按 1–4 回应',s.gapWindow||s.duration);
}
function verdict(c,s,out,key,geviId=''){
  const inspect=s.mode==='inspect',release=out==='release',crush=out==='stomp';
  s.outcome=out;s.gapWindow=0;s.stillRequired=false;
  if(release){
    s.truceOut={calm:6,wry:5,bold:4}[s.temper];
    s.betrayAfter=s.temper==='calm';
  }
  const target=crush?{toeDepth:1}:out==='to_reactor'?{heat:1,jawOpen:.42}:
    inspect?{kneel:0,lean:0,heat:0,jawOpen:0}:{toeDepth:out==='to_pinned'?.95:0};
  transition(s,crush?'crush':'resolve',crush?2.1:1.45,target,crush?2.1:1.45);
  cue(s,crush||out==='to_pinned'?'clawPress':out==='to_reactor'?'reactorHum':'hydraulicRelease');
  speak(c,s,key,geviId);
  c.hintTime=0;
}
export function respondIntimate(run,id){
  const c=run.contact,s=c.intimate,row=rows(s)?.find(r=>r[0]===id);
  if(run.locked||!row)return false;
  if(['submit','grovel','press_forehead','submit_deep','grovel_deep','defy_claw','hold_gaze'].includes(id))
    recordBond({[poses[id]==='submissive'?'obedience':'defiance']:1,lastOutcome:s.mode+'_'+id,lastTemper:s.temper},c.storage);
  s.armPose=poses[id];s.armTime=1.5;
  if(s.armPose==='radio'){c.action='radio';c.actionTime=1.2;c.actionId++;}
  if(s.armPose==='reach')s.touched=true;
  if(s.stage==='round1'){
    s.submitted=id==='submit'||id==='grovel';
    second(c,s,id);
    return true;
  }
  let out=row[2],key='r2_'+id;
  const inspect=s.mode==='inspect';
  if(s.movedViolation&&s.temper==='calm'&&(inspect?id==='obey':id!=='touch_claw')){
    out=inspect?'to_toe':'to_pinned';key='violation';
  }else if(out==='gap'){
    out=s.gapWindow?'release':inspect?'to_toe':'to_pinned';
    if(!s.gapWindow)key='late';
  }else if(out==='yield'){
    out=s.submitted?'release':inspect?'to_toe':'to_pickup';
    if(s.submitted)key='surrender';
  }
  verdict(c,s,out,key,id);
  return true;
}
export function tryIntimateMove(run,u,v,dt){
  const c=run.contact,s=c?.intimate,mag=Math.hypot(u,v);
  if(run.locked||!rows(s)||dt<=0||mag<.25)return;
  s.movePulse=1;s.moveX=u/mag;s.moveZ=v/mag;
  if(!s.stillRequired||s.moveCool>0)return;
  recordBond({defiance:1,lastOutcome:s.mode+'_violation',lastTemper:s.temper},c.storage);
  s.movedViolation=true;s.moveCool=1.8;
  const k=s.mode==='toe'?'toeDepth':'lean';
  s.from[k]=Math.min(1,s.from[k]+.1);
  s.target[k]=Math.min(1,s.target[k]+.1);
  s[k]=Math.min(1,s[k]+.1);
  cue(s,'clawPress');speak(c,s,'move');
  c.hint?.('他让你别动！再乱动会立刻加压！',1.8);
}
function finish(run,s,pos,yaw){
  const c=run.contact;
  c.intimate=null;
  switch(s.outcome){
    case 'release':
      recordBond({encounters:1,escapes:1,lastOutcome:s.mode+'_release',lastTemper:s.temper},c.storage);
      c.truce=s.truceOut;c.cool=6;c.betrayArmed=s.betrayAfter;c.betrayGaze=0;
      break;
    case 'to_toe':beginIntimate(run,'toe',pos,yaw);break;
    case 'to_pinned':beginPinned(run,pos,yaw);break;
    case 'to_pickup':Object.assign(beginPickup(run,pos,yaw),{stage:'lift',time:0});break;
    case 'to_drag':case 'to_reactor':beginHazard(run,s.outcome.slice(3),pos,yaw,{instant:true});break;
    case 'stomp':recordBond({encounters:1,deaths:1,lastOutcome:s.mode+'_stomp',lastTemper:s.temper},c.storage);c.die('stomp');break;
  }
}
export function advanceIntimate(run,dt,pos,yaw){
  const c=run.contact;
  while(!run.locked&&c.intimate&&dt>1e-10){
    const s=c.intimate,step=Math.min(dt,s.duration-s.time,s.gapWindow||Infinity);
    dt-=step;s.time+=step;s.elapsed+=step;c.stepDialogue?.(step);
    const f=Math.min(1,(s.time-s.blendStart)/s.blend),k=f*f*(3-2*f);
    for(const key of channels){
      s[key]=s.from[key]*(1-k)+s.target[key]*k;
    }
    const closed=s.gapWindow>0&&s.gapWindow-step<1e-9;
    s.gapWindow=closed?0:Math.max(0,s.gapWindow-step);
    if(closed){
      // The feint ends without resetting the response timer.
      s.blendStart=s.time;s.blend=.42;
      for(const key of channels)s.from[key]=s[key];
      if(s.mode==='toe')s.target.toeDepth=Math.max(.77,s.toeDepth);
      else s.target.lean=Math.max(.88,s.lean);
      c.hint?.('按 1–4 回应',s.duration-s.time);
    }
    s.armTime=Math.max(0,s.armTime-step);
    s.moveCool=Math.max(0,s.moveCool-step);
    s.movePulse=Math.max(0,s.movePulse-step*3.6);
    if(s.time<s.duration-1e-9)continue;
    const inspect=s.mode==='inspect';
    if(s.stage==='approach'){
      transition(s,'round1',(inspect?INSPECT_ROUND1_TIME:TOE_ROUND1_TIME)[s.temper],{});
      s.stillRequired=!inspect&&s.temper!=='bold';
      c.hint?.(s.stillRequired?'不要乱动 · 按 1–4 回应':'按 1–4 回应',s.duration);
    }else if(s.stage==='round1')second(c,s,'');
    else if(s.stage==='round2')verdict(c,s,inspect?'to_toe':'stomp','timeout');
    else finish(run,s,pos||s.origin,yaw??s.yaw);
  }
}
