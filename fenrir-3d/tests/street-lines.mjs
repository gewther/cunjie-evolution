import assert from 'node:assert/strict';
import {lines} from '../dist/src/streetLines.js';
import {streetDeck} from '../dist/src/streetDeck.js';
import {dialogue} from '../dist/src/radio.js';
for(const k of ['id','text'])assert.equal(new Set(lines.map(x=>x[k])).size,lines.length);
for(const x of lines){
  assert(x.weight>0&&x.cooldown>0&&x.priority>=1);
  const draw=streetDeck(()=>0);
  const first=draw(x.temper,[x.event],0);
  assert(first);
  assert(!draw(x.temper,[x.event],1));
  assert.notEqual(draw(x.temper,[x.event],1,true)?.id,first.id);
  assert([x.temper,'common'].includes(first.temper));
}
const button={setAttribute(){}},panel={dataset:{},querySelector:()=>({})};
globalThis.document={getElementById:id=>id==='radio'?panel:button};
const log=[],radio=dialogue({speak:t=>log.push(t),stop(){}});
radio.peace(true);assert(!radio.streetLine('calm',['takeover_start'],true));
radio.peace(false);assert(radio.streetLine('calm',['takeover_start'],true));
radio.taunt('wry','test');assert(!radio.streetLine('bold',['rain']));
button.onclick();assert(!radio.streetLine('bold',['takeover_start'],true));
assert.equal(log.length,2);
