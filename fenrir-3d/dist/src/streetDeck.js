import {lines} from './streetLines.js';

// Called on state changes only. Never queue dialogue past its event.
export function streetDeck(random=Math.random){
  const ready=new Map();
  let next=0,last='';
  return (temper,events,now,direct=false)=>{
    if(!direct&&now<next)return;
    const pool=lines.filter(x=>(x.temper===temper||x.temper==='common')&&
      events.includes(x.event)&&now>=(ready.get(x.id)??0));
    if(!pool.length)return;
    const rank=x=>x.priority+(events[0]===x.event?1:0);
    const best=Math.max(...pool.map(rank));
    const picks=pool.filter(x=>rank(x)===best);
    const weight=x=>x.weight*(last===x.id ? .15 : 1);
    let n=random()*picks.reduce((s,x)=>s+weight(x),0);
    const line=picks.find(x=>(n-=weight(x))<=0)??picks.at(-1);
    ready.set(line.id,now+line.cooldown);
    last=line.id;next=now+8;
    return line;
  };
}
