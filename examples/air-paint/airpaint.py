"""Two independent PS Move brushes. Receives atomic Move Studio OSC bundles."""
from collections import deque
import json
import math
from pathlib import Path
import socket
import struct
import time

import cv2
import numpy as np

WIDTH, HEIGHT = 1280, 720
TIMEOUT = .15
INK = [(69, 235, 214), (255, 100, 157)]  # RGB
WHITE = (238, 239, 237)
GRAY = (145, 151, 155)


def fields(data):
    """The numeric OSC subset used by Move Studio. Never combine different bundles."""
    if data[:8] != b'#bundle\0' or len(data) < 20:
        return None
    offset, slot, out = 16, None, {}
    while offset < len(data):
        n, = struct.unpack_from('>I', data, offset)
        offset += 4
        if not n or offset+n > len(data):
            return None
        msg = data[offset:offset+n]
        offset += n
        end = msg.index(0)
        path = msg[:end].decode('ascii').split('/', 3)
        if len(path) != 4 or path[1] != 'move' or path[2] not in ('0','1'):
            return None
        if slot is not None and slot != int(path[2]):
            return None
        slot = int(path[2])
        key = path[3]
        if key not in ('connected','frame','trigger','pose','pose_valid','pose_frame',
                       'button/square','button/triangle','button/circle','button/cross'):
            continue
        pos = (end+4) & ~3
        end = msg.index(0,pos)
        tags = msg[pos:end]
        if not tags.startswith(b',') or len(tags)>9:
            return None
        pos = (end+4) & ~3
        vals = []
        for tag in tags[1:]:
            if tag in (84,70):
                vals.append(float(tag == 84))
                continue
            if tag not in (105,102):
                return None
            value, = struct.unpack_from('>i' if tag==105 else '>f',msg,pos)
            if not math.isfinite(value):
                return None
            vals.append(value)
            pos += 4
        if not vals:
            return None
        out[key] = vals if key == 'pose' else vals[0]
    return slot, out


class Brush:
    def __init__(self):
        self.strokes = deque(maxlen=128)
        self.last_seen = self.fresh = -1e6
        self.frame = self.tip = self.current = None
        self.buttons = set()
        self.block = False
        self.pressure = 0

    def stop(self):
        self.tip = self.current = None
        self.pressure = 0

    def sample(self, packet, now):
        if not packet.get('connected'):
            self.stop()
            self.frame = None
            self.last_seen = -1e6
            return set()
        frame = packet.get('frame')
        if frame is None:
            return set()
        if now-self.last_seen > TIMEOUT:
            self.stop()
            self.frame = None
        if self.frame is not None and frame <= self.frame:
            return set()
        self.frame, self.last_seen = frame, now
        pressed = {k[7:] for k,v in packet.items() if k.startswith('button/') and v}
        edges, self.buttons = pressed-self.buttons, pressed
        p = min(1.,max(0.,packet.get('trigger',0)))
        if 'square' in edges or 'cross' in edges:
            self.current = None
            self.block = True
            if 'cross' in edges:
                self.strokes.clear()
            elif self.strokes:
                self.strokes.pop()
        if p < .06:
            self.current = None
            self.block = False
        pose = packet.get('pose',[])
        if not (packet.get('pose_valid') == 1 and frame == packet.get('pose_frame')
                and len(pose)==7 and .08 < pose[2] < 5):
            self.stop()
            return edges
        if now-self.fresh > TIMEOUT:
            self.stop()
        self.fresh = now
        xyz = np.asarray(pose[:3], np.float32)
        if self.tip is None or np.linalg.norm(xyz-self.tip) > .18:
            self.current = None
            self.tip = xyz
        else:
            self.tip += .52*(xyz-self.tip)
        self.pressure = p
        if self.block or (p < .11 and self.current is None):
            return edges
        if self.current is None:
            self.current = []
            self.strokes.append(self.current)
        if not self.current or np.linalg.norm(self.tip-self.current[-1][:3]) > .003:
            self.current.append((*self.tip, p))
        return edges


class Painting:
    def __init__(self, port=9000):
        self.hands = [Brush(),Brush()]
        self.sock = None
        if port is not None:
            self.sock = socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
            self.sock.setsockopt(socket.SOL_SOCKET,socket.SO_RCVBUF,262144)
            self.sock.bind(('127.0.0.1',port))
            self.sock.setblocking(False)
        self.yaw = 0
        self.orbit = False
        self.last = time.monotonic()
        self.next_save = False
        self.count = 0
        self.message = ''
        self.until = 0
        self.grid = []
        for v in np.linspace(-.8,.8,17):
            self.grid += [np.array([[v,-.33,.2],[v,-.33,1.8]]),
                          np.array([[-.8,-.33,1+v],[.8,-.33,1+v]])]

    def close(self):
        if self.sock: self.sock.close()

    def poll(self,packets=None):
        now = time.monotonic()
        dt = min(.05, now-self.last)
        if now-self.last > TIMEOUT:
            # Discard queued pre-pause input before resuming an interrupted canvas.
            for h in self.hands:
                h.stop()
            for _ in range(512 if self.sock else 0):
                try: self.sock.recv(8192)
                except BlockingIOError: break
        self.last = now
        orbit_toggle = False
        packets = [] if packets is None else packets
        for _ in range(128 if self.sock else 0):
            try: raw = self.sock.recv(8192)
            except BlockingIOError: break
            try: decoded = fields(raw)
            except (ValueError,struct.error,UnicodeError): continue
            if not decoded: continue
            packets.append(decoded)
        for i,packet in packets:
            edges = self.hands[i].sample(packet, now)
            self.count += 1
            orbit_toggle |= 'triangle' in edges
            self.next_save |= 'circle' in edges
        if orbit_toggle: self.orbit = not self.orbit
        for h in self.hands:
            if now-h.fresh>TIMEOUT: h.stop()
        if self.orbit: self.yaw += dt*.48
        else: self.yaw *= math.exp(-dt*9)
        if self.next_save:
            self.next_save = False
            self.save()

    def save(self):
        folder = Path.home()/'Pictures'/'Move Studio'
        try:
            folder.mkdir(parents=True,exist_ok=True)
            name = time.strftime('drawing-%Y%m%d-%H%M%S')+'-'+str(time.time_ns()%1000000)
            payload = {'units':'metres','axes':'right, up, away from lens','points':'x y z pressure',
                       'hands':[{'rgb':INK[i],'strokes':list(h.strokes)} for i,h in enumerate(self.hands)]}
            (folder/(name+'.json')).write_text(json.dumps(payload,default=float),encoding='utf8')
            rgb = self.render(hud=False)
            (folder/(name+'.png')).write_bytes(cv2.imencode('.png',rgb[:,:,::-1])[1].tobytes())
            self.message = 'Saved   /   Pictures > Move Studio'
        except OSError:
            self.message = 'Save failed   /   check Pictures permissions'
        self.until = time.monotonic()+2.2

    def render(self,hud=True):
        canvas = np.empty((HEIGHT,WIDTH,3),np.uint8)
        canvas[:] = (14,15,17)
        co,si=math.cos(self.yaw),math.sin(self.yaw)
        def project(xyz):
            x,y,z = np.asarray(xyz).T[:3]
            z=z-.85
            scale=1570/np.maximum(.25,1.82+z*co+x*si)
            return np.stack((640+(x*co-z*si)*scale,360-y*scale),axis=-1).astype(np.int32),scale
        for endpoints in self.grid:
            xy,_=project(endpoints)
            cv2.line(canvas,tuple(xy[0]),tuple(xy[1]),(33,36,39),1,cv2.LINE_AA)
        paths=[]
        for i,h in enumerate(self.hands):
            for stroke in h.strokes:
                if not stroke: continue
                points=np.asarray(stroke)
                xy,k=project(points)
                sizes=np.clip(np.rint((.002+.013*points[:,3])*k),2,32).astype(int)
                paths.append((float(np.mean(k)),i,xy,sizes))
        for _,i,xy,sizes in sorted(paths,key=lambda v:v[0]):
            # Batch consecutive segments of equal width into native polylines.
            begin=0
            for end in [*list(np.flatnonzero(np.diff(sizes))+1),len(xy)]:
                path=xy[begin:end+1]
                width=int(sizes[begin])
                if len(path)==1:
                    cv2.circle(canvas,tuple(path[0]),max(1,width//2),INK[i],-1,cv2.LINE_AA)
                else:
                    cv2.polylines(canvas,[path],False,INK[i],width,cv2.LINE_AA)
                begin=end
        if not hud: return canvas
        def text(s,x,y,col=GRAY,sz=.53,weight=1):
            cv2.putText(canvas,s,(x,y),cv2.FONT_HERSHEY_SIMPLEX,sz,col,weight,cv2.LINE_AA)
        now=time.monotonic()
        for i,h in enumerate(self.hands):
            col=INK[i]
            x=34 if not i else 1010
            if h.tip is not None:
                xy,k=project([h.tip]);pt=tuple(xy[0])
                cv2.circle(canvas,pt,12+int(h.pressure*8),col,2,cv2.LINE_AA)
                cv2.circle(canvas,pt,3,WHITE,-1,cv2.LINE_AA)
            status=('OFFLINE' if now-h.last_seen>TIMEOUT else 'SHOW SPHERE' if h.tip is None
                    else 'DRAWING' if h.current is not None else 'READY')
            text('MOVE 0'+str(i+1),x,42,col,.58,2)
            text(status,x+100,42,WHITE,.50)
            cv2.line(canvas,(x,57),(x+225,57),(58,61,64),2)
            if h.pressure: cv2.line(canvas,(x,57),(x+int(h.pressure*225),57),col,2)
        text('AIR PAINT   /   '+('ORBIT' if self.orbit else 'FRONT'),552,43,WHITE,.55)
        if not paths:
            text('Hold a trigger and move the lit sphere',401,356,WHITE,.71)
            text('PS Eye on     /     Both wands can draw at once',440,391,GRAY,.49)
        cv2.rectangle(canvas,(0,658),(WIDTH,HEIGHT),(18,19,21),-1)
        text('T   Draw     Square   Undo     Cross   Clear hand     Triangle   Orbit     Circle   Save',36,696,WHITE,.53)
        text(self.message if now<self.until else str(sum(len(h.strokes) for h in self.hands))+' strokes',968,696,GRAY,.5)
        return canvas

