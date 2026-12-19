import {actClock,lookDwell} from './actClock.js';
import {outcomes,writeComplicity} from './complicity.js';
const fen='芬里尔',courier='格维',witness='路人',dispatch='调度台';

export function verdictAct(emit,storage){
  const act=actClock(emit),{at,line,cue,ask}=act;
  const exitGlance=lookDwell(1,()=>emit('aside','别急着看路口呀，路又跑不掉。'));
  const silentLook=lookDwell(4,()=>act.select(0));
  line(3,courier,'……还差两个路口。……谁在那儿？');
  cue(8,'witnessGasp');
  line(10,witness,'哥们儿！你穿着信使服——你认识它对不对？帮我说句话！我包里什么都没有，我就是加班刚出来……');
  line(17,fen,'来得正好，格维。我还以为你要绕远路呢。');
  cue(22,'openExit');
  line(22,courier,'……芬里尔，他跟我没关系。你放他走。');
  line(24.5,fen,'可以啊。那你走过来，站到他那个位置。');
  line(26.7,'','');
  line(28.2,fen,'今晚这条街，我只放一个站着走出去。');
  line(30.5,fen,'上次是我点头放你走。这次换你点头，格维。');
  line(33.05,fen,'很简单的。你点一下头，前面的路我让开——不用你动手。');
  line(36,witness,'别……别点头！求你了，我手机里还有我妈刚发的消息，我还没回——我害怕！求你了，让我走吧……');
  line(41.7,courier,'我……我也得……');
  line(43.2,dispatch,'……格维？你那边怎么有人在哭？','whisper');
  line(45.6,fen,'快一点哦。雨越下越大了。');
  ask(36,12,['移开视线，什么也不说','开口自保：「放我走，别管他」',
    '向前一步：「放了他，我留下」','砸响路边车警报：「别把你的事推给我！」'],0,(i,t)=>{
    const result=outcomes[i];
    const saved=writeComplicity(result,storage);
    emit('decision',{result,saved});
    const start=Math.max(t,48);
    if(i===0){
      line(start,witness,'……你看着我啊。你别转过去……');
      line(start+2.45,fen,'嗯，我懂了。不说话，就是留自己咯。');
      cue(start+5.25,'witnessHit');line(start+5.25,'','');
      cue(start+7.45,'stepAside');
      line(start+7.45,fen,'走吧，格维。别装没看见——这次可是你点的头。');
      line(start+11.75,dispatch,'……07。收到。位置已记录。','cold');
    }else if(i===1){
      line(start,courier,'……你刚才说好的。放我走……别管他。');
      line(start+2.75,'','');
      line(start+3.95,fen,'爽快多了。我就喜欢你这样，不装。');
      cue(start+6.75,'witnessHit');line(start+6.75,'','');cue(start+7.5,'stepAside');
      line(start+8.4,fen,'去吧。以后我们俩之间，就别再提“好人”两个字了。');
      line(start+13.15,courier,'……我出来了。别问。');
    }else if(i===2){
      cue(start,'trade');
      line(start,courier,'放了他！你要玩找我——我留下！');
      cue(start+3,'releaseWitness');
      line(start+7.2,fen,'跑得真快啊。连头都没替你回一下。');
      line(start+10.6,courier,'……反正他走了。');
      line(start+12.9,fen,'嗯，他走了。现在，整条街就剩我们俩了。');
      cue(start+12.9,'approach');
    }else{
      line(start,courier,'别把你的事推给我！要踩你自己踩！');
      cue(start+3,'smash');
      line(start+4.2,fen,'……真扫兴。','冷酷');
      cue(start+6.2,'defianceHit');line(start+6.2,'','');
      line(start+9.6,dispatch,'格维，刚那声震动怎么回事？你旁边的人呢？');
      line(start+13.7,courier,'……我不知道。灯全灭了，我什么都没看见。');
    }
    if(i<2)cue(start+17,'walkExit');
    cue(start+19,'clearLine');
    at(start+29,()=>act.end(result));
  });
  return Object.assign(act,{
    input(dt,look){
      if(dt<=0||act.ended)return;
      if(act.time>=22&&act.time<36)exitGlance(dt,look.exit);
      if(act.choice)silentLook(dt,look.exit);
    }
  });
}
