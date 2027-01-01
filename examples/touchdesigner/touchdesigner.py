"""Run once in a Text DAT. MOVE keeps raw channels. Use MOVE_POSE for games."""
network = me.parent()
receiver = network.op('move_osc')
if receiver is None:
    receiver = network.create(oscinCHOP,'move_osc')
    receiver.par.port = 9000
receiver.par.active = True
output = network.op('MOVE') or network.create(nullCHOP,'MOVE')
output.inputConnectors[0].connect(receiver)
output.nodeX = receiver.nodeX + 180
output.nodeY = receiver.nodeY

# Keep the existing raw output unchanged. Only the guarded output expires poses.
safe = network.op('MOVE_POSE') or network.create(scriptCHOP,'MOVE_POSE')
safe.inputConnectors[0].connect(output)
safe.nodeX, safe.nodeY = output.nodeX + 180, output.nodeY
callbacks = network.op('move_pose_callbacks') or network.create(textDAT,'move_pose_callbacks')
callbacks.nodeX, callbacks.nodeY = safe.nodeX, safe.nodeY - 150
callbacks.text = r'''
import re
import time

last = {}
last_input = {}
def onCook(scriptOp):
    # Recheck elapsed time even when the receiver stops updating.
    tick = absTime.frame
    now = time.monotonic()
    src = scriptOp.inputs[0]
    channels = {ch.name.strip('/'):float(ch[src.numSamples-1]) for ch in src.chans() if src.numSamples}
    scriptOp.clear()
    scriptOp.numSamples = 1
    for slot in (0,1):
        prefix = 'move/%d/' % slot
        suffix = {k[len(prefix):]:v for k,v in channels.items() if k.startswith(prefix)}
        def one(name):
            for ending in ('','0','1','[0]','[1]'):
                if name+ending in suffix:
                    return suffix[name+ending]
        name = 'move%d_' % (slot+1)
        current = one('frame')
        if one('connected') != 1 or current is None:
            last_input.pop(slot,None)
        elif last_input.get(slot,(None,))[0] != current:
            last_input[slot]=(current,now)
        live = slot in last_input and now-last_input[slot][1] <= .15
        scriptOp.appendChan(name+'live')[0] = int(live)
        scriptOp.appendChan(name+'trigger')[0] = (one('trigger') or 0) if live else 0
        frame = one('pose_frame')
        parts = []
        for key,value in suffix.items():
            match = re.fullmatch(r'pose(?:[_.:]?\[?(\d+)\]?)?',key)
            if match:
                parts.append((int(match.group(1) or 0),value))
        valid = (live and frame == current and one('pose_valid') == 1
                 and frame is not None and len(parts)==7)
        if not valid:
            last.pop(slot,None)
        elif last.get(slot,(None,))[0] != frame:
            last[slot]=(frame,now)
        fresh = valid and now-last[slot][1] <= .15
        scriptOp.appendChan(name+'valid')[0] = int(fresh)
        if fresh:
            for axis,(_,value) in zip(('x','y','z','qw','qx','qy','qz'), sorted(parts)):
                scriptOp.appendChan(name+axis)[0] = value

cook = onCook
'''
safe.par.callbacks = callbacks

