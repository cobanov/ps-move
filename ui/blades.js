import {clamp,aimed,project} from './gameplay.js?v=24';
export class Hand{
 constructor(id){
   this.id=id;this.side=id===0?-1:1;this.xy=[.5,.5];this.trace=[];this.pos={x:0,y:0};
   this.last=0;this.home=null;this.data=null;this.clear()
 }
 clear(){this.click=this.release=false}
 reset(){this.trace.length=0;this.snap=true;this.clear()}
 pose(source){return source==='eye'?this.data?.optical?.uv:this.data?.quat}
 online(now,source){return now-this.last<250&&!!this.pose(source)}
 center(source){
   this.home=this.pose(source)?.slice()||null;this.xy=[.5,.5];this.reset()
 }
 receive(d,now,source){
   const prev=this.data;this.data=d?.data||null;this.device=d;
   if(!this.data){this.home=null;this.reset();return null}
   const first=prev?.session!==this.data.session;
   if(first){
     this.home=null;this.held=this.data.trigger>=90;this.reset()
   }
   if(!first&&prev.frame===this.data.frame)return null;
   if(now-this.last>145||source==='eye'&&!prev?.optical)this.reset();
   this.last=now;
   const p=this.pose(source);
   if(!p){this.reset();return null}
   if(!this.home)this.center(source);
   this.xy=source==='eye'?project(p,this.home):aimed(p,this.home);
   if(!this.held&&(this.data.trigger>88||(!first&&this.data.presses.t>prev.presses.t))){
     this.held=true;this.click=true
   }
   if(this.held&&this.data.trigger<46){this.held=false;this.release=true}
   return first?null:prev
 }
 step(dt,w,time,dual,fast){
   const x=clamp(this.xy[0]+(dual?.19*this.side:0),.045,.955)*w;
   const y=clamp(this.xy[1],.15,.86)*1000;
   const f=this.snap?1:1-Math.exp(-dt*(fast?46:25));
   this.snap=false;
   this.pos.x+=(x-this.pos.x)*f;this.pos.y+=(y-this.pos.y)*f;
   this.trace.push({...this.pos,t:time});
   while(this.trace.length && time-this.trace[0].t>.15)this.trace.shift()
 }
}
export function sliceHit(a,b,obj){
 const x=b.x-a.x,y=b.y-a.y,l=x*x+y*y;
 const forward=x*Math.cos(obj.angle)+y*Math.sin(obj.angle);
 if(forward<Math.max(27,obj.r*.5)||forward<Math.sqrt(l)*.52)return false;
 const u=clamp(((obj.x-a.x)*x+(obj.y-a.y)*y)/l,0,1);
 return Math.hypot(a.x+u*x-obj.x,a.y+u*y-obj.y)<=obj.r*1.13
}
export function cuts(h,o){
 if(h.id!==o.id||h.trace.length<2)return false;
 const a=h.trace[0],b=h.pos;
 if(!sliceHit(a,b,o))return false;
 // Only score when this frame's tip is near the target, or just passed through it.
 const prev=h.trace[h.trace.length-2];
 return Math.hypot(o.x-b.x,o.y-b.y)<o.r*1.18||sliceHit(prev,b,o)
}

