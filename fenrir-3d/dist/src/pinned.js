import {recordBond,recall} from './bond.js';
import {createLinePicker} from './dialogueBank.js';
import {beginPickup} from './pickupPlayer.js';
import {beginHazard} from './fatalities.js';

// Zero-Three.js pure simulation for V75.3 "Pinned Underfoot" multi-round plea
// and futile struggle state machine. Frame-rate independent across 10..120 Hz.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const moodFor=t=>t==='calm'?'冷酷':t==='wry'?'傲慢':t==='bold'?'暴怒':'';
const fallbackPicker=createLinePicker();

export const ROUND1_TIME={calm:10.5,wry:10.5,bold:8.5};
export const ROUND2_TIME={calm:9.5,wry:9.5,bold:7.8};

export function pinnedChoices(pin){
  if(!pin)return null;
  if(pin.stage==='round1'){
    if(pin.temper==='bold')return [
      {id:'break',label:'彻底崩盘',danger:true},
      {id:'name',label:'唤名硬喊'},
      {id:'push',label:'死顶脚底'},
      {id:'deal',label:'立约讲条件'}
    ];
    return [
      {id:'name',label:'唤名认人'},
      {id:'deal',label:'立约换命'},
      {id:'push',label:'死顶脚底'},
      {id:'break',label:'彻底崩盘',danger:true}
    ];
  }
  if(pin.stage==='round2'){
    if(pin.temper==='calm')return [
      {id:'break',label:'极度哀求',danger:true},
      {id:'calm_yield',label:'咬牙闭嘴'},
      {id:'stare',label:'硬盯不求'},
      {id:'push',label:'再次死顶'}
    ];
    if(pin.temper==='wry')return [
      {id:'crawl',label:pin.gapWindow>0?'钻出爪缝！':'试探爬出',highlight:pin.gapWindow>0},
      {id:'break',label:'卑微道谢',danger:true},
      {id:'stay',label:'轻信缓气'},
      {id:'push',label:'死顶脚底'}
    ];
    return [
      {id:'crawl',label:pin.gapWindow>0?'钻出爪缝！':'硬挤缝隙',highlight:pin.gapWindow>0},
      {id:'break',label:'哭喊求饶',danger:true},
      {id:'stare',label:'呛声对视'},
      {id:'push',label:'再次死顶'}
    ];
  }
  return null;
}

export function beginPinned(run,pos,yaw){
  const c=run.contact,picker=c.picker||fallbackPicker;
  const temper=ROUND1_TIME[run.hunt.temper]?run.hunt.temper:'calm';
  const {x,z}=run.player;
  const heading=Math.atan2(x-pos.x,z-pos.z);
  const side=Math.sin(heading-yaw)<0?'R':'L';
  const startH=temper==='calm'?.82:temper==='wry'?.78:.74;
  const pin={
    stage:'round1',temper,side,time:0,duration:ROUND1_TIME[temper],
    height:startH,targetHeight:startH,
    firstChoice:'',broke:false,pushed:false,named:false,
    gapWindow:0,armPose:'brace',armTime:0,
    strugglePulse:0,struggleX:0,struggleZ:0,struggleCool:0,
    start:{x,z},origin:{x:pos.x,z:pos.z},yaw,heading,
    outcome:'',truceOut:5,betrayAfter:false,shameOut:false,
    cueId:0,lastCue:''
  };
  c.pinned=pin;c.pinnedOnce=true;c.pickup=null;c.hazard=null;
  c.gesture=null;c.down=false;c.fall=0;c.truce=0;c.requestPin=false;
  run.sprint=false;run.hunt.attack=null;run.hunt.inside=false;run.hunt.roof=Infinity;
  run.touch?.reset();
  c.hint?.('被按在脚下了！推摇杆动弹不得 · 选应对或抓泄压缝',2.6);
  const gevi=picker.pick('pin_enter_gevi');
  const fen=recall(c,temper,picker)||picker.pick('pin_enter_fenrir',temper);
  if(c.exchange)c.exchange(
    {speaker:'gevi',text:gevi,seconds:1.15,mood:'urgent'},
    {speaker:'fenrir',text:fen,seconds:3.2,mood:moodFor(temper)},
    .72
  );else c.say(fen,3,'fenrir',moodFor(temper));
  return pin;
}

function emitCue(pin,cue){
  pin.lastCue=cue;pin.cueId++;
}

function enterRound2(run,pin,leadGevi,fenText){
  const c=run.contact,picker=c.picker||fallbackPicker;
  const temper=pin.temper,mood=moodFor(temper);
  pin.stage='round2';pin.time=0;pin.duration=ROUND2_TIME[temper];
  if(temper==='wry'){
    // Malicious fake foot lift: hiss hydraulic release and open a 1.25s bright gap
    pin.targetHeight=1.08;
    pin.gapWindow=1.45;
    emitCue(pin,'hydraulicRelease');
    const bait=picker.pick(pin.broke?'pin_wry_bait_broke':'pin_wry_bait',temper);
    c.hint?.('液压泄压了！现在可「钻出爪缝」——或是轻信他？',2.2);
    if(c.exchange)c.exchange(
      {speaker:'fenrir',text:fenText,seconds:2.1,mood},
      {speaker:'fenrir',text:bait,seconds:2.8,mood:'傲慢'},
      1.75
    );else c.say(bait,2.8,'fenrir','傲慢');
    return;
  }
  if(temper==='bold'&&(pin.pushed||pin.named)){
    pin.targetHeight=Math.max(pin.targetHeight,.96);
    pin.gapWindow=1.15;
    emitCue(pin,'hydraulicRelease');
    c.hint?.('他晃脚换重心了！快抢「钻出爪缝」！',1.6);
  }
  if(c.exchange)c.exchange(
    {speaker:'gevi',text:leadGevi,seconds:1.15,mood:'urgent'},
    {speaker:'fenrir',text:fenText,seconds:3.2,mood},
    .72
  );else c.say(fenText,3,'fenrir',mood);
}

function enterOutcome(run,pin,kind,leadGevi,fenText,opts={}){
  const c=run.contact,mood=moodFor(pin.temper);
  pin.gapWindow=0;
  if(kind==='crush'){
    pin.stage='crush';pin.time=0;pin.duration=2.1;
    pin.targetHeight=.06;pin.outcome='stomp';
    emitCue(pin,'soleThud');
    if(leadGevi&&c.exchange)c.exchange(
      {speaker:'gevi',text:leadGevi,seconds:1.05,mood:'urgent'},
      {speaker:'fenrir',text:fenText,seconds:2.2,mood},
      .62
    );else c.say(fenText,2.2,'fenrir',mood);
    return;
  }
  if(kind==='escape'){
    pin.stage='escape';pin.time=0;pin.duration=1.35;
    pin.targetHeight=1.45;pin.armPose='crawl';pin.armTime=1.3;
    pin.outcome='escape';
    pin.truceOut=opts.truce??5;
    pin.betrayAfter=!!opts.betray;
    pin.shameOut=!!opts.shame;
    emitCue(pin,'hydraulicRelease');
    if(leadGevi&&c.exchange)c.exchange(
      {speaker:'gevi',text:leadGevi,seconds:1.0,mood:'urgent'},
      {speaker:'fenrir',text:fenText,seconds:3.0,mood},
      .65
    );else c.say(fenText,3,'fenrir',mood);
    return;
  }
  if(kind==='to_pickup'){
    pin.stage='escape';pin.time=0;pin.duration=1.05;
    pin.targetHeight=1.55;pin.outcome='pickup';
    emitCue(pin,'hydraulicRelease');
    if(leadGevi&&c.exchange)c.exchange(
      {speaker:'gevi',text:leadGevi,seconds:.95,mood:'urgent'},
      {speaker:'fenrir',text:fenText,seconds:2.4,mood},
      .55
    );else c.say(fenText,2.4,'fenrir',mood);
    return;
  }
  if(kind==='to_drag'){
    pin.stage='escape';pin.time=0;pin.duration=1.15;
    pin.targetHeight=.42;pin.outcome='drag';
    emitCue(pin,'soleThud');
    if(leadGevi&&c.exchange)c.exchange(
      {speaker:'gevi',text:leadGevi,seconds:1.0,mood:'urgent'},
      {speaker:'fenrir',text:fenText,seconds:2.4,mood},
      .58
    );else c.say(fenText,2.4,'fenrir',mood);
  }
}

export function respondPinned(run,choiceId){
  const c=run.contact,pin=c.pinned,picker=c.picker||fallbackPicker;
  if(run.locked||!pin||!['round1','round2'].includes(pin.stage))return false;
  const temper=pin.temper;
  if(['break','push','stare'].includes(choiceId)&&pinnedChoices(pin).some(x=>x.id===choiceId))
    recordBond({[choiceId==='break'?'obedience':'defiance']:1,lastOutcome:'pinned_'+choiceId,lastTemper:temper},c.storage);

  if(pin.stage==='round1'){
    pin.firstChoice=choiceId;
    if(choiceId==='name'){
      pin.named=true;pin.armPose='radio';pin.armTime=1.4;
      c.action='radio';c.actionTime=1.2;c.actionId++;
      if(temper==='wry')pin.targetHeight=.70;
      const g=picker.pick(`pin_${temper}_r1_name_g`,temper);
      const f=picker.pick(`pin_${temper}_r1_name_f`,temper);
      enterRound2(run,pin,g,f);
      return true;
    }
    if(choiceId==='deal'){
      pin.armPose='radio';pin.armTime=1.4;
      c.action='radio';c.actionTime=1.2;c.actionId++;
      pin.targetHeight=temper==='bold'?.56:temper==='wry'?.66:.70;
      const g=picker.pick(`pin_${temper}_r1_deal_g`,temper);
      const f=picker.pick(`pin_${temper}_r1_deal_f`,temper);
      enterRound2(run,pin,g,f);
      return true;
    }
    if(choiceId==='push'){
      pin.pushed=true;pin.armPose='push';pin.armTime=1.6;
      emitCue(pin,'soleThud');
      pin.targetHeight=temper==='bold'?.90:temper==='wry'?.50:.54;
      const g=picker.pick(`pin_${temper}_r1_push_g`,temper);
      const f=picker.pick(`pin_${temper}_r1_push_f`,temper);
      enterRound2(run,pin,g,f);
      return true;
    }
    if(choiceId==='break'){
      pin.broke=true;pin.armPose='break';pin.armTime=2.2;
      pin.targetHeight=temper==='bold'?.48:temper==='wry'?.58:.62;
      const g=picker.pick(`pin_${temper}_r1_break_g`,temper);
      const f=picker.pick(`pin_${temper}_r1_break_f`,temper);
      enterRound2(run,pin,g,f);
      return true;
    }
    return false;
  }

  // --- Round 2 final verdicts ---
  if(temper==='calm'){
    if(choiceId==='break'){
      pin.armPose='break';pin.armTime=2.2;
      enterOutcome(run,pin,'crush',
        picker.pick('pin_calm_r2_break_g'),
        picker.pick('pin_calm_r2_break_f'));
      return true;
    }
    if(choiceId==='calm_yield'){
      pin.armPose='brace';pin.armTime=1.2;
      if(pin.named&&!pin.pushed){
        enterOutcome(run,pin,'escape',
          picker.pick('pin_calm_r2_yield_g'),
          picker.pick('pin_calm_r2_yield_ok'),
          {truce:6,betray:true});
      }else{
        enterOutcome(run,pin,'crush',
          picker.pick('pin_calm_r2_yield_g'),
          picker.pick('pin_calm_r2_yield_fail'));
      }
      return true;
    }
    if(choiceId==='stare'){
      pin.armPose='brace';pin.armTime=1.1;
      enterOutcome(run,pin,'to_pickup',
        picker.pick('pin_calm_r2_stare_g'),
        picker.pick('pin_calm_r2_stare_f'));
      return true;
    }
    if(choiceId==='push'){
      pin.armPose='push';pin.armTime=1.6;
      enterOutcome(run,pin,'crush',
        picker.pick('pin_calm_r2_push_g'),
        picker.pick('pin_calm_r2_push_f'));
      return true;
    }
  }else if(temper==='wry'){
    if(choiceId==='crawl'){
      if(pin.gapWindow>0){
        enterOutcome(run,pin,'escape',
          picker.pick('pin_wry_r2_crawl_g'),
          picker.pick('pin_wry_r2_crawl_ok'),
          {truce:5,shame:true});
      }else{
        enterOutcome(run,pin,'crush',
          picker.pick('pin_wry_r2_crawl_g'),
          picker.pick('pin_wry_r2_late_f'));
      }
      return true;
    }
    if(choiceId==='break'){
      pin.armPose='break';pin.armTime=2.2;
      enterOutcome(run,pin,'to_drag',
        picker.pick('pin_wry_r2_break_g'),
        picker.pick('pin_wry_r2_break_f'));
      return true;
    }
    if(choiceId==='stay'){
      pin.armPose='brace';pin.armTime=1.2;
      enterOutcome(run,pin,'to_drag',
        picker.pick('pin_wry_r2_stay_g'),
        picker.pick('pin_wry_r2_stay_f'));
      return true;
    }
    if(choiceId==='push'){
      pin.armPose='push';pin.armTime=1.6;
      enterOutcome(run,pin,'crush',
        picker.pick('pin_wry_r2_push_g'),
        picker.pick('pin_wry_r2_push_f'));
      return true;
    }
  }else if(temper==='bold'){
    if(choiceId==='crawl'){
      if(pin.gapWindow>0){
        enterOutcome(run,pin,'escape',
          picker.pick('pin_bold_r2_crawl_g'),
          picker.pick('pin_bold_r2_crawl_ok'),
          {truce:4});
      }else{
        pin.armPose='push';pin.armTime=1.4;
        enterOutcome(run,pin,'crush',
          picker.pick('pin_bold_r2_crawl_g'),
          picker.pick('pin_bold_r2_timeout_f'));
      }
      return true;
    }
    if(choiceId==='break'){
      pin.armPose='break';pin.armTime=2.2;
      if(pin.pushed||pin.named){
        enterOutcome(run,pin,'to_pickup',
          picker.pick('pin_bold_r2_break_g'),
          picker.pick('pin_bold_r2_break_lift'));
      }else{
        enterOutcome(run,pin,'escape',
          picker.pick('pin_bold_r2_break_g'),
          picker.pick('pin_bold_r2_break_shame'),
          {truce:4,shame:true});
      }
      return true;
    }
    if(choiceId==='stare'){
      pin.armPose='push';pin.armTime=1.3;
      enterOutcome(run,pin,'to_pickup',
        picker.pick('pin_bold_r2_stare_g'),
        picker.pick('pin_bold_r2_stare_f'));
      return true;
    }
    if(choiceId==='push'){
      pin.armPose='push';pin.armTime=1.6;
      enterOutcome(run,pin,'crush',
        picker.pick('pin_bold_r1_push_g'),
        picker.pick('pin_bold_r2_timeout_f'));
      return true;
    }
  }
  return false;
}

// Called from navigation when player pushes stick / WASD while pinned underfoot.
export function tryPinnedStruggle(run,u,v,dt){
  const c=run.contact,pin=c?.pinned;
  if(!pin||run.locked||pin.stage==='escape')return;
  const mag=Math.hypot(u,v);
  if(mag<.25||dt<=0)return;
  pin.strugglePulse=1;
  pin.struggleX=u/mag;pin.struggleZ=v/mag;
  if(pin.armTime<=.1){pin.armPose='crawl';pin.armTime=.42;}
  if(pin.struggleCool<=0){
    pin.struggleCool=2.4;
    emitCue(pin,'mudSlip');
    const picker=c.picker||fallbackPicker;
    c.hint?.('被脚底死死压住了，根本爬不出去！',1.5);
    if(!c.line&&!c.queued){
      const gevi=picker.pick('pin_struggle_gevi');
      const mock=picker.pick('pin_struggle_mock',pin.temper);
      if(c.exchange&&Math.random()<.4)c.exchange(
        {speaker:'gevi',text:gevi,seconds:1.1,mood:'urgent'},
        {speaker:'fenrir',text:mock,seconds:2.4,mood:moodFor(pin.temper)},
        .85
      );else c.say(gevi,1.3,'gevi','urgent');
    }
  }
}

export function advancePinned(run,dt,pos,yaw){
  const c=run.contact,pin=c.pinned;
  if(run.locked||!pin)return;
  const picker=c.picker||fallbackPicker;
  while(dt>1e-10&&c.pinned){
    const step=Math.max(0,Math.min(dt,pin.duration-pin.time));
    dt-=step;pin.time+=step;
    c.stepDialogue?.(step);
    const k=1-Math.exp(-7.5*step);
    pin.height+=(pin.targetHeight-pin.height)*k;
    pin.gapWindow=Math.max(0,pin.gapWindow-step);
    pin.armTime=Math.max(0,pin.armTime-step);
    pin.strugglePulse=Math.max(0,pin.strugglePulse-step*3.4);
    pin.struggleCool=Math.max(0,pin.struggleCool-step);
    if(pin.stage==='crush')pin.height=Math.max(.05,pin.height-step*.38);
    if(pin.time<pin.duration-1e-9)break;

    if(pin.stage==='round1'){
      // Timeout in round 1 escalates pressure into round 2
      pin.targetHeight=Math.max(.48,pin.height-.18);
      enterRound2(run,pin,'……呼……',picker.pick('pin_r1_timeout',pin.temper));
    }else if(pin.stage==='round2'){
      enterOutcome(run,pin,'crush','……呼……',picker.pick(`pin_${pin.temper}_r2_timeout_f`,pin.temper));
    }else if(pin.stage==='crush'){
      c.pinned=null;
      recordBond({encounters:1,deaths:1,lastOutcome:'pinned_crush',lastTemper:pin.temper},c.storage);
      c.die('stomp');
    }else if(pin.stage==='escape'){
      const out=pin.outcome,truce=pin.truceOut,betray=pin.betrayAfter;
      const origin=pos||pin.origin,heading=yaw??pin.yaw;
      c.pinned=null;c.cool=4;
      if(out==='escape'){
        recordBond({encounters:1,escapes:1,lastOutcome:'pinned_escape',lastTemper:pin.temper},c.storage);
        // Push player slightly outward clear of the sole
        const pushX=Math.sin(pin.heading)*4.2,pushZ=Math.cos(pin.heading)*4.2;
        run.player.x=clamp(run.player.x+pushX,-14.8,14.8);
        run.player.z=clamp(run.player.z+pushZ,-32,32);
        c.truce=truce;c.stumble=.85;c.passes++;
        if(betray){c.betrayArmed=true;c.betrayWindow=0;c.betrayGaze=0;}
      }else if(out==='pickup'){
        const p=beginPickup(run,origin,heading);
        p.stage='lift';p.time=0;
      }else if(out==='drag'){
        beginHazard(run,'drag',origin,heading,{instant:true});
      }
    }
  }
}
