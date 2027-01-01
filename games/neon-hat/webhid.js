import {MoveInput} from './move-input.js';

const filter={vendorId:0x054c,productId:0x03d5};
export function connectBrowser(emit){
  const add=document.getElementById('connectMove'),remove=document.getElementById('releaseMove');
  const note=document.getElementById('connectionNote'),slots=[null,null];
  let next=0,pending=false,generation=0;
  const explain=msg=>{note.textContent=msg};
  const count=()=>slots.filter(Boolean).length;
  function report(){emit({ready:true,devices:slots.filter(Boolean).map(s=>({id:s.id,data:s.data,hz:s.hz,link:'HID',model:'ZCM1',source:'webhid',calibrated:false,idle:false}))})}
  function sync(){
    const n=count();
    add.disabled=pending||n===2||!navigator.hid;
    add.textContent=n===2?'İki kol bağlı':n?'İkinci kolu bağla':'Kol bağla';
    remove.hidden=!n;
    report();
  }
  function release(s){
    if(!s||slots[s.id]!==s)return;
    slots[s.id]=null;s.device.removeEventListener('inputreport',s.listener);
    s.device.close().catch(()=>{});
    sync();
  }
  async function attach(device,version){
    if(slots.some(s=>s?.device===device))return false;
    const id=slots.indexOf(null);
    if(id===-1||device.vendorId!==filter.vendorId||device.productId!==filter.productId)return false;
    if(!device.collections.some(c=>c.usagePage===1&&c.usage===5))return false;
    await device.open();
    if(version!==generation){await device.close();return false}
    const input=new MoveInput(++next*100000);
    const s={id,device,hz:0,data:null,since:performance.now(),frames:0};
    s.listener=e=>{
      if(slots[id]!==s)return;
      const now=performance.now(),data=input.read(e.reportId,e.data,now);
      if(!data)return;
      const before=!!s.data?.quat;
      s.data={...data,timestamp:now/1000};s.seen=now;s.frames++;
      if(now-s.since>=500){
        s.hz=1000*s.frames/(now-s.since);s.frames=0;s.since=now;
      }
      if(before!==!!data.quat)explain(data.quat?'Kol hazır. MOVE ile başla.':'Kolu bir saniye sabit tut.');
      report();
    };
    slots[id]=s;device.addEventListener('inputreport',s.listener);
    explain('Kolu bir saniye sabit tut.');sync();return true;
  }
  if(!navigator.hid){
    explain('WebHID için masaüstü Chrome veya Edge kullan.');sync();return;
  }
  add.onclick=async()=>{
    const version=generation;
    pending=true;sync();
    try{
      const devices=await navigator.hid.requestDevice({filters:[filter]});
      let attached=false;
      for(const device of devices)attached=(await attach(device,version))||attached;
      if(!attached)explain(devices.length?'Başka bir ZCM1 oyun kumandası seç.':'Seçim iptal edildi. Eşleşmiş kolun PS tuşuna basıp tekrar dene.');
    }catch(e){
      explain(e.name==='SecurityError'?'WebHID izni engellendi.':'Kol açılamadı. Kolu kullanan diğer uygulamayı kapatıp tekrar dene.');
    }finally{pending=false;sync()}
  };
  function closeAll(){
    generation++;slots.slice().forEach(release);
    explain('Bağlantı kapatıldı.');
  }
  remove.onclick=closeAll;
  window.addEventListener('pagehide',closeAll);
  navigator.hid.addEventListener('disconnect',e=>{
    const s=slots.find(item=>item?.device===e.device);
    if(s){release(s);explain('Kol ayrıldı. PS tuşuyla uyandırıp tekrar bağla.')}
  });
  setInterval(()=>{
    const now=performance.now();
    for(const s of slots){
      if(!s)continue;
      if(now-(s.seen??s.since)>3500){
        release(s);explain('Veri alınamadı. USB’yi çıkar, Bluetooth ile bağlan ve tekrar seç.');
      }else if(s.data&&now-s.seen>250){s.data=null;s.hz=0;sync()}
    }
  },300);
  sync();
}
