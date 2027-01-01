"""Local PS Move API 4.0.12 bindings. Use one Hub per process."""
import ctypes as c
import hashlib
import json
import math
import time
import tempfile
from collections import deque
from pathlib import Path
import hid
from src import ROOT
from src.tracking.orientation import Tracker

DLL = next((ROOT / 'vendor').rglob('psmoveapi.dll'))
lib = c.CDLL(str(DLL))
P, I, B, F = c.c_void_p, c.c_int, c.c_ubyte, c.c_float

def bind(name, result, *args):
    f = getattr(lib, 'psmove_' + name)
    f.restype, f.argtypes = result, args
    globals()[name] = f

bind('init', I, I)
bind('set_remote_config', None, I)
bind('count_connected', I)
bind('connect_by_id', P, I)
bind('get_serial', P, P)
for name in ['connection_type','get_model','poll','get_buttons','get_trigger','get_battery',
             'has_calibration','update_leds']:
    bind(name, I, P)
for name in ['free_mem','disconnect']:
    bind(name, None, P)
bind('set_leds', None, P, B, B, B)
bind('set_rumble', None, P, B)
for name in ['get_accelerometer_frame','get_gyroscope_frame']:
    bind(name, None, P, I, *([c.POINTER(F)] * 3))
for name in ['get_magnetometer','get_accelerometer','get_gyroscope']:
    bind(name, None, P, *([c.POINTER(I)] * 3))
if not init(0x04000c):
    raise RuntimeError('PS Move API version mismatch')
set_remote_config(1)
BUTTONS = dict(triangle=4, circle=5, cross=6, square=7, select=8, start=11, ps=16, move=19, t=20)
BATTERY = {0:'<20%', 1:'20–39%', 2:'40–59%', 3:'60–79%', 4:'80–99%', 5:'100%', 238:'Charging',239:'Full'}
COLORS = ['#3bd5ee','#ff7e57','#bb96ff','#dded69']
def paths():
    return sorted(d['path'] for d in hid.enumerate(0x054c) if d['product_id'] in (0x03d5,0x0c5e))

def controller_links():
    """Check whether Windows still lists a powered-down paired HID device.

    The 4.0.12 DLL sorts by serial if both serials exist, otherwise by path.
    Keep offline slots in the index so the following active wand is still opened.
    """
    from functools import cmp_to_key
    from src.bluetooth.pair import get_radio, Device, bt, ref
    devices = [x for x in hid.enumerate(0x054c) if x['product_id'] in (0x03d5,0x0c5e)
               and b'&col01#' in x['path'].lower()]
    def compare(a,b):
        k='serial_number' if a.get('serial_number') and b.get('serial_number') else 'path'
        return int(a[k]>b[k])-int(a[k]<b[k])
    devices.sort(key=cmp_to_key(compare))
    radio = None
    links = []
    try:
        for dev in devices:
            serial=dev['serial_number'] or ''
            online=None
            if len(serial)==12 and b'00001124' in dev['path']:
                try:
                    if radio is None:
                        radio,_=get_radio()
                    info=Device(c.sizeof(Device))
                    info.addr=int(serial,16)
                    if not bt.BluetoothGetDeviceInfo(radio,ref(info)):
                        online=bool(info.connected)
                except (OSError, RuntimeError, ValueError):
                    pass
            links.append((dev['path'],online))
    finally:
        if radio:
            c.windll.kernel32.CloseHandle(radio)
    return links

def vector(fn, handle, kind=I, size=3, args=()):
    v = [kind() for _ in range(size)]
    fn(handle, *args, *(c.byref(x) for x in v))
    result = [x.value for x in v]
    return result if all(map(math.isfinite, result)) else None

class Power:
    """Wake from a sustained tilt or lift. Brief desk vibrations are ignored."""
    TILT_COS=math.cos(math.radians(28))
    HOLD=.14
    LIFT_G=.14

    def __init__(self):
        self.delay=60
        self.wake()

    def wake(self):
        self.idle=False
        self.since=None
        self.unsteady=None
        self.baseline=None
        self.reset_motion()

    def reset_motion(self):
        self.last=None
        self.tilt=None
        self.samples=deque()

    def pickup(self,now,accel):
        if not accel or not self.baseline:
            self.reset_motion()
            return False
        if self.last is None or now-self.last>.080:
            self.reset_motion()
        self.last=now
        norm=math.hypot(*accel)
        gravity=math.hypot(*self.baseline)
        dot=sum(a*b for a,b in zip(accel,self.baseline))
        # Direction of gravity rejects yaw drift. Acceleration alone cannot
        # distinguish a tilt from a sustained lateral force.
        if .65<norm<1.35 and dot<norm*gravity*self.TILT_COS:
            if self.tilt is None:self.tilt=now
            if now-self.tilt>=self.HOLD:return True
        else:
            self.tilt=None
        # For a lift with little rotation, require sustained acceleration.
        # Clip impacts so a single large spike cannot wake a resting wand.
        self.samples.append((now,max(-.30,min(.30,norm-gravity))))
        while len(self.samples)>1 and now-self.samples[1][0]>=self.HOLD:
            self.samples.popleft()
        if len(self.samples)<5 or now-self.samples[0][0]<self.HOLD:return False
        return abs(sum(v for _,v in self.samples)/len(self.samples))>=self.LIFT_G

    def observe(self,now,quiet,pressed,accel=None):
        if not self.delay or pressed:
            self.wake()
        elif self.idle:
            if self.pickup(now,accel):self.wake()
        elif not quiet:
            if self.unsteady is None:self.unsteady=now
            # A desk bump can spoil the tracker's 1.6 s quiet window.
            if self.since is not None and (now-self.unsteady>=2.1 or self.pickup(now,accel)):
                self.wake()
        else:
            self.unsteady=None
            if self.since is None:self.since=now
            if accel:
                self.baseline=tuple(.94*b+.06*a for a,b in zip(accel,self.baseline or accel))
            if now-self.since>=self.delay:
                self.idle=True
                self.reset_motion()

class Wand:
    def __init__(self, handle, slot):
        self.power=Power()
        self.opened = time.monotonic()
        self.presses = dict.fromkeys(BUTTONS,0)
        self.previous_buttons = 0
        self.h = handle
        self.slot = slot
        self.model = get_model(handle)
        self.bt = connection_type(handle) == 0
        self.cal = bool(has_calibration(handle))
        self.hz = 0
        self.times = deque()
        self.last = self.stop = self.sent = 0
        self.color = COLORS[slot % len(COLORS)] if self.bt else '#000000'
        self.output = 'Pending'
        self.data = None
        self.frames = 0
        self.stats = {'buttons':[], 'trigger':None, 'ranges':{}}
        self.tracker=Tracker() if self.bt and self.cal else None

    def read(self):
        h = self.h
        seq=poll(h) if self.bt else 0
        if not seq:
            return None
        now = time.monotonic()
        self.frames += 1
        self.last = now
        self.times.append(now)
        while self.times and self.times[0] < now-1:
            self.times.popleft()
        dt = now - self.times[0]
        self.hz = round((len(self.times)-1)/dt,1) if dt > 0.3 else 0
        buttons = get_buttons(h)
        rising = buttons & ~self.previous_buttons
        self.previous_buttons = buttons
        if rising:
            for key, bit in BUTTONS.items():
                if rising & (1 << bit):
                    self.presses[key] += 1
        trigger = get_trigger(h)
        battery = get_battery(h)
        q=None
        if self.cal:
            halves=[(vector(get_accelerometer_frame,h,F,args=(i,)),
                     vector(get_gyroscope_frame,h,F,args=(i,))) for i in (0,1)]
            accel,gyro=halves[-1]
            if self.tracker and all(a and g for a,g in halves):
                q=self.tracker.update(now,seq-1,halves,buttons)
        else:
            accel,gyro=vector(get_accelerometer,h),vector(get_gyroscope,h)
        if q and not 0.98 <= math.hypot(*q) <= 1.02:
            q = None
        self.data = dict(
            timestamp=now, session=self.opened, presses=self.presses.copy(), frame=self.frames, accel=accel,gyro=gyro,
            tracking=self.tracker.status() if self.tracker else None,
            mag=vector(get_magnetometer,h) if self.model == 1 else None,
            quat=q, trigger=trigger, battery=battery, batteryText=BATTERY.get(battery,'Unknown'),
            buttons={key: int(bool(buttons & (1 << bit))) for key,bit in BUTTONS.items()})
        before=self.power.idle
        self.power.observe(now,self.tracker and self.tracker.still,buttons or trigger>32,accel)
        self.data['idle']=self.power.idle
        if before!=self.power.idle:
            self.drive(True)
        s = self.stats
        s['buttons'] = sorted(set(s['buttons']) | {k for k,v in self.data['buttons'].items() if v})
        a,b = s['trigger'] or (trigger,trigger)
        s['trigger'] = [min(a,trigger),max(b,trigger)]
        for name in ('accel','gyro','mag','quat'):
            vals = self.data[name]
            if vals:
                prev = s['ranges'].get(name,zip(vals,vals))
                s['ranges'][name] = [[min(a,v),max(b,v)] for (a,b),v in zip(prev,vals)]
        return self.data

    def drive(self, force=False):
        now = time.monotonic()
        if self.stop and now >= self.stop:
            self.stop = 0
            force = True
        if force or now-self.sent > 1.0:
            set_leds(self.h,*(bytes(3) if self.power.idle else bytes.fromhex(self.color[1:])))
            set_rumble(self.h,170 if self.stop else 0)
            result = update_leds(self.h)
            if result != 2:
                self.output = 'Write OK' if result == 1 else 'Write failed'
            self.sent = now

    def command(self, action, value=None):
        if action == 'color' and isinstance(value,str) and len(value)==7 and value.startswith('#'):
            if len(bytes.fromhex(value[1:])) != 3:
                raise ValueError('Invalid RGB')
            self.color = value
        elif action == 'pulse':
            self.stop = time.monotonic()+0.35
        elif action == 'center' and self.tracker and self.live:
            self.tracker.recenter('pose' if value=='pose' else 'heading')
            if self.power.idle:
                self.power.wake()
                self.drive(True)
            return
        else:
            raise ValueError('Unavailable command')
        self.power.wake()
        self.drive(True)

    @property
    def live(self):
        return self.last > 0 and time.monotonic()-self.last < 0.55

    def snapshot(self):
        return dict(id=self.slot,model='ZCM'+str(self.model),link='Bluetooth' if self.bt else 'USB',
                    calibrated=self.cal,output=self.output,color='#000000' if self.power.idle else self.color,
                    idle=self.power.idle,pulse=self.stop>0,
                    hz=self.hz if self.live else 0, data=self.data if self.live else None,
                    frames=self.frames,stats=self.stats)

    def close(self):
        try:
            self.stop = 0
            self.color = '#000000'
            self.drive(True)
        finally:
            disconnect(self.h)

class Hub:
    """Call scan periodically and poll frequently. Each yielded pair is (slot, actual report)."""
    def __init__(self):
        self.devices = {}
        self.signature = None
        self.retry = {}
        self.source = {}
        self.error = ''
        self.file = ROOT / '.slots.json'
        try:
            self.slots = json.loads(self.file.read_text('utf8')) if self.file.exists() else {}
            if (not isinstance(self.slots,dict) or
                any(type(x) is not int for x in self.slots.values()) or
                sorted(self.slots.values()) != list(range(len(self.slots)))):
                raise ValueError('Invalid slot numbers')
        except (OSError,ValueError) as exc:
            raise RuntimeError('Cannot read .slots.json. Restore a valid backup and restart Move Studio. Original preserved.') from exc

    def assign_slot(self,key):
        if key in self.slots:
            return self.slots[key]
        updated = {**self.slots,key:len(self.slots)}
        with tempfile.NamedTemporaryFile(mode='w',encoding='utf8',dir=self.file.parent,
                                         prefix='.slots-',suffix='.tmp',delete=False) as out:
            tmp=Path(out.name)
            json.dump(updated,out)
        try:
            tmp.replace(self.file)
        finally:
            tmp.unlink(missing_ok=True)
        self.slots=updated
        return updated[key]

    def scan(self):
        sig = controller_links()
        now = time.monotonic()
        retained = {}
        changed = sig != self.signature
        if changed:
            retained = {i:d for i,d in self.devices.items() if d.bt and d.live}
            for slot,d in self.devices.items():
                if slot not in retained:
                    d.close()
            self.devices = {}
            self.source.clear()
            self.retry.clear()
            self.signature = sig
            count = count_connected()
            targets = [i for i in range(count) if len(sig)!=count or sig[i][1] is not False]
        else:
            # Reopen only a silent Bluetooth handle, leaving the other hand untouched.
            for slot,d in list(self.devices.items()):
                if d.bt and now - (d.last or d.opened) >= 4:
                    index = self.source.pop(slot)
                    self.devices.pop(slot).close()
                    self.retry[index] = now
            targets = [i for i,due in self.retry.items() if now >= due]
            if not targets:
                return
        try:
            for i in targets:
                h = connect_by_id(i)
                if not h:
                    self.retry[i] = now+12
                    continue
                self.retry.pop(i,None)
                try:
                    ptr = get_serial(h)
                    try:
                        serial = c.string_at(ptr) if ptr else b''
                    finally:
                        if ptr:free_mem(ptr)
                    key = hashlib.sha256(serial.lower()).hexdigest() if serial else 'index'+str(i)
                    slot = self.assign_slot(key)
                    bluetooth = connection_type(h)==0
                    if slot in self.devices:
                        if not bluetooth or self.devices[slot].bt:
                            continue
                        self.devices.pop(slot).close()
                    if bluetooth and slot in retained:
                        self.devices[slot] = retained.pop(slot)
                    else:
                        self.devices[slot] = Wand(h,slot)
                        h = None  # Wand now owns the handle.
                    self.source[slot] = i
                finally:
                    if h:disconnect(h)
        finally:
            for d in retained.values():
                d.close()
        self.error = ''
        if self.retry:
            self.error = 'Waiting for Move input. Check power and press PS briefly.'
        elif sig and not self.devices:
            self.error = 'No live Move input. Press PS on a charged controller.'

    def poll(self):
        for idx, device in self.devices.items():
            device.drive()
            for _ in range(12):
                report = device.read()
                if not report:
                    break
                yield idx,report
    def close(self):
        for d in self.devices.values():
            d.close()
        self.devices.clear()
        self.source.clear()
        self.retry.clear()
        self.signature = None

if __name__ == '__main__':
    hub = Hub()
    try:
        hub.scan()
        print('HID collections:',len(paths()), 'Move devices:',len(hub.devices),hub.error)
        for d in hub.devices.values():
            print(d.snapshot())
    finally:
        hub.close()

