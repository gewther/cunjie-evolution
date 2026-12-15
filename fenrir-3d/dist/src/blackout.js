import {stops} from './nightShift.js';

// Each row starts at a simulation-clock offset. Empty text leaves the shot quiet.
function track(rows,t){
  for(let i=rows.length-1;i>=0;i--)if(t>=rows[i][0])return rows[i][1];
  return '';
}
const approach=[
  '雨港广播　北岸轮渡今晚收班后永久停运。谢谢各位这三十二年的照顾。',
  '格维　阿岚？刚才断了。你还在书店吗？',
  '北岸调度　末班船已到港外。请确认岸灯。'
];
const scenes=[
  [[0,'夜航书店 · 阿岚　格维，顺路帮我捎两碗面吧。一碗不要葱，另一碗——'],
   [3.8,''],[4.8,'咦，断了？我听得见她。'],[8,'格维，你猜，要几下才能让整条街都安静？']],
  [[0,'阿岚　看窗户。我每天闪两下，我爸就拉两声汽笛。'],
   [3.8,'港外　两声短笛，一前一后。'],[5.9,'阿岚　听见没？今天是他最后一班。明天就退休了。'],
   [9.8,'他在船上啊。那，窗户和码头，选一个吧。'],
   [13.2,'格维　这两盏灯，你明明都能留。']],
  [[0,'末班船 · 老陈　我闺女在夜航书店。她那边还好吗？'],
   [3.7,'北岸调度　岸灯一灭就得返航。老陈，这趟回去就没下一趟了。'],
   [8,'格维，我给你一次改口的机会。']]
];
const questions=['市政广播　请立即停止干扰供电。','嗯，能啊。我想听你亲口说，哪一盏可以不要。','最后听你一次。想好了？'];
const options=[['叫他停手','让他听广播'],['保住书店','保住北岸']];
const askLength=[11.7,16.4,11.8];

export function blackout(event,cue=()=>{}){
  const power=[true,true,true];
  let stage=0,phase='walk',time=0,ready=false,action=null;
  let protested=false,book=false,answer=0,switched=false,ending='';
  function enter(next,act,duration){
    phase=next;time=0;
    action=act?{act,duration}:null;
  }
  function choose(i){
    if(phase!=='choice'||(i!==0&&i!==1))return;
    answer=i;
    if(stage===0)protested=i===0;
    if(stage===1)book=i===0;
    switched=false;
    const spared=(stage===1&&book)||(stage===2&&answer===1&&!book);
    enter('switch',spared?'wave':'dismiss',4.8);
  }
  function change(i){
    if(!power[i])return;
    power[i]=false;event(i);
  }
  function resolve(){
    if(stage===0)change(0);
    if(stage===1&&!book)change(1);
    if(stage===2){
      if(answer===0){
        change(2);
        ending=book?'只剩书店':'全街停电';
      }else{
        change(1);
        ending='北岸留灯';
      }
    }
  }
  function update(dt,distance){
    if(!(dt>0))return;
    const before=time;
    time+=dt;
    const crossed=t=>before<t&&time>=t;
    if(phase==='walk'&&ready&&distance<1.75){
      enter('ask','inspect',5.8);
      cue(stage===0?'bell':'radio');
    }else if(phase==='ask'){
      if(stage===0&&crossed(3.8))cue('static');
      if(stage===1){
        for(const t of [2.1,3.05])if(crossed(t))cue('click');
        for(const t of [4.05,5.02])if(crossed(t))cue('horn');
      }
      if(time>=askLength[stage])enter('choice');
    }else if(phase==='switch'){
      if(!switched&&time>=1.7){switched=true;resolve();}
      if(time>=7.4){
        if(stage===2)enter('aftermath','turnAway',5.7);
        else{stage++;ready=false;enter('walk');}
      }
    }else if(phase==='aftermath'){
      if(crossed(.25))cue('radio');
      if(crossed(4.2))cue(power[2]?'horn':'static');
      if(time>=12.6)enter('end');
    }
  }
  function caption(){
    if(phase==='walk')return approach[stage];
    if(phase==='ask')return track(scenes[stage],time);
    if(phase==='choice'){
      if(time>=8&&time<12)return [
        '格维，你还在等她把话说完吗？',
        protested?'你上次叫我停，我停了。现在轮到你了。':'要我把刚才那段广播学给你听吗？',
        book?'她还在按开关。你听，每次都隔一秒。':'你说留北岸。我还记得，你呢？'
      ][stage];
      return questions[stage];
    }
    if(phase==='switch'){
      if(time<1.7)return stage===0?(answer?'听见啦。':'你说停？'):stage===1?(book?'这扇窗？':'嗯，北岸。'):answer?'留岸灯？':'好啊。';
      if(time<2.7)return '';
      if(stage===0)return answer?'广播里那个人，刚才说了三次「请」。':'我停了呀。你看，我一步都没动。';
      if(stage===1)return book?'窗边第二排。你每天收工都坐那儿，我记得。':'阿岚　格维，我爸要是问，你说我去拿面了。';
      if(answer)return book?'那就把她的窗灯借给码头。':'你答应老陈的，我可替你办到了。';
      return book?'好。你和她都能看清书了。':'北岸调度　格维？刚才不是说好了给我们留着吗？';
    }
    if(time<4.2)return power[2]?'北岸调度　准许靠岸。老陈，辛苦了。':'北岸调度　取消靠岸。末班船原路返回。';
    if(time<5.6)return '';
    if(time<9.3)return power[2]?'老陈　她没闪灯。她是不是还在外面等我？':
      book?'阿岚　是不是太远了？我再闪两下。':'阿岚　我连他什么时候走的都没看见。';
    return power[2]?'你看，他们还以为是我帮了忙。':book?'两下。她以为我没数过吗？':
      protested?'这次我真的停了。怎么不说话了？':'听，广播终于不吵了。';
  }
  return {update,choose,caption,power,get focus(){return stage===2&&answer&&book?1:stage;},
    get stage(){return stage;},get phase(){return phase;},get time(){return time;},get stop(){return stops[stage];},
    get action(){return action;},get ready(){return ready;},set ready(v){ready=v;},get ending(){return ending;},
    get protested(){return protested;},get choseBook(){return book;},
    get options(){return options[stage]??[book?'留下书店':'也关掉岸灯','给船留灯'];}};
}
