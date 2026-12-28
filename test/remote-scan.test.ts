import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createCache } from '../src/cache.js';
import { run, runRemote } from '../src/process.js';
import { type Report, renderJson, scanGitHub } from '../src/scan.js';
import { analyze, installScc } from '../src/scc.js';

vi.mock('../src/process.js', () => ({ run: vi.fn(), runRemote: vi.fn() }));
vi.mock('../src/scc.js', () => ({ sccVersion: 'fixture', installScc: vi.fn(), analyze: vi.fn() }));

const project = {
  owner: { type: 'User', login: 'Ada' },
  name: 'widget',
  default_branch: 'main',
  size: 1,
  private: false,
  visibility: 'public',
  fork: false,
  archived: false,
};
const hidden = { ...project, name: 'vault', private: true, visibility: 'private', id: 123456789 };
const token = 'github_pat_fixture';
const mixed = { token: 'public-token', privateAccess: { names: ['vault'], token } };
const widget = 'https://github.com/Ada/widget.git';
const vault = 'https://github.com/Ada/vault.git';
const revision = 'a'.repeat(40);
const privateRevision = 'b'.repeat(40);
const head = (sha = revision, branch = 'main') =>
  Buffer.from(`ref: refs/heads/${branch}\tHEAD\n${sha}\tHEAD\n`);
const request = vi.fn<typeof fetch>();
const remote = vi.mocked(runRemote);
let root: string;
let cache: ReturnType<typeof createCache>;

beforeEach(async () => {
  vi.resetAllMocks();
  root = await mkdtemp(join(tmpdir(), 'csa-remote-'));
  cache = createCache(root, 'cache');
  vi.spyOn(cache, 'read');
  vi.spyOn(cache, 'write');
  vi.stubGlobal(
    'fetch',
    request.mockImplementation(async (url) =>
      Response.json(String(url).includes('/users/') ? [project] : hidden),
    ),
  );

  // Exercise the real HEAD parser and collection path without network or binaries.
  const privateDirs = new Set<string>();
  remote.mockImplementation(async (op, cwd, _signal, url) => {
    if (op === 'head') return head();
    if (op !== 'clone') throw new Error('Unexpected remote operation');
    if (url === vault) privateDirs.add(cwd);
    await mkdir(join(cwd, 'objects.git'));
    return Buffer.alloc(0);
  });
  vi.mocked(run).mockImplementation(async (_file, args, cwd) => {
    if (args.includes('rev-parse'))
      return Buffer.from(privateDirs.has(cwd) ? privateRevision : revision);
    if (args.includes('symbolic-ref')) return Buffer.from('refs/heads/main');
    if (args.includes('ls-tree')) return Buffer.alloc(0);
    throw new Error('Unexpected Git command');
  });
  vi.mocked(installScc).mockResolvedValue('scc');
  vi.mocked(analyze).mockImplementation(async (_exe, dir) => [
    { name: 'Go', code: privateDirs.has(dirname(dir)) ? 9 : 2, files: 1, comments: 0, blanks: 0 },
  ]);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
});

function expectAggregate(report: Report) {
  expect(report).toMatchObject({ includesPrivate: true, repositories: [], failures: [] });
  for (const json of [renderJson(report), renderJson(report, false)]) {
    expect(json).not.toMatch(/Ada|widget|vault|123456789|github_pat|public-token|[a-f0-9]{40}/);
  }
}

it('reuses public counts and always fetches selected private sources with their own credential', async () => {
  const first = await scanGitHub('Ada', { ...mixed, cache });
  expect(first).toMatchObject({ complete: true, analyzed: 2, code: 11, languages: [{ code: 11 }] });
  expectAggregate(first);
  expect(await scanGitHub('Ada', { ...mixed, cache })).toEqual(first);
  expect(cache.hits).toBe(1);
  expect(cache.read).toHaveBeenCalledTimes(2);
  expect(cache.write).toHaveBeenCalledTimes(1);
  expect(remote.mock.calls.map(([op, , , url, auth]) => [op, url, auth])).toEqual([
    ['head', widget, undefined],
    ['clone', widget, undefined],
    ['clone', vault, token],
    ['head', widget, undefined],
    ['clone', vault, token],
  ]);
  expect(
    request.mock.calls.map(([, init]) => new Headers(init?.headers).get('authorization')),
  ).toEqual(['Bearer public-token', `Bearer ${token}`, 'Bearer public-token', `Bearer ${token}`]);
});

it('aborts discovery after private access is revoked even with a populated public cache', async () => {
  await scanGitHub('Ada', { ...mixed, cache });
  remote.mockClear();
  request
    .mockResolvedValueOnce(Response.json([project]))
    .mockResolvedValueOnce(new Response(`vault ${token}`, { status: 404 }));
  await expect(scanGitHub('Ada', { ...mixed, cache })).rejects.toThrow(
    /^Private repository unavailable \(HTTP 404\)\.$/,
  );
  expect(remote).not.toHaveBeenCalled();
  expect(cache.hits).toBe(0);
});

it('redacts a private clone failure and marks the cached public subtotal as incomplete', async () => {
  await scanGitHub('Ada', { ...mixed, cache });
  remote.mockResolvedValueOnce(head()).mockRejectedValueOnce(new Error(`vault ${token}`));
  const partial = await scanGitHub('Ada', { ...mixed, cache });
  expect(partial).toMatchObject({ complete: false, failed: 1, analyzed: 1, code: 2 });
  expectAggregate(partial);
});

it('binds cached results to the cloned SHA when HEAD advances after the probe', async () => {
  remote.mockResolvedValueOnce(head('c'.repeat(40)));
  const result = await scanGitHub('Ada', { cache });
  expect(result.repositories[0]?.revision).toBe(revision);
  expect(await scanGitHub('Ada', { cache })).toEqual(result);
  expect(cache.hits).toBe(1);
  expect(analyze).toHaveBeenCalledTimes(1);
  expect(installScc).toHaveBeenCalledTimes(1);
});

it('never serves cached counts after a branch mismatch and a failed fresh clone', async () => {
  await scanGitHub('Ada', { cache });
  remote
    .mockResolvedValueOnce(head(revision, 'other'))
    .mockRejectedValueOnce(new Error('unavailable'));
  expect(await scanGitHub('Ada', { cache })).toMatchObject({
    complete: false,
    failed: 1,
    analyzed: 0,
    code: 0,
  });
  expect(cache.hits).toBe(0);
  expect(cache.write).toHaveBeenCalledTimes(1);
});
