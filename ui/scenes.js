const pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos;
let c,W;
export function viewport(ctx,width){c=ctx;W=width}
export function dot(x,y,r,color,h=r){c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fillStyle=color;c.fill()}
export function ring(x,y,r,color,size=2,h=r){c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.strokeStyle=color;c.lineWidth=size;c.stroke()}
export function line(color,size,...pts){
 c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);
 c.strokeStyle=color;c.lineWidth=size;c.lineCap='round';c.lineJoin='round';c.stroke()
}
export function poly(color,...pts){c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=color;c.fill()}
function rect(x,y,w,h,col,r=0){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function fill(d,col){c.fillStyle=col;c.fill(new Path2D(d))}
function stroke(d,col,width){c.strokeStyle=col;c.lineWidth=width;c.stroke(new Path2D(d))}
function grad(x,y,u,v,...a){const g=c.createLinearGradient(x,y,u,v);a.forEach((t,i)=>g.addColorStop(i/(a.length-1),t));return g}
export function glow(x,y,r,color){
 const a=c.createRadialGradient(x,y,0,x,y,r);a.addColorStop(0,color);a.addColorStop(1,'transparent');dot(x,y,r,a)
}
export function label(s,x,y,col='#fff',size=25){
 c.save();c.fillStyle=col;c.textAlign='center';c.font='bold '+size+'px "Segoe UI"';c.shadowColor='#081023';c.shadowBlur=9;c.fillText(s,x,y);c.restore()
}
export function ambient(mode,t){
 if(mode==='slice'){
   for(let i=0;i<22;i++){
    const side=i%2?-1:1,z=(i%11+t*1.23)%11;
    const f=1/(.27+z*.56);
    if(f<.17)continue;
    const x=W*.5+side*f*405,y=479+176*f,r=f*12;
    c.save();c.globalAlpha=Math.min(1,(f-.16)*5);c.translate(x,y);c.scale(f*side,f);
    const col=side<0?'#34f8ff':'#ff337c';
    poly('#0a0e2c',[0,0],[16,0],[110,-355],[76,-370]);
    c.shadowBlur=19;c.shadowColor=col;
    line(col,7,[0,0],[76,-370]);line('#fff',2,[0,0],[76,-370]);c.restore()
   }
   return
 }
 const water=mode==='fish';
 for(let i=0;i<55;i++){
   const x=(W*(i*.77217%1)+t*(water?6:26)+25*sin(i+t*.6))%W;
   const y=water?358+(i*127%360)+sin(i*76+t)*15:((i*112.43+t*(27+10*cos(i)))%990);
   c.save();c.translate(x,y);c.rotate(i+t*.9);
   if(water){const r=1+.75*sin(i*47+t*1.3);glow(0,0,7*r,'#cdfb9a80');dot(0,0,r,'#ffffbd')}
   else{c.scale(1,cos(i+t*2));fill('M-9 0Q0 -7 9 0Q0 8 -9 0','#ffad37db')}
   c.restore()
 }
 if(water)for(let j=0;j<21;j++){
   const a=(j*43.5%1.23)/1.23;
   const x=(j%2?W*(1-.25*a):W*.22*a),y=690+235*((j*7%21)/21)+16*sin(j*172.31)+7*sin(t*.7+j);
   c.save();c.translate(x,y);c.scale(.34+.76*a,.21+.33*a);c.rotate(j*75);
   dot(2,7,42,'#0418259c');c.beginPath();c.arc(0,0,42,.34,6.06);c.lineTo(0,0);
   c.fillStyle=grad(0,-42,0,40,'#307674','#104744','#092b32');c.fill();c.strokeStyle='#4ba09788';c.lineWidth=1;c.stroke();
   if(j%4===0){glow(0,0,50,'#ffa48380');for(let k=0;k<8;k++){c.rotate(.785);dot(11,0,13,'#ffccc2cc',6)}dot(0,0,6,'#ffbd69')}
   c.restore()
 }
}
export function koi(x,y,t,s,dir,kind){
 c.save();c.translate(x,y);c.scale(s*dir,s);c.rotate(.12*sin(t*2));
 const swing=10*sin(t*5),v=7*cos(t*5);
 dot(0,17,84,'#0219267a',22);glow(0,1,112,kind?'#ffdf6050':'#ff824640');
 c.save();c.translate(-51,swing*.52);c.rotate(-.32*sin(t*5));
 const fin=grad(0,0,-65,1,'#ff7324','#ffd487','#fff7cfaa');
 fill('M8 0 Q-25 -26 -71 -31 Q-49 -21 -38 -1 Q-45 19 -62 29 Q-18 23 8 0',fin);
 for(let j=-3;j<4;j++)line('#ff9d5266',.9,[0,0],[-44-Math.abs(j)*5,j*8]);c.restore();
 for(let sign of [-1,1]){
   c.save();c.scale(1,sign);c.translate(30,11);
   c.rotate(sin(t*4)*.16);
   fill('M0 0 Q-29 5 -45 35 Q-7 37 7 9Z',grad(0,0,0,36,'#ff7435','#fff6ceae'));c.restore()
 }
 const body=new Path2D('M-66 '+swing+' C-30 '+(-8+v)+' -7 -34 41 -26 Q89 -14 80 5 Q72 28 24 27 C-7 26 -35 '+(6+v)+' -66 '+swing+' Z');
 c.fillStyle=grad(1,-28,0,28,'#ffe9bf','#fffbd9','#ffbe6c','#ae4729');c.fill(body);
 c.save();c.clip(body);
 const paint=kind?'#ffad05':'#ed4720';
 for(let [a,b,r] of [[-50,2,24],[-9,-8,18],[2,-17,17],[30,18,18],[56,-13,15],[67,-8,15]])dot(a,b,r,paint);
 if(!kind){dot(-24,9,8,'#493442');dot(13,-11,7,'#442b34');dot(32,0,6,'#492633')}
 for(let a=-51;a<41;a+=9)for(let b=-21;b<25;b+=8){
   c.beginPath();c.arc(a+((b+21)%16)*.47,b,5,2,4.4);c.strokeStyle='#fffad379';c.lineWidth=.83;c.stroke()
 }
 stroke('M-43 0 Q10 -24 51 -14','#ffffe7ae',4);c.restore();
 for(let sign of [-1,1]){
   dot(59,15*sign,5,'#f9d484');dot(60,15*sign,3.6,'#2c2132');dot(61,14*sign,1.25,'#fff');
   stroke('M73 '+(sign*7)+'q14 1 19 '+(10*sign),'#ffe4bc',1.2)
 }
 c.restore()
}
export function floatAt(x,y,t,bite){
 y+=sin(t*(bite?25:4))*(bite?8:3);
 for(let i=0;i<3;i++){const f=(i/3+t*.57)%1;ring(x,y,13+f*83,'rgba(190,248,255,'+(.8-f*.8)+')',2.1-f,4+23*f)}
 c.save();c.translate(x,y);c.rotate(sin(t*4)*.12);line('#662930',5,[0,2],[0,-70]);line('#ffd781',3,[0,-52],[0,-73]);
 glow(0,-69,35,bite?'#ff563f':'#ffcc61');dot(0,-70,5,'#fffbd8');
 dot(0,-18,12,grad(-12,0,12,0,'#8d482c','#fffcc6','#ffc09b'),21);
 fill('M-12 -19Q-11 -40 0 -41Q11 -40 12 -19Z',grad(-12,0,12,0,'#a92310','#ff8744','#f13e16'));
 c.restore();if(bite)label('!',x,y-94,'#fff29b',46)
}
export function rod(x,y,ready){
 const a=W*(ready?.96:.78),b=1050,u=W*(ready?.84:.69)*.68+x*.32,v=y-155;
 stroke('M'+u+' '+v+' Q'+(u*.62+x*.38)+' '+(v-48)+' '+x+' '+y,'#d9f4ffbe',1.7);
 const at=f=>[a+(u-a)*f,b+(v-b)*f-61*sin(f*pi)];
 for(let i=0;i<14;i++){
   line('#271621',29-i*1.82,at(i/14),at((i+1)/14));
   line('#c37937',19-i*1.26,at((i+.1)/14),at((i+1)/14));
   line('#ffd277',8-i*.53,at((i+.1)/14),at((i+.18)/14))
 }
}
export function target(x,y,r){
 c.save();c.translate(x,y);c.scale(r/125,r/125);
 dot(-21,190,178,'#2c100f6e',24);
 for(let i of [-1,1]){
  line('#321625',18,[i*42,29],[i*85,188]);line('#99552e',9,[i*43,23],[i*88,188]);
  line('#f2b95c',2,[i*43,23],[i*88,188])
 }
 dot(0,6,139,'#381a24');
 for(let i=0;i<6;i++)ring(0,0,137-2*i,i%2?'#743722':'#da8d49',3);
 for(let j=0;j<86;j++){
  c.rotate(tau/86);line('#ffde8a99',2,[0,-127],[4,-137])
 }
 for(const [i,col] of ['#fff2c9','#212338','#0981a2','#db2930','#ffc22b'].entries()){
  const q=125-i*25;dot(0,0,q,col);ring(0,0,q,'#30081980',1.3);ring(0,0,q-12.5,'#40171988',1)
 }
 dot(0,0,5,'#6e2119');dot(0,0,125,grad(-82,-111,46,128,'#ffde9477','#ffffff00','#73102544'));
 c.restore()
}
export function arrow(x,y,s,angle){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
 line('#281c1c',6,[-127,0],[0,0]);line('#d9ac67',2,[-126,-1],[-8,-1]);
 for(let i of [-1,1]){
  poly(i<0?'#fef8e7':'#728094',[0,0],[-22,8*i],[-17,0]);
  poly(i<0?'#fe593a':'#a7181a',[-127,0],[-138,14*i],[-105,14*i],[-87,0]);
  for(let j=0;j<6;j++)line('#ffdda455',1,[-117+j*5,1*i],[-134+j*5,13*i])
 }
 c.restore()
}
export function bow(x,pull){
 c.save();c.translate(x,893);
 for(let i of [-1,1]){
  c.save();c.scale(i,1);
  const limb='M0 0 Q110 -143 208 -62 Q262 -18 295 -61';
  stroke(limb,'#281b24',24);stroke(limb,'#894623',17);stroke(limb,'#f9bf5a',6);
  stroke('M36 -37 Q82 -74 107 -73','#30222c',16);
  for(let j=0;j<6;j++)line('#ecaf58',4,[40+j*9,-28-j*6],[32+j*9,-44-j*6]);
  line('#fff4d5',2.5,[0,75+pull*95],[295,-61]);dot(295,-61,10,'#ffc66b');c.restore()
 }
 line('#291524',35,[-35,0],[35,0]);arrow(0,-166+pull*74,2.72,-pi/2);
 c.restore()
}
export const neon=['#32f6ff','#ff388a'];
export function cube(x,y,r,id,angle,t,lit=false,half=0){
 const col=neon[id],dark=id?'#490d41':'#032761';
 c.save();c.translate(x,y);c.scale(r,r);c.rotate(.055*sin(t*3));
 if(half){
  c.beginPath();c.rect(-2,half<0?-2:0,4,2);c.clip()
 }
 glow(0,0,2.12,col+(lit?'a0':'4a'));
 const side=id?-.26:.26;
 c.save();c.scale(id?-1:1,1);
 poly(grad(0,-1,0,1,col,dark,col),[1,-1],[1.26,-1.21],[1.26,.72],[1,1]);
 poly(grad(-1,-1,1,-1,dark,col),[-1,-1],[-.74,-1.21],[1.26,-1.21],[1,-1]);
 for(let i=1;i<4;i++)line('#080927',.029,[1+.06*i,-.92-.06*i],[1+.06*i,.9-.06*i]);
 c.restore();
 rect(-1,-1,2,2,col,.14);rect(-.96,-.96,1.92,1.92,grad(-1,-1,.68,1,dark,id?'#e31c61':'#007abc',dark),.12);
 rect(-.84,-.84,1.68,1.68,'#080d30b8',.12);
 for(let j=0;j<4;j++){
   c.rotate(pi*.5);
   line(lit?'#fff':col,.056,[-.89,-.6],[-.89,-.79],[-.79,-.89],[-.46,-.89]);
   for(let k=0;k<5;k++)line(col,.019,[-.22+k*.1,-.89],[-.18+k*.1,-.94])
 }
 c.rotate(angle);c.shadowColor=col;c.shadowBlur=lit?19:8;
 fill('M-.55 -.19H.04V-.54L.61 0 .04 .54V.19H-.55Z','#fff');
 c.restore()
}
export function blade(h,t,ready=false){
 const {x,y}=h.pos,col=neon[h.id],sign=h.side,trace=h.trace;
 const tail=trace[0]||h.pos;
 const sway=ready?0:Math.max(-.45,Math.min(.45,(tail.x-x)/280));
 const angle=ready?h.angle:sign*.32+sway;
 c.save();c.globalCompositeOperation='lighter';
 if(trace.length>1){
  for(let j=1;j<trace.length;j++){
   const a=trace[j-1],b=trace[j],f=j/trace.length;
   c.globalAlpha=f*.31;line(col,38*f,[a.x,a.y],[b.x,b.y]);
   c.globalAlpha=f*.97;line(col,9*f,[a.x,a.y],[b.x,b.y]);
   c.globalAlpha=f*.16;poly(col,[a.x,a.y],[b.x,b.y],[x+sin(angle)*145,y+cos(angle)*145])
  }
 }
 c.globalAlpha=ready?h.opacity:1;c.translate(x,y);c.rotate(-angle);
 const len=ready?268:181;
 c.shadowColor=col;c.shadowBlur=31;
 for(const [size,color] of [[52,col+'22'],[30,col+'55'],[19,col],[10,'#fff']])line(color,size,[0,-7],[0,len]);
 c.globalCompositeOperation='source-over';c.shadowBlur=0;
 rect(-16,len-2,32,120,grad(-16,0,16,0,'#17162b','#606d83','#fff','#42475c','#111126'),7);
 rect(-19,len,38,9,col,4);
 for(let i=0;i<8;i++)rect(-17,len+30+9*i,34,6,'#111624',2);
 rect(-16,len+105,32,4,col);dot(1,len+19,6,col);c.restore()
}

