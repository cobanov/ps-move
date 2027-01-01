// Build high resolution background plates once. Texture coordinates stay in screen space.
export function landscape(W,H){
 const plate=document.createElement('canvas');plate.width=W;plate.height=H;
 const g=plate.getContext('2d'),h=1000,w=h*W/H;g.scale(H/h,H/h);
 let seed=427;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function grad(a,b,...colors){const r=g.createLinearGradient(0,a,0,b);colors.forEach((c,i)=>r.addColorStop(i/(colors.length-1),c));return r}
 function rect(x,y,a,b,c){g.fillStyle=c;g.fillRect(x,y,a,b)}
 function dot(x,y,r,c,k=r){
  g.beginPath();g.ellipse(x,y,r,k,0,0,Math.PI*2);g.fillStyle=c;g.fill()
 }
 function glow(x,y,r,c){
  const v=g.createRadialGradient(x,y,0,x,y,r);v.addColorStop(0,c);v.addColorStop(1,'transparent');rect(x-r,y-r,r*2,r*2,v)
 }
 function line(col,size,x,y,u,v){g.lineWidth=size;g.strokeStyle=col;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
 const x=w*(w<860?.61:.708);
  rect(0,0,w,h,grad(0,880,'#030418','#160c34','#562776','#100923','#030513'));
  glow(x,355,580,'#4b45bc');glow(.36*w,320,580,'#073f80');
  for(let j=0;j<1600;j++)dot(rand()*w,rand()*610,rand()**5*1.35+.22,'rgba(212,241,255,'+(.3+rand()*.7)+')');
  const r=Math.min(200,w*.213);
  glow(x,317,r*1.75,'#df60ff');
  dot(x,317,r,grad(320-r,320+r,'#fff5d4','#ff88b5','#ed357b','#7c21b9'));
  g.save();g.clip();
  for(let j=0;j<15;j++)rect(x-r,305+j*16,2*r,1.7+j*.77,'#49256a');g.restore();
  for(let j=0;j<3;j++){
   for(let i=0;i<95;i++){
    const X=rand()*w,v=(50+rand()**2*360)*Math.pow(Math.abs(X/w-.55)*2,.9),a=12+rand()*46,b=520-v;
    const col=['#432565','#201846','#111430'][j];
    rect(X,b,a,v+35,col);rect(X+5,b-6,a*.55,8,col);
    if(rand()<.33)line(col,2,X+6,b,X+6,b-53);
    for(let k=0;k<v/7;k++)if(rand()<.5)rect(X+5,b+4+k*7,a*.21,1.6,rand()<.5?'#e47cc2aa':'#55d6ff88')
   }
  }
  rect(0,510,w,490,grad(510,900,'#39225e','#13132a','#040d20'));return plate
}
