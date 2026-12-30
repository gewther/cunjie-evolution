import {readBond,bondPersona,resetBond} from './bond.js';
import {ARCHIVE_CATALOG,readArchive} from './fatalities.js';

export function archiveUI(el,{free=false,onOpen=()=>{},onClose=()=>{},onRehearse=()=>{}}={}){
  const modal=el('archiveModal'),grid=el('archiveGrid'),meter=el('archiveCount');
  const bar=el('archiveBar'),btnTop=el('runArchive'),btnFeed=el('feedArchive'),btnClose=el('archiveClose');
  let open=false;
  const reset=el('bondReset');
  if(reset)reset.onclick=()=>{resetBond();render();};

  function render(){
    if(el('bondCard')){
      const b=readBond(),persona=bondPersona(b);
      const fields={bondLabel:persona.label,bondCount:'遭遇 '+b.encounters,bondObey:'顺从 '+b.obedience,
        bondDefy:'反抗 '+b.defiance,bondStroll:'巡街 / 偏爱 '+b.strolls+' / '+b.favors,bondNote:'芬里尔 · '+persona.summary};
      for(const [key,value] of Object.entries(fields)){
        const node=el(key);if(node)node.textContent=value;
      }
    }
    const {unlocked,counts,total}=readArchive();
    const label=`档案 ${unlocked.length}/${total}`;
    if(btnTop)btnTop.textContent=label;
    if(btnFeed)btnFeed.textContent=`阵亡${label}`;
    if(meter)meter.textContent=`已收录 ${unlocked.length} / ${total} 份异常终止样本`;
    if(bar)bar.value=unlocked.length/total;
    if(!grid||typeof grid.append!=='function'||typeof document?.createElement!=='function')return;
    grid.innerHTML='';
    for(const item of ARCHIVE_CATALOG){
      const got=unlocked.includes(item.id);
      const count=counts[item.id]||0;
      const card=document.createElement('article');
      card.className='arc-card'+(got?' unlocked':'');
      card.dataset.kind=item.id;
      const head=document.createElement('div');
      head.className='arc-head';
      head.innerHTML=`<span class="arc-code">${item.code}</span><strong>${got?item.title:'信号缺失'}</strong><em>${item.tag}</em>`;
      const desc=document.createElement('p');
      desc.className='arc-desc';
      desc.textContent=got?item.note:`触发线索：${item.clue}`;
      const foot=document.createElement('div');
      foot.className='arc-foot';
      const status=document.createElement('small');
      status.textContent=got?`已记录 ×${count}`:'CLASSIFIED // 待采集';
      foot.append(status);
      if(free){
        const play=document.createElement('button');
        play.type='button';
        play.className='arc-play';
        play.textContent=got?'重演此幕':'现场演练';
        play.onclick=()=>{close();onRehearse(item.id);};
        foot.append(play);
      }
      card.append(head,desc,foot);
      grid.append(card);
    }
  }

  function show(){
    if(open||!modal)return;
    open=true;render();modal.hidden=false;onOpen();
  }
  function close(){
    if(!open||!modal)return;
    open=false;modal.hidden=true;onClose();
  }

  if(btnTop)btnTop.onclick=show;
  if(btnFeed)btnFeed.onclick=show;
  if(btnClose)btnClose.onclick=close;
  modal?.addEventListener('pointerdown',e=>{if(e.target===modal)close();});
  window.addEventListener('keydown',e=>{
    if(open&&e.code==='Escape'){e.preventDefault();close();}
  });
  render();
  return {render,show,close,get open(){return open;}};
}
