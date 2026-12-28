import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom';
import { server } from './preview-pages.ts';

const base = '/Code-Statistics-Analyzer/';
const canonical = `https://cihatkocak.github.io${base}`;
const image = 'social-preview.png';
const files = readdirSync('build/pages').sort();
assert.deepEqual(files, ['.nojekyll', 'index.html', image]);
for (const path of files) {
  const info = lstatSync(`build/pages/${path}`);
  assert.ok(info.isFile() && info.nlink === 1);
}
assert.equal(readFileSync('build/pages/.nojekyll').length, 0);

function checkPng(path: string, width: number, height: number) {
  const png = readFileSync(path);
  // PNG signature and the 13-byte IHDR chunk that carries the pixel dimensions.
  assert.equal(png.toString('hex', 0, 16), '89504e470d0a1a0a0000000d49484452', path);
  assert.equal(png.readUInt32BE(16), width, path);
  assert.equal(png.readUInt32BE(20), height, path);
  assert.equal(png.toString('ascii', png.length - 8, png.length - 4), 'IEND', path);
  return png;
}
const preview = checkPng('assets/social/generator.png', 1200, 630);
assert.ok(
  preview.equals(readFileSync(`build/pages/${image}`)),
  'Pages must copy the generator PNG',
);
assert.ok(checkPng('assets/social/repository.png', 1280, 640).length < 1_000_000);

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

// Crawlers must find a single, complete set of tags without running the generator.
const head = new DOMParser({ onError: onErrorStopParsing })
  .parseFromString(html, 'text/html')
  .getElementsByTagName('head')[0];
assert.ok(head);
const links = [...head.getElementsByTagName('link')].filter(
  (el) => el.getAttribute('rel') === 'canonical',
);
assert.deepEqual(
  links.map((el) => el.getAttribute('href')),
  [canonical],
);
const tags = [...head.getElementsByTagName('meta')];
function meta(key: string) {
  const attribute = key.startsWith('og:') ? 'property' : 'name';
  const matches = tags.filter((el) => el.getAttribute(attribute) === key);
  assert.equal(matches.length, 1, `Expected one ${key} tag`);
  const content = matches[0]?.getAttribute('content');
  assert.ok(content?.trim(), `Empty ${key} tag`);
  return content;
}
assert.equal(meta('og:url'), canonical);
assert.equal(meta('og:type'), 'website');
assert.equal(meta('og:site_name'), 'Code Statistics Analyzer');
assert.equal(meta('og:image'), canonical + image);
assert.equal(meta('og:image:type'), 'image/png');
assert.equal(meta('og:image:width'), '1200');
assert.equal(meta('og:image:height'), '630');
assert.equal(meta('twitter:card'), 'summary_large_image');
for (const field of ['title', 'description', 'image', 'image:alt']) {
  assert.equal(meta(`twitter:${field}`), meta(`og:${field}`));
}

// Test the same server as pages:preview. An ephemeral port keeps parallel checks independent.
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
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
  const pageHead = await fetch(origin + base, { method: 'HEAD' });
  assert.equal(pageHead.status, 200);
  assert.equal(await pageHead.text(), '');
  for (const method of ['GET', 'HEAD']) {
    const response = await fetch(origin + base + image, { method });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('content-length'), String(preview.length));
    const bytes = Buffer.from(await response.arrayBuffer());
    if (method === 'GET') assert.ok(bytes.equals(preview));
    else assert.equal(bytes.length, 0);
  }
  for (const route of [base, base + image]) {
    assert.equal((await fetch(origin + route, { method: 'POST' })).status, 405);
  }
  for (const route of [
    '/README.md',
    '/.git/config',
    `/${image}`,
    `${base}repository.png`,
    `${base}assets/social/generator.png`,
    `${base}assets/social/repository.png`,
    `${base}report.json`,
    `${base}%2e%2e/.env`,
  ]) {
    assert.equal((await fetch(origin + route)).status, 404);
  }
  console.log(
    'Verified social previews, shared assets, network policies, script hash, file list and preview routes.',
  );
} finally {
  server.close();
}
