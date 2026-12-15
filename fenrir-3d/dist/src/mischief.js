// Each decision runs at a stride boundary. Keep a small recent cast and
// repertoire so the machine changes its routine even on a quiet street.
const acts={
  bluff:['假动作',3.15,['哎，没踩。你刚刚是不是偷偷闭眼了？','这一脚值九分。扣一分，观众跑了。','猜错了吧？我只是在活动脚踝。']],
  inspect:['歪头打量',3.6,['你脖子不酸吗？算了，我蹲下来。','这么小的步幅，倒腾得倒挺快。','看清楚了？这才是我的正脸。']],
  wave:['挥手',3.05,['喂，下面那位。挥个手又不收你停车费。','我都打招呼了，你倒是回一个啊。','拍照记得开广角。上次又把我耳朵裁了。']],
  pose:['摆造型',3.35,['三十米的身高，还得等红灯。','驾驶员，这个角度看，我肩甲是不是很帅？','我听见快门声了。再给你三秒。']],
  splash:['踩水',2.8,['下雨还跑这么快？我帮你洗洗鞋。','这条街的排水，我替你们测过了。','伞举高点。对，再高二十米。']]
};
export function mischief(people,temper,wet,speak,random=Math.random){
  const extras={
    bluff:['欸，别躲呀，地上有只……骗你的。','刚才那下算我晃到你了吧？','好好好，不闹了。','这招我对着玻璃练了半天。'],
    inspect:['你在说话？等会儿，我离得太远了。','原来从这个高度看街道是这样的。','抬头累吧？换我低头。','嘿，我的影子把你整个盖住了。'],
    wave:['我挥小点，省得起风。','嗨！对，说你呢。','看这边！别光拍尾巴。','手举高点，我看得见。'],
    pose:['等会儿，尾巴还没摆好。','拍完了没？这姿势挺累的。','这张别删，我要看。','我数到三你再拍啊。'],
    splash:['哎呀。鞋没湿吧？','我小时候也爱踩这个。','你看，雨又往天上飞了。','这一脚下去，水坑搬家了。'],
    invite:['看见你啦！','再挥一次，我学学。','早啊……呃，现在几点？','你是在叫我吗？']
  };
  const bags=new Map();
  function pick(key,lines){
    let pool=bags.get(key);
    if(!pool?.length)pool=lines;
    const fresh=pool.filter(line=>!said.includes(line));
    const choices=fresh.length?fresh:pool;
    const line=choices[Math.floor(random()*choices.length)];
    bags.set(key,pool.filter(x=>x!==line));
    said.push(line);if(said.length>5)said.shift();
    return line;
  }
  let target=null,age=0,status='找观众',lastLine='',turns=0;
  let caller=null, calls=0;
  const responses=[
    ['wave','看见了，别跳了。我在这儿都看得见。'],
    ['inspect','又是你？等一下，我把耳朵凑过来。'],
    ['bow','好吧，今天的谢幕礼送你。'],
    ['pose','拍合照？往旁边站点，别被我的影子挡住了。']
  ];
  // Only the current take can affect the next invitation. Never retain
  // screenshots or camera references in the short-term memory.
  let memory=null,take=0,gotShot=false,encore=false;
  function rememberShot(gesture,result,book){
    if(gesture.take!==take||!take)return;
    if(!result.stamp){
      if(gotShot)return '这次回应已经拍到了，刚才的成绩保留。';
      if(gesture.retry)return '这次补拍结束，下次呼叫换个动作。';
      memory={retry:true,act:gesture.act,left:30};
      return '回到街头，等动作结束后点「补拍」。30 秒内再摆一次。';
    }
    gotShot=true;
    memory={missing:book.missing,left:30};
    if(book.fresh&&book.count===4)encore=true;
    if(encore)return '四枚集齐！回到街头，看看格维的专属谢幕。';
    if(book.missing.length)return '30 秒内再呼叫，芬里尔会优先摆出还缺的动作。';
    return '四枚都在相册里了，可以继续刷新分数。';
  }
  // Sample the courier without allocating per frame. A visit ends only
  // beyond the outer radius, so pacing along the edge cannot repeat a hello.
  let visitor=null,nearTime=0,still=0,px=0,pz=0,visited=false,visits=0;
  let cooldown=0,alarm=null;
  function observe(dt,position,origin,scale){
    if(dt<=0)return;
    if(!position){memory=null;encore=false;}
    else if(memory&&(memory.left-=dt)<=0)memory=null;
    cooldown=Math.max(0,cooldown-dt);
    if(alarm&&(alarm.life-=dt)<=0)alarm=null;
    if(!position||Math.hypot(position.x-origin.x,position.z-origin.z)>27*scale){
      visitor=null;nearTime=still=0;visited=false;
      return;
    }
    nearTime+=dt;
    if(caller){visited=true;return;}
    if(!visitor||Math.hypot(position.x-px,position.z-pz)>.32){
      px=position.x;pz=position.z;still=0;
    }else still+=dt;
    visitor=position;
  }
  function hear(point){
    if(caller||cooldown||alarm)return;
    alarm={x:point.x,z:point.z,life:3.5};
  }
  function call(root){
    if(caller)return;
    alarm=null;visited=true;cooldown=9;
    caller={root,plan:memory};memory=null;encore=false;
    target=null;age=0;status='收到呼叫';
  }
  function dismiss(){
    if(caller){caller=null;age=0;status='找观众';}
  }
  const skipped={},recent=[],cast=[],said=[];
  const mood={excitement:.4,curiosity:.8,play:.75,boredom:0};
  const clamp=n=>Math.min(1,Math.max(0,n));
  function decide(origin,yaw,scale,stride,braking){
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    function view(p){
      const dx=p.root.position.x-origin.x,dz=p.root.position.z-origin.z;
      return {distance:Math.hypot(dx,dz),angle:Math.atan2(dx*cos-dz*sin,dx*sin+dz*cos)};
    }
    if(caller){
      const {distance,angle}=view(caller);
      // Stop short of the viewer. Bound the approach near district edges.
      if(age<16 && (Math.abs(angle)>.27 || ((distance>15*scale||distance<11*scale) && age<11))){
        age++;
        status=Math.abs(angle)>.45?'转向你':'向你走来';
        return {turn:Math.max(-1,Math.min(1,angle/.54)),
          // A call can arrive just after a new step started. Back up
          // if that committed step brought the torso too close for a photo.
          forward:Math.abs(angle)>.45?0:Math.max(-1,Math.min(1,(distance-13*scale)/stride))};
      }
      if(braking)return {turn:0,forward:0};
      const {plan,root}=caller, spectator={root};
      let index=calls%responses.length;
      if(plan?.retry)index=responses.findIndex(([id])=>id===plan.act);
      else if(plan?.missing.length){
        for(let offset=0;offset<responses.length;offset++){
          const candidate=(index+offset)%responses.length;
          if(plan.missing.includes(responses[candidate][0])){index=candidate;break;}
        }
      }
      const [act,line]=responses[index];
      if(!plan?.retry)calls=index+1;
      dismiss();status=plan?.retry?'慢速补拍':['向你挥手','俯身倾听','鞠躬致意','合影留念'][index];
      const replies={
        wave:['格维！在这儿！','别跳啦，你那点身高差我看不出来。','收到收到，手放下来歇会儿。'],
        inspect:['靠近点，我听着呢。','又有悄悄话？','好，这回换我听。'],
        bow:['谢谢这位观众。','只给你一个人谢幕，够意思吧。','掌声呢，格维？'],
        pose:['你站我前面，正好。','这回记得把我也拍进去。','等下，给你留个位置。']
      };
      const retry=!!plan?.retry;
      if(retry)speak(pick('retake',['刚才太快啦？这回我数到三。','等你，格维。手都举酸了。','行，再来一遍。耳朵也得拍进去啊。']));
      else speak(pick('call'+act,[line,...replies[act]]));
      gotShot=false;
      return {turn:0,forward:0,side:angle>0?0:1,
        gesture:{act,duration:retry?6:4,spectator,personal:true,retry,take:++take}};
    }
    if(encore&&!visitor)encore=false;
    if(encore){
      if(braking)return {turn:0,forward:0};
      encore=false;cooldown=8;status='格维专属谢幕';
      speak('四张都齐了？那这一下，送给摄影师。');
      return {turn:0,forward:0,side:0,gesture:{act:'encore',duration:3.6}};
    }
    if(!cooldown){
      const greeting=visitor&&!visited&&(still>=.65||nearTime<.8&&!alarm);
      const point=greeting?visitor:alarm;
      if(point){
        const dx=point.x-origin.x,dz=point.z-origin.z;
        const angle=Math.atan2(dx*cos-dz*sin,dx*sin+dz*cos);
        const distance=Math.hypot(dx,dz)/scale;
        if(!greeting||(distance>=5&&distance<=22&&Math.abs(angle)<1.46)){
          if(braking||(greeting&&still<.65))return {forward:0,turn:0};
          alarm=null;cooldown=10;
          // Look where the sound came from, never track a departing visitor.
          const style=greeting?temper:'alarm';
          const [label,duration,lines]={
            bold:['点头招呼',1.42,['哟，格维！就你还敢在我眼前晃！','格维，跟得上吗？','嘿，格维！看我这边。']],
            calm:['俯身问候',2.35,['又是你，格维。怎么偏往我脚下钻？','格维，歇一会儿？我等你。','你站那儿就好，我低点头。']],
            wry:['偷偷招手',2.08,['哎呀，这不是我最经吓的小信使格维吗？今天心跳多少啦？','嘘，格维。咱俩假装没见过。','看见你了。刚才那下不算，我重来。']],
            alarm:['循声回望',1.72,['……刚才是谁碰的？好吧，是我。','嘘，小点声。我已经听见啦。']]
          }[style];
          status=label;
          if(greeting)visited=true;
          if(greeting&&visits++%2===1)speak(pick('return',['又绕回来了？给你留着位置呢。','格维，我就知道你还会回来。']));
          else speak(pick(style,lines));
          return {forward:0,turn:0,side:angle>=0?0:1,
            gesture:{act:'notice',style,angle,duration}};
        }
      }
    }
    if(!target||target.dead||target.locked||age>=6){
      target=null;age=0;
      let best=Infinity;
      for(const p of people){
        if(p.dead||p.locked)continue;
        const {distance,angle}=view(p);
        const score=distance+Math.abs(angle)*4+(cast.includes(p)?14+10*mood.curiosity:0);
        if(score<best){target=p;best=score;}
      }
    }
    const {distance,angle}=target?view(target):{distance:0,angle:0};
    if(target&&age<5&&(distance>10*scale||Math.abs(angle)>.83)){
      age++;
      const run=distance>16*scale&&Math.abs(angle)<.28&&temper==='bold';
      status=run?'小跑靠近':Math.abs(angle)>.6?'转头找人':'散步';
      mood.boredom=clamp(mood.boredom+.16);
      mood.excitement=clamp(mood.excitement+(run?.24:.05));
      return {turn:Math.max(-1,Math.min(1,angle/.57)),forward:Math.abs(angle)>.6?0:clamp((distance-6*scale)/stride),run};
    }
    if(braking)return {turn:0,forward:0};
    const weights={
      bluff:target?1+3*mood.play+(temper==='wry'?3:0):0,
      inspect:target?1+3*mood.curiosity+(temper==='calm'?3:0):0,
      wave:1+2*mood.boredom,pose:1+2*mood.excitement+(temper==='bold'?2:0),
      splash:wet()?3+2*mood.play:0
    };
    const candidates=Object.keys(acts).filter(k=>weights[k]>0);
    const options=candidates.filter(k=>!recent.slice(-Math.min(2,candidates.length-1)).includes(k));
    let roll=random()*options.reduce((n,k)=>n+weights[k],0);
    const overdue=options.filter(k=>skipped[k]>=5).sort((a,b)=>skipped[b]-skipped[a]);
    const act=overdue[0]||options.find(k=>(roll-=weights[k])<=0)||options[0];
    for(const k of candidates)skipped[k]=k===act?0:(skipped[k]||0)+1;
    const invitation=act==='wave'&&target&&!target.panic&&distance<20*scale;
    const [label,duration,standard]=acts[act];
    const lines=invitation?['看见啦。你挥两下就够了。','嗨，小个子。今天你先发现我。','你们那边打招呼都这么卖力吗？']:standard;
    if(invitation){
      target.greeting=2.42;
    }
    const key=invitation?'invite':act;
    lastLine=pick(key,[...lines,...extras[key]]);
    recent.push(act);if(recent.length>2)recent.shift();
    if(target){cast.push(target);if(cast.length>2)cast.shift();}
    status=label;
    const spectator=target;
    target=null;age=0;turns++;
    mood.curiosity=act==='inspect'?.1:clamp(mood.curiosity+.27);
    mood.play=act==='bluff'||act==='splash'?.18:clamp(mood.play+.32);
    mood.excitement=clamp(mood.excitement*.7+(act==='bluff'?.28:0));
    mood.boredom=0;
    if(spectator&&act==='wave'&&!invitation){
      spectator.greeting=2.85;
      spectator.panic=0;
    }
    speak(lastLine);
    return {forward:0,turn:0,gesture:{act,duration:invitation?duration+.85:duration,spectator,invitation},side:angle>0?0:angle<0?1:turns%2};
  }
  return {observe,hear,call,dismiss,rememberShot,get retake(){return !!memory?.retry;},get calling(){return !!caller;},peace:true,temper,decide,get status(){return status;},get marked(){return null;}};
}
