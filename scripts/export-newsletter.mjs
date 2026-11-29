// Run: node scripts/export-newsletter.mjs
// Uses your authenticated Wrangler session. Output stays in git-ignored other-files/.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const raw = execFileSync('wrangler', ['kv', 'key', 'list', '--binding', 'NEWSLETTER', '--prefix', 'subscriber:', '--remote'], {
  cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: '7be79ee1f605530d556981450adaf45a' },
});
const keys = JSON.parse(raw);
const subscribers = keys.map(key => ({ key: key.name, ...key.metadata })).filter(item => item.email);
if (subscribers.length !== keys.length) throw new Error('Some records have no email metadata. Export stopped to avoid an incomplete list.');
subscribers.sort((a, b) => a.email.localeCompare(b.email));
const directory = new URL('../other-files/newsletter/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
await writeFile(new URL('subscribers.json', directory), JSON.stringify(subscribers, null, 2) + '\n', { mode: 0o600 });
await writeFile(new URL('emails.txt', directory), subscribers.map(item => item.email).join('\n') + (subscribers.length ? '\n' : ''), { mode: 0o600 });
console.log(`Exported ${subscribers.length} subscribers to other-files/newsletter/ (private, git-ignored).`);
