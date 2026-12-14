import * as T from 'three';
import {stops} from './nightShift.js';

// Shoot the two inserts on the real shopfronts. One small canvas for the
// frosted window and two instanced meshes for the counter and supper.
export function ferrySet(scene,game,trip){
  const pane=document.createElement('canvas');
  pane.width=384;pane.height=256;
  const ctx=pane.getContext('2d');
  function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
  rect(0,0,384,256,'#142433');
  const g=ctx.createRadialGradient(191,128,4,191,128,204);
  g.addColorStop(0,'#fffade');g.addColorStop(.5,'#ffc877');g.addColorStop(1,'#a9562d');
  rect(9,9,366,238,g);
  for(let i=0;i<17;i++)rect(9,10+i*14,366,3,'#57393136');
  for(const x of [22,337]){
    rect(x,12,26,232,'#552b2cc0');
    for(let j=0;j<3;j++)rect(x+j*9,12,3,232,'#351d2a55');
  }
  for(let i=0;i<19;i++){
    const h=17+(i*31)%36;
    rect(i*16+43,243-h,14,h,'#322531');
  }
  rect(186,0,11,256,'#172536');rect(0,65,384,8,'#172536');
  ctx.fillStyle='#392736';ctx.font='bold 28px sans-serif';ctx.fillText('夜 航',88,140);
  const map=new T.CanvasTexture(pane);map.colorSpace=T.SRGBColorSpace;
  const paneMesh=new T.Mesh(new T.PlaneGeometry(1.65,1.1),new T.MeshBasicMaterial({map,toneMapped:false}));
  paneMesh.name='Nightfall signal';paneMesh.rotation.y=Math.PI/2;
  paneMesh.position.set(-17.68,1.85,stops[1].z);scene.add(paneMesh);
  const boxes=[],round=[],z=stops[0].z;
  function batch(entries,geometry){
    const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness:.68,emissive:0x090e15}),entries.length);
    const node=new T.Object3D();
    entries.forEach(([x,y,d,w,h,l,color,angle=0],i)=>{
      node.position.set(x,y,z+d);node.scale.set(w,h,l);node.rotation.y=angle;
      node.updateMatrix();mesh.setMatrixAt(i,node.matrix);mesh.setColorAt(i,new T.Color(color));
    });
    scene.add(mesh);
    return mesh;
  }
  boxes.push([-16.87,.95,0,.89,.082,1.95,0x986447],[-16.89,.46,0,.72,.92,1.76,0x253447],
    [-16.42,.934,0,.018,.028,1.81,0xe1ab64],[-17.09,1.115,.53,.27,.25,.32,0x1c2736],
    [-16.946,1.17,.54,.024,.019,.09,0x58ebd9],[-16.8,.998,.48,.32,.008,.17,0xe3d7b4,.13]);
  for(const side of [-1,1]){
    const d=-.145+side*.212;
    round.push([-16.76,1.09,d,.154,.19,.154,side<0?0xe7d9bd:0x597e98],
      [-16.76,1.18,d,.16,.021,.16,0xf8ecd5],[-16.76,1.194,d,.144,.008,.144,0x743b23]);
    for(let i=0;i<8;i++)boxes.push([-16.76+(i%4-1.5)*.043,1.201,d+(i<4?-.04:.04),.031,.009,.073,0xeab868,i*.45]);
    if(side>0)for(let i=0;i<14;i++)round.push([-16.76+Math.sin(i*8)*.069,1.212,d+Math.cos(i*3)*.082,.015,.014,.015,0x79bc53]);
    for(const a of [-1,1])boxes.push([-16.71,1.223,d+a*.013,.34,.012,.012,0xe5be7a,.18]);
  }
  const counter=batch(boxes,new T.BoxGeometry());
  const cups=batch(round,new T.CylinderGeometry(1,.7,1,18));
  cups.name='Two bowls';
  return ()=>{
    const {phase,stage,time}=game;
    const end=phase==='end';
    const atWindow=stage===1&&phase==='ask';
    const blink=atWindow&&((time>=2.1&&time<2.57)||(time>=3.05&&time<3.52));
    const signal=blink||(end&&trip.flash>.16);
    const level=!game.power[1] ? .018 : signal ? 1 : (atWindow||end) ? .12 : .64;
    paneMesh.material.color.setScalar(level);
    cups.visible=end;
    counter.material.emissive.setHex(end&&trip.part==='tape'?0x201713:0x090e15);
  };
}
