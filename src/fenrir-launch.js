// Mounted in the host after the home UI has initialized. Only named presets cross into the game.
function setupFenrirLaunch() {
 const button = $('fenrirBtn');
 if (!button) return;
 const options = {
  map:['街区',{city:'工业城 · 蓝夜',port:'东港 · 暮色',ruins:'旧厂废区 · 通关解锁'}],
  mode:['玩法',{hunt:'三波猎场',endless:'自由探索 · 无限时'}],
  weather:['天气',{local:'当地天气',storm:'暴雨',mist:'海雾',clear:'放晴'}],
  control:['操作',{classic:'经典操作',drag:'单指拖动'}],
  finish:['装甲反光',{standard:'原色',amber:'琥珀金',ice:'冰蓝'}],
  depth:['视差',{normal:'标准',soft:'舒缓'}]
 };
 const dialog = document.createElement('dialog');
 dialog.id='fn-launch';
 dialog.style.cssText='margin:auto;width:min(420px,92vw);max-height:91dvh;overflow:auto;background:linear-gradient(145deg,#153548,#091724 60%);color:#ecf7ff;border:1px solid #538398;padding:20px;border-radius:16px;box-shadow:0 20px 90px #000b;font:14px system-ui';
 dialog.innerHTML='<small style="letter-spacing:3px;color:#83d4dc">FENRIR　/　30 M</small><h2 style="margin:8px 0 14px">选择出动区域</h2><form></form><p style="line-height:1.6;color:#bdd3dc">单指模式下，左右瞄准，上拖抬脚，松手落脚。按住画面底部持续施压。</p><div style="display:flex;gap:8px"><button>返回</button><button>复制配置</button><button style="flex:1;background:#92efde;color:#09212b">出动 →</button></div><input readonly hidden aria-label="分享配置" style="width:100%;margin-top:10px">';
 document.body.append(dialog);
 const form = dialog.querySelector('form');
 const params = new URLSearchParams(location.search);
 const shared = params.get('fenrir')==='2';
 for (const [key,[caption,values]] of Object.entries(options)) {
  const label=document.createElement('label');
  label.style.cssText='display:grid;grid-template-columns:90px 1fr;align-items:center;margin:6px 0';
  label.textContent=caption;
  const select=document.createElement('select');
  select.name=key;
  select.style.cssText='background:#0b2132;color:white;padding:8px;border:1px solid #42667c;border-radius:6px;min-width:0;font-size:15px';
  for (const [value,text] of Object.entries(values)) select.add(new Option(text,value));
  if(shared && Object.hasOwn(values,params.get(key))) select.value=params.get(key);
  label.append(select);
  form.append(label);
 }
 const ruins=form.elements.map.querySelector('[value="ruins"]');
 function refreshUnlock(){
  let unlocked=window.fenrirCleared;
  try{unlocked ||= localStorage.getItem('fenrir-v2-clear')==='1';}catch{}
  const guest=shared && params.get('map')==='ruins';
  ruins.disabled=!unlocked && !guest;
  if(unlocked || guest) ruins.textContent=unlocked?'旧厂废区 · 已解锁':'旧厂废区 · 分享试玩';
 }
 refreshUnlock();
 function config(){return Object.fromEntries(new FormData(form));}
 const [back,copy,play]=dialog.querySelectorAll('button');
 for(const b of [back,copy,play]) b.style.cssText+=';padding:10px 13px;border-radius:8px;min-height:42px;cursor:pointer';
 const field=dialog.querySelector('input');
 const importButton=document.createElement('button');
 importButton.textContent='导入分享配置';
 importButton.style.cssText='display:block;margin:10px auto 0;color:#93cfda;background:transparent;border:0;cursor:pointer';
 dialog.append(importButton);
 importButton.onclick=()=>{
  const raw=prompt('粘贴芬里尔分享链接或配置');
  if(!raw)return;
  const q=new URLSearchParams(raw.slice(raw.indexOf('?')+1,2048));
  if(q.get('fenrir')!=='2'){importButton.textContent='配置无效 · 重新导入';return;}
  for(const [key,[,values]] of Object.entries(options)){
   const value=q.get(key);
   if(!Object.hasOwn(values,value))continue;
   if(key==='map' && value==='ruins' && ruins.disabled){
    ruins.disabled=false;
    ruins.textContent='旧厂废区 · 分享试玩';
   }
   form.elements[key].value=value;
  }
  form.onchange();
  importButton.textContent='已导入 · 重新导入';
 };
 form.onchange=()=>{field.hidden=true;copy.textContent='复制配置';};
 back.onclick=()=>dialog.close();
 copy.onclick=async()=>{
  const query='?'+new URLSearchParams({fenrir:'2',...config()});
  field.value=location.protocol==='file:'?query:location.origin+location.pathname+query;
  field.hidden=false;
  field.select();
  try{await navigator.clipboard.writeText(field.value);copy.textContent='已复制';}
  catch{copy.textContent='手动复制';}
 };
 play.onclick=()=>{
  window.fenrirLaunch=Object.freeze(config());
  dialog.close();
  original(FENRIR_MOTION_URL,true);
 };
 button.onclick=()=>{refreshUnlock();dialog.showModal();};
 const sub=button.querySelector('small');
 if(sub)sub.textContent='工业城 / 东港 · 三波猎场与自由探索';
 if(shared)play.click();
}
