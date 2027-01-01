import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
const folder='public/play'
await mkdir(folder,{recursive:true})
const bundle={bundle:true,minify:true,legalComments:'inline',format:'esm'}
await build({...bundle,entryPoints:['../games/neon-hat/games.js'],outfile:folder+'/arcade.js'})
await build({...bundle,external:['/fonts/*'],entryPoints:['play.css'],outfile:folder+'/arcade.css'})
await writeFile(folder+'/SHADER-LICENSE.txt',(await readFile('../games/neon-hat/SHADER-LICENSE.txt','utf8')).trimEnd()+'\n')
let html=await readFile('../games/neon-hat/games.html','utf8')
html=html.replace(/<link rel="stylesheet".*?<\/head>/,'<link rel="stylesheet" href="/play/arcade.css"></head>')
 .replace(/src="\/games\/neon-hat\/games\.js([^"]*)"/,'src="/play/arcade.js$1"')
 .replace('href="data:,"','href="/img/mark.svg"')
 .replace('<button id="start"',`<div class="join">
   <button id="connectMove" disabled>Kol bağla</button><button id="releaseMove" hidden>Bağlantıyı kes</button>
   <div id="moveFeedback" hidden></div>
   <p id="connectionNote" role="status">Bilgisayarla eşleşmiş PS Move’un PS tuşuna bas. USB kablosunu çıkarıp kolu listeden seç.</p>
   <a href="/#setup">İlk eşleşme ve destek ↗</a>
  </div>
  <button id="start"`)
 .replace(/<select id="source".*?<\/select>/,'<select hidden id="source"><option value="imu">Yön</option></select>')
if(!html.includes('connectMove')||html.includes('/games/neon-hat/'))throw Error('Arcade entry template changed')
await writeFile(folder+'/index.html',html.trimEnd()+'\n')
