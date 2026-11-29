import { isInvoicePath, protectInvoice } from './_utils/invoice-auth.js';

const BUILDER_HOST = 'build.functionalwebsites.com';
const DOCS_HOST = 'docs.functionalwebsites.com';
const DOCS_ROUTES = new Set([
  'cloudflare',
  'clone-static',
  'custom-blocks',
  'custom-templates',
  'export-selfhost',
  'getting-started',
  'github'
]);
const PRO_EXTRA_ASSET_PATHS = new Set([
  '/build/blocks/testimonial-wall-block.json',
  '/build/blocks/youtube-embed-block.json',
  '/build/templates/plumber-website-template.json'
]);

export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (isInvoicePath(url.pathname)) return protectInvoice(context);

  if (url.pathname === '/marketplace' || url.pathname.startsWith('/marketplace/')) {
    return Response.redirect('https://build.funweb.dev/', 308);
  }

  // The sample article is an unpublished writing template, not a public post.
  if (/^\/blog\/hello-world(?:\/index\.html|\/)?$/.test(url.pathname)) {
    url.pathname = '/blog/';
    return Response.redirect(url.toString(), 308);
  }

  if (url.pathname === '/qrcode' || url.pathname === '/qrcode/') {
    url.pathname = '/qr/';
    return Response.redirect(url.toString(), 308);
  }

  if (PRO_EXTRA_ASSET_PATHS.has(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }

  if (url.pathname === '/robots.txt') {
    const body = robotsForHost(url.hostname);
    return new Response(body, {
      headers: {
        'content-type': 'text/plain; charset=UTF-8',
        'cache-control': 'public, max-age=3600'
      }
    });
  }

  if (url.pathname === '/site-builder' || url.pathname.startsWith('/site-builder/')) {
    url.pathname = url.pathname.replace(/^\/site-builder/, '/build');
    return Response.redirect(url.toString(), 308);
  }

  if (url.hostname === BUILDER_HOST && /^\/pricing(?:\/index\.html|\/)?$/.test(url.pathname)) {
    return context.env.ASSETS.fetch(new Request(new URL('/build/pricing/', url), context.request));
  }

  if (url.hostname === BUILDER_HOST && (url.pathname === '/' || url.pathname === '/index.html')) {
    const builderUrl = new URL('/build/', url);
    return context.env.ASSETS.fetch(new Request(builderUrl, context.request));
  }

  if (url.hostname === DOCS_HOST) {
    if (url.pathname === '/sitemap.xml') {
      const sitemapUrl = new URL('/docs/sitemap.xml', url);
      return context.env.ASSETS.fetch(new Request(sitemapUrl, context.request));
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      const docsUrl = new URL('/docs/', url);
      return context.env.ASSETS.fetch(new Request(docsUrl, context.request));
    }

    const firstSegment = url.pathname.split('/').filter(Boolean)[0];
    if (DOCS_ROUTES.has(firstSegment)) {
      const docsUrl = new URL(`/docs${url.pathname}`, url);
      return context.env.ASSETS.fetch(new Request(docsUrl, context.request));
    }
  }

  return context.next();
}

function robotsForHost(hostname) {
  if (hostname === BUILDER_HOST) {
    return [
      'User-agent: *',
      'Disallow: /'
    ].join('\n') + '\n';
  }

  if (hostname === DOCS_HOST) {
    return [
      'User-agent: *',
      'Disallow: /tools/invoice',
      'Disallow: /invoice/tools',
      'Allow: /',
      'Sitemap: https://docs.functionalwebsites.com/sitemap.xml'
    ].join('\n') + '\n';
  }

  return [
    'User-agent: *',
    'Disallow: /tools/invoice',
    'Disallow: /invoice/tools',
    'Allow: /',
    'Sitemap: https://functionalwebsites.com/sitemap.xml'
  ].join('\n') + '\n';
}
