import {MoveInput} from './move-input.js';
import {loadBrowserTracker} from './wasm-motion.js';
// Website entry bundled by website/arcade.mjs. Local Studio uses its existing bridge.
import {normalize,outputLength,writeZcm1} from '../../sdk/typescript/index.ts';

const filter={vendorId:0x054c,productId:0x03d5};
export function connectBrowser(emit){
  const add=document.getElementById('connectMove'),remove=document.getElementById('releaseMove');
  const note=document.getElementById('connectionNote'),slots=[null,null];
  let next=0,pending=false,generation=0;
  const explain=msg=>{note.textContent=msg};
  const count=()=>slots.filter(Boolean).length;
  const motion=document.getElementById('motionEngine');
  const requested=new URLSearchParams(location.search).get('motion')==='wasm';
  // Start compilation before the click. Never wait before requestDevice().
  let engine='WASM yükleniyor…';
  const tracker=requested ? loadBrowserTracker().catch(()=>null).then(factory=>{
    engine=factory?'WASM beta hazır':'WASM açılamadı · JS etkin';
    engineLabel();
    return factory;
  }) : null;
  function engineLabel(){
    if(!motion)return;
    motion.href=requested?'./':'?motion=wasm';
    const active=slots.filter(Boolean).map(s=>'0'+(s.id+1)+' '+(s.wasm?'WASM':'JS'));
    motion.textContent=requested?'Standart filtreye dön':'WASM beta dene';
    motion.hidden=count()>0;
    const status=document.getElementById('activeEngine');
    if(status)status.textContent=requested?(active.join(' · ')||engine):'';
  }
  function report(){
    const devices=slots.filter(Boolean).map(s=>normalize({
      id:s.id,data:s.data,hz:s.hz,link:'HID',model:'ZCM1',calibrated:false,idle:false
    },'webhid',s.output));
    emit({ready:true,devices});
  }
  function outputTools(){
    const tools=document.getElementById('moveFeedback');
    if(!tools)return;
    tools.replaceChildren();
    for(const s of slots){
      if(!s?.output)continue;
      const label='Move 0'+(s.id+1);
      const test=document.createElement('button');
      test.type='button';
      test.textContent=label+' · Işık ve titreşim';
      test.onclick=async()=>{
        if(!s.data||slots[s.id]!==s){explain('Önce kolu uyandır.');return}
        test.disabled=true;s.pulsing=true;
        try {
          await writeZcm1(s.device,s.id?[255,0,123]:[0,255,208],true);
          if(slots[s.id]===s)explain(label+' için çıkış komutu gönderildi.');
        }catch{if(slots[s.id]===s)explain(label+' çıkışı kullanılamıyor. Girişler çalışmaya devam edebilir.')}
        finally{test.disabled=false;s.pulsing=false}
      };
      tools.append(test);
    }
    tools.hidden=!tools.childElementCount;
  }
  function sync(){
    const n=count();
    add.disabled=pending||n===2||!navigator.hid;
    add.textContent=n===2?'İki kol bağlı':n?'İkinci kolu bağla':'Kol bağla';
    remove.hidden=!n;
    outputTools();engineLabel();
    report();
  }
  function release(s){
    if(!s||slots[s.id]!==s)return;
    slots[s.id]=null;s.device.removeEventListener('inputreport',s.listener);
    // Release a pending motor pulse even when the user disconnects during the test.
    if(s.pulsing)writeZcm1(s.device,[0,0,0]).catch(()=>{}).finally(()=>s.device.close().catch(()=>{}));
    else s.device.close().catch(()=>{});
    sync();
  }
  async function attach(device,version){
    if(slots.some(s=>s?.device===device))return false;
    const id=slots.indexOf(null);
    if(id===-1||device.vendorId!==filter.vendorId||device.productId!==filter.productId)return false;
    if(!device.collections.some(c=>c.usagePage===1&&c.usage===5))return false;
    const createTracker=await tracker;
    if(version!==generation)return false;
    await device.open();
    if(version!==generation){await device.close();return false}
    const input=new MoveInput(++next*100000,createTracker,()=>{
      s.wasm=false;engineLabel();
    });
    const s={id,device,wasm:!!createTracker,output:!!outputLength(device),hz:0,data:null,since:performance.now(),frames:0};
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
      explain(e.name==='SecurityError'?'WebHID izni engellendi.':'Kol meşgul olabilir. Studio içinden Neon Hat’ı aç veya Studio tepsisinden Çıkış’ı seçip burada tekrar bağlan.');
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
