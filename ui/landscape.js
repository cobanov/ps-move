// Build high resolution background plates once. Texture coordinates stay in screen space.
export function landscape(mode,W,H){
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
 function shape(col,...pts){g.beginPath();g.moveTo(...pts[0]);for(let p of pts.slice(1))g.lineTo(...p);g.closePath();g.fillStyle=col;g.fill()}
 function path(d,col){g.fillStyle=col;g.fill(new Path2D(d))}
 function line(col,size,x,y,u,v){g.lineWidth=size;g.strokeStyle=col;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()}
 function pine(x,y,r,col){
  if(r<4)return;
  g.save();g.translate(x,y);g.scale(r,r);g.rotate((rand()-.5)*.12);
  rect(-.012,-.95,.024,1,col);
  for(let i=1;i<12;i++){
   const b=i*.076-1,l=(.025+.011*i)*(.55+rand()*.65);
   shape(col,[0,b-.09],[-l,b+.055],[0,b+.022],[l*1.13,b+.085])
  }g.restore()
 }
 function ridge(y,amplitude,scale,col,tree,side){
  const steps=Math.ceil(w/4),ys=Array(steps+1).fill(0);
  for(let k=0;k<7;k++){
   const peak=amplitude*Math.pow(.54,k),freq=2**k/scale;
   let prev=0,a=rand()-.5,b=rand()-.5;
   for(let j=0;j<=steps;j++){
    const x=j*4*freq,m=Math.floor(x);
    if(m!==prev){a=b;b=rand()-.5;prev=m}
    const f=x-m;ys[j]+=peak*(a+(b-a)*f)
   }
  }
  g.beginPath();g.moveTo(0,y+amplitude*2);
  for(let i=0;i<=steps;i++){
   const x=i*4/w;
   ys[i]=Math.min(y+amplitude*.4,y+ys[i]-side*Math.abs(x-.68)**1.9*4.4);
   g.lineTo(i*4,ys[i])
  }
  g.lineTo(w,y+amplitude*2);g.closePath();g.fillStyle=col;g.fill();
  if(tree)for(let i=0;i<=steps;i++)if(rand()>.21)pine(i*4,ys[i]+5,tree*(.23+rand()**2),col)
 }
 function torii(x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);
  for(const i of [-1,1]){
   g.save();g.scale(i,1);
   shape('#451828',[65,6],[85,6],[74,-170],[59,-170]);shape('#c54326',[67,0],[80,0],[70,-165],[59,-165]);
   line('#ff9b46',2,67,-5,59,-161);rect(63,-35,22,38,'#321e2b');
   for(let j=0;j<5;j++){const a=Math.PI*j/8;g.save();g.translate(11+j*11,-96-10*(j/5)**2);g.rotate(.12*i);path('M0 0h5l-3 7h5l-6 8 -3 -2 3 -5h-4Z','#ffe4a7');g.restore()}
   g.restore()
  }
  rect(-96,-135,192,13,'#8d2d22');rect(-96,-135,192,4,'#f17b35');
  rect(-12,-162,24,40,'#4c1e20');rect(-8,-154,16,26,'#fdb347');rect(-6,-152,12,22,'#33232a');
  path('M-111 -166 Q0 -144 111 -166 L106 -151 Q0 -135 -106 -151Z','#e14e28');
  path('M-134 -189 Q0 -157 134 -189 L117 -170 Q0 -148 -117 -170Z','#251a28');
  g.beginPath();g.moveTo(-66,-111);g.quadraticCurveTo(0,-82,66,-111);g.strokeStyle='#ac6a37';g.lineWidth=4;g.stroke();g.restore()
 }
 function branches(x,y,size,dir,depth,autumn){
  let nx=x+size*Math.cos(dir),ny=y+size*Math.sin(dir);
  const col=autumn?'#421d22':'#061e2b';
  line(col,Math.max(1,size*.079),x,y,nx,ny);
  if(depth>0){
   for(let i=0;i<3;i++)branches(nx,ny,size*(.54+rand()*.22),dir+(i-1)*(.25+rand()*.58),depth-1,autumn)
  }else{
   const tones=autumn?['#93231c','#ed4d19','#f66819','#f89c25','#551821']:['#8c3e68','#c7698d','#f3afbc','#e77b99','#5a3156'];
   for(let i=0;i<48;i++){
    const a=rand()*6.28,r=rand()*size*1.7;
    const q=nx+Math.cos(a)*r,v=ny+Math.sin(a)*r*.65;
    dot(q,v,2+rand()*6,tones[Math.floor(rand()*5)],1.5+rand()*2)
   }
  }
 }
 const lake=mode==='fish',space=mode==='slice',mobile=w<860;
 const x=w*(mobile?.61:.708),y=mobile?227:267;
 if(space){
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
 rect(0,0,w,h,lake?grad(0,440,'#09182e','#134460','#5199a2','#ffc794'):grad(0,520,'#763645','#ed7a49','#ffbd72','#ffebaa'));
 if(lake)for(let i=0;i<610;i++)dot(rand()*w,rand()*310,rand()**4*1.15+.12,'#e5f9ffad');
 const sun=Math.min(lake?78:103,w*.115);
 glow(x,y,410,lake?'#a3faf9aa':'#fff395');
 glow(x,y,154,'#fff9cdb3');dot(x,y,sun,lake?'#fffde6':'#fff7b6');
 if(lake){
  g.save();g.clip();
  for(let i=0;i<64;i++)dot(x+(rand()-.5)*sun*2,y+(rand()-.5)*sun*2,rand()*17,'#8397a315');g.restore()
 }
 for(let i=0;i<68;i++){
   let u=rand()*w,v=rand()*218+113;
   for(let j=0;j<7;j++)dot(u+rand()*170,v+rand()*8,rand()*85, lake?'#ffecce10':'#fff3bf14',rand()*3)
 }
 const offset=mobile?-43:0;
 g.save();g.translate(0,offset);
 ridge(366,153,290,lake?'#668e9d':'#da8456',0,55);
 ridge(391,130,263,lake?'#396779':'#bd6541',12,92);
 rect(0,314,w,140,grad(314,454,'#ffdbab00',lake?'#cee5dc8a':'#ffd881aa'));
 ridge(419,82,220,lake?'#1f455a':'#99482f',38,106);
 ridge(456,57,196,lake?'#103345':'#6f392c',60,100);
 g.restore();
 if(lake){
   const shore=475+offset;
   rect(0,shore,w,700,grad(shore,h,'#52868c','#0f5863','#073343','#04101e'));
   // Temple ridge and warm windows, reflected by the water pass.
   g.save();g.translate(w*.85,shore);g.scale(.72,.72);
   for(let i=0;i<4;i++){
    let r=65-i*9,a=-39*i;
    rect(-r*.58,a-48,1.16*r,49,'#101f2d');
    for(let k=-3;k<=3;k++)rect(k*r*.135-2.5,a-31,5,13,'#ffc674');
    shape('#0a1b2d',[-r,a-50],[-r*.81,a-44],[0,a-83],[r*.81,a-44],[r,a-50],[r*.85,a-36],[-r*.85,a-36])
   }
   line('#081c29',3,0,-175,0,-237);dot(0,-218,4,'#ffe398');g.restore();
   rect(0,shore-4,w,6,'#173444');
   for(let j=0;j<37;j++){
    const a=rand()*w;
    if(Math.abs(a-w*.67)<125)continue;
    dot(a,shore-6,1.9,'#ffd483');glow(a,shore-6,9,'#ff7e39')
   }
 }else{
   rect(0,447+offset,w,700,grad(440+offset,1000,'#ea934a','#a9441d','#531c23','#231321'));
   shape('#ed9848',[w*.64,447+offset],[w*.71,447+offset],[w*.995,1000],[w*.23,1000]);
   for(let i=0;i<7000;i++){
     let X=rand()*w,b=447+offset+rand()*580,r=(b-430-offset)*.014+1;
     dot(X,b,r*rand()*2,['#fdbe49aa','#451c2355','#b73310aa','#ff722277','#82281b66'][i%5],r*.36)
   }
   torii(w*.68,459+offset,.56);
   for(let side of [0,1]){
    g.save();g.translate(side*w,0);g.scale(1-side*2,1);
    for(let i=18;i>=0;i--){
     const distance=i/19, X=(w*(side?.245:.435))*distance,base=720-291*distance+offset;
     const radius=5+34*(1-distance),c=i>12?'#774027':i>6?'#55282a':'#301b26';
     const tilt=(rand()-.5)*100;
     shape(c,[X-radius,base],[X-radius*.74+tilt,-25],[X+radius*.74+tilt,-25],[X+radius,base]);
     line('#ffa944ad',2,X+radius,base,X+radius*.8+tilt,0);
     for(let k=0;k<5;k++)line(c,4,X,base-195-k*49,X+110*rand(),base-245-k*49);
     dot(X,base,radius*1.7,'#33172999',radius*.32)
    }
    g.restore()
   }
   glow(w*.63,347+offset,236,'#ffdb6488');
 }
 if(w>800){
   branches(w+54,lake?135:90,w*.093+42,Math.PI+.28,4,!lake);
   branches(-57,lake?137:120,w*.109+30,-.31,4,!lake);
 }
 return plate
}

