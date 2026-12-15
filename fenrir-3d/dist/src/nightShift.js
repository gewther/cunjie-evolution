// Rainport side story. Coordinates in metres, shared by the AI and street lights.
export const stops=[
  {name:'雨港便利',z:18,park:8,line:'小个子，停电了。跟我走，咱俩把这条街点亮。',reply:'亮了。冰柜里的雪糕保住了。'},
  {name:'夜航书店',z:-4,park:-14,line:'书店还开着。窗边那个，拿手机照着看了半天了。',reply:'这下他能看清下一页了。'},
  {name:'北岸物流',z:-26,park:-31,line:'最后一盏。接好，等会儿记得抬头。',reply:'整条街都有灯了。还有一盏，给你。'}
];
export const colors=[0x76efff,0xffcb73,0xe0a8ff];
export const names=['低','中','高'];
export const curb=-14.1;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=v=>Math.max(-1,Math.min(1,v));
export const face=stop=>Math.atan2(curb-2,stop.z-stop.park);

// The motion controller supplies the predicted stopping position at each
// stride boundary. Turn in place at each end of the walk to avoid sidestepping.
export function companion(game,camera){
  let gesture;
  return {decide(origin,yaw,scale,stride,braking){
    const stop=game.stop, dz=stop.park-origin.z;
    const walking=Math.abs(dz)>.55;
    const heading=walking?Math.atan2(2-origin.x,dz):face(stop);
    const angle=wrap(heading-yaw);
    if(Math.abs(angle)>.07)return {turn:clamp(angle/.52),forward:0};
    if(walking)return {turn:0,forward:clamp(Math.abs(dz)/stride)};
    const idle={turn:0,forward:0};
    if(braking)return idle;
    game.ready=true;
    if(game.action&&gesture!==game.action){
      gesture=game.action;
      return {turn:0,forward:0,side:0,gesture:{act:gesture.act,duration:gesture.duration,spectator:{root:camera}}};
    }
    return idle;
  }};
}

// No real-time callbacks. The game clock controls listening, retries and the
// lights, so background tabs and pausing never eat a note.
export function nightShift(onEvent,random=Math.random){
  let phase='walk',stage=0,time=0,played=0,matched=0,mistakes=0,miss=0,lit=0;
  let pattern=[],action=null,ready=false;
  function enter(next){
    phase=next;time=0;
    onEvent('phase',next);
  }
  function listen(){
    matched=played=0;miss=0;
    enter('listen');
  }
  function start(){
    let prev=-1;
    pattern=Array.from({length:stage+2},()=>{
      // Consecutive lights always differ, even on small or muted screens.
      prev=prev<0?Math.floor(3*random()):(prev+1+Math.floor(2*random()))%3;
      return prev;
    });
    mistakes=0;listen();
  }
  function repeat(){
    if(phase==='echo')listen();
  }
  function press(key){
    if(phase!=='echo'||!Number.isInteger(key)||key<0||key>2)return;
    if(pattern[matched]!==key){
      mistakes++;miss=.72;onEvent('miss',key);return;
    }
    miss=0;matched++;onEvent('note',key);
    if(matched===pattern.length){
      action={act:'light',duration:4.2};
      enter('light');
    }
  }
  function update(dt,distance){
    if(!(dt>0))return;
    time+=dt;miss=Math.max(0,miss-dt);
    if(phase==='walk'&&distance<1.75&&ready)start();
    else if(phase==='listen'){
      if(played<pattern.length&&time>=1.25+played*.82)onEvent('note',pattern[played++]);
      if(time>=1.25+pattern.length*.82)enter('echo');
    }else if(phase==='light'){
      if(lit===stage&&time>=1.86){
        lit++;onEvent('light',stage);
      }
      if(time>=4.45){
        if(lit===stops.length){
          action={act:'bow',duration:4.8};enter('sky');
        }else{
          stage++;ready=false;action=null;enter('walk');
        }
      }
    }else if(phase==='sky'&&time>=5.2)enter('end');
  }
  return {update,press,repeat,get stop(){return stops[stage];},get stage(){return stage;},
    get phase(){return phase;},get time(){return time;},get pattern(){return pattern;},
    get played(){return played;},get matched(){return matched;},get mistakes(){return mistakes;},
    get miss(){return miss;},get lit(){return lit;},get action(){return action;},
    get ready(){return ready;},set ready(v){ready=v;}};
}
