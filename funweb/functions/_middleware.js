// Billing remains with Functional Websites.
// Only these existing public endpoints may be forwarded; this is not an open proxy.
const BACKEND_PATHS = new Set([
  '/api/validate-token', '/api/free-plan', '/api/pro-extras', '/api/marketplace/download',
  '/webhook/stripe/create-session'
]);
const PRIVATE_ASSETS = new Set([
  '/build/blocks/testimonial-wall-block.json',
  '/build/blocks/youtube-embed-block.json',
  '/build/templates/plumber-website-template.json'
]);
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname === '/marketplace' || url.pathname.startsWith('/marketplace/')) {
    return Response.redirect('https://build.funweb.dev/', 308);
  }
  // Backups must run on the origin that owns the saved websites and Pro token.
  if (url.hostname === 'funweb.dev' && ['/download', '/download/', '/download/index.html'].includes(url.pathname)) {
    return Response.redirect('https://build.funweb.dev/download/', 302);
  }
  if (url.hostname === 'funweb.dev' && (['/build', '/build/', '/build/index.html'].includes(url.pathname) || url.pathname.startsWith('/tools/contact-form'))) {
    const target = new URL(url.pathname.startsWith('/tools/') ? url.pathname : '/', 'https://build.funweb.dev');
    target.search = url.search;
    return Response.redirect(target.toString(), 302);
  }
  if (url.hostname === 'build.funweb.dev' && ['/', '/index.html'].includes(url.pathname)) {
    return context.env.ASSETS.fetch(new Request(new URL('/build/', url), context.request));
  }
  if (BACKEND_PATHS.has(url.pathname)) {
    const upstream = new URL(url.pathname, 'https://functionalwebsites.com');
    upstream.search = url.search;
    const response = await fetch(new Request(upstream, context.request), { redirect: 'manual' });
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(response.body, { status: response.status, headers });
  }
  if (PRIVATE_ASSETS.has(url.pathname)) return new Response('Not found', { status: 404 });
  if (url.pathname === '/site-builder' || url.pathname.startsWith('/site-builder/')) {
    return Response.redirect(new URL('/' + url.search, 'https://build.funweb.dev'), 302);
  }
  return context.next();
}
