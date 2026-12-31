import {PreviewPose} from './preview-pose.js?v=2';
import * as T from './three.module.js';

import {createWand, SPHERE_Y} from './zcm1.js';

export function model(stage){
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.1,100);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
 stage.append(renderer.domElement);
 camera.position.set(0,0,13);
 const {wand,setColor,setInput,dispose:disposeWand}=createWand(scene);
 const anchor=new T.Vector3(),offset=new T.Vector3();
 const preview=new PreviewPose();
 let latestPoint=null;
 function place(obs){
    latestPoint=obs;
    const opacity=String(obs?.opacity??1);
    if(renderer.domElement.style.opacity!==opacity)renderer.domElement.style.opacity=opacity;
    if(!obs){
      wand.position.set(0,0,0);wand.scale.setScalar(1);
      return;
    }
    // Anchor the local sphere to its observed image ray. A perspective depth
    // scale keeps movement readable inside the small controller viewport.
    const halfH=camera.position.z*Math.tan(camera.fov*Math.PI/360);
    const range=Math.min(halfH*camera.aspect,halfH);
    // Compress the large depth range to keep the handle inside the card.
    const {u,v,z,weight}=obs;
    const depth=Math.min(1.22,Math.max(.64,Math.pow(.70/z,.30)));
    const shift=camera.position.z*(1-1/depth);
    const size=range/3.25*.44;
    wand.scale.setScalar(1+(size-1)*weight);
    const x=(u-.5)*1.12*halfH*camera.aspect;
    const y=(.5-v)*1.02*halfH+range*.13;
    anchor.set(x/depth,y/depth,shift);
    offset.set(0,SPHERE_Y*size,0).applyQuaternion(wand.quaternion);
    wand.position.copy(anchor).sub(offset).multiplyScalar(weight);
 }
 const render=()=>renderer.render(scene,camera);
 const resize=new ResizeObserver(()=>{
   const w=stage.clientWidth,h=stage.clientHeight;
   if(!h||!w)return;
   camera.aspect=w/h;camera.position.z=12.15/Math.min(1,camera.aspect*1.08);
   camera.updateProjectionMatrix();renderer.setSize(w,h,false);place(latestPoint);render()
 });resize.observe(stage);
 return {
   draw(d,opticalEnabled){
     const q=d.data?.quat;
     if(q)wand.quaternion.set(q[1],q[2],q[3],q[0]).normalize();
     else wand.rotation.set(-.11,.22,stage.closest('.right') ? .22 : -.22);
     place(preview.update(performance.now(),d.id,d.data?.session,opticalEnabled,d.idle?null:d.data?.optical));
     setColor(d.color);
     setInput(d.data);
     render()
   },
   dispose(){
     resize.disconnect();disposeWand();scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.map?.dispose();obj.material?.dispose()});
     renderer.dispose();renderer.forceContextLoss()
   }
 }
}
