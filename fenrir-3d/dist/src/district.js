import {crossings} from './traffic.js';
import * as T from 'three';

const path=name=>new URL('../assets/district/'+name,import.meta.url).href;
const loader=new T.TextureLoader();

export function roadSurface(material){
  // Retain the boulevard's masks, markings and wet reflection pass.
  loader.load(path('asphalt-track.jpg'),map=>{
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    map.repeat.set(28,32);
    material.bumpMap=map;
    material.bumpScale=.012;
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float aggregate = texture2D(bumpMap, vBumpMapUv).r;
        float roadMask = 1.0 - smoothstep(0.079, 0.082, abs(vMapUv.x - 0.5));
        diffuseColor.rgb += roadMask * vec3(.055,.071,.093) * aggregate * aggregate;
      `);
    };
    material.needsUpdate=true;
  },undefined,()=>console.warn('Using fallback road surface'));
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

export function streetFronts(group,specs){
  const metal=[],glass=[],light=[],amber=[];
  for(const [x,z,w,h,d] of specs.slice(0,6)){
    const s=Math.sign(x), edge=x-s*w/2;
    // Set windows into a dark plinth, with narrow structural fins and a projecting canopy.
    metal.push([edge,1.95,z,.25,3.9,d],[edge-s*.62,3.65,z,1.55,.25,d+.2],
      [x,h+.83,z-1,4,1.66,5],[x+s*2,h+.52,z+3,2,1.04,1.6]);
    const bays=Math.floor(d/3);
    for(let i=0;i<bays;i++){
      const cz=z-d/2+(i+.5)*d/bays;
      glass.push([edge-s*.15,1.67,cz,.1,2.85,d/bays-.19]);
      metal.push([edge-s*.23,1.67,cz,.12,2.92,.055],[edge-s*.24,2.57,cz,.13,.08,d/bays]);
      (i%3===0?amber:light).push([edge-s*.85,3.48,cz,.25,.08,d/bays-.2]);
    }
    for(let i=0;i<3;i++)metal.push([x-s*(w/2-.75),h+.7,z-4+i*2,1,1.4,1.2]);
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
