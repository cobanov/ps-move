"""Rebuild with the toeexpand and toecollapse tools installed with TouchDesigner."""
from pathlib import Path
from tempfile import TemporaryDirectory
import sys, shutil, struct, subprocess

here = Path(__file__).resolve().parent
td = Path(sys.argv[1]).resolve()
with TemporaryDirectory() as directory:
    work = Path(directory)
    name = 'AirPaint.toe'
    target = work/name
    shutil.copyfile(td/'Samples/Setup/Base/NewProject.toe', target)
    def run(tool):
        result=subprocess.run([str(td/'bin'/(tool+'.exe')),name],cwd=work)
        if result.returncode not in (0, 1): result.check_returncode()
    run('toeexpand')
    target.unlink()
    ops = work/(name+'.dir')/'project1'
    ops.mkdir(exist_ok=True)
    entries={
        'out1.n': 'TOP:script\ntile 0 90 660 371\nflags =  current on viewer 1 parlanguage 0\ncolor 0.23 0.54 0.50\nend\n',
        'out1.parm': '?\ncallbacks 0 paint_callbacks\naspect1 0 16\naspect2 0 9\n?\n',
        'paint_callbacks.n': 'DAT:text\ntile 0 -40 180 95\nflags =  viewer 1 parlanguage 0\ncolor 0.43 0.45 0.47\ndock out1\nview -1 8 0 1 1 1 0 0 0 0 1 1 0\nend\n',
        'paint_callbacks.parm':'?\nlanguage 0 python\n?\n'
    }
    source=(here/'callbacks.py').read_bytes().replace(b'\r\n',b'\n')
    entries['paint_callbacks.text']=b'2\n*'+struct.pack('>6I',1,1,1,1,2,len(source))+source
    for key,value in entries.items():
        (ops/key).write_bytes(value if isinstance(value,bytes) else value.encode())
    toc=work/(name+'.toc')
    listing=toc.read_text().splitlines()
    pos=listing.index('project1.panel')+1
    listing[pos:pos]=['project1/'+n for n in entries]
    toc.write_bytes(('\n'.join(listing)+'\n').encode())
    run('toecollapse')
    assert target.stat().st_size>800
    shutil.copyfile(target,here/name)

