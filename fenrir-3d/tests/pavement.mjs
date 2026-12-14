// Node 24+, run with node tests/pavement.mjs from the checkout.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {pavement}=await import(asset('src/damage.js'));
for(const compact of [false,true])for(const plaza of [false,true]){
 const mesh=new T.Mesh(new T.PlaneGeometry(plaza?320:140,plaza?320:160));
 const patch=pavement(mesh,plaza,compact);
 const geo=mesh.geometry,ref=geo.clone(),{normal,position}=geo.attributes;
 const edge=plaza?44:17;
 function compare(){
   ref.attributes.position.copyArray(position.array);
   ref.computeVertexNormals();
   const expected=ref.attributes.normal.array;
   for(let i=0;i<expected.length;i++)assert(Math.abs(normal.array[i]-expected[i])<2e-6);
 }
 patch.press({x:0,z:0},.2,1,1);
 assert(normal.updateRanges[0].count<normal.array.length*.25);
 compare();
 for(const x of [1,-edge,edge])for(const z of [-44,1,44]){
   patch.press({x,z},x*.7,1.47,.8);
   compare();
 }
 patch.reset();compare();
 assert.equal(normal.updateRanges[0].count,normal.array.length);
}
console.log('Local normals match full reference at overlaps, borders and reset');
