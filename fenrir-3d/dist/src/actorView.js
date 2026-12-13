import * as T from 'three';
import {crowd} from './crowd.js';
import {reactions} from './appeal.js';

// Reuse the active WebGL context; keep the live game clock and actors frozen.
export function actorView(renderer,shell){
  const get=id=>document.getElementById(id);
  const panel=get('actorView'),style=get('reaction'),rate=get('actorRate');
  for(const name of reactions)style.add(new Option(name));
  let scene,camera,cast,time=0,speed=1;
  const focus=new T.Vector3(0,0,8);
  function setup(){
    scene=new T.Scene();
    scene.background=new T.Color(0x102536);
    scene.fog=new T.FogExp2(0x102536,.22);
    camera=new T.PerspectiveCamera(39,1,.02,35);
    scene.add(new T.HemisphereLight(0xeefaff,0xb9b6b1,1.55));
    for(const [x,y,z,tint] of [[4,5,4,0xffe3bd],[-2,3,-3,0x72dafa]]){
      const lamp=new T.DirectionalLight(tint,2.1);
      lamp.position.set(x,y,z);scene.add(lamp);
    }
    const floor=new T.Mesh(new T.PlaneGeometry(35,35),new T.MeshStandardMaterial({color:0x293d4c}));
    floor.rotation.x=-Math.PI/2;scene.add(floor);
    const grid=new T.GridHelper(20,40,0x5989a2,0x374f5e);
    grid.position.y=.002;scene.add(grid);
    const ring=new T.Mesh(new T.RingGeometry(.79,.804,96),new T.MeshBasicMaterial({color:0x7cdad0}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.004;scene.add(ring);
    cast=crowd(scene,true,true);
    const p=cast.people[0];
    p.root.position.set(0,0,0);p.root.rotation.y=0;p.still=1;
  }
  function rewind(){
    time=0;
    cast.people[0].appeal={style:style.selectedIndex,age:0,duration:3};
  }
  function close(){
    panel.hidden=true;
    shell.classList.remove('viewActor');
    get('views').focus({preventScroll:true});
  }
  get('showActor').onclick=()=>{
    if(!scene)setup();
    get('panel').hidden=true;
    get('views').setAttribute('aria-expanded','false');
    shell.classList.add('viewActor');
    panel.hidden=false;rewind();style.focus({preventScroll:true});
  };
  style.onchange=rewind;
  rate.onclick=()=>{speed=speed===1?.5:1;rate.textContent=speed===1?'1×':'0.5×';};
  get('exitActor').onclick=close;
  window.addEventListener('keydown',e=>{
    if(panel.hidden)return;
    if(e.key==='Escape'){e.preventDefault();close();}
    e.stopPropagation();
  },true);
  return function draw(dt){
    if(panel.hidden)return false;
    time+=dt*speed;
    if(time>=3.45)rewind();
    cast.update(dt*speed,focus,[],1,null,false);
    const aspect=innerWidth/innerHeight;
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    const angle=.46*Math.cos(time*1.82);
    const r=Math.max(innerHeight<500?4.55:3.64,2.03/aspect);
    camera.position.set(r*Math.sin(angle),1.18,r*Math.cos(angle));
    camera.lookAt(0,.93,0);
    renderer.render(scene,camera);
    return true;
  };
}
