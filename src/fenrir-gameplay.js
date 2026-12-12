/* Project Cunjie v6.1 — Fenrir Blue-Hour Hunt Mode ("蓝调三波猎场").
 * Strictly activates ONLY when fenrirCity === true; standard Free Mode and other custom PNGs are untouched.
 */
if(typeof fenrirCity!=='undefined'&&fenrirCity){
 (function installFenrirHunt(){
  const WAVES=[
   {id:1,name:'霓虹初雨',dur:35,rain:1.0,runners:false,evac:false,sub:'悬停威压聚拢 · 重踏收割'},
   {id:2,name:'路口截击',dur:40,rain:1.35,runners:true,evac:false,sub:'半路截杀红标领跑者'},
   {id:3,name:'暴雨收网',dur:45,rain:1.85,runners:true,evac:true,sub:'端掉撤离点 · 核心过载清场'}
  ];
  const LINES={
   enter:Object.values(fenrirDialogueV4.stage_start),
   tease:Object.values(fenrirDialogueV4.hover_pressure),
   intercept:[
    '差两步就冲出路口了呢——哈哈，偏不让你过去！',
    '跑最前头那个装什么英雄啊，我专门盯着你截的！',
    '想从我金爪边溜出去？太嫩了吧你！',
    '啧，跑得挺快嘛，可惜再快也快不过我落脚。',
    '刚谁在前面带队喊撤退的？闭嘴躺平吧你！',
    '半路截杀最带劲了——下一个想赌命冲刺的是谁？'
   ],
   multi:Object.values(fenrirDialogueV4.stomp_hit),
   grind:Object.values(fenrirDialogueV4.press_grind),
   evac:[
    '哦？居然凑一块搞撤离点？太好了，省得我一个个满街抓！',
    '全往那块红圈里挤呀——等人聚齐了，我一脚连锅端！',
    '整处撤离点一口气清空，哈哈，还有哪儿敢搭窝？'
   ],
   escape:[
    '啧，居然让几只老鼠顺着街角溜了……真碍眼。',
    '跑得倒挺滑溜，下回直接封死路口一个不留！',
    '切，漏网之鱼最扫兴了，都给我拦住！',
    '算你命大躲过一脚——别让我再在街上撞见你。'
   ],
   wave2:[
    '热身结束。听说有几个跑得快的想带队冲街口？哈哈，我专截领跑的！'
   ],
   wave3:[
    '暴雨来了，全街开始乱撞咯——撤离点亮起来了？正好给我当靶心！'
   ],
   emp:['站稳喽。啊，忘了，你们现在动不了。'],
   salvo:['背舱开锁。三个名额，别挤。'],
   salvoMulti:['三个都倒了？呵，我还没打算再瞄一轮呢。'],
   heavy:['液压全开。听见路面响了吗？'],
   cooling:Object.values(fenrirDialogueV4.core_overdrive).slice(4),
   overdrive:Object.values(fenrirDialogueV4.core_overdrive).slice(0,4),
   finish:Object.values(fenrirDialogueV4.stage_clear_idle)
  };
  const TINY_LINES={
   hover:['快躲！白爪悬在头顶！','他故意不落脚！！','救命——阴影盖过来了！','别发愣！往两边散！'],
   runner:['跟着冲出路口！','快啊！就差几步了！','别回头看他！'],
   panic:['领跑的被踩扁了！！','路震得站不稳了！','退不回去了——救命！','金爪拖过来了！！'],
   overdrive:['核心发亮了！快逃！！','水洼带电！散开！！','谁能拦住他啊！！'],
   evac:['快往撤离区跑！','别挤！往红圈汇合！']
  };
  const CTX_LABELS={
   enter:'入街',tease:'悬停威压',intercept:'路口截击',multi:'重踏命中',
   grind:'湿路拖碾',evac:'撤离点',escape:'漏网',wave2:'第 2 波',wave3:'第 3 波',
   overdrive:'核心过载',emp:'电磁压制',salvo:'导弹齐射',salvoMulti:'齐射战果',heavy:'强化重踏',cooling:'核心冷却',finish:'废墟结算'
  };

  const district=window.fenrirZone || {name:'工业城',wet:true,weather:'rain'};
  const rainLevel=base=>district.wet ? (district.weather==='storm'?1.7:base) : 0;
  const streak=()=>({chain:0,best:0,last:-Infinity,points:0,hits:0,attempts:0,awarded:false});
  const st={
   ...streak(),
   mode:district.endless?'endless':'hunt', // 'hunt' | 'endless'
   wave:0,
   waveClock:0,
   totalClock:0,
   finished:false,
   thrill:18,
   overdrive:false,
   overdriveLeft:0,
   rainMul:rainLevel(1),
   grinding:false,
   dragDir:1,
   kills:0,
   escapes:0,
   runnerEscapes:0,
   intercepts:0,
   evacClears:0,
   maxSingleStomp:0,
   hoverTime:0,
   lockCount:0,
   grindClock:0,
   lastPawX:0,
   runnerTimer:2.5,
   evacZone:null,
   evacCooldown:5,
   tinyPanicOn:true,
   tinyBubbles:[],
   tinyCooldown:1.4,
   popups:[],
   speakLeft:0,
   speakPriority:0,
   lastSpeakAt:-99,
   entered:false,
   lineCursor:{},
   seenBugs:new WeakSet(),
   trackedAlive:new Map(),
   prevKillsSnapshot:0,
   audioClock:0,
   onLanding:null
  };
  window.xlFenrirState=st;
  window.__xlFenrirOwnsHud=true;

  const director = createFenrirDirector();
  const roadMaterials = createFenrirRoadMaterials();
  const attachments = [];
  let spawnSequence = 0, mechanicalAtlasReady = false, coreSoundAt = 0, lastFootState = 0;
  const combat = createFenrirOverdrive(st, {
   boost() {
    const prior = {speed:paw.max_velocity, fatigue, exhausted, exhausting, recovering};
    paw.max_velocity = prior.speed * 1.25;
    fatigue = 0;
    exhausted = exhausting = recovering = false;
    return prior;
   },
   restore(prior) {
    paw.max_velocity = prior.speed;
    ({fatigue, exhausted, exhausting, recovering} = prior);
   },
   expired() {
    st.thrill = 0;
    director.vent(!fullEffects());
    combatCue('cooling', 165, 55, 'triangle');
   },
   valid:target => !!target?.alive() && target.seen && target.x >= 0 && target.x <= w,
   retarget:x => targetsNear(x)[0],
   targetY:target => target.y - target.z - 6,
   hit:missileHit,
   launch(index) {
    director.launch(index);
    if(window.__xlImmersionPrefs?.sound!==false)playChime(235+25*index,85,.105,.034,'triangle');
   },
   fullEffects
  });
  const cameraX = () => window.__fenrirCitySceneV1Status?.cameraX || 0;
  const canAct = () => active && !pause && !tr && !document.hidden && !st.finished;
  st.isSuppressed = combat.isSuppressed;
  st.impactKick = () => director.impact;

  function setupMechanicalAtlas(){
   if(mechanicalAtlasReady)return true;
   if(typeof Path2D!=='function')return false;
   const canvas=buildFenrirMechanicalAtlas(document);
   // Texture upload must not change the binding of already queued sprites.
   const bound=gl?.getParameter(gl.TEXTURE_BINDING_2D);
   const texture = new_texture(canvas);
   if(gl)gl.bindTexture(gl.TEXTURE_2D,bound);
   texture.smooth = true;
   textures.set('fenrir-p9-mechanical',texture);
   mechanicalAtlasReady = true;
   return true;
  }

  const addLegacyBug = add_bug;
  add_bug = function(){
   const b=addLegacyBug.apply(this,arguments);
   if(!b || b.fit.special) return b;
   b.fenrirKind=fenrirEnemyKind(spawnSequence++,st.wave,st.mode==='endless');
   if(b.fenrirKind){
    b.fenrirMechanical=b.fenrirKind==='robot';
    b.sticky=false;
    if(b.fenrirMechanical)b.strength*=1.28;
   }
   return b;
  };

  st.drawMechanicalEnemy = function(b){
   if(!b.fenrirKind || !setupMechanicalAtlas())return false;
   const pose=fenrirEnemyPose(b,combat.isSuppressed(b),combat.clock);
   const robot=b.fenrirMechanical, size=robot?27:20;
   const previousFlip=hflip, previousAlpha=alpha;
   hflip=b.dir<0;
   alpha=b.alive()?1:Math.max(0,1-(b.xlDeadAge||0)*.61);
   sprite_scaled(['fenrir-p9-mechanical',pose*64,robot?64:0,64,64],b.x-size*.5,b.y-b.z-size*.95,size,size);
   hflip=previousFlip;alpha=previousAlpha;
   return true;
  };

  st.mechanicalHit = function(b,dead){
   if(!b.fenrirKind)return;
   // The engine's dead-age cleanup keeps the body available to the hunt tally.
   b.fenrirHitAt=combat.clock;
   const robot=b.fenrirMechanical;
   if(dead || robot){
    roadMaterials.deposit(b.fenrirKind,b.x,b.y-b.z,cameraX(),combat.clock,dead?1:.46);
   }
   if(!robot && dead && b.under_paw?.() && paw_state===3){
    attachFilm(b.x,b.z,true);
   }
  };

  // Grounded polymer seals accumulate pressure. Store the ground end in street
  // coordinates and sample the engine's sole registration on every lift.
  const bond = st.adhesion = {lift:1,slide:1,load:0,active:0,snaps:0};
  let planted=false;
  let lastSnap=-1;
  function attachFilm(x,z,polymer){
   if(attachments.length>=6)return;
   const anchor=get_sticker(x,z);
   if(!anchor)return;
   const end=get_sticker_pos(anchor);
   attachments.push({anchor,worldX:end.x+cameraX(),y:floor_y-z,
    x:end.x,top:floor_y-z,polymer,stretch:0,age:0,broken:false,
    limit:(polymer?74:42)+attachments.length*6});
  }
  function updateFilm(dt){
   const ground=paw_state===3;
   if(ground && !planted){
    for(let i=attachments.length-1;i>=0;i--){
     if(!attachments[i].polymer || attachments[i].broken)attachments.splice(i,1);
    }
    bond.load=0;
    for(const offset of [-.29,-.08,.20]){
     attachFilm(paw_x-paw.offset+offset*paw.width,2+attachments.length*2,false);
    }
   }
   planted=ground;
   if(ground)bond.load=Math.min(1,bond.load+dt*(.65+pressure*3));
   let tension=0;
   bond.active=0;
   for(let i=attachments.length-1;i>=0;i--){
    const a=attachments[i];
    if(a.broken){
     a.age+=dt;
     if(a.age>.18)attachments.splice(i,1);
     continue;
    }
    const tip=get_sticker_pos(a.anchor);
    const side=tip.x+cameraX()-a.worldX;
    // Legacy sticker points sit on the side armour. Only use their lateral
    // travel, keeping the seam at the lower edge of the metal sole.
    const lift=ground ? (supports && !paw.steamroller ? Math.max(0,floor_y-pin_min_y) : 0) : Math.max(0,floor_y-paw_y);
    const seam=Math.min(6,Math.max(0,paw_y-tip.y-a.anchor[2]));
    if(!ground)a.age+=dt;
    else a.age=0;
    a.x=tip.x;
    a.top=a.y-lift-Math.min(lift,seam);
    a.stretch=Math.hypot(side/48,lift/(a.limit+20*bond.load));
    if(a.stretch>=1 || a.age>.85 || paw_state===0){
     a.broken=true;
     a.age=0;
     bond.snaps++;
     if(combat.clock-lastSnap>.09 && window.__xlImmersionPrefs?.sound!==false){
      playChime(360+160*bond.load,85,.065,.018,'triangle');
      lastSnap=combat.clock;
     }
     continue;
    }
    bond.active++;
    tension+=(a.polymer?1.4:1)*(.35+.65*bond.load)*(1-.42*a.stretch);
   }
   const drag=tension*(district.wet ? .85 : 1);
   bond.lift=1/(1+drag*.84);
   bond.slide=1/(1+drag*.32);
  }

  function drawFilm(){
   occ.save();
   occ.lineCap='round';
   for(const a of attachments){
    const x=a.worldX-cameraX();
    const fall=a.broken?Math.min(1,a.age/.18):0;
    const top=a.top+(a.y-a.top)*fall*fall;
    const end=a.x+(x-a.x)*fall;
    if(a.y-top<2 && Math.abs(end-x)<4)continue;
    const thickness=(a.polymer?3.4:2.7)*(1-.67*Math.min(1,a.stretch));
    occ.globalAlpha=.88*(1-fall);
    occ.beginPath();
    occ.moveTo(x,a.y);
    occ.quadraticCurveTo(x,(top+a.y)*.5+3,end,top);
    occ.strokeStyle='#081827';
    occ.lineWidth=thickness+1;
    occ.stroke();
    occ.strokeStyle=a.polymer?'#64d4cd':district.wet?'#a5d4df':'#d2b180';
    occ.lineWidth=thickness*.54;
    occ.stroke();
    if(fullEffects() && !quality.compact){
     occ.beginPath();
     occ.ellipse(x,a.y,thickness*2.2,1.1,0,0,Math.PI*2);
     occ.fillStyle='#10232d';
     occ.fill();
     occ.beginPath();
     occ.moveTo(x-thickness*1.7,a.y);
     occ.quadraticCurveTo(x,a.y-2,x,Math.max(top,a.y-8));
     occ.quadraticCurveTo(x,a.y-2,x+thickness*1.7,a.y);
     occ.fill();
    }
   }
   occ.restore();
  }
  function resetMechanical(){
   director.reset();
   roadMaterials.clear();
   attachments.length=0;
   planted=false;
   Object.assign(bond,{lift:1,slide:1,load:0,active:0,snaps:0});
   coreSoundAt=combat.clock;
   lastFootState=0;
   paintCombatInset(!fullEffects(),combat.clock);
  }


  function fullEffects(){
   const prefs = window.__xlImmersionPrefs;
   return !(prefs?.reduceMotion || prefs?.lowEffects || (typeof realmMood!=='undefined' && (realmMood?.lowEffects || realmMood?.reduceMotion)));
  }

  function targetsNear(x){
   return bugs.filter(b => b?.alive() && b.seen && b.x >= 0 && b.x <= w)
    .sort((a,b) => Math.abs(a.x-x)-Math.abs(b.x-x));
  }

  function missileHit(target){
   const x = target.x;
   const splash = targetsNear(x).filter(b => b!==target && Math.abs(b.x-x)<=22).slice(0,3);
   let down = 0;
   for(const b of [target,...splash]){
    if(!st.trackedAlive.has(b))st.trackedAlive.set(b,{runner:!!b.fenrirRunner,x:b.x});
    hurt_bug(b,b===target?4:2,bugs.indexOf(b));
    if(b.alive())stagger(b,Math.sign(b.x-x)||1,.55);
    else down++;
   }
   st.missileDowns += down;
   if(st.missileDowns>=3 && !st.missileMulti){
    st.missileMulti = true;
    speak('salvoMulti',4);
   }
  }

  function stagger(b,dir,force){
   b.knocked = b.rolling = b.agitated = true;
   b.roll_x_vel = dir*(55+force*(st.overdrive?175:95));
   b.roll_y_vel = -26-force*(st.overdrive?65:40);
   b.get_up = Math.max(b.get_up||0,st.overdrive?2:1);
  }

  let lastCombatCue = -Infinity;
  function combatCue(line,from,to,type){
   if(combat.clock-lastCombatCue<.19)return;
   lastCombatCue=combat.clock;
   if(window.__xlImmersionPrefs?.sound!==false){
    playChime(from,to,.22,.095,type);
    if(line==='cooling'||line==='salvo'||line==='emp')playGrindScrape();
   }
   if(line && st.totalClock-st.lastSpeakAt>=.65)speak(line,4);
  }

  function activateSkill(kind){
   if(!canAct())return;
   const used = kind==='emp'
    ? combat.pressEmp(paw_x,paw.width,bugs)
    : combat.pressSalvo(paw_x+paw.width*.19,-8,targetsNear(paw_x));
   if(!used)return;
   if(kind==='emp')combatCue('emp',710,110,'triangle');
   else {director.openBay(!fullEffects());combatCue('salvo',155,640,'sawtooth');}
   updateHudDom();
  }

  function pick(cat){
   const arr=LINES[cat]||LINES.enter;
   const idx=(st.lineCursor[cat]||0)%arr.length;
   st.lineCursor[cat]=idx+1;
   return arr[idx];
  }
  function addPopup(text,x,y,color='#5af2ff'){
   const px=clamp(x,44,w-44);
   let py=clamp(y,46,floor_y-16);
   for(let pass=0;pass<4;pass++){
    if(!st.popups.some(p=>Math.abs(p.x-px)<76&&Math.abs(p.y-py)<14))break;
    py=Math.max(36,py-15);
   }
   st.popups.push({text,x:px,y:py,age:0,max:1.25,color});
   if(st.popups.length>10)st.popups.shift();
  }
  function addThrill(amount){
   if(st.overdrive)return;
   st.thrill=clamp(st.thrill+amount,0,100);
  }
  function playChime(freq1,freq2,dur,amp,type='triangle'){
   if(typeof audio_ctx==='undefined'||!audio_ctx||audio_ctx.state!=='running'||typeof main_volume_node==='undefined')return;
   try{
    const at=audio_ctx.currentTime,osc=audio_ctx.createOscillator(),env=audio_ctx.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(freq1,at);osc.frequency.exponentialRampToValueAtTime(Math.max(40,freq2),at+dur);
    env.gain.setValueAtTime(.00001,at);env.gain.exponentialRampToValueAtTime(Math.max(.00002,amp),at+.01);env.gain.exponentialRampToValueAtTime(.00001,at+dur);
    osc.connect(env);env.connect(main_volume_node);osc.start(at);osc.stop(at+dur+.02);
    osc.onended=()=>{osc.disconnect();env.disconnect();};
   }catch{}
  }
  function playGrindScrape(){
   if(st.audioClock>0||typeof audio_ctx==='undefined'||!audio_ctx||audio_ctx.state!=='running'||typeof main_volume_node==='undefined')return;
   const buf=typeof window.xlFreeEnsureNoise==='function'?window.xlFreeEnsureNoise():null;
   if(!buf)return;
   st.audioClock=.13;
   try{
    const at=audio_ctx.currentTime,ns=audio_ctx.createBufferSource(),bp=audio_ctx.createBiquadFilter(),gn=audio_ctx.createGain();
    ns.buffer=buf;bp.type='bandpass';bp.frequency.setValueAtTime(780+Math.random()*380,at);bp.Q.setValueAtTime(2.6,at);
    gn.gain.setValueAtTime(.00001,at);gn.gain.exponentialRampToValueAtTime(.055,at+.02);gn.gain.exponentialRampToValueAtTime(.00001,at+.14);
    ns.connect(bp);bp.connect(gn);gn.connect(main_volume_node);ns.start(at);ns.stop(at+.16);
    ns.onended=()=>{ns.disconnect();bp.disconnect();gn.disconnect();};
   }catch{}
  }

  // Inject crisp cyan-gold Fenrir tactical styling & controls
  const shell=document.getElementById('xl-shell');
  if(shell&&shell.classList)shell.classList.add('fenrir-mode');
  if(document.head&&document.createElement){
   const style=document.createElement('style');
   style.textContent=`
#xl-shell.fenrir-mode{--accent:#38e4ff;--gold:#ffd166;}
#xl-shell.fenrir-mode #xl-hud{background:linear-gradient(135deg,#07141fe8,#0b1d2de0);border:1px solid #38e4ff66;box-shadow:0 6px 24px #0009;min-width:170px;max-width:44%;padding:7px 10px;border-radius:10px;}
#xl-shell.fenrir-mode #xl-stage-name{color:#6af3ff;font-size:12.5px;letter-spacing:.03em;}
#xl-shell.fenrir-mode #xl-bubble{right:12px;left:auto;top:max(52px,calc(env(safe-area-inset-top) + 46px));width:min(320px,44%);max-width:340px;background:linear-gradient(135deg,#081724f5,#102336f0);border:1px solid #38e4ff88;box-shadow:0 8px 26px #000a;padding:8px 12px;border-radius:11px;}
#xl-shell.fenrir-mode #xl-bubble:after{display:none;}
#xl-shell.fenrir-mode #xl-bubble strong{color:#6df4ff;display:inline-flex;align-items:center;gap:6px;font-size:11.5px;letter-spacing:.05em;}
#xl-shell.fenrir-mode #xl-bubble-line{font-size:clamp(11px,1.5vw,15px);line-height:1.42;}
#xl-shell.fenrir-mode #xl-bubble.overdrive-voice{border-color:#ffd166cc;box-shadow:0 0 22px #38e4ff55;}
@media (max-height:460px){
 #xl-shell.fenrir-mode #xl-hud{min-width:144px;max-width:42%;padding:5px 8px;font-size:10px;line-height:1.25;}
 #xl-shell.fenrir-mode #xl-stage-name{font-size:11px;}
 #xl-shell.fenrir-mode #xl-bubble{top:48px;right:10px;width:min(275px,42%);padding:6px 10px;}
 #xl-shell.fenrir-mode #xl-bubble-line{font-size:11.5px;line-height:1.34;}
}
#fn-portrait-top,#fn-portrait-bot{display:none;}
#xl-shell.fn-portrait{justify-content:flex-start!important;gap:8px;padding:max(50px,calc(env(safe-area-inset-top) + 46px)) max(6px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(6px,env(safe-area-inset-left))!important;}
#xl-shell.fn-portrait #fn-portrait-top,#xl-shell.fn-portrait #fn-portrait-bot{display:flex;width:min(100%,540px);flex-direction:column;gap:8px;z-index:8;}
#xl-shell.fn-portrait #fn-portrait-top{flex:0 0 auto;}
#xl-shell.fn-portrait #fn-portrait-bot{flex:1 1 auto;min-height:0;overflow:auto;}
#xl-shell.fn-portrait #xl-hud{position:static!important;width:100%!important;max-width:none!important;min-width:0!important;display:grid;grid-template-columns:1fr auto;gap:3px 10px;align-items:center;padding:7px 11px;font-size:11px;}
#xl-shell.fn-portrait #xl-stage-name{grid-column:1;}
#xl-shell.fn-portrait #xl-hud>span:nth-child(2){grid-column:2;text-align:right;font-size:10.5px;color:#9edff0;}
#xl-shell.fn-portrait #xl-count,#xl-shell.fn-portrait #xl-goal,#xl-shell.fn-portrait #fn-thrill-wrap{grid-column:1 / -1;}
#xl-shell.fn-portrait #xl-bubble{position:static!important;width:100%!important;max-width:none!important;right:auto!important;top:auto!important;left:auto!important;padding:9px 12px;order:2;box-shadow:0 4px 16px #0007;}
#xl-shell.fn-portrait #xl-bubble-line{font-size:13px;line-height:1.45;}
.fn-core-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#38e4ff;box-shadow:0 0 8px #38e4ff;}
.fn-core-dot.hot{background:#ffd166;box-shadow:0 0 11px #ffd166;}
#fn-thrill-wrap{margin-top:5px;display:flex;align-items:center;gap:6px;font-size:10px;color:#9cdff0;}
#fn-thrill-track{flex:1;height:6px;background:#0a2233;border:1px solid #38e4ff44;border-radius:4px;overflow:hidden;}
#fn-thrill-fill{height:100%;width:18%;background:linear-gradient(90deg,#1bb8e6,#5ef3ff);transition:width .12s;}
#fn-thrill-fill.ready{background:linear-gradient(90deg,#38e4ff,#ffd166);box-shadow:0 0 10px #38e4ff;}
#fn-quick-overdrive{position:absolute;right:10px;bottom:10px;z-index:13;min-height:40px;padding:7px 14px;border-radius:999px;border:1.5px solid #ffd166;background:linear-gradient(135deg,#0d4a66f2,#5e4310f2);color:#fff6d1;font-size:12px;font-weight:800;letter-spacing:.03em;box-shadow:0 0 18px #38e4ff88;cursor:pointer;touch-action:manipulation;pointer-events:auto;}
#fn-overdrive-skills{position:absolute;right:10px;bottom:56px;z-index:13;display:flex;gap:6px;pointer-events:auto;}
#fn-overdrive-skills[hidden]{display:none!important;}
#fn-overdrive-skills button{min-height:44px;padding:5px 9px;border:1px solid #63cfe8;border-radius:8px;background:#102d42;color:#dcf9ff;font:700 11px sans-serif;touch-action:manipulation;cursor:pointer;}
#fn-overdrive-skills button:disabled{opacity:.58;}
#xl-shell.fn-portrait #fn-overdrive-skills{position:static;order:0;}
#xl-shell.fn-portrait #fn-overdrive-skills button{flex:1;}
#fn-quick-overdrive[hidden]{display:none!important;}
#fn-quick-overdrive.active{border-color:#6af3ff;background:linear-gradient(135deg,#09374de8,#115f7ae8);color:#c8f9ff;}
#xl-shell.fn-portrait #fn-quick-overdrive{position:static;align-self:stretch;min-height:44px;font-size:13px;order:0;}
#fn-dock{position:absolute;right:12px;bottom:12px;z-index:12;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;pointer-events:auto;}
#fn-dock button{background:#091c2ce8;color:#dff7ff;border:1px solid #38e4ff77;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:600;cursor:pointer;min-height:34px;}
#fn-dock button:hover{background:#12334c;}
#fn-dock #fn-overdrive-btn.ready{background:linear-gradient(135deg,#0d4a66,#594312);border-color:#ffd166;color:#fff6d1;box-shadow:0 0 14px #38e4ff66;}
#fn-dock #fn-overdrive-btn:disabled{opacity:.52;cursor:default;}
#fn-result{position:absolute;inset:0;z-index:20;background:#050f19d9;display:grid;place-items:center;padding:14px;}
#fn-result[hidden]{display:none!important;}
#fn-result-card{width:min(420px,92%);background:#0a1c2cf7;border:1px solid #48e5ff88;border-radius:14px;padding:18px 20px;color:#e8f6ff;box-shadow:0 18px 50px #000b;display:grid;gap:10px;}
#fn-result-card h2{margin:0;color:#ffd166;font-size:20px;letter-spacing:.04em;}
#fn-result-card p{margin:0;font-size:13px;line-height:1.55;color:#cde7f2;}
#fn-result-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;}
#fn-result-actions button{flex:1;min-width:110px;min-height:38px;border-radius:8px;border:1px solid #4be5ff88;background:#13354c;color:#eefaff;font-weight:700;cursor:pointer;}
#fn-result-actions button.primary{background:linear-gradient(135deg,#135877,#207e94);border-color:#ffd166;}
   `;
   document.head.appendChild(style);
  }

  const bubbleEl=document.getElementById('xl-bubble');
  const bubbleCtxEl=document.getElementById('xl-bubble-context');
  const bubbleLineEl=document.getElementById('xl-bubble-line');
  let coreDot=null;
  if(bubbleEl){
   const strong=bubbleEl.querySelector&&bubbleEl.querySelector('strong');
   if(strong){
    strong.textContent='';
    coreDot=document.createElement('i');coreDot.className='fn-core-dot';
    strong.append(coreDot,'FENRIR // 芬里尔');
   }
  }

  // Mount thrill bar inside #xl-hud and tactical dock inside #outcanvasd
  const hudEl=document.getElementById('xl-hud');
  let thrillFill=null,thrillPct=null;
  if(hudEl){
   const wrap=document.createElement('div');wrap.id='fn-thrill-wrap';
   const lbl=document.createElement('span');lbl.textContent='核心猎趣';
   const track=document.createElement('div');track.id='fn-thrill-track';
   thrillFill=document.createElement('div');thrillFill.id='fn-thrill-fill';
   thrillPct=document.createElement('b');thrillPct.textContent='18%';
   track.appendChild(thrillFill);wrap.append(lbl,track,thrillPct);
   hudEl.appendChild(wrap);
  }

  const stageHost=document.getElementById('outcanvasd')||document.getElementById('screen');
  const screenEl=document.getElementById('screen');
  let overdriveBtn=null,quickOverdriveBtn=null,modeBtn=null,tinyBtn=null,resultEl=null,resultTitle=null,resultStats=null,resultQuote=null;
  let portraitTopEl=null,portraitBotEl=null,skillBar=null;
  const skillButtons=[];
  if(stageHost){
   const dock=document.createElement('div');dock.id='fn-dock';
   overdriveBtn=document.createElement('button');overdriveBtn.id='fn-overdrive-btn';overdriveBtn.type='button';
   overdriveBtn.textContent='⚡ 核心过载 [F]';overdriveBtn.disabled=true;
   overdriveBtn.onclick=()=>activateOverdrive();
   modeBtn=document.createElement('button');modeBtn.type='button';modeBtn.textContent=st.mode==='hunt'?'模式：三波猎场':'模式：无尽自由';
   modeBtn.onclick=()=>toggleMode();
   tinyBtn=document.createElement('button');tinyBtn.type='button';tinyBtn.textContent='小人短呼：开';
   tinyBtn.onclick=()=>{st.tinyPanicOn=!st.tinyPanicOn;tinyBtn.textContent='小人短呼：'+(st.tinyPanicOn?'开':'关');if(!st.tinyPanicOn)st.tinyBubbles.length=0;};
   const restartBtn=document.createElement('button');restartBtn.id='fn-restart';restartBtn.type='button';restartBtn.textContent='重开';
   restartBtn.onclick=()=>resetRun(st.mode);
   dock.append(overdriveBtn,modeBtn,tinyBtn,restartBtn);
   stageHost.appendChild(dock);

   quickOverdriveBtn=document.createElement('button');
   quickOverdriveBtn.id='fn-quick-overdrive';
   quickOverdriveBtn.type='button';
   quickOverdriveBtn.hidden=true;
   quickOverdriveBtn.textContent='⚡ 发动过载';
   quickOverdriveBtn.onclick=()=>activateOverdrive();
   for(const ev of ['touchstart','touchend','touchcancel']){
    quickOverdriveBtn.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
   }
   stageHost.appendChild(quickOverdriveBtn);
   skillBar=document.createElement('div');
   skillBar.id='fn-overdrive-skills';
   skillBar.hidden=true;
   for(const [kind,key,label] of [['emp','q','电磁压制'],['salvo','e','导弹齐射']]){
    const button=document.createElement('button');
    button.type='button';
    button.id='fn-skill-'+key;
    button.onclick=()=>activateSkill(kind);
    skillButtons.push({button,kind,label,key});
    skillBar.appendChild(button);
   }
   for(const ev of ['touchstart','touchend','touchcancel','pointerdown']){
    skillBar.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
   }
   stageHost.appendChild(skillBar);

   if(shell&&screenEl&&screenEl.parentNode===shell){
    portraitTopEl=document.createElement('div');portraitTopEl.id='fn-portrait-top';
    portraitBotEl=document.createElement('div');portraitBotEl.id='fn-portrait-bot';
    shell.insertBefore(portraitTopEl,screenEl);
    shell.insertBefore(portraitBotEl,screenEl.nextSibling);
   }

   resultEl=document.createElement('div');resultEl.id='fn-result';resultEl.hidden=true;
   const card=document.createElement('div');card.id='fn-result-card';
   resultTitle=document.createElement('h2');
   resultStats=document.createElement('p');
   resultQuote=document.createElement('p');
   const acts=document.createElement('div');acts.id='fn-result-actions';
   const againBtn=document.createElement('button');againBtn.className='primary';againBtn.textContent='再来一轮猎场';
   againBtn.onclick=()=>resetRun('hunt');
   const endBtn=document.createElement('button');endBtn.textContent='切入无尽自由';
   endBtn.onclick=()=>resetRun('endless');
   acts.append(againBtn,endBtn);
   card.append(resultTitle,resultStats,resultQuote,acts);
   resultEl.appendChild(card);
   stageHost.appendChild(resultEl);
  }

  const paintCombatInset = mountFenrirCombatInset(stageHost,fenrirCombatDefs,director);

  function syncMobileLayout(){
   if(!shell||!portraitTopEl||!portraitBotEl||!stageHost)return;
   const isPortrait=(window.innerHeight>window.innerWidth)&&window.innerWidth<=760;
   shell.classList.toggle('fn-portrait',isPortrait);
   if(isPortrait){
    if(hudEl&&hudEl.parentNode!==portraitTopEl)portraitTopEl.appendChild(hudEl);
    if(quickOverdriveBtn&&quickOverdriveBtn.parentNode!==portraitBotEl)portraitBotEl.prepend(quickOverdriveBtn);
    if(bubbleEl&&bubbleEl.parentNode!==portraitBotEl)portraitBotEl.appendChild(bubbleEl);
   }else{
    if(hudEl&&hudEl.parentNode!==stageHost)stageHost.appendChild(hudEl);
    if(bubbleEl&&bubbleEl.parentNode!==stageHost)stageHost.appendChild(bubbleEl);
    if(quickOverdriveBtn&&quickOverdriveBtn.parentNode!==stageHost)stageHost.appendChild(quickOverdriveBtn);
   }
   const skillHost=isPortrait?portraitBotEl:stageHost;
   if(skillBar&&skillBar.parentNode!==skillHost)skillHost.prepend(skillBar);
   window.dispatchEvent(new Event('fn-layout-change'));
  }
  if(typeof window!=='undefined'){
   window.addEventListener('resize',syncMobileLayout);
   syncMobileLayout();
  }

  function speak(cat,priority=1,text){
   const now=st.totalClock;
   if(st.speakLeft>0&&priority<st.speakPriority)return;
   if(priority<3&&now-st.lastSpeakAt<2.1)return;
   text ??= pick(cat);
   st.speakLeft=priority>=3?4.4:3.2;
   st.speakPriority=priority;
   st.lastSpeakAt=now;
   if(bubbleEl&&bubbleLineEl){
    bubbleLineEl.textContent=text;
    if(bubbleCtxEl)bubbleCtxEl.textContent=CTX_LABELS[cat]||'雨夜大道';
    bubbleEl.classList.add('is-speaking');
    bubbleEl.classList.toggle('overdrive-voice',st.overdrive||cat==='overdrive');
    bubbleEl.setAttribute('aria-hidden','false');
   }
  }

  function spawnTinyBubble(b,kind){
   if(!st.tinyPanicOn||!b||st.tinyBubbles.length>=2||st.tinyCooldown>0)return;
   const pool=TINY_LINES[kind]||TINY_LINES.panic;
   const text=pool[Math.floor(Math.random()*pool.length)];
   st.tinyBubbles.push({bug:b,x:b.x,y:floor_y-18,text,age:0,max:1.85});
   st.tinyCooldown=1.35+Math.random()*.9;
  }

  function activateOverdrive(){
   if(!canAct()||!combat.start())return false;
   director.start(!fullEffects());
   st.missileDowns=0;
   st.missileMulti=false;
   addPopup('⚡ 核心过载启动',paw_x,floor_y-54,'#ffd166');
   speak('overdrive',4);
   playChime(240,760,.36,.15,'sawtooth');
   playChime(92,48,.42,.18,'sine');
   const alive=bugs.filter(b=>b&&b.alive&&b.alive()&&b.x>20&&b.x<w-20);
   if(alive.length)spawnTinyBubble(alive[Math.floor(Math.random()*alive.length)],'overdrive');
   updateHudDom();
   return true;
  }

  function finishHunt(){
   if(st.finished)return;
   st.finished=true;
   try{window.parent.fenrirCleared=true;}catch{}
   try{localStorage.setItem('fenrir-v2-clear','1');}catch{}
   combat.stop();
   resetMechanical();
   const score=st.points+st.kills*100+st.intercepts*280+st.evacClears*320-st.runnerEscapes*120-st.escapes*12;
   const rank=(st.kills>=42&&st.runnerEscapes<=2&&(st.intercepts>=1||st.evacClears>=1))?'S':(st.kills>=22&&st.runnerEscapes<=5)?'A':'B';
   const quote=pick('finish');
   speak('finish',5,quote);
   if(resultEl&&resultTitle&&resultStats&&resultQuote){
    resultTitle.textContent=`${district.name} · 评级 ${rank} · 已解锁旧厂废区`;
    resultStats.textContent=`总击倒 ${st.kills} · 截击领跑 ${st.intercepts} · 端掉撤离点 ${st.evacClears} · 漏网 ${st.escapes} · 单脚最高 ${st.maxSingleStomp} · 命中 ${st.hits}/${st.attempts} · 最佳 ${st.best} 连 · 评分 ${Math.max(0,score)}`;
    resultQuote.textContent=`「${quote}」`;
    resultEl.hidden=false;
   }
  }

  function resetRun(nextMode){
   st.clearTreads?.();
   st.mode=nextMode==='endless'?'endless':'hunt';
   st.wave=0;st.waveClock=0;st.totalClock=0;st.finished=false;
   combat.stop();
   resetMechanical();
   st.thrill=18;st.pendingStompCheck=null;st.stompOutcome=null;
   Object.assign(st,streak());st.rainMul=rainLevel(1);st.grinding=false;
   st.kills=0;st.escapes=0;st.runnerEscapes=0;st.intercepts=0;st.evacClears=0;st.maxSingleStomp=0;
   st.hoverTime=0;st.grindClock=0;st.runnerTimer=3.0;st.evacZone=null;st.evacCooldown=5.0;
   st.tinyBubbles.length=0;st.popups.length=0;
   st.trackedAlive.clear();
   if(resultEl)resultEl.hidden=true;
   if(modeBtn)modeBtn.textContent=st.mode==='hunt'?'模式：三波猎场':'模式：无尽自由';
   st.entered=true;
   speak('enter',3);
   updateHudDom();
  }

  const initialVariables=init_vars;
  init_vars=function(){
   combat.stop();
   resetMechanical();
   initialVariables();
   resetRun(st.mode);
  };

  function toggleMode(){
   resetRun(st.mode==='hunt'?'endless':'hunt');
  }

  function promoteRunner(){
   const cands=bugs.filter(b=>b&&b.alive&&b.alive()&&!b.fenrirRunner&&b.x>w*.14&&b.x<w*.86&&!combat.isSuppressed(b));
   if(cands.length){
    const target=cands[Math.floor(Math.random()*cands.length)];
    target.fenrirRunner=true;
    target.fenrirExitDir=target.x<w/2?-1:1;
    target.dir=target.fenrirExitDir;
    spawnTinyBubble(target,'runner');
    return true;
   }
   if(typeof add_bug==='function'){
    const b=add_bug();
    if(b){
     b.x=w*(0.35+Math.random()*0.3);b.seen=true;
     b.fenrirRunner=true;b.fenrirExitDir=Math.random()<.5?-1:1;b.dir=b.fenrirExitDir;
     spawnTinyBubble(b,'runner');
     return true;
    }
   }
   return false;
  }

  st.vehicleCue=hz=>{
   if(fullEffects() && window.__xlImmersionPrefs?.sound!==false) playChime(hz,hz*1.38,.22,.038);
  };
  st.recordStomp=function(hit){
   if(!canAct())return;
   st.stompOutcome={hit};
   st.attempts++;
   if(!hit){st.chain=0;return;}
   st.hits++;
   st.chain=st.totalClock-st.last<=3 ? st.chain+1 : 1;
   st.last=st.totalClock;
   st.best=Math.max(st.best,st.chain);
   const gain=50+Math.min(9,st.chain-1)*15;
   st.points+=gain;
   addPopup('+'+gain+'  ×'+st.chain,paw_x,floor_y-62,'#ffdd96');
   if(!st.awarded && st.chain>=3){
    st.awarded=true;
    addThrill(12);
    addPopup('三连达成 · 充能奖励',w/2,78,'#9efde6');
   }
   if(!st.overdrive)speak('multi',2);
  };

  // Landing shockwave stagger + multi-kill / evac wipe check
  st.onLanding=function(event){
   if(!canAct())return;
   const force=event.force||0;
   const isHeavy=force>.52||st.overdrive;
   if(window.__xlImmersionPrefs?.sound!==false && force>.15){
    playChime(st.overdrive?270:210,102,.095,.033,'triangle');
    if(st.overdrive)playGrindScrape();
   }
   if(isHeavy){
    director.land(force,!fullEffects());
    const x=event.x-paw.offset+(xlSkinGeo().frontContact[3][0]-.5)*paw.width;
    roadMaterials.deposit('crack',x,floor_y-1,cameraX(),combat.clock,st.overdrive?1.25:force);
   }
   if(st.overdrive){
    const toeCenter=xlSkinGeo().frontContact[3][0];
    combat.landing(event.x-paw.offset+(toeCenter-.5)*paw.width+cameraX(),paw.width,force);
    combatCue('heavy',92,37,'triangle');
   }
   // Shockwave stagger outer tinies
   if(isHeavy){
    const inner=paw.width*.46,outer=paw.width*(st.overdrive?1.14:.68);
    let staggered=0;
    for(const b of bugs){
     if(!b||!b.alive||!b.alive()||b.knocked)continue;
     const dx=b.x-paw_x,adx=Math.abs(dx);
     if(adx>outer && adx<outer+44 && !b.fenrirRunner && !combat.isSuppressed(b)){
      b.agitated=true;
      b.dir=Math.sign(dx);
     }
     if(adx>=inner&&adx<=outer){
      const dir=dx>=0?1:-1;
      if(st.overdrive)stagger(b,dir,force);
      else{
       b.knocked=b.rolling=b.agitated=true;
       b.roll_x_vel=dir*(55+force*95);
       b.roll_y_vel=-26-force*40;
       b.get_up=Math.max(b.get_up||0,1);
      }
      staggered++;
     }
    }
    if(staggered>=2){
     addThrill(staggered*2.2);
     addPopup(st.overdrive?`⚡ 电弧震晕 ×${staggered}`:`震波失衡 ×${staggered}`,paw_x,floor_y-38,st.overdrive?'#ffd166':'#7af3ff');
     const panicked=bugs.find(b=>b&&b.alive&&b.alive()&&Math.abs(b.x-paw_x)<outer+30);
     if(panicked)spawnTinyBubble(panicked,'panic');
    }
   }
   // Check Wave 3 Evac Zone clear
   if(st.evacZone&&Math.abs(paw_x-st.evacZone.x)<paw.width*.52){
    const zx=st.evacZone.x;
    st.evacZone=null;st.evacCooldown=9.5;
    st.evacClears++;
    addThrill(26);
    addPopup('撤离点清剿！',zx,floor_y-52,'#ffd166');
    playChime(520,220,.26,.12,'sawtooth');
    speak('evac',3);
   }
   // Snapshot stomp burst kills right after collision settles (checked in next update tick)
   st.pendingStompCheck={at:st.totalClock+.06,x:paw_x,baseKills:st.kills,missileDowns:st.missileDowns||0};
  };

  let nextHudAt=0;
  function updateHudDom(){
   nextHudAt=st.totalClock+.1;
   if(skillBar)skillBar.hidden=!st.overdrive;
   for(const {button,kind,label,key} of skillButtons){
    const used=!!st[kind+'Used'];
    button.disabled=used;
    const text=label+' ['+key.toUpperCase()+']'+(used?' · 已用':'');
    if(button.textContent!==text)button.textContent=text;
   }
   const wCfg=WAVES[st.wave]||WAVES[0];
   const nameEl=document.getElementById('xl-stage-name');
   const modeEl=document.getElementById('xl-mode-name');
   const timeEl=document.getElementById('xl-time');
   const countEl=document.getElementById('xl-count');
   const goalEl=document.getElementById('xl-goal');
   if(nameEl)nameEl.textContent=st.mode==='hunt'?`${district.name} · W${wCfg.id} ${district.wet?wCfg.name:['初次接触','路口截击','封锁收网'][st.wave]}`:district.name+' · 自由探索';
   if(modeEl)modeEl.textContent=st.overdrive?'⚡ 核心过载':(st.mode==='hunt'?'三波猎场':'无尽自由');
   if(timeEl){
    const sec=st.mode==='hunt'?Math.max(0,Math.ceil(wCfg.dur-st.waveClock)):Math.floor(st.totalClock);
    const mm=String(Math.floor(sec/60)).padStart(2,'0'),ss=String(sec%60).padStart(2,'0');
    timeEl.textContent=st.mode==='hunt'?`剩余 ${mm}:${ss}`:`${mm}:${ss}`;
   }
   if(countEl)countEl.textContent=`击倒 ${st.kills} · ${st.points} 分 · ×${st.chain}`;
   if(goalEl){
    goalEl.hidden=false;
    goalEl.textContent=st.overdrive?`过载剩余 ${st.overdriveLeft.toFixed(1)}s`
     :combat.cooldown>0?`核心泄压 ${combat.cooldown.toFixed(1)}s`:!st.awarded?'3 秒内连续命中三次 · 充能 +12':st.mode==='endless'?'最佳连击 ×'+st.best:wCfg.sub;
   }
   if(thrillFill&&thrillPct){
    const pct=st.overdrive?Math.round((st.overdriveLeft/7)*100):Math.round(st.thrill);
    thrillFill.style.width=pct+'%';
    thrillFill.classList.toggle('ready',st.overdrive||st.thrill>=100);
    thrillPct.textContent=st.overdrive?`${st.overdriveLeft.toFixed(1)}s`:`${pct}%`;
   }
   if(coreDot)coreDot.classList.toggle('hot',st.overdrive||st.thrill>=85);
   if(overdriveBtn){
    const ready=!st.overdrive&&combat.cooldown===0&&st.thrill>=100&&!st.finished;
    overdriveBtn.disabled=!ready;
    overdriveBtn.classList.toggle('ready',ready||st.overdrive);
    overdriveBtn.textContent=st.overdrive?`⚡ 过载中 ${st.overdriveLeft.toFixed(1)}s`:ready?'⚡ 发动过载 [F]':`⚡ 充能 ${Math.round(st.thrill)}%`;
   }
   if(quickOverdriveBtn){
    const ready=!st.overdrive&&combat.cooldown===0&&st.thrill>=100&&!st.finished;
    quickOverdriveBtn.hidden=!(ready||st.overdrive);
    quickOverdriveBtn.disabled=st.overdrive;
    quickOverdriveBtn.classList.toggle('active',st.overdrive);
    quickOverdriveBtn.textContent=st.overdrive?`⚡ 核心过载中 ${st.overdriveLeft.toFixed(1)}s`:'⚡ 发动核心过载';
   }
  }

  // Hook main update loop cleanly
  const fnOldUpdate=update_paw;
  update_paw=function(){
   if(st.overdrive&&canAct())fatigue=0;
   fnOldUpdate();
   if(!canAct())return;
   const dt=Math.min(.05,delta||0);
   st.audioClock=Math.max(0,st.audioClock-dt);
   st.tinyCooldown=Math.max(0,st.tinyCooldown-dt);
   if(st.finished)return;

   st.totalClock+=dt;
   if(st.totalClock-st.last>3)st.chain=0;
   if(!st.entered){st.entered=true;speak('enter',3);}

   // Wave progression in Hunt mode
   if(st.mode==='hunt'){
    st.waveClock+=dt;
    const wCfg=WAVES[st.wave];
    st.rainMul=rainLevel(wCfg.rain);
    if(st.waveClock>=wCfg.dur){
     if(st.wave<WAVES.length-1){
      st.wave++;st.waveClock=0;addThrill(8);
      addPopup(`第 ${st.wave+1} 波 · ${WAVES[st.wave].name}`,w/2,86,'#ffd166');
      playChime(320,580,.28,.11,'triangle');
      speak(st.wave===1?'wave2':'wave3',3);
     }else{
      finishHunt();
      updateHudDom();
      return;
     }
    }
   }else{
    st.rainMul=rainLevel(1.25);
   }

   if(st.overdrive)fatigue=0;
   const reduced=!fullEffects();
   const hold = reduced ? 0 : Math.min(dt,director.intro);
   director.tick(dt,st.thrill,st.overdrive,reduced);
   combat.tick(dt,hold);
   roadMaterials.decay(combat.clock);
   if(lastFootState===3 && paw_state<3 && window.__xlImmersionPrefs?.sound!==false)playGrindScrape();
   lastFootState=paw_state;
   updateFilm(dt);
   if(combat.clock>=coreSoundAt && window.__xlImmersionPrefs?.sound!==false){
    coreSoundAt=combat.clock+1.7;
    playChime(st.overdrive?65:district.id==='port'?83:49,district.id==='port'?76:43,.48,st.overdrive?.044:.021,'sine');
   }

   // Hover lock-on & tease charging
   const halfW=paw.width*.46;
   let locked=0;
   let lockedSample=null;
   for(const b of bugs){
    if(!b||!b.alive||!b.alive())continue;
    if(Math.abs(b.x-paw_x)<=halfW){
     locked++;
     if(!lockedSample)lockedSample=b;
     if((paw_state===1||paw_state===2)&&paw_y>h*.42&&!combat.isSuppressed(b)){
      b.agitated=true;
      // Subtle panic pull/hesitation under hovering mecha claw
      const pull=paw_x-b.x;
      b.x+=Math.sign(pull)*Math.min(Math.abs(pull),12*dt);
     }
    }
   }
   st.lockCount=locked;
   if((paw_state===1||paw_state===2)&&locked>=2&&paw_y>h*.40){
    st.hoverTime+=dt;
    addThrill(14*dt);
    if(st.hoverTime>=.55){
     st.hoverTime=0;
     addPopup(`威压锁定 ${locked}`,paw_x,floor_y-32,'#6af3ff');
     speak('tease',2);
     if(lockedSample)spawnTinyBubble(lockedSample,'hover');
    }
   }else{
    st.hoverTime=Math.max(0,st.hoverTime-dt*1.5);
   }

   // Drag grind detection
   const vx=(paw_x-st.lastPawX)/Math.max(.008,dt);
   st.lastPawX=paw_x;
   if(paw_state===3&&pressure>.42&&Math.abs(vx)>22){
    st.grinding=true;st.dragDir=Math.sign(vx)||1;st.grindClock+=dt;
    addThrill(13*dt);
    playGrindScrape();
    if(st.grindClock>=.75){
     st.grindClock=0;
     addPopup(district.wet?'湿路拖碾':'路面刮擦',paw_x,floor_y-28,'#7cf6ff');
     speak('grind',2);
    }
   }else{
    st.grinding=false;st.grindClock=Math.max(0,st.grindClock-dt*2);
   }

   // Wave 2/3 Runner spawning & steering
   const runnersEnabled=st.mode==='endless'||WAVES[st.wave].runners;
   if(runnersEnabled){
    st.runnerTimer-=dt;
    const activeRunners=bugs.filter(b=>b&&b.alive&&b.alive()&&b.fenrirRunner).length;
    if(st.runnerTimer<=0&&activeRunners<2){
     if(promoteRunner())st.runnerTimer=st.wave>=2?5.8:7.2;
     else st.runnerTimer=1.5;
    }
    for(const b of bugs){
     if(!b||!b.alive||!b.alive()||!b.fenrirRunner||b.knocked||combat.isSuppressed(b))continue;
     b.x+=(b.fenrirExitDir||b.dir||1)*26*dt;
    }
   }

   // Wave 3 Evac Zone spawning & attraction
   const evacEnabled=st.mode==='hunt'&&WAVES[st.wave].evac;
   if(evacEnabled){
    if(!st.evacZone){
     st.evacCooldown-=dt;
     if(st.evacCooldown<=0){
      const zx=w*(0.22+Math.random()*0.56);
      st.evacZone={x:zx,age:0,max:13};
      addPopup('⚠ 临时撤离点出现',zx,floor_y-48,'#ff9b54');
      speak('evac',2);
     }
    }else{
     st.evacZone.age+=dt;
     let nearZone=null;
     for(const b of bugs){
      if(!b||!b.alive||!b.alive()||b.knocked||b.fenrirRunner||combat.isSuppressed(b))continue;
      const dx=st.evacZone.x-b.x;
      if(Math.abs(dx)<115&&Math.abs(dx)>8){
       b.x+=Math.sign(dx)*15*dt;
       if(!nearZone)nearZone=b;
      }
     }
     if(nearZone&&Math.random()<.02)spawnTinyBubble(nearZone,'evac');
     if(st.evacZone.age>=st.evacZone.max){st.evacZone=null;st.evacCooldown=6;}
    }
   }else{
    st.evacZone=null;
   }

   // Track alive -> dead (kills & Runner intercepts) and off-screen escapes
   const curAlive=new Set();
   for(const b of bugs){
    if(!b)continue;
    const isAlive=!!(b.alive&&b.alive());
    if(isAlive&&b.seen)curAlive.add(b);
    if(isAlive&&b.seen&&!st.trackedAlive.has(b)){
     st.trackedAlive.set(b,{runner:!!b.fenrirRunner,x:b.x});
    }else if(st.trackedAlive.has(b)){
     const rec=st.trackedAlive.get(b);
     rec.runner=rec.runner||!!b.fenrirRunner;
     rec.x=b.x;
     if(!isAlive){
      st.trackedAlive.delete(b);
      st.kills++;
      addThrill(3.2);
      if(rec.runner){
       st.intercepts++;
       addThrill(22);
       addPopup('⚡ 截击领跑者！',b.x,floor_y-44,'#ffd166');
       playChime(620,940,.22,.11,'triangle');
       speak('intercept',3);
      }
     }
    }
   }
   for(const [b,rec] of st.trackedAlive.entries()){
    if(!curAlive.has(b)){
     st.trackedAlive.delete(b);
     if(b.alive&&b.alive()&&(rec.runner||b.agitated)){
      st.escapes++;
      if(rec.runner)st.runnerEscapes++;
      if(rec.runner||st.escapes%4===0){
       addPopup(rec.runner?'领跑者逃脱！':'漏网逃脱',clamp(rec.x,32,w-32),floor_y-30,'#ff7676');
       speak('escape',2);
      }
     }
    }
   }

   // Multi-kill burst check after landing
   if(st.pendingStompCheck&&st.totalClock>=st.pendingStompCheck.at){
    const gained=Math.max(0,st.kills-st.pendingStompCheck.baseKills-((st.missileDowns||0)-st.pendingStompCheck.missileDowns));
    if(gained>st.maxSingleStomp)st.maxSingleStomp=gained;
    if(gained>=6){
     addThrill(Math.min(24,gained*1.8));
     addPopup(`一脚 ${gained} 连杀！`,st.pendingStompCheck.x,floor_y-46,'#5af2ff');

    }
    st.pendingStompCheck=null;
   }

   // Update timers for dialogue, tiny bubbles, and popups
   if(st.speakLeft>0){
    st.speakLeft-=dt;
    if(st.speakLeft<=0&&bubbleEl){
     bubbleEl.classList.remove('is-speaking');
     bubbleEl.setAttribute('aria-hidden','true');
     st.speakPriority=0;
    }
   }
   for(const tb of st.tinyBubbles){
    tb.age+=dt;
    if(tb.bug&&tb.bug.alive&&tb.bug.alive())tb.x=tb.bug.x;
   }
   st.tinyBubbles=st.tinyBubbles.filter(tb=>tb.age<tb.max);
   for(const p of st.popups){p.age+=dt;p.y-=18*dt;}
   st.popups=st.popups.filter(p=>p.age<p.max);

   if(!quality.compact || st.totalClock>=nextHudAt)updateHudDom();
  };

  const baseDrawStains=draw_stains;
  draw_stains=function(){
   baseDrawStains.apply(this,arguments);
   if(!active||tr)return;
   if(roadMaterials.marks.length&&setupMechanicalAtlas()){
    const savedAlpha=alpha,savedFlip=hflip;
    hflip=false;
    for(const m of roadMaterials.marks){
     const x=m.worldX-cameraX(), age=combat.clock-m.at;
     const width=m.kind==='crack'?paw.width*(.65+m.force*.29):24+m.force*16;
     if(x+width<0||x-width>w)continue;
     alpha=Math.max(0,(1-age/(m.kind==='crack'?6.5:8))*.81);
     const cell=m.kind==='crack'?2:m.kind==='robot'?1:0;
     sprite_scaled(['fenrir-p9-mechanical',cell*64,128,64,64],x-width*.5,m.y-10,width,20);
    }
    alpha=savedAlpha;hflip=savedFlip;
   }
  };

  // WebGL Floor pass extension: hover target ring & Wave 3 evac zone
  const fnOldFloor=window.xlDrawImpactFloorPass;
  window.xlDrawImpactFloorPass=function(){
   if(typeof fnOldFloor==='function')fnOldFloor();
   if(!active||pause||tr||typeof xlFloorGfx==='undefined'||!xlFloorGfx.ready())return;
   if(paw_state<3&&paw_y>h*.34){
    const near=st.lockCount>=2;
    xlFloorGfx.drawTargetGuide(paw_x,floor_y-1,paw.width*(near?.88:.66),near||st.overdrive);
   }
   if(st.evacZone){
    const pulse=.5+.5*Math.sin(st.evacZone.age*7);
    xlFloorGfx.drawRallyFloorZone(st.evacZone.x,floor_y-1,.4+.6*pulse);
   }
  };

  function drawOverdrive(){
   const full=fullEffects(), now=combat.clock;
   const road=floor_y-1;
   paintCombatInset(!full,now);
   occ.save();
   drawFilm();
   for(const crack of combat.cracks){
    const x=crack.worldX-cameraX(), reach=crack.width*(.34+crack.force*.3);
    if(x+reach<0||x-reach>w)continue;
    const age=now-crack.at;
    occ.globalAlpha=Math.min(.9,(3.6-age)/1.6);
    if(full&&age<.48){
     occ.globalAlpha=(1-age/.48)*.85;
     for(let i=0;i<7;i++){
      const dx=(i-3)*(8+age*56),dy=4+age*(52+(i%3)*21)-140*age*age;
      occ.fillStyle=i%2?'#83959f':'#4b5157';
      occ.beginPath();occ.moveTo(x+dx,road-dy);
      occ.lineTo(x+dx+3,road-dy+2.5);occ.lineTo(x+dx-1,road-dy+3);occ.fill();
     }
    }
    if(age<.22){
     occ.globalAlpha=(1-age/.22)*.85;
     occ.fillStyle='#ffe1a3';
     for(let toe=-1;toe<=1;toe++)occ.fillRect(x+toe*crack.width*.16-5,road-2,10,2);
    }
   }
   const emp=combat.emp;
   if(emp){
    const u=Math.min(1,(now-emp.at)/.48);
    occ.globalAlpha=1-u;
    occ.strokeStyle='#74ecff';occ.lineWidth=full?2:1;
    occ.beginPath();occ.ellipse(emp.x,road,Math.max(1,emp.radius*(full?u:1)),full?2+9*u:7,0,0,Math.PI*2);occ.stroke();
   }
   if(st.overdrive){
    const elapsed=7-st.overdriveLeft, cx=paw_x+paw.width*.19, cy=Math.max(16,paw_y-paw.width*.74);
    occ.globalAlpha=full?director.core*(.76+.14*Math.sin(now*9)):.65;
    occ.fillStyle='#6df4ff';
    occ.beginPath();occ.ellipse(cx,cy,elapsed<.22&&full?9:5,elapsed<.22&&full?6:3,0,0,Math.PI*2);occ.fill();
    occ.fillStyle='#ff925d';
    occ.fillRect(cx-11,cy+6,3,1.25);occ.fillRect(cx+9,cy+6,3,1.25);
    if(full&&elapsed<.5){
     occ.globalAlpha=1-elapsed*2;
     occ.strokeStyle='#6df4ff';occ.lineWidth=1;
     occ.beginPath();occ.arc(cx,cy,5+elapsed*79,0,Math.PI*2);occ.stroke();
    }
    if(paw_state<3&&paw_y_velo>85&&paw_y>h*.35){
     const y=paw_y-7;
     occ.globalAlpha=.8;occ.strokeStyle='#ffe1a3';occ.lineWidth=1.4;
     for(let toe=-1;toe<=1;toe++){
      const x=paw_x+toe*paw.width*.16;
      occ.beginPath();occ.moveTo(x-toe*3,y-12);occ.lineTo(x,y);occ.stroke();
     }
    }
   }
   if(combat.cooldown>0){
    const age=1.25-combat.cooldown;
    occ.globalAlpha=.32*(1-age/1.25);occ.fillStyle='#c0e4ed';
    for(let i=0;i<(full?4:2);i++){
     occ.beginPath();occ.ellipse(paw_x+12+i*5,Math.max(15,paw_y-paw.width*.7)-(full?age*(8+i*3):0),3+age*7,2+age*4,0,0,Math.PI*2);occ.fill();
    }
   }
   if(full){
    let sparks=0;
    for(const b of bugs){
     if(!b?.fenrirMechanical || !b.seen || now-(b.fenrirHitAt??-1)>.22)continue;
     const t=(now-b.fenrirHitAt)/.22, y=b.y-b.z-7;
     occ.globalAlpha=(1-t)*.9;occ.fillStyle='#ffb46e';
     for(let j=0;j<4;j++)occ.fillRect(b.x+(j-1.5)*(3+9*t),y-t*(5+j*3),1.6,1.6);
     if(++sparks>=8)break;
    }
   }
   let arcs=0;
   for(const b of bugs){
    if(!b?.seen||!combat.isSuppressed(b))continue;
    const y=b.y-b.z-3, zig=full?Math.sin(now*31+b.x)*3:0;
    occ.globalAlpha=.85;occ.strokeStyle=b.fenrirMechanical?'#ffe5a6':'#7cf5ff';occ.lineWidth=1;
    occ.beginPath();occ.moveTo(b.x-6,y-3);occ.lineTo(b.x+zig,y-6);occ.lineTo(b.x-1,y);occ.lineTo(b.x+6,y-3);occ.stroke();
    if(++arcs>=(full?18:5))break;
   }
   for(const m of combat.missiles){
    if(m.age<m.delay)continue;
    occ.lineWidth=2;
    for(let i=0;full&&i<m.trail.length-1;i++){
     occ.globalAlpha=.4*(1-i/m.trail.length);occ.strokeStyle='#acc6d2';
     occ.beginPath();occ.moveTo(m.trail[i].x,m.trail[i].y);occ.lineTo(m.trail[i+1].x,m.trail[i+1].y);occ.stroke();
    }
    const speed=Math.hypot(m.vx,m.vy)||1;
    occ.globalAlpha=1;occ.strokeStyle='#72f8ff';
    occ.beginPath();occ.moveTo(m.x-m.vx/speed*9,m.y-m.vy/speed*9);occ.lineTo(m.x,m.y);occ.stroke();
    occ.fillStyle='#f1f9f8';occ.fillRect(m.x-1.5,m.y-1.5,3,3);
   }
   for(const burst of combat.bursts){
    const u=(now-burst.at)/.42;
    occ.globalAlpha=1-u;occ.strokeStyle='#ffb872';occ.lineWidth=2;
    occ.beginPath();occ.arc(burst.x,burst.y,full?3+24*u:10,0,Math.PI*2);occ.stroke();
    if(full)for(let i=0;i<6;i++){
     const a=i*Math.PI/3;
     occ.fillStyle=i%2?'#ffd08b':'#92f5ff';
     occ.fillRect(burst.x+Math.cos(a)*27*u,burst.y+Math.sin(a)*17*u,2,2);
    }
   }
   occ.restore();
  }

  // 2D overlay pass: Runner diamonds, Evac Zone tag, Hover lock readout, Tiny panic bubbles, Chinese tactical popups, Overdrive frame
  const fnOldDraw=draw;
  draw=function(){
   fnOldDraw();
   if(!active||pause||tr)return;
   const sx=(typeof quality!=='undefined'&&quality.displayScaleX)||sc,sy=(typeof quality!=='undefined'&&quality.displayScaleY)||sc;
   occ.save();occ.setTransform(sx,0,0,sy,0,0);

   drawOverdrive();

   // Overdrive cyan-gold edge pulse
   if(st.overdrive&&fullEffects()){
    const p=.14+.07*Math.sin(st.totalClock*12);
    const vg=occ.createRadialGradient(w/2,h*.55,w*.30,w/2,h*.55,w*.70);
    vg.addColorStop(0,'rgba(40,228,255,0)');
    vg.addColorStop(1,`rgba(40,228,255,${p.toFixed(3)})`);
    occ.fillStyle=vg;occ.fillRect(0,0,w,h);
   }

   // Hover lock count badge on road
   if(paw_state<3&&st.lockCount>0&&paw_y>h*.36){
    const txt=`锁定 ${st.lockCount}`;
    occ.font='700 9px "Microsoft YaHei",sans-serif';
    occ.textAlign='center';occ.textBaseline='middle';
    const bw=occ.measureText(txt).width+10;
    occ.globalAlpha=.86;
    occ.fillStyle='#071926d8';occ.fillRect(paw_x-bw/2,floor_y-18,bw,12);
    occ.strokeStyle=st.overdrive?'#ffd166':'#44e7ff';occ.lineWidth=.8;occ.strokeRect(paw_x-bw/2,floor_y-18,bw,12);
    occ.fillStyle=st.overdrive?'#ffe58f':'#8cf6ff';occ.fillText(txt,paw_x,floor_y-12);
   }

   // Wave 2/3 Runner markers
   occ.font='700 8px "Microsoft YaHei",sans-serif';occ.textAlign='center';
   for(const b of bugs){
    if(!b||!b.alive||!b.alive()||!b.fenrirRunner)continue;
    const rx=b.x,ry=floor_y-22-(b.z||0);
    occ.globalAlpha=.95;occ.fillStyle='#ff6b4a';
    occ.beginPath();occ.moveTo(rx,ry+5);occ.lineTo(rx-4,ry);occ.lineTo(rx+4,ry);occ.closePath();occ.fill();
    occ.fillStyle='#ffe2c8';occ.fillText('领跑',rx,ry-2);
   }

   // Wave 3 Evac Zone tactical brackets
   if(st.evacZone){
    const zx=st.evacZone.x,pulse=.6+.4*Math.sin(st.evacZone.age*7);
    occ.globalAlpha=.85*pulse;occ.strokeStyle='#ff9b54';occ.lineWidth=1.1;
    occ.strokeRect(zx-26,floor_y-13,52,11);
    occ.fillStyle='#ffd2a8';occ.font='700 8px "Microsoft YaHei",sans-serif';occ.textAlign='center';
    occ.fillText('撤离集结点',zx,floor_y-16);
   }

   // Tiny panic micro-bubbles
   if(st.tinyPanicOn&&st.tinyBubbles.length){
    occ.font='600 8px "Microsoft YaHei",sans-serif';occ.textAlign='center';occ.textBaseline='middle';
    for(const tb of st.tinyBubbles){
     const fade=Math.min(1,(tb.max-tb.age)/.35)*Math.min(1,tb.age/.12);
     if(fade<=.02)continue;
     const tw=occ.measureText(tb.text).width+9;
     const bx=clamp(tb.x,tw/2+4,w-tw/2-4),by=tb.y-tb.age*6;
     occ.globalAlpha=fade*.92;
     occ.fillStyle='#0c151fe6';occ.fillRect(bx-tw/2,by-6.5,tw,13);
     occ.strokeStyle='#ff8a6b99';occ.lineWidth=.7;occ.strokeRect(bx-tw/2,by-6.5,tw,13);
     occ.fillStyle='#f6ece4';occ.fillText(tb.text,bx,by);
    }
   }

   // Chinese tactical popups (replacing English stat spam)
   if(st.popups.length){
    occ.font='700 10px "Microsoft YaHei",sans-serif';occ.textAlign='center';occ.textBaseline='middle';
    for(const p of st.popups){
     const fade=Math.max(0,1-p.age/p.max);
     occ.globalAlpha=fade;
     occ.fillStyle='#030c14cc';occ.fillText(p.text,p.x+1,p.y+1);
     occ.fillStyle=p.color;occ.fillText(p.text,p.x,p.y);
    }
   }

   occ.restore();
  };

  updateHudDom();
 })();
}
