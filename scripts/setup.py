"""Windows bootstrap. Run with Setup.cmd [--eye]."""
import argparse
import hashlib
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile

ROOT=Path(__file__).resolve().parents[1]
VENDOR=ROOT/'vendor'
API='psmoveapi-4.0.12-windows-msvc2017-x64'
REV='c8d80a6f705c0a40887d60963991fc92c46530be'


def fetch(url,dest,sha):
    print('Downloading',url,flush=True)
    subprocess.run(['curl.exe','--fail','--silent','--show-error','--location',
                    '--proto','=https','--retry','2','-o',str(dest),url],check=True)
    if hashlib.sha256(dest.read_bytes()).hexdigest()!=sha:
        raise RuntimeError(f'Unexpected SHA-256 for {dest.name}. Stopping before extraction.')


def install(tmp,eye):
    VENDOR.mkdir(exist_ok=True)
    if not (VENDOR/API/API/'lib/psmoveapi.dll').exists():
        archive=tmp/'api.zip'
        fetch(f'https://github.com/thp/psmoveapi/releases/download/4.0.12/{API}.zip',
              archive,'78993822fe76a3f102ca24a66c19c51637e398549081ea6fecc9d6b2c3399236')
        with zipfile.ZipFile(archive) as z:
            z.extractall(VENDOR/API)
    if not list((VENDOR/API).rglob('psmoveapi.dll')):
        raise RuntimeError('PS Move API missing from downloaded archive')
    if not eye:
        return
    dest=VENDOR/'PS3EYEDriver'
    dest.mkdir(exist_ok=True)
    for name,sha in [('ps3eye.cpp','ed82ecfcd7e7742ebcefaef350bb44c4a01d64a1e0b71926c86c087ff7bcc0f0'),
                     ('ps3eye.h','084ac780e15ae8c231883e26130220087d732075be5ce55339c70f09ca75cf15')]:
        fetch(f'https://raw.githubusercontent.com/zelmon64/PS3EYEDriver/{REV}/src/{name}',tmp/name,sha)
    fetch('https://github.com/libusb/libusb/releases/download/v1.0.30/libusb-1.0.30.7z',
          tmp/'usb.7z','7fb1dfec805b97983763d7d0ae244320da12add1003d4249c96cc4d586398c79')
    subprocess.run(['tar.exe','-xf','usb.7z'],cwd=tmp,check=True)
    lib=tmp/'VS2022/MS64/dll'
    for name in ['eye_stream','eye_check']:
        subprocess.run(['cl.exe','/nologo','/EHsc','/std:c++17','/MD','/O2','/DNOMINMAX',
                        '/I.','/Iinclude',str(ROOT/'native'/'ps-eye'/(name+'.cpp')),'ps3eye.cpp',
                        str(lib/'libusb-1.0.lib'),'/Fe:'+name+'.exe'],cwd=tmp,check=True)
    for f in [tmp/'eye_stream.exe',tmp/'eye_check.exe',lib/'libusb-1.0.dll']:
        shutil.copy2(f,dest)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--eye',action='store_true',help='build the optional PS Eye helper with MSVC')
    args=parser.parse_args()
    if sys.platform!='win32' or struct.calcsize('P')!=8 or sys.version_info[:2]!=(3,12):
        sys.exit('Use Python 3.12 x64 on Windows.')
    if args.eye and not shutil.which('cl.exe'):
        sys.exit('Run Setup.cmd --eye in an x64 Native Tools Command Prompt for VS 2022.')
    python=ROOT/'.venv/Scripts/python.exe'
    if not python.exists():
        subprocess.run([sys.executable,'-m','venv',str(ROOT/'.venv')],check=True)
    subprocess.run([str(python),'-m','pip','install','-r',str(ROOT/'requirements.txt')],check=True)
    with tempfile.TemporaryDirectory() as temp:
        install(Path(temp),args.eye)
    subprocess.run([str(python),'-B','-c','from src.bridge import dashboard; from src.core import move'],cwd=ROOT,check=True)
    print('Ready. Run Start.cmd to launch Move Studio.')

