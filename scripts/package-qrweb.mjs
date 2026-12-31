import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Keep this folder relocatable so it can also be served at a dedicated origin.
export async function packageQRWeb(root, product) {
  const dest = join(product, 'qrweb');
  const read = file => readFile(join(dest, file), 'utf8');
  const data = async (file, mime) => 'data:' + mime + ';base64,' + (await readFile(join(dest, file))).toString('base64');
  await cp(join(root, 'funweb/qrweb'), dest, {recursive:true});
  const shared = {
    'appearance.js':'components/appearance.js',
    'palette.js':'funweb/components/palette.js',
    'qrcode.js':'qr/vendor/qrcode.js',
    'vendor/qrcode-LICENSE.txt':'qr/vendor/LICENSE',
    'regular.woff2':'styles/fonts/JetBrainsMono-Regular.woff2',
    'bold.woff2':'styles/fonts/JetBrainsMono-Bold.woff2'
  };
  for (const icon of ['icon.svg','icon-180.png','icon-192.png','icon-512.png']) shared[icon] = 'img/favicon/fw2027/' + icon;
  for (const [name, source] of Object.entries(shared)) await cp(join(root, source), join(dest, name));

  let html = await read('index.html');
  // Include the shared controls in both the installed app and the single-file copy.
  let css = await read('studio.css') + '\n' + await readFile(join(root, 'styles/qr-fields.css'), 'utf8') +
    '\n' + await readFile(join(root, 'funweb/components/wordmark.css'), 'utf8') +
    '\n' + (await readFile(join(root, 'styles/palette.css'), 'utf8')).replace('/img/favicon/fw2027/icon.svg', 'icon.svg') +
    '\n' + await readFile(join(root, 'funweb/components/palette.css'), 'utf8');
  await writeFile(join(dest, 'studio.css'), css);
  const icon = await data('icon.svg','image/svg+xml');
  for (const font of ['regular.woff2','bold.woff2']) css = css.replace(font, await data(font,'font/woff2'));
  css = css.replace('icon.svg', icon);
  html = html.replace('href="scan/"', 'href="https://qr.funweb.dev/scan/"')
    .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]+>/g, '')
    .replace('href="icon.svg"', 'href="' + icon + '"')
    .replace('<link rel="stylesheet" href="studio.css">', () => '<style>' + css + '</style>');
  const licenses = ['vendor/qrcode-LICENSE.txt','vendor/jsQR-LICENSE.txt','vendor/JetBrainsMono-OFL.txt'];
  for (const file of licenses) {
    const license = '<!-- ' + file + '\n' + (await read(file)).replaceAll('-->', '-- >') + '\n-->';
    html = html.replace('</body>', () => license + '</body>');
  }
  const scripts = [];
  for (const [tag, file] of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
    scripts.push(file);
    const code = (await read(file)).replace(/<\/script/gi, '<\\/script');
    html = html.replace(tag, () => '<script>' + code + '</script>');
  }
  await writeFile(join(dest,'qrweb.html'), html);
  const files = [...new Set(['./', 'scan/', 'scan/app.webmanifest', 'scan/scan.js', 'view/', 'viewer.js', 'scanner.css', ...Object.keys(shared), ...scripts, 'studio.css', 'app.webmanifest','qrweb.html', ...licenses])];
  const hash = createHash('sha256');
  for (const file of files) hash.update(await readFile(join(dest, file.endsWith('/') ? file + 'index.html' : file)));
  const worker = (await read('sw.js')).replace('VERSION', hash.digest('hex').slice(0,16)).replace('ASSETS', JSON.stringify(files));
  await writeFile(join(dest,'sw.js'), worker);
}
