import * as T from 'three';

export const contact=2.85,duration=6.25;
const ramp=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const mix=T.MathUtils.lerp;

export function shouldPlay(query,reduced,seen){
  if(query.has('story')||query.get('view')==='hero'||query.get('combat')==='1'||query.get('form')==='corona')return false;
  return query.get('intro')==='drop'||(!query.has('intro')&&!seen&&!reduced);
}

// Time before contact follows a ballistic arc with an initial downward speed.
// Pose, camera and effects share one clock, including across a throttled frame.
export function sample(t){
  const remaining=Math.max(0,contact-t);
  const stride=ramp(4.35,5.17,t);
  const kneel=ramp(contact,contact+.24,t)*(1-ramp(3.72,4.98,t));
  return {
    height:30*remaining-4.905*remaining**2,
    tuck:1-ramp(1.93,contact,t),
    brace:ramp(1.7,2.72,t)*(1-stride),
    kneel,step:Math.sin(Math.PI*stride),
    look:ramp(3.28,3.7,t)*(1-ramp(3.97,4.83,t)),
    settle:ramp(4.17,4.9,t)*(1-ramp(5.22,5.97,t))
  };
}

// Rehearse the contact pose once to stage two existing walkers. The pose
// never renders and never changes the gait anchors. Resolve from live bones
// a second time at touchdown, so a missed footprint cannot score a hit.
function streetPair(unit,motion,rig,size,crowd){
  if(!crowd||crowd.peace)return null;
  const people=crowd.people.filter(p=>!p.dead&&!p.locked&&!p.umbrella);
  if(people.length<2)return null;
  const width=size.foot*size.scale;
  rig.apply();
  motion.arrive(sample(contact));
  const pair=['L','R'].map((side,i)=>{
    const foot=unit.getObjectByName('Foot'+side),toe=unit.getObjectByName('Toes'+side);
    const point=foot.getWorldPosition(new T.Vector3());
    const axis=toe.getWorldPosition(new T.Vector3()).sub(point);
    axis.y=0;
    point.addScaledVector(axis.normalize(),2.35*width);
    point.y=0;
    const walker=people[i];
    const origin=walker.root.position.clone(),yaw=walker.root.rotation.y;
    walker.entry={speed:2,alarm:0,yaw:i?Math.PI:0};
    walker.root.rotation.y=walker.entry.yaw;
    return {foot,toe,walker,origin,yaw,point};
  });
  motion.restore();rig.restore();
  const center=pair[0].point.clone().lerp(pair[1].point,.5);
  let released=false;
  function release(){
    if(released)return;
    released=true;
    for(const {walker,origin,yaw} of pair){
      delete walker.entry;
      if(!walker.dead){
        walker.root.position.copy(origin);
        walker.root.rotation.y=yaw;
        walker.root.updateMatrixWorld(true);
      }
    }
  }
  return {
    center,release,
    advance(t){
      if(released)return;
      pair.forEach(({walker,point},i)=>{
        if(walker.entry.speed===0)return;
        const stop=1.35+i*.4;
        const u=Math.min(1,t/stop),s=i?1:-1;
        walker.root.position.copy(point);
        walker.root.position.z+=s*stop*(1-u)**2;
        walker.entry.speed=2*(1-u);
        walker.entry.alarm=ramp(.55+i*.21,stop,t);
      });
    },
    hit(){
      for(const {walker,foot,toe} of pair){
        crowd.strike(foot.getWorldPosition(new T.Vector3()),toe.getWorldPosition(new T.Vector3()),
          size.scale,size.foot,size.toe,false,1,null,[walker]);
      }
      release();
    }
  };
}

function shot(t,camera,target,height,wide,frame,head,center){
  const ratio=height/30,portrait=1-ramp(.45,1,camera.aspect);
  const handoff=ramp(3.94,duration,t);
  const {height:rise,kneel}=frame;
  if(t<1.08){
    camera.position.set(-3.4,.62,15-2*t+portrait*4);
    target.set(-.3,1.4,-3);
    camera.fov=62;
  }else if(center&&t>=2.56&&t<3.23){
    // Look across the staggered feet, keeping the rear contact clear of
    // the leading leg. Stay inside the avenue even with a tall body preset.
    const age=Math.max(0,t-contact);
    const jolt=Math.exp(-6.4*age)*Math.sin(48*age)*.28;
    const distance=Math.max(7,(11.5+6*portrait)*ratio);
    const x=-Math.min(10.5,distance*.83);
    camera.position.set(x,Math.max(2.6,3.6*ratio)+jolt,center.z+Math.sqrt(distance**2-x**2));
    target.copy(center);
    target.y=1.05+.42*ratio+jolt*.4;
    camera.fov=2*T.MathUtils.radToDeg(Math.atan(Math.max(.48,(6.65*ratio+.58)/(distance*camera.aspect))));
  }else if(t>=3.23){
    // Cut on the settling dust. Follow the head joint through the glance,
    // then dolly out to the exact current landscape/portrait orbit preset.
    target.copy(head);
    target.y+=1.25*ratio;
    const push=ramp(3.23,3.95,t);
    camera.position.set(2.6,-3.4,13+portrait*3-1.2*push).multiplyScalar(ratio).add(head);
    camera.position.lerp(wide.pos,handoff);
    target.lerp(wide.target,handoff);
    camera.fov=mix(43+portrait*9,wide.fov,handoff);
  }else{
    const track=ramp(1.08,4.48,t),land=ramp(2.18,contact,t);
    const distance=(29+portrait*9-6*track)*ratio;
    const age=Math.max(0,t-contact);
    const jolt=Math.exp(-6.4*age)*Math.sin(48*age)*.39;
    camera.position.set(mix(-6,4,track)*Math.min(1,ratio),Math.max(.39,1.55-.86*land+jolt),distance);
    target.set(0,(rise+14-4*kneel)*ratio+jolt*.45,0);
    camera.fov=54+13*land+portrait*6;
  }
  camera.updateProjectionMatrix();
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

function accents(scene){
  // Ground penumbra and two tapered condensation trails. No extra lights,
  // render targets or textures. The trails disappear before the dust burst.
  const shade=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{strength:{value:0}},
    vertexShader:`varying vec2 q;
      void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 q; uniform float strength;
      void main(){gl_FragColor=vec4(.012,.022,.05,strength*(1.-smoothstep(.32,1.,length(q))));}`
  }));
  shade.rotation.x=-Math.PI/2;
  const geometry=new T.ConeGeometry(1,1,8,1,true);
  const mat=new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,uniforms:{glow:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; uniform float glow;
      void main(){gl_FragColor=vec4(.35,.89,1.,glow*(1.-v.y)*smoothstep(0.,.1,v.y));}`
  });
  const trails=[new T.Mesh(geometry,mat),new T.Mesh(geometry,mat)];
  scene.add(shade,...trails);
  return {
    update(t,h,scale){
      shade.position.set(-5*(1-ramp(.24,1.4,t)),.034,22*(1-ramp(.2,1.38,t)));
      shade.scale.set(26*scale,32*scale,1);
      shade.material.uniforms.strength.value=.62*ramp(.18,.73,t)*(1-ramp(contact,3.38,t));
      shade.visible=t<3.38;
      mat.uniforms.glow.value=.69*(1-ramp(2.39,contact,t));
      trails.forEach((m,i)=>{
        m.visible=t<contact;
        m.position.set((i?4:-4)*scale,h+34*scale,-2.8*scale);
        m.scale.set(1.22*scale,21*scale,1.22*scale);
      });
    },
    dispose(){
      scene.remove(shade,...trails);
      geometry.dispose();mat.dispose();shade.geometry.dispose();shade.material.dispose();
    }
  };
}

export function arrival({scene,unit,camera,controls,shell,motion,rig,size,wide,land,cue,crowd}){
  const pair=streetPair(unit,motion,rig,size,crowd);
  const panel=document.getElementById('arrival'),skip=document.getElementById('skipArrival');
  const audio=document.getElementById('foley'),slot=audio.parentNode;
  const title=document.getElementById('arrivalTitle');
  const details=accents(scene),ratio=size.height/30;
  const head=unit.getObjectByName("Head"),focus=new T.Vector3();
  let clock=0,done=false;
  controls.enabled=false;
  shell.classList.add('arriving');
  panel.hidden=false;skip.before(audio);
  function key(e){
    if(done||e.ctrlKey||e.altKey||e.metaKey)return;
    e.stopImmediatePropagation();
    if(e.code==='Escape'||(e.code==='Space'&&e.target!==audio)){
      e.preventDefault();finish();
    }
  }
  window.addEventListener('keydown',key,{capture:true});
  skip.onclick=finish;
  function finish(){
    if(done)return;
    done=true;pair?.release();
    motion.restore();rig.restore();unit.position.y=0;
    const pose=wide();
    camera.position.copy(pose.pos);controls.target.copy(pose.target);
    camera.fov=pose.fov;camera.updateProjectionMatrix();
    controls.enabled=true;controls.update();
    details.dispose();
    slot.append(audio);
    panel.hidden=true;shell.classList.remove('arriving');
    window.removeEventListener('keydown',key,{capture:true});
    skip.onclick=null;
  }
  return dt=>{
    if(done)return false;
    const prev=clock;
    clock+=dt;
    if(clock>=duration){finish();return false;}
    const frame=sample(clock);
    motion.restore();rig.restore();rig.apply();
    unit.position.y=frame.height*ratio;
    motion.arrive(frame);
    pair?.advance(clock);
    shot(clock,camera,controls.target,size.height,clock>=3.23?wide():null,frame,head.getWorldPosition(focus),pair?.center);
    details.update(clock,unit.position.y,ratio);
    title.style.opacity=String(ramp(4.27,4.63,clock)*(1-ramp(5.62,6.19,clock)));
    if(prev<1.22&&clock>=1.22)cue();
    if(prev<contact&&clock>=contact){pair?.hit();land();}
    return true;
  };
}
