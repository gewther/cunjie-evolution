import {stops,curb} from './nightShift.js';

// Playable return walk. The street keeps its real circuit state. Reaching
// the storefront, not a timer, enables the next interaction.
export function lastFerry(game,cue){
  let part='book',at=false,age=0,taps=0,flash=0,auto=false;
  const walking=()=>part==='book'||part==='shop';
  function enter(next){
    part=next;age=0;at=false;auto=false;
  }
  const stop=()=>stops[part==='book'||part==='reply'?1:0];
  function locate(x,z){
    if(!walking())return;
    at=auto?Math.hypot(z-stop().z,x-curb)<.2:Math.abs(z-stop().z)<1.85&&Math.abs(x-curb)<1.8;
    if(at)auto=false;
  }
  function press(){
    if(!walking()||flash>0)return;
    if(!at){auto=!auto;return;}
    if(part==='book'){
      cue('click');
      flash=.62;
      if(++taps===2)enter('reply');
    }else{
      enter('tape');cue('static');
    }
  }
  function update(dt){
    if(!(dt>0))return;
    const previous=age;
    age+=dt;
    flash=Math.max(0,flash-dt);
    if(part==='reply'){
      if(previous<3.55&&age>=3.55)cue(game.power[2]?'bell':'radio');
      if(age>=9.8)enter('shop');
    }else if(part==='tape'){
      if(previous<5&&age>=5)cue('static');
      if(previous<12.8&&age>=12.8)cue('hum');
      if(age>=18.2)enter('free');
    }
  }
  function caption(){
    if(flash>.12)return game.power[1]?'窗灯　咔哒。':'开关　咔哒。灯没亮。';
    if(part==='book'){
      if(at)return taps?'七号　再按一下。':'七号　她把窗灯的开关留给我了。';
      return age<3.6?game.caption():'七号　我想回书店试试那个暗号。';
    }
    if(part==='reply'){
      if(age<3.55)return '';
      if(age<7)return game.power[2]?'阿岚　他到了。刚进门，还穿着救生衣。':
        game.power[1]?'阿岚　以前第二下刚按完，他就回我了。':'七号　开关响了两下。窗户一直黑着。';
      return game.power[2]?'老陈　傻丫头，明天我就从正门进来了。':'阿岚　再等一会儿。下雨，声音传得慢。';
    }
    if(part==='shop')return at?'七号　柜台底下，接单机还有一格电。':'接单机　雨港便利 · 有一条未听完的留言。';
    if(part==='tape'){
      if(age<1)return '';
      if(age<5)return '阿岚 · 留言　……另一碗多放葱。麻烦您，两碗一起出。';
      if(age<9)return '阿岚 · 留言　他开了三十二年夜船。今天总算能一起吃顿热的了。';
      if(age<12.8)return game.power[2]?'店员　我去借个炉子。让他们俩先坐一会儿。':'店员　她刚才打来，说一碗就够了。';
      if(age<14.8)return '';
      return game.protested?'七号，我听你说停的时候，她刚说到「一起」。':
        '广播太吵？没有啊。她连「麻烦您」都说得很清楚。';
    }
    return '';
  }
  return {press,update,locate,caption,manual(){auto=false;},
    get stop(){return stop();},get part(){return part;},get at(){return at;},
    get auto(){return auto;},get age(){return age;},get flash(){return flash;},
    get walking(){return walking();},get locked(){return part==='reply'||part==='tape';},
    get label(){
      if(!at)return auto?'停下':part==='book'?'走回书店':'去便利店';
      return part==='shop'?'播放留言':taps?'再按一次':'按窗灯开关';
    }};
}
