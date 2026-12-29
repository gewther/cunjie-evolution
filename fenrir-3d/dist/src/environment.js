import {architecture} from './architecture.js';
import {harbor} from './horizon.js';
import {damage} from './damage.js';
import {street,crossings} from './traffic.js';
import {sightline} from './graphics.js';
import {plazaScene} from './plaza.js';
import {crowd} from './crowd.js';
import {shopWindows,roadSurface,addBlocks,streetFronts,districtTexture} from './district.js';
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * Generates an offscreen procedural canvas texture helper.
 */
function makeCanvas(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  return c;
}

/**
 * Soft radial glow sprite/decal texture for streetlamps & puddles.
 */
function createRadialGlowTexture(innerRgba, midRgba, outerRgba = 'rgba(0,0,0,0)') {
  const canvas = makeCanvas(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.5);
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.32, midRgba);
    g.addColorStop(1.0, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bakes a cool nocturnal city-sky IBL environment via PMREMGenerator (zero external HDR).
 */
export function createRainNightEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060e18);

  const addPanel = (color, intensity, pos, rot, size) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // Cool storm-sky zenith + front moonlight key card
  addPanel(0x9fcfff, 2.4, [16, 36, 28], [Math.PI * 0.34, 0.3, 0], [34, 24]);
  // Cyan city horizon rim from behind Fenrir
  addPanel(0x2caee0, 1.9, [-14, 14, -34], [0, 0.25, 0], [42, 18]);
  // Muted warm sodium streetlamp ground bounce from below
  addPanel(0xffaa52, 0.9, [0, -14, 10], [-Math.PI * 0.5, 0, 0], [40, 40]);
  // Cool ambient side fills
  addPanel(0x173a55, 1.1, [-32, 12, 4], [0, Math.PI * 0.5, 0], [42, 22]);
  addPanel(0x133048, 0.95, [32, 12, 4], [0, -Math.PI * 0.5, 0], [42, 22]);

  const rt = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Generates paired procedural wet-asphalt diffuse, puddle alpha, roughness & bump maps.
 * Alpha drops in organic street puddles so the underlying planar Reflector shines through.
 */
function createWetRoadMaps(storyPool) {
  const size = 1024;
  // Deterministic pseudo-random helper so puddles always align cleanly with foreground cameras
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const colorCanvas = makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = '#05080d';
    ctx.fillRect(0, 0, w, h);

    // Asphalt grain speckle (dark damp stone)
    for (let i = 0; i < 24000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const v = Math.floor(7 + rand() * 14);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    // Tire wear darker longitudinal tracks along 4 lanes (X in [-11.5..+11.5] => 0.418..0.582)
    for (const tx of [0.442, 0.478, 0.522, 0.558]) {
      const g = ctx.createLinearGradient(w * (tx - 0.018), 0, w * (tx + 0.018), 0);
      g.addColorStop(0, 'rgba(2,4,7,0)');
      g.addColorStop(0.5, 'rgba(2,4,7,0.62)');
      g.addColorStop(1, 'rgba(2,4,7,0)');
      ctx.fillStyle = g;
      ctx.fillRect(w * (tx - 0.022), 0, w * 0.044, h);
    }

    // Sidewalks left & right of 23m boulevard (|x| > 11.5m => 0.5 +/- 0.0821 => < 0.418 or > 0.582)
    ctx.fillStyle = '#0d141e';
    ctx.fillRect(0, 0, w * 0.418, h);
    ctx.fillRect(w * 0.582, 0, w * 0.418, h);

    // Varied damp concrete slabs instead of a uniform sidewalk fill.
    for (let i = 0; i < 180; i++) {
      const left = rand() < .5 ? 0 : w * .584;
      const right = left ? w : w * .416;
      const v = Math.floor(11 + rand() * 18);
      ctx.fillStyle = `rgba(${v},${v + 8},${v + 17},${.12 + rand() * .18})`;
      ctx.fillRect(left + rand() * (right - left), rand() * h, 20 + rand() * 80, 10 + rand() * 34);
    }

    // Sidewalk concrete tile grid
    ctx.strokeStyle = 'rgba(3, 6, 10, 0.72)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < w; g += 14) {
      if (g < w * 0.418 || g > w * 0.582) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.stroke();
      }
    }
    for (let y = 0; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w * 0.418, y);
      ctx.moveTo(w * 0.582, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Crisp Japanese road lane markings (white curb lines, lane dashes, warm center line)
    ctx.fillStyle = 'rgba(180, 198, 214, 0.65)';
    ctx.fillRect(w * 0.421, 0, 2.5, h);
    ctx.fillRect(w * 0.579, 0, 2.5, h);

    ctx.fillStyle = 'rgba(175, 195, 212, 0.48)';
    for (let y = 16; y < h; y += 36) {
      ctx.fillRect(w * 0.460, y, 2.0, 18);
      ctx.fillRect(w * 0.540, y, 2.0, 18);
    }

    ctx.fillStyle = 'rgba(218, 172, 92, 0.68)';
    ctx.fillRect(w * 0.498, 0, 1.8, h);
    ctx.fillRect(w * 0.502, 0, 1.8, h);
    // Paint follows the deformable surface, including the two stop lines.
    ctx.fillStyle='#babfbc';
    for(const z of crossings){
      for(let x=-10;x<=10;x++)ctx.fillRect(w*(.5+(x-.26)/140),h*(.5+(z-1.7)/160),w*.52/140,h*3.4/160);
      for(const side of [-1,1])ctx.fillRect(w*(.5+(side*5.5-5.3)/140),h*(.5+(z-side*2.75-.16)/160),w*10.6/140,h*.32/160);
    }

  });

  // Puddle definitions in normalized road UV (centered around Fenrir z=0..+24m)
  const puddles = [
    [0.478, 0.538, 0.044, 0.056], // Directly in front-right of Fenrir foot (-X, +Z)
    [0.522, 0.556, 0.038, 0.050], // Across crosswalk toward east lane
    [0.468, 0.598, 0.048, 0.064], // Grazing foreground puddle for 0.3m ultra-low cam
    [0.502, 0.514, 0.036, 0.042], // Under Fenrir center arch
    [0.482, 0.468, 0.040, 0.048], // Behind heel
    [0.536, 0.618, 0.036, 0.046], // Front east curb pool
  ];

  if(storyPool){
    const [x,z]=storyPool;
    puddles.push([.5+x/140,.5+z/160,.016,.019]);
  }
  const drawPuddlesOn = (ctx, w, h, baseGray, puddleGray, softMult = 1.0) => {
    ctx.fillStyle = `rgb(${baseGray},${baseGray},${baseGray})`;
    ctx.fillRect(0, 0, w, h);

    // Overall wet rain sheen streak noise
    for (let i = 0; i < 36; i++) {
      const px = w * (0.43 + rand() * 0.14);
      const py = h * (0.25 + rand() * 0.55);
      const r = 12 + rand() * 28;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      const mid = Math.round(baseGray * 0.65);
      g.addColorStop(0, `rgba(${mid},${mid},${mid},0.65)`);
      g.addColorStop(1, `rgba(${baseGray},${baseGray},${baseGray},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Deep hero puddles where planar reflection shines brightly
    for (const [ux, uy, rx, ry] of puddles) {
      ctx.save();
      ctx.translate(ux * w, uy * h);
      ctx.scale(1.0, ry / rx);
      const rad = rx * w * softMult;
      const g = ctx.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad);
      g.addColorStop(0.0, `rgb(${puddleGray},${puddleGray},${puddleGray})`);
      g.addColorStop(0.62, `rgba(${puddleGray + 26},${puddleGray + 26},${puddleGray + 26},0.85)`);
      g.addColorStop(1.0, `rgba(${baseGray},${baseGray},${baseGray},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // Alpha map: 246 nearly opaque black wet asphalt -> 46 low-alpha puddle window exposing dark Reflector
  const alphaCanvas = makeCanvas(size, size, (ctx, w, h) => drawPuddlesOn(ctx, w, h, 246, 46, 1.0));
  // Roughness map: 196 damp aggregate -> 14 glass-smooth puddle water
  const roughCanvas = makeCanvas(size, size, (ctx, w, h) => drawPuddlesOn(ctx, w, h, 196, 14, 1.08));
  const normalCanvas = makeCanvas(size, size, (ctx, w, h) => {
    ctx.fillStyle = '#8080ff'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6f78e8'; ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 14) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = '#8b86f5'; ctx.lineWidth = 3;
    for (const tx of [.442, .478, .522, .558]) { ctx.beginPath(); ctx.moveTo(w * tx, 0); ctx.lineTo(w * tx, h); ctx.stroke(); }
    // Minimal Node canvas stubs may expose these methods without ImageData support.
    try {
      const sample = typeof ctx.getImageData === 'function' ? ctx.getImageData(0, 0, 1, 1) : null;
      if (sample?.data && typeof ctx.createImageData === 'function' && typeof ctx.putImageData === 'function') {
        const px = ctx.createImageData(1, 1);
        if (px?.data) { px.data[0] = 128; px.data[1] = 128; px.data[2] = 255; px.data[3] = 255; ctx.putImageData(px, 0, 0); }
      }
    } catch (_) { /* fallback drawing above is sufficient for test canvases */ }
  });

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  function pooled(x,z){
    const u=.5+x/140,v=.5+z/160;
    return puddles.some(([cx,cy,rx,ry])=>((u-cx)/rx)**2+((v-cy)/ry)**2<1);
  }
  return { map, alphaMap, roughnessMap, normalMap, pooled };
}

// An 8 x 8 grid of bays. Both atlases share the same architectural details.
// Only the sky in the glass and the light inside each room change at night.
function facadeTexture(day) {
  let seed=517;
  const rand=()=> (seed=seed*48271%2147483647)/2147483647;
  const windows=[];
  const canvas=makeCanvas(512,512,ctx=>{
    const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
    for(let r=0;r<8;r++)for(let i=0;i<8;i++){
      const x=i*64,y=r*64;
      const roll=rand(),blind=rand(),divider=rand()>.38?25:39;
      const lit=!day&&roll<.31;
      if(lit)windows.push([x,y,divider]);
      fill(day?'#80919a':'#1b3043',x,y,64,64);
      fill(day?'#b3bdbd':'#394857',x,y,4,60);
      fill('#10213188',x+4,y,3,60);
      fill('#122131',x+8,y+4,54,46);
      const glass=ctx.createLinearGradient(0,y+6,0,y+48);
      const tones=lit?(roll<.21?['#ffe4aa','#c58355','#472d32']:['#b7e9ff','#488aa2','#202945'])
        :day?['#9ec6d8','#51758b','#20384d']:['#1b354c','#102437','#070f1d'];
      glass.addColorStop(0,tones[0]);glass.addColorStop(.52,tones[1]);glass.addColorStop(1,tones[2]);
      fill(glass,x+10,y+6,50,42);
      if(blind>.54){
        const length=Math.floor((blind-.5)*54);
        fill(lit?'#66382988':'#07193266',x+10,y+6,50,length);
        for(let k=1;k<length;k+=3)fill('#f5e5cd44',x+10,y+6+k,50,1);
      }
      if(lit)fill('#fff4d6',x+15,y+8,38,2);
      fill('#112435',x+divider,y+6,2,42);
      fill('#142637',x+10,y+17,50,2);
      fill('#e3f6ff88',x+10,y+19,50,1);
      fill('#071625aa',x,y,64,6);
      fill(day?'#bdc9cd':'#4d6272',x,y+50,64,2);
      fill(day?'#3b5161':'#102030',x,y+52,64,7);
      fill('#00000077',x,y+59,64,3);
      if(i%3===1){
        for(let k=0;k<8;k++)fill('#091b2a99',x+9+3*k,y+53,2,5);
      }
      // Subtle vertical rain stains beneath the horizontal ledges.
      for(let k=0;k<3;k++){
        const sx=x+12+Math.floor(rand()*44), len=8+Math.floor(rand()*24);
        fill(day?'#34454d45':'#050b1255',sx,y+52,1.5,len);
      }
    }
  });
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=2;
  // The browser fallback emits only through lit glass, even while loading.
  // Non-rasterizing Node scenes keep their shared canvas reference.
  let emissiveMap=map;
  if(!day&&typeof Image!=='undefined'){
    emissiveMap=new THREE.CanvasTexture(makeCanvas(512,512,ctx=>{
      ctx.fillStyle='#000';
      ctx.fillRect(0,0,512,512);
      for(const [x,y,divider] of windows){
        ctx.drawImage(canvas,x+10,y+6,50,42,x+10,y+6,50,42);
        ctx.fillRect(x+divider,y+6,2,42);
        ctx.fillRect(x+10,y+17,50,2);
      }
    }));
    emissiveMap.colorSpace=THREE.SRGBColorSpace;
  }
  const roughCanvas=makeCanvas(512,512,ctx=>{
    ctx.fillStyle='#d1d1d1';ctx.fillRect(0,0,512,512);
    for(let r=0;r<8;r++)for(let i=0;i<8;i++){
      const x=i*64,y=r*64;
      ctx.fillStyle='#242424';ctx.fillRect(x,y,64,6);ctx.fillRect(x,y+50,64,14);
      ctx.fillRect(x,y+6,10,44);ctx.fillRect(x+60,y+6,4,44);
      ctx.fillStyle='#242424';ctx.fillRect(x+11,y+7,48,40);
    }
  });
  const bumpCanvas=makeCanvas(512,512,ctx=>{
    ctx.fillStyle='#808080';ctx.fillRect(0,0,512,512);
    ctx.strokeStyle='#404040';ctx.lineWidth=3;
    for(let r=0;r<8;r++)for(let i=0;i<8;i++){
      const x=i*64,y=r*64;ctx.strokeRect(x+8,y+4,53,46);
      ctx.beginPath();ctx.moveTo(x,y+50);ctx.lineTo(x+64,y+50);ctx.stroke();
    }
  });
  const roughnessMap=new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace=THREE.NoColorSpace;
  const bumpMap=new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace=THREE.NoColorSpace;
  return {map,emissiveMap,roughnessMap,bumpMap,normalMap:null};
}

function wallLayers(atlas,repeat,offset){
  function layer(texture){
    if(!texture)return null;
    const copy=texture.clone();
    copy.wrapS=copy.wrapT=THREE.RepeatWrapping;
    copy.repeat.copy(repeat);
    copy.offset.copy(offset);
    return copy;
  }
  const map=layer(atlas.map);
  return {map,emissiveMap:atlas.emissiveMap===atlas.map?map:layer(atlas.emissiveMap),
    roughnessMap:layer(atlas.roughnessMap),normalMap:layer(atlas.normalMap),bumpMap:layer(atlas.bumpMap)};
}

function setWallLighting({wallMat,maps},day){
  Object.assign(wallMat,maps[day?1:0]);
  wallMat.emissive.setHex(day?0x26384b:0xffffff);
  wallMat.userData.baseEmission=wallMat.emissiveIntensity=day?.26:1.35;
  wallMat.roughness=day?.54:.92;
  wallMat.metalness=day?0:.08;
  wallMat.needsUpdate=true;
}

async function upgradeFacades(walls){
  if(typeof Image==='undefined')return;
  const [map,emissiveMap,roughnessMap,normalMap]=await Promise.all([
    districtTexture('facade-night-color.jpg'),districtTexture('facade-night-emissive.jpg'),
    districtTexture('facade-night-rough.jpg',THREE.NoColorSpace),
    districtTexture('facade-night-normal.jpg',THREE.NoColorSpace)
  ]);
  // Switch the four registered layers together. Never light the color image.
  if(!map||!emissiveMap||!roughnessMap||!normalMap)return;
  const atlas={map,emissiveMap,roughnessMap,normalMap,bumpMap:null};
  for(const {wallMat,maps} of walls){
    const old=maps[0];
    maps[0]=wallLayers(atlas,old.map.repeat,old.map.offset);
    // Preserve daytime and any active circuit dimming during a late load.
    if(wallMat.map===old.map){
      Object.assign(wallMat,maps[0]);
      wallMat.needsUpdate=true;
    }
    for(const layer of new Set(Object.values(old)))layer?.dispose();
  }
}

/**
 * Builds a sleek 4.50m modern Japanese sedan with extruded fastback silhouette.
 */
function buildSedan(bodyHex = 0x1b2430, facingSign = 1) {
  const car = new THREE.Group();
  // traffic.street batches by material, so repeated parts share geometry too.
  function part(name,geometry,material,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name;
    mesh.position.set(x,y,z);
    car.add(mesh);
    return mesh;
  }
  // Profile coordinates are (forward, up). Include the bevel in the final width.
  function profile(shape,width,round,lip,taper=0){
    const geo=new THREE.ExtrudeGeometry(shape,{
      depth:width-2*round,bevelThickness:round,bevelSize:lip,bevelSegments:2,curveSegments:5
    });
    geo.translate(0,0,round-width/2);
    geo.rotateY(-Math.PI/2);
    if(taper){
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const t=THREE.MathUtils.clamp((p.getY(i)-.86)/.52,0,1);
        p.setX(i,p.getX(i)*(1-taper*t));
      }
      geo.computeVertexNormals();
    }
    return geo;
  }

  const side=new THREE.Shape();
  side.moveTo(-2.16,.215);
  // Cut both arches into the sill so the tires sit under the fenders.
  for(const z of [-1.36,1.36]){
    side.lineTo(z-.40,.215);
    side.lineTo(z-.385,.34);
    side.absarc(z,.34,.385,Math.PI,0,true);
    side.lineTo(z+.40,.215);
  }
  side.lineTo(2.13,.215);
  side.lineTo(2.215,.30);
  side.lineTo(2.215,.61);
  side.quadraticCurveTo(2.20,.74,1.88,.77);
  side.lineTo(1.08,.845);
  side.lineTo(-1.69,.905);
  side.lineTo(-2.17,.86);
  side.lineTo(-2.215,.77);
  side.lineTo(-2.215,.32);
  side.closePath();
  const hull=part('body',profile(side,1.68,.065,.025),new THREE.MeshPhysicalMaterial({
    color:bodyHex,metalness:.78,roughness:.22,clearcoat:.92,clearcoatRoughness:.14
  }));
  hull.castShadow=hull.receiveShadow=true;

  const glass=new THREE.Shape();
  glass.moveTo(1.19,.84);
  glass.lineTo(.52,1.295);
  glass.quadraticCurveTo(.38,1.39,.16,1.39);
  glass.lineTo(-.51,1.385);
  glass.quadraticCurveTo(-.76,1.375,-.96,1.265);
  glass.lineTo(-1.82,.89);
  glass.closePath();
  part('cabin',profile(glass,1.40,.052,.012,.085),new THREE.MeshPhysicalMaterial({
    color:0x050b12,roughness:.06,metalness:.18,clearcoat:1
  })).castShadow=true;
  const roof=new THREE.Shape();
  roof.moveTo(.49,1.32);
  roof.quadraticCurveTo(.38,1.421,.16,1.424);
  roof.lineTo(-.51,1.419);
  roof.quadraticCurveTo(-.76,1.408,-.96,1.265);
  roof.lineTo(-.53,1.35);
  roof.lineTo(.25,1.35);
  roof.closePath();
  part('roof',profile(roof,1.32,.025,.016),new THREE.MeshPhysicalMaterial({
    color:0x101924,metalness:.69,roughness:.19,clearcoat:.9
  }));

  // One unit box with local transforms for trim, light recesses and undertray.
  const trimGeo=new THREE.BoxGeometry();
  const trimMat=new THREE.MeshStandardMaterial({color:0x080e15,metalness:.44,roughness:.36});
  function trim(name,x,y,z,w,h,d){
    const mesh=part(name,trimGeo,trimMat,x,y,z);
    mesh.scale.set(w,h,d);
    return mesh;
  }
  trim('undertray',0,.31,0,1.29,.28,3.94);
  trim('grille',0,.425,2.223,1.35,.22,.04);
  trim('diffuser',0,.32,-2.214,1.48,.145,.058);
  trim('rear lamp recess',0,.725,-2.223,1.53,.112,.04);
  const mirrorGeo=new THREE.SphereGeometry(1,12,8);
  const mirrorMat=new THREE.MeshPhysicalMaterial({color:0x192735,metalness:.65,roughness:.18,clearcoat:.85});
  const headGeo=new THREE.BoxGeometry(.39,.046,.012);
  const headMat=new THREE.MeshBasicMaterial({color:0xffe8c2});
  headMat.color.multiplyScalar(1.65);
  const tailGeo=new THREE.BoxGeometry(1.49,.023,.012);
  const tailMat=new THREE.MeshBasicMaterial({color:0xff3645});
  tailMat.color.multiplyScalar(1.55);
  for(const s of [-1,1]){
    trim('sill',s*.823,.245,0,.042,.076,1.90);
    const pillar=trim('B pillar',s*.675,1.135,-.205,.024,.477,.068);
    pillar.rotation.z=s*.112;
    pillar.rotation.x=-.14;
    trim('mirror stalk',s*.714,.936,.83,.115,.043,.068);
    part('mirror',mirrorGeo,mirrorMat,s*.792,.964,.835).scale.set(.068,.059,.106);
    trim('headlamp recess',s*.544,.596,2.219,.448,.089,.048);
    part('headlight',headGeo,headMat,s*.544,.60,2.244);
    part('tail',tailGeo,tailMat,0,.725+s*.025,-2.244);
  }

  const plateMap=new THREE.CanvasTexture(makeCanvas(256,128,ctx=>{
    ctx.fillStyle='#fff7e0';ctx.fillRect(0,0,256,128);
    ctx.fillStyle='#0b5137';ctx.textAlign='center';
    ctx.font='bold 28px sans-serif';ctx.fillText('品川  330',128,33);
    ctx.font='bold 32px sans-serif';ctx.fillText('わ',25,94);
    ctx.font='bold 73px sans-serif';ctx.fillText('07-24',145,107);
  }));
  plateMap.colorSpace=THREE.SRGBColorSpace;
  const plate=part('plate',new THREE.PlaneGeometry(.36,.18),new THREE.MeshStandardMaterial({
    map:plateMap,emissiveMap:plateMap,emissive:0xffedcc,emissiveIntensity:1.08,roughness:.32
  }),0,.523,-2.244);
  plate.rotation.y=Math.PI;

  const tireGeo=new THREE.CylinderGeometry(.33,.33,.22,24).rotateZ(Math.PI/2);
  const tireMat=new THREE.MeshStandardMaterial({color:0x0e1116,roughness:.88});
  const wheel=new THREE.Shape();
  wheel.absarc(0,0,.211,0,Math.PI*2,false);
  for(let i=0;i<7;i++){
    const a=i*2*Math.PI/7;
    const slot=new THREE.Path([[.184,.12],[.184,.445],[.184,.77],[.066,.60],[.066,.17]]
      .map(([r,angle])=>new THREE.Vector2(r*Math.cos(a+angle),r*Math.sin(a+angle))));
    slot.closePath();
    wheel.holes.push(slot);
  }
  const rimGeo=new THREE.ExtrudeGeometry(wheel,{depth:.012,bevelEnabled:false,curveSegments:12});
  rimGeo.translate(0,0,-.006).rotateY(Math.PI/2);
  const rimMat=new THREE.MeshStandardMaterial({color:0x9aa6b5,metalness:.88,roughness:.22});
  for(const s of [-1,1])for(const z of [-1.36,1.36]){
    part('tire',tireGeo,tireMat,s*.738,.33,z).castShadow=true;
    part('rim',rimGeo,rimMat,s*.854,.33,z);
  }

  const contact=new THREE.Mesh(new THREE.PlaneGeometry(1.72,4.5),
    new THREE.MeshBasicMaterial({color:0x030912,transparent:true,opacity:.72,depthWrite:false}));
  contact.name='contact shadow';
  contact.rotation.x=-Math.PI*.5;contact.position.y=.022;
  car.add(contact);
  // Subtle projected headlight pool on tarmac
  const beamTex = createRadialGlowTexture('rgba(255,232,188,0.42)', 'rgba(255,220,165,0.12)');
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 7.2),
    new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  beam.rotation.x = -Math.PI * 0.5;
  beam.position.set(0, 0.018, 5.2);
  beam.name='beam';car.add(beam);

  if (facingSign < 0) car.rotation.y = Math.PI;
  return car;
}

/**
 * Builds a 6.0m tall Japanese urban streetlamp with glowing warm sodium halo & road pool.
 */
function buildStreetlamp(sideSign, glowTex) {
  const lamp = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2936, metalness: 0.85, roughness: 0.38 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.0, 10), poleMat);
  pole.position.set(0, 3.0, 0);
  pole.castShadow = true;
  lamp.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.09), poleMat);
  arm.position.set(-sideSign * 0.82, 5.88, 0);
  lamp.add(arm);

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.10, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xffcf88 }),
  );
  head.position.set(-sideSign * 1.56, 5.82, 0);
  head.material.color.multiplyScalar(1.55);
  lamp.add(head);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffba66,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.set(5.2, 5.2, 1);
  halo.position.set(-sideSign * 1.56, 5.75, 0);
  lamp.add(halo);

  const floorPool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffb15a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  floorPool.rotation.x = -Math.PI * 0.5;
  floorPool.position.set(-sideSign * 1.56, 0.015, 0);
  lamp.add(floorPool);

  // Child 5 is intentionally appended: circuit(), daylight() and older scene
  // integrations rely on the original pole/arm/head/halo/pool indices.
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.18, 2.8, 5.3, 24, 1, true),
    new THREE.ShaderMaterial({
      uniforms:{color:{value:new THREE.Color(0xffb45f)},opacity:{value:.15}},
      vertexShader:`varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.0);vV=normalize(-mv.xyz);vY=position.y;gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform vec3 color;uniform float opacity;varying vec3 vN;varying vec3 vV;varying float vY;
        void main(){float fres=pow(abs(dot(normalize(vN),normalize(vV))),2.5);float vertical=smoothstep(0.0,0.50,vY)*smoothstep(1.0,0.84,vY);gl_FragColor=vec4(color,opacity*fres*vertical);}`,
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,
    }));
  cone.position.set(-sideSign * 1.56, 3.1, 0);
  cone.name='lampVolumetricCone';
  cone.visible=false;
  lamp.add(cone);

  return lamp;
}

/**
 * Builds the 30.0m calibrated laser elevation gauge pole for instant scale verification.
 */
function buildHeightGauge() {
  const gauge = new THREE.Group();
  const cyanLineMat = new THREE.MeshBasicMaterial({
    color: 0x48e5ff,
    transparent: true,
    opacity: 0.65,
  });
  const amberTickMat = new THREE.MeshBasicMaterial({
    color: 0xe8be74,
    transparent: true,
    opacity: 0.85,
  });

  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.05, 30.0, 0.05), cyanLineMat);
  mast.position.set(0, 15.0, 0);
  gauge.add(mast);

  for (const h of [1.7, 4.5, 6.0, 12.0, 18.0, 24.0, 30.0]) {
    const isMajor = h === 30.0 || h === 1.7 || h === 6.0;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(isMajor ? 1.5 : 0.9, isMajor ? 0.09 : 0.05, 0.05),
      h === 30.0 ? amberTickMat : cyanLineMat,
    );
    tick.position.set(-0.75, h, 0);
    gauge.add(tick);
  }
  return gauge;
}

/**
 * Populates the 3D rainy-night Japanese city scene, wet puddle reflector, rain particles, & ripples.
 */
export function buildRainyCityScene(scene, renderer, storyPool) {
  scene.background = new THREE.Color(0x060b12);
  scene.fog = new THREE.FogExp2(0x050c15, 0.0094);
  scene.environment = createRainNightEnvironment(renderer);
  scene.environmentIntensity = 0.66;

  // Lighting rig
  const hemi = new THREE.HemisphereLight(0x7fb4e8, 0x050910, 0.45);
  scene.add(hemi);

  const moonKey = new THREE.DirectionalLight(0xd2ebff, 2.65);
  moonKey.position.set(24, 46, 30);
  moonKey.castShadow = true;
  const shadowSize=navigator.maxTouchPoints||innerWidth<=780?1024:2048;
  moonKey.shadow.mapSize.set(shadowSize,shadowSize);
  moonKey.shadow.bias = -0.0005;
  moonKey.shadow.normalBias = 0.035;
  const sc = moonKey.shadow.camera;
  sc.left = -26;
  sc.right = 26;
  sc.top = 36;
  sc.bottom = -8;
  sc.near = 8;
  sc.far = 115;
  scene.add(moonKey, moonKey.target);

  const cyanRim = new THREE.DirectionalLight(0x48e5ff, 1.35);
  cyanRim.position.set(-22, 24, -34);
  scene.add(cyanRim);

  // Focused chest reactor & warm sodium bounce point lights aligned to 23m avenue
  const reactorLight = new THREE.PointLight(0x48e5ff, 22, 46, 1.35);
  reactorLight.position.set(0, 19.6, 3.6);
  const reactorStreetWash=new THREE.PointLight(0x48e5ff,26,34,1.45);
  reactorStreetWash.name='reactorStreetWash';
  reactorStreetWash.position.set(0,19.6*.28,3.6);
  reactorStreetWash.castShadow=false;
  scene.add(reactorLight,reactorStreetWash);

  const lampBounceLeft = new THREE.PointLight(0xffb45a, 34, 36, 1.5);
  lampBounceLeft.position.set(-10.2, 5.8, 12.0);
  const lampBounceRight = new THREE.PointLight(0xffb45a, 28, 36, 1.5);
  lampBounceRight.position.set(10.2, 5.8, -6.0);
  // Cool wet-puddle bounce fill illuminating raised sole vents, piston & golden toes from below
  const soleBounceFill = new THREE.PointLight(0x8cd5f2, 24, 24, 1.35);
  soleBounceFill.name='soleBounceFill';
  soleBounceFill.position.set(-3.4, 1.3, 8.2);
  scene.add(lampBounceLeft, lampBounceRight, soleBounceFill);

  // 1. Planar Reflector beneath wet asphalt puddles (capped lower on narrow mobile screens for smooth FPS)
  const isTouchCompact = window.innerWidth <= 780 || (navigator.maxTouchPoints || 0) > 0;
  const maxRef = isTouchCompact ? 512 : 1024;
  const refW = Math.min(maxRef, Math.max(384, Math.floor(window.innerWidth * 0.6)));
  const refH = Math.min(maxRef, Math.max(384, Math.floor(window.innerHeight * 0.6)));
  const reflector = new Reflector(new THREE.PlaneGeometry(140, 160), {
    clipBias: 0.003,
    multisample:isTouchCompact?0:2,
    textureWidth: refW,
    textureHeight: refH,
    color: 0x354659,
  });
  reflector.rotation.x = -Math.PI * 0.5;
  reflector.position.y = -0.02;
  // The reflective underlay must not clip recessed asphalt.
  reflector.material.depthWrite=false;
  // Distort the existing mirror lookup in road metres, even when mobile
  // reuses a cached reflection. One expanding double ring per staggered cell.
  const water = reflector.material;
  const rainTime = water.uniforms.rainTime = { value: 0 };
  const rainStrength = water.uniforms.rainStrength = { value: 0 };
  water.vertexShader = 'varying vec2 roadXZ;\n' + water.vertexShader.replace(
    'vUv = textureMatrix', 'roadXZ = position.xy * vec2(1., -1.); vUv = textureMatrix');
  water.fragmentShader = `
    varying vec2 roadXZ;
    uniform float rainTime;
    uniform float rainStrength;
  ` + water.fragmentShader.replace('vec4 base = texture2DProj( tDiffuse, vUv );', `
    vec2 grid = roadXZ * 1.15;
    float pixelWidth = max(fwidth(grid.x), fwidth(grid.y));
    float detail = 1.0 - smoothstep(.025, .14, pixelWidth);
    vec3 seed = fract(floor(grid).xyx * vec3(.1031, .1030, .0973));
    seed += dot(seed, seed.yzx + 33.33);
    vec3 noise3D = fract((seed.xxy + seed.yzz) * seed.zyx);
    float age = fract(rainTime * (.78 + .34 * noise3D.x) + noise3D.z);
    vec2 delta = fract(grid) - .5 + (noise3D.xy - .5) * .32;
    float radius = length(delta);
    float wave = radius - (.24 + .06 * noise3D.y) * age;
    // Filter subpixel rings without brightening the far end of the street.
    float width = .032 + .28 * min(pixelWidth, .14);
    float ring = (1.0 - smoothstep(.0, width, abs(wave)))
               - .58 * (1.0 - smoothstep(.0, width, abs(wave + .055)));
    ring *= smoothstep(.0, .10, age) * (1.0 - age) * detail * rainStrength * (.032 / width);
    // Shallow wind ripples break up long lamp reflections between drops.
    float chop = sin(dot(roadXZ, vec2(3.2, 18.)) + rainTime * 2.1)
               * sin(dot(roadXZ, vec2(-5.1, 7.)) - rainTime * 1.4);
    vec4 reflected = vUv;
    reflected.y += .0016 * chop * detail * rainStrength * vUv.w;
    reflected.xy += delta / max(.015, radius) * vec2(.004, .009) * ring * vUv.w;
    vec4 base = texture2DProj(tDiffuse, reflected);
    base.rgb += vec3(.11, .21, .31) * max(0.0, ring);
  `);
  scene.add(reflector);

  // 2. Semi-transparent procedural wet asphalt top surface
  const roadMaps = createWetRoadMaps(storyPool);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadMaps.map,
    alphaMap: roadMaps.alphaMap,
    roughnessMap: roadMaps.roughnessMap,
    normalMap: roadMaps.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.45,
    transparent: true,
    opacity: 0.99,
    depthWrite: true,
  });
  const roadReady=roadSurface(roadMat);
  const roadTop = new THREE.Mesh(new THREE.PlaneGeometry(140, 160), roadMat);
  roadTop.rotation.x = -Math.PI * 0.5;
  roadTop.position.y = 0.0;
  roadTop.receiveShadow = true;
  scene.add(roadTop);

  // Raised concrete curbs along widened 23m boulevard edges X = +/-11.55m
  const curbs=[];
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x161f29, roughness: 0.85 });
  for (const sx of [-11.55, 11.55]) {
    let start=-75;
    for(const z of [...crossings,77]){
      const end=z-2;
      const curb=new THREE.Mesh(new THREE.BoxGeometry(.35,.18,end-start),curbMat);
      curb.position.set(sx,.09,(start+end)/2);
      curb.receiveShadow=true;
      curbs.push(curb);scene.add(curb);
      start=z+2;
    }
  }

  // City blocks & skyline framing Fenrir cleanly outside sidewalks (|X| >= 16m)
  const blockers=[];
  const cityGroup = new THREE.Group();
  const atlases=[facadeTexture(false),facadeTexture(true)];
  const walls=[];
  const structure = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.74, metalness:.17 });

  const bldgSpecs = [
    [-24, -26, 13, 18.0, 18],
    [-25, -4, 14, 15.5, 18],
    [-24, 18, 12, 21.0, 16],
    [24, -24, 13, 22.0, 18],
    [24, -2, 13, 16.5, 17],
    [25, 20, 14, 19.5, 18],
    [-19, -56, 22, 27.0, 14],
    [18, -58, 24, 24.0, 14],
  ];
  for (const [bx, bz, bw, bh, bd] of bldgSpecs) {
    const repeat=new THREE.Vector2(1,Math.round(bh/3.3)/8);
    const offset=new THREE.Vector2((walls.length*3%8)/8,(walls.length*5%8)/8);
    const maps=atlases.map(atlas=>wallLayers(atlas,repeat,offset));
    const wallMat = new THREE.MeshStandardMaterial({
      bumpScale: 0.045,
      normalScale: new THREE.Vector2(.85,.85),
    });
    const index=walls.length;
    const box=architecture(bldgSpecs[index],index);
    const bldg=new THREE.Mesh(box,[wallMat,structure]);
    bldg.name='Rainport • '+box.userData.type+' '+index;
    const wall={wallMat,maps,geometry:box};
    setWallLighting(wall,false);
    walls.push(wall);
    bldg.position.set(bx, bh * 0.5, bz);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    cityGroup.add(bldg);blockers.push(bldg);
  }

  // Distant elevated highway overpass viaduct (Z = -44m, deck height ~10.5m)
  const viaductMat = new THREE.MeshStandardMaterial({ color: 0x131d29, roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(92, 1.4, 7.5), viaductMat);
  deck.position.set(0, 10.6, -44);
  cityGroup.add(deck);blockers.push(deck);
  for (const px of [-24, -8, 8, 24]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.7, 10.2, 2.2), viaductMat);
    pier.position.set(px, 5.1, -44);
    cityGroup.add(pier);blockers.push(pier);
  }
  const wallsReady=upgradeFacades(walls);
  const signsReady=streetFronts(cityGroup,bldgSpecs);
  shopWindows(cityGroup,bldgSpecs);
  addBlocks(cityGroup,isTouchCompact).catch(error=>console.warn("District fallback",error));
  scene.add(cityGroup);
  // The district is static; animation stays on the mecha, pedestrians and particles.
  cityGroup.updateMatrixWorld(true);
  cityGroup.traverse(o=>{o.matrixAutoUpdate=false;});

  // 3. Scale Reference Group (Streetlamps 6m, Sedans 4.5m, Pedestrians 1.7m, Elevation Mast 30m)
  const scaleGroup = new THREE.Group();
  const glowTex = createRadialGlowTexture('rgba(255,220,160,0.85)', 'rgba(255,175,85,0.28)');

  for (const lz of [-22, -3, 21]) {
    for (const sx of [-1, 1]) {
      const lamp = buildStreetlamp(sx, glowTex);
      lamp.name="lamp";lamp.position.set(sx * 11.7, 0, lz);
      scaleGroup.add(lamp);
    }
  }

  const sedanDark = buildSedan(0x1b2634, 1);
  sedanDark.name='sedanDark';
  sedanDark.position.set(-9.4, 0, 7.4);
  scaleGroup.add(sedanDark);

  const sedanSilver = buildSedan(0x4b5867, -1);
  sedanSilver.name='sedanSilver';
  sedanSilver.position.set(9.4, 0, 24.0);
  scaleGroup.add(sedanSilver);

  let rainNight=true;
  const parked=[sedanDark,sedanSilver].map(car=>({
    car,alarm:0,lamps:['tail','headlight'].map(name=>{
      const {color}=car.getObjectByName(name).material;
      return {color,steady:color.clone()};
    })
  }));
  const streetLights=scaleGroup.children.filter(o=>o.name==='lamp');
  let gust=0,gx=0,gz=0;
  function storyCar(x,z,damaged=false){
    const car=buildSedan(0x4b5867,1);
    car.position.set(x,0,z);
    scene.add(car);
    const lamps=car.children.filter(o=>['tail','headlight'].includes(o.name));
    let cut=false;
    if(damaged){car.scale.y=.78;car.rotation.z=.08;}
    return {car,frame(time,alarm){
      for(const lamp of lamps){
        const color=cut?0x130f12:alarm||!damaged?Math.floor(time*4)%2?0xffa029:0x44240d:0x130f12;
        lamp.material.color.setHex(color);
      }
    },crush(scale){car.scale.y=scale;},cut(){cut=true;}};
  }
  function storyOutage(x,z,radius){
    for(const lamp of streetLights){
      if(Math.hypot(lamp.position.x-x,lamp.position.z-z)<=radius){
        lamp.userData.storyOut=true;
        lamp.children[5].visible=false;
        lamp.children[5].material.uniforms.opacity.value=0;
      }
    }
    const circuits=[21,-3,-22];
    for(let i=0;i<circuits.length;i++){
      if(Math.hypot(-17-x,circuits[i]-z)<=radius)wear.circuit(i,0);
    }
    // The warm bounce lights are shared by each sidewalk.
  }
  function contactCar(x,z,radius,tail=false){
    if(!scaleGroup.visible)return false;
    let alarm=false;
    for(const p of parked){
      const dx=Math.max(0,Math.abs(x-p.car.position.x)-.94);
      const dz=Math.max(0,Math.abs(z-p.car.position.z)-2.2);
      if(dx*dx+dz*dz>radius*radius)continue;
      if(!p.alarm)alarm=true;
      p.alarm=2.25;
      p.car.scale.y=Math.min(p.car.scale.y,tail?.65:.23);
    }
    return alarm;
  }
  function air(x,z){gust=.32;gx=x;gz=z;}
  function restoreStreet(){
    for(const p of parked){p.car.scale.y=1;p.alarm=0;}
    for(const l of streetLights){l.visible=true;l.userData.brownout=0;l.userData.storyOut=false;l.children[5].material.uniforms.opacity.value=.22;l.children[5].visible=rainNight&&detailLevel>0;}
    gust=0;
  }
  const traffic=street(scene,buildSedan(),isTouchCompact);
  const pedGroup=new THREE.Group();
  scene.add(pedGroup);
  const pedestrians=crowd(pedGroup,isTouchCompact);

  const heightGauge = buildHeightGauge();
  heightGauge.position.set(12.2, 0, 0.2);
  scaleGroup.add(heightGauge);

  function setStoryStageClear(active){
    const clear=!!active;
    pedGroup.visible=!clear;
    traffic.setStoryClear(clear);
    sedanDark.visible=!clear;
    sedanSilver.visible=!clear;
    heightGauge.visible=!clear;
  }

  scene.add(scaleGroup);

  // 4. Rain system & puddle ripples (pooled for zero GC spikes)
  const rainGroup = new THREE.Group();
  const dropCount = 900;
  let activeRain=dropCount;
  const rainPos = new Float32Array(dropCount * 6);
  const rainVel = new Float32Array(dropCount);
  for (let i = 0; i < dropCount; i++) {
    const rx = (Math.random() - 0.5) * 44;
    const ry = Math.random() * 32;
    const rz = (Math.random() - 0.5) * 44;
    const len = 0.65 + Math.random() * 0.55;
    rainPos[i * 6 + 0] = rx;
    rainPos[i * 6 + 1] = ry;
    rainPos[i * 6 + 2] = rz;
    rainPos[i * 6 + 3] = rx - 0.06;
    rainPos[i * 6 + 4] = ry + len;
    rainPos[i * 6 + 5] = rz - 0.04;
    rainVel[i] = 24 + Math.random() * 11;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0x99cfe8, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  rainGroup.add(rainLines);

  // Ambient tiny puddle ripples
  const ambientRipples = [];
  const rippleGeo = new THREE.RingGeometry(0.14, 0.19, 28);
  rippleGeo.rotateX(-Math.PI * 0.5);
  for (let i = 0; i < 16; i++) {
    const mesh = new THREE.Mesh(
      rippleGeo,
      new THREE.MeshBasicMaterial({ color: 0x89cde8, transparent: true, opacity: 0, depthWrite: false }),
    );
    mesh.position.set((Math.random() - 0.5) * 14, 0.014, 2 + Math.random() * 20);
    rainGroup.add(mesh);
    ambientRipples.push({ mesh, age: Math.random() * 1.4, life: 1.0 + Math.random() * 0.5 });
  }

  // Heavy foot stomp shockwave rings (triggered on impact phase of Step_Stomp_SoleReveal)
  const stompRings = [];
  const stompGeo = new THREE.RingGeometry(0.98, 1.0, 48);
  stompGeo.rotateX(-Math.PI * 0.5);
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(
      stompGeo,
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x62e8ff : 0xdbf4ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);
    stompRings.push({ mesh, age: 0, life: 1.1, maxRadius: 8.5, active: false });
  }

  scene.add(rainGroup);

  const bouncePower = [34, 28, 24];
  let impactLight = 0;
  const impactCenter = new THREE.Vector3();
  const lightTarget = new THREE.Vector3();
  function triggerStompWave(x = -2.2, z = 1.6, power = 1) {
    traffic.shock(x,z,power);
    if (rainNight && rainGroup.visible) {
      impactCenter.set(x, 1.15, z);
      impactLight = Math.min(1, power);
    }
    if(power>=.7)for(const lamp of streetLights){
      const d=Math.hypot(x-lamp.position.x,z-lamp.position.z);
      if(d<25)lamp.userData.brownout=.35+.64*(1-d/25);
    }
    pedestrians.shock(x,z,power);
    if(!rainGroup.visible||!roadMaps.pooled(x,z))return;
    let spawned = 0;
    for (const r of stompRings) {
      if (!r.active) {
        r.active = true;
        r.age = -spawned * 0.09;
        r.life = 1.05 + spawned * 0.15;
        r.maxRadius = (3.7 + spawned * 1.25) * Math.sqrt(power);
        r.mesh.position.set(x, 0.022, z);
        r.mesh.scale.setScalar(0.6);
        r.mesh.visible = true;
        spawned++;
        if (spawned >= 2) break;
      }
    }
  }

  let washPower=26;
  function reactorActive(){
    for(let o=reactorLight;o;o=o.parent)if(!o.visible)return false;
    return true;
  }
  function syncWashPower(){
    reactorStreetWash.intensity=rainNight&&reactorActive()?washPower*(detailLevel===0?.45:1):0;
  }
  function updateAtmosphere(dt, focusPoint) {
    sky.update(dt);
    const raining = rainNight && rainGroup.visible;
    rainStrength.value = raining ? 1 : 0;
    if (raining) rainTime.value += dt;
    if (rainNight) {
      const reactorOn = reactorActive();
      reactorLight.getWorldPosition(lightTarget);
      reactorStreetWash.position.set(lightTarget.x,THREE.MathUtils.clamp(lightTarget.y*.28,2.6,6.2),lightTarget.z);
      reactorStreetWash.color.copy(reactorLight.color);
      washPower=THREE.MathUtils.damp(washPower,reactorOn?THREE.MathUtils.clamp(26*reactorLight.intensity/22,0,52):0,8,dt);
      syncWashPower();
      // The lower bounce drifts toward the impact patch on landing.
      soleBounceFill.color.lerp(reactorLight.color,1-Math.exp(-6*dt));
      lightTarget.y = 1.35;
      impactLight *= Math.exp(-5 * dt);
      soleBounceFill.position.copy(lightTarget).lerp(impactCenter, impactLight);
      soleBounceFill.intensity = reactorOn ? bouncePower[2] * (raining ? 1.2 + 1.8 * impactLight : .85) : 0;
      lampBounceLeft.intensity = bouncePower[0];
      lampBounceRight.intensity = bouncePower[1];
    }
    gust=Math.max(0,gust-dt);
    for(const lamp of streetLights){
      const t=lamp.userData.brownout=Math.max(0,(lamp.userData.brownout||0)-dt);
      const on=!lamp.userData.storyOut&&(!t||t<.26&&t>.17);
      if (!on && rainNight) {
        const light = lamp.position.x < 0 ? lampBounceLeft : lampBounceRight;
        if (Math.abs(light.position.z - lamp.position.z) < 10) light.intensity *= .12;
      }
      for(let i=2;i<5;i++)lamp.children[i].visible=on&&(i===2||rainNight);
      lamp.children[5].visible=on&&rainNight&&detailLevel>0;
    }
    for(const p of parked){
      p.alarm=Math.max(0,p.alarm-dt);
      const blink=p.alarm&&Math.floor(p.alarm*5)%2;
      for(const {color,steady} of p.lamps){
        if(blink)color.setHex(0xff9900).multiplyScalar(1.55);
        else color.copy(steady);
      }
    }
    if (rainGroup.visible) {
    // Center rain volume lightly around target focus so streaks fill low-angle & wide views alike
    const cx = THREE.MathUtils.clamp(focusPoint.x, -10, 10);
    const cz = THREE.MathUtils.clamp(focusPoint.z, -8, 16);
    rainLines.position.set(cx, 0, cz);

    const posAttr = rainGeo.getAttribute('position');
    const arr = posAttr.array;
    for (let i = 0; i < activeRain; i++) {
      const idx = i * 6;
      const fall = rainVel[i] * dt;
      if(gust&&arr[idx+1]<4){
        const x=arr[idx]+cx-gx,z=arr[idx+2]+cz-gz,d=x*x+z*z;
        if(d<64){
          const wind=(1-d/64)*gust*dt*28;
          arr[idx]+=x*wind;arr[idx+2]+=z*wind;
          arr[idx+3]+=x*wind*.87;arr[idx+5]+=z*wind*.87;
        }
      }
      arr[idx + 1] -= fall;
      arr[idx + 4] -= fall;
      arr[idx + 0] -= fall * 0.05;
      arr[idx + 3] -= fall * 0.05;
      if (arr[idx + 1] < 0) {
        const ny = 29 + Math.random() * 4;
        const len = 0.7 + Math.random() * 0.5;
        const rx = (Math.random() - 0.5) * 44;
        const rz = (Math.random() - 0.5) * 44;
        arr[idx + 0] = rx;
        arr[idx + 1] = ny;
        arr[idx + 2] = rz;
        arr[idx + 3] = rx - 0.06;
        arr[idx + 4] = ny + len;
        arr[idx + 5] = rz - 0.04;
      }
    }
    posAttr.clearUpdateRanges();posAttr.addUpdateRange(0,activeRain*6);
    posAttr.needsUpdate = true;

    for (const ar of ambientRipples) {
      if(!ar.mesh.visible)continue;
      ar.age += dt;
      if (ar.age >= ar.life) {
        ar.age = 0;
        ar.mesh.position.set((Math.random() - 0.5) * 14, 0.014, 1.5 + Math.random() * 21);
      }
      const p = ar.age / ar.life;
      ar.mesh.scale.setScalar(1.0 + p * 4.2);
      const inWater = roadMaps.pooled(ar.mesh.position.x, ar.mesh.position.z);
      ar.mesh.material.opacity = inWater ? (1 - p) * (reflector.visible ? .13 : .35) : 0;
    }

    }
    for (const sr of stompRings) {
      if (!sr.active) continue;
      sr.age += dt;
      if (sr.age < 0) {
        sr.mesh.visible = false;
        continue;
      }
      sr.mesh.visible = true;
      const p = Math.min(1, sr.age / sr.life);
      const ease = 1 - Math.pow(1 - p, 2.4);
      sr.mesh.scale.setScalar(0.8 + ease * sr.maxRadius);
      sr.mesh.material.opacity = (1 - p) * 0.28;
      if (p >= 1) {
        sr.active = false;
        sr.mesh.visible = false;
      }
    }
  }

  function setReflectionEnabled(enabled) {
    reflector.visible = enabled;
    roadMat.transparent = enabled;
    roadMat.opacity = enabled ? 0.99 : 1.0;
    roadMat.alphaMap = enabled ? roadMaps.alphaMap : null;
    roadMat.roughness = enabled ? 0.72 : 0.42;
    roadMat.envMapIntensity = enabled ? 0.45 : 0.9;
    roadMat.needsUpdate = true;
  }

  const plaza=plazaScene();scene.add(plaza);
  const wear=damage(scene,roadTop,plaza.getObjectByName('tiles'),blockers.slice(0,6),
    cityGroup.getObjectByName('Rainport • shopfronts'),isTouchCompact);
  traffic.surface(wear.heightAt);pedestrians.surface(wear.heightAt);
  const sky=harbor(scene);
  const skyReady=sky.setDay(false);
  if(typeof window!=='undefined'){
    window.__V72_ASSETS_PROMISE__=Promise.all([roadReady,wallsReady,signsReady,skyReady]).then(()=>undefined);
  }
  let detailLevel=2;
  function daylight(square,on=square){
    rainNight=!on;
    impactLight = 0;
    wear.map(square);
    for(const r of stompRings){r.active=false;r.mesh.visible=false;}
    plaza.visible=square;sky.setDay(on);
    for(const wall of walls)setWallLighting(wall,on);
    traffic.map(square,!on);
    pedestrians.map(square);
    roadMat.emissive.setHex(on?0x303841:0);
    for(const o of scaleGroup.children){
      if(o.name==='lamp')o.children.forEach((child,i)=>{if(child.material?.transparent)child.visible=i===5?(!on&&detailLevel>0):!on;});
    }
    for(const car of [sedanDark,sedanSilver])car.getObjectByName('beam').visible=!on;
    for(const o of [cityGroup,roadTop,...curbs])o.visible=!square;
    for(const o of [lampBounceLeft,lampBounceRight,soleBounceFill,reactorStreetWash])o.visible=!on;
    soleBounceFill.intensity=on?0:bouncePower[2];
    syncWashPower();
    hemi.color.setHex(on?0xd0edff:0x7fb4e8);
    hemi.groundColor.setHex(on?0xbdb19f:0x050910);
    hemi.intensity=on?1.75:.45;
    moonKey.color.setHex(on?0xfff0cd:0xd2ebff);
    moonKey.intensity=on?3.05:2.65;
    cyanRim.intensity=on?.33:1.35;
    scene.fog.color.setHex(on?0xd4e4ee:0x050c15);
    sc.left=on?-52:-26;sc.right=-sc.left;sc.top=on?55:36;sc.bottom=on?-46:-8;
    sc.near=on?.1:8;sc.far=on?155:115;sc.updateProjectionMatrix();
    for(const r of stompRings){
      r.mesh.material.color.setHex(on?0xa67a4c:0x92e8ff);
      r.mesh.material.blending=on?THREE.NormalBlending:THREE.AdditiveBlending;
    }
  }
  function setDetail(level){
    detailLevel=level;
    syncWashPower();
    for(const {geometry:g} of walls)g.setDrawRange(0,level===0?g.userData.low:g.index.count);
    traffic.setDetail(level);
    pedestrians.setDetail(level);
    moonKey.castShadow=level!==0;
    for(const lamp of streetLights)lamp.children[5].visible=rainNight&&level>0&&!lamp.userData.storyOut;
    activeRain=[260,520,900][level];
    rainGeo.setDrawRange(0,activeRain*2);
    ambientRipples.forEach((r,i)=>r.mesh.visible=i<[4,9,16][level]);
  }
  return {
    air,contactCar,restoreStreet,storyCar,storyOutage,setStoryStageClear,get carDamage(){return parked.some(p=>p.car.scale.y<1);},
    sightline:sightline(blockers.concat(streetLights,sedanDark,sedanSilver)),setDetail,daylight,pedestrians,traffic,wear,
    // A pair of shops, street lamps and lit windows per district circuit.
    circuit(index,power){
      wear.circuit(index,power);
      const z=[21,-3,-22][index];
      for(const lamp of scaleGroup.children){
        if(lamp.name!=='lamp'||lamp.position.z!==z)continue;
        const [,,head,halo,pool]=lamp.children;
        head.material.color.setHex(0xffcf88).multiplyScalar(.035+1.7*power);
        halo.material.opacity=.87*power;
        pool.material.opacity=.42*power;
        lamp.children[5].material.uniforms.opacity.value=.22*power;
        lamp.children[5].visible=rainNight&&detailLevel>0&&power>0&&!lamp.userData.storyOut;
      }
      bouncePower[index] = 65 * power;
      [lampBounceLeft,lampBounceRight,soleBounceFill][index].intensity = rainNight?bouncePower[index]:0;
    },
    scaleGroup,
    rainGroup,
    reflector,
    reactorLight,reactorStreetWash,soleBounceFill,
    setReflectionEnabled,
    pooled:roadMaps.pooled,triggerStompWave,
    updateAtmosphere,
    scaleAnchors: [
      { id: 'fenrir', label: '芬里尔', value: '30.0m', pos: new THREE.Vector3(0, 29.8, 0.4), isMecha: true },
      { id: 'bldg', label: '住宅楼', value: '19.5m', pos: new THREE.Vector3(18.0, 19.6, 12.5), isMecha: false },
      { id: 'lamp', label: '路灯', value: '6.0m', pos: new THREE.Vector3(-10.1, 6.1, -3.0), isMecha: false },
      { id: 'car', label: '轿车', value: '4.5m', pos: new THREE.Vector3(-9.4, 1.9, 7.4), isMecha: false },
      { id: 'ped', label: '行人', value: '1.70m', pos: pedestrians.anchor, isMecha: false },
    ],
  };
}
