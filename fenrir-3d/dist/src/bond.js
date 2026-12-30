export const bondKey='fenrir.bond.v1';
const counters=['encounters','obedience','defiance','escapes','deaths','favors','strolls'];
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
function normalize(raw){
  const b={};
  for(const key of counters)b[key]=count(raw?.[key]);
  b.lastOutcome=typeof raw?.lastOutcome==='string'?raw.lastOutcome:'';
  b.lastTemper=['calm','wry','bold'].includes(raw?.lastTemper)?raw.lastTemper:'';
  return b;
}
// Accessing the localStorage property itself may raise SecurityError.
const store=s=>s===undefined?globalThis.localStorage:s;
export function readBond(storage){
  try{return normalize(JSON.parse(store(storage)?.getItem(bondKey)||'null'));}
  catch{return normalize();}
}
export function recordBond(delta={},storage){
  const b=readBond(storage);
  for(const k of counters)b[k]=Math.min(Number.MAX_SAFE_INTEGER,b[k]+count(delta[k]));
  const next=normalize({...b,lastOutcome:delta.lastOutcome??b.lastOutcome,lastTemper:delta.lastTemper??b.lastTemper});
  try{store(storage)?.setItem(bondKey,JSON.stringify(next));}catch{}
  return next;
}
export function resetBond(storage){
  try{store(storage)?.removeItem(bondKey);}catch{}
  return normalize();
}
const profiles={
  stranger:['初次接触','陌生的频率。让我听听你是谁。'],
  pet:['驯顺惯犯','我还没开口，你就知道该往哪儿靠。'],
  rebel:['倔强死扛','每次都敢抬头。下次也别让我失望。'],
  survivor:['逃生熟手','我一松劲，你比液压表反应还快。'],
  familiar:['已标记熟人','七号。你的脚步声我单独存了一份。']
};
export function bondPersona(bond){
  const {encounters,obedience:o,defiance:d,escapes}=normalize(bond);
  const id=!encounters?'stranger':o>=3&&o-d>=2?'pet':d>=3&&d-o>=2?'rebel':
    escapes>=3&&Math.abs(o-d)<2?'survivor':'familiar';
  const [label,summary]=profiles[id];
  return {id,label,summary};
}
export function recall(c,temper,picker=c.picker){
  const b=readBond(c.storage);
  return b.encounters>=2?picker?.pick('bond_'+bondPersona(b).id,temper):'';
}
