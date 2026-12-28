import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

// Match a project Pages URL without serving the checkout or accepting uploads.
const path = '/Code-Statistics-Analyzer/';
const html = readFileSync('build/pages/index.html');
export const server = createServer((request, response) => {
  const route = request.url?.split('?')[0];
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  } else if (route === '/' || route === path.slice(0, -1)) {
    response.writeHead(302, { Location: path }).end();
  } else if (route === path || route === `${path}index.html`) {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : html);
  } else {
    response.writeHead(404).end();
  }
});
if (import.meta.main) {
  server.listen(4173, '127.0.0.1', () => {
    console.log(`Local preview at http://127.0.0.1:4173${path} (Ctrl+C to stop)`);
  });
}
