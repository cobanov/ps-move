"""Compare native OSC bytes with the Python encoder using the same real WS frames."""
import argparse
import asyncio
import socket
import sys
from pathlib import Path

from pythonosc.osc_bundle import OscBundle

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.bridge import client  # noqa: E402
from src.bridge.osc_bridge import Bridge  # noqa: E402

class Reference:
    def send(self,bundle):
        self.packet=bundle.dgram

async def compare(count):
    loop=asyncio.get_running_loop()
    frames={}
    checked=[0,0]
    optical=[0,0]
    reference=Reference()
    bridge=Bridge.__new__(Bridge)
    bridge.client=reference
    bridge.sent=0
    bridge.live=set()

    async def listen(sock):
        while True:
            packet,_=await loop.sock_recvfrom(sock,65535)
            for message in OscBundle(packet):
                if message.address in ("/move/0/frame","/move/1/frame"):
                    key=(int(message.address.split("/")[2]),message.params[0])
                    frames[key]=packet
                    if len(frames)>1024: frames.pop(next(iter(frames)))
                    break

    initial = await asyncio.to_thread(client.state)
    if not initial.get('ready'):
        raise RuntimeError('Bridge is not ready')
    port = initial.get('osc', 9000)
    if type(port) is not int or not 1 <= port <= 65535:
        raise RuntimeError('Invalid Studio OSC destination')
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            sock.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        try:
            sock.bind(('127.0.0.1',port))
        except OSError as e:
            raise RuntimeError(f'OSC port {port} unavailable. Keep the current receiver running and check separately.') from e
        sock.setblocking(False)
        listener=asyncio.create_task(listen(sock))
        try:
            async with asyncio.timeout(max(20, count/30+5)):
                async for state in client.updates():
                    if state.get("osc", 9000) != port:
                        raise RuntimeError("OSC port changed during capture")
                    await asyncio.sleep(.002)
                    for device in state["devices"]:
                        data=device.get('data')
                        if not data: continue
                        i=device["id"]
                        actual=frames.pop((i,data["frame"]),None)
                        if actual is None: continue
                        bridge.frame(i,data,device['calibrated'],device['hz'])
                        if reference.packet!=actual:
                            left=list(OscBundle(reference.packet))
                            right=list(OscBundle(actual))
                            diff=[a.address for a,b in zip(left,right,strict=False) if a.dgram!=b.dgram]
                            raise ValueError(f"Frame {data['frame']} mismatch: {diff}, count {len(left)} vs {len(right)}")
                        checked[i]+=1
                        optical[i]+=int(bool(data.get('optical')))
                    if min(checked)>=count: break
        finally:
            listener.cancel()
            await asyncio.gather(listener,return_exceptions=True)
    if min(checked)<count: raise RuntimeError("Two live wands required")
    print(f"Byte-identical OSC bundles by slot {checked}, with optical data {optical}")

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--count',type=int,default=100)
    args=parser.parse_args()
    if args.count < 1:
        parser.error("Use at least one sample per controller")
    asyncio.run(compare(args.count))
