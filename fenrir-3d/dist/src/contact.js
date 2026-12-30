import {beginStroll,advanceStroll} from './palmStroll.js';
import {recall} from './bond.js';
import {clearance} from './footprint.js';
import {BANK,createLinePicker} from './dialogueBank.js';
import {advancePickup,beginPickup,deathArchive} from './pickupPlayer.js';
import {advanceHazard,beginHazard,HAZARD_KINDS,nearestCar} from './fatalities.js';
import {advanceIntimate,beginIntimate} from './intimate.js';
import {advancePinned,beginPinned} from './pinned.js';
import {styles} from './pursuit.js';

// State is local to one run. No persistent affinity or random death rolls.
const limit=(x,a,b)=>Math.max(a,Math.min(x,b));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export const endings={
  drop:['掌沿之外','格维，抓住！','高度表最后一次回传，距湿柏油二十四厘米。'],
  crush:['掌中静默','压力超限！','最后一段录音里，只有液压加压与雨滴声。'],
  devour:['狼颚之下','热源逼近！','通信终结前 0.3 秒，拾音器录到一段极近的炉芯嗡鸣。'],
  tail:['尾刃横扫','侧方来袭！','巷侧防撞墙留下一道三米长的湿滑刮痕，信标碎裂。'],
  kick:['足尖抛掷','别停在正前方！','加速度计录下 9.6 米抛物线最高点，落地后信号中断。'],
  car:['街车倾覆','远离路边车辆！','双闪警报持续了六秒，车底定位器未能再次回传。'],
  reactor:['炉芯过载','胸甲辐射超限！','光学传感器出现瞬时白曝，护目镜遥测温度突破上限。'],
  drag:['湿街拖行','抓不住路面了！','湿柏油路面上留下一道十一米长的鞋底擦痕与耳麦残片。'],
  betray:['失约回头','不要回头！','录音只剩下他轻叫的一声「格维」，随后频道陷入雨声。'],
  signal:['最后的信号','格维，收到请回答。','调度台连续呼叫三次，信使 07 没有应答。'],
  back:['没有回头','别跑。你身后没有路了。','路口只录到了最后一串脚步声。'],
  wall:['死角','靠墙！找另一边的出口！','巷口的灯还亮着，定位停在防撞墙前。'],
  power:['失去联系','供电不足，切换备用信道。','心率监测先于定位器离线。'],
  plea:['他听见了','我听见了。可你答应过我什么？','录音里，芬里尔叫了一次格维的名字。']
};

export function endingFor(run,c){
  if(c.refused)return 'plea';
  if(c.corner)return 'wall';
  if(run.energy<.17||c.exhausted>0)return 'power';
  if(Math.cos(run.yaw-c.bearing)<-.25)return 'back';
  return 'signal';
}

const temperMood=t=>t==='calm'?'冷酷':t==='wry'?'傲慢':'';

export function contact(run,free=false,random=Math.random,storage){
  const h=run.hunt;
  const picker=createLinePicker(random);
  const temper=()=>h.attack?.temper||h.temper||'calm';
  const c={
    free,picker,storage,stroll:null,requestStroll:false,range:Infinity,bearing:0,engaged:!free,trust:0,calls:0,passes:0,taunts:0,dodges:0,
    look:0,truce:0,stand:0,listenDelay:0,reply:'',line:0,speaker:'fenrir',mood:'',
    hintText:'',hintTime:0,queued:null,gesture:null,refused:false,exhausted:0,
    fall:0,post:0,ending:null,view:'street',signal:false,corner:false,
    actionId:0,actionTime:0,pickup:null,hazard:null,pinned:null,pinnedOnce:false,intimate:null,intimateOnce:false,intimateGaze:0,requestInspect:false,requestToe:false,requestPin:false,cool:0,stumble:0,
    betrayWindow:0,betrayGaze:0,betrayArmed:false,onArchiveChange:null,
    die(type){
      this.death=type;deathArchive(type);
      this.onArchiveChange?.();
      this.ending=type==='stomp'?endingFor(run,this):type;
      this.lastWords=type==='stomp'&&h.attack?.gazeTemper?(BANK.gaze_after[h.attack.gazeTemper]?.[0]??null):null;
      this.lastSpeaker=this.lastWords?'fenrir':null;
      this.post=0;this.gesture=null;this.line=0;this.hintTime=0;this.queued=null;
      this.pickup=null;this.hazard=null;this.stroll=this.pinned=this.intimate=null;this.betrayWindow=0;
      h.caught=false;h.inside=false;h.roof=Infinity;run.sprint=false;
    },
    rehearse(kind,pos,yaw){
      if(run.locked||this.ending||this.stroll)return false;
      if(HAZARD_KINDS.includes(kind)){
        beginHazard(run,kind,pos,yaw,{instant:true,rehearsal:true});
        return true;
      }
      if(['drop','crush','devour'].includes(kind)){
        const p=beginPickup(run,pos,yaw);
        p.stage=kind;p.time=0;
        const style=p.temper,mood=temperMood(style);
        const fen=picker.pick(`death_${kind}_fenrir`,style),gevi=picker.pick(`death_${kind}_gevi`);
        this.exchange(
          {speaker:'fenrir',text:fen,seconds:1.5,mood},
          {speaker:'gevi',text:gevi,seconds:1.2,mood:'urgent'},
          kind==='devour'?1.3:kind==='crush'?1.0:.85
        );
        return true;
      }
      if(kind==='stomp'){
        this.engaged=true;this.truce=0;this.pickup=null;this.hazard=null;
        this.say(picker.pick('challenge_reply',temper()),2.2,'fenrir',temperMood(temper()));
        return true;
      }
      return false;
    },
    say(text,seconds=3,speaker='fenrir',mood=''){
      if(!text)return;
      this.queued=null;
      this.reply=text;this.line=seconds;this.speaker=speaker;this.mood=mood;
      this.sequence=(this.sequence||0)+1;
    },
    hint(text,seconds=1.6){
      if(!text)return;
      this.hintText=text;this.hintTime=seconds;
    },
    exchange(first,second,delay=.86){
      if(!first?.text)return;
      this.say(first.text,first.seconds??1.6,first.speaker??'gevi',first.mood??'');
      if(second?.text){
        this.queued={wait:delay,text:second.text,seconds:second.seconds??3,
          speaker:second.speaker??'fenrir',mood:second.mood??''};
      }
    },
    stepDialogue(dt){
      if(!dt)return;
      this.line=Math.max(0,this.line-dt);
      this.hintTime=Math.max(0,this.hintTime-dt);
      if(this.queued){
        this.queued.wait-=dt;
        if(this.queued.wait<=0){
          const next=this.queued;this.queued=null;
          this.say(next.text,next.seconds,next.speaker,next.mood);
        }
      }
    },
    talk(action){
      if(run.locked||this.ending||h.caught||this.pickup||this.hazard||this.pinned||this.intimate||this.stroll)return;
      const attack=h.attack&&!h.attack.hit?h.attack:null;
      const style=temper(),mood=temperMood(style);
      if(['radio','wave','call','yield','pickup','pin'].includes(action)){
        this.action=action;this.actionTime=1.2;this.actionId++;
      }
      this.requestStroll=false;
      if(action==='inspect'||action==='toe'||action==='stroll'){
        if(!this.free)return;
        if(attack)return this.hint('先离开脚下的阴影。',1.4);
        this.requestInspect=action==='inspect';this.requestToe=action==='toe';this.requestStroll=action==='stroll';
        this.request=this.requestPin=this.curious=false;
        this.truce=this.betrayWindow=0;
        if(this.range>16){
          this.engaged=true;this.summon=this.approach=6;
          this.say(picker.pick('pickup_far',style),2.8,'fenrir',mood);
        }
        return;
      }
      this.requestInspect=this.requestToe=false;
      if(action==='pin'&&this.free){
        if(attack)return this.hint('先离开脚下的阴影。',1.4);
        if(this.range>15){
          this.approach=4;this.summon=4;this.engaged=true;this.truce=0;
          return this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_pin_ask'),seconds:1.4},
            {speaker:'fenrir',text:picker.pick('pickup_far',style),seconds:2.8,mood}
          );
        }
        this.say(picker.pick('gevi_pin_ask'),1.4,'gevi');
        this.requestPin=true;return;
      }
      if(action==='pickup'&&this.free){
        if(attack)return this.hint('先离开脚下的阴影。',1.4);
        if(this.range>15){
          this.approach=4;this.summon=4;this.engaged=true;this.truce=0;
          return this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_pickup_ask'),seconds:1.4},
            {speaker:'fenrir',text:picker.pick('pickup_far',style),seconds:2.8,mood}
          );
        }
        this.say(picker.pick('gevi_pickup_ask'),1.4,'gevi');
        this.request=true;return;
      }
      this.look=4;
      if(!attack&&!this.listenDelay){
        this.gesture='listen';this.listenDelay=5;
      }
      switch(action){
        case 'call':{
          this.calls++;
          if(this.range>30){this.engaged=true;this.summon=6;}
          const key=this.calls===1?'call_first':this.dodges?'call_dodged':'call_again';
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_call'),seconds:1.2},
            {speaker:'fenrir',text:this.calls===1&&recall(this,style)||picker.pick(key,style),seconds:2.9,mood}
          );
          break;
        }
        case 'wave':
          if(this.range>30)return this.hint('距离太远，他看不清手势。',1.6);
          if(this.free&&run.touch?.track&&this.range<12)this.curious=true;
          this.trust=1;if(this.free&&!this.engaged)this.truce=10;
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_wave'),seconds:1.2},
            {speaker:'fenrir',text:picker.pick(this.passes?'wave_again':'wave_reply',style),seconds:2.8,mood}
          );
          break;
        case 'touch':
          if(this.footDistance>4.6||attack)return this.hint('靠近一只停稳的脚，再触碰装甲。',1.6);
          if(this.free&&this.touched)this.curious=true;
          this.touched=true;this.trust=1;this.gesture='inspect';this.truce=5;
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_touch'),seconds:1.3},
            {speaker:'fenrir',text:picker.pick('touch_reply',style),seconds:3,mood}
          );
          break;
        case 'challenge':
          this.curious=false;this.taunts++;this.engaged=true;this.truce=0;this.gesture=null;
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_challenge'),seconds:1.2,mood:'urgent'},
            {speaker:'fenrir',text:picker.pick(this.passes?'challenge_again':'challenge_reply',style),seconds:2.8,mood:style==='bold'?'暴怒':mood}
          );
          break;
        case 'stand':
          if(!this.down||!attack||attack.stood)return;
          if(run.energy<.22)return this.hint('耐力不足，朝阴影边缘爬。',1.2);
          attack.stood=true;run.energy-=.22;this.stand=.85;
          this.say(picker.pick('gevi_stand'),.95,'gevi','urgent');
          this.hint('站稳了，立刻离开阴影！',1);
          break;
        case 'radio':
          this.signal=true;
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_radio'),seconds:1.2,mood:'urgent'},
            {speaker:'dispatch',text:picker.pick('dispatch_radio'),seconds:2.8},
            .78
          );
          break;
        case 'pass':
        case 'yield':{
          const mercy=action==='yield';
          const tooLate=attack&&attack.remaining<=.8;
          const accept=!tooLate&&!this.taunts&&!this.passes&&(mercy||this.trust||this.free);
          const geviText=picker.pick(mercy?'gevi_yield':'gevi_pass');
          if(accept){
            const grace=styles[style]?.grace??7;
            this.passes++;this.truce=mercy?grace:Math.min(5,grace);this.refused=false;
            this.betrayArmed=true;this.betrayWindow=0;this.betrayGaze=0;
            if(attack)attack.retract=true;
            this.exchange(
              {speaker:'gevi',text:geviText,seconds:1.2,mood:mercy?'urgent':''},
              {speaker:'fenrir',text:picker.pick(mercy?'yield_accept':'pass_accept',style),seconds:3,mood},
              .78
            );
          }else{
            if(this.passes)this.interest=true;
            this.refused=true;
            if(tooLate){
              this.hint('来不及了！立刻侧向闪避！',1.1);
              this.say(picker.pick('death_stomp_fenrir',style),1.6,'fenrir',mood);
            }else{
              const reason=this.taunts?'refuse_taunt':this.passes?'refuse_again':'refuse_trust';
              this.exchange(
                {speaker:'gevi',text:geviText,seconds:1.2,mood:mercy?'urgent':''},
                {speaker:'fenrir',text:picker.pick(reason,style),seconds:2.8,mood},
                .78
              );
            }
          }
          break;
        }
      }
    },
    tick(dt,pos,yaw=0){
      this.range=dist(run.player,pos);
      this.bearing=Math.atan2(run.player.x-pos.x,run.player.z-pos.z);
      for(const key of ['look','truce','stand','listenDelay','exhausted','summon','actionTime','cool','stumble','approach'])
        this[key]=Math.max(0,(this[key]||0)-dt);
      if(run.energy<.06)this.exhausted=2;
      if(this.ending){this.post+=dt;return;}
      if(h.caught)return this.die('stomp');
      if(this.stroll)return advanceStroll(run,dt,pos,yaw);
      if(this.intimate)return advanceIntimate(run,dt,pos,yaw);
      if(this.free&&(this.requestInspect||this.requestToe||this.requestStroll)){
        if(this.range<=16&&this.requestStroll)return void beginStroll(run,pos,yaw);
        if(this.range<=16){beginIntimate(run,this.requestInspect?'inspect':'toe',pos,yaw);return;}
        this.summon=this.approach=6;
        this.stepDialogue(dt);return;
      }
      if(this.pinned)return advancePinned(run,dt,pos,yaw);
      if(this.hazard)return advanceHazard(run,dt);
      if(this.pickup)return advancePickup(run,dt);
      this.stepDialogue(dt);
      // Betrayal trap: during mercy truce, Fenrir calls Gevi's name from behind.
      // Looking back at him breaks the promise and triggers the 'betray' fatality.
      if(this.truce>0&&this.betrayArmed&&this.range<20&&this.truce<3.6&&!this.betrayWindow){
        this.betrayArmed=false;this.betrayWindow=3.2;this.betrayGaze=0;
        this.say(picker.pick('betray_call',temper()),2.2,'fenrir','冷酷');
        this.hint('别回头！继续往前走！',2.4);
      }
      if(this.betrayWindow>0){
        this.betrayWindow=Math.max(0,this.betrayWindow-dt);
        const lookBack=Math.cos((run.yaw??0)-(this.bearing+Math.PI));
        if(lookBack>.84&&this.range<20){
          this.betrayGaze+=dt;
          if(this.betrayGaze>=.45){
            beginHazard(run,'betray',pos,yaw,{instant:true});
            return;
          }
        }else this.betrayGaze=Math.max(0,this.betrayGaze-dt*2);
      }
      if(this.approach&&this.range<=14.5){this.engaged=false;this.approach=this.summon=0;}
      const watching=!this.free&&!this.intimateOnce&&!this.truce&&!this.cool&&!h.attack&&
        !run.cover&&this.range<=8.5&&!run.moving&&run.touch?.track;
      this.intimateGaze=watching?this.intimateGaze+dt:0;
      if(watching){
        if(this.intimateGaze>=.75-1e-9)beginIntimate(run,'inspect',pos,yaw);
        return;
      }
      if(!h.attack&&!run.cover){
        if(this.free&&this.requestPin&&this.range<=15){beginPinned(run,pos,yaw);return;}
        const front=((run.player.x-pos.x)*Math.sin(yaw)+(run.player.z-pos.z)*Math.cos(yaw))/Math.max(.01,this.range);
        if(this.engaged&&!this.truce&&!this.cool){
          if(front<-.35&&this.range<11){beginHazard(run,'tail',pos,yaw);return;}
          const fleeing=run.running&&Math.cos((run.yaw??0)-this.bearing)<-.3;
          if(front>.4&&this.range>=4.8&&this.range<=9.8&&fleeing&&(h.temper==='bold'||this.taunts>0)){
            beginHazard(run,'kick',pos,yaw);return;
          }
        }
        const close=this.free&&(this.request||this.curious)&&this.range<=15;
        const interested=this.interest||this.corner||run.energy<.2;
        const hunt=!this.free&&this.range<=12.5&&interested&&!this.truce&&!this.cool&&
          (h.temper==='wry'||h.temper==='bold'&&(run.energy<.2||this.interest)||
           h.temper==='calm'&&(this.corner||this.interest));
        if(close||hunt){beginPickup(run,pos,yaw);return;}
      }
      const a=h.attack;
      if(a&&!a.hit&&!a.retract&&!run.cover&&!this.free){
        const near=nearestCar(run.player);
        if(near.dist<2.65&&a.remaining<1.25&&a.remaining>.35){
          beginHazard(run,'car',pos,yaw,{carPos:near.car});return;
        }
        if(this.down&&run.energy<.16&&a.remaining<1.6&&a.remaining>.4&&(a.temper==='wry'||a.temper==='calm')){
          beginHazard(run,'drag',pos,yaw);return;
        }
        // In pursuit mode, first knockdown transitions into multi-round Underfoot Pinning
        // instead of an instant blackout stomp so the player can beg, push and gamble.
        if(this.down&&!this.pinnedOnce&&a.remaining<1.15&&a.remaining>.3){
          beginPinned(run,pos,yaw);return;
        }
      }
      if(a&&a!==this.last){
        this.last=a;this.signal=false;this.refused=false;
        const st=a.temper||h.temper||'calm';
        if(a.anticipating)this.say(picker.pick('anticipate',st),2.2,'fenrir',temperMood(st));
        else if(!this.line&&st==='bold'&&this.dodges)this.say(picker.pick('bold_followup','bold'),1.6,'fenrir');
      }
      if(a?.temper==='wry'&&!a.retract&&!a.feint&&a.time>=3.4){
        a.feint=true;
        if(!this.line)this.say(picker.pick('wry_feint','wry'),1.8,'fenrir','傲慢');
      }
      if(a?.hit&&!a.counted){a.counted=true;if(!a.retract)this.dodges++;}
      this.down=!!(h.inside&&a&&!a.retract&&a.remaining<2.95);
      if(a&&!a.gazeTemper&&a.temper){
        a.gaze=this.down&&run.touch?.track?(a.gaze||0)+dt:0;
        if(a.gaze>=.45){
          a.gazeTemper=a.temper;this.interest=true;
          if(!this.signal&&!this.refused&&!a.stood)
            this.say(picker.pick('gaze_hold',a.temper),2,'fenrir',temperMood(a.temper));
        }
      }
      if(this.down&&!a.warning){
        a.warning=true;
        if(!this.line&&!this.queued){
          const st=a.temper||h.temper||'calm';
          this.exchange(
            {speaker:'gevi',text:picker.pick('gevi_down_plea'),seconds:1.1,mood:'urgent'},
            {speaker:'fenrir',text:picker.pick('death_stomp_fenrir',st),seconds:1.6,mood:temperMood(st)},
            .95
          );
        }
      }
      this.fall=limit(this.fall+(this.stand?-5:this.down?2.1:-2.6)*dt,0,1);
      if(this.free&&this.range<6.3&&!this.truce&&!this.touched)this.engaged=true;
    }
  };
  run.contact=c;
  return c;
}

const burstTime=.29,burstSpeed=9.4;
// Compare two short paths only on tap. A swipe always overrides this choice.
export function dodgeSide(run,clear){
  const fallback=Math.sin(run.contact.bearing-run.yaw)>=0?1:-1;
  const pads=run.hunt.attack?.marks;
  function score(sign){
    const p={...run.player};
    const step=sign*burstTime*burstSpeed/16;
    const dx=Math.cos(run.yaw)*step,dz=-Math.sin(run.yaw)*step;
    for(let i=0;i<16;i++){
      if(clear(p.x+dx,p.z))p.x+=dx;
      if(clear(p.x,p.z+dz))p.z+=dz;
    }
    return pads&&run.hunt.inside?clearance(p,pads).distance:dist(p,run.player);
  }
  return score(-fallback)>score(fallback)+.04?-fallback:fallback;
}

export function mobileControls(run){
  return {
    sensitivity:1,auto:true,track:false,snap:0,side:0,burst:0,cool:0,
    reset(){this.side=this.burst=this.snap=0;this.track=false;},
    dodge(sign){
      const p=run.contact?.pickup,hz=run.contact?.hazard;
      if(run.contact?.stroll||run.contact?.pinned||run.contact?.intimate)return false;
      if(hz&&hz.stage==='impact')return false;
      if(p&&p.stage!=='stoop'&&p.stage!=='miss'&&p.stage!=='withdraw')return false;
      if(run.locked||run.hunt.caught||run.contact?.ending||this.cool>0||run.energy<.24&&p?.stage!=='stoop'&&hz?.stage!=='windup')return false;
      this.side=sign;this.burst=burstTime;this.cool=1.25;run.energy=Math.max(0,run.energy-.24);
      return true;
    },
    step(dt){
      this.cool=Math.max(0,this.cool-dt);
      const span=Math.min(this.burst,dt);
      this.burst-=span;
      return span*this.side*burstSpeed;
    }
  };
}
