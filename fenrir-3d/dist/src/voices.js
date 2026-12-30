// Only authored dialogue goes to a local Mandarin voice. Drop stale lines
// instead of queuing speech across a change of scene or a pause.
export function voices(button,temper,synth=globalThis.speechSynthesis){
  let current=null,enabled=false,paused=false;
  function stop(){
    if(current){current=null;synth.cancel();}
  }
  function list(){
    return synth?.getVoices().filter(v=>v.localService&&/^(zh|cmn)([-_]|$)/i.test(v.lang)&&
      !/HK|YUE|MO$/i.test(v.lang)).sort((a,b)=>Number(/CN/i.test(b.lang))-Number(/CN/i.test(a.lang)))??[];
  }
  function sync(){
    button.textContent=enabled?'中文配音 · 开':list().length?'中文配音 · 关':'无本机中文音色';
    button.setAttribute('aria-pressed',String(enabled));
  }
  function speak(text,role=false,mood="",seconds=0){
    if(!enabled||paused||!text||role==='hint')return;
    const kind=role===true?'people':role===false?'fenrir':role;
    const options=list(),alt=kind!=='fenrir';
    const voice=options[alt?1:0]??options[0];
    if(!voice){enabled=false;stop();sync();return;}
    stop();
    const u=new SpeechSynthesisUtterance(text);
    u.voice=voice;u.lang=voice.lang;
    const fenrirStyle=({calm:[.95,.91],bold:[1.11,1.04],wry:[1.03,1.11]})[temper.value]||[1,1];
    const roleStyle={
      fenrir:fenrirStyle,
      people:[1.13,1.16],
      gevi:mood==='urgent'?[1.22,1.14]:[1.14,1.08],
      dispatch:[1.01,.95]
    }[kind]||fenrirStyle;
    const moodMap={暴怒:[1.24,1.05],冷酷:[.88,.86],傲慢:[1.02,1.13],cold:[.92,.86],gentle:[.92,.96]};
    [u.rate,u.pitch]=(kind==='fenrir'&&moodMap[mood])||roleStyle;
    u.volume=mood==='whisper'?.3:kind==='people'?.73:kind==='dispatch'?.74:kind==='gevi'?.82:.92;
    // Short subtitle windows can carry long authored sentences.
    if(seconds>0)u.rate=Math.max(u.rate,Math.min(1.85,text.length/(5.4*seconds)));
    u.onend=()=>{if(current===u)current=null;};
    u.onerror=()=>{
      if(current!==u)return;
      current=null;enabled=false;sync();button.textContent='配音失败 · 重试';
    };
    current=u;synth.speak(u);
  }
  function toggle(preview=true){
    enabled=!enabled&&!!list().length;
    sync();
    if(enabled&&preview)speak('驾驶员，听得见吗？芬里尔，在线。');
    else stop();
  };
  button.onclick=()=>toggle();
  synth?.addEventListener?.('voiceschanged',sync);
  sync();
  return {speak,stop,toggle,pause(value){paused=value;if(value)stop();}};
}
