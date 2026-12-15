import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {finish} from '../dist/src/finish.js';
const raw=readFileSync(new URL('../dist/assets/fenrir_v3_rigged_web.glb',import.meta.url));
assert.equal(raw.readUInt32LE(8),raw.length);
const n=raw.readUInt32LE(12);
const j=JSON.parse(raw.subarray(20,20+n));
assert.equal(j.buffers[0].byteLength,raw.length-n-28);
for(const v of j.bufferViews){
  assert(v.byteOffset%4===0&&v.byteOffset+v.byteLength<=j.buffers[0].byteLength);
}
for(const i of j.images){
  const start=n+28+j.bufferViews[i.bufferView].byteOffset;
  assert.equal(raw.toString('ascii',start+8,start+12),'WEBP');
}
const a=finish();
const [body,sole]=j.materials.map(m=>({name:m.name,normalMap:m.normalTexture,emissiveMap:m.emissiveTexture}));
a.add(body);a.add(sole);
a.detail(0);a.update(1,true,false);
assert(!sole.normalMap&&body.normalMap&&body.emissiveIntensity===0);
a.detail(2);a.update(6,true,true);
assert(sole.normalMap&&body.emissiveIntensity>0&&body.roughness<.8&&sole.roughness>.9);
a.update(30,false,false);
assert(body.roughness>.99);
console.log('GLB, quality, rain, drying and pulse PASS');
