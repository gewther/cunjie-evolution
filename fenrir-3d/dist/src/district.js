import {crossings} from './traffic.js';
import * as T from 'three';

const path=name=>new URL('../assets/district/'+name,import.meta.url).href;
const loader=new T.TextureLoader();

export async function districtTexture(name,colorSpace=T.SRGBColorSpace){
  if(typeof Image==='undefined')return null;
  try{
    const map=await loader.loadAsync(path(name));
    map.colorSpace=colorSpace;
    map.anisotropy=4;
    return map;
  }catch{
    console.warn('Using procedural fallback for '+name);
    return null;
  }
}

export async function roadSurface(material){
  if(typeof Image==='undefined')return;
  const [aggregate,normal]=await Promise.all([
    districtTexture('asphalt-wet-color.jpg'),districtTexture('asphalt-wet-normal.jpg',T.NoColorSpace)
  ]);
  // Retain the boulevard's masks, markings and wet reflection pass.
  for(const map of [aggregate,normal]){
    if(!map)continue;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(22,26);
  }
  if(normal){
    material.normalMap?.dispose();
    material.normalMap=normal;
    material.normalScale.set(.7,.7);
  }
  if(aggregate){
    material.bumpMap=aggregate;
    material.bumpScale=.018;
    material.onBeforeCompile=shader=>{
      // r187 chooses normalMap over bumpMap. Reuse the aggregate sample for
      // the masked height gradient instead of sampling three more texels.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float aggregate = texture2D(bumpMap, vBumpMapUv).r;
        float roadMask = 1.0 - smoothstep(0.079, 0.082, abs(vMapUv.x - 0.5));
        diffuseColor.rgb += roadMask * vec3(.055,.071,.093) * aggregate * aggregate;
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        #if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_BUMPMAP)
          vec2 gritSlope = vec2(dFdx(aggregate), dFdy(aggregate)) * roadMask * bumpScale;
          normal = perturbNormalArb(-vViewPosition, normal, gritSlope, faceDirection);
        #endif
      `);
    };
  }
  if(normal||aggregate)material.needsUpdate=true;
}

// Compact xyz / normal / uv / spare, signed 16-bit per component.
export function blockGeometry(buffer){
  if(!buffer.byteLength || buffer.byteLength%54)throw Error('Invalid district mesh');
  const data=new Int16Array(buffer), count=data.length/9;
  const geo=new T.BufferGeometry();
  for(const [name,offset,width,den] of [['position',0,3,16384],['normal',3,3,32767],['uv',6,2,32767]]){
    const a=new Float32Array(count*width);
    for(let i=0;i<count;i++)for(let j=0;j<width;j++)a[i*width+j]=data[i*9+offset+j]/den;
    geo.setAttribute(name,new T.BufferAttribute(a,width));
  }
  return geo;
}

export function batches(group,geo,material,placements){
  const mesh=new T.InstancedMesh(geo,material,placements.length);
  const transform=new T.Object3D();
  placements.forEach(([x,y,z,w,h,d,angle=0],i)=>{
    transform.position.set(x,y,z);
    transform.scale.set(w,h,d);
    transform.rotation.y=angle;
    transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);
  });
  mesh.computeBoundingSphere();
  group.add(mesh);
  return mesh;
}
export function skyline(compact){
  const blocks=[];
  for(const s of [-1,1]){
    blocks.push([s*34,0,49,32,33+s*4,30,s*Math.PI/2],
      [s*51,0,-21,34,48-s*7,32,s*Math.PI],
      [s*55,0,15,39,38+s*6,34,-s*Math.PI/2],
      [s*39,0,-80,46,60+s*9,34,0]);
    if(!compact)blocks.push([s*79,0,53,43,65-s*8,37,Math.PI],
      [s*84,0,-57,39,78+s*10,44,s*Math.PI/2]);
  }
  blocks.push([0,0,-106,52,43,37,Math.PI/2]);
  return blocks;
}
export async function addBlocks(group,compact){
  const response=await fetch(path('city-block-lod.bin'));
  if(!response.ok)throw Error('District mesh unavailable');
  const geo=blockGeometry(await response.arrayBuffer());
  const map=await loader.loadAsync(path('city-base.jpg'));
  if(compact){
    const tile=document.createElement("canvas");
    tile.width=tile.height=1024;
    tile.getContext("2d").drawImage(map.image,0,0,1024,1024);
    map.image=tile;
  }
  map.flipY=false;
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0x8eaccd,emissiveIntensity:.54,roughness:.79});
  batches(group,geo,mat,skyline(compact)).name='Mint • outer districts';
}

// All fixtures sample one atlas. Geometry carries the crop, so the texture
// transform never changes when a shelter is added to the street.
let signAtlas;
function backlight(){
  const material=new T.MeshStandardMaterial({color:0x172936,emissive:0x9aeaff,emissiveIntensity:1.35,roughness:.25});
  if(typeof Image==='undefined')return {material};
  signAtlas??=districtTexture('street-signs-atlas.jpg');
  const ready=signAtlas.then(map=>{
    if(!map)return;
    material.map=material.emissiveMap=map;
    material.color.setHex(0xffffff);
    material.emissive.setHex(0xffffff);
    material.needsUpdate=true;
  });
  return {material,ready};
}

// +Z faces. Reverse the horizontal axis on the back to keep lettering readable.
function panels(quads){
  const positions=[],uv=[],indices=[];
  for(const [x,y,z,width,height,u0,u1,v0,v1] of quads){
    const i=positions.length/3,dx=width/2,dy=height/2;
    positions.push(x-dx,y-dy,z,x+dx,y-dy,z,x+dx,y+dy,z,x-dx,y+dy,z);
    uv.push(u0,v0,u1,v0,u1,v1,u0,v1);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addRouteMap(shelter){
  const frame=new T.Mesh(new T.BoxGeometry(.05,1.05,1.05),
    new T.MeshStandardMaterial({color:0x344451,metalness:.68,roughness:.31}));
  frame.name='港湾環状04 路線図 · 終電案内';
  frame.position.set(-.43,1.35,.65);
  const {material}=backlight();
  material.emissiveIntensity=.86;
  const face=new T.Mesh(panels([[0,0,0,.99,.99,.504,.994,.006,.494]]),material);
  face.rotation.y=Math.PI/2;
  face.position.x=.026;
  frame.add(face);
  shelter.add(frame);
}

export function streetFronts(group,specs){
  const metal=[],glass=[],light=[],amber=[];
  for(const [x,z,w,h,d] of specs.slice(0,6)){
    const s=Math.sign(x), edge=x-s*w/2;
    // Set windows into a dark plinth, with narrow structural fins and a projecting canopy.
    metal.push([edge,1.95,z,.25,3.9,d],[edge-s*.62,3.65,z,1.55,.25,d+.2]);
    const bays=Math.floor(d/3);
    for(let i=0;i<bays;i++){
      const cz=z-d/2+(i+.5)*d/bays;
      glass.push([edge-s*.15,1.67,cz,.1,2.85,d/bays-.19]);
      metal.push([edge-s*.23,1.67,cz,.12,2.92,.055],[edge-s*.24,2.57,cz,.13,.08,d/bays]);
      (i%3===0?amber:light).push([edge-s*.85,3.48,cz,.25,.08,d/bays-.2]);
    }

    for(const side of [-1,1]){
      const cz=z+side*(d/2-.24);
      metal.push([edge-s*.16,h/2,cz,.38,h,.46]);
      amber.push([edge,h+.17,cz,.19,.34,.19]);
    }
  }
  for(const s of [-1,1]){
    for(let i=-6;i<=6;i++){
      const z=i*6+1;
      metal.push([s*11.03,.013,z,.46,.023,.85]);
      for(let j=0;j<6;j++)glass.push([s*11.03,.027,z-.34+j*.132,.39,.02,.046]);
      if(i%2===0&&!crossings.some(c=>Math.abs(c-z)<2)){
        metal.push([s*12.2,.38,z,.18,.76,.18]);
        amber.push([s*12.2,.65,z,.19,.1,.19]);
      }
    }
    metal.push([0,11.5,-44+s*3.62,92,.62,.22]);
    for(let i=-10;i<=10;i++)light.push([4*i,11.65,-44+s*3.74,1.6,.09,.04]);
  }
  const geo=new T.BoxGeometry();
  for(const [list,color,glow] of [[metal,0x36475a,0],[glass,0x14374b,0x0b2332],
    [light,0xcaedff,0x89dbff],[amber,0xffcc86,0xff8832]]){
    batches(group,geo,new T.MeshStandardMaterial({color,emissive:glow,roughness:list===glass?.21:.7}),list);
  }

  // Cut 2C: compact hero street dressing. All repeated solids are instanced; all utility wire
  // spans share one lightweight LineSegments draw call and stay above the sidewalk sightline.
  const polePositions=[];
  for(const x of [-11.48,11.48])for(const z of [-34,-10,10,34])polePositions.push([x,4.4,z,1,1,1]);
  const poleMat=new T.MeshStandardMaterial({color:0x202d3a,metalness:.55,roughness:.48});
  batches(group,new T.CylinderGeometry(.09,.13,8.8,8),poleMat,polePositions).name='Japanese utility poles';
  const armGeo=new T.BoxGeometry(2.15,.12,.14);
  // A single instanced crossarm mesh keeps the pole silhouettes consistent.
  const arms=new T.InstancedMesh(armGeo,poleMat,polePositions.length);
  arms.name='Utility crossarms'; group.add(arms);
  polePositions.forEach(([x,,z],i)=>{const o=new T.Object3D();o.position.set(x,8.25,z);o.updateMatrix();arms.setMatrixAt(i,o.matrix);});
  arms.instanceMatrix.needsUpdate=true; arms.computeBoundingSphere();
  const transformerGeo=new T.CylinderGeometry(.28,.28,.62,10); transformerGeo.rotateZ(Math.PI/2);
  const transformers=batches(group,transformerGeo,new T.MeshStandardMaterial({color:0x33414c,metalness:.3,roughness:.55}),polePositions.map(([x,,z])=>[x,7.63,z,1,1,1]));
  transformers.name='Utility transformers';

  const wire=[];
  const wireY=[8.56,8.70,8.84];
  for(const x of [-11.48,11.48])for(const y of wireY){
    for(let i=0;i<3;i++){
      const z0=-34+i*24,z1=z0+24, sag=1.0;
      wire.push(x,y,z0, x,y-sag,z0+12, x,y-sag,z0+12, x,y,z1);
    }
  }
  for(const z of [-34,34])for(const y of [8.58,8.78]){
    wire.push(-11.48,y,z,0,y-.72,z,0,y-.72,z,11.48,y,z);
  }
  const wireGeo=new T.BufferGeometry();
  wireGeo.setAttribute('position',new T.Float32BufferAttribute(wire,3));
  const cable=new T.LineSegments(wireGeo,new T.LineBasicMaterial({color:0x16222e,transparent:true,opacity:.92}));
  cable.name='Overhead utility cables'; cable.frustumCulled=false; group.add(cable);

  const facadeEdge=[-17.5,17.5];
  const ac=[];
  for(const x of facadeEdge)for(const z of [-24,-4,18])for(const y of [7.1,10.1,13.1])ac.push([x, y, z, 1, 1, 1]);
  const acMesh=batches(group,new T.BoxGeometry(.72,.48,.62),new T.MeshStandardMaterial({color:0x9aa6aa,roughness:.74}),ac);
  acMesh.name='Wall AC condensers';
  const signData=[[-15.92,7.2,-24,.006,.119],[15.92,7.2,-4,.131,.244],
    [-15.92,7.2,18,.256,.369],[15.92,7.2,18,.381,.490]];
  const signMesh=batches(group,new T.BoxGeometry(.64,2.43,.18),poleMat,signData.map(([x,y,z])=>[x,y,z,1,1,1]));
  signMesh.name='Projecting commercial signboards';
  const {material,ready}=backlight();
  const faces=[],brackets=[];
  for(const [x,y,z,u0,u1] of signData){
    for(const side of [-1,1]){
      faces.push([x,y,z+side*.092,side*.58,2.35,u0,u1,.006,.994]);
      brackets.push([x+Math.sign(x)*1.24,y+side*.88,z,1.95,.065,.08]);
    }
  }
  batches(group,geo,poleMat,brackets);
  const signGlow=new T.Mesh(panels(faces),material);
  signGlow.name='Signboard emissive faces';
  group.add(signGlow);

  const vending=[[-12.9,1.05,-1.5],[12.9,1.05,17.5]];
  const vendingMesh=batches(group,new T.BoxGeometry(.62,1.92,.88),new T.MeshStandardMaterial({color:0x263542,metalness:.35,roughness:.34}),vending.map(([x,y,z])=>[x,y,z,1,1,1]));
  vendingMesh.name='Rain-night vending machines';
  batches(group,geo,poleMat,vending.map(([x,,z])=>[x,.045,z,.55,.09,.79]));
  const vendingFace=batches(group,panels([[0,0,0,.83,1.83,.504,.994,.508,.994]]),material,
    vending.map(([x,y,z])=>[x-Math.sign(x)*.312,y,z,1,1,1,-Math.sign(x)*Math.PI/2]));
  vendingFace.name='Vending machine display panels';
  return ready;
}

// One atlas and one geometry for six shopfronts. The UV rows include the fascia and window displays.
export function shopWindows(group,specs){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=1536;
  const ctx=canvas.getContext('2d');
  const pos=[],uv=[],indices=[];
  const tenants=[
    ['北岸物流','NORTH DOCK   /   FREIGHT','#ffa459'],
    ['夜航书店','NIGHTFALL   /   BOOKS','#8edbd5'],
    ['雨港便利','HARBOR   /   24 HOURS','#ffc279'],
    ['环线车站','TRANSIT   /   LINE 04','#72caff'],
    ['云川咖啡','KUMO   /   COFFEE','#ffa37c'],
    ['东区维修','EAST   /   SERVICE','#93e8cd']
  ];
  function panel(x,y,z,width,height,sign,u0,u1,v0,v1){
    const i=pos.length/3, dz=sign*width/2;
    pos.push(x,y,z-dz,x,y,z+dz,x,y+height,z+dz,x,y+height,z-dz);
    uv.push(u0,v0,u1,v0,u1,v1,u0,v1);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  tenants.forEach(([title,sub,tint],i)=>{
    const [x,z,w,,depth]=specs[i], sign=Math.sign(x), edge=x-sign*w/2;
    ctx.save();ctx.translate(0,i*256);
    ctx.fillStyle='#091725';ctx.fillRect(0,0,1024,256);
    ctx.fillStyle=tint;ctx.fillRect(12,12,6,73);
    ctx.font='bold 58px sans-serif';ctx.fillText(title,42,69);
    ctx.font='bold 28px monospace';ctx.fillText(sub,368,59);
    ctx.font='bold 46px monospace';ctx.fillText('0'+(i+1),932,67);
    ctx.fillRect(0,93,1024,3);
    const glow=ctx.createLinearGradient(0,103,0,256);
    glow.addColorStop(0,tint);glow.addColorStop(.18,'#345064');glow.addColorStop(1,'#0b1a24');
    ctx.fillStyle=glow;ctx.fillRect(0,103,1024,153);
    for(let col=0;col<8;col++){
      const start=col*128;
      ctx.fillStyle='#0e1e29';ctx.fillRect(start+7,134,114,122);
      if(col===(i+2)%8){
        ctx.fillStyle=tint;ctx.fillRect(start+22,139,84,92);
        ctx.fillStyle='#16262e';ctx.font='bold 27px monospace';ctx.fillText('OPEN',start+30,188);
      }else{
        for(let row=0;row<3;row++){
          for(let j=0;j<9;j++){
            const high=8+((j*7+col*11+row*3+i)%16);
            ctx.fillStyle=[tint,'#426178','#856b56','#547f80'][(j+col+i+row*3)%4];
            ctx.fillRect(start+11+j*12,163+row*33-high,8,high);
          }
          ctx.fillStyle='#52727e';ctx.fillRect(start+9,163+row*33,109,2);
        }
      }
    }
    ctx.restore();
    const v=1-i/6;
    panel(edge-sign*1.43,3.51,z,Math.min(depth-1,10),.94,sign,.002,.998,v-97/1536,v-2/1536);
    panel(edge-sign*.209,.36,z,depth-.55,2.56,sign,.002,.998,v-254/1536,v-104/1536);
  });
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const windows=new T.Mesh(geo,new T.MeshBasicMaterial({map,color:0xd8e7f5}));
  windows.name='Rainport • shopfronts';
  group.add(windows);
}
