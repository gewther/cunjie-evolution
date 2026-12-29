import * as T from 'three';
export const crossings=[-15,14];
const lane=5.85,loop=148,kerb=11.9;
const occupied=(p,z)=>Math.abs(p.z-z)<4.4;
const nearStripe=p=>crossings.some(z=>Math.abs(p.z-z)<2.1);

// One coordinated signal for the two crossings. Vehicles already past the
// decision line clear the junction before pedestrians get a walk signal.
export function traffic(compact){
  const n=compact?3:5;
  const cars=Array.from({length:n*2},(_,i)=>{
    const dir=i<n?1:-1;
    return {dir,x:dir*lane,z:dir*(-60+(i%n)*loop/n+(dir<0?6:0)),v:6,alarm:0,brake:false};
  });
  let phase='go',clock=0;
  function change(next){phase=next;clock=0;}
  function shock(x,z,power){
    for(const c of cars){
      const d=Math.hypot(c.x-x,c.z-z);
      if(d<6+12*Math.sqrt(power))c.alarm=Math.max(c.alarm,1.1+Math.min(1,power));
    }
  }
  function update(dt,people,feet,viewer,scale=1){
    clock+=dt;
    const request=viewer&&nearStripe(viewer)&&Math.abs(viewer.x)<14;
    if(phase==='go'&&clock>=(request?5:12))change('amber');
    else if(phase==='amber'&&clock>=2)change('stop');
    else if(phase==='stop'&&clock>=1&&!cars.some(c=>crossings.some(z=>occupied(c,z))))change('walk');
    // A stationary foot can leave a queue across the stripes. Retry after
    // the vehicle green instead of deadlocking both directions indefinitely.
    else if(phase==='stop'&&clock>7)change('go');
    else if(phase==='walk'&&clock>=6)change('clear');
    else if(phase==='clear'&&clock>=2&&!people.some(p=>p.cross&&!p.dead&&!p.locked&&Math.abs(p.root.position.x)<kerb))change('go');

    for(const c of cars){
      const dir=c.dir;
      c.alarm=Math.max(0,c.alarm-dt);
      let gap=Infinity;
      for(const other of cars){
        if(other===c||other.dir!==dir)continue;
        gap=Math.min(gap,((other.z-c.z)*dir+loop)%loop-6.4);
      }
      if(phase!=='go'){
        for(const z of crossings){
          const ahead=(z-c.z)*dir;
          if(ahead>=5.5)gap=Math.min(gap,ahead-5.5);
        }
      }
      function yieldTo(v,width,margin){
        const ahead=(v.z-c.z)*dir;
        if(ahead>0&&Math.abs(v.x-c.x)<width)gap=Math.min(gap,ahead-margin);
      }
      for(const foot of feet)yieldTo(foot,1.4+2*scale,3+5*scale);
      if(viewer)yieldTo(viewer,2,4.3);
      for(const p of people)if(!p.dead&&!p.locked)yieldTo(p.root.position,2.3,4.1);
      const target=c.powerLost||c.alarm>.55?0:Math.min(8.2,Math.sqrt(8*Math.max(0,gap)));
      c.brake=target<c.v-.05||target<.5;
      c.v=Math.max(c.v-6*dt,Math.min(target,c.v+2.7*dt));
      const travel=Math.max(0,Math.min(gap,dt*c.v));
      if(travel<c.v*dt)c.v=0;
      c.z+=dir*travel;
      if(c.z*dir>loop/2)c.z-=dir*loop;
    }
  }
  function crossingSpeed(p,speed,dt){
    const pos=p.root.position;
    if(phase!=='walk'&&Math.abs(pos.x)>=kerb&&pos.x*p.dir<0){
      return Math.min(speed,Math.max(0,Math.abs(pos.x)-kerb-.001)/Math.max(dt,.00001));
    }
    if(Math.abs(pos.x)<kerb&&speed>0)speed=Math.max(speed,1.65);
    for(const c of cars){
      const dx=(c.x-pos.x)*p.dir;
      // The signal tests the whole stripe. A walker tests their own
      // lane with less clearance than a stopped car's 4.1 m yielding gap.
      // Otherwise both wait forever even after the light has changed.
      if(dx>0&&dx<1.85&&Math.abs(c.z-pos.z)<3.65)return 0;
    }
    return speed;
  }
  return {cars,update,crossingSpeed,shock,get phase(){return phase;}};
}

// Instance repeated components (including wheels and light pools) across
// the entire fleet; no new point lights, shadows or per-frame mesh creation.
export function street(scene,template,compact){
  const flow=traffic(compact),group=new T.Group();
  scene.add(group);
  const colors=[0x8fa5b4,0xa12d28,0xd5cabb,0x397688,0xe3a542,0x617288];
  const transform=new T.Object3D(),matrix=new T.Matrix4(),color=new T.Color();
  const parts=new Map();
  for(const m of template.children){
    m.updateMatrix();
    if(!parts.has(m.material))parts.set(m.material,[]);
    parts.get(m.material).push(m);
  }
  const fleet=[];
  for(const [material,list] of parts){
    const mesh=new T.InstancedMesh(list[0].geometry,material,list.length*flow.cars.length);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const kind=list[0].name;
    if(kind==='body'||kind==='tail'||kind==='headlight')material.color.setHex(0xffffff);
    if(kind==='body')flow.cars.forEach((_,i)=>mesh.setColorAt(i,color.setHex(colors[i%colors.length])));
    group.add(mesh);fleet.push({mesh,list,kind});
  }
  const posts=[],bulbs=[];
  for(const z of crossings)for(const s of [-1,1]){
    const x=s*11.18,b=z+2.65*s;
    posts.push([x,2.5,b,.15,5,.15],[s*8.9,4.96,b,4.7,.14,.14],
      [s*7,4.38,b,.58,1.52,.42],[x,2.13,b,.45,1,.44]);
    for(let j=0;j<3;j++)bulbs.push([s*7,4.83-j*.45,b-s*.22,.34,.34,.13]);
    for(let j=0;j<2;j++)bulbs.push([x-s*.23,2.34-j*.42,b,.14,.31,.31]);
  }
  function batch(geometry,material,rows){
    const mesh=new T.InstancedMesh(geometry,material,rows.length);
    rows.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z)));
    group.add(mesh);return mesh;
  }
  batch(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0x354452}),posts);
  const lights=batch(new T.SphereGeometry(.5,10,6),new T.MeshBasicMaterial({toneMapped:false}),bulbs);
  let heightAt=()=>0;
  let previous='',night=true,detail=1,storyClear=false,isPlaza=false;
  function render(){
    if(previous!==flow.phase){
      previous=flow.phase;
      const active=[!['go','amber'].includes(previous),previous==='amber',previous==='go',previous!=='walk',previous==='walk'];
      bulbs.forEach((_,i)=>{
        const j=i%5;
        lights.setColorAt(i,color.setHex(active[j]?[0xff3235,0xffb020,0x32ffc1,0xff3235,0x32ffc1][j]:0x111d24));
      });
      lights.instanceColor.needsUpdate=true;
    }
    for(const c of flow.cars){
      const nose=heightAt(c.x,c.z+c.dir*1.36),rear=heightAt(c.x,c.z-c.dir*1.36);
      c.height=(nose+rear)*.5;c.pitch=Math.atan2(rear-nose,2.72);
    }
    for(const {mesh,list,kind} of fleet){
      mesh.visible=kind!=='beam'||(night&&detail>0);
      if(!mesh.visible)continue;
      let index=0;
      for(const c of flow.cars){
        transform.position.set(c.x,c.height,c.z);
        transform.rotation.set(c.pitch,c.dir<0?Math.PI:0,0,'YXZ');
        transform.updateMatrix();
        const blink=c.alarm>0&&Math.floor(c.alarm*5)%2===1;
        for(const part of list){
          mesh.setMatrixAt(index,matrix.multiplyMatrices(transform.matrix,part.matrix));
          if(kind==='tail'||kind==='headlight'){
            const lamp=kind==='tail'?(c.brake?0xff2537:0x76090c):(night?0xffedca:0xc5e8ef);
            mesh.setColorAt(index,color.setHex(blink?0xff9900:lamp));
          }
          index++;
        }
      }
      mesh.instanceMatrix.needsUpdate=true;
      if(kind==='headlight'||kind==='tail')mesh.instanceColor.needsUpdate=true;
    }
  }
  render();
  return {flow,surface(sample){heightAt=sample;},setDetail(level){detail=level;},
    setStoryClear(clear){storyClear=!!clear;group.visible=!isPlaza&&!storyClear;},
    map(plaza,dark){isPlaza=!!plaza;group.visible=!isPlaza&&!storyClear;night=dark;render();},
    shock(x,z,power){if(group.visible)flow.shock(x,z,power);},
    update(...args){if(group.visible){flow.update(...args);render();}}};
}
