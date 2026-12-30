import {beginStroll,advanceStroll,respondStroll} from './palmStroll.js';
import {beginPickup,holdTime} from './pickupPlayer.js';
import {beginHazard} from './fatalities.js';
import {tryIntimateMove,beginIntimate,advanceIntimate,respondIntimate} from './intimate.js';
import {beginPinned,tryPinnedStruggle} from './pinned.js';
import {contact,mobileControls} from './contact.js';
import {contactHUD} from './contactHUD.js';
import {shadowField} from './immersion.js';
import {pursuit} from './pursuit.js';
import {steer} from './hunt.js';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function escapeRun(side=1){
  const stops=[{x:13.6*side,z:15},{x:-13.6*side,z:-6},{x:13.6*side,z:-28}];
  const player={x:-12*side,z:31},last={x:0,z:0};
  const patrol=[{x:2,z:19},{x:-4,z:2},{x:4,z:-22},{x:-3,z:4}];
  let waypoint=0,search=0,spent=false,seen=0,investigated=false;
  const hunt=pursuit(player);
  const run={hunt,
    start:{...player},player,stops,index:0,time:90,energy:1,sprint:false,visible:false,
    cover:false,danger:0,result:'',locked:true,manual(){},
    get threatened(){return seen>0;},
    get goal(){return stops[Math.min(2,this.index)];},
    view(x,z,yaw,pitch){
      const s=this.contact?.stroll;
      if(this.contact?.landing){
        ({x,z}=this.contact.landing);this.contact.landing=null;
      }
      if(s){
        if(!s.oriented){
          s.oriented=true;
          const turn=s.walkYaw+(s.side==='L'?.48:-.48)-yaw;
          s.turn=Math.atan2(Math.sin(turn),Math.cos(turn));s.tilt=.14-pitch;s.blend=0;
        }
        if(s.blend<1){
          const u=s.stage==='lift'?s.time/s.duration:1;
          const blend=u*u*(3-2*u);
          yaw+=s.turn*(blend-s.blend);pitch+=s.tilt*(blend-s.blend);s.blend=blend;
        }
        pitch=clamp(pitch,-1.45,1.35);
        if(s.landing)({x,z}=s.landing);
      }
      const p=this.contact?.pickup;
      if(p?.stage==='hold'){
        const base=p.heading+(p.side==='L'?.095:-.095);
        if(!p.oriented){p.oriented=true;yaw=base;pitch=.34;}
        yaw=base+clamp(yaw-base,-1.34,1.34);pitch=clamp(pitch,-1.43,1.21);
      }
      player.x=x;player.z=z;this.yaw=yaw;this.pitch=pitch;
      return {x,z,yaw,pitch};
    },
    pace(dt,key,moving){
      const p=this.contact?.pickup,hz=this.contact?.hazard,pin=this.contact?.pinned;
      if(this.contact?.stroll){this.running=this.moving=false;return 0;}
      this.running=moving&&(key||this.sprint)&&!spent;this.moving=moving;
      if(this.contact?.ending||this.contact?.intimate||pin||hz?.stage==='impact'||p&&!['stoop','miss','withdraw'].includes(p.stage))return 0;
      const fast=(key||this.sprint)&&moving&&!spent;
      this.energy=clamp(this.energy+dt*(fast?-.23:.118),0,1);
      if(!this.energy)spent=true;
      if(this.energy>=.25)spent=false;
      if(this.contact?.stand)return 6.4;
      const slow=hunt.inside&&hunt.attack.remaining<1.05;
      return (fast?6.4:3.25)*(slow?.28:hunt.stagger?.57:1);
    },
    intimateMove(u,v,dt){tryIntimateMove(this,u,v,dt);},
    pinnedStruggle(u,v,dt){tryPinnedStruggle(this,u,v,dt);},
    sense(dt,pos,yaw){
      if(this.locked||!dt)return;
      const c=this.contact;
      c?.tick(dt,pos,yaw);
      if(c?.ending||c?.stroll||c?.pickup||c?.hazard||c?.pinned||c?.intimate)return;
      hunt.advance(dt);
      if(hunt.caught){this.result='caught';this.locked=true;return;}
      if(!c?.free)this.time=Math.max(0,this.time-dt);
      this.cover=!c?.free&&stops.some(s=>Math.abs(player.x-s.x)<2.1&&Math.abs(player.z-s.z)<3);
      if(!c?.free&&range(player,this.goal)<2.05)this.index++;
      const d=range(pos,player);
      const front=((player.x-pos.x)*Math.sin(yaw)+(player.z-pos.z)*Math.cos(yaw))/Math.max(.01,d);
      this.visible=!this.cover&&((d<32&&(front>.28||d<10))||!!c?.summon);
      if(c?.free&&!c.engaged)this.visible=false;
      if(this.visible){
        if(!search)investigated=false;
        Object.assign(last,player);search=3.8;
      }
      else search=Math.max(0,search-dt);
      const close=this.visible&&d<8.6&&front>.45;
      seen=close?seen+dt:0;
      const fear=this.cover?0:clamp(1-d/29+(this.visible?.22:0),0,1);
      this.danger+=(fear-this.danger)*(1-Math.exp(-dt*3));
      this.result=this.index===3?'safe':!this.time?'late':'';
      if(this.result)this.locked=true;
    },
    decide(pos,yaw,scale,stride,braking){
      if(this.locked)return {forward:0,turn:0};
      const c=this.contact;
      if(c?.stroll||c?.pickup||c?.hazard||c?.pinned||c?.intimate)return {forward:0,turn:0};
      if(c?.ending)return {forward:c.post>2.3?1:0,turn:c.post>1&&c.post<2.3?.72:0};
      if(c?.gesture&&!braking){
        const act=c.gesture;c.gesture=null;
        return {forward:0,turn:0,side:0,gesture:{act,duration:1.35}};
      }
      if(c?.truce||c?.free&&!c.engaged)return {forward:0,turn:0};
      if(c?.intimateGaze)return {forward:0,turn:0};
      const approaching=c?.requestStroll||c?.requestInspect||c?.requestToe;
      if(this.visible&&!braking&&!approaching){
        const attack=hunt.plan(pos,yaw,scale,c?.free?null:this.goal);
        if(attack)return {forward:0,turn:0,attack};
      }
      if(!search&&range(pos,patrol[waypoint])<5)waypoint=(waypoint+1)%patrol.length;
      const dest=search?last:patrol[waypoint];
      const dx=clamp(dest.x,-8,8)-pos.x,dz=dest.z-pos.z;
      const diff=Math.atan2(dx,dz)-yaw;
      const angle=Math.atan2(Math.sin(diff),Math.cos(diff));
      if(!approaching&&this.visible&&Math.hypot(dx,dz)<10.8*scale&&Math.abs(angle)<.85)
        return {forward:0,turn:0};
      // One curious glance at the last known position per pursuit.
      if(search>1.4&&search<3.35&&!investigated&&!braking&&Math.hypot(dx,dz)<6){
        investigated=true;
        return {forward:0,turn:0,side:angle<0?0:1,gesture:{act:'listen',duration:1.35}};
      }
      if(Math.abs(angle)<.55&&Math.hypot(dx,dz)<(search?5:2))return {forward:0,turn:0};
      return steer(angle,braking,1,!!(this.visible&&range(player,pos)>(hunt.temper==='bold'?10.8:13)));
    }
  };
  return run;
}

// Keep rendering and input separate from the deterministic route simulation.
export function escapeGame(T,scene,env,unit,nav,sound,audio,options={}){
  const side=Math.random()<.5?1:-1,run=escapeRun(side);
  const c=contact(run,!!options.free);
  run.touch=mobileControls(run);
  if(c.free){
    Object.assign(run.start,{x:0,z:9});Object.assign(run.player,run.start);
    run.startPitch=.73;
  }
  const el=id=>document.getElementById(id),hud=el('escapeHUD'),sheet=el('escapeSheet');
  const go=el('runGo'),dash=el('runDash'),status=el('runStatus'),aim=el('runAim');
  const ear={gain:1,delay:0,pan:0,cutoff:4800};
  const shadow=shadowField(T,scene);
  let pointer,beat=0,stage=-1,started=false,risk,fuel,angle;
  const release=()=>{pointer=undefined;run.sprint=false;dash.classList.remove('pressed');};
  dash.onpointerdown=e=>{
    if(pointer!==undefined||run.locked)return;
    pointer=e.pointerId;dash.setPointerCapture(pointer);run.sprint=true;dash.classList.add('pressed');
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])dash.addEventListener(type,e=>{if(e.pointerId===pointer)release();});
  const restart=()=>location.reload();
  let ui;
  function pause(){
    if(!started||run.result||c.ending)return;
    options.voice?.pause(true);nav.resetInput();release();ui?.reset();run.locked=true;sheet.hidden=false;
    el('runTitle').textContent='已暂停';go.textContent='继续';
  }
  el('runPause').onclick=pause;
  go.onclick=()=>{
    if(run.result)return restart();
    if(!started&&audio.getAttribute('aria-pressed')!=='true')audio.click();
    options.voice?.pause(false);ui?.reset();nav.resetInput();started=true;run.locked=false;sheet.hidden=true;
    go.blur?.();
  };
  window.addEventListener('blur',pause);
  for(const type of ['orientationchange','resize','pagehide'])window.addEventListener(type,release);
  document.addEventListener('fullscreenchange',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('keydown',e=>{
    if(c.ending||e.repeat||e.target.matches?.('button,a'))return;
    if(e.code==='Escape'||e.code==='Space'){e.preventDefault();run.locked?go.click():pause();}
  });
  run.startYaw=c.free?0:-side*.94;
  ui=contactHUD(T,run,unit,nav,el,sound,ear,options);
  nav.escort(run);
  const box=new T.BoxGeometry(),metal=new T.MeshStandardMaterial({color:0x263d48,roughness:.67});
  const lamps=(c.free?[]:run.stops).map((s,i)=>{
    env.circuit(i,.035);
    const light=new T.MeshBasicMaterial({color:0x537381});
    function block(x,y,z,w,h,d,mat){
      const part=new T.Mesh(box,mat);
      part.scale.set(w,h,d);part.position.set(s.x+x,y,s.z+z);scene.add(part);
    }
    // Open-sided emergency awning. The luminous boundary is the safe footprint.
    block(0,3.62,0,4.2,.28,6,metal);
    for(const z of [-2.94,2.94]){
      block(0,3.46,z,4.2,.1,.09,light);
      block(0,.06,z,4.2,.04,.1,light);
      block(Math.sign(s.x)*2,1.76,z,.16,3.5,.16,metal);
    }
    block(-Math.sign(s.x)*2.07,3.46,0,.09,.12,6,light);
    block(-Math.sign(s.x)*2.07,.06,0,.1,.04,6,light);
    const ring=new T.Mesh(new T.TorusGeometry(.72,.065,6,28),light);
    ring.position.set(s.x,1.6,s.z);scene.add(ring);
    const halo=new T.Mesh(new T.RingGeometry(1.96,2.04,40),light);
    halo.rotation.x=-Math.PI/2;halo.position.set(s.x,.075,s.z);scene.add(halo);
    return {ring,halo,light};
  });
  function tick(dt){
    if(run.result||run.locked)return;
    run.sense(dt,unit.position,unit.rotation.y);
    ui.tick(dt);
    if(c.ending){if(pointer!==undefined)release();return;}
    if(c.stroll){
      const s=c.stroll;
      aim.textContent='23 米掌心巡街 · '+(s.stage==='stroll'?(s.beat+1)+'/3':{lift:'升空',verdict:'悬停',putdown:'着陆'}[s.stage]);
      status.textContent=s.walkDist.toFixed(1)+' m · '+(s.duration-s.time).toFixed(1)+' s';
      return;
    }
    if(c.intimate){
      const s=c.intimate;
      const stage={approach:'靠近',round1:'第一轮',round2:'决断',resolve:'回应',crush:'加压'};
      aim.textContent=(s.mode==='inspect'?'贴面审视':'脚尖抵胸')+' · '+stage[s.stage];
      status.textContent=(s.gapWindow||Math.max(0,s.duration-s.time)).toFixed(1)+' s';
      return;
    }
    if(c.pinned){
      const pin=c.pinned;
      const round=pin.stage==='round1'?'足下压制 · 第一轮':pin.stage==='round2'?'足下压制 · 决断':
        pin.stage==='crush'?'液压压实':'脱离爪缝';
      aim.textContent=pin.gapWindow>0?'泄压亮缝 · 钻出！':round;
      status.textContent=pin.gapWindow>0?pin.gapWindow.toFixed(1)+' s':Math.max(0,pin.duration-pin.time).toFixed(1)+' s';
      el('runFuel').value=run.energy;fuel=undefined;
      return;
    }
    if(c.hazard){
      const hz=c.hazard;
      const names={tail:'尾刃横扫',kick:'足尖抛掷',car:'街车倾覆',reactor:'炉芯过载',drag:'湿街拖行',betray:'失约回头'};
      aim.textContent=hz.stage==='windup'?(names[hz.kind]+' · 闪避'):names[hz.kind];
      status.textContent=hz.stage==='windup'?Math.max(0,hz.windup-hz.time).toFixed(1)+' s':'信使 07';
      el('runFuel').value=run.energy;fuel=undefined;
      return;
    }
    if(c.pickup){
      const p=c.pickup,hold=p.stage==='hold';
      const metric=p.temper==='bold'?'压力 '+Math.round(p.pressure*100)+'%':p.temper==='wry'?'平衡 '+Math.round(p.balance*100)+'%':'回应 '+p.gazes+' / 2';
      aim.textContent=hold?'23 m　'+metric:p.stage==='stoop'?'掌影 · 闪避':'信使 07';
      status.textContent=hold?(p.loose?'松劲 · 现在挣扎！':(holdTime[p.temper]-p.time).toFixed(1)+' s'):
        p.stage==='stoop'?p.remaining.toFixed(1)+' s':'';
      el('runFuel').value=run.energy;fuel=undefined;
      return;
    }
    if(stage!==run.index){
      if(stage>=0){env.circuit(stage,1);sound(ear,1,{cue:'lock'});}
      stage=run.index;
      lamps.forEach(({light,ring,halo},i)=>{
        light.color.setHex(i===stage?0x49fff1:i<stage?0x8bc789:0x53697a);
        ring.visible=halo.visible=i===stage;
      });
    }
    if(run.result){
      nav.resetInput();release();ui.reset();

      sheet.hidden=false;el('runTitle').textContent=run.result==='safe'?'撤离成功':run.result==='caught'?'未能脱离落点':'撤离窗口关闭';
      el('runHelp').textContent='已点亮 '+Math.min(stage,2)+' / 2 座信号站 · 用时 '+(90-run.time).toFixed(1)+' 秒';
      go.textContent='再来一局';sound(ear,1,{cue:'signal'});return;
    }
    const h=run.hunt;
    hud.classList.toggle('inShadow',h.inside);
    if(h.nearMiss&&!h.attack?.rewarded&&h.attack){
      run.energy=Math.min(1,run.energy+.22);
      h.attack.rewarded=true;
    }
    const bpm=Math.round(78+run.danger*73+(run.sprint?7:0));
    beat-=dt;if(beat<=0){beat=60/bpm;sound(ear,h.inside?1.45:1,{cue:'heart'});}
    const a=Math.atan2(run.goal.x-run.player.x,run.player.z-run.goal.z)+run.yaw;
    if(!c.free)lamps[stage].ring.rotation.y=run.yaw;
    const dist=Math.ceil(range(run.player,run.goal));
    const label=c.free?'芬里尔　'+Math.round(c.range)+' m':Math.ceil(run.time)+' s　'+(stage===2?'撤离口':'信号站 0'+(stage+1))+' · '+dist+' m';
    if(aim.textContent!==label)aim.textContent=label;
    const heading=(c.free?run.yaw-c.bearing:a).toFixed(3);
    if(angle!==heading){
      angle=heading;el('runArrow').style.transform='rotate('+angle+'rad)';
    }
    const attack=h.attack;
    const feint=attack?.temper==='wry'&&attack.time>=1.6&&attack.time<attack.style.resume;
    const warning=h.nearMiss?'极限闪避 · 耐力恢复':h.stagger?'冲击失衡':
      attack&&!attack.hit&&!attack.retract?(feint?'悬停 · 小心变向':attack.remaining<=.8?(h.inside?'锁定 · 快冲刺':'落点锁定'):h.inside?'冲出阴影':'避开落点')+' '+attack.remaining.toFixed(1)+' s':'';
    const line=(warning||(c.truce?'放行 '+Math.ceil(c.truce)+' s':c.free&&!c.engaged?'自由接触':run.cover?'屋檐隐蔽':run.threatened?'快离开脚下':run.visible?'已被发现':'未暴露'))+'　'+bpm+' BPM';
    if(status.textContent!==line)status.textContent=line;
    const energy=Math.round(run.energy*100);
    if(fuel!==energy){fuel=energy;el('runFuel').value=fuel/100;}
    const danger=Math.max(run.danger*.76,(1-run.energy)*.52).toFixed(2);
    if(risk!==danger){risk=danger;hud.style.setProperty('--risk',risk);}
  }
  function snapshot(name){
    const stages={palm_eye:['hold',0],drop_fall:['drop',.85],jaw_devour:['devour',2.84],
      palm_crush:['crush',2.6*(.5-Math.sin(Math.asin(1-2*(.88-.55)/.45)/3))]};
    const hazards={
      tail_sweep:{kind:'tail',time:1.38,px:2.4,pz:-18.5},
      kick_launch:{kind:'kick',time:.92,px:0,pz:-3.2},
      car_crush:{kind:'car',time:.76,px:-4.8,pz:8.4,carPos:{x:-9.4,z:5.6}},
      reactor_burn:{kind:'reactor',time:1.28,px:0,pz:2},
      asphalt_drag:{kind:'drag',time:1.1,px:1.2,pz:-2.5},
      betray_turn:{kind:'betray',time:.95,px:0,pz:3.5}
    };
    const closeups={
      inspect_reach:['inspect','calm','touch_snout'],
      inspect_heat:['inspect','bold','hold_breath'],
      toe_press:['toe','calm','admit'],
      toe_gap:['toe','wry','grovel']
    };
    const pins={
      pin_push:{stage:'round1',temper:'calm',height:.68,armPose:'push',time:1.2},
      pin_break:{stage:'round2',temper:'wry',height:.56,armPose:'break',time:1.1,broke:true},
      pin_gap:{stage:'round2',temper:'wry',height:1.08,armPose:'brace',time:.4,gapWindow:1.2},
      pin_crush:{stage:'crush',temper:'calm',height:.36,armPose:'push',time:1.25}
    };
    if(!Object.hasOwn(stages,name)&&!Object.hasOwn(hazards,name)&&!Object.hasOwn(pins,name)&&!Object.hasOwn(closeups,name)&&!['stroll_skyline','stroll_lookdown','stroll_perch','boots_radio','down_brace'].includes(name))return false;
    run.locked=true;run.snapshot=name;run.energy=1;
    hud.classList.add('snapshot');sheet.hidden=true;
    Object.assign(run.player,{x:0,z:-1});
    Object.assign(run.hunt,{attack:null,inside:false,stagger:0,roof:Infinity,caught:false});
    Object.assign(c,{stroll:null,pickup:null,hazard:null,pinned:null,intimate:null,ending:null,fall:0,down:false,actionTime:0});
    if(name.startsWith('stroll_')){
      const preview={...run,locked:false,hunt:{...run.hunt,temper:'calm'},contact:{...c,storage:null}};
      const s=beginStroll(preview,{x:0,z:-14},0);
      advanceStroll(preview,2);
      if(name==='stroll_perch'){
        for(let i=0;i<3;i++){respondStroll(preview,'lean_in');advanceStroll(preview,s.duration);}
        advanceStroll(preview,2);
      }else{
        if(name==='stroll_lookdown')respondStroll(preview,'watch_street');
        advanceStroll(preview,1.45);
      }
      c.stroll=s;
    }else if(stages[name]){
      const [stage,time]=stages[name];
      const p=beginPickup(run,unit.position,0);
      Object.assign(p,{stage,time,temper:'calm'});
    }else if(hazards[name]){
      const hSpec=hazards[name];
      Object.assign(run.player,{x:hSpec.px,z:hSpec.pz});
      const hz=beginHazard(run,hSpec.kind,{x:0,z:-10},0,{instant:true,rehearsal:true,carPos:hSpec.carPos});
      hz.time=hSpec.time;
    }else if(closeups[name]){
      const [mode,temper,choice]=closeups[name];
      const preview={...run,locked:false,hunt:{...run.hunt,temper},contact:{...c,storage:null}};
      const s=beginIntimate(preview,mode,{x:0,z:-10},0);
      advanceIntimate(preview,s.duration);
      respondIntimate(preview,choice);
      advanceIntimate(preview,.75);c.intimate=s;
    }else if(pins[name]){
      const pSpec=pins[name];
      Object.assign(run.player,{x:1.6,z:-3.2});
      run.hunt.temper=pSpec.temper;
      const pin=beginPinned(run,{x:0,z:-10},0);
      Object.assign(pin,{stage:pSpec.stage,height:pSpec.height,targetHeight:pSpec.height,
        armPose:pSpec.armPose,armTime:2,time:pSpec.time,gapWindow:pSpec.gapWindow||0,broke:!!pSpec.broke});
    }else if(name==='boots_radio'){
      c.action='radio';c.actionTime=1.03;
    }else{
      c.down=true;c.fall=1;
      Object.assign(run.player,{x:2.2,z:8.6});
    }
    return true;
  }
  return {run,tick,ui,snapshot,shadow:()=>shadow(c.pickup?.stage==='stoop'?c.pickup:run.hunt.attack)};
}

// Sample the clock on every callback, even while skipping GPU work.
export function sheetFrameGate(){
  let remaining=0;
  return (locked,dt)=>{
    if(!locked){remaining=0;return true;}
    remaining-=dt;
    if(remaining>1e-7)return false;
    remaining=1/12;
    return true;
  };
}
