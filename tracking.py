"""Camera-free ZCM1 orientation. Inputs are calibrated, body-frame samples.
Each report contains two consecutive samples. Output is a Y-up wxyz rotation.
"""
import math
from collections import deque
import numpy as np
from vqf import VQF

IDENTITY=(1.,0.,0.,0.)
RAD=math.pi/180
RATE=88.0  # Starting estimate for these wands, refined from the report sequence.

def product(a,b):
    w,x,y,z=a
    s,i,j,k=b
    return (w*s-x*i-y*j-z*k, w*i+x*s+y*k-z*j,
            w*j-x*k+y*s+z*i, w*k+x*j-y*i+z*s)

def inverse(q):
    w,x,y,z=q
    return (w,-x,-y,-z)

def heading_reference(q):
    # Align the wand's right axis with world X in the horizontal plane.
    # If right points straight up, use the front normal instead.
    w,x,y,z=q
    xx=1-2*(y*y+z*z)
    zx=2*(x*z-w*y)
    if math.hypot(xx,zx)>.15:
        angle=math.atan2(-zx,xx)
    else:
        angle=math.atan2(2*(x*z+w*y),1-2*(x*x+y*y))
    return (math.cos(angle*.5),0.,-math.sin(angle*.5),0.)

class Tracker:
    def __init__(self):
        self.filter=VQF(1/(2*RATE), tauAcc=1.5, biasClip=6.0,
                        biasSigmaInit=2., restThGyr=5.5, restThAcc=.18,
                        restMinT=1.25, restFilterTau=.35, restBiasEstEnabled=False)
        self.reference=IDENTITY
        self.raw=None
        self.last_q=None
        self.last_time=None
        self.last_seq=None
        self.epoch=None
        self.count=0
        self.rate=RATE
        self.window=deque()
        self.still=False
        self.learned=False
        self.last_check=-1.
        self.held=None
        self.fired=False
        self.center_count=0
        self.mode='heading'
        self.bias=[0.,0.,0.]

    def recenter(self,mode='heading'):
        if self.raw is None:
            return
        self.reference=inverse(self.raw) if mode=='pose' else heading_reference(self.raw)
        self.mode=mode
        self.last_q=None
        self.center_count+=1

    def _rotation(self):
        w,x,y,z=map(float,self.filter.getQuat6D())
        # Both sensor and world bases were rotated +90 degrees about X for VQF.
        return w,x,z,-y

    def _calibrate(self,t):
        # Reject hand motion, vibration and steady slow turns once bias is known.
        # Only the estimate changes at rest. Never replace or freeze a reported pose.
        while self.window and t-self.window[0][0]>1.6:
            self.window.popleft()
        if t-self.last_check<.12:
            return
        self.last_check=t
        quiet=False
        if len(self.window)>=65 and t-self.window[0][0]>=1.36:
            samples=np.asarray(self.window)
            acc=samples[:,1:4]
            gyr=samples[:,4:7]
            mean=gyr.mean(axis=0)
            est=self.filter.getBiasEstimate()[0]
            quiet=(.90<np.linalg.norm(acc.mean(axis=0))<1.10
                   and np.linalg.norm(acc.std(axis=0))<.012
                   and np.linalg.norm(gyr.std(axis=0))<2.2*RAD
                   and np.linalg.norm(mean)<6*RAD
                   and (not self.learned or np.linalg.norm(mean-est)<.55*RAD))
            if quiet and not self.learned:
                self.filter.setBiasEstimate(np.ascontiguousarray(mean),.12*RAD)
                self.learned=True
        if bool(quiet)!=self.still:
            self.filter.setRestBiasEstEnabled(bool(quiet))
        self.still=bool(quiet)
        b=self.filter.getBiasEstimate()[0]
        self.bias=[round(float(v)/RAD,3) for v in (b[0],b[2],-b[1])]

    def update(self,t,seq,halves,buttons):
        gap=self.last_time is None or t-self.last_time>.25
        step=1
        if gap:
            self.epoch=t
            self.count=0
            self.window.clear()
            self.held=None
            self.fired=False
            self.last_check=-1.
        else:
            step=(seq-self.last_seq)%16 or 1
            if step>5:
                step=1
            self.count+=step
            span=t-self.epoch
            if span>=2.:
                measured=self.count/span
                if 45<measured<135:
                    self.rate=.7*self.rate+.3*measured
                self.epoch=t
                self.count=0
        self.last_seq,self.last_time=seq,t
        # Correct the integrated angle for elapsed time without adding samples.
        factor=RATE/self.rate
        b=self.filter.getBiasEstimate()[0]
        pair=[]
        for i,(a,g) in enumerate(halves):
            acc=np.array([a[0],-a[2],a[1]],dtype=np.float64)
            gyro=np.array([g[0],-g[2],g[1]],dtype=np.float64)
            pair.append((acc,gyro))
            scale=factor*((2*step-1) if i==0 else 1)
            self.filter.update(b+(gyro-b)*scale,acc*9.80665)
        self.window.append((t,*((pair[0][0]+pair[1][0])*.5),*((pair[0][1]+pair[1][1])*.5)))
        self._calibrate(t)
        self.raw=self._rotation()
        # Manual reference changes never alter the running gravity/bias estimate.
        if buttons & 0x900 == 0x900:
            if self.held is None:
                self.held=t
            if not self.fired and t-self.held>=.7:
                self.recenter()
                self.fired=True
        else:
            self.held=None
            self.fired=False
        q=product(self.reference,self.raw)
        if self.last_q and sum(a*b for a,b in zip(q,self.last_q))<0:
            q=tuple(-v for v in q)
        self.last_q=q
        return list(q)

    def status(self):
        return dict(ready=self.learned,still=self.still,biasDps=self.bias,
                    mode=self.mode,centers=self.center_count)

