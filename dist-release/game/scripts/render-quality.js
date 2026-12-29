(function (root) {
 'use strict';

 const heights = {fluid: 300, hd: 1080, qhd: 1440};
 const valid = new Set(['classic', 'auto', ...Object.keys(heights)]);
 const normalize = value => valid.has(value) ? value : 'hd';
 const minimumScale = 1.5;
 let mode = 'hd';

 function sceneSize(width, height, selected, cssWidth, dpr, autoLimit = 1080) {
  if (selected === 'classic') {
   return {width, height, displayWidth: width * 2, displayHeight: height * 2};
  }
  const autoHeight = Math.round((cssWidth || width * 2) * dpr * height / width / 60) * 60;
  const targetHeight = heights[selected] ||
   Math.max(Math.min(autoLimit, Math.ceil(height * minimumScale)), Math.min(autoLimit, autoHeight));
  const targetWidth = Math.round(targetHeight * width / height);
  return {width: targetWidth, height: targetHeight, displayWidth: targetWidth, displayHeight: targetHeight};
 }

 function create(scene, display, graphics, width, height, classicOnly) {
  const view = display.ownerDocument.defaultView;
  let activeMode, cssWidth = 0, lastDpr = 0, dirty = true;
  let fenrirMode = null, fenrirMobile = false, profileChanged = false;
  let autoLimit = 1080, sampleStart = 0, frames = 0, fastSamples = 0;
  if (typeof view.ResizeObserver === 'function') {
   const observer = new view.ResizeObserver(entries => {
    cssWidth = entries[0].contentRect.width;
    dirty = true;
   });
   observer.observe(display);
  } else {
   view.addEventListener('resize', () => { cssWidth = 0; dirty = true; });
  }

  const settings = {
   compact: false,
   smooth: false,
   displayScaleX: 2,
   displayScaleY: 2,
   setFenrirMode(value) {
    if (fenrirMode === value) return;
    fenrirMode = normalize(value);
    fenrirMobile = !!view.matchMedia?.('(any-pointer: coarse)').matches;
    profileChanged = true;
   },
   frame(now) {
    const selected = classicOnly ? 'classic' : fenrirMode ?? mode;
    const fenrirAuto = fenrirMode !== null && selected === 'auto';
    const mobileAuto = fenrirAuto && fenrirMobile;
    const limit = fenrirAuto && !graphics ? 480 : mobileAuto ? 540 : 1080;
    settings.compact = mobileAuto || (fenrirMode !== null && selected === 'fluid');
    const dpr = Math.min(view.devicePixelRatio || 1, fenrirAuto && fenrirMobile ? 1.5 : Infinity);
    if (profileChanged || selected !== activeMode || dpr !== lastDpr) {
     activeMode = selected;
     lastDpr = dpr;
     autoLimit = limit;
     profileChanged = false;
     sampleStart = now;
     frames = fastSamples = 0;
     dirty = true;
    }

    if (selected === 'auto' && display.ownerDocument.hidden) {
     sampleStart = now;
     frames = fastSamples = 0;
    } else if (selected === 'auto') {
     frames++;
     const elapsed = now - sampleStart;
     if (elapsed >= (mobileAuto ? 1100 : 2400)) {
      const fps = frames * 1000 / elapsed;
      fastSamples = fps >= (mobileAuto ? 57 : 52) ? fastSamples + 1 : 0;
      if (fps < (mobileAuto ? 50 : fenrirAuto ? 46 : 38) && scene.height > height * minimumScale) {
       autoLimit = Math.max(Math.ceil(height * minimumScale), Math.floor(scene.height * .77 / 60) * 60);
       dirty = true;
      } else if (fastSamples >= (mobileAuto ? 8 : 3) && autoLimit < limit) {
       autoLimit = Math.min(limit, autoLimit + (mobileAuto ? 60 : 120));
       fastSamples = 0;
       dirty = true;
      }
      sampleStart = now;
      frames = 0;
     }
    }
    if (!dirty) return;
    dirty = false;
    const size = sceneSize(width, height, selected, cssWidth || display.clientWidth, dpr, autoLimit);
    if (scene.width !== size.width) scene.width = size.width;
    if (scene.height !== size.height) scene.height = size.height;
    if (display.width !== size.displayWidth) display.width = size.displayWidth;
    if (display.height !== size.displayHeight) display.height = size.displayHeight;
    graphics?.viewport(0, 0, scene.width, scene.height);

    settings.smooth = selected !== 'classic';
    settings.displayScaleX = display.width / width;
    settings.displayScaleY = display.height / height;
    display.style.imageRendering = settings.smooth ? 'auto' : 'pixelated';
    display.dataset.renderResolution = scene.width + '×' + scene.height;
    display.dataset.renderQuality = selected;
   }
  };
  return settings;
 }

 root.CunjieRenderQuality = {
  normalize, create, sceneSize,
  setMode(value) { mode = normalize(value); }
 };
})(globalThis);
