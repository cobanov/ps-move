// Display-only placement for one Move card. This never changes tracking or OSC.
export const HOLD_MS = 650, RECOVER_MS = 150;
const ENTER_MS = 250, EXIT_MS = 410, DIM_MS = 180, DIM_OPACITY = .4;
const clamp = (x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const distance = (a,b)=>Math.hypot(a.u-b.u,a.v-b.v);
const nearby = (a,b)=>distance(a,b)<.13 && Math.abs(a.logZ-b.logZ)<.42;
const ease = x=>x*x*(3-2*x);
const mix = (a,b,k)=>a+(b-a)*k;

export class PreviewPose {
  constructor(){ this.reset() }
  reset(){
    this.anchor=null;
    this.visible=null;
    this.pending=null;
    this.recovery=null;
    this.at=-Infinity;
    this.frame=null;
    this.time=null;
    this.blend=0;
    this.opacity=1;
    this.missing=false;
  }
  accept(obs,now,dt){
    if(!obs?.uv || !obs.position || obs.timestamp===this.frame)return;
    const [u,v]=obs.uv, z=obs.position[2];
    if(!Number.isFinite(u+v+z)||z<=0)return;
    this.frame=obs.timestamp;
    const next={u,v,logZ:Math.log(z)};
    const a=this.anchor;
    const jump=a && !nearby(a,next);
    // Confirm acquisition and big changes with two distinct, nearby observations.
    if(!a || jump){
      if(!this.pending || now-this.pending.time>140 || !nearby(this.pending,next)){
        this.pending={...next,time:now};
        return;
      }
    }
    this.pending=null;
    const gap=now-this.at;
    if(!a){
      this.anchor=next;
    }else if(jump || gap>HOLD_MS || (this.missing && (gap>100 || this.opacity<1 || distance(this.visible,next)>.04))){
      // Start at the actual displayed point, even if a previous return was interrupted.
      this.recovery={start:now,from:{...this.visible},opacity:this.opacity};
      this.anchor=next;
    }else{
      const step=clamp(gap,1,Math.min(45,dt+12));
      const f=Math.min(1-Math.exp(-step/26),.0019*step/Math.max(.0001,distance(a,next)));
      a.u+=(u-a.u)*f;
      a.v+=(v-a.v)*f;
      a.logZ+=clamp((next.logZ-a.logZ)*(1-Math.exp(-step/65)),-.003*step,.003*step);
    }
    this.missing=false;
    this.at=now;
  }
  update(now,id,session,enabled,obs){
    if(id!==this.id||session!==this.session||session==null){
      this.reset();this.id=id;this.session=session;
    }
    if(session==null)return null;
    const dt=this.time===null?0:clamp(now-this.time,0,50);
    this.time=now;
    if(enabled)this.accept(obs,now,dt);
    else this.pending=null;
    if(!this.anchor)return null;
    const age=now-this.at;
    if(!enabled){
      // Only an intentional camera shutdown returns to the centred IMU view.
      this.pending=this.recovery=null;
      this.missing=true;
      this.opacity=Math.min(1,this.opacity+dt/RECOVER_MS);
      this.blend=Math.max(0,this.blend-dt/EXIT_MS);
      if(this.blend===0){this.reset();return null}
    }else if(!obs || this.missing || age>HOLD_MS){
      this.missing=true;
      this.recovery=null;
      if(age>HOLD_MS){
        const dim=ease(clamp((age-HOLD_MS)/DIM_MS,0,1));
        this.opacity=Math.min(this.opacity,mix(1,DIM_OPACITY,dim));
      }
    }else{
      if(age<85)this.blend=Math.min(1,this.blend+dt/ENTER_MS);
      const r=this.recovery;
      if(r){
        const k=ease(clamp((now-r.start)/RECOVER_MS,0,1));
        this.visible={
          u:mix(r.from.u,this.anchor.u,k),v:mix(r.from.v,this.anchor.v,k),
          logZ:mix(r.from.logZ,this.anchor.logZ,k)
        };
        this.opacity=mix(r.opacity,1,k);
        if(k===1)this.recovery=null;
      }else{
        this.visible={...this.anchor};
        this.opacity=1;
      }
    }
    const {u,v,logZ}=this.visible;
    return {u,v,z:Math.exp(logZ),weight:ease(this.blend),opacity:this.opacity}
  }
}
