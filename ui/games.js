import * as art from './scenes.js?v=27';
import {LobbyBlade} from './lobby.js?v=26';
import {makeBackdrop} from './light.js?v=27';
import {clamp,edge} from './gameplay.js?v=27';
import {Hand,cuts} from './blades.js?v=27';
const $=id=>document.getElementById(id),canvas=$('play'),c=canvas.getContext('2d'),bg=makeBackdrop($('scene'));
import {Preparation} from './prepare.js?v=24';
import {makeMirror} from './mirror.js?v=24';
const browser=!!$('connectMove');
const mirror=browser?()=>{}:makeMirror(()=>send('eye',true));
const prep=new Preparation();
const hands=[new Hand(0),new Hand(1)];
const lobby=hands.map(h=>new LobbyBlade(h.id));
let phase='ready',slot=0,source='imu',flipped=false,saber=null,selected=false,socket,latest;
let W=1400,t=0,elapsed=0,score=0,record=0,combo=0,game,fx=[],popup=[];
let notice='',until=0,lost=0,stamp=performance.now(),hud=0;
const dual=()=>saber==='both';
const active=()=>dual()?hands:[hands[slot]];
const pointsKey=()=>'move-arcade2-slice'+(dual()?'-duo':'-solo');
function write(id,msg){const el=$(id);if(el.textContent!==msg)el.textContent=msg}
function tell(s){notice=s;until=performance.now()+2200}
function resize(){
 const r=canvas.getBoundingClientRect();W=1000*r.width/r.height;
 const d=Math.min(devicePixelRatio,2,2400/r.width,1720/r.height);
 canvas.width=Math.round(r.width*d);canvas.height=Math.round(r.height*d);
 c.setTransform(canvas.width/W,0,0,canvas.height/1000,0,0);
 art.viewport(c,W);bg.resize(canvas.width,canvas.height);hands.forEach(h=>h.reset())
}
function reset(){
 score=combo=elapsed=lost=0;fx=[];popup=[];
 game={next:.32,count:0,
       directions:[0,0],boxes:Array.from({length:10},()=>({active:false})),hits:[0,0]};
 hands.forEach(h=>h.reset());
 record=0;try{record=Number(localStorage.getItem(pointsKey()))||0}catch{}
}
function setup(){
 phase='ready';
 if(saber===null&&hands.every(h=>h.data?.quat))saber='both';
 $('slot').value=dual()?'both':String(slot);
 $('flip').hidden=!dual();
 for(const h of hands)h.side=(h.id===0?-1:1)*(flipped?-1:1);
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
 const title='Neon Hat';
 const desc='Halka belirdiğinde küpü okun yönünde kes. İki kılıçla oynarken küple aynı renkteki kılıcı kullan.';
 write('level',dual()?'IŞIN KILICI   /   ÇİFT':'IŞIN KILICI   /   TEK');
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
  if(browser&&phase==='prep'&&active().some(h=>!h.data)){setup();return}
  if(phase==='ready'){
    if(!selected&&!hands[slot].data&&hands[1-slot].data){
      slot=1-slot;if(!dual())$('slot').value=String(slot)
    }
    if(saber===null&&s.ready){
      if(hands.every(h=>h.data?.quat)){saber='both';setup()}
    }
  }
  if(document.hidden)return;
  let go=false;
  for(const h of active()){
   const p=before[h.id];if(!p)continue;
   if(edge(h.data,p,'start')&&!h.data.buttons?.select)go=true;
   else if(edge(h.data,p,'move')){
    if(phase==='play'){
      h.center(source);
      tell('Move 0'+(h.id+1)+' merkezlendi')
    }else if(phase==='prep')prep.mark(h,now);
    else go=true
   }
  }
  if(go){if(phase==='play')pause();else start()}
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
 else {slot=Number(e.target.value);saber='solo'}
 setup()
};
$('source').onchange=e=>{
 source=e.target.value;
 if(source==='eye'&&!latest?.camera?.enabled)send('eye',true);
 for(const h of hands){h.home=null;h.last=0}
 setup()
};
$('flip').onclick=()=>{flipped=!flipped;setup()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tell('Tam ekran açılamadı')}};
$('start').onclick=start;
$('pause').onclick=()=>phase==='play'?pause():start();
$('restart').onclick=()=>setup();
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();prep.timer.reset()}});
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
 if(ok&&phase==='ready')msg=dual()?'İki kılıcı da dene. MOVE ile hazırlan.':'Kılıcını dene. MOVE ile hazırlan.';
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
  for(const h of who)h.step(dt,W,elapsed,dual())
 }
 if(phase==='prep'){
   t+=dt;bg.draw(t);c.clearRect(0,0,W,1000);art.ambient(t);
   if(prep.update(now)){
     for(const h of who)h.reset();
     phase='play';panel()
   }
 }else if(phase!=='play'||playing){
   if(phase!=='pause')t+=dt;
   bg.draw(t);c.clearRect(0,0,W,1000);art.ambient(t);
   const msg=slicing(playing,now,dt);
   if(playing){
    effects(dt);write('prompt',msg);
    if(elapsed>=60){phase='end';panel()}
   }
 }
 if(now-hud>.061*1000){hud=now;updateHUD(now,who,missing)}
 requestAnimationFrame(tick)
}
setup();$('start').disabled=true;connection();requestAnimationFrame(tick);
