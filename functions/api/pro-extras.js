import { handleOptions, json } from '../_utils/http.js';
import { PRO_EXTRA_FILES, collectProExtras } from '../_utils/pro-extras.js';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function onRequest({ request, env }) {
  const options = handleOptions(request);
  if (options) return options;
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, headers);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid request.' }, 400, headers); }
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (token.length < 20 || token.length > 512) return json({ error: 'A valid Pro token is required.' }, 401, headers);
  try {
    if (!env.TOKENS || !env.ASSETS) throw new Error('Missing binding');
    if (!await env.TOKENS.get(`token:${token}`)) return json({ error: 'That Pro token could not be verified.' }, 401, headers);
    const packs = await Promise.all(PRO_EXTRA_FILES.map(async path => {
      const response = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
      if (!response.ok) throw new Error('Missing included extra');
      return response.json();
    }));
    return json(collectProExtras(packs), 200, headers);
  } catch {
    return json({ error: 'Included Pro extras are temporarily unavailable. Please try again.' }, 503, headers);
  }
}
