// NPC steering is evaluated once per stride. The committed downswing can miss.
export function hunt(people,playful=false,temper="bold"){
  let attempts=0;
  let marked=null,target=null,age=0,last=null,status='搜索';
  function decide(origin,yaw,scale,stride,braking){
    if(controller.done)return {turn:0,forward:0};
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    function relative(p){
      const dx=p.root.position.x-origin.x,dz=p.root.position.z-origin.z;
      const x=dx*cos-dz*sin,z=dx*sin+dz*cos;
      return {x,z,angle:Math.atan2(x,z),distance:Math.hypot(dx,dz)};
    }
    if(!target||target.dead||age>9){
      if(target)last=target;
      let min=Infinity;
      target=null;age=0;
      for(const p of people){
        if(p.dead)continue;
        const {distance,angle}=relative(p);
        const cost=distance+Math.abs(angle)*(temper==="bold"?7:3)+(last===p?30:0);
        if(cost<min){min=cost;target=p;}
      }
    }
    marked=target;
    if(!target){controller.done=true;status='已清场';return {forward:0,turn:0};}
    age++;
    const {x,z,distance,angle}=relative(target);
    // A committed charge follows the current lane until the next footfall.
    const aligned=Math.abs(angle)<.29;
    const rush=!playful&&aligned&&distance>stride*(temper==='calm'?3.8:temper==='wry'?2.6:1.65);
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
  const controller={temper,playful,done:false,decide,get marked(){return marked;},get status(){return status;}};
  return controller;
}
