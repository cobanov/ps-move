import {aimed,project} from './gameplay.js?v=24';

// Title-screen coordinates only. Never write into Hand's calibration or hit trail.
export class LobbyBlade {
 constructor(id){
  this.id=id;
  this.trace=[];
  this.reset(id===0?-1:1)
 }
 reset(side){
  this.side=side;
  this.home=null;
  this.trace.length=0;
  this.pos={x:-side*(this.id===0?36:39),y:this.id===0?64:80};
  this.angle=side*.55;
  this.opacity=1;
  this.open=0
 }
 update(hand,source,now,dt,t){
  // The browser receives reports before its first stationary gyro sample.
  const live=hand.online(now,source);
  const connected=live||(source==='imu'&&!!hand.data&&!hand.data.quat&&now-hand.last<250);
  if(this.side!==hand.side||this.source!==source||this.session!==hand.data?.session){
   this.reset(hand.side);
   this.source=source;
   this.session=hand.data?.session
  }
  const side=this.side;
  let x=-side*(this.id===0?36:39),y=this.id===0?64:80,angle=side*.55;
  if(!live){
   this.home=null;
   this.trace.length=0
  }
  if(connected){
   let u=.5,v=.5;
   if(live){
    const pose=hand.pose(source);
    this.home??=pose.slice();
    [u,v]=source==='eye'?project(pose,this.home):aimed(pose,this.home)
   }
   // Pivot at the grip and let the tip sweep a wider arc.
   angle=side*.18-(u-.5)*1.46;
   x=side*148+(u-.5)*90-Math.sin(angle)*308;
   y=345+(v-.5)*(v>.5?64:245)-Math.cos(angle)*308
  }
  const k=1-Math.exp(-dt*(live?23:10));
  this.open+=(Number(connected)-this.open)*k;
  this.angle+=(angle-this.angle)*k;
  this.pos.x+=(x-this.pos.x)*k;
  this.pos.y+=(y-this.pos.y)*k;
  if(live){
   while(this.trace.length&&(this.trace[0].t<t-.085||this.trace.length>=12))this.trace.shift();
   this.trace.push({...this.pos,t})
  }
 }
}
