"""Pair one USB ZCM1 using Sony feature reports and the Windows Bluetooth API.
Only the address read from this controller can be selected. No device removal.
"""
import ctypes as c
from ctypes import wintypes as w
import time, sys, uuid, winreg
import hid

D, H, A = w.DWORD, w.HANDLE, c.c_ulonglong
class Radio(c.Structure):
    _fields_=[('size',D),('addr',A),('name',c.c_wchar*248),('cls',D),('sub',w.WORD),('vendor',w.WORD)]
class Device(c.Structure):
    _fields_=[('size',D),('addr',A),('cls',D),('connected',D),('remembered',D),('auth',D),
              ('seen',w.WORD*8),('used',w.WORD*8),('name',c.c_wchar*248)]
class Search(c.Structure):
    _fields_=[('size',D),('auth',D),('remembered',D),('unknown',D),('connected',D),
              ('inquiry',D),('timeout',c.c_ubyte),('radio',H)]

bt = c.WinDLL('bthprops.cpl',use_last_error=True)
ref = c.byref
bt.BluetoothFindFirstRadio.restype=H
bt.BluetoothFindFirstDevice.restype=H
hid_guid = c.create_string_buffer(uuid.UUID('00001124-0000-1000-8000-00805f9b34fb').bytes_le)
def get_radio():
    h = H()
    finder = bt.BluetoothFindFirstRadio(ref(D(4)),ref(h))
    if not finder:
        raise c.WinError(c.get_last_error())
    try:
        extra = H()
        if bt.BluetoothFindNextRadio(H(finder),ref(extra)):
            c.windll.kernel32.CloseHandle(extra)
            raise RuntimeError('Multiple radios found. No pairing changes made.')
    finally:
        bt.BluetoothFindRadioClose(H(finder))
    info = Radio(c.sizeof(Radio))
    err = bt.BluetoothGetRadioInfo(h,ref(info))
    if err:
        raise c.WinError(err)
    return h,info.addr

def usb(host,write=False):
    matches = [x for x in hid.enumerate(0x054c,0x03d5) if x['usage_page']==0xff02 and b'vid_054c&pid_03d5' in x['path'].lower()]
    if len(matches)!=1:
        raise RuntimeError('Connect exactly one USB ZCM1. Found '+str(len(matches)))
    dev = hid.device()
    dev.open_path(matches[0]['path'])
    try:
        r = bytes(dev.get_feature_report(4,16))
        if len(r)!=16 or r[0]!=4 or not any(r[1:7]):
            raise RuntimeError('Invalid controller feature report')
        target = int.from_bytes(r[1:7],'little')
        dest = host.to_bytes(6,'little')
        if write and r[10:16]!=dest:
            dev.send_feature_report(b'\x05'+dest+bytes(16))
            time.sleep(.25)
            r = bytes(dev.get_feature_report(4,16))
        print('Host address on wand verified:',r[10:16]==dest,flush=True)
        if write and r[10:16]!=dest:
            raise RuntimeError('Controller did not store new host')
        return target
    finally:
        dev.close()

def find(h,target,inquiry):
    query=Search(c.sizeof(Search),1,1,1,1,inquiry,2,h)
    device=Device(c.sizeof(Device))
    first=bt.BluetoothFindFirstDevice(ref(query),ref(device))
    if first:
        try:
            while True:
                if device.addr == target:
                    return device
                if not bt.BluetoothFindNextDevice(H(first),ref(device)):
                    break
        finally:
            bt.BluetoothFindDeviceClose(H(first))

def pair(h,host,target):
    def hid_enabled(device):
        # Check the installed service list before requesting HID registration.
        count = D(32)
        services = (c.c_ubyte * (16*count.value))()
        err = bt.BluetoothEnumerateInstalledServices(h,ref(device),ref(count),ref(services))
        return err == 0 and any(bytes(services[i*16:i*16+16]) == hid_guid.raw[:16] for i in range(count.value))
    def reconnect():
        key=rf'SYSTEM\CurrentControlSet\Services\HidBth\Parameters\Devices\{host:012x}{target:012x}'
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE,key,0,winreg.KEY_READ) as k:
                if winreg.QueryValueEx(k,'VirtuallyCabled')[0]==1:
                    return True
        except OSError:
            pass
        try:
            with winreg.CreateKeyEx(winreg.HKEY_LOCAL_MACHINE,key,0,winreg.KEY_SET_VALUE) as k:
                winreg.SetValueEx(k,'VirtuallyCabled',0,winreg.REG_DWORD,1)
            print('Move reconnect setting written.',flush=True)
            return True
        except PermissionError:
            print('Admin permission required for Move reconnect setting.',flush=True)
            return False
    def opened():
        addr = f'{target:012x}'
        for x in hid.enumerate(0x054c,0x03d5):
            serial = (x.get('serial_number') or '').lower().replace(':','').replace('-','')
            path = x['path'].lower()
            if b'vid_054c&pid_03d5' in path:
                continue
            if x['usage_page']==1 and (serial == addr or addr.encode() in path):
                return True
        return False
    def stable():
        if not opened():
            return False
        print('Move HID enumerated. Checking stability...',flush=True)
        for _ in range(60):
            time.sleep(.2)
            if not opened():
                print('Move HID dropped during verification.',flush=True)
                return False
        return True
    def stable_result():
        if not reconnect():
            print('Move HID present, but the reconnect setting needs administrator access.')
            return 2
        print('Move HID present for 12 seconds. Check live reports in the dashboard.',flush=True)
        return 0

    def search():
        print('For wireless use unplug the cable if charged, then tap PS repeatedly.',flush=True)
        end=time.monotonic()+100
        last=None
        attempt=0
        while time.monotonic()<end:
            if stable():
                return stable_result()
            device=Device(c.sizeof(Device))
            device.addr=target
            if bt.BluetoothGetDeviceInfo(h,ref(device))!=0:
                device=find(h,target,attempt%80==0)
            attempt+=1
            state=(device.name,device.connected,device.remembered) if device else 'Waiting for wand'
            if state!=last:
                print(state,flush=True)
                last=state
            if device and device.connected:
                reconnect()
                err=0 if hid_enabled(device) else bt.BluetoothSetServiceState(h,ref(device),ref(hid_guid),D(1))
                print('Enable Move HID service:',err,flush=True)
                if err == 0 or hid_enabled(device):
                    time.sleep(.45)
                    if stable():
                        return stable_result()
                time.sleep(.3)
            time.sleep(.075)
        print('No stable Bluetooth HID connection. Check the red light and Windows HID events.')
        return 1

    return with_radio(h,search)

def with_radio(h,search):
    incoming=bool(bt.BluetoothIsConnectable(h))
    discover=bool(bt.BluetoothIsDiscoverable(h))
    changed_in=changed_discover=False
    try:
        if not incoming:
            changed_in=bool(bt.BluetoothEnableIncomingConnections(h,1))
            if not changed_in:raise c.WinError(c.get_last_error())
        if not discover:
            changed_discover=bool(bt.BluetoothEnableDiscovery(h,1))
            if not changed_discover:raise c.WinError(c.get_last_error())
        result=search()
    finally:
        ok_vis=not changed_discover or bool(bt.BluetoothEnableDiscovery(h,0))
        ok_in=not changed_in or bool(bt.BluetoothEnableIncomingConnections(h,0))
        vis=bool(bt.BluetoothIsDiscoverable(h))==discover
        inc=bool(bt.BluetoothIsConnectable(h))==incoming
        print('Visibility restored:',vis,'Incoming connections restored:',inc,flush=True)
        if not ok_vis or not ok_in:
            print('Windows rejected a Bluetooth restore request.',flush=True)
    return result if vis and inc and ok_vis and ok_in else 3

if __name__=='__main__':
    if '--log' in sys.argv:
        from pathlib import Path
        sys.stdout=sys.stderr=open(Path(__file__).with_name('pair.log'),'w',buffering=1)
    handle,host = get_radio()
    try:
        print('Radio connectable, discoverable:',bt.BluetoothIsConnectable(handle),bt.BluetoothIsDiscoverable(handle))
        if '--slot' in sys.argv:
            import os,json,hashlib
            from pathlib import Path
            slot=int(sys.argv[sys.argv.index('--slot')+1])
            slots=json.loads(Path(__file__).with_name('.slots.json').read_text())
            found=[int(f.stem.replace('_',''),16) for f in (Path(os.environ['APPDATA'])/'.psmoveapi').glob('*.calibration')
                   if slots.get(hashlib.sha256(f.stem.replace('_',':').encode()).hexdigest())==slot]
            if len(found)!=1:
                raise RuntimeError('No matching local Move calibration')
            target=found[0]
        else:
            if '--pair' in sys.argv:
                from move import Hub
                hub=Hub()
                try:
                    hub.scan()  # Load factory calibration before USB is unplugged.
                    if not any(not d.bt and d.model==1 and d.cal for d in hub.devices.values()):
                        raise RuntimeError('Could not load factory calibration over USB')
                finally:
                    hub.close()
            target=usb(host,'--pair' in sys.argv)
        if '--pair' in sys.argv:
            sys.exit(pair(handle,host,target))
    finally:
        c.windll.kernel32.CloseHandle(handle)






