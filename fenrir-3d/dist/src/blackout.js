import {stops} from './nightShift.js';

const lines=[
  ['七号，猜猜看。把这条街的声音关掉，要几下？','市政广播　请立即停止干扰街区供电。'],
  ['七号　我每天收工都来这里看书。','哦，那你选。书店，还是北岸的夜班？'],
  ['北岸调度　末班船还在等岸上的信号。','最后一次。你要我听谁的？']
];

export function blackout(event){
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
    time+=dt;
    if(phase==='walk'&&ready&&distance<1.75)enter('ask','inspect',5.8);
    else if(phase==='ask'&&time>=6.2)enter('choice');
    else if(phase==='switch'){
      if(!switched&&time>=1.7){switched=true;resolve();}
      if(time>=6.6){
        if(stage===2)enter('aftermath','turnAway',5.7);
        else{stage++;ready=false;enter('walk');}
      }
    }else if(phase==='aftermath'&&time>=7)enter('end');
  }
  function caption(){
    if(phase==='walk')return ['雨港广播　请为末班船保留进港灯号。','七号　街角那家便利店，第一次这么安静。',book?'七号　回头还能看见书店的灯。':'七号　书店的招牌也灭了。'][stage];
    if(phase==='ask'||phase==='choice')return lines[stage][time<3&&phase==='ask'?0:1];
    if(phase==='switch'){
      if(time<1.7)return stage===0?(answer?'听见啦。':'你说停？'):stage===1?(book?'这家？好呀。':'嗯，北岸。'):answer?'船上的人？':'听你的？';
      if(time<2.55)return '';
      return stage===0?(answer?'刚才那个广播，我听得可清楚了。':'我停了呀。你看，我一步都没动。'):
        stage===1?(book?'窗边第二排。你每次都坐那儿吧？':'书看到哪一页了？别忘了折个角。'):
        answer?(book?'那就把你读书的那盏借给他们。':'说好了，给北岸留一盏。'):(book?'好啊。你的书店还亮着。':'好。最后这一下，算你选的。');
    }
    if(phase==='aftermath'&&time<3.4)return power[2]?'北岸调度　收到灯号。末班船可以靠岸。':'北岸调度　看不见灯标。今晚停航。';
    return power[2]?'你看，他们还以为是我帮了忙。':book?'你那一页，我可给你留着呢。':protested?'这次我真的停了。怎么不说话了？':'听，广播终于不吵了。';
  }
  return {update,choose,caption,power,get focus(){return stage===2&&answer&&book?1:stage;},get stage(){return stage;},get phase(){return phase;},
    get time(){return time;},get stop(){return stops[stage];},get action(){return action;},
    get ready(){return ready;},set ready(v){ready=v;},get ending(){return ending;},
    get options(){return [['叫他停手','指向广播'],['保住书店','保住北岸'],[book?'留下书店':'关掉最后一盏','给船留灯']][stage];}};
}
