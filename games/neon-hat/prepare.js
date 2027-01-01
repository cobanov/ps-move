// All positions use the same relative projection as the game, including in PS Eye mode.
function label(element,value){
 if(element.textContent!==value)element.textContent=value
}
export class HoldTimer {
 reset(){this.start=null;this.last=null}
 tick(now,aligned){
   if(!aligned||this.last===null||now-this.last>250)this.reset();
   if(!aligned)return 0;
   if(this.start===null)this.start=now;
   this.last=now;
   return now-this.start
 }
 constructor(){this.reset()}
}
export class Preparation {
 constructor(){
   this.el=document.getElementById('prepare');
   this.targets=[0,1].map(id=>{
     const b=document.createElement('button');
     b.className='anchor';b.type='button';
     b.style.setProperty('--tone',id?'#ff5aa4':'#53faff');
     b.innerHTML='<strong></strong><span class="dial"><i></i></span><span class="action"></span>';
     b.onclick=()=>this.mark(this.players.find(h=>h.id===id),performance.now());
     this.el.querySelector('.anchors').appendChild(b);
     return b
   });
   this.title=this.el.querySelector('h2');
   this.note=this.el.querySelector('.tip');
   this.bar=this.el.querySelector('.settle i');
   this.confirmed=new Map();this.timer=new HoldTimer()
 }
 begin(players,source){
   this.source=source;this.players=players;this.confirmed.clear();this.timer.reset();
   this.el.classList.toggle('pair',players.length===2);
   for(const el of this.targets)el.hidden=true;
   for(const h of players){
     h.center(source);
     const el=this.targets[h.id];
     el.hidden=false;el.style.order=h.side;
     el.querySelector('strong').textContent=(players.length===2?(h.side<0?'SOL':'SAĞ')+'   /   ':'')+'MOVE 0'+(h.id+1);
   }
 }
 mark(h,now){
   if(!h?.online(now,this.source))return;
   h.center(this.source);
   this.confirmed.set(h.id,h.data.session);this.timer.reset()
 }
 update(now){
   let available=true,all=true,aligned=true;
   for(const h of this.players){
     const el=this.targets[h.id],live=h.online(now,this.source);
     if(!live||h.data?.session!==this.confirmed.get(h.id))this.confirmed.delete(h.id);
     const marked=this.confirmed.has(h.id);
     const [dx,dy]=h.xy.map(v=>v-.5);
     const dist=Math.hypot(dx,dy);
     const inside=marked&&dist<.115;
     const scale=Math.min(68/Math.max(dist,.001),43/.115);
     el.querySelector('i').style.transform='translate('+dx*scale+'%, '+dy*scale+'%)';
     el.disabled=!live;
     el.classList.toggle('fixed',inside);
     label(el.querySelector('.action'),!live?(this.source==='eye'&&h.data?'Küreyi göster':'PS’ye bas'):
       !marked?'MOVE ile ayarla':inside?'✓  Hazır':'Halkaya dön');
     available&&=live;all&&=marked;aligned&&=inside
   }
   const held=this.timer.tick(now,aligned&&!document.hidden);
   this.bar.style.width=Math.min(100,held/2600*100)+'%';
   const pair=this.players.length===2;
   label(this.title,!available?'Bağlantı bekleniyor':!all?(pair?'Kollarını hizala':'Merkezini ayarla'):
      !aligned?'Merkeze dön':held<600?'Sabit tut':'Başlıyoruz · '+Math.max(1,Math.ceil((2600-held)/1000)));
   label(this.note,!available?'Canlı veri geldiğinde devam edebilirsin.':all?
      'Merkezde kal. Yeniden ayarlamak için MOVE’a bas.':
      pair?'Ellerini omuz genişliğinde tut. Her kolu kendi halkasına yönelt ve o koldaki MOVE’a bas.':
      'Rahat bir duruş al. Halkaya nişan al ve koldaki MOVE’a bas.');
   return held>=2600
 }
}
