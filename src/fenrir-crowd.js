// Install before the spatial-lighting wrapper so the crowd receives the foot shadow.
(function installFenrirCrowd() {
 const zone = window.fenrirZone;
 if (!zone || typeof draw_bug !== 'function') return;
 const stats = window.fenrirCrowd = {ready:false, drawn:0, prints:0};
 const atlas = 'tinies_hd_v1';
 const frameSize = 128;
 const mobile = window.matchMedia?.('(any-pointer: coarse)').matches;
 const tile = mobile ? 64 : frameSize;
 const outfits = new WeakMap();
 const previous = draw_bug;
 let serial = 0;
 const source = new Image();
 const path = 'assets/tinies/tinies-hd-v1.webp';
 source.onload = () => {
  if (gl && gl.getParameter(gl.MAX_TEXTURE_SIZE)<tile*16) return;
  const sheet = document.createElement('canvas');
  sheet.width = tile*16;
  sheet.height = tile*13;
  const ctx = sheet.getContext('2d');
  ctx.scale(tile/frameSize,tile/frameSize);
  // Four coat colours, each in street, dock crew and courier variations.
  const heads = [[60,17],[61,16],[64,16],[69,18],[76,16],[87,18],[84,21],[89,24],
   [87,23],[99,59],[108,95],[37,63],[99,23],[102,21],[26,83],[16,95]];
  for(let group=0;group<3;group++){
   for(let col=0;col<16;col++){
    for(let row=0;row<4;row++){
     const frame = row*4+col%4;
     const [hx,hy] = heads[frame];
     ctx.save();
     ctx.translate(col*128,group*512+row*128);
     ctx.drawImage(source,col*128,row*128,128,128,0,0,128,128);
     ctx.globalCompositeOperation='source-atop';
     ctx.fillStyle=['#75baff20','#ffb53b45','#42d6de30'][group];
     ctx.fillRect(0,0,128,128);
     ctx.globalCompositeOperation='source-over';
     if(group && frame<9){
      ctx.fillStyle='#122336';
      ctx.strokeStyle='#152536';
      ctx.lineWidth=2;
      if(group===1){
       ctx.fillStyle='#ffb831';
       ctx.beginPath();
       ctx.arc(hx,hy+7,12,Math.PI,Math.PI*2);
       ctx.fill();
       ctx.stroke();
       ctx.fillRect(hx-13,hy+6,30,4);
       ctx.fillStyle='#fff0b1';
       ctx.fillRect(hx-4,hy-4,4,9);
       ctx.fillRect(hx-(row?29:15),hy+28,18,4);
      } else {
       ctx.translate(hx-(row?35:24),hy+29);
       ctx.rotate(row ? .48 : .16);
       ctx.fillRect(-10,-14,21,31);
       ctx.fillStyle='#12879b';
       ctx.fillRect(-8,-12,17,23);
       ctx.fillStyle='#a5feeb';
       ctx.fillRect(-8,1,17,4);
      }
     }
     ctx.restore();
    }
   }
  }
  // Separate upward glance, pivoting the head around the collar.
  for(let i=0;i<12;i++){
   ctx.save();
   ctx.translate(i*128,1536);
   const sx=(i%4)*512+128, sy=Math.floor(i/4)*512;
   const ratio=tile/frameSize;
   ctx.drawImage(sheet,sx*ratio,(sy+35)*ratio,tile,93*ratio,0,35,128,93);
   ctx.translate(61,36);
   ctx.rotate(-.34);
   ctx.drawImage(sheet,sx*ratio,sy*ratio,tile,36*ratio,-61,-36,128,36);
   ctx.restore();
  }
  // Draw the ground shade behind the sprite once, avoiding alternating
  // shadow and character texture binds for every pedestrian.
  if(mobile){
   ctx.globalCompositeOperation='destination-over';
   ctx.fillStyle='rgba(4,12,20,.48)';
   for(let row=0;row<13;row++){
    for(let col=0;col<16;col++){
     ctx.beginPath();
     ctx.ellipse(col*128+64,row*128+123,26,4,0,0,Math.PI*2);
     ctx.fill();
    }
   }
  }
  const bound=gl?.getParameter(gl.TEXTURE_BINDING_2D);
  try {
   const texture=new_texture(sheet);
   texture.smooth=true;
   textures.set(atlas,texture);
   stats.ready=true;
  } finally { if(gl) gl.bindTexture(gl.TEXTURE_2D,bound); }
 };
 source.src=window.__cunjieFenrirSceneLayers?.[path] || new URL(path,document.baseURI).href;

 function pose(b,person,time){
  const age=time-person.fallen;
  if(b.rolling || b.knocked || !b.alive()){
   person.fallen=time;
   if(!b.alive()) return 10;
   return b.rolling ? 12+Math.floor(time*13)%4 : b.onback?11:10;
  }
  if(age<.26) return age<.12?9:8;
  const near=Math.abs(b.x-paw_x)<paw.width*.68;
  if(!near || freeContact.grounded) person.alert=null;
  else if(person.alert===null) person.alert=time;
  if(person.alert!==null && !b.fenrirRunner){
   const elapsed=time-person.alert-person.delay;
   if(elapsed>=0 && elapsed<.23) return 16;
   if(paw_y_velo>220 && elapsed>=.23) return 9;
  }
  const run=b.agitated || b.fenrirRunner || Math.abs(b.x_vel||0)>1;
  const stride=Math.floor(time*person.rate*(run?1.55:1)+person.variant)%4;
  return run?4+stride:stride;
 }
 draw_bug=function(b){
  if(!stats.ready || !b || b.fenrirKind || b.fit?.special) return previous.apply(this,arguments);
  if(b.xlDeadAge>2.3 || b.x < -18 || b.x > w+18)return;
  let person=outfits.get(b);
  if(!person){
   const n=serial++;
   person={variant:(n%5===0?4:n%5===2?8:0)+(n*3)%4,rate:6+n%5,delay:.035*(n%6),fallen:-Infinity,alert:null};
   outfits.set(b,person);
  }
  const frame=pose(b,person,window.xlFenrirState.totalClock);
  const v=person.variant;
  const col=frame===16?v:v%4*4+frame%4;
  const row=frame===16?12:Math.floor(v/4)*4+Math.floor(frame/4);
  const size=zone.scale.pixelsPerM*1.75*frameSize/108;
  const y=b.y-(b.z||0);
  const oldFlip=hflip,oldAlpha=alpha;
  try {
   b.draw_under?.();
   alpha=oldAlpha*Math.max(0,1-(b.xlDeadAge||0)/2.3);
   if(!mobile && xlFloorGfx.ready()) xlFloorGfx.drawTinyShadow(b.x,y+.5,15,alpha);
   hflip=frame===16?b.x>paw_x:b.dir<0;
   sprite_scaled([atlas,col*tile,row*tile,tile,tile],b.x-size/2,y-size*124/128,size,size);
   stats.drawn++;
  } finally { hflip=oldFlip;alpha=oldAlpha; }
 };
})();
