import * as T from 'three';

const clamp=T.MathUtils.clamp;

// Concentrate vertices inside the playable area. The outer two rows stretch
// to the old plane's edges; the old world-space UVs stay unchanged.
export function pavement(mesh,square,compact){
  const {width,height}=mesh.geometry.parameters;
  const step=compact?(square?1:.625):(square?.625:.4);
  const nx=Math.ceil((square?44:17)/step),nz=Math.ceil(44/step);
  const stride=2*nx+3;
  const geo=new T.PlaneGeometry(width,height,stride-1,2*nz+2);
  const {position,uv,normal}=geo.attributes;
  const color=new T.BufferAttribute(new Float32Array(3*position.count).fill(1),3);
  geo.setAttribute('color',color);
  for(let i=0;i<position.count;i++){
    const ix=i%stride-nx-1,iz=Math.floor(i/stride)-nz-1;
    const x=Math.abs(ix)>nx?Math.sign(ix)*width/2:ix*step;
    const z=Math.abs(iz)>nz?Math.sign(iz)*height/2:iz*step;
    position.setXYZ(i,x,-z,0);
    uv.setXY(i,.5+x/width,.5-z/height);
  }
  mesh.geometry.dispose();mesh.geometry=geo;
  mesh.material.vertexColors=true;
  geo.computeBoundingSphere();geo.boundingSphere.radius+=1;
  let depth=0;
  // Sample the same two triangles used by PlaneGeometry, including the
  // sloping rim, so cars and pedestrians follow the visible surface.
  function heightAt(x,z){
    if(!depth)return 0;
    const a=x/step,b=z/step;
    if(Math.abs(a)>nx||Math.abs(b)>nz)return 0;
    const col=Math.floor(a),row=Math.floor(b),u=a-col,v=b-row;
    const i=(row+nz+1)*stride+col+nx+1;
    const right=position.getZ(i+1),below=position.getZ(i+stride);
    return u+v<=1?(1-u-v)*position.getZ(i)+u*right+v*below:
      (u+v-1)*position.getZ(i+stride+1)+(1-v)*right+(1-u)*below;
  }
  // A changed vertex affects only its incident faces and their corners.
  // Rebuild the one-ring with PlaneGeometry's actual diagonal and the
  // same area weighting as computeVertexNormals, including the outer skirt.
  const vertices=position.array,indices=geo.index.array;
  const rows=position.count/stride;
  function commit(left,right,top,bottom){
    if(left>right)return;
    left--;right++;top--;bottom++;
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
      const i=row*stride+col;
      let x=0,y=0,z=0;
      for(let r=Math.max(0,row-1);r<=Math.min(row,rows-2);r++){
        for(let c=Math.max(0,col-1);c<=Math.min(col,stride-2);c++){
          const first=6*(r*(stride-1)+c);
          for(let k=first;k<first+6;k+=3){
            const a=indices[k],b=indices[k+1],d=indices[k+2];
            if(i!==a&&i!==b&&i!==d)continue;
            const ax=vertices[3*a]-vertices[3*b],ay=vertices[3*a+1]-vertices[3*b+1],az=vertices[3*a+2]-vertices[3*b+2];
            const dx=vertices[3*d]-vertices[3*b],dy=vertices[3*d+1]-vertices[3*b+1],dz=vertices[3*d+2]-vertices[3*b+2];
            x+=dy*az-dz*ay;y+=dz*ax-dx*az;z+=dx*ay-dy*ax;
          }
        }
      }
      const inv=1/(Math.sqrt(x*x+y*y+z*z)||1);
      normal.setXYZ(i,x*inv,y*inv,z*inv);
    }
    // Keep both footprints if they landed before the same GPU upload.
    const start=(top*stride+left)*3,end=(bottom*stride+right+1)*3;
    for(const attr of [position,color,normal]){
      const old=attr.updateRanges[0];
      if(old){
        const hi=Math.max(end,old.start+old.count);
        old.start=Math.min(start,old.start);old.count=hi-old.start;
      }else attr.addUpdateRange(start,end-start);
      attr.needsUpdate=true;
    }
  }
  function press(p,yaw,size,power){
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const r=5.6*size;
    const lo=Math.max(-nx,Math.floor((p.x-r)/step)),hi=Math.min(nx,Math.ceil((p.x+r)/step));
    const front=Math.max(-nz,Math.floor((p.z-r)/step)),back=Math.min(nz,Math.ceil((p.z+r)/step));
    let left=stride,right=-1,top=rows,bottom=-1;
    for(let row=front;row<=back;row++)for(let col=lo;col<=hi;col++){
      const i=(row+nz+1)*stride+col+nx+1;
      const dx=col*step-p.x,dz=row*step-p.z;
      const u=(cs*dx-sn*dz)/size,v=(sn*dx+cs*dz)/size;
      // Heel, main pad and three individual toe sockets, in foot coordinates.
      let d=Math.min(Math.hypot(u/1.5,(v+2)/1.98),Math.hypot(u/2.08,(v-.32)/2.05));
      for(let toe=-1;toe<=1;toe++){
        d=Math.min(d,Math.hypot((u-toe*1.32)/.62,(v-2.64+Math.abs(toe)*.23)/1.48));
      }
      if(d>1.4)continue;
      left=Math.min(left,col+nx+1);right=Math.max(right,col+nx+1);
      top=Math.min(top,row+nz+1);bottom=row+nz+1;
      const inner=1-T.MathUtils.smoothstep(d,.55,1.08);
      const rim=Math.max(0,1-Math.abs(d-1.15)*4.5);
      const rough=.6+.4*Math.sin(i*17.51);
      const y=clamp(position.getZ(i)+power*(rim*.085*rough-inner*.091),-.24,.13);
      depth=Math.max(depth,-y);
      position.setZ(i,y);
      const shade=clamp(1+Math.min(0,y)*3.6-rim*.28*rough,.14,1);
      color.setXYZ(i,shade,shade,shade);
    }
    commit(left,right,top,bottom);
  }
  function reset(){
    if(!depth)return;
    for(let i=0;i<position.count;i++){
      position.setZ(i,0);normal.setXYZ(i,0,0,1);color.setXYZ(i,1,1,1);
    }
    for(const attr of [position,color,normal]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,attr.array.length);attr.needsUpdate=true;
    }
    depth=0;
  }
  return {press,reset,heightAt,get depth(){return depth;}};
}

// Shared transparent crack sheets. Edges keep the same paths at each stage.
function fracture(stage){
  const c=document.createElement('canvas');
  c.width=c.height=384;
  const ctx=c.getContext('2d');
  let seed=1948;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  ctx.translate(192,192);
  ctx.lineJoin='round';
  for(let i=0;i<13;i++){
    let a=i*2.4,r=0;
    const length=95+rand()*74;
    ctx.beginPath();ctx.moveTo(0,0);
    for(let j=1;j<=7;j++){
      r=length*j/7;a+=(rand()-.5)*.36;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      ctx.lineTo(x,y);
      if(j===4){ctx.lineTo(x+37*Math.cos(a+.6),y+37*Math.sin(a+.6));ctx.moveTo(x,y);}
    }
    ctx.strokeStyle='#aec7d585';ctx.lineWidth=3+stage;ctx.stroke();
    ctx.strokeStyle='#030916';ctx.lineWidth=1+stage;ctx.stroke();
  }
  if(stage>1){
    ctx.beginPath();
    for(let i=0;i<25;i++){
      const a=i*2*Math.PI/25,r=(stage===3?93:50)*(.52+rand()*.67);
      ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
    }
    ctx.closePath();ctx.fillStyle='#060a10';ctx.fill();
    ctx.strokeStyle='#8295a4';ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle='#242c36';ctx.lineWidth=2;ctx.stroke();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
}

export function damage(scene,road,square,blocks,shops,compact){
  const asphalt=pavement(road,false,compact),tiles=pavement(square,true,compact);
  const sheet=new T.PlaneGeometry(1,1),materials=[null,fracture(1),fracture(2),fracture(3)];
  const tint=new T.BufferAttribute(new Float32Array(shops.geometry.attributes.position.count*3).fill(1),3);
  shops.geometry.setAttribute('color',tint);shops.material.vertexColors=true;
  const fronts=blocks.map((mesh,index)=>{
    const {width,height,depth}=mesh.geometry.parameters;
    const side=Math.sign(mesh.position.x);
    const crack=new T.Mesh(sheet,materials[1]);
    crack.position.set(-side*(width*.5+.07),6.6-height*.5,0);
    crack.rotation.y=-side*Math.PI*.5;crack.visible=false;
    mesh.add(crack);crack.updateMatrix();
    return {mesh,index,side,depth,crack,x:mesh.position.x-side*width*.5,z:mesh.position.z,
      energy:0,stage:0,shake:0,age:0};
  });
  const limit=compact?72:144;
  const fragments=new T.InstancedMesh(new T.TetrahedronGeometry(1),
    new T.MeshStandardMaterial({roughness:.58,metalness:.17}),limit);
  fragments.count=0;fragments.frustumCulled=false;scene.add(fragments);
  const debris=[],dummy=new T.Object3D(),color=new T.Color();
  let cursor=0,active=asphalt;
  function scatter(p,n,side=0,size=1){
    for(let i=0;i<n;i++){
      const angle=i*2.4,dx=Math.cos(angle),dz=Math.sin(angle);
      const speed=1+Math.random()*3;
      const piece={x:p.x+(side?-side*.35:dx*2.4*size),z:p.z+dz*(side?1:2.8*size),y:p.y,
        vx:(side?-side:dx)*speed,vz:dz*speed,vy:side?1+Math.random():2+2*Math.random(),
        spin:angle,r:(.07+Math.random()*.17)*size,rest:false,bounces:0,
        color:side&&i%3?0x87b7c7:i%2?0x767577:0x494c55};
      debris[cursor]=piece;cursor=(cursor+1)%limit;
    }
  }
  function light(f,value){
    for(let i=8*f.index;i<8*f.index+8;i++)tint.setXYZ(i,value,value,value);
    tint.needsUpdate=true;
    const facade=f.mesh.material[0];
    facade.emissiveIntensity=facade.userData.baseEmission*value;
  }
  function hit(p,power,yaw,scale){
    if(power<.5)return false;
    const k=clamp(scale,.52,2);
    const force=power*power*Math.sqrt(k);
    active.press(p,yaw,k,force);
    scatter({x:p.x,y:.16,z:p.z},compact?7:13,0,k);
    for(const s of debris)if(s.rest){
      s.y=active.heightAt(s.x,s.z)+s.r*.42;s.rest=false;s.vy=-.01;
    }
    let broken=false;
    if(active===asphalt)for(const f of fronts){
      const offset=clamp(p.z-f.z,-f.depth/2+2.6,f.depth/2-2.6);
      const distance=Math.hypot(f.x-p.x,f.z+offset-p.z);
      const impulse=force*clamp((24-distance)/12,0,1);
      if(impulse<.11)continue;
      f.shake=impulse;f.age=0;
      f.energy=Math.min(3,f.energy+impulse);
      const stage=f.energy>=1.78?3:f.energy>=1.04?2:f.energy>=.42?1:0;
      if(stage<=f.stage)continue;
      if(!f.stage)f.crack.position.z=offset;
      f.stage=stage;f.crack.visible=true;f.crack.material=materials[stage];
      f.crack.scale.setScalar(3.8+stage*.65);f.crack.updateMatrix();
      if(stage>=2){
        broken=true;
        scatter({x:f.x,y:6.6,z:f.z+f.crack.position.z},compact?8:15,f.side);
      }
    }
    return broken;
  }
  function update(dt){
    for(const f of fronts)if(f.shake){
      f.age+=dt;
      const fade=Math.max(0,1-f.age/.88);
      f.mesh.rotation.z=Math.sin(f.age*32)*fade*fade*f.shake*.009;
      f.mesh.updateMatrix();
      const bright=[1,1,.61,.09][f.stage];
      light(f,bright*(fade&&Math.sin(f.age*41)<-.3?.16:1));
      if(!fade)f.shake=0;
    }
    let dirty=false;
    for(let i=0;i<debris.length;i++){
      const s=debris[i];
      if(s.rest)continue;
      dirty=true;
      s.vy-=12*dt;s.y+=s.vy*dt;s.x+=s.vx*dt;s.z+=s.vz*dt;
      s.spin+=dt*7;
      const ground=active.heightAt(s.x,s.z)+s.r*.42;
      if(s.y<ground&&s.vy<0){
        s.y=ground;s.vy*=-.32;s.vx*=.48;s.vz*=.48;
        if(++s.bounces===3)s.rest=true;
      }
      dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(s.spin,s.spin*2,0);
      dummy.scale.set(s.r,s.r*.54,s.r*1.25);dummy.updateMatrix();
      fragments.setMatrixAt(i,dummy.matrix);
      fragments.setColorAt(i,color.setHex(s.color));
    }
    if(dirty){
      fragments.count=debris.length;
      fragments.instanceMatrix.needsUpdate=fragments.instanceColor.needsUpdate=true;
    }
  }
  function reset(){
    asphalt.reset();tiles.reset();
    fragments.count=cursor=debris.length=0;
    for(const f of fronts){
      f.shake=f.energy=f.stage=0;f.crack.visible=false;
      f.mesh.rotation.z=0;f.mesh.updateMatrix();light(f,1);
    }
  }
  return {hit,update,reset,circuit(index,power){
    for(const i of [2-index,5-index]){
      const f=fronts[i];
      light(f,.045+1.5*power);
      const facade=f.mesh.material[0];
      facade.color.setScalar(.28+.72*power);
      facade.emissiveIntensity=facade.userData.baseEmission*power;
    }
  },heightAt:(x,z)=>active.heightAt(x,z),map(isSquare){active=isSquare?tiles:asphalt;reset();},
    get depth(){return active.depth;},get damaged(){return fronts.filter(f=>f.stage).length;},
    get shattered(){return fronts.filter(f=>f.stage>=2).length;}};
}
