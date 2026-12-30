// Physical seconds mapped into the existing heavy stance and recovery poses.
export function pressure(attack=null){
  return {attack,held:!attack,land:attack?(attack.style?.land??5.9):3.7};
}
export function pressurePose(time,land){
  if(time<1.6)return .48*time/1.6;
  if(time<land-2.1)return .48;
  if(time<land)return .48+.2*(1-(land-time)/2.1);
  return Math.min(1,.68+.32*(time-land)/1.2);
}

// One owner for both keyboard and captured touch. Ignore synthetic clicks
// following pointerup; accessibility clicks still use the ordinary command.
export function pressureInput(buttons,allowed,short,start,abort){
  let owner=null,timer,handle,long=false;
  function down(id){
    if(owner!==null||!allowed())return false;
    owner=id;
    timer=setTimeout(()=>{long=true;if(allowed())handle=start();},350);
    return true;
  }
  function end(id,cancel=false){
    if(owner===null||owner!==id)return;
    clearTimeout(timer);owner=null;
    if(handle){
      handle.held=false;
      if(cancel)abort(handle);
    }else if(!long&&!cancel&&allowed())short();
    long=false;
    handle=null;
  }
  for(const button of buttons){
    button.style.touchAction='none';
    button.title='轻触踩踏 · 长按悬压，松开落脚';
    button.oncontextmenu=e=>e.preventDefault();
    button.onpointerdown=e=>{
      if(e.button===0&&down(e.pointerId))button.setPointerCapture(e.pointerId);
    };
    button.onpointerup=e=>end(e.pointerId);
    button.onpointercancel=button.onlostpointercapture=e=>end(e.pointerId,true);
    button.onclick=e=>{if(!e.detail&&allowed())short();};
  }
  const cancel=()=>end(owner,true);
  window.addEventListener('keyup',e=>{if(e.code==='Space')end('space');});
  for(const type of ['blur','pagehide','orientationchange'])window.addEventListener(type,cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  return {down,cancel};
}
