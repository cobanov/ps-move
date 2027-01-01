import unittest
from src.core.move import Power

class TestTimer(unittest.TestCase):
    def test_rest_and_wake(self):
        timer=Power()
        timer.observe(10,True,False)
        timer.observe(69,True,False)
        self.assertFalse(timer.idle)
        timer.observe(70,True,False)
        self.assertTrue(timer.idle)
        timer.observe(71,False,False)
        self.assertTrue(timer.idle)
        timer.observe(75,True,False)
        timer.observe(140,True,False)
        self.assertTrue(timer.idle)
        timer.observe(141,True,True)
        self.assertFalse(timer.idle)

    def test_disable(self):
        timer=Power()
        timer.delay=0
        timer.observe(10,True,False)
        timer.observe(900,True,False)
        self.assertFalse(timer.idle)


class RecordedMotion(unittest.TestCase):
    def test_small_motion_and_pickup(self):
        import json
        from pathlib import Path
        # Measured accelerometer readings, no button, address or image data.
        for name,expected in [('after',True),('pickup',False)]:
            rows=json.loads(Path(__file__).with_name(name+'-accel.json').read_text())
            timer=Power()
            for t,a in rows[:18]:timer.observe(t,True,False,a)
            timer.idle=True
            for t,a in rows[18:]:
                timer.observe(t,False,False,a)
            self.assertEqual(timer.idle,expected,name)
