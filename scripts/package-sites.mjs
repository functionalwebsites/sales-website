// Produce two independently deployable Cloudflare Pages directories.
// Run: node scripts/package-sites.mjs
import { cp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { packageQRWeb } from './package-qrweb.mjs';
import { packagePortable } from './package-portable.mjs';
import { PRO_EXTRA_FILES } from '../functions/_utils/pro-extras.js';
const root = resolve(import.meta.dirname, '..');
const out = join(root, 'dist');
const sales = join(out, 'sales');
const funweb = join(out, 'funweb');
await rm(sales, { recursive: true, force: true });
await rm(funweb, { recursive: true, force: true });
await Promise.all([mkdir(sales, { recursive: true }), mkdir(funweb, { recursive: true })]);
async function copy(paths, dest) {
  for (const path of paths) await cp(join(root, path), join(dest, path), {
    recursive: true,
    // Retain original artwork in source, outside the published sites.
    filter: source => source !== join(root, 'styles/themes') && !source.endsWith('/.DS_Store'),
  });
}
// Keep the old builder and docs available during the browser-storage migration.
await copy(['index.html', 'build', 'blog', 'components', 'copy', 'docs', 'functions', 'get-a-quote', 'hosting', 'huntington-beach-web-design', 'img', 'pay', 'pricing', 'qr', 'services', 'static-websites', 'styles', 'tools', 'stripe-checkout.js', 'sitemap.xml', 'sw.js'], sales);
await mkdir(join(sales, 'build/pricing'), { recursive: true });
await cp(join(root, 'build/pricing/index.html'), join(sales, 'build/pricing/index.html'));
await copy(['build', 'docs', 'tools', 'qr', 'styles', 'img', 'components', 'stripe-checkout.js', 'sw.js'], funweb);
// Keep the shared controls in the versioned stylesheet, including offline copies.
const appearance = (await readFile(join(root, 'styles/appearance.css'), 'utf8'))
  .replace("@import url('fields.css');", await readFile(join(root, 'styles/fields.css'), 'utf8'))
  .replace("@import url('palette.css');", await readFile(join(root, 'styles/palette.css'), 'utf8'));
for (const site of [sales, funweb]) await writeFile(join(site, 'styles/appearance.css'), appearance);
// Both sites use the same accessible color engine, handset icons and typography.
for (const asset of ['components/site.js', 'components/search.js']) {
  await rm(join(funweb, asset), { force: true });
}
// Private invoice functionality belongs only to the sales deployment.
await rm(join(funweb, 'tools/invoice'), { recursive: true, force: true });
await mkdir(join(funweb, 'pricing'), { recursive: true });
await cp(join(root, 'build/pricing/index.html'), join(funweb, 'pricing/index.html'));
await cp(join(root, 'funweb/functions'), join(funweb, 'functions'), { recursive: true });
const mapLinks = text => text
  .replaceAll('https://build.functionalwebsites.com', 'https://build.funweb.dev')
  .replaceAll('https://docs.functionalwebsites.com', 'https://funweb.dev/docs')
  .replaceAll('https://functionalwebsites.com/docs', 'https://funweb.dev/docs')
  .replaceAll('https://functionalwebsites.com/styles/', '/styles/')
  .replaceAll('https://functionalwebsites.com/qr/', 'https://funweb.dev/qr/')
  .replaceAll("window.location.hostname === 'build.functionalwebsites.com'", "['build.funweb.dev'].includes(window.location.hostname) || window.location.hostname.endsWith('.pages.dev')")
  .replaceAll('Functional Websites Site Builder', 'Funweb Site Builder');
async function transform(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await transform(path);
    else if (['.html', '.js', '.css', '.xml'].includes(extname(path))) {
      await writeFile(path, mapLinks(await readFile(path, 'utf8')));
    }
  }
}
await transform(funweb);
// Product pages carry Funweb branding, while service links keep their destination.
for (const folder of ['docs', 'tools', 'pricing', 'qr']) {
  async function brand(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await brand(path);
      else if (entry.name.endsWith('.html')) {
        let html = await readFile(path, 'utf8');
        html = html.replaceAll('Functional Websites', 'Funweb').replaceAll('functional(Websites)', 'funweb.dev');
        if (path === join(funweb, 'tools/index.html')) {
          html = html.replace('<section class="grid">', `<section class="grid">
      <article class="card">
        <h2>qr(web)</h2>
        <p>Put an entire tiny website on paper. Design, print and read a QR code offline.</p>
        <a class="button" href="https://qr.funweb.dev/">Open the studio</a>
      </article>`);
        }
        if (folder === 'tools') {
          html = html.replace(/<header class="topbar">[\s\S]*?<\/header>/, '<div id="header-placeholder" style="height:72px"></div>');
          html = html.replace(/<footer>[\s\S]*?<\/footer>/, '<div id="footer-placeholder"></div>');
          html = html.replace('</body>', '<script src="/components/components.js" defer></script></body>');
        }
        await writeFile(path, html);
      }
    }
  }
  await brand(join(funweb, folder));
}

for (const path of ['build/blocks', 'build/templates']) await rm(join(funweb, path), { recursive: true, force: true });
{
  const path = join(funweb, 'build/index.html');
  let html = await readFile(path, 'utf8');
  html = html.replace('href="https://funweb.dev/">Open the old builder', 'href="https://build.functionalwebsites.com/">Open the old builder');
  const dashboardHeader = html.match(/<header class="header">[\s\S]*?<\/header>/);
  if (!dashboardHeader) throw new Error('Builder dashboard header not found');
  const controls = dashboardHeader[0].match(/<button[^>]*id="btn-(?:settings|unlock-pro)"[\s\S]*?<\/button>/g);
  if (controls?.length !== 2) throw new Error('Builder account controls not found');
  html = html.replace(dashboardHeader[0], '<div id="header-placeholder" style="height:72px;min-height:72px;flex-shrink:0"></div><div role="group" aria-label="Builder account" style="display:flex;justify-content:flex-end;gap:8px;padding:8px 24px;flex-shrink:0">' + controls.join('') + '</div>');
  html = html.replace(/<nav aria-label="Workshop resources"[\s\S]*?<\/nav>/, '');
  html = html.replace('</body>', '<script src="/components/components.js" defer></script></body>');
  await writeFile(path, html);
}

const components = await readFile(join(root, 'funweb/components/palette.js'), 'utf8') +
  await readFile(join(root, 'funweb/components/site.js'), 'utf8');
const header = await readFile(join(root, 'funweb/components/header.html'), 'utf8');
const footer = await readFile(join(root, 'funweb/components/footer.html'), 'utf8');
await writeFile(join(funweb, 'components/header.html'), header);
await writeFile(join(funweb, 'components/footer.html'), footer);
await writeFile(join(funweb, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /build/\nSitemap: https://funweb.dev/sitemap.xml\n');
await writeFile(join(funweb, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ['', 'docs/', 'tools/', 'qrweb/', 'pricing/', ...(await readdir(join(funweb, 'docs'), {withFileTypes:true})).filter(entry=>entry.isDirectory()).map(entry=>'docs/'+entry.name+'/')].map(path => `<url><loc>https://funweb.dev/${path}</loc></url>`).join('') + '</urlset>');
await writeFile(join(funweb, '_routes.json'), JSON.stringify({version: 1, include: ['/', '/index.html', '/download', '/download/*', '/build', '/build/', '/build/index.html', '/tools/contact-form', '/tools/contact-form/*', '/api/*', '/webhook/*', '/build/blocks/*', '/build/templates/*', '/site-builder', '/site-builder/*', '/marketplace', '/marketplace/*'], exclude: []}));
await writeFile(join(funweb, '_redirects'), '/get-a-quote/* https://functionalwebsites.com/get-a-quote/:splat 302\n/services/* https://functionalwebsites.com/services/:splat 302\n/hosting/* https://functionalwebsites.com/hosting/:splat 302\n/pay/* https://functionalwebsites.com/pay/:splat 302\n');
// Missing files must return 404, not the builder HTML via Pages SPA fallback.
await writeFile(join(funweb, 'wrangler.toml'), 'name = "funweb-builder"\ncompatibility_date = "2024-01-01"\npages_build_output_dir = "."\n');
await writeFile(join(sales, 'wrangler.toml'), (await readFile(join(root, 'wrangler.toml'), 'utf8')).replace('pages_build_output_dir = "dist/sales"', 'pages_build_output_dir = "."'));
await writeFile(join(funweb, '404.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found · Funweb</title></head><body><main><h1>Page not found</h1><p><a href="https://funweb.dev/">Return home</a></p></main></body></html>');
// Apply one navigation and theme to every public product page, including tools.
await cp(join(root, 'funweb/builder.css'), join(funweb, 'styles/builder.css'));
const navigationCSS = await readFile(join(root, 'funweb/components/wordmark.css'), 'utf8') +
  await readFile(join(root, 'funweb/components/navigation.css'), 'utf8');
await writeFile(join(funweb, 'styles/navigation.css'), navigationCSS);
await cp(join(root, 'funweb/index.html'), join(funweb, 'index.html'));
const themeCSS = await readFile(join(root, 'funweb/theme.css'), 'utf8') +
  await readFile(join(root, 'funweb/components/palette.css'), 'utf8');
await writeFile(join(funweb, 'styles/funweb.css'), themeCSS);
await cp(join(root, 'funweb/download'), join(funweb, 'download'), {recursive:true});
await cp(join(root, 'funweb/download.js'), join(funweb, 'build/js/portable-download.js'));
const canvasTheme = await readFile(join(root, 'funweb/canvas-theme.css'), 'utf8');
const canvasScriptPath = join(funweb, 'build/js/editor-canvas.js');
let canvasScript = await readFile(canvasScriptPath, 'utf8');
const canvasThemeMarker = "${visualGlobalCSS(_projectData)}\n</style>";
if (!canvasScript.includes(canvasThemeMarker)) throw new Error('Canvas stylesheet structure changed');
canvasScript = canvasScript.replace(canvasThemeMarker, () => "${visualGlobalCSS(_projectData)}\n" + '</style>\n<style>\n' + canvasTheme + '\n</style>');
await writeFile(canvasScriptPath, canvasScript);
// New URLs prevent a cached component script from mixing old navigation with a new theme.
const productVersion = createHash('sha256')
  .update(await readFile(join(root, 'funweb/download/index.html')))
  .update(themeCSS)
  .update(await readFile(join(root, 'funweb/builder.css')))
  .update(navigationCSS)
  .update(appearance)
  .update(await readFile(join(root, 'styles/qr-fields.css')))
  .update(await readFile(join(root, 'components/appearance.js')))
  .update(await readFile(join(funweb, 'build/offline-sw.js')))
  .update(await readFile(join(funweb, 'styles/shared.css')))
  .update(await readFile(join(funweb, 'qr/vendor/qrcode.js')))
  .update(await readFile(join(funweb, 'build/vendor/jszip.min.js')))
  .update(await readFile(join(funweb, 'build/vendor/editor-kit.min.js')))
  .update((await Promise.all((await readdir(join(funweb, 'build/js'), { recursive: true }))
    .filter(path => path.endsWith('.js')).sort()
    .map(path => readFile(join(funweb, 'build/js', path), 'utf8')))).join('\n'))
  .update(await readFile(join(root, 'build/setup.css')))
  .update(await readFile(join(root, 'build/learn.css')))
  .update(await readFile(join(root, 'build/index.html')))
  .update((await Promise.all(PRO_EXTRA_FILES.map(path => readFile(join(root, path), 'utf8')))).join('\n'))
  .update(components).update(header).update(footer)
  .digest('hex').slice(0, 12);
// Version both the worker registration and its import across CDN cache updates.
const versionWorker = source => source.replaceAll("'/sw.js'", `'/sw.js?v=${productVersion}'`)
  .replaceAll("'/build/sw.js'", `'/build/sw.js?v=${productVersion}'`);
const settings = join(funweb, 'build/js/settings.js');
await writeFile(settings, versionWorker(await readFile(settings, 'utf8')));
for (const path of ['sw.js', 'build/sw.js']) {
  const worker = join(funweb, path);
  await writeFile(worker, (await readFile(worker, 'utf8')).replace('/build/offline-sw.js', `/build/offline-sw.js?v=${productVersion}`));
}
async function unifyProductPages(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['blocks', 'templates', 'vendor'].includes(entry.name)) await unifyProductPages(path);
      continue;
    }
    if (!entry.name.endsWith('.html')) continue;
    let html = await readFile(path, 'utf8');
    const pageName = path.slice(funweb.length + 1).replace(/\/index\.html$/, '').replace(/^index\.html$/, 'home');
    html = html.replace('<body', `<body data-funweb-page="${pageName}"`);
    if (pageName === 'build') {
      html = versionWorker(html);
      html = html.replace('    <!-- GitHub -->', `    <section class="settings-section" id="portable-download-section">
        <h2 class="settings-section-title">Keep a local Pro copy</h2>
        <a href="/download/">Download the builder and back up your websites</a>
      </section>\n    <!-- GitHub -->`);
    }
    if (pageName === 'build' || pageName === 'download') {
      html = html.replace(/src="(\/(?:build\/(?:js|vendor)|qr\/vendor)\/[^"?]+\.js)"/g, `src="$1?v=${productVersion}"`);
    }
    html = html.replaceAll('href="/">Open the builder', 'href="https://build.funweb.dev/">Open the builder');
    html = html.replace('href="/build/setup.css"', `href="/build/setup.css?v=${productVersion}"`);
    html = html.replace('href="/build/learn.css"', `href="/build/learn.css?v=${productVersion}"`);
    html = html.replaceAll('Funweb', 'fun(web)').replaceAll('fun(Web)', 'fun(web)');
    html = html.replace(/<header class="topbar">[\s\S]*?<\/header>/g, '<div id="header-placeholder"></div>');
    if (!html.includes('id="header-placeholder"')) html = html.replace(/<body([^>]*)>/, '<body$1><div id="header-placeholder"></div>');
    html = html.replace(/<div id="header-placeholder"[^>]*><\/div>/, '<div id="header-placeholder"></div>');
    html = html.replace(/<footer[ >][\s\S]*?<\/footer>/g, '<div id="footer-placeholder"></div>');
    if (!html.includes('id="footer-placeholder"') && pageName !== 'build') html = html.replace('</body>', '<div id="footer-placeholder"></div></body>');
    html = html.replace(/<script src="\/components\/(?:components|site|appearance|phone-contact)\.js"[^>]*><\/script>/g, '');
    html = html.replace('</body>', `<script src="/components/components.js?v=${productVersion}" defer></script></body>`);
    // Replace only page-level styles. Embedded form code and project previews are user content.
    const head = html.slice(0, html.indexOf('</head>'));
    let clean = head.replace(/<link [^>]*rel="(?:icon|apple-touch-icon|shortcut icon|mask-icon|manifest)"[^>]*>|<meta name="(?:theme-color|color-scheme|msapplication-[^"]+)"[^>]*>/g, '');
    const css = name => `<link rel="stylesheet" href="/styles/${name}.css?v=${productVersion}">`;
    if (pageName === 'build') {
      html = html.replace(/<div id="view-(dashboard|editor|settings)"/g, '<div role="main" id="view-$1"');
      clean += css('builder');
    } else {
      clean = clean.replace(/<style>[\s\S]*?<\/style>|<link rel="stylesheet"[^>]*>/g, '') + css('appearance');
      if (pageName === 'qr') clean += css('qr-fields');
      if (pageName.endsWith('pricing')) {
        html = html.replace('<!-- HERO -->', '<main>').replace('<div id="footer-placeholder">', '</main><div id="footer-placeholder">');
      }
      html = html.replace('<div id="header-placeholder">', '<nav aria-label="Skip"><a class="skip" href="#main">Skip to content</a></nav><div id="header-placeholder">');
      html = html.replace(/<main([^>]*)>/, (_, attrs) =>
        '<main' + attrs.replace(/ id="main"/, '') + ' id="main" tabindex="-1">');
      if (pageName === 'docs/cloudflare') {
        html = html.replace('<table>', '<div class="comparison-wrap" role="region" aria-label="Hosting comparison" tabindex="0"><table>')
          .replace('</table>', '</table></div>');
      }
      if (pageName === 'docs/custom-templates') {
        html = html.replace('<h3 style="margin-bottom:10px;">Templates can include</h3>', '<strong>Templates can include</strong>');
      }
      html = html.replace(/<button class="pricing-cta secondary" onclick="window.location.href='https:\/\/build.funweb.dev\/'">Get Started<\/button>/g,
        '<a class="pricing-cta secondary" href="https://build.funweb.dev/">Get Started</a>');
      html = html.replace(/<button[^>]+data-phone-contact[^>]*>714-988-3466<\/button>/g, '<a href="tel:+17149883466">714-988-3466</a> <a href="sms:+17149883466">text</a>');
      html = html.replace(/<h3>([^<]+)<\/h3>\s*(<p>[^<]+<\/p>)\s*<a href="([^"]+)">Learn More →<\/a>/g, '<h3><a href="$3">$1</a></h3>$2');
    }
    html = clean + css('funweb') + `
      <link rel="icon" type="image/svg+xml" href="/img/favicon/fw2027/icon.svg">
      <link rel="apple-touch-icon" href="/img/favicon/fw2027/icon-180.png">
      <meta name="theme-color" content="#ffffff">
      <script src="/components/appearance.js?v=${productVersion}"></script>` + html.slice(head.length);
    html = html.replace(/href="https:\/\/funweb.dev\/"([^>]*>)(Open (?:the )?Builder|Open (?:the )?builder|Start Building|Start building|Build Free|Build for Free|Try the Builder Free)/g, 'href="https://build.funweb.dev/"$1$2');
    await writeFile(path, html);
  }
}
await unifyProductPages(funweb);
await packageQRWeb(root, funweb);
const offlineWorker = join(funweb, 'build/offline-sw.js');
// Keep the worker's cache keys identical to the versioned URLs requested on first load.
const builderHtml = await readFile(join(funweb, 'build/index.html'), 'utf8');
const builderAssets = [...builderHtml.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="(\/(?:build|styles|components|qr)\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
  .map(match => match[1]);
builderAssets.push('/download/', `/build/js/portable-download.js?v=${productVersion}`, `/styles/appearance.css?v=${productVersion}`, `/styles/navigation.css?v=${productVersion}`, '/img/favicon/fw2027/icon.svg', '/img/favicon/fw2027/icon-180.png');
const workerSource = await readFile(offlineWorker, 'utf8');
await writeFile(offlineWorker, workerSource
  .replace(/const FW_BUILDER_CACHE = '[^']+';/, `const FW_BUILDER_CACHE = 'fw-builder-offline-${productVersion}';`)
  .replace(/const FW_APP_ASSETS = \[[\s\S]*?\];/, `const FW_APP_ASSETS = ${JSON.stringify(builderAssets, null, 2)};`));

await writeFile(join(funweb, 'components/components.js'), components.replace('PRODUCT_SHELL',
  () => JSON.stringify({header, footer, version:productVersion})));
await packagePortable({ root, product:funweb, version:productVersion });
if (process.argv.includes('--cloudflare-funweb')) {
  // Pages requires the output to stay inside its configured build root.
  const cloudflareOutput = join(root, 'funweb/dist');
  await rm(cloudflareOutput, { recursive: true, force: true });
  // Pages compiles functions from the build root, separately from static assets.
  const bundle = 'functions/_utils/portable-bundle.js';
  await cp(join(funweb, bundle), join(root, 'funweb', bundle));
  await cp(funweb, cloudflareOutput, {
    recursive: true,
    filter: path => path !== join(funweb, 'functions') && path !== join(funweb, 'wrangler.toml'),
  });
  await import('../funweb/functions/api/pro-download.js');
}
console.log('Packaged dist/sales and dist/funweb. Neither has been deployed.');
