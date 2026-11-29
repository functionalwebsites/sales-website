import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PRO_EXTRA_FILES, collectProExtras } from '../functions/_utils/pro-extras.js';

const require = createRequire(import.meta.url);
const JSZip = require('../build/vendor/jszip.min.js');
const scriptText = text => text.replace(/<\/script/gi, '<\\/script');

export async function packagePortable({ root, product, version }) {
  const extras = collectProExtras(await Promise.all(PRO_EXTRA_FILES.map(async path => JSON.parse(await readFile(join(root, path), 'utf8')))));
  let html = await readFile(join(product, 'build/index.html'), 'utf8');
  html = html.replace(/<title>[\s\S]*?<\/title>/, '<title>fun(Web) Pro — Local Builder</title>');
  // The local application owns no service worker and needs no hosted navigation.
  html = html.replace(/<script>\s*\(\(\) => \{\s*if \(!\('serviceWorker' in navigator\)\)[\s\S]*?<\/script>/, '');
  html = html.replace(/<script src="\/components\/components.js[^\"]*"[^>]*><\/script>/g, '');
  html = html.replace(/<script src="\/build\/js\/portable-download.js[^\"]*"[^>]*><\/script>/g, '');
  html = html.replace(/<div id="header-placeholder"[^>]*><\/div>/,
    `<header class="portable-header"><strong>fun(Web)</strong><span>Pro · local copy · ${version}</span></header><aside class="portable-notice">This copy runs without a fun(Web) activation server. Projects stay in this browser. Export ZIP backups of your sites and custom library. <a href="START-HERE.txt" target="_blank" rel="noopener">Read the local guide</a></aside>`);
  html = html.replace(/<section class="settings-section" id="portable-download-section">[\s\S]*?<\/section>/,
    '<section class="settings-section"><h2 class="settings-section-title">Your local Pro copy</h2><p>This version is already unlocked. Keep this folder and separate ZIP backups of your websites. Clearing browser data can remove projects, but does not deactivate this copy.</p><p>Included Pro templates and blocks are added automatically, with no internet or separate imports needed.</p></section>');
  html = html.replace(/<link[^>]+rel="(?:apple-touch-icon|icon|manifest|mask-icon|shortcut icon)"[^>]*>/g, '');

  // Inline all CSS, fonts and application scripts so index.html has no runtime asset requests.
  for (const match of [...html.matchAll(/<link rel="stylesheet" href="([^\"]+)"[^>]*>/g)]) {
    let css = await readFile(join(product, match[1].split('?')[0]), 'utf8');
    for (const font of [...css.matchAll(/url\(['"]?(?:\/styles\/)?fonts\/([^)'"\s]+)['"]?\)/g)]) {
      const bytes = await readFile(join(product, 'styles/fonts', font[1]));
      css = css.replace(font[0], `url(data:font/woff2;base64,${bytes.toString('base64')})`);
    }
    html = html.replace(match[0], () => `<style>${css}</style>`);
  }
  for (const match of [...html.matchAll(/<script src="([^\"]+)"[^>]*><\/script>/g)]) {
    let js = await readFile(join(product, match[1].split('?')[0]), 'utf8');
    if (match[1].startsWith('/build/js/pro-extras.js')) {
      const start = js.indexOf('async function fetchProExtras() {');
      const end = js.indexOf('\nlet proExtrasLoading', start);
      if (start < 0 || end < 0) throw new Error('Pro extras loader structure changed');
      js = js.slice(0, start) + `async function fetchProExtras() { return ${JSON.stringify(extras)}; }\n` + js.slice(end);
    }
    if (match[1].startsWith('/build/js/core.js')) {
      const original = "function isProUnlocked() {\n  const token = localStorage.getItem('fw_pro_token');\n  return token && token.length > 0;\n}";
      if (!js.includes(original)) throw new Error('Pro activation structure changed');
      js = js.replace(original, 'function isProUnlocked() { return true; }');
    }
    if (match[1].startsWith('/build/js/settings.js')) {
      const start = js.indexOf('async function updateOfflineStatus() {');
      const end = js.indexOf('\nasync function clearAllData()', start);
      if (start < 0 || end < 0) throw new Error('Offline settings structure changed');
      js = js.slice(0, start) + `async function updateOfflineStatus() {
        document.getElementById('offline-status-badge').textContent = 'Local copy';
        document.getElementById('offline-status-badge').className = 'status-badge connected';
        document.getElementById('offline-status-detail').textContent = 'The editor and Pro features are included in this file. No activation server or browser cache is required. Publishing, external images, videos and third-party forms still need internet.';
      }\n` + js.slice(end);
    }
    html = html.replace(match[0], () => `<script>${scriptText(js)}</script>`);
  }
  html = html.replace('The builder should use the live version when online and the cached version if the internet is unavailable.', 'This is a self-contained copy of the builder. It does not update itself or depend on funweb.dev.');
  html = html.replace('</head>', `<style>
    .portable-header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 24px;border-bottom:1px dashed #777b7f;flex-wrap:wrap}
    .portable-header strong{font-size:24px}.portable-header span{font-size:14px;color:#b8b3aa}
    .portable-notice{margin:24px;padding:16px;border:1px dashed #777b7f;font-size:14px;line-height:1.7;background:#191b1d;color:#eeeae2}
    .portable-notice a{color:#eeeae2;text-decoration:underline}
    .settings-section p{font-size:14px;line-height:1.7}
  </style></head>`);
  const zip = new JSZip();
  const folder = zip.folder('funweb-pro');
  folder.file('index.html', html);
  folder.file('VERSION.txt', `fun(Web) Pro local copy\nBuild ${version}\n`);
  for (const name of await readdir(join(root, 'funweb/portable'))) {
    folder.file(name, await readFile(join(root, 'funweb/portable', name)));
  }
  const bytes = await zip.generateAsync({ type:'nodebuffer', compression:'DEFLATE', compressionOptions:{level:9} });
  const generated = join(product, 'functions/_utils');
  await mkdir(generated, {recursive:true});
  await writeFile(join(generated, 'portable-bundle.js'), `// Generated build artifact. Distributed only after server-side Pro verification.\nexport const portableVersion = ${JSON.stringify(version)};\nexport const portableZipBase64 = ${JSON.stringify(bytes.toString('base64'))};\n`);
  // Local QA artifacts stay outside the public site's asset directory.
  await mkdir(join(root, 'dist/portable'), {recursive:true});
  await writeFile(join(root, 'dist/portable/funweb-pro-local.zip'), bytes);
  await writeFile(join(root, 'dist/portable/index.html'), html);
  console.log(`Packaged portable Pro: ${Math.ceil(bytes.length / 1024)} KB; ${version}.`);
}
