import * as T from 'three';
import {crowd} from './crowd.js';
import {addRouteMap} from './district.js';
import {appealPose} from './appeal.js';
import {footsteps} from './finale.js';

const V=T.Vector3,clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const easeOut=t=>1-(1-clamp(t,0,1))**3;
const easeInOut=t=>smooth(t);
const fixedAudio={gain:.82,delay:0,pan:0,cutoff:7400};

export const CG_DURATION=180;

// 20 authored shots spanning 00:00 - 03:00 (4 acts), calibrated to fenrir-3d V71 coordinates.
export const SHOTS=[
  // Act I: Normal urban order (00:00 - 00:40)
  {id:'S01',act:1,start:0,end:9,label:'水洼与雨圈',
   posA:[-4.8,.25,16.4],posB:[-4.4,.25,13.6],tgtA:[-2.2,.18,6.5],tgtB:[-1.8,.22,4.5],fovA:40,fovB:38},
  {id:'S02',act:1,start:9,end:17,label:'空公交站棚',
   posA:[-6.3,1.52,12.2],posB:[-6.4,1.52,11.9],tgtA:[-11.2,1.55,6.8],tgtB:[-11.2,1.55,6.8],fovA:45,fovB:45},
  {id:'S03',act:1,start:17,end:25,label:'街口绿灯与双闪',
   posA:[4.6,1.70,19.4],posB:[3.8,1.70,18.9],tgtA:[-5.8,1.35,7.2],tgtB:[-6.4,1.35,6.6],fovA:32,fovB:32},
  {id:'S04',act:1,start:25,end:33,label:'积水中的三十米冷白倒影',
   posA:[-2.6,.30,15.2],posB:[-2.6,.30,15.0],tgtA:[0,.45,1.2],tgtB:[0,1.25,1.2],fovA:48,fovB:48},
  {id:'S05',act:1,start:33,end:40,label:'格维过肩仰拍',
   posA:[-11.6,1.72,18.8],posB:[-11.4,1.74,18.4],tgtA:[0,14.8,1.8],tgtB:[0,15.6,1.8],fovA:56,fovB:55},

  // Act II: 30m silent patrol (00:40 - 01:22)
  {id:'S06',act:2,start:40,end:49,label:'足底十关节与液压特写',
   posA:[10.4,1.35,11.4],posB:[9.6,1.45,10.2],tgtA:[2.4,3.0,3.1],tgtB:[2.5,2.2,3.2],fovA:46,fovB:44},
  {id:'S07',act:2,start:49,end:58,label:'轿车尺度差与25m断电',
   posA:[-10.6,2.15,13.4],posB:[-8.1,2.20,12.8],tgtA:[-1.8,4.2,2.4],tgtB:[-1.4,4.8,2.2],fovA:38,fovB:38},
  {id:'S08',act:2,start:58,end:72,label:'14秒三十米连续仰摇',
   posA:[-8.6,1.70,23.2],posB:[-6.2,12.0,19.6],tgtA:[0,1.6,2.4],tgtB:[0,26.2,2.2],fovA:52,fovB:36},
  {id:'S09',act:2,start:72,end:77,label:'头胸尾分段转体',
   posA:[11.5,18.2,-9.5],posB:[12.6,18.4,-7.8],tgtA:[0,18.8,1.2],tgtB:[0,18.0,1.6],fovA:34,fovB:34},
  {id:'S10',act:2,start:77,end:82,label:'第三步与呼唤',
   posA:[-14.1,1.70,15.7],posB:[-12.9,1.70,14.8],tgtA:[-6.1,1.3,6.9],tgtB:[-2.2,15.0,1.2],fovA:58,fovB:56},

  // Act III: Promise & Verdict (01:22 - 02:26)
  {id:'S11',act:3,start:82,end:93,label:'算话：低头倾听',
   posA:[-13.5,1.72,15.2],posB:[-13.0,1.72,14.8],tgtA:[-.8,17.5,.65],tgtB:[-4.5,6.2,5.0],fovA:54,fovB:52},
  {id:'S12',act:3,start:93,end:102,label:'光学眼聚焦与复述',
   posA:[-8.8,21.5,8.4],posB:[-7.9,22.2,7.5],tgtA:[-.8,25.8,.65],tgtB:[-.8,25.6,.65],fovA:34,fovB:30},
  {id:'S13',act:3,start:102,end:113,label:'砸毁撤离车与声音真空',
   posA:[-10.8,1.55,13.4],posB:[-10.2,1.48,12.8],tgtA:[-6.7,2.1,7.7],tgtB:[-6.7,1.9,7.7],fovA:56,fovB:54},
  {id:'S14',act:3,start:113,end:122,label:'暗影支路与微光手机',
   posA:[-13.4,1.35,-6.4],posB:[-13.6,1.28,-8.8],tgtA:[-12.5,.75,-13.0],tgtB:[-12.5,.85,-13.0],fovA:42,fovB:40},
  {id:'S15',act:3,start:122,end:133,label:'悬停足底与裁判席',
   posA:[-14.2,1.25,-7.8],posB:[-14.5,1.22,-8.2],tgtA:[-11.8,2.1,-13.5],tgtB:[-11.5,2.25,-13.8],fovA:54,fovB:52},
  {id:'S16',act:3,start:133,end:141,label:'移开视线',
   posA:[-10.2,1.62,-8.8],posB:[-10.2,1.62,-8.8],tgtA:[-12.75,.95,-13.35],tgtB:[-.65,1.2,-21.1],fovA:48,fovB:46},
  {id:'S17',act:3,start:141,end:146,label:'侧影背身',
   posA:[-12.2,1.58,-6.6],posB:[-11.9,1.58,-6.8],tgtA:[-9.5,1.35,-10.2],tgtB:[-7.2,1.35,-12.0],fovA:40,fovB:40},

  // Act IV: Unobstructed dark street (02:26 - 03:00)
  {id:'S18',act:4,start:146,end:157,label:'积水倒影与归零静默',
   posA:[-9.4,.26,-10.4],posB:[-9.4,.26,-10.4],tgtA:[-12.3,.32,-13.5],tgtB:[-12.3,.22,-13.5],fovA:44,fovB:44},
  {id:'S19',act:4,start:157,end:170,label:'肩甲挡雨与独行背影',
   posA:[-12.2,8.4,-4.2],posB:[-14.0,9.8,-1.2],tgtA:[-6.4,5.8,-17.0],tgtB:[-4.0,6.8,-21.0],fovA:42,fovB:42},
  {id:'S20',act:4,start:170,end:180,label:'末班车还有两站 · 片名',
   posA:[-6.3,1.52,12.2],posB:[-6.3,1.52,12.2],tgtA:[-11.2,1.55,6.8],tgtB:[-9.4,4.2,2.5],fovA:45,fovB:45}
];

export const CUES=[
  {at:22.0,end:25.2,speaker:'调度台',text:'07，报一下位置。',mood:'whisper'},
  {at:35.2,end:39.2,speaker:'格维',text:'……他进街区了。'},
  {at:78.0,end:80.5,speaker:'格维',text:'第三步了……他让我走了。'},
  {at:80.9,end:82.4,speaker:'芬里尔',text:'格维。'},
  {at:83.2,end:86.8,speaker:'格维',text:'你刚才点头了。我只走到那辆车就撤——不叫人。'},
  {at:87.3,end:89.5,speaker:'芬里尔',text:'这么紧张干嘛。'},
  {at:89.7,end:92.8,speaker:'芬里尔',text:'我说了，这一脚不落你身上。'},
  {at:93.5,end:96.2,speaker:'调度台',text:'别回头，贴着车门进去。',mood:'whisper'},
  {at:96.8,end:99.0,speaker:'芬里尔',text:'他让你别回头。'},
  {at:99.1,end:101.8,speaker:'芬里尔',text:'可你刚才听见我叫你，还是转过来了。'},
  {at:106.7,end:109.6,speaker:'芬里尔',text:'你看。我说了，这一脚不落你身上。'},
  {at:109.8,end:112.8,speaker:'芬里尔',text:'路没了。现在，你不用赶着走了。'},
  {at:115.6,end:121.6,speaker:'路人',text:'哥们儿！你穿着信使服——你认识它对不对？帮我说句话！'},
  {at:123.0,end:126.2,speaker:'芬里尔',text:'今晚这条街，我只放一个站着走出去。'},
  {at:126.5,end:130.0,speaker:'芬里尔',text:'上次是我点头放你走。这次换你点头，格维。'},
  {at:130.3,end:132.8,speaker:'芬里尔',text:'很简单的。不用你动手。'},
  {at:133.4,end:138.6,speaker:'路人',text:'别……别点头！我手机里还有我妈刚发的消息没回——我害怕！求你了，让我走吧……'},
  {at:138.9,end:140.9,speaker:'格维',text:'我……我也得……'},
  {at:141.4,end:143.9,speaker:'路人',text:'……你看着我啊。你别转过去……'},
  {at:144.2,end:146.0,speaker:'芬里尔',text:'嗯，我懂了。'},
  {at:158.6,end:164.0,speaker:'芬里尔',text:'走吧，格维。别装没看见——这次可是你点的头。'},
  {at:165.6,end:169.4,speaker:'调度台',text:'……07。收到。位置已记录。',mood:'cold'}
];

export function shotAt(time){
  const t=clamp(time,0,CG_DURATION);
  for(const s of SHOTS)if(t>=s.start&&t<s.end)return s;
  return SHOTS[SHOTS.length-1];
}

export function cueAt(time){
  for(const c of CUES)if(time>=c.at&&time<c.end)return c;
  return null;
}

export function sampleCamera(time,outPos=new V(),outTarget=new V()){
  const s=shotAt(time);
  const raw=clamp((time-s.start)/Math.max(.001,s.end-s.start),0,1);
  // S16 uses deliberate slow gaze pan; S08 uses smooth linear-eased 30m vertical reveal.
  const u=s.id==='S16'?smooth(clamp((raw-.18)/.76,0,1)):
    s.id==='S08'?lerp(raw,easeInOut(raw),.55):easeInOut(raw);
  outPos.set(
    lerp(s.posA[0],s.posB[0],u),
    lerp(s.posA[1],s.posB[1],u),
    lerp(s.posA[2],s.posB[2],u)
  );
  outTarget.set(
    lerp(s.tgtA[0],s.tgtB[0],u),
    lerp(s.tgtA[1],s.tgtB[1],u),
    lerp(s.tgtA[2],s.tgtB[2],u)
  );
  const fov=lerp(s.fovA,s.fovB,u);
  return {shot:s,u,fov,pos:outPos,target:outTarget};
}

export function addCinemaEntry(panel){
  const a=document.createElement('a');
  a.className='nightLink';
  a.href='?map=night&cg=lastbus';
  const span=document.createElement('span');
  span.textContent='剧场 CG · 3分钟';
  a.append(span,document.createTextNode('末班车还有两站'));
  panel.insertBefore(a,panel.querySelector('a'));
}

function makeBusSignTexture(){
  if(typeof document==='undefined'||!document.createElement)return null;
  const c=document.createElement('canvas');c.width=512;c.height=160;
  const ctx=c.getContext?.('2d');
  if(!ctx||!ctx.fillText)return null;
  ctx.fillStyle='#06111c';ctx.fillRect(0,0,512,160);
  ctx.strokeStyle='#48e5ff';ctx.lineWidth=4;ctx.strokeRect(8,8,496,144);
  ctx.fillStyle='#8fdff5';ctx.font='bold 24px sans-serif';
  ctx.fillText('雨港 07 路  ·  北岸轮渡方向',26,52);
  ctx.fillStyle='#ffcf78';ctx.font='bold 46px sans-serif';
  ctx.fillText('末班车  ·  还有两站',26,118);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

function buildCourierFallback(){
  const g=new T.Group();
  const suit=new T.MeshStandardMaterial({color:0x1b2b3a,roughness:.65});
  const stripe=new T.MeshBasicMaterial({color:0xe8b24c});
  const visor=new T.MeshStandardMaterial({color:0x0c1c2a,metalness:.7,roughness:.18});
  const body=new T.Mesh(new T.BoxGeometry(.42,.74,.26),suit);body.position.y=1.12;
  const legs=new T.Mesh(new T.BoxGeometry(.36,.78,.24),suit);legs.position.y=.4;
  const pack=new T.Mesh(new T.BoxGeometry(.34,.44,.18),suit);pack.position.set(0,1.16,-.2);
  const band=new T.Mesh(new T.BoxGeometry(.44,.07,.28),stripe);band.position.y=1.12;
  const helm=new T.Mesh(new T.SphereGeometry(.17,12,10),new T.MeshStandardMaterial({color:0xd8e4ee,roughness:.32}));
  helm.position.y=1.63;
  const glass=new T.Mesh(new T.BoxGeometry(.22,.1,.14),visor);glass.position.set(0,1.62,.1);
  g.add(body,legs,pack,band,helm,glass);
  return g;
}

function cinemaHud(exportMode){
  const css=document.createElement('style');
  css.textContent=`
#viewportShell.cg-mode>:not(#sceneCanvas,#cgHUD,#loadOverlay){display:none!important}
#cgHUD{position:absolute;inset:0;z-index:12;pointer-events:none;color:#eef7ff;font-family:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
#cgHUD .cgBar{position:absolute;left:0;right:0;background:#02050a;transition:height .25s ease}
#cgHUD .cgBar.top{top:0;height:min(7.5vh,58px)}
#cgHUD .cgBar.bot{bottom:0;height:min(7.5vh,58px)}
#cgHUD.clean .cgControls,#cgHUD.clean .cgMeta{opacity:0;pointer-events:none}
#cgHUD .cgMeta{position:absolute;top:calc(10px + var(--safe-top,0px));left:14px;display:flex;gap:8px;align-items:center;
  font-size:13px;letter-spacing:.06em;color:#bfe8f8;text-shadow:0 2px 4px #000}
#cgHUD .cgControls{position:absolute;top:calc(8px + var(--safe-top,0px));right:12px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:auto}
#cgHUD button,#cgHUD a{min-height:36px;padding:4px 10px;border:1px solid #6ba6c466;border-radius:7px;
  background:#07131fe6;color:#eef7ff;font:inherit;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}
#cgHUD .cgSub{position:absolute;left:50%;bottom:calc(min(8vh,62px) + 12px);transform:translateX(-50%);
  max-width:min(92vw,700px);padding:8px 16px;border-radius:6px;background:#040c14d8;
  border-left:3px solid #68e0f5;font-size:clamp(14px,2.8vmin,20px);line-height:1.45;text-align:center;
  text-shadow:0 2px 4px #000;white-space:pre-wrap}
#cgHUD .cgSub:empty{display:none}
#cgHUD .cgCorner{position:absolute;left:18px;bottom:calc(min(8vh,62px) + 12px);font-size:13px;letter-spacing:.14em;
  color:#9ad9ee;opacity:.85;text-shadow:0 2px 4px #000}
#cgHUD .cgCorner:empty{display:none}
#cgHUD .cgScrub{position:absolute;left:14px;right:14px;bottom:8px;display:flex;align-items:center;gap:10px;pointer-events:auto;z-index:2}
#cgHUD.clean .cgScrub{opacity:0;pointer-events:none}
#cgHUD input[type=range]{flex:1;accent-color:#48e5ff}
#cgHUD .cgFade{position:absolute;inset:0;background:#02050a;opacity:0;pointer-events:none}
#cgHUD .cgTitle{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:10px;opacity:0;pointer-events:none;text-align:center}
#cgHUD .cgTitle h1{margin:0;font-size:clamp(28px,6vmin,54px);letter-spacing:.28em;font-weight:600;color:#eef8ff}
#cgHUD .cgTitle p{margin:0;font-size:clamp(13px,2.2vmin,17px);letter-spacing:.24em;color:#82d9ee}
@media(max-width:600px){
  #cgHUD .cgBar.top,#cgHUD .cgBar.bot{height:4vh}
  #cgHUD .cgMeta{font-size:11px;left:10px}
}
`;
  document.head.append(css);
  const shell=document.getElementById('viewportShell');
  shell.classList.add('cg-mode');
  const root=document.createElement('section');root.id='cgHUD';
  if(exportMode)root.classList.add('clean');
  const topBar=document.createElement('div');topBar.className='cgBar top';
  const botBar=document.createElement('div');botBar.className='cgBar bot';
  const fade=document.createElement('div');fade.className='cgFade';
  const title=document.createElement('div');title.className='cgTitle';
  title.innerHTML='<h1>寸界 · FENRIR</h1><p>雨港 · 01:17</p>';
  const meta=document.createElement('div');meta.className='cgMeta';
  const controls=document.createElement('div');controls.className='cgControls';
  const mkBtn=t=>{const b=document.createElement('button');b.textContent=t;controls.append(b);return b;};
  const playBtn=mkBtn('暂停');
  const audioBtn=mkBtn('声音关');
  const speechBtn=mkBtn('配音关');
  const cleanBtn=mkBtn('纯净画面');
  const replayBtn=mkBtn('重播');
  const exit=document.createElement('a');exit.href='?map=night&intro=off';exit.textContent='返回街区';controls.append(exit);
  const sub=document.createElement('div');sub.className='cgSub';
  const corner=document.createElement('div');corner.className='cgCorner';
  const scrubWrap=document.createElement('div');scrubWrap.className='cgScrub';
  const range=document.createElement('input');range.type='range';range.min='0';range.max=String(CG_DURATION);range.step='0.05';range.value='0';
  const clockEl=document.createElement('span');clockEl.style.fontVariantNumeric='tabular-nums';clockEl.style.fontSize='12px';clockEl.textContent='00:00 / 03:00';
  scrubWrap.append(range,clockEl);
  root.append(topBar,botBar,fade,title,meta,controls,corner,sub,scrubWrap);
  shell.append(root);
  document.title='末班车还有两站 · 寸界 CG';
  return {root,fade,title,meta,playBtn,audioBtn,speechBtn,cleanBtn,replayBtn,sub,corner,range,clockEl};
}

export function cinemaDirector({scene,env,unit,camera,controls,state,sound,voice,mist,quality,pose,rehome=()=>{},courierModel=null,exportMode=false}){
  env.setStoryStageClear(true);
  env.rainGroup.visible=true;
  env.setReflectionEnabled(quality.level>0);
  controls.enabled=false;

  const ui=cinemaHud(exportMode);
  const stage=new T.Group();scene.add(stage);

  const box=(w,h,d,color,emissive=0)=>{
    const mat=emissive?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.62});
    return new T.Mesh(new T.BoxGeometry(w,h,d),mat);
  };

  // Bus shelter + glowing electronic sign "末班车 · 还有两站" (Shot S02 & S20 bookend)
  const shelter=new T.Group();shelter.position.set(-10.95,0,7.4);stage.add(shelter);
  for(const z of [-1.5,1.5]){
    const post=box(.09,2.65,.09,0x617487);post.position.set(0,1.32,z);shelter.add(post);
  }
  const roof=box(1.42,.13,3.38,0x425767);roof.position.y=2.65;shelter.add(roof);
  const bench=box(.43,.075,2.6,0x866251);bench.position.set(-.14,.47,0);shelter.add(bench);
  const glass=box(.05,1.82,2.88,0x7599a5);
  glass.material.transparent=true;glass.material.opacity=.27;glass.material.depthWrite=false;
  glass.position.set(-.48,1.45,0);shelter.add(glass);
  addRouteMap(shelter);

  const signTex=makeBusSignTexture();
  const signMat=signTex?new T.MeshBasicMaterial({map:signTex}):new T.MeshBasicMaterial({color:0x66dcff});
  const signBoard=new T.Mesh(new T.PlaneGeometry(1.52,.48),signMat);
  signBoard.position.set(.12,2.18,0);signBoard.rotation.y=Math.PI/2;
  shelter.add(signBoard);
  const signGlow=new T.PointLight(0x52ccff,1.8,4.2,2);signGlow.position.set(.5,2.15,0);shelter.add(signGlow);

  // Evacuation sedan (Act I-III, rear pinned under golden claws at t = 104s while crumpled nose protrudes forward)
  const car=env.storyCar(-8.3,8.8,false);
  car.car.rotation.y=.55;

  // Courier 07 Gewei silhouette (S05, S11, S17, S19)
  const gewei=new T.Group();
  let geweiMesh=courierModel?courierModel:buildCourierFallback();
  gewei.add(geweiMesh);
  gewei.visible=false;stage.add(gewei);
  function setCourier(model){
    if(!model)return;
    gewei.remove(geweiMesh);
    geweiMesh=model;
    gewei.add(geweiMesh);
  }

  // Kneeling witness & glowing smartphone (Act III-IV S14-S18)
  const witnessGroup=new T.Group();stage.add(witnessGroup);
  const witnessCrowd=crowd(witnessGroup,true,true);
  witnessCrowd.surface(env.wear.heightAt);witnessCrowd.setDetail(2);
  const witness=witnessCrowd.people[0];
  const witnessMark=new V(-12.75,0,-13.35);

  // Placed above the 0.16m sidewalk curb right beside the kneeling witness.
  const phone=new T.Group();phone.position.set(-13.1,.22,-12.5);phone.scale.setScalar(1.45);stage.add(phone);
  const phoneBody=box(.14,.035,.25,0x141e29);
  const phoneScreen=box(.112,.01,.21,0x9be4ff,true);phoneScreen.position.y=.024;
  const phoneGlow=new T.PointLight(0x66d2ff,2.4,2.4,2);
  phone.add(phoneBody,phoneScreen,phoneGlow);
  phone.visible=false;

  const head=unit.getObjectByName('Head');
  const chest=unit.getObjectByName('Chest');
  const spine=unit.getObjectByName('Spine');
  const tail=unit.getObjectByName('Tail_01');
  const optics=head?.getObjectByName('Optics');
  const opticalBase=optics?.scale.clone();

  const audioButton=document.getElementById('foley');
  const speechButton=document.getElementById('speech');

  let time=0,stepDt=0,playing=true,manualStep=exportMode,scrubbing=false;
  let lastCue=undefined,lastMask=-1,alarmStop=null,ringStop=null,lastRing=-9;
  const fired=new Set();
  const camPos=new V(),camTgt=new V(),carMark=new V(-8.3,0,8.8),carFootMark=new V(-5.6,0,6.6);

  function fmt(sec){
    const m=Math.floor(sec/60),s=Math.floor(sec%60);
    return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  }

  function triggerOnce(key,cond,fn){
    if(cond&&!fired.has(key)){fired.add(key);fn();}
  }

  function resetTimeline(to=0){
    fired.clear();alarmStop?.();alarmStop=null;ringStop?.();ringStop=null;
    lastCue=undefined;lastRing=-9;
    ui.sub.textContent='';voice.stop();
    env.restoreStreet();env.wear.reset();mist.clear();
    car.crush(1);
    time=clamp(to,0,CG_DURATION);
    // Mark already-passed one-shot audio events so scrubbing doesn't fire old sounds at once.
    for(const [k,t] of [['bell',12],['radio0',22],['s05step',35],['s06open',41],['s06stomp',45],['s07out',53],
      ['s10step',77.4],['s11open',86],['s12lock',96.2],['s13hit',104],['s13cut',104.4],
      ['s14gasp',114.5],['s18hit',147.5],['s19static',165]]){
      if(time>t)fired.add(k);
    }
    if(time>=104.4){car.crush(.34);car.cut();env.storyOutage(carMark.x,carMark.z,25);}
    else if(time>=104){car.crush(.52);}
  }

  ui.playBtn.onclick=()=>{playing=!playing;ui.playBtn.textContent=playing?'暂停':'播放';if(!playing)voice.stop();};
  ui.audioBtn.onclick=async()=>{await audioButton.onclick();syncControls();};
  ui.speechBtn.onclick=()=>{voice.toggle(false);syncControls();};
  ui.cleanBtn.onclick=()=>{ui.root.classList.toggle('clean');};
  ui.replayBtn.onclick=()=>{resetTimeline(0);playing=true;ui.playBtn.textContent='暂停';};
  ui.range.oninput=()=>{scrubbing=true;resetTimeline(parseFloat(ui.range.value));};
  ui.range.onchange=()=>{scrubbing=false;};
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Space'||e.code==='KeyP'){e.preventDefault();ui.playBtn.click();}
    if(e.code==='KeyH'){e.preventDefault();ui.cleanBtn.click();}
  });

  function syncControls(){
    const audioOn=audioButton.getAttribute('aria-pressed')==='true';
    const speechOn=speechButton.getAttribute('aria-pressed')==='true';
    ui.audioBtn.textContent=audioOn?'声音开':'声音关';
    ui.speechBtn.textContent=speechOn?'配音开':'配音关';
    const quiet=(time>=104.4&&time<113)||(time>=147.5&&time<157);
    const mask=audioOn?(!playing?0:quiet?1:15):-1;
    if(mask!==lastMask){lastMask=mask;if(mask>=0)sound(fixedAudio,1,{streetMask:mask});}
  }

  function fireTimelineAudio(dt){
    if(dt<=0)return;
    triggerOnce('bell',time>=12,()=>sound(fixedAudio,.45,{ferry:'bell'}));
    triggerOnce('radio0',time>=22,()=>sound(fixedAudio,.55,{ferry:'radio'}));
    triggerOnce('s05step',time>=35,()=>sound(fixedAudio,.65,{cue:'thud',wet:true}));
    triggerOnce('s06open',time>=41,()=>sound(fixedAudio,.62,{cue:'open'}));
    triggerOnce('s06stomp',time>=45,()=>{
      const p=new V(2.6,0,3.1);
      env.wear.hit(p,1.15,0,1.0);env.triggerStompWave(p.x,p.z,1.15);env.air(p.x,p.z);
      mist.emit(p,0,1,1.15,true,quality.level,false);
      sound(fixedAudio,1.0,{cue:'thud',wet:true,broken:true});
    });
    triggerOnce('s07out',time>=53,()=>{
      env.triggerStompWave(-1.8,2.4,1.0);
      sound(fixedAudio,.85,{outage:true});
    });
    triggerOnce('s10step',time>=77.4,()=>sound(fixedAudio,.55,{cue:'shoe',wet:true}));
    triggerOnce('s11open',time>=86,()=>sound(fixedAudio,.55,{cue:'open'}));
    triggerOnce('s12lock',time>=96.2,()=>sound(fixedAudio,.65,{cue:'lock'}));
    triggerOnce('s13hit',time>=104,()=>{
      env.wear.hit(carMark,1.35,0,1.0);env.triggerStompWave(carMark.x,carMark.z,1.35);env.air(carMark.x,carMark.z);
      mist.emit(carMark,0,1,1.35,true,quality.level,false);
      car.crush(.52);
      sound(fixedAudio,1.15,{cue:'thud',wet:true});
      alarmStop=sound(fixedAudio,.85,{cue:'sceneAlarm'});
    });
    triggerOnce('s13cut',time>=104.4,()=>{
      car.crush(.34);car.cut();
      alarmStop?.();alarmStop=null;
      env.storyOutage(carMark.x,carMark.z,25);
      sound(fixedAudio,1.0,{outage:true});
    });
    triggerOnce('s14gasp',time>=114.5,()=>sound(fixedAudio,.52,{cue:'gasp'}));
    if(time>=115&&time<147.4&&time-lastRing>=4.4){
      lastRing=time;ringStop=sound(fixedAudio,.36,{cue:'phoneRing'});
    }
    triggerOnce('s18hit',time>=147.5,()=>{
      ringStop?.();ringStop=null;
      env.wear.hit(witnessMark,1.25,0,1.0);env.triggerStompWave(witnessMark.x,witnessMark.z,1.25);env.air(witnessMark.x,witnessMark.z);
      mist.emit(witnessMark,0,1,1.15,true,quality.level,false);
      sound(fixedAudio,1.1,{cue:'thud',wet:true});
    });
    triggerOnce('s19static',time>=165,()=>sound(fixedAudio,.48,{ferry:'static'}));
  }

  function placeUnit(){
    // Must run BEFORE motion.update() so both support legs anchor cleanly under unit.position!
    if(time<25){
      unit.visible=false;
      unit.position.set(0,0,-40);unit.rotation.y=0;
      rehome();
      return;
    }
    unit.visible=true;
    if(time<77){
      const entry=smooth((time-25)/10);
      unit.position.set(0,0,lerp(-14,1.8,entry));
      unit.rotation.y=lerp(0,-.18,smooth((time-32)/6));
    }else if(time<113){
      unit.position.set(-.8,0,.65);unit.rotation.y=-1.02;
    }else if(time<170){
      const aside=smooth((time-157)/2.4);
      unit.position.set(-6.9+3.8*aside,0,-19.7-1.6*aside);
      unit.rotation.y=-.72+.18*aside;
    }else{
      unit.position.set(-1.5,0,-24.0);unit.rotation.y=.12;
    }
    rehome();
  }

  function animate(){
    // Pose props & upper-body / stomping foot overlays AFTER motion.update() plants both legs cleanly.
    if(time<25){
      gewei.visible=false;witnessGroup.visible=false;phone.visible=false;
    }else if(time<77){
      gewei.visible=time>=33&&time<40;
      gewei.position.set(-10.8,0,16.5);gewei.rotation.y=2.6;
      witnessGroup.visible=false;phone.visible=false;
      // S06 close-up lift & heavy stomp at t = 45.0s
      if(time>=40&&time<50){
        const up=smooth((time-40.5)/2.4);
        const hold=1-smooth((time-43.9)/.7);
        const drop=smooth((time-44.3)/.7);
        const lift=4.8*up*(1-drop)*Math.max(hold,.01);
        pose('L',new V(2.5,0,3.4),time<45?lift:0);
        if(spine)spine.rotation.x+=.09*up*(1-drop);
      }
      // S09 head leads turn, chest/tail lag
      if(time>=72&&time<77){
        const u=smooth((time-72)/4.5);
        const chestLag=smooth((time-72.4)/4.1);
        const tailLag=smooth((time-72.7)/4.2);
        if(head)head.rotation.y-=.62*u;
        if(chest)chest.rotation.y-=.34*chestLag;
        if(tail)tail.rotation.z+=.48*tailLag;
      }
    }else if(time<113){
      gewei.visible=time>=82&&time<93;
      gewei.position.set(-12.6,0,14.1);gewei.rotation.y=-2.45;
      witnessGroup.visible=false;phone.visible=false;
      if(time>=85&&time<92){
        const nod=smooth((time-85.5)/.8)*(1-smooth((time-87.2)/1.1));
        if(head){head.rotation.x+=.34+.16*nod;head.rotation.y-=.14;}
      }else if(head){
        head.rotation.x+=.28;head.rotation.y-=.18;
      }
      if(optics&&opticalBase){
        const narrow=smooth((time-95.5)/.9)*(1-smooth((time-101.5)/.8));
        optics.scale.copy(opticalBase);optics.scale.y*=1-.26*narrow;
      }
      if(time>=102){
        const lift=4.4*smooth((time-102.2)/1.1)*(1-smooth((time-103.5)/.5));
        pose('L',carFootMark,time<104?lift:0);
      }
    }else if(time<170){
      const crushed=time>=147.5;
      const lift=crushed?0:3.1*(1-smooth((time-147.0)/.5));
      if(time<157)pose('L',witnessMark,lift);
      else{
        const s=smooth((time-157)/2.2);
        pose('L',witnessMark.clone().add(new V(3.6*s,0,-1.5*s)),.75*Math.sin(Math.PI*s));
      }
      if(head){head.rotation.x+=.32;head.rotation.y+=.12;}
      if(optics&&opticalBase)optics.scale.copy(opticalBase);
      witnessGroup.visible=!crushed;
      phone.visible=!crushed;
      phoneScreen.visible=!crushed;
      phoneGlow.intensity=crushed?0:1.6+.5*Math.sin(time*7);
      gewei.visible=time>=141;
      if(time<157){
        gewei.position.set(-10.1,0,-9.0);
        gewei.rotation.y=lerp(-.65,.85,smooth((time-141)/2.8));
      }else{
        const walk=smooth((time-157)/12);
        gewei.position.set(lerp(-10.1,-1.8,walk),0,lerp(-9.0,-21.4,walk));
        gewei.rotation.y=2.45;
      }
    }else{
      gewei.visible=false;witnessGroup.visible=false;phone.visible=false;
    }
  }

  function advance(dt){
    const step=manualStep||!playing||scrubbing?0:dt;
    stepDt=step;
    if(step>0)time=Math.min(CG_DURATION,time+step);
    placeUnit();
    fireTimelineAudio(step);

    // Update camera & subtle handheld/impact cues
    const {shot,fov}=sampleCamera(time,camPos,camTgt);
    if(shot.id==='S10'){
      const st=footsteps(21.55+Math.min(.83,time-77));
      camPos.y+=.044*Math.sin(Math.PI*st)**2;
    }
    if(time>=104&&time<105.6){
      const a=time-104;
      camPos.y-=Math.sin(a*38)*Math.exp(-6.5*a)*.11;
    }
    camera.position.copy(camPos);
    camera.fov=fov;camera.updateProjectionMatrix();
    camera.lookAt(camTgt);
    controls.target.copy(camTgt);

    car.frame(time,!!alarmStop||time<104);

    // Subtitles & TTS
    const cue=cueAt(time);
    if(cue!==lastCue){
      lastCue=cue;
      ui.sub.textContent=cue?`${cue.speaker} ｜ ${cue.text}`:'';
      voice.stop();
      if(cue&&!manualStep&&playing)voice.speak(cue.text,cue.speaker!=='芬里尔',cue.mood,4.0);
    }
    ui.corner.textContent=time<9?'雨港 · 01:14':'';
    ui.meta.textContent=`${shot.id} · ${shot.label} · ${fmt(time)}`;
    ui.clockEl.textContent=`${fmt(time)} / 03:00`;
    if(!scrubbing)ui.range.value=time.toFixed(2);

    // End fade & title card (02:56 - 03:00)
    const fadeIn=1-smooth(time/1.4);
    const fadeOut=smooth((time-175.6)/2.4);
    ui.fade.style.opacity=String(Math.max(fadeIn,fadeOut));
    ui.title.style.opacity=String(smooth((time-176.8)/1.4));
    if(time>=CG_DURATION&&playing){playing=false;ui.playBtn.textContent='播放';}
    syncControls();
  }

  // Expose deterministic export & inspection API for 60fps PNG/FFmpeg mastering
  const api={
    duration:CG_DURATION,
    shots:SHOTS,
    get time(){return time;},
    get shot(){return shotAt(time);},
    seek(seconds){resetTimeline(seconds);animate();advance(0);},
    step(dt=1/60){
      manualStep=true;playing=true;
      time=Math.min(CG_DURATION,time+dt);
      fireTimelineAudio(dt);
      return {time,shot:shotAt(time).id};
    },
    setClean(on){ui.root.classList.toggle('clean',!!on);},
  };
  globalThis.__CG_DIRECTOR__=api;

  function render(){
    if(witness&&witnessGroup.visible){
      witness.root.position.copy(witnessMark);
      witnessCrowd.update(stepDt,unit.position,[],1,null,true,camera,env.reflector.visible);
      witness.root.rotation.y=-1.05;
      appealPose(witness,.44+Math.sin(time*2.6)*.025,0);
      witnessCrowd.reframe(camera,env.reflector.visible);
    }
  }

  return {advance,animate,setCourier,render,inspect(){},api};
}
