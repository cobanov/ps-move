import {studio} from './stage.js'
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

  renderer.setClearColor(0x000000,0)
  const canvas=renderer.domElement
  el.append(canvas)
  const models=[0,1].map(i=>{
   const model=createWand(scene)
   const {wand,setColor}=model
   setColor(i?0xff377c:0x09f3d8)
   const side=i?1:-1
   wand.position.set(side*1.28,i?-.028:.14,i?-.26:.36)
   return model
  })
  const hands=models.map(m=>m.wand)
  const stage=studio(scene,renderer,hands)
  const figure=el.closest('figure')
  const expand=figure.querySelector('.expand')
  const zoom=figure.querySelector('input[type="range"]')
  expand.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await figure.requestFullscreen()
    }catch{figure.classList.toggle('enlarged');fullscreen()}
  }
  zoom.oninput=()=>{camera.zoom=Number(zoom.value);camera.updateProjectionMatrix();kick()}
  const fullscreen=()=>{
    const active=!!document.fullscreenElement||figure.classList.contains('enlarged')
    expand.setAttribute('aria-label',active?'Close inspector':'Inspect in full screen')
    if(!active){zoom.value='1';zoom.oninput()}
  }
  document.addEventListener('fullscreenchange',fullscreen)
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
    wand.rotation.set(pitch+Math.sin(angle)*.045,yaw-side*.34+Math.sin(angle)*.16,-.285+side*.08,'ZXY')
   })
   stage.draw(camera)
   if(dirty){el.closest('figure').classList.add('loaded');dirty=false}
   if(!still || Math.abs(target-yaw)+Math.abs(tilt-pitch)>.001)frame=requestAnimationFrame(draw)
  }
  function kick(){if(!frame)frame=requestAnimationFrame(draw)}
  const resize=new ResizeObserver(()=>{
   const w=el.clientWidth,h=el.clientHeight
   if(!w||!h)return
   camera.aspect=w/h;camera.position.set(0,1.48,11.83/Math.min(1,w/h*1.02))
   camera.lookAt(0,-.19,0)
   camera.updateProjectionMatrix()
   const dpr=Math.min(Math.max(devicePixelRatio,1.65),2.5,Math.sqrt(4200000/(w*h)))
   renderer.setPixelRatio(dpr)
   stage.resize(w*dpr,h*dpr)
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
      case 'Home':target=0;tilt=.16;zoom.value='1';zoom.oninput();break
      case 'ArrowLeft':target-=.42;break
      case 'ArrowRight':target+=.42;break
      case 'ArrowUp':tilt=limit(tilt-.32);break
      case 'ArrowDown':tilt=limit(tilt+.32);break
      default:return
    }
    e.preventDefault();kick()
  }
  document.addEventListener('visibilitychange',kick)
  return ()=>{document.removeEventListener('fullscreenchange',fullscreen);stage.dispose();models.forEach(m=>m.dispose());cancelAnimationFrame(frame);document.removeEventListener('visibilitychange',kick);resize.disconnect();visible.disconnect();canvas.remove();scene.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});renderer.dispose()}
 },[still])
 return <div className="viewer" ref={host} tabIndex="0" role="group" aria-label="Turn the two Move controllers with a drag or the arrow keys. Home resets the view."/>
}
createRoot(document.getElementById('pair')).render(<Pair/>)
