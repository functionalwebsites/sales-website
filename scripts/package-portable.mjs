import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { PRO_EXTRA_FILES, collectProExtras } from '../functions/_utils/pro-extras.js';

const require = createRequire(import.meta.url);
const JSZip = require('../build/vendor/jszip.min.js');
const scriptText = text => text.replace(/<\/script/gi, '<\\/script');

export async function packagePortable({ root, product, version }) {
  const free = await makeArchive(root, product, version, false);
  await writeFile(join(product, 'funweb-free-local.zip'), free.bytes);
  const { bytes, html } = await makeArchive(root, product, version, true);
  const generated = join(product, 'functions/_utils');
  await mkdir(generated, {recursive:true});
  await writeFile(join(generated, 'portable-bundle.js'), `// Generated build artifact. Distributed only after server-side Pro verification.\nexport const portableVersion = ${JSON.stringify(version)};\nexport const portableZipBase64 = ${JSON.stringify(bytes.toString('base64'))};\n`);
  // Local QA artifacts stay outside the public site's asset directory.
  await mkdir(join(root, 'dist/portable'), {recursive:true});
  await writeFile(join(root, 'dist/portable/funweb-pro-local.zip'), bytes);
  await writeFile(join(root, 'dist/portable/index.html'), html);
  console.log(`Packaged portable Pro: ${Math.ceil(bytes.length / 1024)} KB; ${version}.`);
}

async function makeArchive(root, product, version, pro) {
  const edition = pro ? 'Pro' : 'Free';
  const extras = pro ? collectProExtras(await Promise.all(PRO_EXTRA_FILES.map(async path => JSON.parse(await readFile(join(root, path), 'utf8'))))) : null;
  let html = await readFile(join(product, 'build/index.html'), 'utf8');
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>fun(web) ${edition} — Local Builder</title>`);
  // The local application owns no service worker and needs no hosted navigation.
  html = html.replace(/<script>\s*\(\(\) => \{\s*if \(!\('serviceWorker' in navigator\)\)[\s\S]*?<\/script>/, '');
  html = html.replace(/<script src="\/components\/components.js[^\"]*"[^>]*><\/script>/g, '');
  html = html.replace(/<div id="header-placeholder"[^>]*><\/div>/,
    `<div class="portable-header"><strong>fun(web) ${edition} · local copy</strong><a href="START-HERE.txt" target="_blank" rel="noopener">offline guide</a></div>
    <p class="portable-notice">Projects are saved in this browser. Use Upload Existing Site to restore a website ZIP. Export a new ZIP after editing.</p>`);
  html = html.replace(/<section class="settings-section" id="portable-download-section">[\s\S]*?<\/section>/,
    `<section class="settings-section"><h2 class="settings-section-title">Your local ${edition} copy</h2><p>Keep this folder and separate backups of your work. Clearing browser data removes saved projects. The app still opens offline.</p></section>`);
  if (!pro) {
    html = html.replace('id="btn-unlock-pro"', 'hidden id="btn-unlock-pro"');
  }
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
      js = js.replace(original, `function isProUnlocked() { return ${pro}; }`);
      if (!pro) js = js.replace('function showProUpsell(featureName, featureDescription) {',
        "function showProUpsell(featureName, featureDescription) { toast('Open the online builder to get a Pro copy.', 'info'); return;");
    }
    if (match[1].startsWith('/build/js/settings.js')) {
      const start = js.indexOf('async function updateOfflineStatus() {');
      const end = js.indexOf('\nasync function clearAllData()', start);
      if (start < 0 || end < 0) throw new Error('Offline settings structure changed');
      js = js.slice(0, start) + `async function updateOfflineStatus() {
        document.getElementById('offline-status-badge').textContent = 'Local copy';
        document.getElementById('offline-status-badge').className = 'status-badge connected';
        document.getElementById('offline-status-detail').textContent = 'The editor and its assets are included in this file. No activation server or browser cache is required. Publishing, external images, videos and third-party forms still need internet.';
      }\n` + js.slice(end);
    }
    html = html.replace(match[0], () => `<script>${scriptText(js)}</script>`);
  }
  html = html.replace('The builder should use the live version when online and the cached version if the internet is unavailable.', 'This is a self-contained copy of the builder. It does not update itself or depend on funweb.dev.');
  html = html.replace('</head>', `<style>
    .portable-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:1rem 3vw;flex-wrap:wrap}
    .portable-header strong{font-size:1rem}
    .portable-notice{padding:0 3vw;font-size:14px;line-height:1.55;max-width:78ch}
    #btn-unlock-pro[hidden]{display:none!important}
    .settings-section p{font-size:14px;line-height:1.7}
  </style></head>`);
  const zip = new JSZip();
  const folder = zip.folder('funweb-' + edition.toLowerCase());
  folder.file('index.html', html);
  folder.file('NOTICE-QRCode.txt', await readFile(join(root,'qr/vendor/LICENSE')));
  folder.file('VERSION.txt', `fun(web) ${edition} local copy\nBuild ${version}\n`);
  for (const name of await readdir(join(root, 'funweb/portable'))) {
    if (name === 'FREE.txt') continue;
    const source = !pro && name === 'START-HERE.txt' ? 'FREE.txt' : name;
    folder.file(name, await readFile(join(root, 'funweb/portable', source)));
  }
  const bytes = await zip.generateAsync({ type:'nodebuffer', compression:'DEFLATE', compressionOptions:{level:9} });
  return {bytes, html};
}
