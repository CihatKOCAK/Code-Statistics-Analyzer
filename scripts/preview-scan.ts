import type { IncomingMessage, ServerResponse } from 'node:http';
import { maxReportBytes, parseReport } from '../generator/report.ts';
import { profileLogin } from '../generator/workflow.ts';

type Analyzer = Pick<typeof import('../src/scan.ts'), 'scanGitHub' | 'renderJson'>;
const host = '127.0.0.1:4173';

export function createScanHandler({ scanGitHub, renderJson }: Analyzer, timeoutMs = 5 * 60_000) {
  let busy = false;
  return async (request: IncomingMessage, response: ServerResponse) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (request.method !== 'POST') return response.writeHead(405, { Allow: 'POST' }).end();

    // Exact, single headers prevent cross-origin and ambiguous requests.
    const headers = request.headersDistinct;
    if (
      headers.host?.join() !== host ||
      headers.origin?.join() !== `http://${host}` ||
      (headers['sec-fetch-site'] && headers['sec-fetch-site'].join() !== 'same-origin') ||
      headers.authorization ||
      headers['proxy-authorization'] ||
      headers.cookie
    )
      return response.writeHead(403).end();
    const username = headers['x-csa-login']?.join();
    if (
      !username ||
      profileLogin(username) !== username ||
      headers['transfer-encoding'] ||
      (headers['content-length']?.join() ?? '0') !== '0'
    )
      return response.writeHead(400).end();
    if (busy) return response.writeHead(429).end();

    busy = true;
    const client = new AbortController();
    const cancel = () => client.abort();
    response.once('close', cancel);
    const signal = AbortSignal.any([client.signal, AbortSignal.timeout(timeoutMs)]);
    try {
      const report = await scanGitHub(username, { signal });
      signal.throwIfAborted();
      // Validate with the editor's parser, then retain only counts and language names.
      const stats = parseReport(renderJson(report, false));
      const json = JSON.stringify({
        ...stats,
        complete: true,
        failures: [],
        repositories: report.repositories.map(({ code }) => ({ code })),
      });
      if (Buffer.byteLength(json) > maxReportBytes) return response.writeHead(422).end();
      response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(json);
    } catch (error) {
      if (response.destroyed) return;
      const message = error instanceof Error && !signal.aborted ? error.message : '';
      if (message === 'GitHub user not found (HTTP 404).') return response.writeHead(404).end();
      if (message.startsWith('GitHub API rate limit reached')) return response.writeHead(429).end();
      response.writeHead(422).end();
    } finally {
      response.off('close', cancel);
      busy = false;
    }
  };
}
