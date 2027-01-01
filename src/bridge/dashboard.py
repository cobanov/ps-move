"""Offline Move dashboard. Run via Start.cmd or .venv/Scripts/python -m src.bridge.dashboard."""
import argparse
import asyncio
import contextlib
from concurrent.futures import Future
import json
import logging
import os
from pathlib import Path
import queue
import subprocess
import threading
import time
import webbrowser
from aiohttp import web, WSMsgType
from src import ROOT
from src.core.move import Hub
from src.bridge.osc_bridge import Bridge
from src.tracking.optical import Eye, LIGHTS, fresh

parser = argparse.ArgumentParser()
parser.add_argument('--port',type=int,default=8765)
parser.add_argument('--osc-port',type=int,default=9000)
parser.add_argument('--no-window',action='store_true')
args = parser.parse_args() if __name__=='__main__' else parser.parse_args([])
url=f'http://127.0.0.1:{args.port}'
eye=Eye()
clients=set()
last_viewer=time.monotonic()
commands=queue.Queue(maxsize=128)
stop=threading.Event()
status={'devices':[], 'error':'', 'osc':args.osc_port, 'sent':0,'ready':False}
failed=threading.Event()

class Encoder:
    # The worker publishes a new status object on each revision.
    def __init__(self):
        self.snapshot=None
    def encode(self,snapshot):
        if snapshot is not self.snapshot:
            self.text=json.dumps(snapshot,allow_nan=False,separators=(',',':'))
            self.snapshot=snapshot
        return self.text

encoder=Encoder()
POWER_PATH=ROOT/'.idle.json'
def load_delay():
    try:
        seconds=json.loads(POWER_PATH.read_text('utf8'))
        if type(seconds) is int and seconds in (0,60,180,300):return seconds
    except (OSError,ValueError):
        pass
    return 60
delay=load_delay()
ACTIONS=('idleDelay','color','pulse','center','eye','calibrate','resetScale','exposure')

def execute(hub,cmd):
    global delay
    action=cmd['action']
    if action=='idleDelay':
        value=cmd.get('value')
        if type(value) is not int or value not in (0,60,180,300):
            raise ValueError('Select Off, 1, 3 or 5 minutes.')
        tmp=POWER_PATH.with_suffix('.tmp')
        tmp.write_text(str(value),'utf8')
        tmp.replace(POWER_PATH)
        delay=value
        for d in hub.devices.values():
            d.power.delay=value
            if d.power.idle:
                d.power.wake()
                d.drive(True)
        return
    if action in ('eye','exposure','calibrate','resetScale'):
        eye.command(action,cmd)
        return
    device=hub.devices.get(cmd.get('id'))
    if not device:
        raise ValueError('Controller is not connected.')
    if action=='color' and eye.enabled and device.live and device.slot in LIGHTS:
        raise ValueError('Turn off PS Eye to change the tracking colour.')
    if action=='center' and (not device.live or not device.tracker or device.tracker.raw is None):
        raise ValueError('Wait for live orientation.')
    device.command(action,cmd.get('value'))
    if action in ('color','pulse') and device.output=='Write failed':
        raise ValueError('Controller write failed.')

async def request_command(cmd):
    if not isinstance(cmd,dict) or cmd.get('action') not in ACTIONS:
        return 'Unknown command.'
    if failed.is_set() or stop.is_set():return 'Controller worker unavailable.'
    reply=Future()
    try:
        commands.put_nowait((cmd,reply))
    except queue.Full:
        return 'Command queue busy. Retry.'
    try:
        return await asyncio.wait_for(asyncio.wrap_future(reply),3)
    except asyncio.TimeoutError:
        return 'Command timeout. Check controller state.'

def worker():
    global status
    hub=bridge=None
    scan=publish=0
    restore={}
    def set_lamp(wand,color):
        wand.color=color
        wand.drive(True)
    def lights():
        active=[]
        for slot,wand in hub.devices.items():
            wand.power.delay=delay
            if eye.enabled and slot in LIGHTS and wand.live:
                if not wand.power.idle:active.append(slot)
                if slot not in restore:restore[slot]=wand.color
                if wand.color!=LIGHTS[slot]:set_lamp(wand,LIGHTS[slot])
            elif slot in restore:
                original=restore.pop(slot)
                if wand.color!=original:set_lamp(wand,original)
        eye.active=tuple(active)
        for slot in list(restore):
            if slot not in hub.devices:restore.pop(slot)
    try:
        hub=Hub()
        bridge=Bridge(port=args.osc_port)
        while not stop.is_set():
            now=time.monotonic()
            if now>=scan:
                hub.scan()
                bridge.heartbeat(hub.devices)
                scan=now+1.5
            if eye.enabled and not clients and now-last_viewer>10:
                eye.stop()
            for _ in range(16):
                try:
                    cmd,reply=commands.get_nowait()
                except queue.Empty:
                    break
                if not reply.set_running_or_notify_cancel():
                    continue
                try:
                    execute(hub,cmd)
                except (KeyError,TypeError,ValueError,OverflowError,OSError) as exc:
                    reply.set_result(str(exc) or 'Invalid command.')
                except Exception:
                    reply.set_result('Controller worker stopped.')
                    raise
                else:
                    reply.set_result(None)
            if now>=publish:lights()
            for idx,data in hub.poll():
                d=hub.devices[idx]
                point=fresh(eye.points.get(idx),data['timestamp']) if eye.enabled and idx in eye.active and not d.power.idle else None
                data['optical']=point
                bridge.frame(idx,data,d.cal,d.hz)
            if now>=publish:
                bridge.sync({i for i,d in hub.devices.items() if d.live})
                devices=[d.snapshot() for d in sorted(hub.devices.values(),key=lambda d:d.slot)]
                for snap in devices:
                    if snap['data']:
                        obs=snap['data'].get('optical') if eye.enabled else None
                        current=fresh(obs,time.monotonic())
                        snap['data']=dict(snap['data'],optical=current)
                camera=eye.snapshot(time.monotonic())
                status={'devices':devices,'camera':camera,
                        'ready':True,'idleDelay':delay,'error':hub.error or bridge.error, 'osc':args.osc_port, 'sent':bridge.sent}
                publish=now+1/60
            time.sleep(.002 if any(d.bt for d in hub.devices.values()) else .02)
    except Exception as exc:
        logging.exception('Move polling stopped')
        failed.set()
        status=dict(status,devices=[],camera=None,ready=False,error=str(exc) or 'Controller worker stopped.')
    finally:
        eye.close()
        if bridge:
            bridge.sync(set())
            bridge.heartbeat({})
        if hub:hub.close()

@web.middleware
async def local_only(req,handler):
    if req.host != url.split('//')[1] or req.headers.get('Origin',url)!=url:
        raise web.HTTPForbidden()
    return await handler(req)
async def index(req):
    return web.FileResponse(ROOT/'ui/index.html')
async def state(req):
    return web.Response(text=encoder.encode(status),content_type='application/json',headers={'Cache-Control':'no-store'})

async def preview(req):
    if req.headers.get('X-Move-Preview')!='1':
        raise web.HTTPForbidden()
    frame=eye.preview
    if not eye.enabled or not frame or time.monotonic()-eye.last_frame>.4:
        return web.Response(status=204,headers={'Cache-Control':'no-store'})
    return web.Response(body=frame,content_type='image/jpeg',headers={
        'Cache-Control':'no-store, private','Cross-Origin-Resource-Policy':'same-origin'})

async def stream(req):
    global last_viewer
    ws=web.WebSocketResponse(heartbeat=20,max_msg_size=1024)
    await ws.prepare(req)
    clients.add(ws)
    async def send():
        prev=''
        while not ws.closed:
            msg=encoder.encode(status)
            if prev!=msg:
                await ws.send_str(msg)
                prev=msg
            await asyncio.sleep(.016)
    task=asyncio.create_task(send())
    try:
        async for message in ws:
            if message.type==WSMsgType.TEXT:
                try:
                    cmd=json.loads(message.data)
                except ValueError:
                    cmd=None
                err=await request_command(cmd)
                ack={'type':'ack','ok':err is None,'error':err,
                     'request':cmd.get('request') if isinstance(cmd,dict) else None}
                if ack['request'] is not None:await ws.send_json(ack)
    finally:
        clients.discard(ws)
        last_viewer=time.monotonic()
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError,ConnectionError):
            await task
    return ws

async def shutdown(req):
    if req.headers.get('Origin') != url:
        raise web.HTTPForbidden()
    stop.set()
    return web.Response(text='Stopped')

def open_window():
    edge=Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'
    if edge.exists():
        subprocess.Popen([str(edge),'--app='+url,'--no-first-run','--disable-background-mode',
                          '--user-data-dir='+str(ROOT/'.webview'),'--window-size=1280,860'])
    else:
        webbrowser.open(url)

async def legacy_game(req):
    raise web.HTTPFound('/games/neon-hat/games.html')

def create_app():
    app=web.Application(middlewares=[local_only])
    app.router.add_get('/',index)
    app.router.add_get('/state',state)
    app.router.add_get('/eye.jpg',preview)
    app.router.add_get('/ws',stream)
    app.router.add_post('/shutdown',shutdown)
    app.router.add_get('/ui/games.html',legacy_game)
    app.router.add_static('/ui/',ROOT/'ui')
    app.router.add_static('/games/neon-hat/',ROOT/'games/neon-hat')
    return app

async def main():
    app=create_app()
    runner=web.AppRunner(app,access_log=None)
    await runner.setup()
    site=web.TCPSite(runner,'127.0.0.1',args.port)
    try:
        await site.start()
    except OSError:
        if args.no_window:
            raise
        import urllib.request
        with urllib.request.urlopen(url+'/state',timeout=2) as response:
            if 'devices' not in json.load(response):
                raise
        open_window()
        return
    print('Move dashboard',url,'   OSC 127.0.0.1',args.osc_port,flush=True)
    thread=threading.Thread(target=worker,daemon=True)
    thread.start()
    try:
        if not args.no_window:
            open_window()
        while not stop.is_set():
            await asyncio.sleep(.25)
    finally:
        stop.set()
        thread.join(4)
        await runner.cleanup()

if __name__=='__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
