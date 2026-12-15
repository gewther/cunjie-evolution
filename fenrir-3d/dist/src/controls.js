// One control tree: never duplicate a listener, a gesture target or a pause state.
export function viewerControls(query, start){
  const el=id=>document.getElementById(id);
  const shell=el('viewportShell'),fold=el('compactToggle'),auto=el('autoStart');
  const phone=matchMedia('(pointer: coarse), (max-width: 600px)');
  const read=key=>{try{return localStorage.getItem('fenrir.'+key);}catch{return null;}};
  const save=(key,value)=>{try{localStorage.setItem('fenrir.'+key,value);}catch{}};
  let preference=read('layout'),automatic=read('autoStart')==='on';
  let active=false,started=false;
  function label(){
    const short=shell.classList.contains('walking')||shell.classList.contains('driving');
    const text=short?(active?'停止':'接管'):(active?'停止接管':'自主接管');
    if(el('hunt').textContent!==text)el('hunt').textContent=text;
  }
  function layout(){
    const compact=preference===null?phone.matches:preference==='compact';
    if(compact&&!el('extras').hidden)el('more').click();
    shell.classList.toggle('compact',compact);
    shell.classList.toggle('smallControls',phone.matches);
    fold.textContent=compact?'操控':'精简';
    fold.setAttribute('aria-expanded',String(!compact));
    fold.setAttribute('aria-label',compact?'展开完整操控':'收起手动操控');
    label();
  }
  fold.onclick=()=>{
    preference=shell.classList.contains('compact')?'full':'compact';
    save('layout',preference);layout();
  };
  function sync(){
    auto.textContent='开局自动接管 · '+(automatic?'开':'关');
    auto.setAttribute('aria-pressed',String(automatic));
  }
  auto.onclick=()=>{
    automatic=!automatic;save('autoStart',automatic?'on':'off');sync();
  };
  sync();layout();phone.addEventListener('change',layout);
  new MutationObserver(label).observe(shell,{attributes:true,attributeFilter:['class']});
  return {
    setActive(on){
      active=on;
      label();
    },
    // Called only for normal play, after landing or skipping the intro.
    begin(){
      if(started)return;
      started=true;
      const option=query.get('auto');
      if(option==='1'||(option!=='0'&&automatic)){start();return true;}
      return false;
    }
  };
}
