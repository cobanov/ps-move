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
function grad(x,y,u,v,...a){const g=c.createLinearGradient(x,y,u,v);a.forEach((t,i)=>g.addColorStop(i/(a.length-1),t));return g}
export function glow(x,y,r,color){
 const a=c.createRadialGradient(x,y,0,x,y,r);a.addColorStop(0,color);a.addColorStop(1,'transparent');dot(x,y,r,a)
}
export function label(s,x,y,col='#fff',size=25){
 c.save();c.fillStyle=col;c.textAlign='center';c.font='bold '+size+'px "Segoe UI"';c.shadowColor='#081023';c.shadowBlur=9;c.fillText(s,x,y);c.restore()
}
export function ambient(t){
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
