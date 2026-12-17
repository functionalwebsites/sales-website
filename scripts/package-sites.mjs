// Produce two independently deployable Cloudflare Pages directories.
// Run: node scripts/package-sites.mjs
import { cp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { createHash } from 'node:crypto';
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
  for (const path of paths) await cp(join(root, path), join(dest, path), { recursive: true });
}
// Keep the old builder and docs available during the browser-storage migration.
await copy(['index.html', 'build', 'blog', 'components', 'copy', 'docs', 'functions', 'get-a-quote', 'hosting', 'huntington-beach-web-design', 'img', 'pay', 'pricing', 'qr', 'services', 'static-websites', 'styles', 'tools', 'stripe-checkout.js', 'sitemap.xml', 'sw.js'], sales);
await mkdir(join(sales, 'build/pricing'), { recursive: true });
await cp(join(root, 'build/pricing/index.html'), join(sales, 'build/pricing/index.html'));
await copy(['build', 'docs', 'tools', 'qr', 'styles', 'img', 'components', 'stripe-checkout.js', 'sw.js'], funweb);
// Private invoice functionality belongs only to the sales deployment.
await rm(join(funweb, 'tools/invoice'), { recursive: true, force: true });
await mkdir(join(funweb, 'pricing'), { recursive: true });
await cp(join(root, 'build/pricing/index.html'), join(funweb, 'pricing/index.html'));
await cp(join(root, 'funweb/functions'), join(funweb, 'functions'), { recursive: true });
await cp(join(funweb, 'build/index.html'), join(funweb, 'index.html'));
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
    html = html.replace(/<link rel="stylesheet" href="\/styles\/appearance.css">\s*<script src="\/components\/appearance.js"><\/script>\s*/g, '');
        html = html.replaceAll('Functional Websites', 'Funweb').replaceAll('functional(Websites)', 'funweb.dev');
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
for (const file of ['index.html', 'build/index.html']) {
  const path = join(funweb, file);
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

let components = await readFile(join(funweb, 'components/components.js'), 'utf8');
const header = await readFile(join(root, 'funweb/components/header.html'), 'utf8');
const footer = await readFile(join(root, 'funweb/components/footer.html'), 'utf8');
const start = components.indexOf('  const fallbackMarkup = {');
const end = components.indexOf('\n  function renderComponent', start);
if (start < 0 || end < 0) throw new Error('Component structure changed');
components = components.slice(0, start) + `  const fallbackMarkup = ${JSON.stringify({header, footer})};\n` + components.slice(end);
await writeFile(join(funweb, 'components/components.js'), components);
await writeFile(join(funweb, 'components/header.html'), header);
await writeFile(join(funweb, 'components/footer.html'), footer);
await writeFile(join(funweb, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /build/\nSitemap: https://funweb.dev/sitemap.xml\n');
await writeFile(join(funweb, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ['', 'docs/', 'tools/', 'pricing/'].map(path => `<url><loc>https://funweb.dev/${path}</loc></url>`).join('') + '</urlset>');
await writeFile(join(funweb, '_routes.json'), JSON.stringify({version: 1, include: ['/', '/index.html', '/build', '/build/', '/build/index.html', '/tools/contact-form', '/tools/contact-form/*', '/api/*', '/webhook/*', '/build/blocks/*', '/build/templates/*', '/site-builder', '/site-builder/*', '/marketplace', '/marketplace/*'], exclude: []}));
await writeFile(join(funweb, '_redirects'), '/get-a-quote/* https://functionalwebsites.com/get-a-quote/:splat 302\n/services/* https://functionalwebsites.com/services/:splat 302\n/hosting/* https://functionalwebsites.com/hosting/:splat 302\n/pay/* https://functionalwebsites.com/pay/:splat 302\n');
// Missing files must return 404, not the builder HTML via Pages SPA fallback.
await writeFile(join(funweb, 'wrangler.toml'), 'name = "funweb-builder"\ncompatibility_date = "2024-01-01"\npages_build_output_dir = "."\n');
await writeFile(join(sales, 'wrangler.toml'), (await readFile(join(root, 'wrangler.toml'), 'utf8')).replace('pages_build_output_dir = "dist/sales"', 'pages_build_output_dir = "."'));
await writeFile(join(funweb, '404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found · Funweb</title><h1>Page not found</h1><p><a href="/">Return to the builder</a></p></html>');
// Apply one navigation and theme to every public product page, including tools.
await cp(join(root, 'funweb/index.html'), join(funweb, 'index.html'));
await cp(join(root, 'funweb/theme.css'), join(funweb, 'styles/funweb.css'));
await cp(join(root, 'funweb/download.js'), join(funweb, 'build/js/portable-download.js'));
const canvasTheme = await readFile(join(root, 'funweb/canvas-theme.css'), 'utf8');
const canvasScriptPath = join(funweb, 'build/js/editor-canvas.js');
let canvasScript = await readFile(canvasScriptPath, 'utf8');
const canvasThemeMarker = "${_projectData.globalCSS||''}\n</style>";
if (!canvasScript.includes(canvasThemeMarker)) throw new Error('Canvas stylesheet structure changed');
canvasScript = canvasScript.replace(canvasThemeMarker, () => "${_projectData.globalCSS||''}\n" + canvasTheme + '\n</style>');
await writeFile(canvasScriptPath, canvasScript);
// New URLs prevent a cached component script from mixing old navigation with a new theme.
const productVersion = createHash('sha256')
  .update(await readFile(join(root, 'funweb/theme.css')))
  .update(await readFile(join(funweb, 'build/offline-sw.js')))
  .update(await readFile(join(funweb, 'styles/shared.css')))
  .update(await readFile(join(funweb, 'build/vendor/jszip.min.js')))
  .update((await Promise.all((await readdir(join(funweb, 'build/js'), { recursive: true }))
    .filter(path => path.endsWith('.js')).sort()
    .map(path => readFile(join(funweb, 'build/js', path), 'utf8')))).join('\n'))
  .update(await readFile(join(root, 'build/setup.css')))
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
    html = html.replace(/<link rel="stylesheet" href="\/styles\/appearance.css">\s*<script src="\/components\/appearance.js"><\/script>\s*/g, '');
    const pageName = path.slice(funweb.length + 1).replace(/\/index\.html$/, '').replace(/^index\.html$/, 'home');
    html = html.replace('<body', `<body data-funweb-page="${pageName}"`);
    if (pageName === 'build') {
      html = versionWorker(html);
      html = html.replace('    <!-- GitHub -->', `    <section class="settings-section" id="portable-download-section">
        <h2 class="settings-section-title">Keep a local Pro copy</h2>
        <p class="settings-section-desc">Download the builder, with Pro editing features and the current premium templates included. The saved copy works without a fun(Web) activation server. Online integrations still need internet.</p>
        <p class="settings-section-desc">This downloads the app. Export your website ZIPs and custom library separately, then import them into the local copy.</p>
        <button type="button" class="btn btn-primary" onclick="downloadPortablePro(this)">Download Pro for local use</button>
        <p id="portable-download-status" class="settings-section-desc" role="status" aria-live="polite"></p>
      </section>\n    <!-- GitHub -->`);
      html = html.replace('</body>', '<script src="/build/js/portable-download.js"></script></body>');
      html = html.replace(/src="(\/build\/js\/[^"?]+\.js)"/g, `src="$1?v=${productVersion}"`);
    }
    html = html.replaceAll('href="/">Open the builder', 'href="https://build.funweb.dev/">Open the builder');
    html = html.replace('href="/build/setup.css"', `href="/build/setup.css?v=${productVersion}"`);
    html = html.replace('name="color-scheme" content="only light"', 'name="color-scheme" content="dark"');
    html = html.replaceAll('fun(web)', 'fun(Web)').replaceAll('Funweb', 'fun(Web)');
    html = html.replace(/<header class="topbar">[\s\S]*?<\/header>/g, '<div id="header-placeholder"></div>');
    if (!html.includes('id="header-placeholder"')) html = html.replace(/<body([^>]*)>/, '<body$1><div id="header-placeholder"></div>');
    html = html.replace(/<footer[ >][\s\S]*?<\/footer>/g, '<div id="footer-placeholder"></div>');
    if (!html.includes('id="footer-placeholder"') && !path.endsWith('/build/index.html')) html = html.replace('</body>', '<div id="footer-placeholder"></div></body>');
    html = html.replace(/<script src="\/components\/components.js"[^>]*><\/script>/g, '');
    html = html.replace('</body>', `<script src="/components/components.js?v=${productVersion}" defer></script></body>`);
    if (!html.includes('href="/styles/shared.css"')) html = html.replace('</head>', '<link rel="stylesheet" href="/styles/shared.css"></head>');
    html = html.replace(/<link rel="stylesheet" href="\/styles\/funweb.css">/g, '');
    html = html.replace('</head>', `<link rel="stylesheet" href="/styles/funweb.css?v=${productVersion}"></head>`);
    html = html.replace(/href="https:\/\/funweb.dev\/"([^>]*>)(Open (?:the )?Builder|Open (?:the )?builder|Start Building|Start building|Build Free|Build for Free|Try the Builder Free)/g, 'href="https://build.funweb.dev/"$1$2');
    await writeFile(path, html);
  }
}
await unifyProductPages(funweb);
const offlineWorker = join(funweb, 'build/offline-sw.js');
// Keep the worker's cache keys identical to the versioned URLs requested on first load.
const builderHtml = await readFile(join(funweb, 'build/index.html'), 'utf8');
const builderAssets = [...builderHtml.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="(\/(?:build|styles|components)\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)]
  .map(match => match[1]);
const workerSource = await readFile(offlineWorker, 'utf8');
await writeFile(offlineWorker, workerSource
  .replace('2026-11-29-pro-extras', `2026-11-29-pro-extras-${productVersion}`)
  .replace(/const FW_APP_ASSETS = \[[\s\S]*?\];/, `const FW_APP_ASSETS = ${JSON.stringify(builderAssets, null, 2)};`));

let themedComponents = await readFile(join(funweb, 'components/components.js'), 'utf8');
themedComponents = themedComponents.replace('<link rel="stylesheet" href="/styles/phone-contact.css">', `<link rel="stylesheet" href="/styles/phone-contact.css"><link rel="stylesheet" href="/styles/funweb.css?v=${productVersion}">`);
themedComponents = themedComponents.replaceAll("window.location.href = 'https://funweb.dev/'", "window.location.href = 'https://build.funweb.dev/'");
await writeFile(join(funweb, 'components/components.js'), themedComponents);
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
    filter: path => path !== join(funweb, 'functions'),
  });
  await import('../funweb/functions/api/pro-download.js');
}
console.log('Packaged dist/sales and dist/funweb. Neither has been deployed.');
