import * as T from 'three';
import {batches} from './district.js';

export function plazaScene(){
  const group=new T.Group();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.fillStyle='#777f82';c.fillRect(0,0,1024,1024);
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    c.fillStyle=['#a9b3b5','#b8bec0','#aeb7b9','#b2babc'][(i*13+j*7+i*j)%4];
    c.fillRect(i*64+1,j*64+1,63,63);
  }
  for(let i=0;i<38000;i++){
    c.fillStyle=i%2?'#34455029':'#ffffff33';
    c.fillRect((i*713.3)%1024,(i*i*.371)%1024,1,1);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(10,10);map.anisotropy=4;
  const ground=new T.Mesh(new T.PlaneGeometry(320,320),new T.MeshStandardMaterial({map,roughness:.81}));
  ground.name='tiles';ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;group.add(ground);
  const blue=[],white=[],orange=[],trunks=[],leaves=[],windows=[],rims=[];
  for(const s of [-1,1]){
    blue.push([s*19,.004,0,2,.008,112],[0,.004,s*27,112,.008,2]);
    orange.push([s*17.65,.009,0,.2,.008,112],[0,.009,s*25.65,112,.008,.2]);
    for(let z=-48;z<=48;z+=8){
      white.push([s*19,.012,z,1.1,.009,.18],[s*43,.47,z,4,.94,6]);
      trunks.push([s*43,2.3,z,.52,4.6,.52]);
      leaves.push([s*43,5.1,z,3.1,2.6,3.15]);
    }
    for(let i=0;i<13;i++){
      const h=12+((i*31+(s+1)*11)%49),x=s*(68+i%3*15),z=i*16-96;
      windows.push([x,h/2,z,17,h,13]);
      for(let y=3;y<h;y+=3.6)rims.push([x,y,z,17.3,.5,13.3]);
      white.push([x,h,z,17.7,1,13.6],[x-s*8.6,h/2,z,1.2,h,1.6]);
    }
    for(let i=-4;i<=4;i++){
      const h=11+Math.abs(i*9+s*6);
      windows.push([i*17,h/2,s*108,14,h,18]);
      for(let y=3;y<h;y+=3.6)rims.push([i*17,y,s*108,14.3,.55,18.3]);
    }
  }
  const box=new T.BoxGeometry();
  for(const [list,color] of [[blue,0x276884],[orange,0xe6a042],[white,0xe5e6df],[trunks,0x705240],
    [leaves,0x46845e],[windows,0x416987],[rims,0x9daeb7]]){
    const mesh=batches(group,list===leaves?new T.IcosahedronGeometry(1,1):box,
      new T.MeshStandardMaterial({color,roughness:.72}),list);
    mesh.receiveShadow=true;
  }
  for(const r of [10,11.4,22]){
    const ring=new T.Mesh(new T.RingGeometry(r,r+(r===10?.42:.15),96),new T.MeshBasicMaterial({color:r===10?0xf5ae43:0xeef6f6}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.015;group.add(ring);
  }
  const sky=new T.Mesh(new T.SphereGeometry(245,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;
    void main(){
      vec3 n=normalize(dir);
      vec3 col=mix(vec3(.82,.89,.96),vec3(.08,.34,.72),smoothstep(-.04,.78,n.y));
      float sun=max(0.,dot(n,normalize(vec3(.52,.77,.31))));
      gl_FragColor=vec4(col+vec3(1.,.84,.56)*(.4*pow(sun,23.)+2.*pow(sun,630.)),1.);
      #include <colorspace_fragment>
    }`
  }));
  sky.name='daySky';sky.renderOrder=-1;group.add(sky);
  return group;
}
