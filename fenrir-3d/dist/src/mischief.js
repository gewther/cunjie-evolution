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
  let target=null,age=0,status='找观众',lastLine='',turns=0;
  let caller=null, calls=0;
  const responses=[
    ['wave','看见了，别跳了。我在这儿都看得见。'],
    ['inspect','又是你？等一下，我把耳朵凑过来。'],
    ['bow','好吧，今天的谢幕礼送你。'],
    ['pose','拍合照？往旁边站点，别被我的影子挡住了。']
  ];
  function call(root){
    if(caller)return;
    caller={root};target=null;age=0;status='收到呼叫';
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
      const spectator=caller;
      const [act,line]=responses[calls++%responses.length];
      dismiss();status=['向你挥手','俯身倾听','鞠躬致意','合影留念'][(calls-1)%4];
      speak(line);
      return {turn:0,forward:0,side:angle>0?0:1,gesture:{act,duration:4,spectator,personal:true}};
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
    const fresh=lines.filter(line=>!said.includes(line));
    const choices=fresh.length?fresh:lines.filter(line=>line!==lastLine);
    lastLine=choices[Math.floor(random()*choices.length)];
    said.push(lastLine);if(said.length>5)said.shift();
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
  return {call,dismiss,get calling(){return !!caller;},peace:true,temper,decide,get status(){return status;},get marked(){return null;}};
}
