"""Read the running bridge without opening a second HID connection."""
import asyncio
import json
from urllib.request import urlopen
import aiohttp

URL='http://127.0.0.1:8765'

def state():
    with urlopen(URL+'/state', timeout=3) as r:
        return json.load(r)

async def updates():
    async with aiohttp.ClientSession() as session:
        async with session.ws_connect(URL+'/ws') as ws:
            async for message in ws:
                if message.type == aiohttp.WSMsgType.TEXT:
                    yield message.json()

async def command(slot,action,value=None):
    async with aiohttp.ClientSession() as session:
        async with session.ws_connect(URL+'/ws') as ws:
            first=await asyncio.wait_for(ws.receive_json(),3)
            if action not in ('eye','resetScale','exposure','idleDelay','oscPort','importProfile') and slot not in [d['id'] for d in first['devices']]:
                raise ValueError('Controller is not connected')
            await ws.send_json(dict(id=slot,action=action,value=value,request=1))
            async with asyncio.timeout(5):
                async for msg in ws:
                    if msg.type!=aiohttp.WSMsgType.TEXT:continue
                    reply=msg.json()
                    if reply.get('type')=='ack' and reply.get('request')==1:
                        if not reply['ok']:raise RuntimeError(reply['error'])
                        return reply
            raise ConnectionError('Bridge closed before command acknowledgement.')

async def main():
    previous={}
    async for update in updates():
        for d in update['devices']:
            i=d['id']
            if previous.get(i)!=d['frames']:
                previous[i]=d['frames']
                print(i, d['link'], d['hz'], d['data'] or 'No live reports',flush=True)

if __name__=='__main__':
    asyncio.run(main())
