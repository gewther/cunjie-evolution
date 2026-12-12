/* Runs in the legacy engine scope, just before its first animation frame. */
if (typeof window.__installFenrirScene === 'function' && fenrirCity) {
 const maxTextureSize = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : Infinity;
 const district = window.fenrirZone;
 const paint = window.__xlSceneLighting?.getSceneLightingProfile('fenrir');
 if (paint) {
  if (district.id==='port') {
   paint.bounce = [.12,.07,.025];
   paint.shadowDirection = 1;
  }
  if(district.finish==='amber') paint.ambient=[1,.82,.61];
  if(district.finish==='ice') paint.ambient=[.59,.89,1];
 }
 let frontFrame = 3;
 const fenrirScene = window.__installFenrirScene({
  compact: () => quality.compact,
  alarm: hz => window.xlFenrirState?.vehicleCue?.(hz),
  spriteScaled: sprite_scaled,
  textures,
  w,
  h,
  maxTextureSize,
  newTexture(image) {
   if (!gl) return new_texture(image);
   const bound = gl.getParameter(gl.TEXTURE_BINDING_2D);
   try {
    const texture = new_texture(image);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) {
     gl.deleteTexture(texture.gltex);
     throw new Error('Fenrir texture upload failed');
    }
    return texture;
   } finally {
    gl.bindTexture(gl.TEXTURE_2D, bound);
   }
  },
  deleteTexture(texture) {
   if (gl) gl.deleteTexture(texture.gltex);
  },
  getPawX: () => active ? paw_x : w / 2,
  getGroundPose(forLanding) {
   if (!freeContact.grounded) return null;
   const geometry = xlSkinGeo();
   const frame = forLanding ? 3 : frontFrame;
   const prefs = window.__xlImmersionPrefs;
   const animate = !forLanding && active && !tr && !prefs?.reduceMotion && !prefs?.lowEffects;
   const loadFrame = animate ? fenrirToeLoadFrame(freeContact.pressure, freeContact.force, freeContact.age) : 0;
   return {
    grounded: true,
    stanceFrame: frame,
    loadFrame: frame >= 3 && frame <= 5 ? loadFrame : 0,
    rigid: true,
    supported: !paw.steamroller && supports > 0,
    floorY: floor_y,
    width: paw.width,
    offset: paw.offset,
    frameHeight: paw.front_spr[4],
    texture: paw.front_spr[0],
    soleOffset: geometry.frontOffsets[frame] ?? geometry.frontOffsets[3],
    contactCenter: (geometry.frontContact[frame] || geometry.frontContact[3])[0],
    force: freeContact.force,
    age: freeContact.age,
    pressure: freeContact.pressure
   };
  }
 });
 sprite_scaled = fenrirScene.drawSprite;
 const engineFrontFoot = draw_front_paw;
 const drawGroundedFront = fenrirScene.wrapFrontFoot(engineFrontFoot);
 // Keep the atlas at native size and translate the same frame used by contact geometry.
 function withRigidAtlas(drawFoot, back) {
  return function() {
   const baseSprite = sprite;
   try {
    sprite = function(s, x, y, frame, cx, cy) {
     if (s === (back ? paw.back_spr : paw.front_spr)) {
      const geo = xlSkinGeo();
      const pose = fenrirFootRegistration(back, frame, geo.backOffsets[frame] || 0, floor_y, floor_depth);
      const prefs = window.__xlImmersionPrefs;
      if (!back && !frame && active && !tr && !prefs?.reduceMotion && !prefs?.lowEffects &&
          s[3] === 160 && s[4] === 256 && textures.has('fenrirToeLift')) {
       const bend = fenrirToeLiftFrame(paw_y, h);
       if (bend) window.__fenrirCitySceneV1Status.toeLiftFrame = bend;
       if (bend) return sprite_scaled(['fenrirToeLift', bend * 160, 0, 160, 256],
        x + pose.dx - (cx || 0) * 160, y - (cy || 0) * 256, 160, 256);
      }
      return baseSprite.call(this,s,x+pose.dx,pose.dy ?? y,frame,cx,cy);
     }
     return baseSprite.apply(this,arguments);
    };
    return drawFoot.apply(this,arguments);
   } finally { sprite = baseSprite; }
  };
 }
 const drawRegisteredFront = withRigidAtlas(drawGroundedFront, false);
 draw_front_paw = function() {
  window.__fenrirCitySceneV1Status.toeLiftFrame = 0;
  window.__fenrirCitySceneV1Status.toeLoadFrame = 0;
  frontFrame = paw_state;
  if (paw_state === 3) {
   frontFrame = !paw.steamroller && pin_min_y < floor_y
    ? (pressure > .1 ? 4 : 3)
    : 3 + clamp(ceil(pressure * 4) - 1, 0, 2);
  }
  return drawRegisteredFront.apply(this, arguments);
 };
 draw_back_paw = withRigidAtlas(draw_back_paw, true);

 // Hold the first simulation frame under a skippable 30 m scale establishing shot.
 if (district.id==='city' && district.weather==='rain' && typeof fenrirScene.showEstablishingShot === 'function') {
  const wasPaused = pause;
  pause = true;
  if (!fenrirScene.showEstablishingShot(() => { pause = wasPaused; })) pause = wasPaused;
 }

 // The base solver can zero the velocity on ground contact. Measure the
 // last part of the descent before that clamp, decaying stale peaks.
 let previousY=paw_y;
 let descent=0;
 const updateContact = freeContact.update;
 freeContact.update = function(dt,sample) {
  const dy=paw_y-previousY;
  previousY=paw_y;
  if(dy<0 || dt<=0) descent=0;
  else descent=Math.max(descent*Math.exp(-dt*3),dy/Math.max(dt,.004));
  if(sample.state===3){
   if(!this.grounded && !sample.manual){
    sample={...sample,velocity:Math.max(sample.velocity,descent*1.45)};
   }
   descent=0;
  }
  const event = updateContact.call(this,dt,sample);
  fenrirScene.recordLanding(event);
  return event;
 };

 // A single cached sole texture is drawn in the floor pass, below the characters.
 const impressions=[];
 let lastClock=0;
 function buildTread(){
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=64;
  let ctx=canvas.getContext('2d');
  ctx.lineWidth=2;
  ctx.fillStyle='#08101b';
  ctx.strokeStyle=district.wet?'#84c0d6':'#ac9c86';
  const heel=new Path2D('M90 13 L153 7 222 13 250 28 240 47 175 55 91 49 74 34Z');
  ctx.fill(heel);
  ctx.stroke(heel);
  ctx.strokeStyle='#334556';
  for(let x=110;x<218;x+=22){
   ctx.beginPath();
   ctx.moveTo(x,17);
   ctx.lineTo(x+12,31);
   ctx.lineTo(x,45);
   ctx.stroke();
  }
  const bound=gl?.getParameter(gl.TEXTURE_BINDING_2D);
  try{
   const texture=new_texture(canvas);
   texture.smooth=true;
   textures.set('fenrirHeel',texture);
   const digitCanvas=canvas.cloneNode();
   ctx=digitCanvas.getContext("2d");
   ctx.fillStyle="#08101b";
   ctx.lineWidth=3;
   ctx.strokeStyle=district.wet?'#85cee4':'#bdae91';
   const toe=new Path2D('M8 29 L48 7 222 7 250 28 227 56 53 56 8 41Z');
   ctx.fill(toe);
   ctx.stroke(toe);
   ctx.fillStyle='#3a4851';
   for(let x=85;x<216;x+=42)ctx.fillRect(x,12,7,39);
   const digit=new_texture(digitCanvas);
   digit.smooth=true;
   textures.set('fenrirDigit',digit);
  } finally {if(gl)gl.bindTexture(gl.TEXTURE_2D,bound);}
 }
 function drawTread(clock){
  const prefs=window.__xlImmersionPrefs;
  if(clock<lastClock || prefs?.lowEffects || prefs?.reduceMotion) impressions.length=0;
  lastClock=clock;
  const scene=window.__fenrirCitySceneV1Status;
  const hit=scene.lastRoadMark;
  if(hit && hit.at!==impressions.at(-1)?.at && clock-hit.at<.12 && hit.force>0){
   impressions.push({...hit});
   if(impressions.length>10)impressions.shift();
  }
  while(impressions.length && clock-impressions[0].at>16)impressions.shift();
  window.fenrirCrowd.prints=impressions.length;
  if(!impressions.length)return;
  if(!textures.has('fenrirHeel'))buildTread();
  const oldAlpha=alpha,oldFlip=hflip;
  try{
   hflip=false;
   for(const mark of impressions){
    const x=mark.worldX-scene.cameraX;
    const span=mark.width*.82;
    if(x+span<0 || x-span>w)continue;
    const age=clock-mark.at;
    const fade=Math.min(1,(16-age)/6)*(.42+.52*mark.force);
    for(let i=0;i<3;i++){
     const onset=age-i*.028;
     if(onset<0)continue;
     alpha=oldAlpha*fade*Math.min(1,onset*35);
     sprite_scaled(['fenrirDigit',0,0,256,64],x-span*(i===1 ? .53 : .48),mark.y-6+i*5,span*.34,5);
    }
    alpha=oldAlpha*fade*Math.max(0,Math.min(1,(age-.055)*22));
    sprite_scaled(['fenrirHeel',0,0,256,64],x-span*.43,mark.y-6,span*.92,16);
   }
  } finally {alpha=oldAlpha;hflip=oldFlip;}
 }
 window.xlFenrirState.clearTreads=()=>{impressions.length=0;descent=0;previousY=paw_y;};
 const drawFloor = window.xlDrawImpactFloorPass;
 window.xlDrawImpactFloorPass = function() {
  if (active && !pause && !tr) {
   fenrirScene.drawRoadContact(xlFloorGfx, freeContact.clock);
   drawTread(freeContact.clock);
  }
  return drawFloor.apply(this, arguments);
 };

 // Use the display canvas after both WebGL and Canvas2D have presented the frame.
 if (typeof draw === 'function' && typeof occ !== 'undefined') {
  const drawCity = draw;
  draw = function() {
   const result = drawCity.apply(this, arguments);
   if (active && !pause && !tr && freeImpactFxEnabled()) {
    const display = typeof quality !== 'undefined' && quality;
    occ.save();
    occ.setTransform(display?.displayScaleX || sc, 0, 0, display?.displayScaleY || sc, 0, 0);
    fenrirScene.drawStreetFx(occ, freeContact.clock);
    occ.restore();
   }
   return result;
  };
 }

 const setImpactOffset = set_yoff;
 set_yoff = function(offset) {
  const prefs = window.__xlImmersionPrefs;
  const suppressShake = !!(prefs?.reduceMotion || prefs?.lowEffects || (typeof realmMood !== 'undefined' && (realmMood?.lowEffects || realmMood?.reduceMotion)));
  const kick = window.xlFenrirState?.impactKick?.() || 0;
  setImpactOffset(suppressShake ? 0 : offset + (offset ? Math.sign(offset) * Math.min(1.2, kick * 8) : 0));
  if (suppressShake) {
   oc.style.transform = '';
   oc.style.transformOrigin = '';
  }
 };
}
