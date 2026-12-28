import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { destination } from '../src/output.ts';
import { createScanHandler } from './preview-scan.ts';

async function readPageFile(name: string) {
  const file = await destination(process.cwd(), `build/pages/${name}`);
  return readFile(file.path);
}

// Match a project Pages URL without serving the checkout or accepting uploads.
const path = '/Code-Statistics-Analyzer/';
const pages = (await readPageFile('index.html')).toString('utf8');
const image = await readPageFile('social-preview.png');
// Only this loopback server has a scan endpoint. The static and offline files don't.
export function localPreviewHtml() {
  return pages
    .replace('data-mode="web"', 'data-mode="local"')
    .replace('connect-src https://api.github.com;', "connect-src 'self' https://api.github.com;");
}
// Imported servers only serve static files, including on ephemeral test ports.
const scan = import.meta.main
  ? createScanHandler(await import(new URL('../dist/scan.js', import.meta.url).href))
  : undefined;
const html = scan ? localPreviewHtml() : pages;
export const server = createServer((request, response) => {
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (scan && request.url === `${path}scan`) return void scan(request, response);
  const route = request.url?.split('?')[0];
  const isImage = route === `${path}social-preview.png`;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  } else if (route === '/' || route === path.slice(0, -1)) {
    response.writeHead(302, { Location: path }).end();
  } else if (route === path || route === `${path}index.html` || isImage) {
    const body = isImage ? image : html;
    response.writeHead(200, {
      'Content-Type': isImage ? 'image/png' : 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } else {
    response.writeHead(404).end();
  }
});
if (import.meta.main) {
  server.listen(4173, '127.0.0.1', () => {
    console.log(`Local preview at http://127.0.0.1:4173${path} (Ctrl+C to stop)`);
  });
}
