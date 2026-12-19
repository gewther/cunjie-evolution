export const complicityKey='fenrir.complicity.v1';
export const outcomes=['silent_accomplice','active_accomplice','traded_self','defied'];
export function readComplicity(storage){
  try{
    const value=(storage??globalThis.localStorage).getItem(complicityKey);
    return outcomes.includes(value)?value:'none';
  }catch{return 'none';}
}
export function writeComplicity(value,storage){
  if(!outcomes.includes(value))return false;
  try{(storage??globalThis.localStorage).setItem(complicityKey,value);return true;}
  catch{return false;}
}
export const implicated=value=>value===outcomes[0]||value===outcomes[1];
export const dispatchName=value=>implicated(value)?'07':'格维';
export const aftermath={
  silent_accomplice:'怎么又不说话了？上次你闭嘴的时候，挺听话的。',
  active_accomplice:'站我这边，走路是不是顺畅多了？',
  traded_self:'替人留下那一步，我还记着。今天还往前站吗？',
  defied:'格维，下次手伸向车窗前，先想想灯是怎么灭的。'
};
