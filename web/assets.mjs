import {copyFile, readFile, appendFile} from 'node:fs/promises'

const output = '../www/'
for (const face of ['geist', 'geist-mono']) {
  const source = 'node_modules/@fontsource-variable/'+face+'/'
  await copyFile(source+'files/'+face+'-latin-wght-normal.woff2', output+'fonts/'+face+'.woff2')
  await copyFile(source+'LICENSE', output+'fonts/'+face+'-LICENSE.txt')
}
const notices = ['node_modules/react/LICENSE', '../ui/THREE-LICENSE.txt', 'hero/kit/LICENSE']
for (const file of notices) {
  await appendFile(output+'hero/hero.js.LEGAL.txt', '\n'+await readFile(file,'utf8')+'\n')
}
