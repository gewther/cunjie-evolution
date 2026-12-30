export function navigation({camera, controls, canvas, state, transitionToPreset}) {
  const el = id => document.getElementById(id);
  const stick = el('stick'), panel = el('panel'), shell = el('viewportShell');
  const steering=el('steering'),more=el('more');
  try{
    const value=localStorage.getItem('fenrir.steering');
    if(['classic','quick','fast'].includes(value))steering.value=value;
  }catch{}
  steering.onchange=()=>{try{localStorage.setItem('fenrir.steering',steering.value);}catch{}};
  more.onclick=()=>{
    const extras=el('extras');
    extras.hidden=!extras.hidden;
    more.textContent=extras.hidden?'更多':'收起';
    more.setAttribute('aria-expanded',String(!extras.hidden));
    shell.classList.toggle('extra-actions',!extras.hidden);
  };
  const keys = new Set();
  let driving=false, active = false, yaw = 0, pitch = 0, x = 0, z = 22;
  let tap=null,drag=null,focusBone;
  const focusPoint=camera.position.clone();
  let moveId, lookId, lastX, lastY, side = 0, forward = 0, timeout;
  function tip(text) {
    clearTimeout(timeout);
    el('tip').textContent = text;
    timeout = setTimeout(() => el('tip').textContent = '', 3700);
  }
  function menu(open) {
    panel.hidden = !open;
    el('views').setAttribute('aria-expanded', String(open));
  }
  el('views').onclick = () => menu(panel.hidden);
  document.addEventListener('pointerdown', e => {
    if (!el('tools').contains(e.target)) menu(false);
  });
  function fullscreen() {
    const on = !!document.fullscreenElement || shell.classList.contains('immersive');
    el('full').textContent = on ? '退出' : '全屏';
    shell.classList.toggle('expanded', on);
    reset();
  }
  document.addEventListener('fullscreenchange', fullscreen);
  el('full').onclick = async () => {
    menu(false);
    if (document.fullscreenElement) return document.exitFullscreen();
    if (shell.classList.contains('immersive')) shell.classList.remove('immersive');
    else {
      try { await shell.requestFullscreen(); }
      catch {
        shell.classList.add('immersive');
        tip('浏览器限制全屏，已切换至沉浸布局');
      }
    }
    fullscreen();
  };
  let following=false,route=null;
  const actor=state.hero,view=el('viewPerson');
  let third=true;
  const thirdPerson=()=>!!(actor?.loaded&&third&&active&&!route);
  function syncView(){
    shell.classList.toggle('hasActor',!!actor?.loaded);
    view.textContent=thirdPerson()?'第一人称':'第三人称';
    camera.fov=thirdPerson()?84:72;
    camera.updateProjectionMatrix();
  }
  function switchView(){
    if(!active||!actor?.loaded||route)return;
    reset();third=!third;syncView();
    pitch=third?Math.min(pitch,.45):pitch;
    if(following)focus();
    tip(third?'格维 · 第三人称 · 主角免伤':'第一人称 · 主角免伤');
  }
  view.onclick=switchView;
  function focus() {
    const dx=x-state.unit.position.x, dz=z-state.unit.position.z;
    yaw = Math.atan2(dx,dz);
    pitch = thirdPerson()?Math.min(.68,Math.atan2((state.height||30)*.32-1.3,Math.hypot(dx,dz)+3.65)):
      Math.min(1.48, Math.atan2((state.height||30)*.52-1.7, Math.hypot(dx,dz)));
  }
  el('focusUnit').onclick = () => { focus(); menu(false); };
  function mode(on) {
    reset();
    menu(false);
    if(on) drive(false);
    if(on && !state.plaza && (Math.abs(x)>16||Math.abs(z)>34)){x=0;z=22;}
    following=false;
    active = on;
    controls.enabled = !on;
    shell.classList.toggle('walking',on);
    el('walk').textContent = on ? '全景' : actor?'主角':'行人';
    if (!on) return;
    state.camLerp.active = false;
    state.shakeOffset.set(0,0,0);
    syncView();
    focus();
    document.querySelectorAll('.cam-btn').forEach(b => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed','false');
    });
    const help=matchMedia('(pointer: coarse)').matches?'左手移动，右手环顾':'WASD 移动 · Shift 跑 · V 换视角';
    tip(actor?.loaded?'格维 · 主角免伤 · '+help:
      '1.7 米视高 · '+(matchMedia('(pointer: coarse)').matches?'左手移动，右手环顾':'WASD 移动，拖动环顾'));
  }
  el('walk').onclick = () => active ? transitionToPreset('wide') : mode(true);
  el('curb').onclick=()=>{
    if(state.plaza)return;
    x=-13.9;z=14;
    mode(true);
    yaw=-Math.PI/2;pitch=.10;
    tip('斑马线 · 等对面的小绿灯亮起再走');
  };
  const sprint=el('sprint');
  let running=false;
  function setRun(on){
    running=on;
    sprint.setAttribute('aria-pressed',String(on));
    sprint.textContent=on?'步行':'奔跑';
  }
  sprint.onclick=()=>{
    if(!driving)drive(true);
    setRun(!running);
    tip(running?'向前推杆奔跑 · 急转自动减速':'恢复步行');
  };
  function drive(on){
    if(!on)setRun(false);
    reset();
    menu(false);
    driving=on;
    shell.classList.toggle('driving',on);
    el('drive').setAttribute('aria-pressed',String(on));
    if(on){
      transitionToPreset('wide');
      if(shell.classList.contains('farEcho'))tip(matchMedia('(pointer: coarse)').matches?'光带飞行时再点同一招，接出回响':'Z / X 后接 C · 光带飞行时再按同键触发回响');
      else if(shell.classList.contains('combat'))tip(matchMedia('(pointer: coarse)').matches?'弧光、飞星后接共鸣 · 按键亮边时接招加分':'Z / X 后接 C · 亮边时接招加分 · K 退出');
      else tip(matchMedia('(pointer: coarse)').matches?'推杆时点跃步可侧跳，松杆后点跃步原地跳':'WASD 移动 · Shift 跑 · J 跃步 · 空格踩踏 · G 横碾 · B 后拖');
    }
  }
  el('drive').onclick=()=>drive(!driving);
  function stop() {
    moveId = undefined;
    side = forward = 0;
    stick.firstElementChild.style.transform = '';
  }
  function reset() { tap=drag=null;route?.touch?.reset();stop(); lookId = undefined; keys.clear(); }
  for (const name of ['blur','resize','orientationchange','pagehide']) window.addEventListener(name,reset);
  document.addEventListener('visibilitychange',reset);
  window.addEventListener('keydown', e => {
    if(route?.locked||el('photoReview')?.open)return;
    if(e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey) switchView();
    if (!route && e.code === 'Escape') {
      menu(false);
      shell.classList.remove('immersive');
      fullscreen();
    }
    if ((active || driving) && !e.metaKey && !e.ctrlKey) keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  function steer(e) {
    if (e.pointerId !== moveId) return;
    const r = stick.getBoundingClientRect(), radius = r.width * .32;
    const dx = e.clientX-r.left-r.width/2, dy = e.clientY-r.top-r.height/2;
    const scale = Math.max(radius, Math.hypot(dx,dy));
    side = dx/scale;
    forward = -dy/scale;
    stick.firstElementChild.style.transform = 'translate('+side*radius+'px,'+(-forward*radius)+'px)';
  }
  stick.onpointerdown = e => {
    if (route?.locked || (!active && !driving) || moveId !== undefined) return;
    moveId = e.pointerId;
    stick.setPointerCapture(moveId);
    steer(e);
  };
  stick.onpointermove = steer;
  canvas.addEventListener('pointerdown', e => {
    if (route?.locked || !active || lookId !== undefined || e.button !== 0) return;
    lookId = e.pointerId;
    canvas.setPointerCapture(lookId);
    lastX = e.clientX; lastY = e.clientY;
    if(route?.touch)drag={x:lastX,y:lastY,t:e.timeStamp};
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    if(route?.locked)return;
    route?.manual();
    following=false;
    if(state.under&&!state.under.fatal){
      const view=state.under;
      view.lookX=Math.max(-1.31,Math.min(1.31,(view.lookX||0)-(e.clientX-lastX)*.006));
      view.lookY=Math.max(-1.4,Math.min(.55,(view.lookY||0)-(e.clientY-lastY)*.006));
      lastX=e.clientX;lastY=e.clientY;
      return;
    }
    if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>10)drag=null;
    const gain=.006*(route?.touch?.sensitivity??1);
    yaw -= (e.clientX-lastX)*gain;
    pitch = Math.min(1.54, Math.max(-1.45,pitch-(e.clientY-lastY)*gain));
    lastX = e.clientX; lastY = e.clientY;
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    stick.addEventListener(event,e => { if (e.pointerId === moveId) stop(); });
    canvas.addEventListener(event,e => { if(e.pointerId!==lookId)return;
      lookId=undefined;
      if(event==='pointerup'&&drag&&!route.locked&&e.timeStamp-drag.t<260){
        if(tap&&drag.t-tap.t<330&&Math.hypot(tap.x-drag.x,tap.y-drag.y)<52){
          route.touch.snap=.34;tap=null;
        }else tap=drag;
      }
      drag=null; });
  }
  function clear(a,b) {
    if(state.plaza)return Math.abs(a)<39&&Math.abs(b)<49;
    if (Math.abs(a)>16 || Math.abs(b)>34) return false;
    if(state.cars?.some(c=>Math.abs(c.x-a)<1.2&&Math.abs(c.z-b)<2.55))return false;
    if (!state.showScale) return true;
    if (Math.abs(a+9.4)<1.3 && Math.abs(b-7.4)<2.6 ||
        Math.abs(a-9.4)<1.3 && Math.abs(b-24)<2.6) return false;
    return Math.abs(Math.abs(a)-11.7)>.45 || ![-22,-3,21].some(v=>Math.abs(b-v)<.45);
  }
  // Pull in the boom near walls or cars. Keep it above the sampled road
  // while tilting up, so the courier stays in the lower half of the frame.
  function placeCamera(){
    const floor=state.surface?.(x,z)||0;
    if(thirdPerson()){
      const angle=Math.max(-.86,Math.min(1.45,pitch));
      const lift=angle-(camera.aspect>1.4?.19:.232);
      const back=3.65*Math.cos(Math.min(1.2,lift)),side=.27;
      const dx=back*Math.sin(yaw)+side*Math.cos(yaw);
      const dz=back*Math.cos(yaw)-side*Math.sin(yaw);
      let fraction=1;
      for(let i=1;i<=16;i++){
        const a=i/16,xx=x+a*dx,zz=z+a*dz;
        if(state.plaza?Math.abs(xx)>41||Math.abs(zz)>51:
          Math.abs(xx)>16.55||Math.abs(zz)>38||!clear(xx,Math.max(-34,Math.min(34,zz)))){
          fraction=(i-1)/16;break;
        }
      }
      const cx=x+dx*fraction,cz=z+dz*fraction;
      const h=Math.max((state.surface?.(cx,cz)||0)+.38,floor+1.04-3.65*fraction*Math.sin(lift));
      camera.position.set(cx,h,cz);
      camera.rotation.set(angle,yaw,0,'YXZ');
      actor.root.visible=fraction>=.24;
    }else{
      camera.position.set(x,(route?.eye??1.7)+floor,z);
      camera.rotation.set(pitch,yaw,route?.roll??0,'YXZ');
      if(actor)actor.root.visible=false;
    }
    camera.getWorldDirection(controls.target).multiplyScalar(6).add(camera.position);
  }
  function settle(dt,feet,points,shape){
    if(!actor)return;
    if(!state.under&&!route?.hunt?.attack)actor.protect(dt,feet,points,shape,clear);
    const displaced=x!==actor.position.x||z!==actor.position.z;
    x=actor.position.x;z=actor.position.z;
    actor.animate(dt,state.unit.position,active&&!thirdPerson());
    if(!active)actor.root.visible=true;
    else if(displaced)placeCamera();
  }
  function update(dt,responding=false) {
    if (!active) return false;
    const u = side + keys.has('KeyD') - keys.has('KeyA');
    const v = forward + keys.has('KeyW') - keys.has('KeyS');
    if(state.under||state.escape&&state.paused||route?.locked||(actor&&state.paused))dt=0;
    if(dt&&(u||v)){
      route?.manual();
      if(route?.contact?.intimate)route.intimateMove?.(u,v,dt);
      if(route?.contact?.pinned)route.pinnedStruggle?.(u,v,dt);
    }
    const touch=route?.touch;
    const run=keys.has('ShiftLeft')||keys.has('ShiftRight')||!!(touch?.auto&&Math.hypot(side,forward)>.91);
    const held=route?.contact?.pickup?.stage==='hold';
    if(held&&touch&&dt&&(touch.track||touch.snap>0)){
      const p=route.contact.pickup,k=1-Math.exp(-dt*12);
      yaw+=(p.heading+(p.side==='L'?.095:-.095)-yaw)*k;
      pitch+=(.66-pitch)*k;
      touch.snap=Math.max(0,touch.snap-dt);
    }else if(touch&&dt&&(touch.track||touch.snap>0)){
      touch.tilt?.reset();
      focusBone??=state.unit.getObjectByName('Head')??state.unit;
      const pt=focusBone.getWorldPosition(focusPoint);
      const dx=x-pt.x,dz=z-pt.z;
      const turn=Math.atan2(dx,dz)-yaw;
      const mix=1-Math.exp(-dt*(touch.snap>0?19:10));
      yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*mix;
      pitch+=(Math.min(1.52,Math.atan2(pt.y-1.7,Math.hypot(dx,dz)))-pitch)*mix;
      touch.snap=Math.max(0,touch.snap-dt);
    }else if(touch?.tilt&&dt&&!route.contact?.ending){
      const motion=touch.tilt.consume(dt);
      yaw+=motion.yaw*touch.sensitivity;
      pitch=Math.min(1.54,Math.max(-1.45,pitch+motion.pitch*touch.sensitivity));
    }
    const pace=route?.pace?route.pace(dt,run,Math.hypot(u,v)>.1):actor?(run?4.5:moveId===undefined?2.18:3.65):3.4;
    const step = dt*pace/Math.max(1,Math.hypot(u,v));
    const dodge=touch?.step(dt)??0;
    const dx=(step*u+dodge)*Math.cos(yaw)-step*v*Math.sin(yaw);
    const dz=-step*v*Math.cos(yaw)-(step*u+dodge)*Math.sin(yaw);
    // Substep a swipe so a slow mobile frame cannot skip thin obstacles.
    const slices=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.18));
    for(let i=0;i<slices;i++){
      if(clear(x+dx/slices,z))x+=dx/slices;
      if(clear(x,z+dz/slices))z+=dz/slices;
    }
    if(route){
      const guided=route.view(x,z,yaw,pitch);
      x=guided.x;z=guided.z;yaw=guided.yaw;pitch=guided.pitch;
    }
    if(!responding)following=false;
    if(following)focus();
    if(actor)actor.position.set(x,state.surface?.(x,z)||0,z);
    placeCamera();
    return true;
  }
  el('photoReview').addEventListener('close',reset);
  return {update,settle,clear,resetInput:reset,
    stage(view){
      third=false;mode(true);
      x=view.point.x;z=view.point.z;yaw=view.yaw;pitch=.94;
      clearTimeout(timeout);el('tip').textContent='';
      update(0);
    },
    release(){reset();focus();placeCamera();},
    pilot:drive,get driving(){return driving;},resetActor(){
    x=0;z=22;actor?.reset();
  },startActor(){mode(true);update(0);},ready(){
    if(active){syncView();focus();}else shell.classList.toggle('hasActor',true);
  },get thirdPerson(){return thirdPerson();},escort(guide){
    route=guide;mode(true);
    x=guide.start.x;z=guide.start.z;yaw=guide.startYaw??-.11;pitch=guide.startPitch??.055;
    clearTimeout(timeout);el('tip').textContent='';
    update(0);
  },follow(){following=true;focus();clearTimeout(timeout);el('tip').textContent='';},stopRun:()=>setRun(false), get pedestrian(){return active;}, get input(){
    const axis=v=>Math.max(-1,Math.min(1,v));
    return driving ? {run:running||keys.has('ShiftLeft')||keys.has('ShiftRight'),steering:steering.value,turn:axis(keys.has('KeyA')-keys.has('KeyD')-side), forward:axis(forward+keys.has('KeyW')-keys.has('KeyS'))} : {turn:0,forward:0};
  }, leave(){ if (active) mode(false); else menu(false); }};
}
