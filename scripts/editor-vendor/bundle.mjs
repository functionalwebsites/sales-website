import {build} from 'esbuild';
import {readFile, writeFile} from 'node:fs/promises';
const {metafile,outputFiles} = await build({
  entryPoints:['entry.js'],bundle:true,minify:true,format:'iife',globalName:'EditorKit',
  metafile:true,write:false, legalComments:'inline',target:'es2022'
});
const vendors = new Set(Object.keys(metafile.inputs).filter(p=>p.startsWith('node_modules/'))
  .map(p=>p.split('/').slice(0,p.startsWith('node_modules/@') ? 3 : 2).join('/')));
const notices = [];
for (const dir of vendors) {
  const {name,version} = JSON.parse(await readFile(dir+'/package.json','utf8'));
  const license = await readFile(dir+'/LICENSE','utf8').catch(()=>readFile(dir+'/LICENSE.txt','utf8'));
  notices.push(name+' '+version+'\n'+license);
}
await writeFile('../../build/vendor/editor-kit.min.js','/*! '+notices.join('\n').replaceAll('*/','* /')+' */\n'+outputFiles[0].text);
