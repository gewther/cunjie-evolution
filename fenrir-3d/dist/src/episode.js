import {lastFerry} from './lastFerry.js';
import {ferrySet} from './ferrySet.js';
import {blackout} from './blackout.js';
import * as T from 'three';
import {nightShift,companion,colors,names,curb,stops} from './nightShift.js';
import {lamps} from './lamps.js';

const get=id=>document.getElementById(id);
const glyphs=['◆','●','▲'];
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const fixed={gain:.8,pan:0,delay:0,cutoff:9200};

export function episode({dark=false,scene,env,unit,camera,nav,state,sound,canvas}){
  const hud=get('night'),shell=get('viewportShell');
  const line=get('nightLine'),lead=get('lead'),tune=get('tuneGame'),end=get('nightEnd');
  const replay=get('again'),keys=Array.from(get('keypad').children),notes=Array.from(get('notes').children);
  const lampsLit=Array.from(get('circuits').children);
  const auto=get('autoWalk'),pause=get('nightPause'),full=get('nightFull');
  const chime=get('chime'),audio=get('foley'),gift=get('souvenir');
  const cue=ferry=>sound({...fixed,pan:ferry==='horn' ? .24 : ferry==='click' ? -.28 : 0},1,{ferry});
  const game=dark?blackout(cut,cue):nightShift(event),brain=companion(game,camera);
  const trip=dark?lastFerry(game,cue):null;
  const paint=dark?ferrySet(scene,game,trip):null;
  const back=get('returnWalk'),storyText=get('storyText');
  const choices=dark?[get('choiceA'),get('choiceB')]:[];
  let outage=null,lastMask=-1;
  function cut(i){
    outage={i,age:0};
    const z=stops[i].z;
    // The short overload at the curb leaves a mark in the shared road mesh.
    env.wear.hit({x:-10.8,z},1.08,0,1);
    env.triggerStompWave(-10.8,z,1);
    if(!game.power.some(Boolean)){
      for(const car of env.traffic.flow.cars)car.powerLost=true;
    }
    sound(fixed,.9,{outage:true});
    env.circuit(i,.03);
    state.shakePower=.09;state.shakeAge=0;
  }
  function dim(dt){
    if(!outage||!dt)return;
    const t=outage.age+=dt;
    env.circuit(outage.i,t<.1?.03:t<.18?.45:Math.max(0,.23-(t-.18)*.57));
    // Restore the persistent circuit levels after facade vibration ends.
    if(t>1){
      game.power.forEach((on,i)=>env.circuit(i,on?1:0));
      outage=null;
    }
  }
  const fx=lamps(scene,env,unit,camera,game);
  let subtitles=get('captions').getAttribute('aria-pressed')==='true';
  const coarse=matchMedia('(pointer:coarse)').matches;
  let assist=false,manualLook=false,distance=Infinity,clock=0,last=-1,key=-1,wrong=-1;
  let snapshot=false,waiting=false,step=0;
  function event(type,value){
    if(type==='note'){
      key=value;last=clock;wrong=-1;
      fx.flash(value);
      sound(fixed,1,{note:value});
    }
    if(type==='miss')wrong=value;
    if(type==='phase'){
      if(value==='walk'){manualLook=false;waiting=false;}
      if(value==='listen'){wrong=-1;last=-1;}
      if(value==='end')snapshot=true;
    }
    if(type==='light'){
      sound(fixed,1,{note:0});
      sound({...fixed,delay:.13},.85,{note:1});
      sound({...fixed,delay:.26},.7,{note:2});
      for(const p of env.pedestrians.people){
        if(p.cross||Math.abs(p.root.position.z-game.stop.z)>13)continue;
        p.delay=p.panic=0;p.greeting=2.42;
      }
    }
  }
  function setAssist(on){
    assist=on;
    auto.setAttribute('aria-pressed',String(on));text(auto,on?'停下':'自动走');
    if(on)manualLook=false;
  }
  function returnView(x,z,yaw,pitch){
    const dest=trip.stop.z;
    if(trip.auto){
      const k=Math.min(1,step*3.4/Math.max(.01,Math.hypot(curb-x,dest-z)));
      x+=(curb-x)*k;z+=(dest-z)*k;
    }
    const was=trip.at;
    trip.locate(x,z);
    if(!was&&trip.at)manualLook=false;
    if(trip.locked||trip.auto||(trip.at&&!manualLook)){
      const table=trip.part==='shop'||trip.part==='tape';
      const aimX=trip.auto?curb:table?-16.76:-17.68;
      const aimY=trip.auto?1.83:table?1.13:1.85;
      const k=1-Math.exp(-step*3);
      yaw+=k*wrap(Math.atan2(x-aimX,z-dest)-yaw);
      pitch+=k*(Math.atan2(aimY-1.7,Math.hypot(x-aimX,z-dest))-pitch);
    }
    return {x,z,yaw,pitch};
  }
  // Walking uses normal stick, touch-look and WASD. On arrival, temporarily
  // frame the moving unit instead of forcing the player to aim at a moving cue.
  const route={
    start:{x:curb,z:31},
    get locked(){return dark&&game.phase==='end'?state.paused||trip.locked:waiting||game.phase!=='walk'||state.paused;},
    manual(){trip?.manual();if(assist)setAssist(false);manualLook=true;},
    view(x,z,yaw,pitch){
      const stop=game.stop,walk=game.phase==='walk';
      x=T.MathUtils.clamp(x,-15.65,-12.55);
      z=T.MathUtils.clamp(z,-32,32);
      if(dark&&game.phase==='end')return returnView(x,z,yaw,pitch);
      if(walk&&assist){
        const dx=curb-x,dz=stop.z-z,k=Math.min(1,step*3.4/Math.max(.01,Math.hypot(dx,dz)));
        x+=dx*k;z+=dz*k;
      }
      distance=Math.hypot(x-curb,z-stop.z);
      if(walk&&distance<1.75){waiting=true;manualLook=false;}
      if(distance>=1.75)waiting=false;
      const finale=game.phase==='sky'||(!dark&&game.phase==='end');
      if(!walk||!manualLook){
        const framing=(!walk||waiting);
        let target=framing?Math.atan2(x-unit.position.x,z-unit.position.z):Math.atan2(x-curb,z-stop.z)-Math.min(camera.aspect*.48,.37);
        let angle=framing?(finale?1.00:.63):.17;
        if(dark&&game.phase==='ask'&&game.stage<2){
          const table=game.stage===0;
          const dx=x+(table?16.76:17.68),dz=z-stop.z;
          const k=1-T.MathUtils.smoothstep(game.time,table?3.3:5.6,table?4.7:7.2);
          target+=k*wrap(Math.atan2(dx,dz)-target);
          angle+=k*(Math.atan2(table?-.57:.15,Math.hypot(dx,dz))-angle);
        }
        if(dark&&game.phase==='switch'){
          const k=T.MathUtils.smoothstep(game.time,.36,1.5)*(1-T.MathUtils.smoothstep(game.time,2.7,4.2));
          const lamp=fx.receiver();
          target+=k*wrap(Math.atan2(x-lamp.x,z-lamp.z)-target);
          angle+=k*(Math.atan2(lamp.y-1.7,Math.hypot(x-lamp.x,z-lamp.z))-.09-angle);
        }
        if(game.phase==='light'){
          // Follow the arc down to the receiver and hold for the lights.
          const k=T.MathUtils.smoothstep(game.time,.88,2.08)*(1-T.MathUtils.smoothstep(game.time,3.32,4.40));
          const lamp=fx.receiver();
          target+=k*wrap(Math.atan2(x-lamp.x,z-lamp.z)-target);
          angle+=k*(Math.atan2(lamp.y-1.7,Math.hypot(x-lamp.x,z-lamp.z))-.08-angle);
        }
        const k=1-Math.exp(-step*(walk?3.5:4.8));
        yaw+=k*wrap(target-yaw);
        pitch+=k*(angle-pitch);
      }
      return {x,z,yaw,pitch};
    }
  };
  function drawUI(){
    const {stage,phase,stop,pattern,played,matched,mistakes,miss,lit,time}=game;
    const walking=phase==='walk',listening=phase==='listen',answer=phase==='echo',paused=state.paused;
    shell.classList.toggle('onFoot',!paused&&((walking&&!waiting)||(dark&&phase==='end'&&!trip.locked)));
    hud.classList.toggle('sky',!dark&&(phase==='sky'||phase==='end'));
    auto.hidden=waiting;
    lead.hidden=!walking;tune.hidden=!listening&&!answer;end.hidden=dark||phase!=='end';
    text(get('station'),phase==='end'?(dark?'雨港余波':'借一盏灯'):stop.name);
    lampsLit.forEach((lamp,i)=>lamp.classList.toggle('lit',dark?game.power[i]:i<lit));
    text(full,get('full').textContent);
    text(pause,paused?'继续':'暂停');
    pause.setAttribute('aria-pressed',String(paused));
    const enabled=audio.getAttribute('aria-pressed')==='true';
    chime.setAttribute('aria-pressed',String(enabled));
    text(chime,audio.textContent==='声音不可用'?'无声':enabled?'声音开':'声音关');
    if(dark){
      const choose=phase==='choice',done=phase==='end';
      const quiet=trip.part==='reply'||trip.part==='tape';
      const mask=!enabled?-1:paused?0:quiet?1:game.power.reduce((m,on,i)=>on?m|(2<<i):m,1);
      if(mask!==lastMask){
        if(enabled)sound(fixed,1,{streetMask:mask});
        lastMask=mask;
      }
      get('verdict').hidden=!choose;
      get('lastLight').hidden=!done;
      if(done){
        back.hidden=!trip.walking;
        back.disabled=paused||trip.flash>0;
        text(back,trip.label);
        get('toLights').hidden=trip.part!=='free';
        const label=trip.part==='free'?'尾声 · 两碗面':trip.locked?'雨港 · 回程':game.ending;
        back.setAttribute('aria-pressed',String(trip.auto));
        text(get('result'),label);
        text(get('station'),trip.walking||trip.locked?trip.stop.name:'雨港余波');
      }
      storyText.hidden=subtitles||paused;
      text(get('question'),['回应芬里尔','只能留一处','最后的灯'][stage]);
      choices.forEach((el,i)=>{
        el.disabled=paused||!choose;
        text(el,game.options[i]);
      });
      text(get('meters'),waiting?'已抵达':Number.isFinite(distance)?distance.toFixed(1)+' m':'雨港');
      text(get('direction'),waiting?'等芬里尔到位':assist?'跟随灯标':'走向金色灯标');
      const words=done?trip.caption():game.caption();
      line.dataset.voice=subtitles&&!paused&&words&&!words.includes('　')?'yes':'no';
      line.dataset.source=done&&trip.part==='tape'?'tape':'street';
      text(line,paused?'已暂停':!subtitles?'':!walking||time<5?words:!assist?'摇杆或 WASD 移动，也可点「自动走」':'');
      return;
    }
    let caption='',voice=false;
    if(walking){
      const ahead=camera.position.z>=stop.z;
      text(get('meters'),waiting?'信号点已到':distance.toFixed(1)+' m');
      text(get('direction'),waiting?'等芬里尔到位':assist?'跟随灯光':ahead?'走向金色灯标':'往回走几步');
      if(subtitles&&time<6){caption=stop.line;voice=true;}
      else if(!assist&&!waiting)caption=coarse?'左手摇杆移动，右手滑动环顾，也可以点「自动走」':'WASD 移动，拖动环顾，也可以点「自动走」';
      else if(waiting&&!game.ready&&subtitles){caption='慢点儿。你转个身，我得倒好几步。';voice=true;}
    }else if(phase==='light'){
      voice=!!subtitles&&lit>stage;
      caption=voice?stop.reply:lit>stage?stop.name+' · 已通电':'灯号吻合';
    }else if(phase==='sky'&&subtitles){
      caption='别找了，在我头顶。像不像我？';voice=true;
    }else if(phase==='end'&&subtitles){
      caption='好啦。回家的路，看得清了吧？';voice=true;
    }
    if(!tune.hidden){
      const showHint=mistakes>=2;
      const next=pattern[matched];
      text(get('listenHint'),listening?'记住灯号':miss?'再试这一拍':showHint?'下一拍 · '+names[next]:'轮到你了');
      caption=listening?'看亮起的图形，等灯号放完再回应':coarse?'按亮起的顺序，轻点下方图形':'按顺序点图形，或按数字键 1、2、3';
      replay.disabled=!answer||paused;
      notes.forEach((slot,i)=>{
        slot.hidden=i>=pattern.length;
        const hint=showHint&&i===matched&&answer;
        const visible=listening?i<played:i<matched||hint;
        text(slot,visible?glyphs[pattern[i]]:'·');
        slot.classList.toggle('solved',i<matched);
        slot.classList.toggle('hint',hint);
      });
      keys.forEach((el,i)=>{
        el.disabled=!answer||paused;
        el.classList.toggle('pulse',i===key&&clock-last<.55&&!miss);
        el.classList.toggle('wrong',wrong===i&&miss>0);
      });
    }
    const actor=voice&&!paused?'yes':'no';
    if(line.dataset.voice!==actor)line.dataset.voice=actor;
    text(line,paused?'已暂停':caption);
  }
  if(dark){
    hud.setAttribute('aria-label','雨港短篇 · 神明的游戏');
    storyText.onclick=()=>{subtitles=true;drawUI();};
    back.onclick=()=>{
      if(!state.paused&&game.phase==='end'){
        trip.press();manualLook=false;drawUI();
      }
    };
  }
  auto.onclick=()=>{if(!state.paused)setAssist(!assist);};
  full.onclick=()=>get('full').click();
  document.addEventListener('fullscreenchange',drawUI);
  chime.onclick=()=>audio.click();
  new MutationObserver(drawUI).observe(audio,{attributes:true,childList:true});
  pause.onclick=()=>{get('pauseBtn').click();drawUI();};
  replay.onclick=()=>{if(!state.paused){game.repeat();drawUI();}};
  function press(i){
    if(state.paused)return;
    if(dark)game.choose(i);
    else game.press(i);
    drawUI();
  }
  choices.forEach((el,i)=>el.onclick=()=>press(i));
  keys.forEach((el,i)=>{
    el.style.setProperty('--tone','#'+colors[i].toString(16));
    el.onclick=()=>press(i);
  });
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    if(/^(Digit|Numpad)[123]$/.test(e.code))press(Number(e.code.at(-1))-1);
    if(dark&&e.code==='KeyE'&&game.phase==='end'&&trip.walking)back.click();
    if(e.code==='KeyR'&&game.phase==='echo')replay.click();
    if(e.code==='KeyP')pause.click();
  });
  hud.hidden=false;shell.classList.add('episode');
  if(dark)hud.classList.add('blackout');
  document.title=dark?'神明的游戏 · 寸界':'借一盏灯 · 寸界';
  nav.escort(route);
  drawUI();
  // Capture immediately after rendering. No preserveDrawingBuffer and no
  // per-frame readback. Create a real download link for the next user tap.
  function capture(){
    if(!snapshot)return;
    snapshot=false;
    const card=document.createElement('canvas');
    card.width=canvas.width;card.height=canvas.height;
    const c=card.getContext('2d'),w=card.width,h=card.height;
    c.drawImage(canvas,0,0);
    const fade=c.createLinearGradient(0,.76*h,0,h);
    fade.addColorStop(0,'#04122200');fade.addColorStop(1,'#041222ee');
    c.fillStyle=fade;c.fillRect(0,0,w,h);
    const em=Math.min(w,h)*.054;
    c.fillStyle='#ffdf99';c.font='bold '+em+'px sans-serif';
    c.fillText('借一盏灯',.055*w,h-em*1.35);
    c.fillStyle='#b6f8ff';c.font='bold '+em*.46+'px monospace';
    c.fillText('寸界  /  FENRIR     ·     雨港',.055*w,h-em*.56);
    const a=document.createElement('a');
    a.textContent='保存星图';a.href=card.toDataURL('image/jpeg',.95);
    a.download='Fenrir-Rainport.jpg';a.id=gift.id;gift.replaceWith(a);
  }
  let refreshAt=0,previous='';
  function saveFrame(){
    if(!snapshot)return;
    try{capture();}catch{
      text(gift,'请截图保存');gift.disabled=true;
    }
  }
  return {brain,capture:saveFrame,advance(dt){
      step=dt;clock+=dt;
      if(dark&&game.phase==='end')trip.update(dt);
      else game.update(dt,dark&&assist&&distance>.25?Infinity:distance);
    },
    render(dt){
      dim(dt);fx.update(dt);paint?.();
      if(previous!==game.phase||clock>=refreshAt){
        previous=game.phase;refreshAt=clock+.05;drawUI();
      }
    }};
}
