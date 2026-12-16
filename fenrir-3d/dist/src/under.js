const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
// The eye stays outside the sole. Fade the last clearance to an opaque
// contact view before the near plane could show the inside of the shell.
export function frameUnder(view,ankle,scale,floor,camera,target,canvas){
  const {time:t,point,yaw}=view;
  const gap=ankle.y-view.ankle-floor;
  const overhead=ease((t-.78)/1.12)*(1-ease((t-6.88)/.83));
  const duck=overhead*(1-ease((gap-.62)/(3.8*scale)));
  const impact=Math.max(0,t-5.25);
  const pulse=Math.sin(impact*41)*Math.exp(-impact*7);
  camera.position.set(point.x,floor+1.7-1.51*duck+.05*pulse,point.z);
  const a=view.fatal?view.elapsed*2:0;
  const breath=view.fatal&&!view.contact?Math.sin(view.clock*5.2)*.012:0;
  const flinch=ease((a-10)/4);
  camera.rotation.set(.94+.61*overhead+breath-.065*flinch,yaw+.034*Math.sin(a*2),.024*pulse-.18*flinch,'YXZ');
  camera.getWorldDirection(target).multiplyScalar(6).add(camera.position);
  const clearance=ankle.y-view.ankle-camera.position.y;
  const occlusion=overhead*(1-ease((clearance-.32-.48*scale)/(1.22*scale)));
  canvas.style.opacity=view.fatal&&view.contact?'0':String(1-occlusion);
  return t<1.85?'抬脚':t<5.25?'缓降':t<6.05?'护盾承压': '抬离';
}
