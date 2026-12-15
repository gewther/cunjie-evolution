// Project two moving rig anchors only when the shutter is pressed.
const poses={wave:'挥手',inspect:'俯身',bow:'鞠躬',pose:'定格'};
const ids=Object.keys(poses);
const visible=p=>p && Math.abs(p.x)<=1 && Math.abs(p.y)<=1 && Math.abs(p.z)<=1;
export const timing=g=>!!g&&ids.includes(g.act)&&g.t>=.28&&g.t<=.69;
export function judge(head,chest,gesture){
  if(!visible(head)||!visible(chest))return {score:0,hint:'请把头和胸甲一起放进画面'};
  const framing=Math.max(0,1-Math.hypot((head.x+chest.x)/2,(head.y+chest.y)/2-.3));
  const span=Math.hypot(head.x-chest.x,head.y-chest.y);
  const scale=Math.min(1,span/.13);
  const pose=timing(gesture);
  const score=Math.round(40*framing+30*scale+(pose?30:0));
  const hint=scale<.75?'试着再靠近几步':!gesture?'先呼叫，等他回应':!pose?'等动作展开再按快门':score<75?'把上身往画面中心移':'抓拍成功';
  return {score,hint,stamp:pose&&score>=75?gesture.act:null};
}
export function photoBook(store){
  const key='fenrir.street.v1';
  let records={};
  try{const data=JSON.parse(store.getItem(key));for(const id of ids){
    const n=data?.[id];if(Number.isInteger(n)&&n>=75&&n<=100)records[id]=n;
  }}catch{}
  return result=>{
    const {score,stamp}=result;
    const fresh=stamp&&!records[stamp];
    if(ids.includes(stamp)&&score>(records[stamp]||0)){
      records[stamp]=score;
      try{store.setItem(key,JSON.stringify(records));}catch{}
    }
    const count=Object.keys(records).length;
    return {count,fresh,missing:ids.filter(id=>!records[id]),caption:count===4?'街头摄影师 · 四枚集齐':'街头抓拍 · '+count+'/4',
      list:ids.map(id=>poses[id]+' '+(records[id]||'—')).join('　')};
  };
}
export function photoMode(canvas,camera,unit){
  const el=id=>document.getElementById(id);
  const panel=el('photoReview'),button=el('shutter'),image=el('print'),save=el('savePrint');
  let pending=false,url,store,serial=0;
  try{store=window.localStorage;}catch{}
  const record=photoBook(store);
  button.onclick=()=>{pending=true;};
  panel.onclose=()=>{
    serial++;
    image.removeAttribute('src');save.removeAttribute('href');
    if(url)URL.revokeObjectURL(url);
    url=null;
  };
  el('resumePhoto').onclick=()=>panel.close();
  function capture(gesture,brain){
    pending=false;
    const version=++serial;
    const project=name=>{
      const b=unit.getObjectByName(name);
      return b?.getWorldPosition(b.position.clone()).project(camera);
    };
    const result=judge(project('Head'),project('Chest'),gesture);
    const book=record(result);
    el('photoTitle').textContent=book.caption;
    el('photoScores').textContent=book.list;
    el('photoResult').textContent=result.score+' 分 · '+(book.fresh?'收录「'+poses[result.stamp]+'」':result.hint);
    save.hidden=true;image.hidden=true;
    const hint=gesture&&brain?.rememberShot?.(gesture,result,book);
    el('photoHelp').textContent=hint||'回应动作展开时拍到头和胸甲，75 分收录';
    panel.showModal();
    function preview(blob){
      if(version!==serial)return;
      if(!blob){el('photoHelp').textContent+=' · 图片导出失败，可用设备截图';return;}
      url=URL.createObjectURL(blob);
      image.src=save.href=url;
      save.download='Fenrir-'+(result.stamp||'street')+'-'+Date.now()+'.jpg';
      save.hidden=image.hidden=false;
    }
    try{canvas.toBlob(preview,'image/jpeg',.94);}catch{preview(null);}
  }
  function cue(gesture){
    const ready=timing(gesture);
    if(button.classList.contains('ready')!==ready){
      button.classList.toggle('ready',ready);
      button.textContent=ready?'抓拍':'拍照';
    }
  }
  return {cue,get pending(){return pending;},get reviewing(){return panel.open;},capture};
}
