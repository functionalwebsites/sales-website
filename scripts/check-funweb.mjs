import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {onRequest} from '../funweb/functions/_middleware.js';
for(const path of ['index.html','build/index.html','download/index.html','docs/index.html','docs/getting-started/index.html','docs/components/index.html','tools/index.html','tools/contact-form/index.html','pricing/index.html','qr/index.html']) {
 const html=await readFile('dist/funweb/'+path,'utf8');
 assert.equal((html.match(/id="header-placeholder"/g)||[]).length,1,path);
 assert.equal((html.match(/src="\/components\/components.js\?v=[a-f0-9]+"/g)||[]).length,1,path);
 assert.ok(html.includes('/styles/funweb.css'),path);
 assert.ok(html.includes('/img/favicon/fw2027/icon.svg'),path);
 assert.ok(html.includes(path === 'build/index.html' ? '/styles/builder.css' : '/styles/appearance.css'),path);
 assert.doesNotMatch(html,/Moving to funweb.dev|Recover projects|fun\(Web\)/,path);
 for(const [,asset] of html.matchAll(/(?:src|href)="(\/(?:build|styles|components|img)\/[^"?#]+)(?:[?#][^"]*)?"/g)) {if(!asset.endsWith('/'))await access('dist/funweb'+asset);}
}
assert.doesNotMatch(await readFile('dist/funweb/build/index.html','utf8'),/id="portable-download"|id="include-projects"/);
const context=url=>({request:new Request(url),env:{ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}},next:()=>new Response('next')});
assert.equal(await (await onRequest(context('https://build.funweb.dev/'))).text(),'/build/');
assert.equal(await (await onRequest(context('https://funweb.dev/'))).text(),'next');
assert.equal((await onRequest(context('https://funweb.dev/build/'))).headers.get('location'),'https://build.funweb.dev/');
assert.equal((await onRequest(context('https://funweb.dev/tools/contact-form/'))).headers.get('location'),'https://build.funweb.dev/tools/contact-form/');
assert.equal(await (await onRequest(context('https://build.funweb.dev/tools/contact-form/'))).text(),'next');
assert.equal((await onRequest(context('https://funweb.dev/download/'))).headers.get('location'),'https://build.funweb.dev/download/');
assert.equal(await (await onRequest(context('https://build.funweb.dev/download/'))).text(),'next');
console.log('fun(Web) checks passed: ten pages, navigation, assets, theme, branding, builder routing, and form-tool origin.');
