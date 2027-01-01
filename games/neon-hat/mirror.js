// The PS Eye bridge provides an already mirrored view with the tracking rings.
export function makeMirror(enable){
 const box=document.getElementById('mirror'),canvas=box.querySelector('canvas');
 const ctx=canvas.getContext('2d',{alpha:false}),toggle=box.querySelector('.peek');
 const on=box.querySelector('.eyeOn'),message=box.querySelector('span');
 let fetching=false,collapsed=false,live=false,serial=0,job,request;
 function clear(){
   canvas.hidden=true;
   ctx.clearRect(0,0,canvas.width,canvas.height)
 }
 function stop(){
   live=false;serial++;clearTimeout(job);request?.abort();clear()
 }
 async function draw(key){
   if(key!==serial||!live)return;
   const start=performance.now();
   const controller=new AbortController();
   request=controller;
   const timeout=setTimeout(()=>controller.abort(),750);
   try{
     const r=await fetch('/eye.jpg',{headers:{'X-Move-Preview':'1'},cache:'no-store',signal:controller.signal});
     if(!r.ok)throw Error('frame');
     const bmp=await createImageBitmap(await r.blob());
     try{
       if(key===serial&&live){
         ctx.drawImage(bmp,0,0,canvas.width,canvas.height);canvas.hidden=false
       }
     }finally{bmp.close()}
   }catch{
     if(key===serial){clear();message.textContent='Görüntü bekleniyor'}
   }finally{
     clearTimeout(timeout);
     if(key===serial&&live)job=setTimeout(()=>draw(key),Math.max(8,58-(performance.now()-start)))
   }
 }
 function update(preparing,cam){
   const active=preparing&&!document.hidden;
   box.hidden=!active;
   const show=active&&!collapsed&&!!cam?.enabled;
   if(live&&!show)stop();
   if(!active)return;
   on.hidden=!!cam?.enabled||!cam;
   on.disabled=fetching;
   if(!show||canvas.hidden){
     const msg=!cam?'Bağlantı bekleniyor':!cam.enabled?'PS Eye kapalı':cam.error?'Kamera kullanılamıyor':cam.running?'Görüntü bekleniyor':'Kamera açılıyor…';
     if(message.textContent!==msg)message.textContent=msg
   }
   if(show&&!live){live=true;draw(++serial)}
 }
 toggle.onclick=()=>{
   collapsed=!collapsed;
   if(collapsed)stop();
   box.classList.toggle('collapsed',collapsed);
   toggle.textContent=collapsed?'PS Eye  ＋':'−';
   toggle.title=collapsed?'Önizlemeyi göster':'Önizlemeyi gizle';
   toggle.setAttribute('aria-label',toggle.title);
   toggle.setAttribute('aria-expanded',String(!collapsed))
 };
 on.onclick=()=>{fetching=true;enable();setTimeout(()=>{fetching=false},1100)};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.addEventListener('pagehide',stop);
 return update
}
