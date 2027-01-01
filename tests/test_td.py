"""Test the Text DAT's time gate with a real recorded position and rotation."""
import ast
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

class Output:
    def __init__(self):
        self.channels={}
        self.inputs=[SimpleNamespace(chans=lambda:self.channels.values(),numSamples=1)]
    def feed(self,name,x):
        class Channel(list):
            pass
        channel=Channel([x])
        channel.name='/move/0/'+name
        self.channels[name]=channel
    def clear(self):
        self.values={}
    def appendChan(self,key):
        self.values[key]=[None]
        return self.values[key]

class TestPoseGate(unittest.TestCase):
    def test_timeout(self):
        code=(Path(__file__).resolve().parents[1]/'examples/touchdesigner/touchdesigner.py').read_text('utf8')
        body=next(n.value.value for n in ast.parse(code).body if isinstance(n,ast.Assign)
                  and isinstance(n.targets[0],ast.Attribute) and n.targets[0].attr=='text')
        context={'absTime':SimpleNamespace(frame=0)}
        exec(body,context)
        cook=context['onCook']
        op=Output()
        for name in ('connected','frame','pose_valid','pose_frame'):op.feed(name,1)
        pos=[-.0048518457,.0142482934,.4983489340]
        rotation=[.6779340810570756,-.4710692383173344,-.19513326602012648,-.5295490184531965]
        for i,x in enumerate(pos+rotation):op.feed('pose'+str(i),x)
        with patch('time.monotonic',side_effect=[0,.05,.151,.19,.20,.21]):
            cook(op)
            self.assertEqual(op.values['move1_valid'],[1])
            self.assertEqual(op.values['move1_z'],[pos[-1]])
            cook(op)
            self.assertEqual(op.values['move1_valid'],[1])
            cook(op)
            self.assertEqual(op.values['move1_valid'],[0])
            self.assertNotIn('move1_z',op.values)
            self.assertEqual(op.values['move1_live'],[0])
            op.feed('frame',2)
            cook(op)
            self.assertEqual(op.values['move1_live'],[1])
            self.assertEqual(op.values['move1_valid'],[0])
            self.assertNotIn('move1_z',op.values)
            op.feed('pose_frame',2)
            cook(op)
            self.assertEqual(op.values['move1_valid'],[1])
            op.feed('pose_valid',0)
            cook(op)
            self.assertEqual(op.values['move1_valid'],[0])

