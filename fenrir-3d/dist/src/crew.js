import * as T from 'three';
export const uniformColors=[0xe48b32,0x237d87,0xae4553,0x788697,0x3760a3,0xcab799];

// Cesium Man, Cesium, CC BY 4.0. See assets/crew.txt.
// Rest-space paint stays attached when knees bend or hands pass the visor.
// Keep one material pass, including the glass and small status LEDs.
function paintSuit(shader){
  shader.vertexShader='varying vec3 suitPos;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nsuitPos=position;');
  shader.fragmentShader='varying vec3 suitPos;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      float suitGloss=.83;
      vec3 suitLight=vec3(0.);
      {
        vec3 p=suitPos;
        float h=p.y, u=abs(p.x);
        vec3 textile=diffuseColor.rgb;
        vec3 slate=vec3(.032,.049,.073), rubber=vec3(.012,.018,.026);
        vec3 tape=vec3(.56,.72,.74), shell=vec3(.55,.62,.68);
        vec3 signal=vec3(.03,.73,.94);
        bool sleeve=u>.18 && h<1.41;
        vec3 c=h<.92?slate:textile;
        if(h<.16 || (sleeve && h<.872) || (h>.889 && h<.957)) c=rubber;
        if(h<.032)c=slate*2.;
        if(abs(h-.43)+.46*abs(u-.102)<.094 && p.z>.052)c=rubber;
        if(h>.96 && !sleeve){
          float strap=abs(u-(.085+.09*(h-1.)));
          if(strap<.019 || u<.008)c=slate;
          if(strap<.01 && abs(h-1.22)<.04)c=tape;
          if(h>1.32-.42*u)c=slate;
          if(p.x>.019 && p.x<.065 && abs(h-1.17)<.025 && p.z>.06){
            c=rubber;
            if(abs(h-1.18)<.005)suitLight=signal;
          }
        }
        if(abs(h-.243)<.016 || abs(h-1.017)<.016 || (sleeve && abs(h-1.23)<.024)){
          c=tape;suitGloss=.42;suitLight=tape*.07;
        }
        if(h>1.354)c=slate;
        if(h>1.465){
          suitGloss=.43;
          c=shell;
          if(u<.039)c=slate;
          if(u<.025)c=textile;
          if(abs(h-1.487)<.009)c=slate;
          // Visor gasket, blue glass gradient and an angled reflected strip.
          float y=h-1.586+.9*u*u;
          float rim=abs(y)+max(0.,u-.125)*.56;
          if(p.z>.012 && rim<.101){
            c=rubber;
            if(rim<.082 && p.z>.027){
              suitGloss=.17;
              float gleam=1.-smoothstep(.003,.018,abs(y-.036+.14*p.x));
              c=mix(vec3(.004,.019,.037),vec3(.032,.29,.38),smoothstep(-.055,.08,y));
              suitLight=signal*(.055+.25*gleam);
              if(rim>.074 && y>0.)suitLight+=signal*.45;
            }
          }
          if(u>.147){
            float ear=length(vec2(h-1.56,p.z+.036));
            if(ear<.074)c=slate;
            if(ear<.057)c=textile;
            if(ear<.038)c=rubber;
            if(ear<.018)suitLight=signal;
          }
        }
        diffuseColor.rgb=c;
      }`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=suitGloss;')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=suitLight;');
}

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
  const suits=uniformColors.map(color=>{
    const mat=new T.MeshStandardMaterial({color,roughness:.92});
    mat.onBeforeCompile=paintSuit;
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
