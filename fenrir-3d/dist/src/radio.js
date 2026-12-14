import lines from './corpus.js';

export function dialogue(voice){
  const panel=document.getElementById('radio'),btn=document.getElementById('captions');
  let peace=false;
  let enabled=true,returning=false,clock=0,until=0,quiet=0,high=false,steps=0,last=-10,entered=false;
  let chatterAt=0,lastCrossing=null,conversation=0;
  const previous=new Map(),cooldown=new Map();
  try{
    enabled=localStorage.getItem('fenrir.subtitles')!=='off';
    returning=localStorage.getItem('fenrir.patrol')==='yes';
  }catch{}
  function sync(){
    btn.textContent=enabled?'语言包 · 开':'语言包 · 关';
    btn.setAttribute('aria-pressed',String(enabled));
    if(!enabled){panel.hidden=true;voice.stop();}
  }
  sync();
  btn.onclick=()=>{
    enabled=!enabled;sync();
    try{localStorage.setItem('fenrir.subtitles',enabled?'on':'off');}catch{}
  };
  function say(group,key,priority=false){
    const id=group+'.'+key;
    if(peace||!enabled||(!priority&&clock<until+.7)||clock<(cooldown.get(id)||0))return;
    let choices=lines[group][key];
    // Use only reactions supported by the viewer's physics.
    if(id==='people.panic')choices=choices.filter(s=>s.includes('路震'));
    if(choices.length>1)choices=choices.filter(s=>s!==previous.get(id));
    const line=choices[Math.floor(Math.random()*choices.length)];
    if(!line)return;
    previous.set(id,line);cooldown.set(id,clock+(priority?3:9));
    panel.dataset.source=group;
    panel.querySelector('b').textContent=group==='people'?'街道 · 行人':'芬里尔';
    panel.querySelector('span').textContent=line;
    voice.speak(line,panel.dataset.source==='people');
    until=clock+Math.max(2.3,1.1+line.length*.102);
    quiet=clock;panel.hidden=false;
  }
  return {
    peace(on){
      voice.stop();peace=on;panel.hidden=true;until=clock;high=false;
    },
    street(viewer,people,flow,rain){
      if(!enabled||clock<until+.35||clock<chatterAt)return;
      const witness=people.find(p=>!p.dead&&!p.locked&&!p.panic&&
        Math.hypot(p.root.position.x-viewer.x,p.root.position.z-viewer.z)<6);
      if(!witness)return;
      const walk=flow.phase==='walk';
      if(!walk&&!witness.waiting&&!people.some(p=>p.waiting&&!p.dead&&
        Math.hypot(p.root.position.x-viewer.x,p.root.position.z-viewer.z)<6))return;
      if(lastCrossing===walk)return;
      const wait=rain?['往里站点，车一过来溅一身水。','伞借你一半？这灯还要等一会儿。']:
        ['你说，他也得等红灯吗？','拍他得开广角。上回我只拍到膝盖。'];
      const go=['绿了，走吧。别光顾着抬头。','灯变了，跟上！'];
      panel.dataset.source='people';
      panel.querySelector('b').textContent='路口 · 行人';
      const line=(walk?go:wait)[conversation%2];
      panel.querySelector('span').textContent=line;
      voice.speak(line,true);
      if(walk)conversation++;
      panel.hidden=false;lastCrossing=walk;until=clock+2.6;chatterAt=clock+4;
    },
    reaction(key){
      if(!enabled||clock<until||clock<(cooldown.get('moves')||0))return;
      const lines={
        salute:['看见没？两只脚一起，稳稳的。','落地满分！……给九分也行。'],
        combo:['一跳，二跳！第三跳你来数。','还想看？那就别眨眼！'],
        brake:['稳住！嘿，正好停在这儿。','这次刹得漂亮吧？']
      }[key];
      const line=previous.get(key)===lines[0]?lines[1]:lines[0];
      previous.set(key,line);cooldown.set('moves',clock+5);
      panel.dataset.source='mind';panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line,panel.dataset.source==='people');
      quiet=clock;until=clock+2.5;panel.hidden=false;
    },
    quip(line,manual=false){
      if(!enabled||(!peace&&!manual))return;
      panel.dataset.source='mind';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line,panel.dataset.source==='people');
      until=clock+3.1;panel.hidden=false;
    },
    intent(temper,status){
      const line=({放行:'今天心情好。走吧。',佯退:'好啦，我看别处。',打量:'咦？你怎么还站在这儿？',巡视:'安静一会儿，听听这座城。',横碾:'再拧半圈。',后拖:'往回带一点。'})[status];
      if(line&&clock>=(cooldown.get(status)||0)){
        cooldown.set(status,clock+12);
        this.quip(line,true);
      }
      const key=({'接管':'start','冲锋':'dash','转向':'pivot','完成':'clear'})[status];
      if(key)say(temper,key,key==='clear'||key==='start');
    },
    scene(beat){
      const line=({拾起:'怎么，刚才跑得挺快啊。',对视:'从这里看，你认得回去的路吗？',抬足:'你看，我把你放回原处了。',缓降:'怎么不跑了？'})[beat];
      if(peace||!enabled||!line)return;
      panel.dataset.source='hunt';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line,panel.dataset.source==='people');
      until=clock+2.1;
      panel.hidden=false;
    },
    grind(){say("hunt","grind",true);},
    enter(){entered=true;say('hunt','enter',true);},
    control(on){
      say('mind',on?(returning?'returningPlayer':'takeover'):'return',true);
      if(on){
        returning=false;
        try{localStorage.setItem('fenrir.patrol','yes');}catch{}
      }
    },
    appeal(){say('people','appeal',true);},
    step(power,near,hits){
      if(hits>=2){say('hunt','multi',true);return;}
      if(hits&&near){say('people','panic',true);return;}
      steps=clock-last<2.3?steps+1:1;last=clock;
      if(power===1){
        steps=0;
        if(near)say('people','panic');
        else say('hunt','heavy');
      }else if(steps===3){say('mind','sequence');steps=0;}
    },
    tick(dt,up,near,rain){
      clock+=dt;
      if(!panel.hidden&&clock>=until)panel.hidden=true;
      if(up&&!high){
        if(near)say('people','hover');
        else say('hunt','heavy');
      }
      high=!!up;
      if(entered&&rain&&clock-Math.max(last,quiet)>29){quiet=clock;say('mind','observe');}
    }
  };
}
