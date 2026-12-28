import { once } from 'node:events';
import { createServer, type IncomingMessage, request } from 'node:http';
import { text } from 'node:stream/consumers';
import { expect, it, onTestFinished, vi } from 'vitest';
import { maxReportBytes, parseReport } from '../generator/report.ts';
import { createScanHandler } from '../scripts/preview-scan.ts';
import { type Report, renderJson, type scanGitHub } from '../src/scan.js';

const counts = { files: 1, code: 3, comments: 2, blanks: 1 };
const report: Report = {
  ...counts,
  analyzed: 1,
  excluded: 2,
  failed: 0,
  complete: true,
  engine: 'fixture',
  repositories: [{ name: 'sample-user/sensitive', revision: 'a'.repeat(40), code: 3 }],
  failures: [],
  languages: [{ name: 'Go', ...counts }],
};

async function fixture(timeoutMs?: number) {
  const scan = vi.fn<typeof scanGitHub>().mockResolvedValue(report);
  const server = createServer(createScanHandler({ scanGitHub: scan, renderJson }, timeoutMs));
  server.listen(0, '127.0.0.1');
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test port.');
  const port = address.port;

  async function send(
    headers: Record<string, string | string[]> = {},
    options: { method?: string; body?: string; signal?: AbortSignal } = {},
  ) {
    const client = request({
      hostname: '127.0.0.1',
      port,
      path: '/Code-Statistics-Analyzer/scan',
      method: options.method ?? 'POST',
      signal: options.signal,
      agent: false,
      headers: {
        host: '127.0.0.1:4173',
        origin: 'http://127.0.0.1:4173',
        'x-csa-login': 'sample-user',
        ...headers,
      },
    });
    const response = once(client, 'response');
    client.end(options.body);
    const [res] = (await response) as [IncomingMessage];
    return { status: res.statusCode, headers: res.headers, body: await text(res) };
  }
  return { scan, send };
}

it('runs an anonymous scan and returns only editor-compatible public counts', async () => {
  const { scan, send } = await fixture();
  const { status, headers, body } = await send({ 'sec-fetch-site': 'same-origin' });
  expect(status).toBe(200);
  expect(scan).toHaveBeenCalledWith('sample-user', { signal: expect.any(AbortSignal) });
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['access-control-allow-origin']).toBeUndefined();
  expect(parseReport(body)).toEqual({
    ...counts,
    analyzed: 1,
    excluded: 2,
    failed: 0,
    languages: report.languages,
  });
  expect(JSON.parse(body).repositories).toEqual([{ code: 3 }]);
  expect(body).not.toMatch(/sensitive|sample-user|fixture|revision|a{40}/);
});

it('rejects cross-site, authenticated, malformed and nonempty requests before discovery', async () => {
  const { scan, send } = await fixture();
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    expect((await send({}, { method })).status).toBe(405);
  }
  for (const [header, value] of [
    ['host', 'localhost:4173'],
    ['origin', 'null'],
    ['origin', 'http://127.0.0.1:41730'],
    ['sec-fetch-site', 'cross-site'],
    ['authorization', 'example'],
    ['cookie', 'test=1'],
  ] as const) {
    expect((await send({ [header]: value })).status).toBe(403);
  }
  for (const login of ['', '-x', 'x-', 'a--b', 'x/y', 'x.y', 'a b', 'x'.repeat(40), ['a', 'b']]) {
    expect((await send({ 'x-csa-login': login })).status).toBe(400);
  }
  expect((await send({}, { body: '{}' })).status).toBe(400);
  expect((await send({ 'transfer-encoding': 'chunked' })).status).toBe(400);
  expect(scan).not.toHaveBeenCalled();
});

it('never returns private, incomplete, inconsistent or oversized reports', async () => {
  const { scan, send } = await fixture();
  for (const fields of [
    { complete: false },
    { failed: 1, failures: [{ name: 'sensitive', stage: 'collection' }] },
    { includesPrivate: true as const },
    { code: 4 },
    { engine: 'é'.repeat(maxReportBytes / 2) },
  ]) {
    scan.mockResolvedValueOnce({ ...report, ...fields });
    expect(await send()).toMatchObject({ status: 422, body: '' });
  }
});

it('maps known discovery errors without forwarding diagnostics', async () => {
  const { scan, send } = await fixture();
  for (const [message, status] of [
    ['GitHub user not found (HTTP 404).', 404],
    ['GitHub API rate limit reached (HTTP 403). Try again later.', 429],
    ['Unexpected diagnostic with sensitive data', 422],
  ] as const) {
    scan.mockRejectedValueOnce(new Error(message));
    expect(await send()).toMatchObject({ status, body: '' });
  }
});

function pendingScan() {
  const started = Promise.withResolvers<AbortSignal>();
  const wait: typeof scanGitHub = async (_, options) => {
    const signal = options?.signal;
    if (!signal) throw new Error('Missing abort signal');
    started.resolve(signal);
    await once(signal, 'abort');
    throw new Error('Cancelled');
  };
  return { wait, started: started.promise };
}

it('allows one scan at a time and cancels it on disconnect', async () => {
  const { scan, send } = await fixture();
  const { wait, started } = pendingScan();
  scan.mockImplementationOnce(wait);
  const client = new AbortController();
  const pending = send({}, { signal: client.signal });
  const signal = await started;
  expect(await send()).toMatchObject({ status: 429, body: '' });
  expect(scan).toHaveBeenCalledTimes(1);
  const cancelled = once(signal, 'abort');
  client.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  await cancelled;
  expect((await send()).status).toBe(200);
});

it('aborts timed-out scans and releases the busy slot', async () => {
  const { scan, send } = await fixture(20);
  scan.mockImplementationOnce(pendingScan().wait);
  expect(await send()).toMatchObject({ status: 422, body: '' });
  expect((await send()).status).toBe(200);
});
