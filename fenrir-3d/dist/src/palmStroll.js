import {bondPersona,readBond,recordBond,recall} from './bond.js';
import {beginPickup,advancePickup} from './pickupPlayer.js';
import {createLinePicker} from './dialogueBank.js';

export const STROLL_BEAT_TIME={calm:8.5,wry:9,bold:7.5};
const choices=[
  {id:'lean_in',label:'靠紧掌心顺从'},
  {id:'watch_street',label:'俯看 23 米街灯',highlight:true},
  {id:'talk_bond',label:'低声顺着他聊'},
  {id:'struggle_rim',label:'挣扎探向掌沿',danger:true}
];
export const strollChoices=s=>s?.stage==='stroll'&&!s.beatAnswered?choices:null;
const failure={calm:'devour',wry:'drop',bold:'crush'};
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const ease=n=>{const t=clamp(n);return t*t*(3-2*t);};
const fallback=createLinePicker();
const line=(c,s,key)=>(c.picker||fallback).pick('stroll_'+key,s.temper);
function exchange(c,g,f){
  if(c.exchange)c.exchange({speaker:'gevi',text:g,seconds:1.2,mood:'urgent'},
    {speaker:'fenrir',text:f,seconds:3},.85);
  else c.say(f,3,'fenrir');
}
function stage(s,name,duration){
  s.stage=name;s.time=0;s.duration=duration;
  s.armPose='brace';s.armTime=0;
}
export function beginStroll(run,pos,yaw=0,opts={}){
  const c=run.contact,temper=STROLL_BEAT_TIME[run.hunt.temper]?run.hunt.temper:'calm';
  const heading=Math.atan2(run.player.x-pos.x,run.player.z-pos.z);
  const dir=pos.z>0?-1:1,walkYaw=dir<0?Math.PI:0;
  const origin={x:clamp(pos.x,-4.5,4.5),z:clamp(pos.z,-22,22)};
  const s={
    temper,side:Math.sin(heading-yaw)<0?'R':'L',elapsed:0,beat:0,beatAnswered:false,answers:0,
    walkDist:0,walkSpeed:{calm:3.7,wry:3.4,bold:4.2}[temper],stepPhase:0,stepCount:0,
    lookPhase:0,lookDown:0,obeyScore:0,defyScore:0,grip:0,sway:0,jawOpen:0,origin,start:{...run.player},
    walkPos:{...origin},walkYaw,dir,heading,yaw,launchZ:-dir*Math.max(5,Math.abs(origin.z)),
    outcome:'',persona:bondPersona(readBond(c.storage)),cueId:1,lastCue:'servoGrip',completed:false
  };
  stage(s,'lift',opts.skipLift?.5:2);
  Object.assign(c,{stroll:s,pickup:null,hazard:null,pinned:null,intimate:null,gesture:null,
    requestStroll:false,requestInspect:false,requestToe:false,requestPin:false,request:false,
    curious:false,down:false,fall:0,truce:0,stumble:0,summon:0,approach:0,actionTime:0,
    betrayArmed:false,betrayWindow:0,engaged:!c.free});
  Object.assign(run.hunt,{attack:null,inside:false,roof:Infinity});
  run.sprint=false;run.touch?.reset();
  exchange(c,line(c,s,'gevi'),recall(c,temper,c.picker||fallback)||line(c,s,'lift'));
  return s;
}
function beat(c,s,n){
  stage(s,'stroll',STROLL_BEAT_TIME[s.temper]);
  s.beat=n;s.beatAnswered=false;
  c.say(line(c,s,n),3,'fenrir');
  c.hint?.('23 米掌心巡街 · 拖动环顾 · 按 1–4 互动',s.duration);
}
function verdict(c,s,completed){
  s.completed=completed;
  const pet=s.persona.id==='pet';
  s.outcome=s.defyScore>=2||(!pet&&!s.answers&&s.temper==='wry')?failure[s.temper]:
    !s.defyScore&&s.obeyScore>=(pet?1.5:2)?'perch':'putdown';
  stage(s,'verdict',2.4);
  c.hintTime=0;c.say(line(c,s,s.outcome),2.4,'fenrir');
}
export function respondStroll(run,id){
  const c=run.contact,s=c.stroll;
  if(run.locked||!strollChoices(s)?.some(x=>x.id===id))return false;
  s.beatAnswered=true;s.answers++;s.armPose=id;s.armTime=1.6;c.hintTime=0;
  if(id==='lean_in'||id==='struggle_rim'){
    const rim=id==='struggle_rim';
    recordBond({[rim?'defiance':'obedience']:1,lastOutcome:'stroll_'+id,lastTemper:s.temper},c.storage);
    if(rim){
      s.defyScore++;s.cueId++;s.lastCue='servoGrip';
      if(s.beat===1&&s.defyScore===2){verdict(c,s,false);return true;}
    }else s.obeyScore++;
  }
  if(id==='watch_street'){
    s.watchPitch=run.pitch??.14;
    s.watchYaw=run.yaw??s.walkYaw+(s.side==='L'?.48:-.48);
  }
  if(id==='talk_bond'){
    s.obeyScore+=.5;
    exchange(c,line(c,s,'g_'+s.persona.id),line(c,s,'t_'+s.persona.id));
  }else c.say(line(c,s,id),2.7,'fenrir');
  return true;
}
// Each block has 9 m of travel with symmetric acceleration ramps, then a
// stationary viewing window. Integrate from absolute beat time to avoid drift.
function move(s,dt){
  const t=s.time;
  if(s.stage==='lift'){
    const a=ease(t/s.duration);
    s.walkPos.x=s.origin.x*(1-a);
    s.walkPos.z=s.origin.z+(s.launchZ-s.origin.z)*a;
  }else if(s.stage==='stroll'){
    const v=s.walkSpeed,r=.45,end=9/v+r;
    const d=t<r?v*t*t/(2*r):t<end-r?v*(t-r/2):t<end?9-v*(end-t)**2/(2*r):9;
    s.walkDist=9*s.beat+d;s.walkPos.z=s.launchZ+s.dir*s.walkDist;
    s.stepPhase=s.walkDist/3;s.stepCount=Math.floor(s.stepPhase+1e-9);
  }
  s.armTime=Math.max(0,s.armTime-dt);
  // Ease both directions so turning out over the rail has no initial jolt.
  s.lookPhase=clamp(s.lookPhase+(s.armPose==='watch_street'?dt:-dt)/1.35);
  s.lookDown=ease(s.lookPhase);
  s.grip+=((s.armPose==='struggle_rim'?1:0)-s.grip)*(-Math.expm1(-6*dt));
  const settle=s.stage==='verdict'?1-ease(t/.65):1;
  s.sway=(.08+.35*s.grip)*(s.armPose==='lean_in'?.35:1)*Math.sin(Math.PI*s.stepPhase)*settle;
}
export function strollPose(s,reduced=false){
  const up=s.stage==='lift'?ease(s.time/s.duration):s.stage==='putdown'?1-ease(s.time/s.duration):1;
  const perch=s.outcome==='perch'?(s.stage==='verdict'?ease(s.time/1.65):up):0;
  return {up,reach:1,offer:0,open:0,perch,sway:reduced?0:s.sway,
    tilt:s.grip*(reduced?.09:.38),curl:.12+.43*up+.26*s.grip-.19*perch,spread:.36+.16*perch};
}
export function advanceStroll(run,dt,pos,yaw){
  const c=run.contact,s=c.stroll;
  if(run.locked||!s)return;
  while(dt>1e-10&&c.stroll){
    const left=s.duration-s.time;
    const step=dt>=left-1e-9?left:dt;
    s.time+=step;s.elapsed+=step;dt-=step;
    c.stepDialogue?.(step);move(s,step);
    if(step<left)break;
    s.time=s.duration;
    if(s.stage==='lift')beat(c,s,0);
    else if(s.stage==='stroll'){
      if(s.beat<2)beat(c,s,s.beat+1);
      else verdict(c,s,true);
    }else if(s.stage==='verdict'){
      if(['putdown','perch'].includes(s.outcome)){
        stage(s,'putdown',2.65);
        s.landing={x:0,z:clamp(s.walkPos.z+s.dir*9,-32,32)};
      }else{
        c.stroll=null;
        beginPickup(run,s.walkPos,s.walkYaw,s);
        advancePickup(run,dt);
      }
    }else{
      const favor=s.outcome==='perch';
      recordBond({encounters:1,escapes:1,strolls:1,favors:favor?1:0,
        lastOutcome:'stroll_'+s.outcome,lastTemper:s.temper},c.storage);
      Object.assign(run.player,s.landing);
      c.landing=s.landing;c.stroll=null;c.truce=Math.max(0,(favor?8:6)-dt);c.passes++;
    }
  }
}
