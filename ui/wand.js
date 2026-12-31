import {PreviewPose} from './preview-pose.js?v=2';
import * as T from './three.module.js';

export function createWand(scene){
 const wand=new T.Group(); scene.add(wand);
 const material=(color,roughness=.5,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const grip=material(0x22262e,.65),collar=material(0x12151c,.4),seam=material(0x454a56,.45),key=material(0x343946,.33);
 function part(geo,mat,x=0,y=0,z=0){
   const obj=new T.Mesh(geo,mat); obj.position.set(x,y,z); wand.add(obj);return obj
 }
 function cyl(rt,rb,h,y,mat){return part(new T.CylinderGeometry(rt,rb,h,64),mat,0,y)}
 const profile=[[0,-2.63],[.38,-2.63],[.46,-2.57],[.48,-2.48],[.472,-2.21],[.438,-1.82],[.413,-1.36],[.41,-.78],[.438,-.34],[.49,.11],[.519,.57],[.514,1.15],[.5,1.37],[0,1.37]];
 part(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),72),grip);
 cyl(.522,.519,.045,1.26,seam);cyl(.51,.522,.18,1.37,collar);cyl(.45,.51,.09,1.505,key);
 cyl(.482,.476,.045,-2.4,collar);cyl(.436,.455,.065,-2.58,seam);
 for(let j=0;j<5;j++)cyl(.48-j*.003,.48-j*.003,.011,-2.34+j*.043,collar);
 const globe=material(0xffffff,.43,0);globe.emissiveIntensity=.48;
 part(new T.SphereGeometry(.715,64,40),globe,0,2.10,0);
 const caps={};
 function cap(name,x,y,z,r,symbol,color){
   const base=part(new T.CylinderGeometry(r*1.15,r*1.2,.067,32),collar,x,y,z);
   base.rotation.x=Math.PI/2;
   const face=part(new T.CylinderGeometry(r,r,.086,32),key.clone(),x,y,z+.043);
   face.rotation.x=Math.PI/2;caps[name]=face;
   const can=document.createElement('canvas');can.width=can.height=128;
   const ctx=can.getContext('2d');ctx.fillStyle=color;ctx.font='bold '+(symbol.length>1?47:84)+'px Segoe UI Symbol';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(symbol,64,62);
   const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;
   part(new T.PlaneGeometry(r*2,r*2),new T.MeshBasicMaterial({map:tex,transparent:true}),x,y,z+.089);
 }
 cap('triangle',.216,.98,.46,.112,'△','#76ffcf');cap('square',-.216,.98,.46,.112,'□','#f99aca');
 cap('circle',.25,.40,.43,.113,'○','#ff8675');cap('cross',-.25,.40,.43,.113,'×','#78baff');
 cap('move',0,.69,.512,.169,'∿','#eeeef4');cap('ps',0,-.01,.48,.116,'PS','#dfdeeb');
 const trigger=part(new T.SphereGeometry(1,24,20),key.clone(),0,.71,-.5);trigger.scale.set(.23,.38,.18);caps.t=trigger;
 for(const x of [-1,1]){
   const k=part(new T.BoxGeometry(.071,.245,.13),key.clone(),x*.51,1.01,0);caps[x==1?'start':'select']=k;
 }
 part(new T.BoxGeometry(.14,.027,.028),new T.MeshBasicMaterial({color:0xff6754}),0,-.42,.432);
 scene.add(new T.HemisphereLight(0xddefff,0x606579,1.55));
 for(const [x,y,z,col,i] of [[4,6,5,0xffffff,2.6],[-4,1,-3,0x9bc5ff,4.5],[3,-2,-2,0x83fadc,2]]){
   const l=new T.DirectionalLight(col,i);l.position.set(x,y,z);scene.add(l)
 }
 return {wand,globe,caps,trigger};
}

export function model(stage){
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.1,100);
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
 stage.append(renderer.domElement);
 camera.position.set(0,0,13);
 const {wand,globe,caps,trigger}=createWand(scene);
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
    offset.set(0,2.1*size,0).applyQuaternion(wand.quaternion);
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
     globe.color.set(d.color==="#000000"?0x838e9b:d.color);globe.emissive.set(d.color);
     for(const [k,obj] of Object.entries(caps))obj.material.emissive.set(d.data?.buttons[k]?0x35bf91:0);
     trigger.scale.z=.18-.11*(d.data?.trigger||0)/255;
     render()
   },
   dispose(){
     resize.disconnect();scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.map?.dispose();obj.material?.dispose()});
     renderer.dispose();renderer.forceContextLoss()
   }
 }
}

