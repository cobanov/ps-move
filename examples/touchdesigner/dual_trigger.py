"""Run in a Text DAT alongside the existing MOVE_POSE and MOVE operators.
One receiver serves both hands. No camera, pip packages or second socket.
"""
network = me.parent()
if not network.op('MOVE_POSE'):
    raise RuntimeError('Run touchdesigner.py in this network first')
source = network.op('move_demo_callbacks') or network.create(textDAT, 'move_demo_callbacks')
target = network.op('move_demo') or network.create(scriptTOP, 'move_demo')
source.text = r"""
import numpy as np
y, x = np.ogrid[-180:180,-320:320]
distance = np.hypot(x,y)
image = np.zeros((360,640,4),np.float32)
image[:,:,3] = 1.0

def onGetCookLevel(scriptOp):
    return CookLevel.WHEN_USED

def onCook(scriptOp):
    tick = absTime.frame
    state = scriptOp.parent().op('MOVE_POSE')
    a,b = float(state['move1_trigger']),float(state['move2_trigger'])
    light = np.clip(38 + a*124 - distance,0,1)
    color = (1-b)*np.array([.12,.89,.80]) + b*np.array([1.,.14,.42])
    image[:,:,:3] = .025 + light[:,:,None]*(color-.025)
    scriptOp.copyNumpyArray(image)
"""
target.par.callbacks = source
target.nodeX = network.op('MOVE_POSE').nodeX + 220
target.nodeY = network.op('MOVE_POSE').nodeY
source.nodeX,source.nodeY = target.nodeX,target.nodeY-160
target.viewer = True
