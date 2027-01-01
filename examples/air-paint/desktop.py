"""Standalone viewer for the same brushes. Uses Move Studio's local WebSocket."""
from pathlib import Path
import asyncio
import sys
import tkinter as tk
import time
from threading import Thread
from queue import Empty, Queue, Full
import cv2
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from src.bridge import client
from airpaint import Painting, WIDTH, HEIGHT


async def listen(frames):
    while True:
        try:
            async for s in client.updates():
                try:
                    frames.put_nowait((time.monotonic(),s))
                except Full:
                    try: frames.get_nowait()
                    except Empty: pass
        except Exception:
            pass
        await asyncio.sleep(.8)


def main():
    frames=Queue(8)
    Thread(target=lambda:asyncio.run(listen(frames)),daemon=True).start()
    paint=Painting(port=None)
    win=tk.Tk()
    win.title("Air Paint   /   Move Studio")
    win.geometry("1120x630")
    win.configure(bg="#0e0f11")
    win.bind("<F1>",lambda *_:win.attributes("-fullscreen",not win.attributes("-fullscreen")))
    win.bind("<Escape>",lambda *_:win.attributes("-fullscreen",False))
    label=tk.Label(win,bg="#0e0f11",borderwidth=0,highlightthickness=0)
    label.pack(fill='both',expand=True)
    sessions={}
    def draw():
        now=time.monotonic()
        packets=[]
        while not frames.empty():
            t,s=frames.get_nowait()
            if now-t>.15:continue
            for d in s['devices']:
                i=d['id']
                if i not in (0,1):continue
                a=d.get('data')
                if not a:
                    packets.append((i,{}))
                    continue
                if sessions.get(i)!=a['session']:
                    packets.append((i,{}))
                    sessions[i]=a['session']
                obs=a.get('optical')
                valid=bool(obs and a.get('quat'))
                packets.append((i,dict(connected=1,frame=a['frame'],pose_frame=a['frame'],
                    pose=obs['position']+a['quat'] if valid else [],pose_valid=int(valid),
                    trigger=a['trigger']/255,**{'button/'+k:v for k,v in a['buttons'].items()})))
        paint.poll(packets)
        ratio=min(max(1,win.winfo_width())/WIDTH,max(1,win.winfo_height())/HEIGHT)
        w,h=max(1,round(WIDTH*ratio)),max(1,round(HEIGHT*ratio))
        image=cv2.resize(paint.render(),(w,h))
        label.image=tk.PhotoImage(data=f'P6\n{w} {h}\n255\n'.encode()+image.tobytes(),format='PPM')
        label.configure(image=label.image)
        win.after(max(1,33-round((time.monotonic()-now)*1000)),draw)
    win.after(150,draw)
    win.mainloop()

if __name__=='__main__':
    main()

