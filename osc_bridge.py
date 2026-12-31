"""OSC output with stable numeric slots. Multi-value paths are in xyz and wxyz order."""
from pythonosc.udp_client import SimpleUDPClient
from pythonosc.osc_bundle_builder import OscBundleBuilder, IMMEDIATELY
from pythonosc.osc_message_builder import OscMessageBuilder

class Bridge:
    def __init__(self, host='127.0.0.1', port=9000):
        self.client = SimpleUDPClient(host,port)
        self.live = set()
        self.sent = 0
        self.error = ''

    def transmit(self, idx, values):
        bundle = OscBundleBuilder(IMMEDIATELY)
        for name, value in values.items():
            if value is None:
                continue
            msg = OscMessageBuilder(address=f'/move/{idx}/{name}')
            for v in (value if isinstance(value,(list,tuple)) else [value]):
                msg.add_arg(v)
            bundle.add_content(msg.build())
        try:
            self.client.send(bundle.build())
            self.error = ''
            self.sent += 1
        except OSError as exc:
            self.error = str(exc)

    def frame(self, idx, sample, calibrated, hz):
        values = {'connected':1,'idle':int(sample.get('idle',False)), 'hz':float(hz),'frame':sample['frame'],
                  'trigger':sample['trigger']/255., 'trigger_raw':sample['trigger'],
                  'battery':sample['battery'],'calibrated':int(calibrated),
                  'accel' if calibrated else 'accel_raw':sample['accel'],
                  'gyro' if calibrated else 'gyro_raw':sample['gyro'],
                  'mag':sample['mag'], 'quat':sample['quat']}
        obs=sample.get('optical')
        values['tracked']=int(obs is not None)
        values['pose_valid']=int(obs is not None and bool(sample.get('quat')))
        if obs:
            values.update(position=obs['position'],uv=obs['uv'],diameter=obs['diameter'],
                          optical_quality=obs['quality'],
                          optical_age_ms=float(1000*(sample['timestamp']-obs['timestamp'])))
            if sample.get('quat'):
                values['pose_frame']=sample['frame']
                values['pose']=[*obs['position'],*sample['quat']]
        if sample.get('tracking'):
            tr=sample['tracking']
            values.update({'gyro_bias_dps':tr['biasDps'],'still':int(tr['still']),
                           'bias_ready':int(tr['ready']),'centers':tr['centers']})
        values.update({'button/'+k:v for k,v in sample['buttons'].items()})
        self.transmit(idx,values)
        self.live.add(idx)

    def heartbeat(self, devices):
        for idx, device in devices.items():
            active=device.live
            status={'usb':int(not device.bt),'connected':int(active)}
            if not active:
                status.update(idle=0,tracked=0,pose_valid=0)
            self.transmit(idx,status)
        for idx in getattr(self,'known',set()) - set(devices):
            self.transmit(idx,{'usb':0, 'connected':0,'idle':0,'tracked':0,'pose_valid':0})
        self.known = set(devices)

    def sync(self, active):
        for idx in self.live - active:
            self.transmit(idx,{'connected':0,'idle':0,'tracked':0,'pose_valid':0})
            self.live.discard(idx)

