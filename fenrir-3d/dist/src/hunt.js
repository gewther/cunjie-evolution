export function steer(angle,braking,tempo,run){
  if(Math.abs(angle)>.74)return braking?{forward:0,turn:0}:{forward:0,turn:0,pivot:angle,tempo};
  return {turn:Math.max(-1,Math.min(1,angle/.55)),forward:1,run:run&&Math.abs(angle)<.29};
}
// NPC steering is evaluated once per stride. The committed downswing can miss.
export function hunt(people,playful=false,temper="bold",crowd=null,random=Math.random){
  let attempts=0;
  const autonomous=!!crowd&&!playful;
  const skip=new Map();
  const rest={forward:0,turn:0};
  let clock=0,previous='',follow=null,goal=null;
  // Cooldowns are measured in simulated seconds. A committed look survives
  // braking, but is valid only while that person is still within reach.
  let stoppingFor=null,prior='',lastRest='',penultimateRest='',scanSide=0;
  const tempo=temper==='calm'?1.13:temper==='wry'?1:.88;
  function survey(){
    const choices=['scan','listen','breathe'].filter(act=>act!==lastRest);
    // Break ABAB loops. Two expressive beats always resolve into stillness.
    const settle=lastRest&&penultimateRest&&![lastRest,penultimateRest].includes('breathe');
    const act=settle?'breathe':choices[Math.floor(random()*choices.length)];
    if(act==='scan'||!lastRest)scanSide=1-scanSide;
    penultimateRest=lastRest;lastRest=act;
    const duration=({scan:2.3,listen:1.65,breathe:3.6})[act]*tempo*(.9+.2*random());
    return {...rest,side:scanSide,gesture:{act,duration}};
  }
  const weights={
    bold:[8,13,6,28,12,19,14],
    calm:[30,7,18,8,12,20,5],
    wry:[14,31,9,11,8,5,22]
  };
  const moves=['spare','fake','watch','roll','pull','heavy','devour'];
  function pick(canGrab){
    const odds=weights[temper]??weights.bold;
    const pool=moves.map((m,i)=>m===previous||m==='devour'&&!canGrab?0:odds[i]*(m===prior ? .28 : 1));
    let draw=random()*pool.reduce((a,b)=>a+b,0);
    return moves[pool.findIndex(n=>(draw-=n)<0)]??'heavy';
  }
  function encounter(person,x,z,scale,action){
    const side=x>=0?0:1;
    const canGrab=z>=3*scale&&(Math.abs(x)/scale-3.4)**2+(z/scale-6)**2<=12.25;
    if(action==='fake')action=canGrab&&random()<.62?'devour':'roll';
    else if(action==='watch')action=random()<.55?'spare':'pull';
    else action=pick(canGrab);
    prior=previous;previous=action;
    status=({spare:'放行',fake:'佯退',watch:'打量',roll:'横碾',pull:'后拖',heavy:'重踏',devour:'拾取'})[action];
    const act=({spare:'dismiss',fake:'turnAway',watch:'inspect'})[action];
    target=goal=null;last=person;age=0;
    if(action==='fake'||action==='watch')follow={person,action};
    else skip.set(person,clock+(action==='spare'?18:6));
    if(action==='spare')marked=null;
    if(act)return {...rest,gesture:{act,spectator:person,duration:(action==='fake'?1.65:2.15)*tempo},side};
    return {...rest,strike:person,side,action,crowd};
  }
  let marked=null,target=null,age=0,last=null,status='搜索';
  function decide(origin,yaw,scale,stride,braking){
    if(controller.done)return {turn:0,forward:0};
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    function relative(p){
      const dx=p.root.position.x-origin.x,dz=p.root.position.z-origin.z;
      const x=dx*cos-dz*sin,z=dx*sin+dz*cos;
      return {x,z,angle:Math.atan2(x,z),distance:Math.hypot(dx,dz)};
    }
    if(autonomous){
      if(follow){
        const {person,action}=follow;follow=null;
        const {x,z}=relative(person);
        if(!person.dead&&!person.locked&&z>=0&&z<8.6*scale&&Math.abs(x)<4.9*scale)
          return encounter(person,x,z,scale,action);
        skip.set(person,clock+10);
      }
      // Commit to a street location, never chase a moving coordinate.
      // Reconsider everyone within reach before spending another stride.
      const committed=stoppingFor;
      stoppingFor=null;
      let best=null,cost=Infinity,live=false;
      for(const p of people){
        if(p.dead||p.locked)continue;
        live=true;
        if(skip.get(p)>clock)continue;
        const {x,z}=relative(p);
        if(z<0||z>=8.6*scale||Math.abs(x)>=4.9*scale)continue;
        if(p===committed){best=p;break;}
        const rank=Math.abs(z-5*scale)+Math.abs(Math.abs(x)-2.8*scale);
        if(rank<cost){best=p;cost=rank;}
      }
      if(best){
        marked=best;
        if(braking){stoppingFor=best;status='收步';return {...rest,look:best};}
        const {x,z}=relative(best);
        return encounter(best,x,z,scale);
      }
      if(goal&&(age>=4||relative(goal).distance<4.5*scale||target.dead||target.locked)){
        skip.set(target,clock+8);last=target;goal=target=null;
      }
      if(live&&!target&&!people.some(p=>!p.dead&&!p.locked&&!(skip.get(p)>clock))){
        status='巡视';marked=null;
        return braking?rest:survey();
      }
    }
    if(!target||target.dead||age>9){
      if(target)last=target;
      let min=Infinity;
      target=null;age=0;
      for(const p of people){
        if(p.dead||p.locked||skip.get(p)>clock)continue;
        const {distance,angle}=relative(p);
        let cluster=0;
        if(autonomous)for(const q of people){
          if(q===p||q.dead||q.locked||skip.get(q)>clock)continue;
          const a=p.root.position,b=q.root.position;
          if((a.x-b.x)**2+(a.z-b.z)**2<49*scale*scale)cluster++;
        }
        const cost=distance-Math.min(4,cluster)*2.4*scale+Math.abs(angle)*(temper==="bold"?7:3)+(last===p?30:0);
        if(cost<min){min=cost;target=p;}
      }
    }
    if(autonomous&&target&&!goal)goal={root:{position:{...target.root.position}}};
    marked=target;
    if(!target){controller.done=true;status='已清场';return {forward:0,turn:0};}
    age++;
    const {x,z,distance,angle}=relative(goal??target);
    // A committed charge follows the current lane until the next footfall.
    const aligned=Math.abs(angle)<.29;
    const rush=!playful&&aligned&&distance>stride*(temper==='calm'?(autonomous?2.8:3.8):temper==='wry'?2.6:1.65);
    if(autonomous){
      status=rush?'冲锋':Math.abs(angle)>.74?(braking?'收步':'转向'):'跨步';
      return steer(angle,braking,tempo,rush);
    }
    if(rush){
      status='冲锋';
      return {turn:angle/.55,forward:1,run:true};
    }
    if(z>=(playful?2.5:-.2)*scale&&z<8.6*scale&&Math.abs(x)<4.9*scale){
      status='蓄力';
      if(braking)return {forward:0,turn:0};
      last=target;
      const strike=target;
      target=null;
      attempts++;
      const tease=playful||(temper==='wry'&&attempts%2===0&&z>2.5*scale);
      return {forward:0,turn:0,strike,tease,side:x>=0?0:1};
    }
    if(playful&&z>=0&&z<2.5*scale&&Math.abs(x)<4.9*scale)return {turn:0,forward:-.65};
    status=Math.abs(angle)>.65?'转向':'追踪';
    return {turn:Math.max(-1,Math.min(1,angle/.42)),
      forward:Math.abs(angle)>.65?0:Math.max(.24,Math.min(1,(distance-4*scale)/stride))};
  }
  const controller={temper,playful,done:false,advance(dt){clock+=dt;},decide,get marked(){return marked;},get status(){return status;}};
  return controller;
}
