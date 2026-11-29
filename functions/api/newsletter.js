export async function onRequest({ request, env }) {
  const reply = (body, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  if (request.method !== 'POST') return reply({ ok: false, error: 'Method not allowed.' }, 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return reply({ ok: false, error: 'Origin not allowed.' }, 403);
  if (!request.headers.get('Content-Type')?.includes('application/json')) return reply({ ok: false, error: 'JSON required.' }, 415);
  let data;
  try {
    const body = await request.text();
    if (body.length > 4096) return reply({ ok: false, error: 'Request too large.' }, 413);
    data = JSON.parse(body);
  } catch {
    return reply({ ok: false, error: 'Invalid request.' }, 400);
  }
  if (!data || typeof data !== 'object') return reply({ ok: false, error: 'Invalid request.' }, 400);
  if (data.company) return reply({ ok: true });
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ ok: false, error: 'Please enter a valid email address.' }, 400);
  const unavailable = () => reply({ ok: false, error: 'Email signup is unavailable right now. Please try again later.' }, 503);
  if (!env.NEWSLETTER) return unavailable();
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
    const key = 'subscriber:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    // One deterministic key per address; repeat signups preserve the record.
    const existing = await env.NEWSLETTER.get(key);
    if (!existing) {
      const subscriber = {
        email,
        source: data.source === 'homepage' ? 'homepage' : 'footer',
        consent: 'Receive emails from Functional Websites. Unsubscribe by email anytime.',
        subscribedAt: new Date().toISOString(),
      };
      await env.NEWSLETTER.put(key, JSON.stringify(subscriber), { metadata: subscriber });
    }
    return reply({ ok: true });
  } catch {
    return unavailable();
  }
}
