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

 const updateContact = freeContact.update;
 freeContact.update = function() {
  const event = updateContact.apply(this, arguments);
  fenrirScene.recordLanding(event);
  return event;
 };

 const drawFloor = window.xlDrawImpactFloorPass;
 window.xlDrawImpactFloorPass = function() {
  if (active && !pause && !tr) fenrirScene.drawRoadContact(xlFloorGfx, freeContact.clock);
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
