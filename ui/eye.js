const $=id=>document.getElementById(id);
function put(node,value){if(node.textContent!==value)node.textContent=value}
export function updatePosition(el,sample,active){
 const obs=active&&sample?.optical;
 el.classList.toggle('found',!!obs);
 const state=el.querySelector('.posState');
 put(state,obs?(sample.quat?'6DoF':'3D')+' · m':active?'Not visible':sample?'Camera off':'Bluetooth required');
 const row=el.querySelector('.coords');
 const tip=obs?'Sphere centre · '+obs.diameter.toFixed(1)+' px · score '+Math.round(obs.quality*100)+'%':'X right · Y up · Z away from camera';
 if(row.title!==tip)row.title=tip;
 row.querySelectorAll('b').forEach((n,i)=>put(n,obs?obs.position[i].toFixed(2):'—'));
}
export function makeCamera(send){
 const panel=$('eyePanel'),toggle=$('eyeToggle'),feed=$('feed'),ctx=feed.getContext('2d');
 const select=$('refSlot'),exp=$('exposure'),note=$('eyeNote');
 let enabled=false,token=0,hasVideo=false,chosen=null,wasLive=false;
 const observe=new ResizeObserver(()=>{
   const body=panel.querySelector('.eyeBody');
   panel.classList.toggle('stack',body.clientWidth/Math.max(1,body.clientHeight)<1.62);
 });
 observe.observe(panel.querySelector('.eyeBody'));
 const cameraSwitch=()=>send('eye',!enabled);
 toggle.onclick=cameraSwitch;$('eyeClose').onclick=()=>send('eye',false);
 select.onchange=()=>{chosen=Number(select.value)};
 exp.oninput=()=>{put($('expValue'),exp.value);send('exposure',Number(exp.value))};
 $('resetScale').onclick=()=>send('resetScale');
 $('calibrate').onclick=()=>{
   const d=$('distance');
   if(d.reportValidity()&&d.valueAsNumber>0)send('calibrate',d.valueAsNumber/100,Number(select.value));
 };
 function clear(){ctx.clearRect(0,0,640,480);hasVideo=false}
 async function preview(key){
   if(!enabled||key!==token)return;
   const start=performance.now();
   try{
     const response=await fetch('/eye.jpg',{headers:{'X-Move-Preview':'1'},cache:'no-store',signal:AbortSignal.timeout(1500)});
     if(!enabled||key!==token)return;
     if(response.status===200){
       const bitmap=await createImageBitmap(await response.blob());
       if(enabled&&key===token){ctx.drawImage(bitmap,0,0);hasVideo=true}
       bitmap.close();
     }else clear()
   }catch{if(key===token)clear()}
   if(enabled&&key===token)setTimeout(()=>preview(key),Math.max(8,51-(performance.now()-start)));
 }
 function update(state,devices){
    const cam=state?.camera;
    toggle.disabled=!cam;
    const on=!!cam?.enabled;
    if(on!==enabled){
      enabled=on;token++;clear();
      toggle.setAttribute('aria-pressed',String(on));
      toggle.title=on?'Stop optical tracking and release the camera':'Start local PS Eye tracking';
      put(toggle.querySelector('span'),on?'Eye on':'PS Eye');
      put($('mode'),on?'PS MOVE  /  OPTICAL + IMU':'PS MOVE  /  CAMERA-FREE');
      if(on)preview(token);
    }
    panel.classList.toggle('offline',!on);
    const ready=on&&!!cam.running;
    put($('eyeRate'),!on?'Offline':ready?Math.round(cam.hz)+' fps':'Starting…');
    $('videoNote').hidden=ready&&hasVideo;
    put($('videoMessage'),!on?'Camera not connected':cam.error||'Starting camera…');
    $('eyeClose').disabled=!on;
    exp.disabled=!ready;
    $('distance').disabled=!ready;
    select.disabled=!ready;
    if(!on)wasLive=false;
    if(!on)panel.classList.remove('acquired');
    if(cam&&document.activeElement!==exp)exp.value=cam.exposure;
    put($('expValue'),String(exp.value));
    if(!cam){
      $('calibrate').disabled=$('resetScale').disabled=true;
      put(note,'Waiting for bridge');
      return;
    }
    const active=[...devices.values()].filter(d=>d.data);
    for(const opt of select.options)opt.disabled=!devices.get(Number(opt.value))?.data;
    if(chosen===null || !devices.get(chosen)?.data){
      chosen=(active.find(d=>d.data.optical)||active[0])?.id??null;
      if(chosen!==null)select.value=String(chosen);
    }
    const ball=devices.get(Number(select.value))?.data?.optical;
    $('calibrate').disabled=!ready||!ball;
    $('resetScale').disabled=!ready||(!cam.calibrated&&!cam.error);
    put($('scaleLabel'),cam.calibrated?'Calibrated'+(cam.referenceSlot==null?'':' · 0'+(cam.referenceSlot+1)):'Known distance');
    const ref=String(cam.reference||'');
    if(panel.dataset.reference!==ref){
      if(ref&&document.activeElement!==$('distance'))$('distance').value=Math.round(Number(ref)*100);
      panel.dataset.reference=ref;
    }
    const source=cam.referenceSlot==null?'':'Move 0'+(cam.referenceSlot+1)+' · ';
    const title=source+'Reference in cm · '+cam.focal+' px focal length';
    if($('scaleLabel').title!==title)$('scaleLabel').title=title;
    if(!on){
      put(note,'Select PS Eye to start');
      note.classList.remove('error');
      return;
    }
    const n=active.filter(d=>d.data.optical).length;
    put(note,cam.error||(!active.length?'Press PS to connect':devices.get(Number(select.value))?.idle?'Lift to light sphere':!ball?'Show the lit sphere':cam.calibrated?'Live depth · '+Math.round(ball?.position[2]*100||0)+' cm':'Centre the sphere at the distance you entered.'));
    note.classList.toggle('error',!!cam.error);
    if(!wasLive&&n>0)panel.classList.add('acquired');
    if(wasLive&&!n)panel.classList.remove('acquired');
    wasLive=!!n
 }
 return {update}
}
