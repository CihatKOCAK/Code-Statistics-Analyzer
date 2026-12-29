import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createCache } from '../src/cache.js';
import { collect, currentRevision } from '../src/collect.js';
import { run, runRemote } from '../src/process.js';
import { emitReport } from '../src/profile.js';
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
const clones = new Map<string, string>();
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
  clones.clear();
  remote.mockImplementation(async (op, cwd, _signal, url) => {
    if (op === 'head') return head();
    if (op !== 'clone') throw new Error('Unexpected remote operation');
    clones.set(cwd, url);
    await mkdir(join(cwd, 'objects.git'));
    return Buffer.alloc(0);
  });
  vi.mocked(run).mockImplementation(async (_file, args, cwd) => {
    if (args.includes('rev-parse'))
      return Buffer.from(clones.get(cwd) === vault ? privateRevision : revision);
    if (args.includes('symbolic-ref')) return Buffer.from('refs/heads/main');
    if (args.includes('ls-tree')) return Buffer.alloc(0);
    throw new Error('Unexpected Git command');
  });
  vi.mocked(installScc).mockResolvedValue('scc');
  vi.mocked(analyze).mockImplementation(async (_exe, dir) => [
    {
      name: 'Go',
      code: clones.get(dirname(dir)) === vault ? 9 : 2,
      files: 1,
      comments: 0,
      blanks: 0,
    },
  ]);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
});

function expectAggregate(report: Report) {
  expect(report).toMatchObject({ includesPrivate: true, repositories: [], failures: [] });
  for (const json of [renderJson(report), renderJson(report, false)]) {
    expect(json).not.toMatch(/Ada|widget|vault|123456789|github_pat|public-token|[a-f0-9]{40}/i);
  }
}

it('rejects mismatched credentials and private cache probes before any network call', async () => {
  const source = { owner: 'Ada', name: 'fixture', branch: 'main', sizeKiB: 1 };
  const personal = { ...source, private: true as const };
  const signal = AbortSignal.timeout(5000);
  await expect(collect(source, root, signal, token)).rejects.toThrow(/credential selection/);
  await expect(collect(personal, root, signal)).rejects.toThrow(/credential selection/);
  await expect(currentRevision(personal, root, signal)).rejects.toThrow(/cannot use the cache/);
  expect(remote).not.toHaveBeenCalled();
});

it.each([
  { state: 'empty', refs: '' },
  { state: 'dangling HEAD', refs: `${revision}\trefs/heads/trunk\n` },
])('checks advertised refs after a clone with no local refs ($state)', async ({ refs }) => {
  const source = {
    owner: 'Ada',
    name: 'vault',
    private: true as const,
    branch: 'main',
    sizeKiB: 0,
  };
  const signal = new AbortController().signal;
  await mkdir(join(root, 'objects.git'));
  remote.mockResolvedValueOnce(Buffer.alloc(0)).mockResolvedValueOnce(Buffer.from(refs));
  vi.mocked(run)
    .mockRejectedValueOnce(new Error('Unborn HEAD'))
    .mockResolvedValueOnce(Buffer.from('refs/heads/main\n'))
    .mockResolvedValueOnce(Buffer.alloc(0));

  const result = collect(source, root, signal, token);
  if (refs) await expect(result).rejects.toThrow('Remote has no usable default branch.');
  else await expect(result).resolves.toMatchObject({ revision: null });
  expect(remote).toHaveBeenLastCalledWith('refs', root, signal, vault, token);
});

it('redacts engine setup diagnostics when private access was requested', async () => {
  const diagnostic = new Error('fixture/secret-path');
  vi.mocked(installScc).mockRejectedValueOnce(diagnostic).mockRejectedValueOnce(diagnostic);
  await expect(scanGitHub('Ada', mixed)).rejects.toThrow(
    /^Private scan could not finish\. No profile was generated\.$/,
  );
  await expect(scanGitHub('Ada')).rejects.toBe(diagnostic);
});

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

const automatic = { accessible: true as const, token };

it('keeps public counts anonymous when no accessible private repositories qualify', async () => {
  request
    .mockResolvedValueOnce(Response.json([project]))
    .mockResolvedValueOnce(Response.json(project.owner))
    .mockResolvedValueOnce(Response.json([{ ...hidden, disabled: true }]));
  const report = await scanGitHub('Ada', { privateAccess: automatic });
  expect(report).toMatchObject({
    complete: true,
    analyzed: 1,
    excluded: 1,
    code: 2,
    repositories: [],
    failures: [],
  });
  expect(report.includesPrivate).toBeUndefined();
});

function counts(name: string, code: number, files = 1) {
  return { name, code, files, comments: files, blanks: files * 2 };
}

function rankedScan(failLast = false) {
  // The largest download has the fewest source lines. Both final-page projects must win.
  const candidates = [
    'VAULT-Z',
    'vault-small',
    ...Array.from({ length: 98 }, (_, i) => `vault-${i}`),
    'vault-a',
    'vault-split',
  ].map((name) => ({ ...hidden, name, disabled: false, size: name === 'vault-small' ? 999 : 1 }));
  request
    .mockResolvedValueOnce(
      Response.json([
        project,
        { ...project, name: 'widget-2' },
        { ...project, name: 'old', archived: true },
      ]),
    )
    .mockResolvedValueOnce(Response.json(project.owner))
    .mockResolvedValueOnce(
      Response.json(candidates.slice(0, 100), { headers: { link: '<page2>; rel="next"' } }),
    )
    .mockResolvedValueOnce(Response.json(candidates.slice(100)));

  const shared = Object.freeze(counts('Go', 10));
  vi.mocked(analyze).mockImplementation(async (_exe, dir) => {
    const url = clones.get(dirname(dir));
    if (url?.includes('/widget')) return [counts('Rust', 1)];
    if (url?.endsWith('/vault-small.git')) return [counts('Java', 2, 500)];
    if (url?.endsWith('/VAULT-Z.git')) return [counts('Ruby', 5, 50)];
    if (url?.endsWith('/vault-a.git')) return [counts('TypeScript', 5)];
    if (url?.endsWith('/vault-split.git')) {
      if (failLast) throw new Error(`vault-split ${token}`);
      return [counts('Go', 3), counts('Rust', 3)];
    }
    return [shared];
  });
  return scanGitHub('Ada', { privateAccess: automatic, cache });
}

it('keeps every public project and ranks all private candidates by code then folded name', async () => {
  const report = await rankedScan();
  expectAggregate(report);
  expect(report).toMatchObject({
    complete: true,
    analyzed: 102,
    excluded: 3,
    failed: 0,
    files: 103,
    code: 993,
    comments: 103,
    blanks: 206,
    languages: [counts('Go', 983, 99), counts('Rust', 5, 3), counts('TypeScript', 5)],
  });
  expect(analyze).toHaveBeenCalledTimes(104);
  for (const method of [cache.read, cache.write]) {
    expect(vi.mocked(method).mock.calls.map(([key]) => key)).toEqual([
      'github:ada/widget',
      'github:ada/widget-2',
    ]);
  }
  expect(remote.mock.calls.filter(([, , , , auth]) => auth === token)).toHaveLength(102);
});

it('blocks publication if a private candidate fails after 100 successful measurements', async () => {
  const report = await rankedScan(true);
  expectAggregate(report);
  expect(report).toMatchObject({ complete: false, failed: 1, analyzed: 102, excluded: 2 });
  await expect(
    emitReport(root, report, { format: 'svg', allowPrivateStats: true, output: 'card.svg' }),
  ).rejects.toThrow('Cannot publish an incomplete report.');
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
