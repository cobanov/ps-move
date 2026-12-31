"""Local PS Eye sphere tracking. Frames remain in RAM. No simulated poses."""
from collections import deque
from pathlib import Path
import math
import json
import subprocess
import threading
import time
import cv2 as cv
import numpy as np

ROOT=Path(__file__).resolve().parent
EYE=ROOT/'vendor'/'PS3EYEDriver'/'eye_stream.exe'
PROFILE=ROOT/'.eye.calibration'
WIDTH,HEIGHT=640,480
BULB=0.045   # ZCM1 diameter in metres
DEFAULT_F=554.2563  # nominal PS3Eye intrinsics in PSMoveServiceEx
LIGHTS={0:'#00ffd0',1:'#ff007b'}
FRESH=.100
cv.setNumThreads(1)

def fresh(obs,t):
    return obs if obs and 0<=t-obs['timestamp']<=FRESH else None

def xyz(cx,cy,diameter,focal):
    # Mirrored view. Positive X is user's right, Y up, Z farther from lens.
    z=BULB*focal/diameter
    return [(cx-319.5)*z/focal,(239.5-cy)*z/focal,z]

class Ball:
    def __init__(self,slot):
        self.slot=slot
        self.last=None
        self.run=0
        self.history=deque(maxlen=25)
        self.hits=0
        self.ranges=None

    def locate(self,hsv,t,focal):
        if self.slot==0:
            mask=cv.inRange(hsv,(48,75,70),(112,255,255))
        else:
            mask=cv.inRange(hsv,(132,75,70),(179,255,255))
            cv.bitwise_or(mask,cv.inRange(hsv,(0,95,85),(7,255,255)),dst=mask)
        mask=cv.morphologyEx(mask,cv.MORPH_CLOSE,np.ones((3,3),np.uint8))
        contours=cv.findContours(mask,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)[0]
        prev=self.last if self.last and t-self.last[0]<.15 else None
        best=None
        for c in contours:
            area=cv.contourArea(c)
            if not 20<=area<=24000:continue
            x,y,w,h=cv.boundingRect(c)
            if x<1 or y<1 or x+w>=WIDTH-1 or y+h>=HEIGHT-1:continue
            if min(w,h)<5 or min(w,h)/max(w,h)<.61:continue
            (u,v),r=cv.minEnclosingCircle(c)
            fill=area/(math.pi*r*r)
            if fill<.51:continue
            circ=min(1.,4*math.pi*area/(cv.arcLength(c,True)**2))
            if circ<.52:continue
            roi=hsv[y:y+h,x:x+w]
            binary=mask[y:y+h,x:x+w]
            mean=cv.mean(roi,mask=binary)
            if mean[2]<85 or cv.countNonZero(binary)<.17*area:continue
            jump=0
            if prev:
                jump=math.hypot(u-prev[1],v-prev[2])
                if jump>max(95,prev[3]*3) and t-prev[0]<.06:continue
            score=.31*min(1.,fill/.84)+.24*min(1.,circ/.84)+.27*min(1.,mean[2]/200)+.18*min(1.,mean[1]/200)
            rank=score+.09*min(1.,area/180)-.24*min(1.,jump/65)
            if score<.66 or best and rank<=best[0]:continue
            diameter=2*math.sqrt(area/math.pi)+1.
            best=(rank,u,v,diameter,score)
        if not best:
            self.run=0
            return None
        _,u,v,diameter,score=best
        if prev is None or math.hypot(u-prev[1],v-prev[2])>80 or abs(math.log(diameter/prev[3]))>.65:
            self.run=0
            self.history.clear()
            prev=None
        self.run+=1
        self.history.append((t,u,v,diameter))
        if prev:
            dt=max(.001,min(.08,t-prev[0]))
            travel=math.hypot(u-prev[1],v-prev[2])
            alpha=1-math.exp(-dt/(.010 if travel>3 else .030))
            u=prev[1]+alpha*(u-prev[1])
            v=prev[2]+alpha*(v-prev[2])
            beta=1-math.exp(-dt/(.035 if abs(diameter-prev[3])>1.5 else .083))
            diameter=prev[3]+beta*(diameter-prev[3])
        self.last=(t,u,v,diameter)
        if self.run<3:return None
        point=xyz(u,v,diameter,focal)
        self.hits+=1
        if not self.ranges:self.ranges=[[x,x] for x in point]
        for i,val in enumerate(point):
            self.ranges[i]=[min(val,self.ranges[i][0]),max(val,self.ranges[i][1])]
        return dict(timestamp=t,uv=[u/WIDTH,v/HEIGHT],position=point,
                    diameter=round(diameter,2),quality=round(score,3))

    def calibrate(self,t,metres):
        block=np.asarray(list(self.history))
        if self.run<16 or len(block)<16 or t-block[-1,0]>.10:
            raise ValueError('Hold a visible sphere steady for half a second.')
        block=block[-16:]
        if (np.std(block[:,1])>5 or np.std(block[:,2])>5 or
            abs(np.mean(block[:,1])-320)>120 or abs(np.mean(block[:,2])-240)>100 or
            np.std(block[:,3])/np.mean(block[:,3])>.065):
            raise ValueError('Keep the sphere still near the middle of the frame.')
        f=float(np.median(block[:,3]))*metres/BULB
        if not 250<f<1100:
            raise ValueError('Check the actual lens-to-sphere distance.')
        return f

class Eye:
    def __init__(self):
        self.enabled=False
        self.exposure=28
        self.focal=DEFAULT_F
        self.calibrated=False
        self.active=()
        self.points={}
        self.balls={}
        self.preview=None
        self.last_frame=0
        self.frames=0
        self.hz=0
        self.error=''
        self.notice=''
        self.process=None
        self.thread=None
        self.lock=threading.Lock()
        self.cancel=threading.Event()
        self.reference=None
        self.reference_slot=None
        if PROFILE.exists():
            try:
                cfg=json.loads(PROFILE.read_text('utf8'))
                f=float(cfg['focal'])
                m=float(cfg['metres'])
                e=int(cfg['exposure'])
                if not (250<f<1100 and .35<=m<=3 and 2<=e<=140):raise ValueError()
                self.focal,self.reference,self.exposure=f,m,e
                self.reference_slot=cfg.get("slot") if cfg.get("slot") in LIGHTS else None
                self.calibrated=True
            except (OSError,TypeError,ValueError,KeyError,OverflowError):
                self.error='Could not load the saved depth scale. Recalibrate.'

    def save_scale(self,focal,metres,slot=None):
        try:
            tmp=PROFILE.with_suffix('.calibration.tmp')
            tmp.write_text(json.dumps(dict(focal=focal,metres=metres,exposure=self.exposure,slot=slot)),encoding='utf8')
            tmp.replace(PROFILE)
        except OSError as err:
            raise ValueError('Cannot save depth scale.') from err


    def start(self):
        if self.enabled or self.thread and self.thread.is_alive():return
        self.error=self.notice=''
        self.frames=self.hz=self.last_frame=0
        self.points={}
        self.preview=None
        self.balls={i:Ball(i) for i in LIGHTS}
        self.cancel.clear()
        self.enabled=True
        self.thread=threading.Thread(target=self._capture,name='PS Eye',daemon=True)
        self.thread.start()

    def stop(self):
        self.enabled=False
        self.cancel.set()
        self.preview=None
        self.points={}
        self.active=()
        self.hz=0

    def close(self):
        self.stop()
        if self.thread:self.thread.join(2)
        if self.process and self.process.poll() is None:self.process.terminate()

    def command(self,action,req):
        if action=='eye':
            if type(req.get('value')) is not bool:raise ValueError('Eye requires a boolean.')
            if req['value']:
                self.start()
                if not self.enabled:raise ValueError('Camera is closing. Retry in a moment.')
            else:self.stop()
        elif action=='exposure':
            val=int(req['value'])
            if not 2<=val<=140:raise ValueError('Invalid exposure')
            self.exposure=val
        elif action=='calibrate':
            if not self.enabled:raise ValueError('Enable PS Eye before calibrating.')
            slot=int(req['id'])
            if slot not in self.active:raise ValueError('Choose a live Bluetooth wand.')
            metres=float(req['value'])
            if not .35<=metres<=3:raise ValueError('Reference must be 0.35–3.00 m.')
            with self.lock:
                f=self.balls[slot].calibrate(time.monotonic(),metres)
                self.save_scale(f,metres,slot)
                self.reference_slot=slot
                self.focal,self.reference=f,metres
                self.calibrated=True
                self.notice='Scale set at %.2f m'%metres
        elif action=='resetScale':
            try:PROFILE.unlink(missing_ok=True)
            except OSError as err:raise ValueError('Cannot clear saved depth scale.') from err
            self.reference=None
            self.reference_slot=None
            self.focal=DEFAULT_F
            self.calibrated=False
            self.notice='Nominal scale restored'

    def snapshot(self,t):
        running=self.enabled and self.last_frame and t-self.last_frame<.4
        return dict(enabled=self.enabled,running=bool(running),frames=self.frames,
                    hz=self.hz if running else 0,exposure=self.exposure,calibrated=self.calibrated,
                    reference=self.reference,referenceSlot=self.reference_slot,focal=round(self.focal,2),error=self.error,notice=self.notice,
                    hits={i:b.hits for i,b in self.balls.items()},ranges={i:b.ranges for i,b in self.balls.items()})

    def _capture(self):
        proc=None
        try:
            proc=self.process=subprocess.Popen([str(EYE)],cwd=EYE.parent,stdout=subprocess.PIPE,
                 stderr=subprocess.DEVNULL,stdin=subprocess.PIPE,creationflags=subprocess.CREATE_NO_WINDOW)
            start=time.monotonic()
            def watchdog():
                while proc.poll() is None:
                    if self.cancel.wait(.3):
                        try:
                            proc.stdin.close()
                            proc.wait(timeout=.7)
                        except Exception:
                            if proc.poll() is None:proc.terminate()
                        return
                    if time.monotonic()-(self.last_frame or start)>4:
                        self.error='No PS Eye frames. Check the USB port or close other camera tools.'
                        proc.terminate()
                        return
            threading.Thread(target=watchdog,daemon=True).start()
            history=deque(maxlen=61)
            last_sent=0
            gain_table=np.array([min(255,round(255*(i/255)**.58)) for i in range(256)],np.uint8)
            applied=None
            while not self.cancel.is_set():
                if self.exposure!=applied:
                    applied=self.exposure
                    proc.stdin.write(f'{applied}\n'.encode())
                    proc.stdin.flush()
                    self.notice=''
                buf=proc.stdout.read(WIDTH*HEIGHT*3)
                if self.cancel.is_set():break
                if len(buf)!=WIDTH*HEIGHT*3:
                    raise RuntimeError('PS Eye unavailable. Check its USB port and close other camera apps.')
                t=time.monotonic()
                img=cv.flip(np.frombuffer(buf,dtype=np.uint8).reshape(HEIGHT,WIDTH,3),1)
                hsv=cv.cvtColor(img,cv.COLOR_BGR2HSV)
                with self.lock:
                    targets=self.active
                    obs={i:self.balls[i].locate(hsv,t,self.focal) for i in targets}
                    self.points=obs
                self.frames+=1
                self.last_frame=t
                history.append(t)
                if len(history)>2 and t>history[0]:self.hz=round((len(history)-1)/(t-history[0]),1)
                if t-last_sent>=.048:
                    # Local, memory-only preview. Display gamma has no effect on detection.
                    view=cv.LUT(img,gain_table)
                    for i,point in obs.items():
                        if not point:continue
                        x,y=round(point['uv'][0]*WIDTH),round(point['uv'][1]*HEIGHT)
                        r=round(point['diameter']/2)+6
                        color=(210,255,60) if i==0 else (165,75,255)
                        cv.circle(view,(x,y),r,color,2,cv.LINE_AA)
                        cv.putText(view,'0'+str(i+1),(max(0,min(x+r+4,610)),max(16,y+5)),cv.FONT_HERSHEY_SIMPLEX,.5,color,1,cv.LINE_AA)
                    ok,jpeg=cv.imencode('.jpg',view,[cv.IMWRITE_JPEG_QUALITY,77])
                    if ok:self.preview=jpeg.tobytes()
                    last_sent=t
        except Exception as exc:
            if not self.cancel.is_set() and not self.error:self.error=str(exc)
        finally:
            self.stop()
            if proc:
                try:
                    proc.stdin.close()
                    proc.stdout.close()
                    proc.wait(timeout=.8)
                except Exception:
                    if proc.poll() is None:proc.terminate()
            self.process=None

