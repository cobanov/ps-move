import React,{useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {useReducedMotion} from './kit/reduced-motion'
import * as T from '../../ui/three.module.js'
import {createWand} from '../../ui/zcm1.js'

function Pair(){
 const host=useRef(null),still=useReducedMotion()
 useEffect(()=>{
  const el=host.current
  let renderer
  try{ renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'}) }catch{ return }
  const camera=new T.PerspectiveCamera(32,1,.1,60),scene=new T.Scene()
  camera.position.z=13
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7))
  renderer.setClearColor(0x000000,0)
  const canvas=renderer.domElement
  el.append(canvas)
  const hands=[0,1].map(i=>{
   const {wand,setColor}=createWand(scene)
   setColor(i?0xff377c:0x09f3d8)
   const side=i?1:-1
   wand.position.set(side*1.46,i?-.25:.26,i?-.48:.4)
   return wand
  })
  let target=0,yaw=0,pitch=.16,tilt=.16,drag=null,frame=0,dirty=true,seen=true
  const limit=x=>Math.max(-Math.PI/2,Math.min(Math.PI/2,x))
  const draw=()=>{
   frame=0
   if(!seen||document.hidden)return
   const angle=still?0:performance.now()*.00082
   yaw+=(target-yaw)*(still?1:.18)
   pitch+=(tilt-pitch)*(still?1:.18)
   hands.forEach((wand,i)=>{
    const side=i?1:-1
    wand.rotation.set(pitch+Math.sin(angle)*.045,yaw-side*.34+Math.sin(angle)*.16,-.47+side*.08,'ZXY')
   })
   renderer.render(scene,camera)
   if(dirty){el.closest('figure').classList.add('loaded');dirty=false}
   if(!still || Math.abs(target-yaw)+Math.abs(tilt-pitch)>.001)frame=requestAnimationFrame(draw)
  }
  function kick(){if(!frame)frame=requestAnimationFrame(draw)}
  const resize=new ResizeObserver(()=>{
   const w=el.clientWidth,h=el.clientHeight
   if(!w||!h)return
   camera.aspect=w/h;camera.position.z=13/Math.min(1,w/h*1.02);camera.updateProjectionMatrix()
   renderer.setSize(w,h);kick()
  });resize.observe(el)
  const visible=new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;kick()});visible.observe(el)
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return
    drag={x:e.clientX,y:e.clientY,yaw:target,tilt}
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onlostpointercapture=()=>{drag=null}
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return
    target=drag.yaw+(e.clientX-drag.x)*.018
    tilt=limit(drag.tilt+(e.clientY-drag.y)*.012)
    kick()
  }
  el.onkeydown=e=>{
    switch(e.key){
      case 'Home':target=0;tilt=.16;break
      case 'ArrowLeft':target-=.42;break
      case 'ArrowRight':target+=.42;break
      case 'ArrowUp':tilt=limit(tilt-.32);break
      case 'ArrowDown':tilt=limit(tilt+.32);break
      default:return
    }
    e.preventDefault();kick()
  }
  document.addEventListener('visibilitychange',kick)
  return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',kick);resize.disconnect();visible.disconnect();canvas.remove();scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});renderer.dispose()}
 },[still])
 return <div className="viewer" ref={host} tabIndex="0" role="group" aria-label="Turn the two Move controllers with a drag or the arrow keys. Home resets the view."/>
}
createRoot(document.getElementById('pair')).render(<Pair/>)
