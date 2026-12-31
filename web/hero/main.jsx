import React,{useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {useReducedMotion} from './kit/reduced-motion'
import * as T from '../../ui/three.module.js'
import {createWand} from '../../ui/wand.js'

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
   const local=new T.Group()
   scene.add(local)
   const {wand,globe}=createWand(local)
   globe.color.set(i?0xff5087:0x21e8ce)
   globe.emissive.set(i?0xe3266a:0x00c6aa)
   globe.emissiveIntensity=.38
   const side=i?1:-1
   wand.position.set(side*1.46,i?-.25:.26,i?-.48:.4)
   return wand
  })
  const rim=new T.DirectionalLight(0xffffff,1.8)
  rim.position.set(-2,-2,-3);scene.add(rim)
  let target=0,yaw=0,down=null,start=0,frame=0,dirty=true,seen=true
  const draw=()=>{
   frame=0
   if(!seen||document.hidden)return
   const angle=still?0:performance.now()*.00082
   yaw+=(target-yaw)*(still?1:.18)
   hands.forEach((wand,i)=>{
    const side=i?1:-1
    wand.rotation.set(.16+Math.sin(angle)*.045,yaw-side*.24+Math.sin(angle)*.16,-.47+side*.08,'ZXY')
   })
   renderer.render(scene,camera)
   if(dirty){el.closest('figure').classList.add('loaded');dirty=false}
   if(!still || Math.abs(target-yaw)>.001)frame=requestAnimationFrame(draw)
  }
  function kick(){if(!frame)frame=requestAnimationFrame(draw)}
  const resize=new ResizeObserver(()=>{
   const w=el.clientWidth,h=el.clientHeight
   if(!w||!h)return
   camera.aspect=w/h;camera.position.z=13/Math.min(1,w/h*1.02);camera.updateProjectionMatrix()
   renderer.setSize(w,h);kick()
  });resize.observe(el)
  const visible=new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;kick()});visible.observe(el)
  canvas.onpointerdown=e=>{down=e.clientX;start=target;canvas.setPointerCapture(e.pointerId)}
  canvas.onlostpointercapture=()=>{down=null}
  canvas.onpointermove=e=>{if(down!==null){target=start+(e.clientX-down)*.018;kick()}}
  el.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){
    e.preventDefault();target=e.key==='Home'?0:target+(e.key==='ArrowLeft'?-1:1)*.42;kick()
  }}
  document.addEventListener('visibilitychange',kick)
  return ()=>{cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',kick);resize.disconnect();visible.disconnect();canvas.remove();scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});renderer.dispose()}
 },[still])
 return <div className="viewer" ref={host} tabIndex="0" role="group" aria-label="Turn the two Move controllers with a drag or the arrow keys. Home resets the view."/>
}
createRoot(document.getElementById('pair')).render(<Pair/>)

