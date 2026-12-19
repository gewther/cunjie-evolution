import {aftermath,dispatchName,readComplicity} from './complicity.js';
import {streetDeck} from './streetDeck.js';
import lines,{banter} from './corpus.js';

export function dialogue(voice){
  const panel=document.getElementById('radio'),btn=document.getElementById('captions');
  const deck=streetDeck();
  const complicity=readComplicity();
  let aftermathPlayed=false;
  let peace=false;
  let enabled=true,returning=false,clock=0,until=0,quiet=0,high=false,steps=0,last=-10,entered=false;
  let chatterAt=0,lastCrossing=null,lastIntent=null;
  const cooldown=new Map(),bags=new Map();
  // Persist only the last few indices for each authored pool.
  let memory={};
  try{memory=JSON.parse(localStorage.getItem('fenrir.lines.v1')||'{}')||{};}catch{}
  function draw(group,key,base=[]){
    const id=group+'.'+key;
    const all=[...new Set([...base,...(banter[group]?.[key]?.split('|')??[])])];
    const history=Array.isArray(memory[id])?memory[id]:[];
    let bag=bags.get(id);
    if(!bag?.length)bag=all.map((_,i)=>i);
    const fresh=bag.filter(i=>!history.includes(i));
    const pool=fresh.length?fresh:bag;
    const index=pool[Math.floor(Math.random()*pool.length)];
    bags.set(id,bag.filter(i=>i!==index));
    memory[id]=[index,...history].slice(0,Math.min(4,Math.floor(all.length/2)));
    try{localStorage.setItem('fenrir.lines.v1',JSON.stringify(memory));}catch{}
    return all[index];
  }
  try{
    enabled=localStorage.getItem('fenrir.subtitles')!=='off';
    returning=localStorage.getItem('fenrir.patrol')==='yes';
  }catch{}
  let mood='',remaining=0,heat=0,rageStroke=false,hold=0,remember=0;
  function resetMood(){
    if(hold>clock){voice.stop();panel.hidden=true;until=clock;}
    mood='';remaining=heat=hold=remember=0;rageStroke=false;
  }
  function express(next,seconds,key=next){
    if(mood===next)return;
    mood=next;remaining=seconds;
    if(next==='傲慢')remember=48;
    if(!enabled||peace||next!=='暴怒'&&(clock<until||key==='傲慢'&&Math.random()>.78))return;
    const line=draw('mood',key);
    panel.dataset.source='mind';
    panel.querySelector('b').textContent='芬里尔 · '+next;
    panel.querySelector('span').textContent=line;
    voice.speak(line,false,next);
    panel.hidden=false;quiet=clock;
    hold=until=clock+Math.max(2.6,1.3+line.length*.115);
  }
  function emotion(dt,raging,blocked=false){
    if(blocked||peace){resetMood();return;}
    if(dt<=0)return;
    heat=Math.max(0,heat-dt*.055);
    remember=Math.max(0,remember-dt);
    if(raging&&!rageStroke){
      rageStroke=true;heat=0;remember=0;
      express('暴怒',6);
    }
    rageStroke=raging;
    if(!mood||raging)return;
    remaining-=dt;
    if(remaining>0)return;
    if(mood==='暴怒')express('冷酷',9,'余怒');
    else mood='';
  }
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
    if(clock<hold||mood&&group!=='people')return;
    const id=group+'.'+key;
    if(peace||!enabled||(!priority&&clock<until+.7)||clock<(cooldown.get(id)||0))return;
    let choices=lines[group][key];
    // Use only reactions supported by the viewer's physics.
    if(id==='people.panic')choices=choices.filter(s=>s.includes('路震'));
    if(!priority&&Math.random()<.23)return;
    const line=draw(group,key,choices);
    if(!line)return;
    cooldown.set(id,clock+(priority?3:9));
    panel.dataset.source=group;
    panel.querySelector('b').textContent=group==='people'?'街道 · 行人':'芬里尔';
    panel.querySelector('span').textContent=line;
    voice.speak(line,panel.dataset.source==='people');
    until=clock+Math.max(2.3,1.1+line.length*.102);
    quiet=clock;panel.hidden=false;
  }
  return {
    emotion,resetMood,
    dispatch(text){return text.replaceAll('格维',dispatchName(complicity));},
    remember(){
      const line=aftermath[complicity];
      if(!line||aftermathPlayed||!enabled||clock<until||mood)return;
      aftermathPlayed=true;panel.dataset.source='memory';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line);
      panel.hidden=false;quiet=clock;until=clock+5.5;
    },
    get mood(){return mood;},
    peace(on){
      resetMood();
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
      const line=draw('street',walk?'go':rain?'rain':'dry',walk?go:wait);
      panel.querySelector('span').textContent=line;
      voice.speak(line,true);

      panel.hidden=false;lastCrossing=walk;until=clock+2.6;chatterAt=clock+4;
    },
    reaction(key){
      if(mood||!enabled||clock<until||clock<(cooldown.get('moves')||0))return;
      const lines={
        salute:['看见没？两只脚一起，稳稳的。','落地满分！……给九分也行。'],
        combo:['一跳，二跳！第三跳你来数。','还想看？那就别眨眼！'],
        brake:['稳住！嘿，正好停在这儿。','这次刹得漂亮吧？']
      }[key];
      const line=draw("moves",key,lines);
      cooldown.set('moves',clock+5);
      panel.dataset.source='mind';panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line,panel.dataset.source==='people');
      quiet=clock;until=clock+2.5;panel.hidden=false;
    },
    quip(line,manual=false){
      if(clock<hold||!enabled||(!peace&&!manual))return;
      panel.dataset.source='mind';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      voice.speak(line,panel.dataset.source==='people');
      until=clock+3.1;panel.hidden=false;
    },
    streetLine(temper,events,direct=false){
      if(!enabled||peace||(!direct&&(clock<until+.6||clock<hold||mood==='暴怒')))return false;
      const entry=deck(temper,events,clock,direct);
      if(!entry)return false;
      panel.dataset.source='mind';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=entry.text;
      panel.hidden=false;quiet=clock;
      hold=until=clock+Math.max(2.6,entry.text.length*.16);
      voice.speak(entry.text,false,({cold:'冷酷',arrogant:'傲慢',rage:'暴怒'})[entry.emotion]);
      return true;
    },
    taunt(temper,line){
      if(peace||!enabled||!line)return;
      const tone=temper==='calm'?'冷酷':temper==='wry'?'傲慢':'暴怒';
      panel.dataset.source='mind';
      panel.querySelector('b').textContent='芬里尔';
      panel.querySelector('span').textContent=line;
      panel.hidden=false;quiet=clock;
      hold=until=clock+Math.max(2,line.length*.15);
      voice.speak(line,false,tone);
    },
    intent(temper,status){
      if(!peace&&(status==='接管'||status==='完成'))resetMood();
      if(!peace&&['放行','打量','佯退','重踏','后拖','横碾','拾取'].includes(status)){
        const forceful=['重踏','后拖','横碾'].includes(status);
        heat+=forceful?1.5:.45;
        if(heat>=({bold:3,calm:5,wry:4}[temper]??4)){
          heat=0;
          if(mood!=='暴怒'){
            remember=0;express('暴怒',6);
          }
        }else if(!mood||forceful&&mood==='傲慢'){
          if(forceful)express('冷酷',8);
          else express('傲慢',10);
        }
      }
      if(mood||clock<hold)return;
      if(status==='巡视'&&remember>0&&clock>=until&&!peace){
        remember=0;express('傲慢',6,'回想');remember=0;return;
      }
      const group=banter[temper]?.[status]?temper:'common';
      const repeat=lastIntent===status;
      if(banter[group]?.[status]&&enabled&&!peace&&clock>=until+.65&&clock>=(cooldown.get(status)||0)){
        cooldown.set(status,clock+9);
        if(Math.random()<(repeat?.36:temper==='calm'?.54:.78)){
          lastIntent=status;
          this.quip(draw(group,status),true);
        }
      }
      if(status==='接管')lastIntent=null;
      const key=({'接管':'start','冲锋':'dash','转向':'pivot','完成':'clear'})[status];
      if(key)say(temper,key,key==='clear'||key==='start');
    },
    scene(beat){
      if(mood||peace||!enabled||!banter.common[beat]||clock<until+.3||Math.random()<.32)return;
      const line=draw('common',beat);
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
