import * as art from './scenes.js?v=26';
import {LobbyBlade} from './lobby.js?v=26';
import {makeBackdrop} from './light.js?v=24';
import {clamp,bowPoints,edge} from './gameplay.js?v=24';
import {Hand,cuts} from './blades.js?v=24';
const $=id=>document.getElementById(id),canvas=$('play'),c=canvas.getContext('2d'),bg=makeBackdrop($('scene'));
import {Preparation} from './prepare.js?v=24';
import {makeMirror} from './mirror.js?v=24';
const browser=!!$('connectMove');
const mirror=browser?()=>{}:makeMirror(()=>send('eye',true));
const prep=new Preparation();
const titles={
 fish:['01   /   BALIKÇILIK','Ay Gölü','Koi balığını takip et. Yakınına nişan alıp tetiğe bas. Şamandıra sıçrayınca kolu yukarı kaldır.'],
 bow:['02   /   OKÇULUK','Kızıl Vadi','Tetiği sıkarak yayı ger. Güç halkası dolunca hedefin merkezine nişan al ve bırak.'],
 slice:['03   /   IŞIN KILICI','Neon Hat','Halka belirdiğinde küpü okun yönünde kes. İki kılıçla oynarken küple aynı renkteki kılıcı kullan.']
};
const modes=Object.keys(titles),hands=[new Hand(0),new Hand(1)];
const lobby=hands.map(h=>new LobbyBlade(h.id));
let mode='fish',phase='ready',slot=0,source='imu',flipped=false,saber=null,selected=false,socket,latest;
let W=1400,t=0,elapsed=0,score=0,record=0,combo=0,round=0,game,fx=[],popup=[];
let notice='',until=0,lost=0,stamp=performance.now(),hud=0;
const dual=()=>mode==='slice'&&saber==='both';
const active=()=>dual()?hands:[hands[slot]];
const pointsKey=()=>'move-arcade2-'+mode+(dual()?'-duo':'-solo');
function write(id,msg){const el=$(id);if(el.textContent!==msg)el.textContent=msg}
function tell(s){notice=s;until=performance.now()+2200}
function resize(){
 const r=canvas.getBoundingClientRect();W=1000*r.width/r.height;
 const d=Math.min(devicePixelRatio,2,2400/r.width,1720/r.height);
 canvas.width=Math.round(r.width*d);canvas.height=Math.round(r.height*d);
 c.setTransform(canvas.width/W,0,0,canvas.height/1000,0,0);
 art.viewport(c,W);bg.resize(mode,canvas.width,canvas.height);hands.forEach(h=>h.reset())
}
function reset(){
 score=combo=elapsed=lost=round=0;fx=[];popup=[];
 game={cast:null,cool:0,pull:0,drawing:false,shot:null,arrows:[],next:.32,count:0,
       directions:[0,0],boxes:Array.from({length:10},()=>({active:false})),hits:[0,0]};
 hands.forEach(h=>h.reset());
 record=0;try{record=Number(localStorage.getItem(pointsKey()))||0}catch{}
}
function setup(m){
 mode=m;phase='ready';
 const url='#'+m;if(location.hash!==url)history.replaceState(null,'',url);document.body.dataset.game=mode;
 const multi=mode==='slice';
 if(!multi)for(const b of lobby)b.reset(b.side);
 if(multi&&saber===null&&hands.every(h=>h.data?.quat))saber='both';
 $('slot').options[0].hidden=!multi;
 $('slot').options[0].disabled=!multi;
 $('slot').value=dual()?'both':String(slot);
 $('flip').hidden=!dual();
 for(const h of hands)h.side=(h.id===0?-1:1)*(flipped?-1:1);
 document.querySelectorAll('nav button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===m)));
 reset();resize();panel();
}
function panel(){
 const playing=phase==='play';
 const preparing=phase==='prep';
 $('prepare').hidden=!preparing;mirror(preparing,latest?.camera);
 document.body.classList.toggle('preparing',preparing);
 $('splash').hidden=playing||preparing;$('prompt').hidden=$('hud').hidden=!playing;
 document.body.classList.toggle('playing',playing);
 $('pause').disabled=!playing&&phase!=='pause';write('pause',phase==='pause'?'▶':'Ⅱ');
 const [level,title,desc]=titles[mode];
 write('level',level+(dual()?'   /   ÇİFT':''));
 write('title',phase==='end'?score+' puan':phase==='pause'?'Mola':title);
 const summary=dual()?'Turkuaz '+game.hits[0]+' isabet  ·  Pembe '+game.hits[1]+' isabet':game.hits[slot]+' isabet';
 write('desc',phase==='end'?summary+'. Yeni bir turda rekorunu geliştirebilirsin.':desc);
 write('record','REKOR  '+record);
 write('cta',phase==='end'?'Yeni tur':phase==='pause'?'Devam et':'Hazırlığa geç');
}
function start(){
 if(!active().every(h=>h.online(performance.now(),source)))return;
 if(phase==='prep'||phase==='play')return;
 for(const b of lobby)b.reset(b.side);
 if(phase==='pause'){
   for(const h of active())h.center(source);
   phase='play'
 }else{
   reset();phase='prep';prep.begin(active(),source);prep.update(performance.now())
 }
 lost=0;notice='';until=0;panel()
}
function pause(){if(phase==='play'){phase='pause';panel()}}
function send(action,value){
 if(socket?.readyState===1)socket.send(JSON.stringify({id:slot,action,value,request:1}))
}
function receiveState(s){
  if(s.type==='ack'){if(!s.ok)tell(s.error);return}
  latest=s;
  const now=performance.now();
  const before=hands.map(h=>h.receive(s.devices.find(d=>d.id===h.id),now,source));
  if(browser&&phase==='prep'&&active().some(h=>!h.data)){setup(mode);return}
  if(phase==='ready'){
    if(!selected&&!hands[slot].data&&hands[1-slot].data){
      slot=1-slot;if(!dual())$('slot').value=String(slot)
    }
    if(mode==='slice'&&saber===null&&s.ready){
      if(hands.every(h=>h.data?.quat)){saber='both';setup(mode)}
    }
  }
  if(document.hidden)return;
  let go=false,menu=false;
  for(const h of active()){
   const p=before[h.id];if(!p)continue;
   if(edge(h.data,p,'select'))menu=true;
   else if(edge(h.data,p,'start'))go=true;
   else if(edge(h.data,p,'move')){
    if(phase==='play'){
      h.center(source);
      if(mode!=='slice'){game.drawing=false;game.pull=0;game.cast=null}
      tell('Move 0'+(h.id+1)+' merkezlendi')
    }else if(phase==='prep')prep.mark(h,now);
    else go=true
   }
  }
  if(menu){
    if(phase==='play')tell('Oyun değiştirmek için önce START ile duraklat');
    else if(!go)setup(modes[(modes.indexOf(mode)+1)%3]);
  }
  else if(go){if(phase==='play')pause();else start()}
}
function connection(){
 if(browser){
   import('./webhid.js').then(({connectBrowser})=>connectBrowser(receiveState));
   return
 }
 socket=new WebSocket('ws://'+location.host+'/ws');
 socket.onmessage=e=>receiveState(JSON.parse(e.data));
 socket.onclose=()=>{
  latest=null;pause();
  hands.forEach(h=>{h.data=null;h.last=0;h.reset()});setTimeout(connection,1300)
 }
}
$('slot').onchange=e=>{
 selected=true;
 if(e.target.value==='both')saber='both';
 else {slot=Number(e.target.value);if(mode==='slice')saber='solo'}
 setup(mode)
};
$('source').onchange=e=>{
 source=e.target.value;
 if(source==='eye'&&!latest?.camera?.enabled)send('eye',true);
 for(const h of hands){h.home=null;h.last=0}
 setup(mode)
};
$('flip').onclick=()=>{flipped=!flipped;setup(mode)};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tell('Tam ekran açılamadı')}};
$('start').onclick=start;
$('pause').onclick=()=>phase==='play'?pause():start();
$('restart').onclick=()=>setup(mode);
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();prep.timer.reset()}});
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>setup(b.dataset.id);
window.addEventListener('hashchange',()=>setup(initialMode()));
let pending;new ResizeObserver(()=>{clearTimeout(pending);pending=setTimeout(resize,75)}).observe(canvas);
function award(value,x,y,id,col='#ffec90'){
 if(value){
   score+=value;combo++;game.hits[id]++;
   if(score>record){record=score;try{localStorage.setItem(pointsKey(),String(record))}catch{}}
   for(let i=0;i<26;i++){
    const a=Math.random()*Math.PI*2,v=112+Math.random()*436;
    fx.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-115,col,life:.54})
   }
 }else combo=0;
 popup.push({x,y:clamp(y-40,235,774),txt:value?'+'+value:'Kaçtı',age:0,col:value?col:'#ffd1cd'})
}
function effects(dt){
 for(const p of fx){
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=612*dt;p.life-=dt;
  c.globalAlpha=clamp(p.life*2,0,1);
  if(p.half)art.cube(p.x,p.y,p.r,p.id,p.angle,t,true,p.half);
  else art.line(p.col,3.5,[p.x,p.y],[p.x-p.vx*.035,p.y-p.vy*.035])
 }
 fx=fx.filter(p=>p.life>0);
 for(const p of popup){
  p.age+=dt;c.globalAlpha=clamp((1-p.age)*2,0,1);
  art.label(p.txt,p.x,p.y-p.age*106,p.col,37)
 }
 popup=popup.filter(p=>p.age<1);c.globalAlpha=1
}
function fishing(h,playing){
 const mobile=W<860;
 const fish=[0,1,2].map((i)=>{
   const a=elapsed*(.69+i*.124)+i*4.44;
   return {x:W*(.5+.31*Math.sin(a)),y:558+i*92+Math.sin(a*1.4+i)*37,dir:Math.cos(a)>0?1:-1}
 });
 if(!playing){
   const y=mobile?425:645;
   art.koi(W*(mobile?.67:.678)+Math.sin(t*.95)*45,y,t,Math.min(1.37,W/670),1,0);
   if(!mobile)art.koi(W*.82+Math.cos(t)*54,750,t+1,.85,-1,1);
   art.rod(W*.782,y-95,true);art.floatAt(W*.782,y-95,t,false);return ''
 }
 const p=h.pos;
 if(h.click&&!game.cast&&elapsed>=game.cool){
   if(p.y<(mobile?441:486))tell('Suyun yüzeyine nişan al');
   else {
    let index=-1,dist=Math.min(120,W*.17);
    fish.forEach((f,i)=>{const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<dist){index=i;dist=d}});
    game.cast={...p,index,rest:p.y,bite:elapsed+.97+Math.random()*1.45}
   }
 }
 const a=game.cast;
 let msg='Balığın yakınına nişan al  ·  T ile at';
 for(const [i,f] of fish.entries()){
   const old=game.returning;
   if(i===old?.index){
    const k=clamp((game.cool+.42-elapsed)/.82,0,1);
    f.x+=(old.x-37-f.x)*k;f.y+=(old.y+15-f.y)*k;
   }
   if(i===a?.index){
    const k=clamp(1+elapsed-a.bite,0,1);
    f.x+=(a.x-37-f.x)*k;f.y+=(a.y+15-f.y)*k;f.dir=1
   }
   art.koi(f.x,f.y,t+i,Math.min(.65+i*.14,W/750),f.dir,i===1)
 }
 if(a){
   const bite=elapsed>=a.bite;
   art.rod(a.x,a.y,false);art.floatAt(a.x,a.y,t,bite&&a.index>=0);
   msg=bite?'Şimdi yukarı çek!':'Şamandırayı izle…';
   if(!bite)a.rest=p.y;
   const up=bite&&a.rest-p.y>82;
   if((a.index<0&&bite)||elapsed>a.bite+1.25||up){
    award(a.index>=0&&up?(a.index===1?160:100):0,a.x,a.y,h.id);
    game.cast=null;game.cool=elapsed+.4;game.returning=a
   }
 }else art.rod(p.x,p.y,false);
 return msg
}
function archery(h,dt,playing){
 const r=Math.min(W*.124,115),x=W*(playing?.5+.248*Math.sin(round*2.42):W<860?.62:.71);
 const y=playing?483+138*Math.cos(round*4.31):W<860?325:528;
 art.target(x,y,playing?r:r*1.42);
 if(!playing){art.arrow(x+13,y-12,1.67,-2.34);return ''}
 for(const a of game.arrows)art.arrow(a.x,a.y,1.02,-2.08);
 if(h.click&&!game.shot){game.drawing=true;game.pull=0}
 if(game.drawing)game.pull=clamp(game.pull+dt*(.48+h.data.trigger/255*.93),0,1);
 if(h.release&&game.drawing){
   game.drawing=false;
   game.shot={t:0,x:h.pos.x,y:h.pos.y+(1-game.pull)**2*370,sx:W*.5};
   game.pull=0
 }
 if(game.shot){
   const a=game.shot;a.t+=dt*3.1;const f=Math.min(a.t,1);
   art.arrow(a.sx+(a.x-a.sx)*f,880+f*(a.y-880)-201*f*(1-f),2.6-f*1.6,-1.57+Math.atan2(a.x-a.sx,550));
   if(f>=1){
    const v=bowPoints(Math.hypot(a.x-x,a.y-y),r);award(v,a.x,a.y,h.id);
    if(v)game.arrows.push(a);
    game.shot=null;if(++game.count%3===0){round++;game.arrows=[]}
   }
 }
 art.bow(W*.5,game.pull);
 return game.drawing?(game.pull>=1?'Tam güç · Bırak':'Yayı ger   '+Math.round(game.pull*100)+'%'):'Tetiği sık, nişan al ve bırak'
}
function spawn(h,n,offset){
 const o=game.boxes.find(b=>!b.active);if(!o)return;
 const dirs=[0,Math.PI/2,Math.PI,-Math.PI/2];
 const angle=dirs[(game.directions[h.id]++ + h.id*2)%dirs.length];
 const x=dual()?h.side*(.15+.11*(n%3)/2):[-.23,.13,.24,-.12,0][n%5];
 Object.assign(o,{id:h.id,active:true,born:elapsed+offset,
   travel:Math.max(1.33,2.05-elapsed*.013),angle,x0:x,y0:[10,144,-89,93,-45][(n+h.id)%5]})
}
function slicing(playing,now,dt){
 if(!playing){
  const compact=W<860,cx=W*(compact?.52:.728),cy=compact?255:439,scale=Math.min(1,W/1360)*(compact?1.15:1);
  c.save();c.translate(cx,cy);c.scale(scale,scale);
  for(const b of lobby){
   if(phase==='ready')b.update(hands[b.id],source,now,dt,t);
   else b.reset(b.id===0?-1:1)
  }
  const open=Math.max(lobby[0].open,lobby[1].open);
  art.cube(127*lobby[0].side,-28-103*open+Math.sin(t*2)*9,91,0,0,t,true);
  art.cube(133*lobby[1].side,58-166*open+Math.cos(t*2)*9,91,1,Math.PI/2,t+1,true);
  for(const b of lobby){
   b.opacity=1-.82*(open-b.open);
   art.blade(b,t,true)
  }
  c.restore();return ''
 }
 if(elapsed>=game.next){
   const n=game.count++;
   spawn(dual()?hands[n%2]:hands[slot],n,0);
   if(dual()&&n%4===3)spawn(hands[1-n%2],n,.12);
   game.next=elapsed+Math.max(.68,1.42-elapsed*.013)
 }
 for(const o of game.boxes){
   if(!o.active||o.born>elapsed)continue;
   const age=(elapsed-o.born)/o.travel;
   const z=.19/(1.19-age*.92);
   const f=clamp(z*1.37,0,1.4);
   o.r=Math.min(97,W*.091)*f;
   o.x=W*(.5+o.x0*f);o.y=477+(o.y0+49)*f;
   if(age>1.08){o.active=false;award(0,o.x,o.y,o.id);continue}
   const open=age>.63,h=hands[o.id];
   if(open&&cuts(h,o)){
    o.active=false;
    award(55+Math.min(combo*5,95),o.x,o.y,o.id,art.neon[o.id]);
    for(const sign of [-1,1])fx.push({...o,half:sign,vx:sign*178,vy:sign*256-145,life:.34});
    h.trace.length=0;continue
   }
   c.globalAlpha=clamp(age*4,0,1);
   art.cube(o.x,o.y,o.r,o.id,o.angle,t,open);
   if(open)art.ring(o.x,o.y,o.r*(1.62+(.99-age)*.32),'#fff9',2.2);
   c.globalAlpha=1
 }
 for(const h of active())art.blade(h,t);
 return dual()?'Rengini eşleştir  ·  Ok yönünde kes':'Halka belirdiğinde ok yönünde kes'
}
function reticle(p){
 const {x,y}=p;
 art.ring(x,y,26,'#051021a8',6);art.ring(x,y,26,'#fff',2.5);
 art.dot(x,y,5,'#132235');art.dot(x,y,3,'#fff');
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])
   art.line('#fff',2,[x+Math.cos(a)*21,y+Math.sin(a)*21],[x+Math.cos(a)*32,y+Math.sin(a)*32]);
 if(mode==='bow'&&game.drawing){
   c.beginPath();c.arc(x,y,38,-Math.PI/2,Math.PI*(game.pull*2-.5));
   c.strokeStyle='#ffda53';c.lineWidth=6;c.stroke()
 }
}
function updateHUD(now,who,missing){
 const ok=!missing;
 if(phase==='prep')mirror(true,latest?.camera);
 for(const h of hands){
   const el=$('h'+h.id),d=h.device;
   el.classList.toggle('active',who.includes(h));
   el.classList.toggle('live',h.online(now,source));
   const text=!latest?'—':d?.idle?'LED off':h.data?(source==='eye'&&!h.data.optical?'Küre yok':Math.round(d.hz)+' Hz'):d?.link||'Kapalı';
   if(el.querySelector('span').textContent!==text)el.querySelector('span').textContent=text;
   el.querySelector('em').style.width=(h.data?.trigger||0)/255*65+'px'
 }
 let msg='Her iki kolu hazırla ve birinde MOVE’a bas';
 if(!latest)msg='Köprüye bağlanılıyor…';
 else if(missing){
   const n='Move 0'+(missing.id+1);
   msg=!missing.data?n+' için PS’ye bas':source==='eye'?
   !latest.camera?.enabled?'PS Eye kapalı · Yön modunu seç':n+' küresini kameraya göster':n+' yön verisi bekleniyor'
 }else if(!dual())msg='Hazırlığa geçmek için MOVE’a bas';
 if(ok&&phase==='ready'&&mode==='slice')msg=dual()?'İki kılıcı da dene. MOVE ile hazırlan.':'Kılıcını dene. MOVE ile hazırlan.';
 if(ok&&phase==='pause')msg='Nişan al, MOVE ile devam et';
 write('hint',msg);$('start').disabled=!ok;
 write('status',now<until?notice:!ok&&phase==='play'?msg:'');
 write('score',String(score).padStart(4,'0'));write('combo','×'+combo);
 const sec=Math.max(0,Math.ceil(60-elapsed));
 write('timer',sec===60?'01:00':'00:'+String(sec).padStart(2,'0'));
 $('timerBar').style.width=(100-elapsed/60*100)+'%'
}
function tick(now){
 const diff=(now-stamp)/1000,dt=clamp(diff,0,.055);stamp=now;
 if(diff>.45&&phase==='play')pause();
 const who=active(),missing=who.find(h=>!h.online(now,source));
 if(missing&&phase==='play'){
   for(const h of who)h.reset();
   lost+=dt;if(lost>.38)pause()
 }
 const playing=phase==='play'&&!missing;
 if(playing){
  lost=0;elapsed+=Math.min(.12,diff);
  for(const h of who)h.step(dt,W,elapsed,dual(),mode==='slice')
 }
 if(phase==='prep'){
   t+=dt;bg.draw(t);c.clearRect(0,0,W,1000);art.ambient(mode,t);
   if(prep.update(now)){
     for(const h of who)h.reset();
     phase='play';panel()
   }
 }else if(phase!=='play'||playing){
   if(phase!=='pause')t+=dt;
   bg.draw(t);c.clearRect(0,0,W,1000);art.ambient(mode,t);
   const msg=mode==='fish'?fishing(who[0],playing):mode==='bow'?archery(who[0],dt,playing):slicing(playing,now,dt);
   if(playing){
    effects(dt);if(mode!=='slice')reticle(who[0].pos);write('prompt',msg);
    if(elapsed>=60){phase='end';panel()}
   }
 }
 for(const h of hands)h.clear();
 if(now-hud>.061*1000){hud=now;updateHUD(now,who,missing)}
 requestAnimationFrame(tick)
}
function initialMode(){return location.hash==='#slice'?'slice':location.hash==='#bow'?'bow':'fish'}
setup(initialMode());$('start').disabled=true;connection();requestAnimationFrame(tick);

