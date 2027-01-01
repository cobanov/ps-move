// ZCM1 input report 0x01. WebHID removes the report ID from the DataView.
// Layout reference: https://github.com/thp/psmoveapi/blob/4.0.12/src/psmove.c
const bits={triangle:4,circle:5,cross:6,square:7,select:8,start:11,ps:16,move:19,t:20};
const norm=v=>Math.hypot(...v);
const unit=v=>{const n=norm(v);return v.map(x=>x/n)};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
function multiply([w,x,y,z],[a,b,c,d]){
  return [w*a-x*b-y*c-z*d,w*b+x*a+y*d-z*c,w*c-x*d+y*a+z*b,w*d+x*c-y*b+z*a];
}
export function decode(id,view){
  if(id!==1||view.byteLength<48)return null;
  const byte=i=>view.getUint8(i);
  const axes=i=>[0,2,4].map(j=>view.getUint16(i+j,true)-32768);
  const mask=byte(1)|(byte(0)<<8)|((byte(2)&1)<<16)|((byte(3)&240)<<13);
  const buttons={};
  for(const [k,bit] of Object.entries(bits))buttons[k]=Number(!!(mask&(1<<bit)));
  return {buttons,mask,trigger:Math.round((byte(4)+byte(5))/2),sequence:byte(3)&15,
    accel:[axes(12),axes(18)],gyro:[axes(24),axes(30)]};
}

// Approximate 80 rpm scale for the first-generation gyros. Browser play
// estimates the zero rate at rest and does not require a USB calibration file.
export const radians=[5250,4500,5250].map(x=>80*Math.PI/(30*x));
export class MoveInput{
  constructor(session,createTracker=null,onFallback=null){
    this.createTracker=createTracker;this.onFallback=onFallback;this.tracker=null;
    this.session=session;this.frame=0;this.last=null;this.window=[];this.bias=null;
    this.presses=Object.fromEntries(Object.keys(bits).map(k=>[k,0]));
  }
  settle(a,g,t){
    const first=this.window[0];
    if(norm(a)<2600||norm(a)>5900||norm(g)>550||
      (first&&(norm(cross(unit(a),unit(first.a)))>.075||norm(g.map((x,i)=>x-first.g[i]))>85))){
      this.window=[];return;
    }
    this.window.push({a,g,t});
    if(!first||this.window.length<34||t-first.t<650)return;
    this.bias=g.map((_,i)=>this.window.reduce((s,r)=>s+r.g[i],0)/this.window.length);
    const [x,y,z]=unit(a);
    this.q=y<-.9999?[0,1,0,0]:unit([1+y,-z,0,x]);
    this.window=[];
  }
  integrate(a,g,dt){
    const [w,x,y,z]=this.q;
    const up=[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)];
    const speed=g.map((v,i)=>(v-this.bias[i])*radians[i]);
    if(Math.abs(norm(a)-4096)<470&&norm(speed)<.8){
      const correction=cross(unit(a),up);
      for(let i=0;i<3;i++)speed[i]+=.58*correction[i];
    }
    this.q=unit(multiply(this.q,[1,...speed.map(v=>v*dt*.5)]));
  }
  track(p,t){
    const gap=this.last===null?0:t-this.last;
    if(gap>250){this.window=[];this.bias=null;this.q=null;this.tracker=null;this.session++}
    const step=(p.sequence-this.seq+16)%16;
    if(!step&&gap>0&&gap<6)return null;
    this.last=t;this.seq=p.sequence;
    const settled=!!this.bias;
    if(!settled)this.settle(p.accel[1],p.gyro[1],t);
    if(this.bias && this.createTracker){
      try{
        this.tracker??=this.createTracker();
        this.q=this.tracker(p,t,this.bias,radians);
        return true;
      }catch{
        // Continue from the most recent orientation, preserving button edges.
        this.tracker=null;this.createTracker=null;this.onFallback?.();
      }
    }
    if(settled){
      const dt=Math.min(3,step||1)/(2*87);
      for(let i=0;i<2;i++)this.integrate(p.accel[i],p.gyro[i],dt);
    }
    return true;
  }
  read(id,view,t){
    const p=decode(id,view);
    if(!p||!this.track(p,t))return null;
    for(const k in bits)if(p.buttons[k]&&!this.buttons?.[k])this.presses[k]++;
    this.buttons=p.buttons;
    return {session:this.session,frame:++this.frame,trigger:p.trigger,buttons:p.buttons,
      presses:{...this.presses},quat:this.q||null};
  }
}
