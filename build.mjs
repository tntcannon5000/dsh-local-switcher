import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
const entry=fileURLToPath(import.meta.resolve('@earendil-works/pi-ai/api/openai-completions'))
buildSync({
  entryPoints:[entry],outfile:'protocol.js',platform:'node',packages:'external',
  target:'node24',format:'esm',bundle:true,treeShaking:true,
  banner:{js:'// OpenAI Completions transport from @earendil-works/pi-ai 1.3.0. See PI-LICENSE.txt.'}
})
