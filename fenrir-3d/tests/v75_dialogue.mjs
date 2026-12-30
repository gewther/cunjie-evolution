import assert from 'node:assert/strict';
import {T,asset} from './helpers/rig.mjs';
const {BANK,FEED_LINES,SPEAKERS,createLinePicker}=await import(asset('src/dialogueBank.js'));
const corpusMod=await import(asset('src/corpus.js'));
const {voices}=await import(asset('src/voices.js'));
const {escapeRun}=await import(asset('src/escape.js'));
const {contact}=await import(asset('src/contact.js'));
const {beginPickup,advancePickup,respond,deathArchive}=await import(asset('src/pickupPlayer.js'));

// 1. Forbidden cheap villain / tutorial-leak terms across both dialogueBank and corpus.
const banned=['蝼蚁','小虫子','小蚂蚁','小老鼠','本大爷','本王','本座','哈哈哈哈','身份确认'];
function scanStrings(node,origin,splitPipe=false){
  if(typeof node==='string'){
    const parts=splitPipe?node.split('|'):[node];
    for(const item of parts){
      assert(item.trim().length>=2&&item.length<=48,`${origin} length out of bounds: ${item}`);
      for(const word of banned)assert(!item.includes(word),`${origin} contains banned term "${word}": ${item}`);
    }
    return;
  }
  if(Array.isArray(node))node.forEach((v,i)=>scanStrings(v,`${origin}[${i}]`,splitPipe));
  else if(node&&typeof node==='object')for(const [k,v] of Object.entries(node))scanStrings(v,`${origin}.${k}`,splitPipe);
}
scanStrings(BANK,'BANK');
scanStrings(FEED_LINES,'FEED_LINES');
scanStrings(corpusMod.default,'corpus.default');
scanStrings(corpusMod.banter,'corpus.banter',true);

// 2. Non-repeating shuffle picker & archive deja-vu trigger.
const picker=createLinePicker(()=>0);
const seen=new Set();
for(let i=0;i<3;i++)seen.add(picker.pick('hold_open','calm'));
assert.equal(seen.size,3,'Three calm hold openings rotate without immediate repeats');
assert.equal(picker.dejavu([],'calm'),'','Empty archive emits no deja-vu line');
for(const death of ['drop','crush','devour']){
  for(const t of ['calm','wry','bold']){
    const line=picker.dejavu([death],t);
    assert(line.length>5,`Deja-vu line exists for ${death}/${t}`);
  }
}

// 3. Four-track voice routing (fenrir / gevi / dispatch / silent hint) + boolean compatibility.
globalThis.SpeechSynthesisUtterance=class{};
const spoken=[],toggle={setAttribute(){}};
const synth={
  getVoices:()=>[{localService:true,lang:'zh-CN',name:'V1'},{localService:true,lang:'zh-CN',name:'V2'}],
  cancel(){},
  speak:u=>spoken.push({text:u.text,voice:u.voice.name,rate:u.rate,pitch:u.pitch,vol:u.volume})
};
const v=voices(toggle,{value:'calm'},synth);
toggle.onclick();
spoken.length=0;
v.speak('教程提示不应发声','hint');
assert.equal(spoken.length,0,'Hint track must never trigger TTS');
v.speak('格维开口','gevi','urgent');
v.speak('芬里尔接话','fenrir','冷酷');
v.speak('调度台回传','dispatch');
assert.equal(spoken.length,3);
assert.equal(spoken[0].voice,'V2','Gevi uses alternate voice when available');
assert.equal(spoken[1].voice,'V1','Fenrir uses primary voice');
assert.equal(spoken[2].voice,'V2','Dispatch uses alternate voice');
assert(spoken[0].rate>spoken[1].rate,'Urgent Gevi speaks faster than cold Fenrir');
assert.equal(spoken[1].rate,.88,'Cold Fenrir preserves canonical mood rate');

// 4. Silent hints never bump sequence; two-person exchanges advance & cancel cleanly on interrupt.
const run=escapeRun(),c=contact(run,true,()=>0);
run.locked=false;run.hunt.temper='wry';run.player.x=0;run.player.z=8;
const seq0=c.sequence||0;
c.hint('耐力不足，等一口气。',1);
assert.equal(c.sequence||0,seq0,'c.hint must not increment speech sequence');
assert.equal(c.hintText,'耐力不足，等一口气。');

c.talk('call');
assert.equal(c.speaker,'gevi','Call starts with Gevi speaking');
assert(c.queued&&c.queued.speaker==='fenrir','Fenrir response queued after Gevi');
c.tick(.95,new T.Vector3(0,0,0),0);
assert.equal(c.speaker,'fenrir','Fenrir replies seamlessly after exchange delay');
assert.equal(c.queued,null);

// Radio routes Gevi -> Dispatch.
c.talk('radio');
assert.equal(c.speaker,'gevi');
c.tick(.85,new T.Vector3(0,0,0),0);
assert.equal(c.speaker,'dispatch','Radio follow-up uses dispatch speaker');

// 5. Pickup two-person exchanges & death pre-cut dialogue across all three tempers.
for(const temper of ['calm','wry','bold']){
  const r=escapeRun(),ct=contact(r,true,()=>.5);
  r.locked=false;r.hunt.temper=temper;r.player.x=0;r.player.z=10;
  beginPickup(r,new T.Vector3(0,0,0),0);
  assert.equal(ct.speaker,'fenrir','Stoop opening is spoken by Fenrir');
  assert(ct.hintText.includes('闪避'),'Stoop tutorial stays on silent hint track');
  advancePickup(r,1.45);
  assert.equal(ct.speaker,'gevi','Lift start emits Gevi gasp');
  advancePickup(r,2.45);
  assert.equal(ct.pickup.stage,'hold');
  assert.equal(ct.speaker,'fenrir','Hold opening spoken by Fenrir');
  respond(r,'look');
  assert.equal(ct.speaker,'gevi','Look response begins with Gevi');
  advancePickup(r,.85);
  assert.equal(ct.speaker,'fenrir','Fenrir answers Gevi midair');
}

// Verify all 8 endings have explicit speaker-tagged monitoring lines.
for(const key of ['drop','crush','devour','signal','wall','back','power','plea']){
  assert(Array.isArray(FEED_LINES[key])&&FEED_LINES[key].length===2,key+' has 2 feed beats');
  for(const [sp,txt] of FEED_LINES[key]){
    assert(sp in SPEAKERS&&txt.length>3,`${key} valid speaker ${sp}`);
  }
}

console.log('V75 dialogue bank, four-track TTS routing and exchanges PASS');
