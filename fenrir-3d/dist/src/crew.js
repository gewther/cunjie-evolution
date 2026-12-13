import * as T from 'three';
// Cesium Man, Cesium, CC BY 4.0. See assets/crew.txt.
export function dress(group,people,data){
  const [n,m]=new Uint32Array(data,0,2);
  if(data.byteLength!==8+n*32+m*2)throw Error('crew buffer');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(data,8,n*3),3));
  g.setAttribute('skinWeight',new T.BufferAttribute(new Float32Array(data,8+n*12,n*4),4));
  g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(data,8+n*28,n*4),4));
  const index=new Uint16Array(data,8+n*32,m).slice();
  for(let i=0;i<m;i+=3)[index[i],index[i+1]]=[index[i+1],index[i]];
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeVertexNormals();
  const rest=[[0,.87,0],[0,.87,0],[0,1.46,0]];
  for(const s of [-1,1])rest.push([s*.102,.87,0],[s*.102,.456,0],[s*.211,1.361,0],[s*.211,1.071,0]);
  // Split boot weights at the ankle. Zero ankle rotation reproduces the
  // original shin transform during locomotion and the other clips.
  rest.push([-.102,.09,0],[.102,.09,0]);
  const {position,skinIndex,skinWeight}=g.attributes;
  for(let i=0;i<n;i++){
    const y=position.getY(i);
    if(y>.19)continue;
    const w=1-T.MathUtils.smoothstep(y,.075,.19);
    const right=position.getX(i)>0;
    skinIndex.setXYZW(i,right?12:11,right?8:4,0,0);
    skinWeight.setXYZW(i,w,1-w,0,0);
  }
  const inverse=rest.map(([x,y,z])=>new T.Matrix4().makeTranslation(-x,-y,-z));
  const suits=[0xbb5826,0x296273,0x903d39,0x82909b,0x425577,0xb39865].map(color=>{
    const mat=new T.MeshStandardMaterial({color,roughness:.92});
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 suitPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsuitPos=position;');
      shader.fragmentShader='varying vec3 suitPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        { vec3 p=suitPos;
        float h=p.y, u=abs(p.x);
        vec3 textile=diffuseColor.rgb;
        vec3 slate=vec3(.032,.049,.073), rubber=vec3(.012,.018,.026);
        vec3 tape=vec3(.56,.72,.74);
        bool sleeve=u>.18 && h<1.41;
        vec3 c=h<.92?slate:textile;
        if(h<.16 || (sleeve && h<.872) || (h>.889 && h<.957)) c=rubber;
        if(abs(h-.43)<.084 && p.z>.038)c=rubber;
        if(h>.96 && !sleeve && (u<.009 || abs(u-.102)<.016))c=slate;
        if(abs(h-.243)<.016 || abs(h-1.017)<.016 || (sleeve && abs(h-1.23)<.024))c=tape;
        if(h>1.354)c=slate;
        if(h>1.473)c=vec3(.46,.52,.56);
        if(h>1.51 && h<1.657 && p.z>.025)c=vec3(.009,.036,.056)+vec3(.025,.19,.23)*smoothstep(1.56,1.657,h);
        if(h>1.66 && u<.034)c=textile;
        if(h>1.166 && h<1.20 && p.x>.04 && p.x<.096 && p.z>.06)c=tape;
        diffuseColor.rgb=c; }
      `);
    };
    return mat;
  });
  const meshes=people.map((p,i)=>{
    const bones=[p.hip,p.body,p.head,...p.limbs.flatMap(l=>[l.leg,l.knee,l.arm,l.elbow]),...p.limbs.map(l=>l.ankle)];
    const mesh=new T.SkinnedMesh(g,suits[i%suits.length]);
    mesh.bind(new T.Skeleton(bones,inverse.slice()),new T.Matrix4());
    mesh.frustumCulled=false;
    return mesh;
  });
  group.add(...meshes);
  return meshes;
}
