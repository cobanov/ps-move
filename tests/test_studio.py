"""Run with python -B -m unittest discover -s tests. Never opens a device."""
import asyncio
from contextlib import redirect_stdout
import io
import json
import math
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch, MagicMock

from src.bridge import dashboard
from src.core import move
from src.bluetooth import pair
from src.tracking import optical
from src.bridge.osc_bridge import Bridge
from src.tracking.orientation import Tracker, product, IDENTITY

# Separate measurements from Move 01. Only the numeric fields under test.
OBS = dict(timestamp=722731.484, uv=[0.4927855133,0.4737685672],
           position=[-0.0048518457,0.0142482934,0.4983489340],diameter=38.19,quality=.983)
QUAT = [0.6779340810570756,-0.4710692383173344,-0.19513326602012648,-0.5295490184531965]

class TrackingTests(unittest.TestCase):
    def test_expiry(self):
        t=OBS['timestamp']
        self.assertIs(optical.fresh(OBS,t+.099),OBS)
        self.assertIsNone(optical.fresh(OBS,t+.101))
        self.assertIsNone(optical.fresh(OBS,t-.001))

    def test_full_recenter(self):
        t=Tracker()
        t.raw=QUAT
        t.recenter('pose')
        self.assertLess(math.dist(product(t.reference,QUAT),IDENTITY),1e-9)

    def test_osc_gates(self):
        b=Bridge.__new__(Bridge)
        b.live=set()
        out=[]
        b.transmit=lambda slot,values:out.append(values)
        sample=dict(frame=1,timestamp=OBS['timestamp'],trigger=0,buttons={},battery=None,
                    accel=None,gyro=None,mag=None,quat=None,optical=OBS)
        b.frame(0,sample,False,0)
        self.assertEqual(out[-1]['tracked'],1)
        self.assertEqual(out[-1]['pose_valid'],0)
        self.assertNotIn('pose',out[-1])
        sample['quat']=QUAT
        b.frame(0,sample,True,0)
        self.assertEqual(out[-1]['pose_valid'],1)
        self.assertEqual(out[-1]['pose'],[*OBS['position'],*QUAT])
        sample['optical']=None
        b.frame(0,sample,True,0)
        self.assertEqual(out[-1]['pose_valid'],0)
        self.assertNotIn('pose_frame',out[-1])
        b.sync(set())
        self.assertEqual(out[-1]['pose_valid'],0)

    def test_calibration_disabled(self):
        with self.assertRaises(ValueError):
            optical.Eye().command('calibrate',{'id':0,'value':.5})

class StorageTests(unittest.TestCase):
    def setUp(self):
        box=tempfile.TemporaryDirectory()
        self.addCleanup(box.cleanup)
        self.root=Path(box.name)
        p=patch.object(move,'ROOT',self.root)
        p.start()
        self.addCleanup(p.stop)

    def test_corruption_preserved(self):
        file=self.root/'.slots.json'
        for text in ('', '[]','{"a": 0,"b": 0}','{"a":-1}'):
            file.write_text(text)
            with self.assertRaisesRegex(RuntimeError,'Restore'):
                move.Hub()
            self.assertEqual(text,file.read_text())

    def test_interrupted_assignment(self):
        h=move.Hub()
        h.assign_slot('a')
        with patch.object(Path,'replace',side_effect=OSError('write interrupted')):
            with self.assertRaises(OSError):h.assign_slot('b')
        self.assertEqual(h.slots,{'a':0})
        self.assertEqual(move.Hub().slots,h.slots)

    def test_stalled_handle_only(self):
        h=move.Hub()
        h.signature=[('first',True),('second',True)]
        silent,healthy=MagicMock(),MagicMock()
        silent.last=time.monotonic()-9
        healthy.last=time.monotonic()
        h.devices={0:silent,1:healthy}
        h.source={0:0,1:1}
        with patch.object(move,'controller_links',return_value=h.signature),patch.object(move,'connect_by_id',return_value=None) as connect:
            h.scan()
            h.scan()
            connect.assert_called_once_with(0)
        healthy.close.assert_not_called()
        silent.close.assert_called_once()
        self.assertIs(h.devices[1],healthy)

class TransportTests(unittest.TestCase):
    def test_shared_encoding(self):
        cache=dashboard.Encoder()
        data={'ready':True}
        with patch.object(json,'dumps',wraps=json.dumps) as dumps:
            cache.encode(data)
            cache.encode(data)
            self.assertEqual(dumps.call_count,1)
            cache.encode(data.copy())
            self.assertEqual(dumps.call_count,2)

    def test_rejected_requests(self):
        self.assertIn('Unknown',asyncio.run(dashboard.request_command({})))
        with patch.object(dashboard.commands,'put_nowait',side_effect=dashboard.queue.Full):
            self.assertIn('busy',asyncio.run(dashboard.request_command({'action':'eye'})))

    def test_bluetooth_cleanup(self):
        # Exercise Windows API return codes without calling Windows or opening a radio.
        with patch.object(pair,'bt') as api,redirect_stdout(io.StringIO()):
            api.BluetoothIsConnectable.side_effect=[0,1]
            api.BluetoothIsDiscoverable.side_effect=[0,0]
            self.assertEqual(pair.with_radio(None,lambda:0),3)
            api.BluetoothEnableDiscovery.assert_called_with(None,0)
            api.BluetoothEnableIncomingConnections.assert_called_with(None,0)
        with patch.object(pair,'bt') as api,redirect_stdout(io.StringIO()):
            api.BluetoothIsConnectable.return_value=1
            api.BluetoothIsDiscoverable.return_value=1
            for code in (0,1,2):
                self.assertEqual(pair.with_radio(None,lambda:code),code)
            api.BluetoothEnableDiscovery.assert_not_called()
            api.BluetoothEnableIncomingConnections.assert_not_called()

