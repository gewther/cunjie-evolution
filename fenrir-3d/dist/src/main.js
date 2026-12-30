import {strollPose} from './palmStroll.js';
import {pressureInput} from './pressure.js';
import {embodiment,strollCamera,pickupCamera,hazardCamera,pinnedCamera,intimateCamera} from './embodiment.js';
import {handRig} from './handRig.js';
import {pickupPose} from './pickupPlayer.js';
import {helmet} from './immersion.js';
import {film,signalDialogue,footsteps} from './finale.js';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {escapeGame,sheetFrameGate} from './escape.js';
import {viewerControls} from './controls.js';
import {frameUnder} from './under.js';
import {fitHardware} from './hardware.js';
import {fitJaw} from './jaw.js';
import {initialMarks} from './spatter.js';
import {arrival,shouldPlay} from './arrival.js';
import {initialMap} from './horizon.js';
import {skyPose} from './skyEcho.js';
import {corona} from './corona.js';
import {pulseField} from './pulse.js';
import {stampControls} from './stamps.js';
import {courier} from './courier.js';
import {episode} from './episode.js';
import {storyActs,addStoryEntries} from './storyActs.js';
import {cinemaDirector,addCinemaEntry} from './director.js';
import {storyLocation} from './storyStage.js';
import {readComplicity} from './complicity.js';
import {face,stops} from './nightShift.js';
import {actorView} from './actorView.js';
import {photoMode} from './photo.js';
import {mischief} from './mischief.js';
import {linkage,legView} from './linkage.js';
import {finish} from './finish.js';
import {graphics,footShadows,resolution} from './graphics.js';
import {plumes} from './plume.js';
import {foley,listener} from './foley.js';
import {scuffs,sweepSole} from './scuff.js';
import {hunt} from './hunt.js';
import {voices} from './voices.js';
import {dialogue} from './radio.js';
import {bodyRig,installPanel} from './body.js';
import {createMotion} from './motion.js';
import { navigation } from './navigation.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildRainyCityScene } from './environment.js';
import { createPostFX } from './postfx.js';

const chapter=new URLSearchParams(location.search).get('story');
const cgMode=new URLSearchParams(location.search).get('cg')==='lastbus';
const cgExport=cgMode&&new URLSearchParams(location.search).get('export')==='1';
const dark=chapter==='blackout';
const interactiveAct=chapter==='promise'||chapter==='verdict';
const shortStory=dark||chapter==='lights'||interactiveAct||cgMode;
addStoryEntries(document.getElementById('panel'));
addCinemaEntry(document.getElementById('panel'));
let story=null,escape=null,hands,bodyView,carryCamera,hazardCam,pinCam,intimateCam,strollCam;
const escaping=chapter==='escape'||chapter==='contact';
const MODEL_URL = './assets/fenrir_v3_rigged_web.glb';

// Camera scale presets calibrated to real world coordinates (Fenrir faces +Z, 0..30.02m tall)
const CAMERA_PRESETS = {
  leftLeg:{side:1},rightLeg:{side:-1},
  wide: {
    pos: new THREE.Vector3(11.2, 11.0, 45.0),
    target: new THREE.Vector3(0.0, 14.0, 0.0),
    fov: 45,
    label: '30m 全景',
  },
  eye: {
    pos: new THREE.Vector3(-11.2, 1.70, 29.4),
    target: new THREE.Vector3(-0.2, 12.2, 0.2),
    fov: 57,
    label: '1.7m 人眼仰视',
  },
  low: {
    pos: new THREE.Vector3(-7.4, 0.30, 29.0),
    target: new THREE.Vector3(-0.6, 10.2, 0.4),
    fov: 63,
    label: '0.3m 贴地机位',
  },
  sole: {
    pos: new THREE.Vector3(0, .42, 11.8),
    target: new THREE.Vector3(0, 6.8, 2.3),
    fov: 62,
    label: '足底特写',
  },
};

const canvas = document.getElementById('sceneCanvas');
const telemetryEl = document.getElementById('telemetryReadout');
const loadOverlay = document.getElementById('loadOverlay');
const loadProgress = document.getElementById('loadProgress');
const loadText = document.getElementById('loadText');
const scalePinsEl = document.getElementById('scalePins');
const scrubRange = document.getElementById('scrubRange');
const scrubFill = document.getElementById('scrubFill');
const pauseBtn = document.getElementById('pauseBtn');
const pauseGlyph = document.getElementById('pauseGlyph');
const speedBtn = document.getElementById('speedBtn');
const toggleScaleBtn = document.getElementById('toggleScaleBtn');
const toggleRainBtn = document.getElementById('toggleRainBtn');
const toggleReflectBtn = document.getElementById('toggleReflectBtn');

let renderer;
try { renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
}); } catch (error) {
  loadText.textContent = "无法启动 WebGL 2，请使用支持硬件加速的浏览器打开。";
  throw error;
}
const mobile = matchMedia('(pointer: coarse)').matches;
renderer.setDrawingBufferSize(innerWidth,innerHeight,1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const postFX = createPostFX(renderer);
postFX.resize(innerWidth,innerHeight,1);

const scene = new THREE.Scene();
const unit = new THREE.Group();
const ankles=[],footPoints=[],previousY=[0,0];
const tailPoint=new THREE.Vector3();
let tailTip=null;
scene.add(unit);
let motion,rig,field,patrolling=false,updateLinkage,hardware;
let size={height:30,scale:1,foot:1};
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.08, 600);

const closeup=legView();
let legCamera=0,sunKit;
const query=new URLSearchParams(location.search);
let previewSun=!escaping&&!shortStory&&query.get('form')==='corona'&&query.get('view')!=='hero'&&query.get('combat')!=='1';
function legPose(side){
  return closeup(unit,ankles[side>0?0:1],side,size,camera.aspect);
}
function getPresetPose(key) {
  const base = CAMERA_PRESETS[key];
  if(base.side)return legPose(base.side);
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if(key==='wide'&&field?.far)return skyPose(unit,aspect,size);
  const pos = base.pos.clone();
  const target = base.target.clone();
  let fov = base.fov;
  if (key === 'wide' && aspect < 0.82) {
    // Pull wide hero camera slightly further back on narrow portrait phones so 30m silhouette clears top & dock HUD
    const zoomOut = THREE.MathUtils.clamp(0.66 / aspect, 1.10, 1.38);
    pos.sub(target).multiplyScalar(zoomOut).add(target);
    pos.y = Math.max(2.0, pos.y - 1.2);
    fov = 48;
  }
  if(key==='wide'&&(field?.active||previewSun)){
    // Reserve the swept wing span even before ignition, so the camera
    // never snaps during a combo. Manual orbit still takes precedence.
    target.y=15.6;
    pos.z=Math.max(pos.z,49.5,Math.min(83,33.6/aspect));
    pos.x=8.5;
  }
  const ratio=size.height/30;
  if(key==='sole'){
    pos.multiplyScalar(size.scale);
    target.multiplyScalar(size.scale);
  }else{
    pos.multiplyScalar(ratio);
    target.multiplyScalar(ratio);
    if(key!=='wide')pos.y=base.pos.y;
    if(key==='wide' && ratio>1){
      // Keep the camera on the street when the standard offset would cross a facade.
      pos.x=Math.min(12,pos.x);
    }
  }
  if(key==='sole'||(key==='wide'&&field?.active))pos.applyQuaternion(unit.quaternion);
  pos.add(unit.position);
  if(key==="sole") target.applyQuaternion(unit.quaternion);
  target.add(unit.position);
  return { pos, target, fov };
}

const initWide = getPresetPose('wide');
camera.fov = initWide.fov;
camera.position.copy(initWide.pos);
camera.updateProjectionMatrix();

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(initWide.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI * 0.88; // Allow genuine upward look from 0.3m & 1.7m street level
controls.minDistance = 4.2;
controls.maxDistance = 95.0;
controls.update();

const actSet=interactiveAct?storyLocation(chapter):null;
const env = buildRainyCityScene(scene,renderer,actSet?.reflection??actSet?.witness);
const contacts=footShadows(scene,env.wear.heightAt);

// Setup 2D floating scale callout elements
const pinNodes = env.scaleAnchors.map((anchor) => {
  const el = document.createElement('div');
  el.className = `scale-pin${anchor.isMecha ? ' is-mecha' : ''}`;
  el.innerHTML = `<span class="pin-pip"></span><span>${anchor.label}</span><strong>${anchor.value}</strong>`;
  scalePinsEl.appendChild(el);
  return { anchor, el };
});

// State
const state = {
  unit,
  mixer: null,
  actions: {},
  activeName: 'Idle_Breathing',
  paused: false,
  speed: 1.0,
  scrubbing: false,
  prevStompNorm: 0,
  shakePower: 0,shakeAge:0,
  shakeOffset: new THREE.Vector3(),
  camLerp: {
    active: false,
    progress: 0,
    duration: 0.72,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    startFov: 44,
    endFov: 44,
  },
  cars:env.traffic.flow.cars,
  surface:env.wear.heightAt,
  showScale: true,
  showRain: true,
  showReflect: true,
};

let soleCamera=false,framedWide=true;
const soleAim=new THREE.Vector3();
controls.addEventListener('start', () => {
  soleCamera=false;legCamera=0;framedWide=false;
  state.camLerp.active = false;
});

function setActiveButton(selector, attrName, activeValue) {
  document.querySelectorAll(selector).forEach((btn) => {
    const match = btn.getAttribute(attrName) === activeValue;
    btn.classList.toggle('is-active', match);
    btn.setAttribute('aria-pressed', String(match));
  });
}

const voice=voices(document.getElementById('speech'),document.getElementById('temper'));
const radio=dialogue(voice);
const moodLight={暴怒:new THREE.Color(0xff2410),冷酷:new THREE.Color(0x647eff),傲慢:new THREE.Color(0xb458ff)};
document.addEventListener('visibilitychange',()=>voice.pause(document.hidden||state.paused));
const photos=photoMode(canvas,camera,unit);
const hero=shortStory||escaping?null:courier(scene,env.wear.heightAt);
state.hero=hero;
const ward=document.getElementById('ward');
const nav = navigation({camera, controls, canvas, state, transitionToPreset});
function transitionToPreset(key) {
  const preset = CAMERA_PRESETS[key];
  if(!preset||(preset.side&&ankles.length<2))return;
  nav.leave();
  legCamera=preset.side||0;
  soleCamera=key==='sole';framedWide=key==='wide';
  setActiveButton('.cam-btn', 'data-cam', key);

  const pose = getPresetPose(key);
  const l = state.camLerp;
  l.active = true;
  l.progress = 0;
  l.startPos.copy(camera.position);
  l.endPos.copy(pose.pos);
  l.startTarget.copy(controls.target);
  l.endTarget.copy(pose.target);
  l.startFov = camera.fov;
  l.endFov = pose.fov;
  // Cut across opposite viewpoints instead of travelling through the rig.
  if(key==='wide'&&l.startPos.clone().sub(unit.position).dot(l.endPos.clone().sub(unit.position))<0){
    camera.position.copy(pose.pos);controls.target.copy(pose.target);
    camera.fov=pose.fov;camera.updateProjectionMatrix();
    l.active=false;
  }

  if(soleCamera){
    patrol(false);
    command('heavy');
  }
}

function playAnimation(name, fadeSec = 0.36) {
  if (!state.actions[name]) return;
  motion?.cancel();
  hunting(false);
  patrol(false);
  const next = state.actions[name];
  const prev = state.actions[state.activeName];
  if (prev && prev !== next) {
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    prev.crossFadeTo(next, fadeSec, true);
  } else {
    next.play();
  }
  state.activeName = name;
  state.scrubbing = false;
  state.prevStompNorm = 0;
  setActiveButton('.anim-btn', 'data-anim', name);
}

const marks=document.getElementById('marks');
const incident=document.getElementById('incidents');
const crowd=env.pedestrians;
const repair=document.getElementById('repair');
const damageStats=document.getElementById('damageStats');
function showStats(){
  const {steps,deaths,escaped}=crowd.stats;
  const {depth,damaged,shattered}=env.wear;
  damageStats.textContent='最深压痕 '+Math.round(depth*100)+' cm'+(state.plaza?'':' · 受损 '+damaged+' 栋 · 破窗 '+shattered+' 栋');
  repair.textContent=state.plaza?'修复广场':'修复街区';
  repair.disabled=!depth&&!damaged&&!env.carDamage;
  incident.textContent='行人 '+(crowd.people.length-deaths)+' / '+crowd.people.length+' · 落脚 '+steps+' · 死亡 '+deaths+' · 脱险 '+escaped+' 次';
}
let savedMarks;
try{savedMarks=localStorage.getItem('fenrir.marks');}catch{}
let markMode=initialMarks(savedMarks,query.get('marks'));
function applyMarks(){
  crowd.setMarks(markMode);
  marks.textContent='血迹 · '+({boost:'强化',on:'标准',off:'关'})[markMode];
  marks.title='点击切换血迹强度';
}
applyMarks();
marks.onclick=()=>{
  markMode=({boost:'off',off:'on',on:'boost'})[markMode];
  applyMarks();
  try{localStorage.setItem('fenrir.marks',markMode);}catch{}
};
document.getElementById('views').addEventListener('click',showStats);
document.addEventListener('pointerup',e=>{
  const btn=e.target?.closest?.('button');
  if(btn&&!btn.closest('#actHUD'))setTimeout(()=>btn.blur(),0);
});
showStats();
const fx=scuffs(scene,env.wear.heightAt);
const mist=plumes(scene,mobile);
repair.onclick=()=>{
  env.restoreStreet();env.wear.reset();fx.clear();mist.clear();showStats();
  renderer.shadowMap.needsUpdate=true;
};
const sound=foley(document.getElementById("foley"),document.getElementById("crowdSound"));
function scrape(foot,from,to,first,stroke,g){
  const k=size.scale*size.foot;
  const toe=foot.getObjectByName(foot.name==='FootL'?'ToesL':'ToesR').getWorldPosition(new THREE.Vector3());
  const wet=state.night&&(env.rainGroup.visible||env.pooled(to.x,to.z));
  const hits=sweepSole(from,to,toe,stroke,g,size,crowd,fx,wet);
  if(hits)showStats();
  const reverse=stroke.kind==='roll'&&g>=.55&&!stroke.second;
  if(first||reverse){
    if(reverse)stroke.second=true;
    sound(listener(camera,to),stroke.power*(reverse?.66:1),{slide:true,wet,pull:stroke.kind==='pull'});
  }
  if(first&&wet)radio.grind();
  if(from.distanceTo(to)>.004*k){
    state.shakePower=Math.max(state.shakePower,.09*stroke.power*listener(camera,to).vibration);
  }
}
function mechanism(cue){
  sound(listener(camera,unit.position),.9,{cue});
}
function impact(foot,power,event){
  const point=foot.getWorldPosition(new THREE.Vector3());
  const toe=foot.getObjectByName(foot.name==='FootL'?'ToesL':'ToesR').getWorldPosition(new THREE.Vector3());
  if(event==='under'){
    if(escape){
      point.addScaledVector(toe.clone().sub(point).setY(0).normalize(),1.55*size.foot*size.scale);
      env.wear.hit(point,power,unit.rotation.y,size.foot*size.scale);
      fx.hit(point,power*size.scale,true);
      mist.emit(point,unit.rotation.y,size.scale,power,true,quality.level,false);
    }
    if(state.under?.hits){
      point.copy(state.under.landing);
      fx.hit(point,power*size.scale,env.rainGroup.visible);
      mist.emit(point,unit.rotation.y,size.scale,power,env.rainGroup.visible,quality.level,state.plaza);
    }
    sound(listener(camera,point),1,{landing:true,wet:env.rainGroup.visible});
    env.triggerStompWave(point.x,point.z,power*size.scale);
    return {hits:0};
  }
  const hits=crowd.strike(point,toe,size.scale,size.foot,size.toe||1,false,power);
  const yaw=Math.atan2(toe.x-point.x,toe.z-point.z);
  const length=size.scale*size.foot;
  point.x+=1.5*length*Math.sin(yaw);
  point.z+=1.5*length*Math.cos(yaw);
  hero?.impact(point,power,size.scale);
  const splash=crowd.peace&&env.rainGroup.visible;
  const wet=state.night&&(env.rainGroup.visible||env.pooled(point.x,point.z));
  if(!shortStory&&!state.plaza&&env.contactCar(point.x,point.z,1.95*length))carAlarm(point,.75);
  const broken=!splash&&env.wear.hit(point,power,yaw,length);
  // Each pad deforms its own patch. Mix one sound and recoil for a paired landing.
  const pair=event==='leap'&&foot.name==='FootL';
  showStats();
  env.triggerStompWave(point.x,point.z,power*Math.min(5,size.scale*size.foot));
  if(!pair)radio.step(power,env.pedestrians.near(point.x,point.z,17*size.scale),hits);
  const spatial=listener(camera,point);
  state.shakeAge=0;
  // V71 weight reads through chassis settle, sole contact & spray, not violent camera jitter.
  const recoil=Math.min(.30,power*.32*spatial.vibration*Math.sqrt(size.height/30));
  state.shakePower=event==='leap'?Math.max(state.shakePower,recoil):recoil;
  if(!pair)sound(spatial,power,{wet,broken,hits,plaza:state.plaza,landing:event==='leap'||event==='rage'&&power>1.2});
  if(event==='brake')mist.emit(point,yaw,length,power,wet,quality.level,state.plaza);
  const spray=wet&&env.pooled(point.x,point.z);
  if(power>=.5||spray||(wet&&power>=.14))mist.emit(point,yaw,length,Math.max(power,.26),wet,quality.level,state.plaza);
  if(power>=.5)fx.hit(point,power*length,wet,splash);
  return {hits};
}
const marker=new THREE.Mesh(new THREE.RingGeometry(.83,1.01,32),
  new THREE.MeshBasicMaterial({color:0xff5013,toneMapped:false}));
marker.rotation.x=-Math.PI/2;
marker.visible=false;
scene.add(marker);
let brain=null;
const funBtn=document.getElementById('fun');
function carAlarm(point,gain){
  sound(listener(camera,point),gain,{cue:'alarm'});
  brain?.hear?.(point);
  if(brain&&!brain.peace&&!brain.playful)radio.streetLine(brain.temper,['hear_alarm']);
}
function makeBrain(playful){
  if(crowd.peace)return mischief(crowd.people,temper.value,()=>env.rainGroup.visible,line=>radio.quip(line));
  return hunt(crowd.people,playful,temper.value,crowd);
}
function togglePeace(){
  hunting(false);patrol(false);motion?.cancel();prepare();
  lastCommand='';repeats=0;
  crowd.peace=!crowd.peace;
  radio.peace(crowd.peace);
  funBtn.setAttribute('aria-pressed',String(crowd.peace));
  funBtn.textContent=crowd.peace?'免伤':'玩心';
  teaseBtn.textContent=crowd.peace?'逗趣':'戏弄';
  statusEl.hidden=!crowd.peace;
  if(crowd.peace)hunting(true);
};
funBtn.onclick=togglePeace;
const callBtn=document.getElementById('callUnit');
callBtn.onclick=()=>{
  if(!nav.pedestrian||!motion||state.paused||brain?.calling||motion.responding)return;
  if(!crowd.peace)togglePeace();
  if(!brain){motion.cancel();hunting(true);}
  nav.follow();
  hero?.signal();
  brain.call(hero?.root??camera);
};
const huntBtn=document.getElementById('hunt'),statusEl=document.getElementById('huntStatus');
const teaseBtn=document.getElementById('tease');
let lastBeat='',lastIntent='',supportTime=0;
const temper=document.getElementById('temper');
try{
  const t=localStorage.getItem('fenrir.temper');
  if(['bold','calm','wry'].includes(t))temper.value=t;
}catch{}
// A shared preview link must not overwrite the saved preference.
if(['bold','calm','wry'].includes(query.get('temper')))temper.value=query.get('temper');
temper.onchange=()=>{
  try{localStorage.setItem('fenrir.temper',temper.value);}catch{}
  if(brain&&!brain.playful)hunting(true);
};
document.getElementById('sprint').addEventListener('click',()=>{
  hunting(false);patrol(false);prepare();
});
document.getElementById('drive').addEventListener('click',()=>hunting(false));
function hunting(enabled,playful=false){
  if(brain&&motion?.busy)motion.cancel();
  if(brain&&!brain.peace)radio.resetMood();
  lastIntent='';
  if(enabled)nav.stopRun();
  lastBeat='';
  teaseBtn.setAttribute('aria-pressed',String(enabled&&playful));
  teaseBtn.textContent=crowd.peace?'逗趣':enabled&&playful?'停止':'戏弄';
  if(enabled){prepare();patrol(false);soleCamera=false;}
  if(enabled&&!playful){
    if(!radio.streetLine(temper.value,['takeover_start'],true))radio.intent(temper.value,'接管');
  }
  else if(Boolean(brain)!==enabled)radio.control(enabled);
  brain=enabled?makeBrain(playful):null;
  huntBtn.setAttribute('aria-pressed',String(enabled&&!playful));
  viewer.setActive(enabled&&!playful);
  statusEl.hidden=!enabled&&!crowd.peace;
  if(crowd.peace&&!enabled)statusEl.textContent='玩心 · 免伤 · 手动';
  marker.visible=false;
}
const viewer=viewerControls(query,()=>hunting(true));
huntBtn.onclick=()=>{
  const stop=brain&&!brain.playful&&!brain.peace;
  const busy=motion?.busy;
  hunting(!brain||brain.playful);
  if(stop)radio.streetLine(temper.value,busy?['action_interrupted','takeover_end']:['takeover_end'],true);
};
teaseBtn.onclick=()=>{
  if(crowd.peace){
    if(!brain)hunting(true);
    else motion?.cancel();
  }else hunting(!brain?.playful,true);
};
const autoBtn=document.getElementById('patrol');
function patrol(on){
  if(on&&brain)hunting(false);
  if(on!==patrolling)radio.control(on);
  patrolling=on;
  autoBtn.setAttribute('aria-pressed',String(on));
  autoBtn.textContent=on?'停巡':'巡行';
}
function prepare(){
  if(state.activeName!=='Idle_Breathing')playAnimation('Idle_Breathing',.15);
  if(state.paused)pauseBtn.click();
}
autoBtn.onclick=()=>{
  const enabled=!patrolling;
  if(enabled)prepare();
  patrol(enabled);
};
let lastCommand='',lastAt=0,repeats=0;
const intakeButton=document.querySelector('[data-motion="devour"]');
let intakeTimer;
function intakeHint(line){
  radio.quip(line);
  intakeButton.textContent=crowd.peace?'免伤中':'靠近些';
  clearTimeout(intakeTimer);
  intakeTimer=setTimeout(()=>intakeButton.textContent='吞噬',1500);
}
function finishIntake(point){
  showStats();
  sound(listener(camera,point),.72,{corona:true});
  radio.quip('咔哒。听见锁扣的声音了吗？',true);
}
function command(kind){
  if(field.active&&(kind!=='leap'||state.paused||motion.buffered!==null))return;
  if(kind==='devour'&&crowd.peace)return intakeHint('免伤模式中，吞噬已关闭。');
  if(crowd.peace){
    const now=performance.now();
    repeats=kind===lastCommand&&now-lastAt<4000?repeats+1:1;
    lastCommand=kind;lastAt=now;
    if(repeats===3)radio.quip('第三遍了，驾驶员。要不你把这个键拆下来随身带着？');
    if(repeats===6)radio.quip('要签名就直说，不用一直按门铃。');
  }
  hunting(false);
  prepare();
  if(kind==='devour'){
    patrol(false);
    clearTimeout(intakeTimer);
    intakeButton.textContent='吞噬';
    motion?.command(kind,stamps.level,{crowd,notify:intakeHint,
      finish:finishIntake});
    return;
  }
  if(kind==='rage'||kind==='about')patrol(false);
  motion?.command(kind,stamps.level,kind==='rage'?{people:crowd.peace?[]:crowd.people}:nav.input);
}
document.getElementById('flair').onclick=()=>{
  if(!motion||shortStory)return;
  hunting(false);patrol(false);prepare();
  motion.show();
};
function onShow(label){
  radio.quip(({冲天欢呼:'看好啦！这才叫满分收场！',左右热身:'刚才那圈算热身。再来！',歪头打量:'咦？你是不是偷偷长高了一点？',招手致意:'喂，格维！往上看，再往上！'})[label]);
};
field=pulseField(scene,unit,(id,point,chain,bonus)=>{
  if(field.far)crowd.watch(point);
  if(field.drive.active)sunKit.flare();
  const spatial=listener(camera,point);
  sound(field.far?{...spatial,gain:.6,delay:0}:spatial,id===2?1:.78,{note:id,bonus});
  state.shakeAge=0;
  state.shakePower=Math.max(state.shakePower,id===2?.16:.042);
  if(id===2&&bonus)radio.quip(field.drive.ready?'听到第二声了吗？日冕也准备好啦！':'我唱第一声，你接第二声。配合得不错嘛！');
  else if(id===2&&field.drive.ready)radio.quip('充满啦！点一下过载，看我把太阳拽下来！');
  else if(id===2)radio.quip(chain>=3?'嘿，三颗全亮！跟上我的拍子了嘛。':'好，再来一圈。这回换只手起。');
});
const pulseButtons=[...document.querySelectorAll('[data-cast]')];
const hint=document.getElementById('pulseHint'),points=document.getElementById('pulsePoints');
const streak=document.getElementById('pulseStreak'),clockBar=document.getElementById('pulseClock');
let priorPeace=false,priorDrive=false;
const solarBtn=document.getElementById('solar'),solarLabel=document.getElementById('solarLabel');
const solarPreview=document.getElementById('solarPreview');

function preview(on){
  previewSun=on;
  solarPreview.setAttribute('aria-pressed',String(on));
  solarPreview.textContent=on?'收起日冕光翼':'日冕外观预览';
}
solarPreview.onclick=()=>{
  if(!sunKit||field.active||shortStory)return;
  preview(!previewSun);
  transitionToPreset('wide');
  prepare();
};
function ignite(){
  if(!field.active||state.paused||!field.drive.activate())return;
  sunKit.flare();
  sound(listener(camera,unit.position),.9,{corona:true});
  radio.quip('十二秒，跟紧啦！这回可别眨眼。');
  refreshPulse();
}
solarBtn.onclick=ignite;
function solarHud(){
  const d=field.drive;
  solarBtn.disabled=state.paused||!d.ready;
  solarBtn.classList.toggle('charged',d.ready);
  solarBtn.classList.toggle('burning',d.active);
  solarBtn.style.setProperty('--fill',(d.fraction*100).toFixed(1)+'%');
  const text=d.active?Math.ceil(d.seconds)+' 秒':d.ready?'启动':d.energy+'%';
  if(solarLabel.textContent!==text)solarLabel.textContent=text;
}
function refreshPulse(){
  if(!field.active)return;
  solarHud();
  const label=state.paused?'已暂停':field.far?field.hint:motion.buffered!==null?'已衔接':field.drive.ready?'日冕就绪':field.hint;
  resetPulse.disabled=state.paused||motion.airborne;
  if(hint.textContent!==label)hint.textContent=label;
  const score=(field.far?'远场 ':'第 ')+field.wave+' 组 · '+field.score;
  if(points.textContent!==score)points.textContent=score;
  const count=field.chain?'×'+field.chain:'';
  if(streak.textContent!==count)streak.textContent=count;
  clockBar.style.transform='scaleX('+field.remaining+')';
  pulseButtons.forEach((b,i)=>{
    const replay=field.repeatable===i;
    b.disabled=state.paused||(!replay&&(!field.ready(i)||motion.buffered!==null||motion.casting===i));
    b.classList.toggle('repeatable',replay);
    b.classList.toggle('linking',!b.disabled&&motion.linking);
    b.classList.toggle('casting',motion.casting===i);
    b.classList.toggle('buffered',motion.buffered===i);
  });
}
const rangeSwitch=document.getElementById('rangeSwitch');
function setField(far){
  shell.classList.toggle('farEcho',far);
  rangeSwitch.textContent=(far?'切换近场':'切换远场')+' · 重新计分';
  field.begin(size,far);
}
rangeSwitch.onclick=()=>{
  if(!field.active||motion.airborne)return;
  motion.cancel();setField(!field.far);
  transitionToPreset('wide');refreshPulse();
};
function combat(on,far=false){
  if(!motion||shortStory||on===field.active)return;
  if(on){
    preview(false);
    priorPeace=crowd.peace;priorDrive=nav.driving;
    hunting(false);patrol(false);motion.cancel();prepare();
    if(!document.getElementById('extras').hidden)document.getElementById('more').click();
    crowd.peace=true;radio.peace(true);
    shell.classList.add('combat');
    setField(far);
    nav.pilot(true);
    refreshPulse();
  }else{
    field.end();motion.cancel();
    crowd.peace=priorPeace;radio.peace(priorPeace);
    shell.classList.remove('combat','farEcho');
    nav.pilot(priorDrive);
    if(!priorDrive&&framedWide)transitionToPreset('wide');
    hunting(false);
  }
}
function cast(i){
  if(state.paused)return;
  if(field.repeat(i)){refreshPulse();return;}
  if(!field.ready(i)||motion.casting===i)return;
  if(motion.cast(i))refreshPulse();
}
pulseButtons.forEach((b,i)=>b.onclick=()=>cast(i));
document.getElementById('startPulse').onclick=()=>combat(true);
document.getElementById('startEcho').onclick=()=>combat(true,true);
document.getElementById('stopPulse').onclick=()=>combat(false);
const resetPulse=document.getElementById('resetPulse');
resetPulse.onclick=()=>{
  if(!field.active||state.paused||motion.airborne)return;
  motion.cancel();field.reframe();refreshPulse();transitionToPreset('wide');
};
const stamps=stampControls(document.querySelector('.hud-dock'),command);
const holdHint=document.getElementById('holdHint');
const pressControls=pressureInput(document.querySelectorAll('.hud-dock [data-motion="heavy"]'),
  ()=>!!motion&&!opening&&!escaping&&!state.under&&!shortStory&&!field.active&&!state.paused,
  ()=>command('heavy'),()=>{
    hunting(false);patrol(false);prepare();
    if(!motion.pressure)return motion.suspend();
  },handle=>{if(motion.pressure===handle)motion.cancel();});
window.addEventListener('keydown',e=>{
  if(photos.reviewing||escaping||shortStory||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(shell.classList.contains('viewActor')||shell.classList.contains('tuning')||
      e.target.matches('input,select,textarea,[contenteditable]'))return;
  if(e.code==='Escape'&&motion?.pressure&&!field.active){
    pressControls.cancel();
    if(motion.pressure)motion.cancel();
    return;
  }
  if(e.code==='KeyL'&&!field.active){
    e.preventDefault();combat(true,true);return;
  }
  if(e.code==='KeyK'){
    e.preventDefault();combat(!field.active);return;
  }
  if(field.active){
    if(e.code==='KeyR'){e.preventDefault();ignite();return;}
    const index=['KeyZ','KeyX','KeyC'].indexOf(e.code);
    if(index>=0){e.preventDefault();cast(index);}
    if(e.code==='KeyJ'){e.preventDefault();command('leap');}
    return;
  }
  if(stamps.key(e.code)){
    e.preventDefault();return;
  }
  if(nav.pedestrian&&e.code==='KeyP'&&!e.repeat&&!e.target.matches('input,select')){
    document.getElementById('shutter').click();
  }
  if(e.code==='Space' && !e.target.matches('input,button,select,a,textarea,[contenteditable]')){
    e.preventDefault();
    pressControls.down('space');
  }
});
// Wire UI Buttons
document.querySelectorAll('.anim-btn').forEach((btn) => {
  btn.addEventListener('click', () => playAnimation(btn.getAttribute('data-anim')));
});

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => transitionToPreset(btn.getAttribute('data-cam')));
});

pauseBtn.addEventListener('click', () => {
  state.paused = !state.paused;
  voice.pause(state.paused||document.hidden);
  pauseBtn.classList.toggle('is-active', state.paused);
  pauseBtn.setAttribute('aria-pressed', String(state.paused));
  pauseBtn.setAttribute('aria-label',state.paused?'继续':'暂停');
  pauseGlyph.textContent = state.paused ? '▶' : '❚❚';
});

speedBtn.addEventListener('click', () => {
  state.speed = state.speed === 1.0 ? 0.5 : 1.0;
  speedBtn.textContent = `${state.speed.toFixed(1)}x`;
  speedBtn.classList.toggle('is-active', state.speed < 1.0);
});

toggleScaleBtn.addEventListener('click', () => {
  state.showScale = !state.showScale;
  env.scaleGroup.visible = state.showScale&&!state.plaza;
  scalePinsEl.classList.toggle('is-hidden', !state.showScale);
  toggleScaleBtn.classList.toggle('is-active', state.showScale);
  toggleScaleBtn.setAttribute('aria-pressed', String(state.showScale));
});

toggleRainBtn.addEventListener('click', () => {
  state.showRain = !state.showRain;
  env.rainGroup.visible = state.showRain;
  toggleRainBtn.classList.toggle('is-active', state.showRain);
  toggleRainBtn.setAttribute('aria-pressed', String(state.showRain));
});

toggleReflectBtn.addEventListener('click', () => {
  state.showReflect = !state.showReflect;
  env.setReflectionEnabled(state.showReflect&&state.night&&quality.level>0);
  toggleReflectBtn.classList.toggle('is-active', state.showReflect);
  toggleReflectBtn.setAttribute('aria-pressed', String(state.showReflect));
});

const armor=finish();
function addArmor(mesh){
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  for(const m of materials)if(m)armor.add(m);
}
function resizeFX(level){
  postFX.resize(innerWidth,innerHeight,resolution(level,mobile,innerWidth,innerHeight,devicePixelRatio||1));
}
const quality=graphics(renderer,env,mobile,level=>{
  postFX.setDetail(level);
  armor.detail(level);
  toggleReflectBtn.disabled=level===0;
  env.setReflectionEnabled(level>0&&state.showReflect&&state.night);
},resizeFX);
if(mobile){
  state.showReflect=false;
  toggleReflectBtn.classList.remove('is-active');
  toggleReflectBtn.setAttribute('aria-pressed','false');
  env.setReflectionEnabled(false);
}
if(cgExport)postFX.setDetail(2);
document.getElementById('restart').onclick=()=>location.reload();
const place=document.getElementById('place');
document.getElementById('replayArrival').onclick=()=>{
  location.search=new URLSearchParams({map:place.value,intro:'drop'}).toString();
};
function setMap(map){
  env.restoreStreet();
  voice.stop();
  if(motion?.stroke==="devour")motion.cancel();
  fx.clear();mist.clear();state.shakePower=0;
  place.value=map;
  document.getElementById('curb').hidden=map==='day';
  crowd.clearReactions();
  nav.resetActor();
  state.plaza=map==='day';
  state.night=map==='night';
  const day=!state.night;
  postFX.setNight(state.night);
  if(brain?.playful)hunting(false);
  else if(brain)brain=makeBrain(false);
  env.daylight(state.plaza,day);
  showStats();
  env.scaleGroup.visible=state.showScale&&!state.plaza;
  env.rainGroup.visible=state.showRain&&!day;
  env.setReflectionEnabled(state.showReflect&&!day&&quality.level>0);
  renderer.shadowMap.needsUpdate=true;
  scene.fog.density=(day?.0058:.0094)/Math.max(1,size.height/30);

  document.getElementById('viewportShell').classList.toggle('day',day);
  if(motion){
    motion.cancel();
    unit.position.set(0,0,0);unit.rotation.set(0,0,0);
    if(field.active)field.begin(size,field.far);
    motion.cancel(true);
    transitionToPreset('wide');
  }
}
let map='avenue';
try{map=localStorage.getItem('fenrir.map');}catch{}
setMap(escaping||interactiveAct||cgMode?'night':initialMap(shortStory,query.get('map'),map));
if(interactiveAct||cgMode)env.setStoryStageClear(true);
place.onchange=()=>{
  radio.resetMood();
  setMap(place.value);
  try{localStorage.setItem('fenrir.map',place.value);}catch{}
};
scrubRange.addEventListener('pointerdown', () => {
  state.scrubbing = true;
});

scrubRange.addEventListener('input', () => {
  const act = state.actions[state.activeName];
  if (!act || !state.mixer) return;
  for (const [k, a] of Object.entries(state.actions)) {
    a.enabled = true;
    a.setEffectiveWeight(k === state.activeName ? 1 : 0);
  }
  const norm = parseFloat(scrubRange.value);
  const dur = act.getClip().duration || 1;
  act.time = norm * dur;
  motion?.restore();
  rig?.restore();
  state.mixer.update(0);
  scrubFill.style.width = `${(norm * 100).toFixed(1)}%`;
});

scrubRange.addEventListener('pointerup', () => {
  state.scrubbing = false;
});

scrubRange.addEventListener('pointercancel', () => {
  state.scrubbing = false;
});

scrubRange.addEventListener('change', () => {
  state.scrubbing = false;
});

// Load fenrir_v3_rigged_web.glb with local Draco WASM decoder
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/three/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

let opening=null;
function beginOpening(){
  let seen=false;
  try{seen=sessionStorage.getItem('fenrir.arrived')==='1';}catch{}
  if(!shouldPlay(query,matchMedia('(prefers-reduced-motion: reduce)').matches,seen))return false;
  const wet=env.rainGroup.visible;
  opening=arrival({scene,unit,camera,controls,shell,motion,rig,size,crowd,
    wide:()=>getPresetPose('wide'),
    cue:()=>sound(listener(camera,unit.position),.91,{incoming:true}),
    land(){
      showStats();
      for(const foot of ankles){
        const p=foot.getWorldPosition(new THREE.Vector3());
        p.y=.04;p.z+=1.5*size.scale*size.foot;
        mist.emit(p,0,size.scale*size.foot,1.25,wet,quality.level,state.plaza);
        fx.hit(p,size.scale,wet);
      }
      sound(listener(camera,unit.position),1.25,{wet,landing:true,plaza:state.plaza});
      renderer.shadowMap.needsUpdate=true;
    }
  });
  try{sessionStorage.setItem('fenrir.arrived','1');}catch{}
  return true;
}
// The courier is optional for loading the city. Keep eye-level controls
// available even if its separate asset fails to decode.
const directHero=new URLSearchParams(location.search).get('view')==='hero';
let fallen=null,cgCourier=null;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
if(hero||escaping||cgMode)gltfLoader.loadAsync('./assets/courier07.glb').then(gltf=>{
  if(cgMode){
    cgCourier=gltf.scene;
    cgCourier.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true;}});
    story?.setCourier?.(cgCourier);
    return;
  }
  fallen=new THREE.Group();
  const suit=hero?cloneRig(gltf.scene):gltf.scene;
  suit.position.y=-.935;
  suit.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true;}});
  fallen.add(suit);fallen.visible=false;scene.add(fallen);
  if(!hero)return;
  hero.bind(gltf.scene);
  nav.ready();
}).catch(error=>{
  console.warn('Courier unavailable; using eye view',error);
  if(!nav.pedestrian)document.getElementById('walk').textContent='行人';
});
gltfLoader.load(
  MODEL_URL,
  (gltf) => {
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        // Crucial for large animated SkinnedMesh limbs lifting overhead in low closeups
        if (obj.isSkinnedMesh) obj.frustumCulled = false;
        addArmor(obj);
      }
    });
    fitJaw(model);
    hardware=fitHardware(unit,model,armor,env.reflector);
    armor.detail(quality.level);
    unit.add(model);
    tailTip=unit.getObjectByName("Tail_05");
    if(escaping)unit.position.set(0,0,-10);
    if(interactiveAct){
      unit.position.set(actSet.unit[0],0,actSet.unit[1]);unit.rotation.y=actSet.yaw;
      env.rainGroup.visible=true;
    }else if(shortStory){
      unit.position.set(2,0,stops[0].park);
      unit.rotation.y=face(stops[0]);
    }
    for(const name of ['FootL','FootR']){
      const foot=unit.getObjectByName(name);
      if(foot){ankles.push(foot);footPoints.push(new THREE.Vector3());}
    }
    unit.add(env.reactorLight);
    rig=bodyRig(unit);
    sunKit=corona(unit,env.reactorLight);

    const mixer = new THREE.AnimationMixer(model);
    state.mixer = mixer;
    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      state.actions[clip.name] = action;
    }

    if (state.actions.Idle_Breathing) {
      state.actions.Idle_Breathing.play();
    } else if (gltf.animations[0]) {
      const fallbackName = gltf.animations[0].name;
      state.actions[fallbackName].play();
      state.activeName = fallbackName;
    }

    const panel=document.getElementById('bodyPanel');
    function frameEditor(){
      const w=innerWidth,h=innerHeight;
      if(panel.hidden || nav.pedestrian) camera.clearViewOffset();
      else if(w<=650 && w<=h)camera.setViewOffset(w,h,0,h*.14,w,h);
      else if(h<=540 && w>h)camera.setViewOffset(w,h,panel.offsetWidth/2,0,w,h);
      else camera.clearViewOffset();
    }
    new MutationObserver(frameEditor).observe(panel,{attributes:true,attributeFilter:['hidden']});
    window.addEventListener('resize',frameEditor);
    installPanel(values=>{
      const previousHeight=size.height;
      motion?.cancel();
      rig.resize(shortStory||escaping?null:values,dimensions=>{
        size=dimensions;
        state.height=size.height;
        motion=createMotion(unit,impact,dimensions,scrape,env.wear.heightAt);
      });
      env.reactorLight.position.y=19.6+size.rise;
      const ratio=size.height/30;
      controls.maxDistance=Math.max(95,120*ratio);
      controls.minDistance=Math.min(4.2,4.2*size.scale);
      scene.fog.density=(state.night?.0094:.0058)/Math.max(1,ratio);
      const pin=pinNodes.find(p=>p.anchor.isMecha);
      pin.anchor.pos.y=size.height-.2*ratio;
      pin.el.lastElementChild.textContent=size.height.toFixed(1)+'m';
      if(!nav.pedestrian && size.height!==previousHeight){
        const pose=getPresetPose('wide');
        soleCamera=false;legCamera=0;framedWide=true;
        state.camLerp.active=false;
        camera.position.copy(pose.pos);
        camera.fov=pose.fov;
        camera.updateProjectionMatrix();
        controls.target.copy(pose.target);
        setActiveButton('.cam-btn','data-cam','wide');
      }
    });
    // Optional detail streams separately so the player can move immediately.
    gltfLoader.loadAsync('./assets/linkage.glb')
      .then(extra=>{
        updateLinkage=linkage(unit,model,extra.scene,env.wear.heightAt);
        // linkage() also attaches the ten-joint SoleTreads skin.
        extra.scene.traverse(obj=>{if(obj.isSkinnedMesh)addArmor(obj);});
        armor.detail(quality.level);
      })
      .catch(err=>console.warn('Lower limb details unavailable',err));
    loadProgress.style.width = '100%';
    loadText.textContent = '30M 骨骼模型就绪';
    if(escaping){
      shell.classList.add('escaping');
      document.getElementById('escapeHUD').hidden=false;
      state.escape=true;radio.peace(true);
      escape=escapeGame(THREE,scene,env,unit,nav,sound,mixButton,{
        free:chapter==='contact',temper,voice,fallen:()=>fallen,
        get reduced(){return reducedMotion.matches||query.has('reduced');}
      });
      scene.add(camera);
      hands=handRig(unit);
      bodyView=embodiment(camera,scene,(cue,power)=>sound(headset,power,
        cue==='impact'?{wet:true,broken:true}:{cue,wet:true}),document.getElementById('visor'));
      carryCamera=pickupCamera(unit,hands);
      strollCam=strollCamera(unit,hands,(cue,power)=>sound(headset,power,{cue,wet:true}));
      hazardCam=hazardCamera(unit,scene,document.getElementById('visor'),
        (cue,power)=>sound(headset,power,{cue,wet:true}));
      intimateCam=intimateCamera(unit,(cue,power)=>sound(headset,power,{cue,wet:true}));
      pinCam=pinnedCamera(unit,(cue,power)=>sound(headset,power,{cue,wet:true}));
      // Reuse the hardware layer excluded from the planar reflection.
      for(const part of [hands.hands.L,hands.hands.R,bodyView.arms,bodyView.legs,hazardCam.car])part.mesh.layers.set(29);
      window.__V75_DEBUG__={
        setState(name){
          if(!escape.snapshot(name))return false;
          unit.position.set(0,0,-10);unit.rotation.set(0,0,0);
          motion.cancel(true);rig.restore();mixer.setTime(0);
          state.shakePower=0;state.shakeOffset.setScalar(0);
          if(fallen)fallen.visible=false;
          renderTick(0);return true;
        },
        openArchive(){escape.ui.archive.show();return true;},
        closeArchive(){escape.ui.archive.close();return true;}
      };
    }else if(cgMode){
      crowd.peace=true;radio.peace(true);
      env.setStoryStageClear(true);
      if(cgExport){
        renderer.setDrawingBufferSize(innerWidth,innerHeight,1);
        env.setDetail(2);
        env.setReflectionEnabled(true);
      }
      story=cinemaDirector({scene,env,unit,camera,controls,state,sound,voice,mist,quality,
        pose:(side,point,lift)=>motion.storyFoot(side,point,lift),
        rehome:()=>motion.cancel(true),
        courierModel:cgCourier,exportMode:cgExport});
      if(cgExport){
        renderer.setAnimationLoop(null);
        renderTick(0);
        window.__CG_READY__=true;
      }
    }else if(interactiveAct){
      crowd.peace=true;radio.peace(true);
      env.setStoryStageClear(true);
      story=storyActs({chapter,scene,env,unit,camera,nav,state,sound,voice,canvas,mist,quality,
        pose:(side,point,lift)=>motion.storyFoot(side,point,lift),
        reduce:()=>query.has('reduced')||reducedMotion.matches});
    }else if(shortStory){
      crowd.peace=true;radio.peace(true);
      story=episode({dark,scene,env,unit,camera,nav,state,sound,canvas});
    }else if(query.get('combat')==='1')combat(true,query.get('range')==='far');
    else if(query.get('view')==='last')lastStart.click();
    else if(query.get('view')==='under')underStart.click();
    else if(directHero){
      nav.startActor();
      if(query.get('greet')==='1'&&!crowd.peace)togglePeace();
    }
    else if(previewSun)preview(true);
    else if(!beginOpening()&&!viewer.begin()&&state.night)radio.enter();
    requestAnimationFrame(() => loadOverlay.classList.add('is-done'));
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.min(96, Math.max(10, Math.round((xhr.loaded / xhr.total) * 100)));
      loadProgress.style.width = `${pct}%`;
      loadText.textContent = `加载 30M 机甲资产 ${pct}% (${(xhr.loaded / 1048576).toFixed(2)} MB)`;
    }
  },
  (err) => {
    console.error('[FenrirViewer] GLB Load Failed:', err);
    loadText.textContent = `模型加载失败: ${err?.message || err}`;
  },
);

// Responsive resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  quality.resize();
  resizeFX(quality.level);
  if(framedWide&&!nav.pedestrian){
    const pose=getPresetPose('wide');
    state.camLerp.active=false;
    camera.position.copy(pose.pos);controls.target.copy(pose.target);
    camera.fov=pose.fov;camera.updateProjectionMatrix();
  }
});

// Helper vector for 2D projection
const projVec = new THREE.Vector3();

function updateScalePins() {
  if (!state.showScale||nav.pedestrian||!bodyPanel.hidden) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const { anchor, el } of pinNodes) {
    if(soleCamera&&anchor.isMecha){el.style.opacity="0";continue;}
    if(state.plaza&&!anchor.isMecha&&anchor.id!=='ped'){el.style.opacity='0';continue;}
    projVec.copy(anchor.pos);
    if(anchor.isMecha)projVec.applyQuaternion(unit.quaternion).add(unit.position);
    projVec.project(camera);
    if (projVec.z > 1 || projVec.z < -1) {
      el.style.opacity = '0';
      continue;
    }
    const sx = (projVec.x * 0.5 + 0.5) * w;
    const sy = (-projVec.y * 0.5 + 0.5) * h;
    if (sx < 14 || sx > w - 118 || sy < 62 || sy > h - 102) {
      el.style.opacity = '0';
      continue;
    }
    el.style.opacity = '1';
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - 12).toFixed(1)}px, 0)`;
  }
}

// Render loop via THREE.Timer (r187)
const timer = new THREE.Timer();
timer.connect(document);

const bodyPanel=document.getElementById('bodyPanel');
const shell=document.getElementById('viewportShell');
const underStart=document.getElementById('underStart'),underHUD=document.getElementById('underHUD');
const underPause=document.getElementById('underPause'),underLabel=document.getElementById('underLabel');
const lastStart=document.getElementById('lastStart'),signal=document.getElementById('lastSignal');
const pulseRead=document.getElementById('pulseRead'),lastWords=document.getElementById('lastWords');
const headset={gain:1,delay:0,pan:0,cutoff:4800};
const underAudio=document.getElementById("underAudio"),mixButton=document.getElementById("foley");
function syncAudio(){underAudio.textContent=mixButton.getAttribute("aria-pressed")==="true"?"关声音":"开声音";}
underAudio.onclick=async()=>{await mixButton.onclick();syncAudio();};
function monitor(v){
  const a=v.elapsed*2;
  const steps=Math.floor(footsteps(v.clock));
  if(steps>v.steps&&v.lane>0&&!state.paused){
    v.steps=steps;
    sound(headset,1,{cue:'shoe',wet:env.rainGroup.visible});
  }
  const bpm=Math.round(77+Math.min(a,14)*5);
  if(!v.contact&&v.clock>=v.nextBeat&&!state.paused){
    v.nextBeat=v.clock+60/bpm;
    sound(headset,1,{cue:'heart'});
  }
  const label=v.contact?'—  BPM':bpm+'  BPM';
  if(pulseRead.textContent!==label)pulseRead.textContent=label;
  const [at,speaker,text]=signalDialogue(v.clock);
  const speech=speaker==='调度台'?radio.dispatch(text):text;
  const line=v.dead?'信使 07 · 格维 · 已死亡':speaker?speaker+' ｜ '+speech:text;
  if(lastWords.textContent!==line){
    lastWords.textContent=line;
    voice.stop();
    if(speaker&&!v.dead&&v.clock-at<.6)voice.speak(speech,speaker!=='芬里尔');
  }
  signal.style.setProperty('--shade',(v.elapsed>8.2?.28:Math.min(.99,a/14)).toFixed(2));
  const red=Math.min(1,Math.max(0,(v.elapsed-5.65)/.95))*Math.max(0,Math.min(1,(8.18-v.elapsed)/1.38));
  signal.style.setProperty('--red',(red*.66).toFixed(2));
  if(v.elapsed>=11&&!v.landed){
    v.landed=true;sound(listener(camera,v.landing),.25,{wet:env.rainGroup.visible});
    if(env.rainGroup.visible)mist.emit(v.landing,v.yaw,.42,.26,true,quality.level,false);
  }
  if(v.contact&&!v.lost){
    v.lost=true;sound(headset,1,{cue:'signal'});
  }
}
function leaveUnder(){
  if(!state.under)return;
  if(escaping){location.search='?map=night';return;}
  if(state.under.fatal)voice.stop();
  else sound(headset,1,{streetMask:0});
  if(state.under.start)unit.position.copy(state.under.start);
  motion.cancel();
  if(fallen)fallen.visible=false;
  canvas.style.filter='';
  state.under=null;
  if(state.paused)pauseBtn.click();
  shell.classList.remove('underView');underHUD.hidden=true;
  signal.hidden=true;signal.classList.remove('ended');
  canvas.style.opacity='';
  nav.release();
}
underStart.onclick=()=>beginUnder(false);
lastStart.onclick=()=>beginUnder(true);
function beginUnder(fatal){
  if(!motion||opening||field.active||shortStory||state.under)return;
  hunting(false);patrol(false);motion.cancel();prepare();
  const view=motion.underfoot(nav.clear,fatal);
  if(!view){(fatal?lastStart:underStart).textContent='空间不足 · 请移至开阔处';return;}
  underStart.textContent='脚下视角 · 第一人称免伤';
  lastStart.textContent='最后的信号 · 死亡结局';
  signal.hidden=!fatal;
  underHUD.classList.toggle("fatal",fatal);
  lastWords.textContent=pulseRead.textContent='';
  view.nextBeat=0;
  syncAudio();
  state.under=view;
  nav.stage(view);
  shell.classList.add('underView');underHUD.hidden=false;
  underPause.textContent='暂停';
};
document.getElementById('underExit').onclick=leaveUnder;
underPause.onclick=()=>{
  if(escaping&&state.under?.dead){location.reload();return;}
  if(state.under?.dead){leaveUnder();beginUnder(true);return;}
  pauseBtn.click();underPause.textContent=state.paused?'继续':'暂停';
};
window.addEventListener('keydown',e=>{
  if(!state.under||e.ctrlKey||e.metaKey||e.altKey||e.code==='Tab'||e.code==='Enter')return;
  e.stopImmediatePropagation();e.preventDefault();
  if(e.repeat)return;
  if(e.code==='Escape')leaveUnder();
  if(e.code==='Space')underPause.click();
},true);
const menuPanel=document.getElementById('panel');
const drawActor=actorView(renderer,shell);
const sheetFrame=sheetFrameGate();
let hudTime=1,lastBusy=false;
function renderTick(forcedDt=null){
  const exportTick=forcedDt!==null;
  if(!exportTick&&document.hidden)return;
  if(!exportTick)timer.update();
  if(!exportTick&&photos.reviewing)return;
  const raw=exportTick?forcedDt:timer.getDelta();
  if(state.under?.dead)return;
  if(!exportTick&&drawActor(Math.min(raw,.1)))return;
  const locked=!!escape?.run.locked;
  if(!exportTick&&!sheetFrame(locked,raw))return;
  if(!exportTick)quality.frame(raw,!!motion&&!opening&&!state.paused&&!locked);
  const slow=escape?.run.hunt.nearMiss>.22&&!reducedMotion.matches;
  const dt = locked?0:Math.min(Math.max(raw, 0), 0.1)*(slow?.62:1);
  if(opening){
    if(opening(dt)){
      const wet=env.rainGroup.visible;
      env.reactorLight.intensity=armor.update(dt,wet,false,0,state.night);
      if(unit.position.y<1){
        ankles.forEach((foot,i)=>foot.getWorldPosition(footPoints[i]));
        if(tailTip)tailTip.getWorldPosition(tailPoint);
        contacts(ankles,footPoints,size,!state.night,tailTip?tailPoint:null);
      }
      // Keep traffic and bystanders moving without treating the drop as AI input.
      env.traffic.update(dt,crowd.people,[],null,size.scale);
      crowd.update(dt,unit.position,[],size.scale,state.plaza?null:env.traffic.flow,wet,camera,env.reflector.visible);
      fx.update(dt);mist.update(dt,camera);env.updateAtmosphere(dt,controls.target);
      if(!state.plaza)env.sightline(camera.position,controls.target,true);
      updateLinkage?.(camera,quality.level,false);
      hardware?.update(camera,quality.level,dt,env.reactorLight.color,0,null,state.night);
      postFX.render(scene,camera,{reducedEffects:false});
      return;
    }
    opening=null;renderer.shadowMap.needsUpdate=true;
    if(!viewer.begin()&&state.night)radio.enter();
  }
  hudTime+=dt;
  const refresh=hudTime>=1/24;
  if(refresh)hudTime=0;

  // Subtract previous frame shake so OrbitControls state stays pure
  if (state.shakeOffset.lengthSq() > 0) {
    camera.position.sub(state.shakeOffset);
    controls.target.sub(state.shakeOffset);
    state.shakeOffset.set(0, 0, 0);
  }

  // Camera preset transition
  if (state.camLerp.active) {
    const l = state.camLerp;
    l.progress = Math.min(1, l.progress + dt / l.duration);
    const ease = 1 - Math.pow(1 - l.progress, 3);
    camera.position.lerpVectors(l.startPos, l.endPos, ease);
    controls.target.lerpVectors(l.startTarget, l.endTarget, ease);
    const nextFov = THREE.MathUtils.lerp(l.startFov, l.endFov, ease);
    if (Math.abs(camera.fov - nextFov) > 0.01) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
    if (l.progress >= 1) l.active = false;
  }

  story?.advance(state.paused?0:dt);
  if (!cgMode && !nav.update(dt,brain?.calling||motion?.responding)) controls.update();
  story?.inspect?.(dt);
  escape?.tick(dt);
  if (camera.position.y < 0.22) camera.position.y = 0.22;

  motion?.restore();
  rig?.restore();
  const input=nav.input;
  if(Math.hypot(input.turn,input.forward)>.12 && !state.paused){
    if(state.activeName!=='Idle_Breathing')prepare();
    if(brain)hunting(false);
    if(patrolling)patrol(false);
  }
  // Advance rigged GLB animations
  const act = state.actions[state.activeName];
  if (state.mixer && act && !state.paused && !state.scrubbing) {
    state.mixer.update(dt * state.speed);
    const dur = act.getClip().duration || 1;
    const norm = (act.time % dur) / dur;
    if(refresh&&!lastBusy&&!shell.classList.contains('driving')){
      scrubRange.value=norm.toFixed(3);
      scrubFill.style.width=(norm*100).toFixed(1)+'%';
    }

    // Trigger rainy puddle shockwave & micro ground thud at Stomp frame ~70 (norm ~ 0.76)
    if (state.activeName === 'Step_Stomp_SoleReveal') {
      if (state.prevStompNorm < 0.76 && norm >= 0.76) {
        impact(unit.getObjectByName("FootR"),1);

      }
      state.prevStompNorm = norm;
    }
  }

  rig?.apply();
  if(motion){
    const old=unit.position.clone();
    if(!nav.pedestrian&&brain?.calling)brain.dismiss();
    input.brain=escape?.run??story?.brain??brain;
    input.plaza=state.plaza;
    input.onShow=onShow;
    input.onMechanism=mechanism;input.onIntake=finishIntake;
    input.onReaction=radio.reaction;
    input.scripted=!!shortStory;
    input.observer=nav.pedestrian?hero?.position:null;
    const step=state.paused||state.scrubbing||escape?.run.locked?0:dt*state.speed;
    if(field.active){
      const previous=field.wave;
      field.advance(step);
      if(field.far&&previous!==field.wave&&framedWide)transitionToPreset('wide');
      input.onPulse=field.sample;
      input.overdrive=field.drive.active;
      input.far=field.far;
    }
    input.brain?.observe?.(step,input.observer,unit.position,size.scale);
    if(escape){
      const {contact:c,snapshot}=escape.run;
      const p=c.pickup||c.stroll;
      input.reduced=reducedMotion.matches||query.has('reduced');
      for(const side of ['L','R'])hands.setPose(side,p?.side===side?(c.stroll?strollPose:pickupPose)(p,input.reduced):{});
      hands.update(quality.level,p?.side,snapshot?Infinity:step);
      if(p)input.handTilt=hands.hands[p.side].tilt;
    }
    motion.update(step,input,patrolling,state.actions.Idle_Breathing?.getEffectiveWeight()??0);
    if(escape?.run.snapshot==='down_brace')motion.storyFoot('L',new THREE.Vector3(2.29,0,-3.4),3.15);
    story?.animate?.();
    if(!state.under?.fatal)radio.emotion(step,motion.stroke==='rage',!!shortStory||field.active||!!story);
    if(field.active)field.follow();
    if(refresh){stamps.show(motion.stroke);refreshPulse();}
    if(nav.pedestrian){
      if(refresh)photos.cue(motion.photoPose);
      const busy=brain?.calling||motion.responding;
      const label=busy?(motion.responding?'回应中':'已呼叫'):brain?.retake?'补拍':'呼叫';
      if(callBtn.textContent!==label)callBtn.textContent=label;
      if(callBtn.disabled!==(busy||state.paused))callBtn.disabled=busy||state.paused;
    }
    if(brain?.done){
      hunting(false);
      radio.intent(temper.value,'完成');
    }
    if(crowd.peace){
      const text='玩心 · 免伤 · '+(brain?.status||(patrolling?'巡行':'手动'));
      if(statusEl.textContent!==text)statusEl.textContent=text;
    }else if(brain){
      const beat=motion.sceneBeat;
      const taunt=brain.takeLine?.();
      if(taunt)radio.taunt(brain.temper,taunt);
      if(beat!==lastBeat){if(!taunt)radio.scene(beat);lastBeat=beat;}
      if(!brain.playful&&lastIntent!==brain.status){
        lastIntent=brain.status;
        if(!taunt){
          radio.intent(brain.temper,lastIntent);
          const events=[];
          if(lastIntent==='巡视')events.push('bored_patrol');
          if(lastIntent==='收步'&&brain.marked)events.push('first_notice');
          if(lastIntent==='冲锋'&&brain.marked?.panic>0)events.push('spotted_fleeing');
          if(['巡视','跨步','转向'].includes(lastIntent)&&!state.plaza){
            if(env.rainGroup.visible)events.push('rain');
            if(env.reflector.visible)events.push('admire_reflection');
            if(env.traffic.flow.phase==='stop')events.push('observe_traffic_light');
            if(env.traffic.flow.cars.some(c=>Math.hypot(c.x-unit.position.x,c.z-unit.position.z)<12))events.push('observe_car');
            events.push('observe_building','scale_reflection','monologue','sudden_idea');
          }
          if(events.length)radio.streetLine(brain.temper,events);
        }
      }
      const target=brain.marked;
      marker.visible=!target?.locked&&!!target&&!target.dead;
      if(marker.visible){marker.position.copy(target.root.position);marker.position.y=.055;}
      const label=(brain.playful?'戏弄':radio.mood||temper.selectedOptions[0].textContent)+' · '+(beat||(motion.grinding?'碾压':motion.raisedFoot?'重踏':brain.status))+'  /  剩余 '+(crowd.people.length-crowd.stats.deaths);
      if(statusEl.textContent!==label)statusEl.textContent=label;
    }
    if(lastBusy!==motion.busy){lastBusy=motion.busy;shell.classList.toggle('moving',lastBusy);}
    if(!nav.pedestrian){
      const shift=old.sub(unit.position).negate();
      camera.position.add(shift);
      controls.target.add(shift);
      if(state.camLerp.active){
        const l=state.camLerp;
        for(const v of [l.startPos,l.endPos,l.startTarget,l.endTarget])v.add(shift);
      }
    }
  }
  // Keep the ground-level preset aimed at the loaded foot. Manual orbit takes priority.
  if(nav.pedestrian){soleCamera=false;legCamera=0;}
  if(legCamera){
    const pose=legPose(legCamera);
    const l=state.camLerp;
    if(l.active){
      l.endPos.copy(pose.pos);
      l.endTarget.copy(pose.target);
    }else{
      const follow=1-Math.exp(-dt*15);
      camera.position.lerp(pose.pos,follow);
      controls.target.lerp(pose.target,follow);
      camera.lookAt(controls.target);
    }
  }
  if(soleCamera && motion?.raisedFoot){
    motion.raisedFoot.getWorldPosition(soleAim);
    soleAim.add(new THREE.Vector3(0,.24,1.55*size.foot).multiplyScalar(size.scale).applyQuaternion(unit.quaternion));
    // Acquire the lifting foot during the transition, before it leaves
    // the narrow horizontal field of view on portrait displays.
    if(state.camLerp.active)state.camLerp.endTarget.copy(soleAim);
    else controls.target.lerp(soleAim,1-Math.exp(-dt*12));
    camera.lookAt(controls.target);
  }
  ankles.forEach((foot,i)=>foot.getWorldPosition(footPoints[i]));
  if(!state.paused&&!state.plaza&&!shortStory){
    if(tailTip){
      tailTip.getWorldPosition(tailPoint);
      if(tailPoint.y<1.55&&env.contactCar(tailPoint.x,tailPoint.z,.5,true))
        carAlarm(tailPoint,.62);
    }
    for(let i=0;i<footPoints.length;i++){
      const p=footPoints[i],gate=5*size.scale;
      if(env.rainGroup.visible&&previousY[i]>gate&&p.y<=gate){
        env.air(p.x,p.z);
        mist.emit(p,unit.rotation.y,size.scale,.42,true,quality.level,false);
      }
      previousY[i]=p.y;
    }
  }
  if(state.under&&!motion.busy){
    if(!state.under.fatal||!state.under.contact)leaveUnder();
    else if(!state.under.dead){
      state.under.dead=true;
      signal.classList.add('ended');
      underPause.textContent='重试';
    }
  }
  if(hero){
    nav.settle(state.paused||state.scrubbing?0:dt*state.speed,ankles,footPoints,size);
    const hidden=!nav.pedestrian||!hero.shield;
    if(ward.hidden!==hidden)ward.hidden=hidden;
  }
  // Camera impact thud decay
  if (state.shakePower > 0.002) {
    // A short vertical jolt followed by a damped, lower-frequency sway.
    const s=state.shakePower,t=state.shakeAge;
    state.shakeOffset.set(
      Math.sin(32*t)*s*.23,
      -Math.cos(47*t)*s*.58,
      Math.sin(24*t)*s*.16
    );
    camera.position.add(state.shakeOffset);
    controls.target.add(state.shakeOffset);
    if(!state.paused&&!state.scrubbing){
      state.shakeAge+=dt*state.speed;
      state.shakePower*=Math.exp(-6.8*dt*state.speed);
    }
  } else {
    state.shakePower = 0;
  }

  const effectDt=state.paused||state.scrubbing?0:dt*state.speed;
  sunKit?.update(effectDt,previewSun||field.drive.active,motion?.running);
  env.reactorLight.intensity=armor.update(effectDt,env.rainGroup.visible,motion?.running,sunKit?.strength,state.night);

  if(radio.mood&&!sunKit?.strength&&!field.active&&!shortStory&&!story){
    env.reactorLight.color.lerp(moodLight[radio.mood],.92);
    if(radio.mood==='暴怒')env.reactorLight.intensity*=1.6;
  }
  if(tailTip)tailTip.getWorldPosition(tailPoint);
  if(unit.visible)contacts(ankles,footPoints,size,!state.night,tailTip?tailPoint:null);
  else contacts([],[],size,!state.night,null);
  // Sample the planted sole between impacts, without replaying step effects.
  if(!state.paused&&!state.scrubbing&&motion?.running){
    supportTime+=dt*state.speed;
    if(supportTime>=.1){
      supportTime%=.1;
      const foot=motion.supportFoot;
      const ankle=foot.getWorldPosition(new THREE.Vector3());
      const toe=foot.getObjectByName(foot.name==='FootL'?'ToesL':'ToesR').getWorldPosition(new THREE.Vector3());
      if(crowd.strike(ankle,toe,size.scale,size.foot,size.toe||1,true,.56))showStats();
    }
  }else supportTime=0;
  if(state.paused||escape?.run.locked)crowd.reframe(camera,env.reflector.visible);
  else{
    const flow=state.plaza?null:env.traffic.flow;
    env.traffic.update(dt*state.speed,crowd.people,footPoints,hero?.position??(nav.pedestrian?camera.position:null),size.scale);
    if(!shortStory&&!escaping)crowd.courierApproach(nav.pedestrian?(hero?.position??camera.position):null,readComplicity());
    const pleading=(interactiveAct||cgMode)?false:crowd.update(dt*state.speed,unit.position,footPoints,size.scale,flow,env.rainGroup.visible,camera,env.reflector.visible);
    if(pleading&&!state.under?.fatal)radio.appeal();
    if(!state.under?.fatal&&!escaping&&!story&&refresh&&flow&&nav.pedestrian&&menuPanel.hidden){
      radio.remember();
      radio.street(hero?.position??camera.position,crowd.people,flow,env.rainGroup.visible);
    }
    if(!menuPanel.hidden && incident.dataset.escaped!==String(crowd.stats.escaped)){incident.dataset.escaped=String(crowd.stats.escaped);showStats();}
    const raised=motion?.raisedFoot;
    const foot=raised && footPoints[ankles.indexOf(raised)];
    if(!state.under?.fatal)radio.tick(dt,foot && foot.y>10*size.scale,foot && env.pedestrians.near(foot.x,foot.z,12*size.scale),state.showRain&&state.night);
  }
  if(!state.paused&&!state.scrubbing){
    fx.update(dt*state.speed);
    env.wear.update(dt*state.speed);
  }
  if(state.under){
    const v=state.under;
    const label=frameUnder(v,footPoints[ankles.indexOf(v.foot)],size.scale,
      env.wear.heightAt(v.point.x,v.point.z),camera,controls.target,canvas);
    if(v.transition){
      const t=Math.min(1,v.elapsed/.85),weight=1-t*t*(3-2*t);
      camera.position.lerp(v.transition.origin,weight);
      camera.quaternion.slerp(v.transition.rotation,weight);
      camera.getWorldDirection(controls.target).multiplyScalar(6).add(camera.position);
      if(t===1)v.transition=null;
    }
    if(v.fatal){
      monitor(v);
      film(v,fallen,size.scale,env.wear.heightAt(v.point.x,v.point.z),camera,controls.target,canvas,reducedMotion.matches);
    }
    const phase=v.fatal?(v.dead?'结局':v.clock>=14.5&&v.clock<18.7?'收脚':v.clock>=18.7&&v.clock<24.5?'停步':v.clock>=24.5&&v.clock<29.5?'抬脚':v.elapsed>=12.28?'重踏 '+v.hits+'/3':v.elapsed>=11?'逼近':v.elapsed>=9.9?'坠落':v.elapsed>=8.2?'抬离':v.contact?'失联':v.elapsed<1.5?'抬脚':v.elapsed<2.5||v.elapsed>=5.5&&v.elapsed<6?'悬停':'缓降'):label;
    if(underLabel.textContent!==phase)underLabel.textContent=phase;
  }
  if(!escaping&&!shortStory){
    const banner=holdHint;
    if(motion?.pressure){
      banner.hidden=false;
      const label=motion.pressure.held?'悬压 · 松开落脚　Esc 取消':'下压 · Esc 取消';
      if(banner.textContent!==label)banner.textContent=label;
    }else banner.hidden=true;
  }
  if(escape){
    const run=escape.run,h=run.hunt;
    const reduced=reducedMotion.matches||query.has('reduced');
    escape.shadow();
    helmet(run,camera,env.wear.heightAt(run.player.x,run.player.z),canvas,reduced);
    if(run.snapshot){
      const down=run.snapshot==='down_brace',boots=run.snapshot==='boots_radio';
      camera.position.set(down?2.29:0,down?.31:1.7,down?.98:-1);
      camera.rotation.set(down?1.04:boots?-1.31:.34,down?.09:0,down&&!reduced?.28:0,'YXZ');
      run.yaw=.095;run.pitch=.34;
    }else escape.ui.render(camera,canvas,dt);
    unit.updateMatrixWorld(true);
    carryCamera(camera,run,canvas,reduced);
    strollCam?.(camera,run,canvas,reduced);
    hazardCam?.render(camera,run,canvas,reduced,dt);
    pinCam?.(camera,run,canvas,reduced);
    intimateCam?.(camera,run,canvas,reduced);
    const intimate=run.contact.intimate;
    if(intimate?.mode==='inspect'&&intimate.heat>.4)
      env.reactorLight.intensity*=1+.45*(intimate.heat-.4);
    bodyView.update(dt,run,reduced,!!run.snapshot);
    camera.getWorldDirection(controls.target).multiplyScalar(6).add(camera.position);
    if((run.contact.pickup?.temper==='bold'||run.contact.hazard?.kind==='reactor')&&!reduced)
      env.reactorLight.intensity*=run.contact.hazard?.kind==='reactor'?2.6:1.4+.5*Math.sin(run.contact.pickup.time*12);
    sound(headset,1,{streetMask:run.locked||run.contact.ending&&run.contact.post<.8?0:1,roof:h.inside?1:0});
    if(h.inside&&!h.attack.hiss){
      sound(headset,1,{cue:'pressure'});h.attack.hiss=true;
    }
  }else if(state.under&&!state.under.fatal){
    const view=state.under,covered=view.time>1.45&&view.time<6.95;
    sound(headset,1,{streetMask:state.paused||!state.night?0:1,roof:covered?1:0});
    if(covered&&!state.paused&&view.time>=view.nextBeat){
      sound(headset,1,{cue:'heart'});view.nextBeat=view.time+.52;
    }
  }
  mist.update(effectDt,camera);
  env.updateAtmosphere(effectDt, controls.target);
  if(refresh){camera.updateMatrixWorld();updateScalePins();}

  // Live metric altitude telemetry
  const eyeH = Math.max(0.05, camera.position.y).toFixed(2);
  if(refresh&&!mobile){
    const label='EYE '+eyeH+'m · '+size.height+'m UNIT';
    if(telemetryEl.textContent!==label)telemetryEl.textContent=label;
  }

  if(!state.plaza&&!cgMode)env.sightline(camera.position,controls.target,!nav.pedestrian,camera.aspect<1?.28:.12);
  updateLinkage?.(camera,unit.visible?quality.level:0,unit.visible&&(!!legCamera||soleCamera||cgMode));
  const hardwareMood=escape?.run.contact.hazard?.kind==='reactor'?'暴怒':radio.mood;
  hardware?.update(camera,quality.level,effectDt,env.reactorLight.color,sunKit?.strength,hardwareMood,state.night,motion?.running,motion?.braking);
  story?.render(effectDt);
  if(exportTick)renderer.shadowMap.needsUpdate=true;
  postFX.render(scene,camera,{reducedEffects:escaping&&(reducedMotion.matches||query.has('reduced'))});
  story?.capture?.();
  if(photos.pending)photos.capture(motion?.photoPose,brain);
}
if(!cgExport)renderer.setAnimationLoop(() => renderTick(null));
window.__CG_RENDER_FRAME__=(dt=1/60)=>{
  if(dt>0)story?.api?.step(dt);
  renderTick(dt);
  return {time:story?.api?.time??0,shot:story?.api?.shot?.id??''};
};

// Expose verification hooks cleanly for debugging & automated checks
Object.assign(window, {
  renderer,
  scene,
  camera,
  controls,
  __FENRIR_VIEWER__: {
    state,
    playAnimation,
    transitionToPreset,
  },
});
