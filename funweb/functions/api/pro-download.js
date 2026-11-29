import { portableZipBase64, portableVersion } from '../_utils/portable-bundle.js';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const error = (message, status) => Response.json({ error: message }, { status, headers });

export async function onRequest({ request }) {
  if (request.method !== 'POST') return error('Method not allowed.', 405);
  let body;
  try { body = await request.json(); } catch { return error('Invalid request.', 400); }
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (token.length < 20 || token.length > 512) return error('A valid Pro purchase token is required.', 401);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const validation = await fetch('https://functionalwebsites.com/api/validate-token', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({token}), redirect:'manual', signal:controller.signal
    });
    if (validation.status >= 500) return error('Token verification is temporarily unavailable. Please try again.', 503);
    if (!validation.ok || (await validation.json()).valid !== true) return error('That Pro token could not be verified.', 401);
  } catch {
    return error('Token verification is temporarily unavailable. Please try again.', 503);
  } finally {
    clearTimeout(timeout);
  }
  // The archive is bundled with this function, never exposed as a public static file.
  const bytes = Uint8Array.from(atob(portableZipBase64), char => char.charCodeAt(0));
  return new Response(bytes, {
    headers: { ...headers, 'Content-Type':'application/zip',
      'Content-Disposition':`attachment; filename="funweb-pro-${portableVersion}.zip"` }
  });
}
