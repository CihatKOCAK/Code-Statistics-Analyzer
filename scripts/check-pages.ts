import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { server } from './preview-pages.ts';

const files = readdirSync('build/pages').sort();
assert.deepEqual(files, ['.nojekyll', 'index.html']);
for (const path of files) {
  const info = lstatSync(`build/pages/${path}`);
  assert.ok(info.isFile() && info.nlink === 1);
}
assert.equal(readFileSync('build/pages/.nojekyll').length, 0);
const html = readFileSync('build/pages/index.html', 'utf8');
const offline = readFileSync('build/profile-card-generator.html', 'utf8');
const webPolicy = 'connect-src https://api.github.com;';
assert.ok(html.includes('data-mode="web"'));
assert.equal(
  html.replace(webPolicy, "connect-src 'none';").replace('data-mode="web"', 'data-mode="offline"'),
  offline,
);
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]+?)<\/script>/gi)];
assert.equal(scripts.length, 1);
const [script] = scripts;
assert.ok(script?.[2] && !script[1]);
const hash = createHash('sha256').update(script[2]).digest('base64');
const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
assert.ok(policy?.includes(`script-src 'sha256-${hash}';`));
assert.ok(policy?.includes("default-src 'none';") && policy.includes(webPolicy));
assert.ok(offline.includes("connect-src 'none';"));
assert.doesNotMatch(html, /SCRIPT_HASH|<!-- (?:app|styles) -->|<base\b/i);

// Test the same server as pages:preview. An ephemeral port keeps parallel checks independent.
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  const base = '/Code-Statistics-Analyzer/';
  for (const route of ['/', base.slice(0, -1)]) {
    const redirect = await fetch(origin + route, { redirect: 'manual' });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('location'), base);
  }
  for (const route of [base, `${base}index.html?preview=1`]) {
    const page = await fetch(origin + route);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await page.text(), html);
  }
  const head = await fetch(origin + base, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const post = await fetch(origin + base, { method: 'POST' });
  assert.equal(post.status, 405);
  for (const route of ['/README.md', '/.git/config', `${base}report.json`, `${base}%2e%2e/.env`]) {
    assert.equal((await fetch(origin + route)).status, 404);
  }
  console.log(
    'Verified shared assets, network policies, script hash, file list and preview routes.',
  );
} finally {
  server.close();
}
