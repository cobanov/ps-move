import {model} from './wand.js?v=9';
import {makeCamera,updatePosition} from './eye.js?v=11';
const $=id=>document.getElementById(id);
const rig=$('rig');
const palette=['#3bd5ee','#5d83ff','#bb96ff','#ff659a','#ff7e57','#dded69','#000000'];
const axes=['#ff948e','#6ce8b3','#8fb6ff'];
const sensors=[['accel','Accelerometer','g',1.5],['gyro','Gyroscope','rad/s',3],['mag','Magnetometer','raw',512]];
const shapes={
 square:['#f5a3cd','M5 5h14v14H5z'],circle:['#ff968e','M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18'],
 cross:['#92beff','M5 5l14 14M5 19 19 5'],triangle:['#6ce8b3','M12 3 2 20h20z']
};
let feedback='',feedbackUntil=0;
let socket,stopped=false,latest=null,swapped=false;
try{swapped=localStorage.getItem('move-studio-swap')==='1'}catch{}
function put(el,str){if(el.textContent!==str)el.textContent=str}
function makeChart(container,[key,name,unit,base]){
 const box=document.createElement('div');box.className='graph';
 box.innerHTML='<div class="sensor">'+name+'<span class="unit"></span></div><div class="plot"><canvas></canvas></div><div class="values"><span></span><span></span><span></span></div>';
 container.append(box);
 const canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d');
 canvas.setAttribute('aria-label',name+' history, last five seconds');
 const label=box.querySelector('.unit'),numbers=Array.from(box.querySelectorAll('.values span'));
 const history=[];
 let width=0,height=0;
 function plot(){
   ctx.clearRect(0,0,width,height);
   if(!history.length||!width||!height)return;
   const t=history.at(-1)[0];
   let scale=base;
   for(const [,x,y,z] of history)scale=Math.max(scale,Math.abs(x),Math.abs(y),Math.abs(z));
   ctx.lineWidth=1.55;ctx.lineJoin='round';ctx.lineCap='round';
   for(let k=0;k<3;k++){
     ctx.strokeStyle=axes[k];ctx.fillStyle=axes[k];ctx.beginPath();
     let prev=-Infinity,x=0,y=0;
     for(const entry of history){
       x=width-3-(t-entry[0])*(width-3)/5;
       y=height*(.5-.44*entry[k+1]/scale);
       if(entry[0]-prev>.18)ctx.moveTo(x,y);else ctx.lineTo(x,y);
       prev=entry[0];
     }
     ctx.stroke();ctx.beginPath();ctx.arc(x,y,2.3,0,Math.PI*2);ctx.fill()
   }
 }
 new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    const ratio=Math.min(2,devicePixelRatio);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);plot()
 }).observe(canvas);
 return {
   clear(){history.length=0;plot()},
   update(d){
     const v=d?.data?.[key],raw=key==='mag'||(d&&!d.calibrated);
     put(label,key==='mag'&&d&&d.model!=='ZCM1'?'Unavailable':raw?'raw':unit);
     numbers.forEach((n,i)=>{
       put(n,v?v[i].toFixed(raw?0:2):'—');
       n.classList.toggle('missing',!v);
       n.setAttribute('aria-label','XYZ'[i]+' '+n.textContent)
     });
     if(!v){if(history.length)this.clear();return}
     const t=d.data.timestamp;
     if(t===history.at(-1)?.[0])return;
     if(history.length&&(t<history.at(-1)[0]||t-history.at(-1)[0]>.55))history.length=0;
     history.push([t,...v]);
     while(history.length&&history[0][0]<t-5)history.shift();
     plot()
   }
 }
}
function makeSide(side){
 const el=$('side').content.firstElementChild.cloneNode(true);
 el.className=side.toLowerCase();
 el.setAttribute('aria-label',side+' controller and motion');
 rig.append(el);
 const find=s=>el.querySelector(s);
 find('.hand').textContent=side[0];
 find('.motion-head h2').textContent=side+' motion';
 const stage=find('.stage'),preview=find('.preview');
 let view,id,device,prev='',lastFrame;
 try{view=model(stage)}catch(err){preview.textContent='WebGL unavailable';console.warn(err)}
 function send(action,value){
   if(device&&socket?.readyState===1)socket.send(JSON.stringify({id,action,value,request:1}));
 }
 const colors=palette.map((color,index)=>{
   const b=document.createElement('button');b.style.background=color;
   b.title=['Cyan','Blue','Violet','Pink','Coral','Lime','Off'][index];
   b.setAttribute('aria-label',side+' sphere '+b.title.toLowerCase());
   if(index===palette.length-1){b.textContent='Off';b.className='off'}
   b.onclick=()=>send('color',color);find('.colors').append(b);return b
 });
 const picker=find('input'),pulse=find('.pulse'),center=find('.center'),full=find('.full-pose');
 picker.onchange=()=>send('color',picker.value);picker.onblur=()=>{if(device)picker.value=device.color};
 full.onclick=()=>send('center','pose');
 full.setAttribute('aria-label',side+' controller · Full recenter');
 center.setAttribute('aria-label',side+' controller · Recenter heading');
 pulse.onclick=()=>send('pulse');center.onclick=e=>send('center',e.shiftKey?'pose':'heading');
 const cal=find('.cal-state'),hint=find('.shortcut');
 let centerCount=null,flash=0;
 const buttons={};
 for(const k of ['square','triangle','circle','cross','move','t','select','ps','start']){
   const key=document.createElement('div');key.className='key';
   if(shapes[k]){
     const [color,path]=shapes[k];
     key.innerHTML='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" style="color:'+color+'"><path d="'+path+'"/></svg>';
   }
   key.append(k==='ps'||k==='t'?k.toUpperCase():k[0].toUpperCase()+k.slice(1));
   find('.keys').append(key);buttons[k]=key;
 }
 const q=['W','X','Y','Z'].map(axis=>{
   const item=document.createElement('span');item.innerHTML='<b>'+axis+'</b><span></span>';find('.quat').append(item);
   return item.lastElementChild
 });
 const graphs=sensors.map(s=>makeChart(find('.graphs'),s));
 const cells={};
 for(const n of ['.model','.link span','.link use','.rate','.battery span','.motion-status','.inputstate','.trig','.track','.track div','.picker','code','.result'])cells[n]=find(n);
 function update(slot,d){
   const data=d?.data,live=!!data,usb=d?.link==='USB';
   const locked=!!(latest?.camera?.enabled&&live);
   const meta=[locked,slot,d?.idle,data?.optical?.timestamp,d?.link,d?.model,d?.color,d?.pulse,d?.output,d?.calibrated,live,!!data?.quat].join('|');
   if(meta===prev&&lastFrame===data?.timestamp)return;
   const changed=id!==slot; if(changed){for(const g of graphs)g.clear()}
   id=slot;device=d;lastFrame=data?.timestamp;
   if(meta!==prev){
     prev=meta;el.classList.toggle('active',live);
     put(find('h1'),'Move '+String(slot+1).padStart(2,'0'));
     el.dataset.slot=slot;
     put(cells['.model'],d?.model||'');
     cells['.link use'].setAttribute('href',usb?'#usbIcon':'#btIcon');
     put(cells['.link span'],!d?'Offline':usb?'USB':live?(d.idle?'LED off · live':'Bluetooth'):'Waiting');
     const hint=live&&d.idle?'Sphere off. Bluetooth and motion data are still live. Lift the wand or press a button to relight.':'';
     if(cells['.link span'].title!==hint)cells['.link span'].title=hint;
     put(cells['.motion-status'],!d?'Offline':usb?'Bluetooth required':live?'5 s':'No reports');
     if(view)put(preview,!d?'Offline':usb?'USB preview':live?'':'Waiting');
     put(cells['.inputstate'],live?'Live':usb?'Output only':!d?'Offline':'Waiting');
     for(const b of [...colors,picker])b.disabled=!d||locked;
     pulse.disabled=!d;
     el.classList.toggle('locked',locked);
     put(find('.feedback h2'),locked?'Tracking LED':'Sphere');
     center.disabled=full.disabled=!data?.quat;
     if(changed||!d||document.activeElement!==picker)picker.value=d?.color||'#000000';
     cells['.picker'].style.setProperty('--chip',d?.color||'#252d37');
     put(cells.code,d?d.color.toUpperCase():'—');
     colors.forEach((b,i)=>b.setAttribute('aria-pressed',String(palette[i]===d?.color)));
     pulse.classList.toggle('on',!!d?.pulse);
     put(cells['.result'],d?.output==='Write failed'?'Output write failed':'');
     pulse.title=d?.output||'Controller offline';
   }
   const tr=data?.tracking;
   if(tr){
     const status=d.idle?'Idle':!tr.ready?'Rest on table':tr.still?'Steady':'Tracking';
     put(cal,status);
     cal.classList.toggle('ready',tr.ready);
     cal.title='Gyro bias (°/s)  '+tr.biasDps.map(x=>x.toFixed(2)).join('  ')+
        (tr.ready?' • Gravity correction on':' • Set down for two seconds to calibrate');
     if(!changed&&centerCount!==null&&tr.centers!==centerCount){
       clearTimeout(flash);put(hint,tr.mode==='pose'?'Pose reset':'Heading reset');
       hint.classList.add('confirmed');
       flash=setTimeout(()=>{hint.classList.remove('confirmed');put(hint,'Start + Select · 0.7 s')},1650);
     }
     centerCount=tr.centers;
   }else{
     put(cal,'');centerCount=null;
   }
   hint.hidden=!data?.quat;
   put(cells['.rate'],(d?.hz?Math.round(d.hz):'—')+' Hz');
   put(cells['.battery span'],data?.batteryText||'—');
   q.forEach((n,i)=>put(n,data?.quat?data.quat[i].toFixed(3):'—'));
   for(const [key,button] of Object.entries(buttons))button.classList.toggle('on',!!data?.buttons[key]);
   put(cells['.trig'],(data?.trigger??'—')+' / 255');
   if(data)cells['.track'].setAttribute('aria-valuenow',data.trigger);
   else cells['.track'].removeAttribute('aria-valuenow');
   cells['.track div'].style.width=((data?.trigger||0)*100/255)+'%';
   updatePosition(el,data,locked);
   view?.draw(d||{color:'#000000',data:null},locked);
   for(const g of graphs)g.update(d)
 }
 return {update}
}
const left=makeSide('Left'),right=makeSide('Right');
const cameraControl=makeCamera((action,value,id)=>{
 if(socket?.readyState===1)socket.send(JSON.stringify({action,value,id,request:1}))
});
$('idleDelay').onchange=e=>{
 if(socket?.readyState===1)socket.send(JSON.stringify({action:'idleDelay',value:Number(e.target.value),request:1}))
};
function display(state){
 $('idleDelay').disabled=!state?.ready;
 if(state?.idleDelay!=null&&document.activeElement!==$('idleDelay'))$('idleDelay').value=String(state.idleDelay);

 const devices=new Map((state?.devices||[]).map(d=>[d.id,d]));
 cameraControl.update(state,devices);
 const l=swapped?1:0,r=1-l;
 left.update(l,devices.get(l));right.update(r,devices.get(r));
 $('swap').setAttribute('aria-pressed',String(swapped));
 if(state){
   put($('server'),state.ready?'Bridge online':state.error?'Bridge error':'Starting');
   $('server').classList.toggle('online',!!state.ready);
 }
 const issue=state?.error||(feedbackUntil>performance.now()&&feedback)||(!state?.camera?.enabled&&state?.camera?.error)||''; $('warning').hidden=!issue;put($('warning'),issue);
 put($('osc').lastElementChild,state?'OSC 127.0.0.1:'+state.osc:'OSC offline');
 put($('count'),state?state.sent.toLocaleString('en-US')+' OSC BUNDLES':'');
}
$('swap').onclick=()=>{
 swapped=!swapped;
 try{localStorage.setItem('move-studio-swap',swapped?'1':'0')}catch{}
 display(latest)
};
let queued=false;
function connect(){
 socket=new WebSocket('ws://'+location.host+'/ws');
 socket.onopen=()=>put($('server'),'Starting');
 socket.onmessage=e=>{
   const incoming=JSON.parse(e.data);
   if(incoming.type==='ack'){
     feedback=incoming.error||'';feedbackUntil=performance.now()+4800;
     display(latest);
     if(feedback)setTimeout(()=>display(latest),4900);
     return;
   }
   latest=incoming;
   if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;display(latest)})}
 };
 socket.onclose=()=>{
   latest=null;display(null);
   put($('server'),stopped?'Stopped':'Reconnecting');$('server').classList.remove('online');
   if(!stopped)setTimeout(connect,1500)
 }
}
$('quit').onclick=async()=>{
 stopped=true;
 try{
  const r=await fetch('/shutdown',{method:'POST'});
  if(!r.ok)throw Error('shutdown');
  socket.close();$('quit').disabled=true
 }catch{
  stopped=false;
  $('warning').hidden=false;put($('warning'),'Bridge could not be stopped. Try again.');
 }
};
display(null);connect();



