import {strollChoices,respondStroll} from './palmStroll.js';
import {respond} from './pickupPlayer.js';
import {intimateChoices,respondIntimate} from './intimate.js';
import {pinnedChoices,respondPinned} from './pinned.js';
import {FEED_LINES,SPEAKERS} from './dialogueBank.js';
import {archiveUI} from './archiveUI.js';
import {phoneControls} from './phone.js';
import {endings,dodgeSide} from './contact.js';

function preferences(el,touch){
  const shell=el('viewportShell');
  const ids=['lookSpeed','stickSize','swapHands','autoDash'];
  const values={};
  try{Object.assign(values,JSON.parse(localStorage.getItem('fenrir.touch')||'{}'));}catch{}
  for(const id of ids){
    const input=el(id),key=input.type==='checkbox'?'checked':'value';
    if(id in values)input[key]=values[id];
    input.oninput=()=>{
      values[id]=input[key];
      try{localStorage.setItem('fenrir.touch',JSON.stringify(values));}catch{}
      apply();
    };
  }
  function apply(){
    touch.sensitivity=(Number(el('lookSpeed').value)||100)/100;
    touch.auto=el('autoDash').checked!==false;
    shell.style?.setProperty('--padSize',(Number(el('stickSize').value)||118)+'px');
    shell.classList.toggle('southpaw',!!el('swapHands').checked);
  }
  apply();
}

// Post-contact monitoring feed lines are authored in dialogueBank.js (FEED_LINES).

// Place the XM-048 optical sensor clear of the visor, shoulders and chest
// reactor, angled down the avenue so the fallen courier and wet street fill
// the view without Fenrir's own upper torso or arms blocking the lens.
export function wolfCamera(T,unit,head,aim,camera,pos=new T.Vector3(),dir=new T.Vector3(),inv=new T.Quaternion()){
  head.getWorldPosition(pos);
  const s=Math.max(.25,unit.scale?.x||1);
  dir.set(0,0,1).applyQuaternion(unit.quaternion);
  dir.y=0;
  if(dir.lengthSq()<1e-6)dir.set(0,0,1);else dir.normalize();
  const dx=aim.x-pos.x,dz=aim.z-pos.z,horiz=Math.hypot(dx,dz);
  if(horiz>.8*s){
    const ax=dx/horiz,az=dz/horiz;
    // Keep optical sightline forward of the chest when courier is underfoot,
    // blending gently toward the courier azimuth only when clear in front.
    if(ax*dir.x+az*dir.z>.35){dir.set(ax,0,az);}
  }
  inv.copy(unit.quaternion).invert();
  const local=dir.clone().applyQuaternion(inv);
  const radius=Math.hypot(local.x*7.8,local.z*5.8)*s;
  let cx=pos.x+dir.x*radius,cz=pos.z+dir.z*radius;
  cx=T.MathUtils.clamp(cx,-15.8,15.8);
  camera.position.set(cx,pos.y-.6*s,cz);
  const lookX=T.MathUtils.clamp(cx+dir.x*8.5*s,-15.8,15.8);
  const lookZ=cz+dir.z*8.5*s;
  camera.lookAt(lookX,Math.max(.4,aim.y),lookZ);
}

export function contactHUD(T,run,unit,nav,el,sound,ear,options){
  const c=run.contact,h=run.hunt,t=run.touch;
  const hud=el('escapeHUD'),tray=el('talkTray'),watch=el('watchHead'),slip=el('runSlip');
  const reply=el('runReply'),choice=el('lastChoice'),feed=el('afterFeed');
  const head=unit.getObjectByName('Head'),feet=['FootL','FootR'].map(n=>unit.getObjectByName(n));
  const forward=new T.Vector3(),pos=new T.Vector3(),aim=new T.Vector3(),origin=new T.Vector3();
  let focusID,swipe,spoken=0,tilt=0,turn=0,shown='',lastBeat=-1;
  preferences(el,t);
  const phone=phoneControls(T,run,el);
  const temperament=el('runTemper');
  if(options.temper){
    temperament.value=h.temper=options.temper.value;
    temperament.onchange=()=>{
      options.temper.value=h.temper=temperament.value;
      options.temper.onchange();
    };
    const level=el('runQuality'),original=el('quality');
    level.value=original.value;
    level.onchange=()=>{original.value=level.value;original.onchange();};
  }
  if(c.free){
    el('runTitle').textContent='自由接触';
    el('runHelp').textContent='没有倒计时。喊他的名字，挥手后靠近脚边触碰装甲。挑衅或未经允许靠得太近，会引发追猎。';
    el('runSwitch').textContent='雨港追猎';el('runSwitch').href='?story=escape';
    el('runGo').textContent='进入雨港并开启声音';
  }
  el('contactVoice').onclick=()=>{
    options.voice?.toggle(false);
    const on=el('speech').getAttribute('aria-pressed')==='true';
    el('contactVoice').textContent=on?'本机中文配音 · 开':el('speech').textContent;
  };
  function reset(){
    phone.reset();t.reset();focusID=swipe=undefined;tray.hidden=true;
    watch.classList.remove('pressed');
  }
  watch.onpointerdown=e=>{
    if(run.locked||focusID!==undefined)return;
    focusID=e.pointerId;watch.setPointerCapture(focusID);
    t.track=true;t.snap=.2;watch.classList.add('pressed');
  };
  slip.onpointerdown=e=>{
    if(run.locked||swipe)return;
    slip.setPointerCapture(e.pointerId);swipe={id:e.pointerId,x:e.clientX};
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    watch.addEventListener(type,e=>{
      if(e.pointerId!==focusID)return;
      focusID=undefined;t.track=false;watch.classList.remove('pressed');
    });
    slip.addEventListener(type,e=>{
      if(e.pointerId!==swipe?.id)return;
      const dx=e.clientX-swipe.x;swipe=undefined;
      if(type!=='pointerup')return;
      const sign=Math.abs(dx)>12?Math.sign(dx):dodgeSide(run,nav.clear);
      if(!t.dodge(sign))c.hint(t.cool?'先站稳，再闪避。':'耐力不足。',.9);
    });
  }
  for(const type of ['resize','orientationchange','pagehide'])window.addEventListener(type,reset);
  document.addEventListener('fullscreenchange',reset);
  el('runTalk').onclick=()=>{if(!run.locked)tray.hidden=!tray.hidden;};
  for(const btn of document.querySelectorAll('[data-say]')){
    btn.onclick=()=>{tray.hidden=true;c.talk(btn.dataset.say);};
  }
  el('askPickup').hidden=!c.free;
  for(const id of ['askInspect','askToe','askStroll']){
    const button=el(id);if(button)button.hidden=!c.free;
  }
  const activeChoices=()=>c.stroll?strollChoices(c.stroll):c.intimate?intimateChoices(c.intimate):pinnedChoices(c.pinned);
  const choose=id=>c.stroll?respondStroll(run,id):c.intimate?respondIntimate(run,id):respondPinned(run,id);
  const askPin=el('askPin');if(askPin)askPin.hidden=!c.free;
  const keys=['grip','look','fight'],buttons=['lastStand','lastPlea','lastSend'].map(el);
  const btn4=el('lastBreak');
  const allButtons=btn4?[...buttons,btn4]:buttons;
  allButtons.forEach((b,i)=>b.onclick=()=>{
    if(c.stroll||c.intimate||c.pinned){
      const choices=activeChoices();
      if(choices?.[i])choose(choices[i].id);
      return;
    }
    if(i<3)c.pickup?respond(run,keys[i]):c.talk(['stand','yield','radio'][i]);
  });
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||run.locked)return;
    if(c.stroll||c.intimate||c.pinned){
      const match=/^(?:Digit|Numpad)([1234])$/.exec(e.code);
      const choices=activeChoices();
      if(match&&choices?.[Number(match[1])-1]){
        e.preventDefault();choose(choices[Number(match[1])-1].id);
      }
      return;
    }
    if(c.pickup?.stage!=='hold')return;
    const match=/^(?:Digit|Numpad)([123])$/.exec(e.code);
    if(match){e.preventDefault();respond(run,keys[Number(match[1])-1]);}
  });
  let held=false,wasLocked=false;
  const archive=archiveUI(el,{
    free:c.free,
    onOpen(){wasLocked=run.locked;run.locked=true;nav.resetInput();reset();},
    onClose(){if(!wasLocked&&!c.ending&&!run.result&&el('escapeSheet')?.hidden)run.locked=false;},
    onRehearse(kind){
      if(c.ending){
        c.ending=null;shown='';lastBeat=-1;
        hud.classList.remove('offline');feed.hidden=true;
      }
      el('escapeSheet').hidden=true;
      run.locked=false;
      // Place courier in front/behind appropriately for clean immediate rehearsal
      if(kind==='tail'){
        run.player.x=unit.position.x-Math.sin(unit.rotation.y)*7;
        run.player.z=unit.position.z-Math.cos(unit.rotation.y)*7;
      }else if(kind==='car'){
        run.player.x=-6.4;run.player.z=7.4;
      }
      c.rehearse(kind,unit.position,unit.rotation.y);
    }
  });
  c.onArchiveChange=()=>archive.render();
  el('feedRetry').onclick=()=>location.reload();
  el('feedCam').onclick=()=>{c.view='street';};
  el('feedWolf').onclick=()=>{c.view='wolf';};
  el('feedWatch').onclick=()=>{
    c.view='follow';c.followStart=c.post;
  };
  function loss(){
    const [title,,note]=endings[c.ending];
    if(!shown){
      hud.classList.remove('blackout');
      shown=title;nav.resetInput();reset();
      origin.copy(unit.position);
      hud.classList.add('offline');feed.hidden=false;
      el('feedTitle').textContent=title;
      el('fullFinal').hidden=c.ending!=='signal';
      c.view={plea:'wolf',signal:'street',wall:'alley',back:'rear',power:'street'}[c.ending]??'street';
      sound(ear,.6,{ferry:'static'});
      options.voice?.stop();
    }
    const phase=c.post<1?0:c.post<3?1:c.post<5?2:3;
    if(phase!==lastBeat){
      lastBeat=phase;
      const entry=FEED_LINES[c.ending]?.[phase-1]||['dispatch',''];
      const useLast=phase===2&&c.lastWords;
      const speaker=useLast?(c.lastSpeaker||'fenrir'):entry[0];
      const line=useLast?c.lastWords:entry[1];
      const tag=SPEAKERS[speaker]?SPEAKERS[speaker]+' · ':'';
      el('feedText').textContent=phase===0?'信使 07 · 生命信号中断':
        phase===3?note+(c.signal?'  求救坐标已送达。':''):tag+line;
      if(phase===1)sound(ear,.55,{cue:'signal'});
      if(phase===1||phase===2)options.voice?.speak(line,speaker);
      if(c.ending==='power'&&phase===1)sound(ear,.42,{ferry:'radio'});
      if(phase===2&&c.signal)sound(ear,.4,{cue:'lock'});
    }
    const feedLabel=phase===0?'07   /   OFFLINE':c.view==='wolf'?'XM-048   /   光学视野':
      c.view==='follow'?'追踪镜头   /   雨港':c.view==='rear'?'CAM 07   /   车道记录':
      c.view==='alley'?'CAM 12   /   巷口':c.ending==='power'&&phase<2?'备用链路   /   搜索中':'CAM 03   /   街道监控';
    if(el('feedID').textContent!==feedLabel)el('feedID').textContent=feedLabel;
  }
  function tick(dt){
    if(c.ending){loss();phone.tick();return;}
    phone.tick();
    c.footDistance=Infinity;
    for(const b of feet){
      if(!b)continue;
      b.getWorldPosition(pos);
      c.footDistance=Math.min(c.footDistance,Math.hypot(pos.x-run.player.x,pos.z-run.player.z));
    }
    const {x,z}=run.player;
    c.corner=!nav.clear(x+2,z)||!nav.clear(x-2,z)||!nav.clear(x,z+2)||!nav.clear(x,z-2);
    const p=c.pickup,hz=c.hazard,pin=c.intimate||c.pinned,hold=p?.stage==='hold';
    hud.classList.toggle('stroll',!!c.stroll);
    const pinActive=!!strollChoices(c.stroll)||!!pin&&['round1','round2'].includes(pin.stage);
    hud.classList.toggle('carried',(!!p&&!['stoop','miss','withdraw'].includes(p.stage))||hz?.stage==='impact');
    hud.classList.toggle('pinned',!!c.pinned);
    hud.classList.toggle('intimate',!!c.intimate);
    if(pinActive){
      const choices=activeChoices();
      held=null;
      if(btn4)btn4.hidden=false;
      allButtons.forEach((b,i)=>{
        const ch=choices[i];
        if(!ch)return;
        if(b.textContent!==ch.label)b.textContent=ch.label;
        b.disabled=false;
        b.classList?.toggle('is-danger',!!ch.danger);
        b.classList?.toggle('is-gap',!!ch.highlight);
      });
    }else{
      if(btn4)btn4.hidden=true;
      allButtons.forEach(b=>{b.classList?.remove('is-danger');b.classList?.remove('is-gap');});
      if(held!==hold){
        held=hold;
        const names=hold?['稳住抓紧','锁视回应','拼命挣扎']:['起身','求饶','发求救信号'];
        buttons.forEach((b,i)=>{b.textContent=names[i];b.disabled=false;});
      }
    }
    const rescue=pinActive||hold||c.down&&!h.attack?.hit&&h.attack.remaining>.55;
    hud.classList.toggle('blackout',!!h.attack&&!h.attack.retract&&c.down&&!rescue);
    if(choice.hidden===rescue)choice.hidden=!rescue;
    if(rescue&&!tray.hidden)tray.hidden=true;
    if(!hold&&!pinActive){
      el('lastPlea').disabled=!!h.attack&&h.attack.remaining<=.8;
      el('lastStand').disabled=!!h.attack?.stood||run.energy<.22;
      el('lastSend').disabled=c.signal;
    }
    slip.classList.toggle('spent',t.cool>0||run.energy<.24&&p?.stage!=='stoop');
    if(c.sequence&&c.sequence!==spoken){
      spoken=c.sequence;
      if(c.speaker==='dispatch')sound(ear,.36,{cue:'signal'});
      else if(c.speaker==='fenrir')sound(ear,.22,{cue:'lock'});
      if(c.speaker!=='hint')options.voice?.speak(c.reply,c.speaker,c.mood);
    }
    const fallbackHint=c.stroll||c.intimate?'':pinActive?(pin.gapWindow>0?'泄压亮缝！立刻点「钻出爪缝」！':'动弹不得 · 按 1–4 应对 · 推摇杆挣扎'):
      hold?(p.loose?'松劲！现在挣脱！':'拖动环顾 · 1 抓紧　2 回应　3 挣扎'):rescue?'按住锁视回应他 · 点闪避脱身':c.touched&&c.truce?'液压泵已停机':'';
    const hasLine=c.line>0&&!!c.reply;
    const hintText=c.hintTime>0?c.hintText:fallbackHint;
    const hide=!tray.hidden||(!hasLine&&!hintText);
    if(reply.hidden!==hide)reply.hidden=hide;
    if(!reply.hidden){
      const sp=hasLine?(c.speaker||'fenrir'):'hint';
      const label=SPEAKERS[sp];
      const text=hasLine?c.reply:hintText;
      const silent=(c.stroll||c.intimate)&&hasLine?hintText:'';
      if(reply.dataset.hint!==silent)reply.dataset.hint=silent;
      const rendered=label?`${label} · ${text}`:text;
      if(reply.dataset.speaker!==sp)reply.dataset.speaker=sp;
      if(reply.textContent!==rendered)reply.textContent=rendered;
    }
  }

  function render(camera,canvas,dt){
    if(!head)return;
    const player=run.player;
    if(c.stroll||c.pickup||c.hazard||c.pinned||c.intimate)return;
    if(!c.ending){
      // motion.restore() restores these bones on the following frame.
      const attentive=c.look||c.truce||c.free&&!c.engaged||c.down;
      const delta=c.bearing+Math.PI-unit.rotation.y;
      const k=1-Math.exp(-dt*5);
      turn+=((attentive?T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-.72,.72):0)-turn)*k;
      tilt+=((attentive?Math.min(.64,Math.atan2(25,c.range)*.56):0)-tilt)*k;
      head.rotateY(turn);head.rotateX(tilt);
      if(c.fall){
        camera.position.y=Math.min(camera.position.y,1.7-1.39*c.fall);
        const marks=h.attack?.marks;
        if(marks&&!h.attack.retract){
          const toe=marks[3];
          aim.set(toe.x,Math.max(.7,toe.y),toe.z);
          const prev=camera.quaternion.clone();
          camera.lookAt(aim);
          camera.quaternion.slerp(prev,1-c.fall*(t.track?.36:.84));
        }
        if(!options.reduced){
          camera.rotation.z+=.34*c.fall+.31*Math.sin(Math.PI*c.fall);
          camera.position.x+=.19*Math.cos(run.yaw)*Math.sin(Math.PI*c.fall);
          camera.position.z-=.19*Math.sin(run.yaw)*Math.sin(Math.PI*c.fall);
        }
      }
      return;
    }
    // Cut only after telemetry is lost. Continue simulating the street.
    const recovery=c.ending==='power'?1.55:.48;
    canvas.style.opacity=String(T.MathUtils.smoothstep(c.post,recovery,recovery+.65));
    const fallen=options.fallen?.();
    if(fallen){
      fallen.visible=true;fallen.rotation.set(0,run.yaw,Math.PI/2,'YXZ');
      fallen.position.set(player.x,.28,player.z);
    }
    aim.set(player.x,.4,player.z);
    if(c.view==='wolf'){
      wolfCamera(T,unit,head,aim,camera,pos,forward);
    }else if(c.view==='rear'||c.view==='alley'){
      const rear=c.view==='rear';
      camera.position.set(T.MathUtils.clamp(player.x+(player.x>0?-6:6),-12,12),
        rear?1.5:6, T.MathUtils.clamp(player.z+(player.z>0?-8:8),-32,32));
      aim.y=rear?2.4:1;camera.lookAt(aim);
    }else if(c.view==='follow'){
      const time=c.post-c.followStart;
      const angle=unit.rotation.y+2.55+(options.reduced?0:.38*Math.sin(time*.4));
      camera.position.set(16*Math.sin(angle),6,16*Math.cos(angle)).add(unit.position);
      camera.position.x=T.MathUtils.clamp(camera.position.x,-14,14);
      camera.position.z=T.MathUtils.clamp(camera.position.z,-34,34);
      aim.copy(unit.position);aim.y+=13;camera.lookAt(aim);
    }else{
      const side=player.x>0?-1:1;
      camera.position.set(side*10.4,10,T.MathUtils.clamp(player.z+(player.z>0?-14:14),-32,32));
      aim.lerp(origin,.25);aim.y=3.5;camera.lookAt(aim);
    }
  }
  return {reset,tick,render,archive};
}
