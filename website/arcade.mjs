import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
const folder='public/play'
await mkdir(folder,{recursive:true})
const bundle={bundle:true,minify:true,legalComments:'inline',format:'esm'}
await build({...bundle,entryPoints:['../games/neon-hat/games.js'],outfile:folder+'/arcade.js'})
await build({...bundle,external:['/fonts/*'],entryPoints:['play.css'],outfile:folder+'/arcade.css'})
await writeFile(folder+'/SHADER-LICENSE.txt',(await readFile('../games/neon-hat/SHADER-LICENSE.txt','utf8')).trimEnd()+'\n')
const notices=[
  'Move Studio motion filter · Rust + VQF 2.1.2 + WASI SDK 35',
  'Source and rebuild instructions\nhttps://github.com/cobanov/ps-move/tree/validation/macos-0.1.2',
  await readFile('../LICENSE','utf8'),
  await readFile('../desktop/crates/move-motion/vendor/vqf/LICENSE.txt','utf8'),
  'Rust standard library · Apache-2.0 OR MIT\nhttps://github.com/rust-lang/rust',
  'LLVM libc++ and libc++abi · Apache-2.0 WITH LLVM-exception\nhttps://github.com/llvm/llvm-project',
  await readFile('wasi-notices.txt','utf8'),
]
await writeFile(folder+'/MOTION-NOTICES.txt',notices.map(t=>t.trim().replace(/\r\n/g,'\n')).join('\n\n')+'\n')
let html=await readFile('../games/neon-hat/games.html','utf8')
html=html.replace(/<link rel="stylesheet".*?<\/head>/,'<link rel="stylesheet" href="/play/arcade.css"></head>')
 .replace(/src="\/games\/neon-hat\/games\.js([^"]*)"/,'src="/play/arcade.js$1"')
 .replace('href="data:,"','href="/img/mark.svg"')
 .replace('<button id="start"',`<div class="join">
   <button id="connectMove" disabled>Kol bağla</button><button id="releaseMove" hidden>Bağlantıyı kes</button>
   <div id="moveFeedback" hidden></div>
   <p id="connectionNote" role="status">Bilgisayarla eşleşmiş PS Move’un PS tuşuna bas. USB kablosunu çıkarıp kolu listeden seç.</p>
   <a href="/#setup">İlk eşleşme ve destek ↗</a>
   <a id="motionEngine" href="?motion=wasm" hidden>WASM beta dene</a>
   <span id="activeEngine" role="status"></span>
  </div>
  <button id="start"`)
 .replace(/<select id="source".*?<\/select>/,'<select hidden id="source"><option value="imu">Yön</option></select>')
if(!html.includes('connectMove')||html.includes('/games/neon-hat/'))throw Error('Arcade entry template changed')
await writeFile(folder+'/index.html',html.trimEnd()+'\n')
