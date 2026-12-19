import {promiseAct} from './promise.js';
import {verdictAct} from './verdict.js';
import {storyStage} from './storyStage.js';

const titles={promise:'算话',verdict:'替他点头'};
const labels={
  '算话':'结局一 · 算话','尺度差':'结局二 · 尺度差','暗角':'结局三 · 暗角','回头':'生命信号中断',
  silent_accomplice:'移开视线',active_accomplice:'开口自保',traded_self:'留下',defied:'暗巷'
};
const fatal=new Set(['算话','尺度差','回头']);
const fixed={gain:.78,delay:0,pan:0,cutoff:7200};
function make(tag,parent,text,className){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(className)el.className=className;
  parent.append(el);
  return el;
}
const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
function link(parent,text,href,className=''){
  const el=make('a',parent,text,className);el.href=href;return el;
}
const url=chapter=>'?map=night&story='+chapter;
function preserveMotion(href){
  if(new URLSearchParams(location.search).has('reduced'))return href+'&reduced=1';
  return href;
}
export function addStoryEntries(panel){
  for(const [chapter,title] of Object.entries(titles)){
    const entry=link(panel,'',preserveMotion(url(chapter)),'nightLink');
    make('span',entry,'雨港短篇');
    entry.append(document.createTextNode(title));
    panel.insertBefore(entry,panel.querySelector('a'));
  }
}
function hud(chapter){
  const css=make('style',document.head);
  css.textContent=`
#viewportShell.story-acts>:not(#sceneCanvas,#actHUD,#loadOverlay,.vignette-overlay){display:none!important}
#actHUD{position:absolute;inset:0;z-index:8;pointer-events:none;color:#f1f8ff;
  padding:calc(8px + var(--safe-top,0px)) calc(12px + var(--safe-right,0px)) calc(10px + var(--safe-bottom,0px)) calc(12px + var(--safe-left,0px));
  display:flex;flex-direction:column;gap:5px;align-items:center}
#actHUD [hidden]{display:none!important}
#actHUD .actToolbar{display:flex;align-items:center;justify-content:space-between;width:100%;gap:6px;flex-wrap:wrap}
#actHUD .actControls,#actHUD .actLinks{display:flex;gap:6px;flex-wrap:wrap}
#actHUD h1{font-size:clamp(15px,2.6vmin,22px);margin:0;text-shadow:0 2px 4px #011017}
#actHUD button,#actHUD a{min-height:44px;display:inline-flex;align-items:center;padding:5px 10px;
  border:1px solid #75a5bb80;border-radius:8px;background:#071522ef;color:#f1f8ff;font:inherit;
  font-size:14px;text-align:left;text-decoration:none;pointer-events:auto;touch-action:manipulation}
#actHUD button:disabled{opacity:.58}
#actHUD button:focus-visible,#actHUD a:focus-visible{outline:2px solid #93f2ff}
#actHUD .actDeck{margin-top:auto;display:grid;gap:6px;width:min(100%,550px);padding-bottom:2px}
#actHUD .actOptions{display:grid;gap:5px}
#actHUD .actCaption{margin:0;white-space:pre-wrap;line-height:1.42;font-size:clamp(14px,3.6vmin,18px);
  background:#071522ef;border-left:3px solid #83e1f2;border-radius:5px;padding:7px 12px;overflow-wrap:anywhere}
#actHUD .actCaption:empty{display:none}
#actHUD .actClock,#actHUD .actHint{font-size:14px;color:#d7edfa;text-shadow:0 2px 3px #010307;margin:0}
#actHUD .actEnd{pointer-events:auto;align-self:center;background:#071522f5;border:1px solid #75a5bb80;
  padding:16px;border-radius:12px;max-width:95%;margin:auto;color:#e6f6ff}
#actHUD .actEnd h2{margin:0 0 10px;font-size:22px}
#actHUD .actEnd p{margin:0 0 12px}
@media(orientation:landscape) and (max-height:510px){
  #actHUD .actDeck{width:100%;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:end;gap:8px}
  #actHUD .actNarration{grid-column:1}
  #actHUD .actOptions{grid-column:2;grid-row:1;grid-template-columns:1fr 1fr}
}
`;
  const shell=document.getElementById('viewportShell');
  const root=make('section',shell,'');root.id='actHUD';
  root.setAttribute('aria-label',titles[chapter]);
  const controls=make('div',root,'','actToolbar');
  make('h1',controls,titles[chapter]);
  const buttons=make('div',controls,'','actControls');
  const audio=make('button',buttons,'声音关');
  const speech=make('button',buttons,'配音关');
  const pause=make('button',buttons,'暂停');
  const end=make('div',root,'','actEnd');end.hidden=true;
  const endTitle=make('h2',end);
  const endDetail=make('p',end);
  const actions=make('div',end,'','actLinks');
  const deck=make('div',root,'','actDeck');
  const narrative=make('div',deck,'','actNarration');
  const caption=make('p',narrative,'','actCaption');caption.setAttribute('aria-live','polite');
  const cueCaption=make('p',narrative,'','actCaption');
  const hint=make('p',narrative,'','actHint');
  const timer=make('p',deck,'','actClock');
  const options=make('div',deck,'','actOptions');
  // Keep the timer with the captions on low landscape screens.
  narrative.append(timer);
  const choices=Array.from({length:4},()=>make('button',options));
  shell.classList.add('story-acts');
  document.title=titles[chapter]+' · 寸界';
  return {audio,speech,pause,end,endTitle,endDetail,actions,deck,caption,cueCaption,hint,timer,options,choices};
}
export function storyActs(args){
  const {chapter,state,sound,voice,canvas}=args;
  const view=hud(chapter);
  const audioButton=document.getElementById('foley');
  const pauseButton=document.getElementById('pauseBtn');
  const speechButton=document.getElementById('speech');
  let caption=null,captionAt=0,lastMask=-1,aside=null,saved=true,justResumed=false;
  const stage=storyStage({...args,onLook:(dt,look)=>act.input(dt,look)});
  const act=(chapter==='promise'?promiseAct:verdictAct)(event);
  let choice=null;
  function showLine(value){
    caption=value;captionAt=act.time;
    setText(view.caption,value.text?(value.speaker+' ｜ '+value.text):'');
    voice.stop();
    if(value.text)voice.speak(value.text,value.speaker!=='芬里尔',value.mood,3.8);
  }
  function event(type,value){
    stage.event(type,value,act.time);
    if(type==='line')showLine(value);
    if(type==='clearLine'||type==='fatal'||type==='defianceHit'){
      aside=null;setText(view.cueCaption,'');showLine({speaker:'',text:''});
    }
    if(type==='face'||type==='aside'){
      aside={text:value,expires:act.time+3.8};
      if(!caption?.text||act.time-captionAt>=3.2)showLine({speaker:'芬里尔',text:value});
      else setText(view.cueCaption,'芬里尔 ｜ '+value);
    }
    if(type==='carCut'){
      caption=null;aside=null;voice.stop();setText(view.caption,'');setText(view.cueCaption,'');
    }
    if(type==='decision')saved=value.saved;
    if(type==='end'){
      view.deck.hidden=true;view.end.hidden=false;
      setText(view.endTitle,labels[value]);
      setText(view.endDetail,fatal.has(value)?'信使 07 · 格维 · 生命信号中断':
        !saved?'本机存储不可用，本次选择未能保存。':'');
      if(value==='暗角')link(view.actions,'进入第二幕《替他点头》',preserveMotion(url('verdict')));
      link(view.actions,'返回雨港','?map=night&view=hero&intro=off');
      link(view.actions,'重玩本幕',preserveMotion(url(chapter)));
      view.actions.firstElementChild.focus();
      voice.stop();
    }
  }
  function refresh(){
    const current=act.choice;
    if(choice!==current){
      choice=current;
      view.options.hidden=!choice;
      if(choice)view.choices.forEach((button,i)=>{
        button.hidden=i>=choice.options.length;
        if(!button.hidden)setText(button,(i+1)+'. '+choice.options[i]);
      });
    }
    for(const button of view.choices)button.disabled=state.paused;
    setText(view.timer,choice?Math.max(0,Math.ceil(choice.end-act.time))+' 秒':'');
    setText(view.hint,state.paused?'已暂停':stage.guard?'忍住。别回头。':
      act.time<4?(matchMedia('(pointer:coarse)').matches?'滑动屏幕环顾':'拖动鼠标环顾'):'');
    setText(view.pause,state.paused?'继续':'暂停');
    view.pause.setAttribute('aria-pressed',String(state.paused));
    const audioOn=audioButton.getAttribute('aria-pressed')==='true';
    const speechOn=speechButton.getAttribute('aria-pressed')==='true';
    setText(view.audio,audioOn?'声音开':'声音关');
    setText(view.speech,speechOn?'配音开':speechButton.textContent==='无本机中文音色'?'无本机音色':'配音关');
    const mask=audioOn?(state.paused?0:stage.quiet?1:15):-1;
    if(mask!==lastMask){
      lastMask=mask;
      if(mask>=0)sound(fixed,1,{streetMask:mask});
    }
  }
  function choose(i){if(!state.paused&&!document.hidden&&act.select(i))refresh();}
  view.options.hidden=true;
  view.choices.forEach((button,i)=>button.onclick=()=>choose(i));
  view.pause.onclick=()=>{
    pauseButton.click();args.nav.resetInput();
    if(state.paused)stage.suspend();else justResumed=true;
    refresh();
  };
  view.audio.onclick=async()=>{await audioButton.onclick();refresh();};
  view.speech.onclick=()=>{
    voice.toggle(false);
    if(caption?.text&&!state.paused)voice.speak(caption.text,caption.speaker!=='芬里尔',caption.mood,3.8);
    refresh();
  };
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='KeyP'){e.preventDefault();view.pause.click();}
    if(/^(Digit|Numpad)[1-4]$/.test(e.code)){e.preventDefault();choose(Number(e.code.at(-1))-1);}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stage.suspend();if(!state.paused)view.pause.click();}
  });
  refresh();
  let startingStep=chapter==='promise';
  return {
    advance(dt){
      const elapsed=document.hidden||state.paused?0:dt;
      if(startingStep&&elapsed){
        sound(fixed,.52,{cue:'shoe',wet:true});startingStep=false;
      }
      act.update(elapsed);
      stage.advance(act.time,elapsed);
      if(justResumed&&elapsed){
        justResumed=false;
        if(caption?.text&&act.time-captionAt<3)showLine(caption);
      }
      if(aside&&act.time>aside.expires){
        if(caption?.text===aside.text)showLine({speaker:'',text:''});
        aside=null;setText(view.cueCaption,'');
      }
    },
    inspect(dt){stage.inspect(state.paused||document.hidden?0:dt);},
    animate:stage.animate,
    render(){
      stage.frameDeath();
      const shade=stage.render();
      if(shade>0)canvas.style.opacity=String(1-shade);
      refresh();
    }
  };
}
