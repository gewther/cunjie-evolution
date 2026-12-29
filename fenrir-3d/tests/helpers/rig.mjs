import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
import {createRequire} from 'node:module';
const {GLTFLoader}=await import(asset('vendor/three/addons/loaders/GLTFLoader.js'));
// Use production GLBs and decoder in Node. Bitmap display is outside this test.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const require=createRequire(import.meta.url);
const D=await require('../../dist/vendor/three/draco/gltf/draco_wasm_wrapper.js')({
  wasmBinary:readFileSync(asset('vendor/three/draco/gltf/draco_decoder.wasm'))
});
const loader=new GLTFLoader().setDRACOLoader({
  preload(){},
  decodeDracoFile(data,done,ids,types){
    const dec=new D.Decoder(),mesh=new D.Mesh(),g=new T.BufferGeometry();
    try{
      const status=dec.DecodeArrayToMesh(new Uint8Array(data),data.byteLength,mesh);
      assert(status.ok(),status.error_msg());
      for(const [key,id] of Object.entries(ids)){
        const attr=dec.GetAttributeByUniqueId(mesh,id);
        const width=attr.num_components(),bytes=4*width*mesh.num_points();
        const ptr=D._malloc(bytes);
        dec.GetAttributeDataArrayForAllPoints(mesh,attr,D.DT_FLOAT32,bytes,ptr);
        g.setAttribute(key,new T.BufferAttribute(new globalThis[types[key]](new Float32Array(D.HEAPU8.buffer,ptr,bytes/4)),width));
        D._free(ptr);
      }
      const bytes=mesh.num_faces()*12,ptr=D._malloc(bytes);
      dec.GetTrianglesUInt32Array(mesh,bytes,ptr);
      g.setIndex(new T.BufferAttribute(new Uint32Array(D.HEAPU8.buffer,ptr,bytes/4).slice(),1));
      D._free(ptr);
      done(g);
    }finally{D.destroy(mesh);D.destroy(dec);}
  }
});
const load=name=>loader.parseAsync(Uint8Array.from(readFileSync(asset('assets/'+name+'.glb'))).buffer,'');
export {asset,T,load};
