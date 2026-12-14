// Node 24+, run with node tests/corona.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {corona,overdrive}=await import(asset('src/corona.js'));
const {finish}=await import(asset('src/finish.js'));
const drive=overdrive();
for(let round=0;round<5;round++){
  assert.equal(drive.hit(0),1);
  assert(!drive.activate());
  drive.hit(1);assert(!drive.ready);
  drive.hit(2);assert(drive.ready&&drive.fraction===1);
  assert(drive.activate());drive.advance(6);
  assert(drive.hit(2)===2&&drive.fraction===.5&&drive.energy===0);
  for(let i=0;i<360;i++)drive.advance(1/60);
  assert(!drive.active);
}
drive.hit(0);drive.hit(1);drive.hit(2);drive.activate();drive.reset();
assert(!drive.active&&!drive.ready&&drive.energy===0);

const unit=new T.Group(),chest=new T.Bone();
chest.name='Chest';unit.add(chest);
const lamp=new T.PointLight(0x48e5ff);
const kit=corona(unit,lamp),rack=chest.getObjectByName('Corona');
const armor=finish(),paint=new T.MeshStandardMaterial({color:0xefefef,emissive:0x45ccff,emissiveMap:new T.Texture()});
const base=paint.color.clone(),emission=paint.emissive.clone(),original=lamp.color.clone();
armor.add(paint);
for(let round=0;round<20;round++){
  kit.update(.6,true,false);
  assert.equal(kit.strength,1);assert(rack.visible);
  assert(!lamp.color.equals(original));
  assert.equal(rack.children.length,3);
  const [right,left]=rack.children;
  assert.equal(right.count+left.count,6);
  const a=new T.Matrix4(),b=new T.Matrix4();
  right.getMatrixAt(0,a);kit.update(0,true,false);right.getMatrixAt(0,b);assert(a.equals(b));
  kit.flare();kit.update(.03,true,true);right.getMatrixAt(0,b);assert(!a.equals(b));
  for(const fan of [right,left])for(let i=0;i<3;i++){
    fan.getMatrixAt(i,a);
    assert(a.determinant()>0&&a.elements.every(Number.isFinite));
  }
  armor.detail(0);armor.update(.1,false,false,1);
  assert(paint.color.b<base.b&&paint.emissiveIntensity===0);
  armor.detail(2);armor.update(.1,false,false,1);
  assert(paint.emissive.r>1&&paint.emissiveIntensity>2);
  kit.update(.5,false,false);armor.update(.1,false,false,kit.strength);
  assert(!rack.visible&&kit.strength===0);
  assert(lamp.color.equals(original)&&paint.emissive.equals(emission)&&paint.color.equals(base));
}
console.log('Corona charge/timeout, wing matrices, material and light reset PASS');
