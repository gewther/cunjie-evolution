import {clearance} from './footprint.js';
import {advancePickup,beginPickup,deathArchive} from './pickupPlayer.js';
import {styles} from './pursuit.js';

// State is local to one run. No persistent affinity or random death rolls.
const limit=(x,a,b)=>Math.max(a,Math.min(x,b));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export const endings={
  drop:['掌沿之外','格维，抓住！','高度表最后一次回传，距路面二十四厘米。'],
  crush:['掌中静默','压力超限！','最后一段录音里只有指节闭锁声。'],
  devour:['狼颚之下','热源逼近！','信使 07 的信号消失在散热风道里。'],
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

const eyeLines={
  calm:['我看见你了。往阴影外走。','调度台，把格维最后的位置发给我。'],
  wry:['还在看我？这次可别眨眼。','格维？……这次怎么不叫我了？'],
  bold:['别光看我，动起来！','停下。刚才是谁在呼叫？']
};

export function contact(run,free=false){
  const h=run.hunt;
  const c={
    free,range:Infinity,bearing:0,engaged:!free,trust:0,calls:0,passes:0,taunts:0,dodges:0,
    look:0,truce:0,stand:0,listenDelay:0,reply:'',line:0,gesture:null,refused:false,exhausted:0,
    fall:0,post:0,ending:null,view:'street',signal:false,corner:false,
    actionId:0,actionTime:0,pickup:null,cool:0,stumble:0,
    die(type){
      this.death=type;deathArchive(type);
      this.ending=type==='stomp'?endingFor(run,this):type;
      this.lastWords=type==='stomp'?eyeLines[h.attack?.gazeTemper]?.[1]:null;
      this.post=0;this.gesture=null;this.line=0;h.caught=false;
      h.inside=false;h.roof=Infinity;run.sprint=false;
    },
    say(text,seconds=3){
      this.reply=text;this.line=seconds;this.sequence=(this.sequence||0)+1;
    },
    talk(action){
      if(run.locked||this.ending||h.caught||this.pickup)return;
      const attack=h.attack&&!h.attack.hit?h.attack:null;
      if(['radio','wave','call','yield','pickup'].includes(action)){
        this.action=action;this.actionTime=1.2;this.actionId++;
      }
      if(action==='pickup'&&this.free){
        if(attack)return this.say('先离开脚下的阴影。');
        if(this.range>15){
          this.approach=4;this.summon=4;this.engaged=true;this.truce=0;
          return this.say('靠过来一点，我够不到。');
        }
        this.request=true;return;
      }
      this.look=4;
      if(!attack&&!this.listenDelay){
        this.gesture='listen';this.listenDelay=5;
      }
      switch(action){
        case 'call':
          this.calls++;
          if(this.range>30){this.engaged=true;this.summon=6;}
          this.say(this.calls===1?'格维？抬头，我在这儿。':this.dodges?'刚才跑得挺快。现在又叫我？':'不用再喊了，我认得你的声音。');
          break;
        case 'wave':
          if(this.range>30)return this.say('太远了。他看不见你的手势。');
          if(this.free&&run.touch?.track&&this.range<12)this.curious=true;
          this.trust=1;if(this.free&&!this.engaged)this.truce=10;this.say(this.passes?'还记得我让你走的那条路吗？':'看到你了。把手举高一点。');
          break;
        case 'touch':
          if(this.footDistance>4.6||attack)return this.say('靠近一只停稳的脚，再触碰装甲。');
          if(this.free&&this.touched)this.curious=true;
          this.touched=true;this.trust=1;this.gesture='inspect';this.truce=5;
          this.say('别碰那条红管。听，液压泵停了。');break;
        case 'challenge':
          this.curious=false;this.taunts++;this.engaged=true;this.truce=0;this.gesture=null;
          this.say(this.passes?'我放你走过一次。你又回来了。':'你要我追？那就跑。');break;
        case 'stand':
          if(!this.down||!attack||attack.stood)return;
          if(run.energy<.22)return this.say('耐力不足，朝边缘爬。',1);
          attack.stood=true;run.energy-=.22;this.stand=.85;
          this.say('站稳了，快离开阴影！',.85);break;
        case 'radio':
          this.signal=true;this.say('调度台收到。信使 07，坐标已经记录。');break;
        case 'pass':
        case 'yield':{
          const mercy=action==='yield';
          const tooLate=attack&&attack.remaining<=.8;
          const accept=!tooLate&&!this.taunts&&!this.passes&&(mercy||this.trust||this.free);
          if(accept){
            const temper=attack?.temper||h.temper;
            const grace=styles[temper]?.grace??7;
            this.passes++;this.truce=mercy?grace:Math.min(5,grace);this.refused=false;
            if(attack)attack.retract=true;
            const line=temper==='wry'?'五秒。别又跑回我脚边。':temper==='bold'?'四秒，快跑！':
              mercy?'好，我收脚。趁现在离开。':'过去吧。我给你五秒。';
            this.say(line);
          }else{
            if(this.passes)this.interest=true;
            this.refused=true;
            this.say(tooLate?'来不及了！快往旁边躲！':this.taunts?'是你要我追的。':this.passes?'第二次，你得自己想办法。':'先让我看清你。向我挥手。');
          }
          break;
        }
      }
    },
    tick(dt,pos,yaw=0){
      this.range=dist(run.player,pos);
      this.bearing=Math.atan2(run.player.x-pos.x,run.player.z-pos.z);
      for(const key of ['look','line','truce','stand','listenDelay','exhausted','summon','actionTime','cool','stumble','approach'])
        this[key]=Math.max(0,(this[key]||0)-dt);
      if(run.energy<.06)this.exhausted=2;
      if(this.ending){this.post+=dt;return;}
      if(h.caught)return this.die('stomp');
      if(this.pickup)return advancePickup(run,dt);
      if(this.approach&&this.range<=14.5){this.engaged=false;this.approach=this.summon=0;}
      if(!h.attack&&!run.cover){
        const close=this.free&&(this.request||this.curious)&&this.range<=15;
        const interested=this.interest||this.corner||run.energy<.2;
        const hunt=!this.free&&this.range<=12.5&&interested&&!this.truce&&!this.cool&&
          (h.temper==='wry'||h.temper==='bold'&&(run.energy<.2||this.interest)||
           h.temper==='calm'&&(this.corner||this.interest));
        if(close||hunt){beginPickup(run,pos,yaw);return;}
      }
      const a=h.attack;
      if(a&&a!==this.last){
        this.last=a;this.signal=false;this.refused=false;
        if(a.anticipating)this.say('又往同一边躲？我记住了。',1.6);
        else if(!this.line&&a.temper==='bold'&&this.dodges)this.say('下一步，跟上！',1.2);
      }
      if(a?.temper==='wry'&&!a.retract&&!a.feint&&a.time>=3.4){
        a.feint=true;
        if(!this.line)this.say('以为我停了？',1.2);
      }
      if(a?.hit&&!a.counted){a.counted=true;if(!a.retract)this.dodges++;}
      this.down=!!(h.inside&&a&&!a.retract&&a.remaining<2.95);
      if(a&&!a.gazeTemper&&eyeLines[a.temper]){
        a.gaze=this.down&&run.touch?.track?(a.gaze||0)+dt:0;
        if(a.gaze>=.45){
          a.gazeTemper=a.temper;this.interest=true;
          if(!this.signal&&!this.refused&&!a.stood)this.say(eyeLines[a.temper][0],1.6);
        }
      }
      if(this.down&&!a.warning){
        a.warning=true;
        if(!this.line)this.say(endings[endingFor(run,this)][1],1.35);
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
      const p=run.contact?.pickup;
      if(p&&p.stage!=='stoop'&&p.stage!=='miss'&&p.stage!=='withdraw')return false;
      if(run.locked||run.hunt.caught||run.contact?.ending||this.cool>0||run.energy<.24&&p?.stage!=='stoop')return false;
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
