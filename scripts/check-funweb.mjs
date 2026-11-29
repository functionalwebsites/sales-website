import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {onRequest} from '../funweb/functions/_middleware.js';
for(const path of ['index.html','build/index.html','docs/index.html','docs/getting-started/index.html','tools/index.html','tools/contact-form/index.html','pricing/index.html','qr/index.html']) {
 const html=await readFile('dist/funweb/'+path,'utf8');
 assert.equal((html.match(/id="header-placeholder"/g)||[]).length,1,path);
 assert.equal((html.match(/src="\/components\/components.js\?v=[a-f0-9]+"/g)||[]).length,1,path);
 assert.ok(html.includes('/styles/funweb.css'),path);
 assert.doesNotMatch(html,/Moving to funweb.dev|Recover projects|fun\(web\)/,path);
 for(const [,asset] of html.matchAll(/(?:src|href)="(\/(?:build|styles|components|img)\/[^"?#]+)(?:[?#][^"]*)?"/g)) {if(!asset.endsWith('/'))await access('dist/funweb'+asset);}
}
const context=url=>({request:new Request(url),env:{ASSETS:{fetch:req=>new Response(new URL(req.url).pathname)}},next:()=>new Response('next')});
assert.equal(await (await onRequest(context('https://build.funweb.dev/'))).text(),'/build/');
assert.equal(await (await onRequest(context('https://funweb.dev/'))).text(),'next');
assert.equal((await onRequest(context('https://funweb.dev/build/'))).headers.get('location'),'https://build.funweb.dev/');
assert.equal((await onRequest(context('https://funweb.dev/tools/contact-form/'))).headers.get('location'),'https://build.funweb.dev/tools/contact-form/');
assert.equal(await (await onRequest(context('https://build.funweb.dev/tools/contact-form/'))).text(),'next');
console.log('fun(Web) checks passed: eight pages, navigation, assets, theme, branding, builder routing, and form-tool origin.');
