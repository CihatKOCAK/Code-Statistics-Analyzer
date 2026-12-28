import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { discover } from '../src/github.js';

const repo = {
  owner: { login: 'Ada', type: 'User' },
  name: 'example',
  default_branch: 'release/stable',
  size: 12,
  private: false,
  visibility: 'public',
  fork: false,
  archived: false,
};
const next = { headers: { link: '<https://other.invalid/path>; rel="next"' } };
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', request.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('follows pagination on the fixed API origin and keeps the declared default branch', async () => {
  request
    .mockResolvedValueOnce(Response.json([repo, { ...repo, name: 'fork', fork: true }], next))
    .mockResolvedValueOnce(Response.json([{ ...repo, name: 'empty', size: 0 }]));
  expect(await discover('ada', { token: 'fake' })).toEqual({
    repositories: [
      { owner: 'Ada', name: 'example', branch: 'release/stable', sizeKiB: 12 },
      { owner: 'Ada', name: 'empty', branch: 'release/stable', sizeKiB: 0 },
    ],
    excluded: 1,
  });
  expect(request).toHaveBeenCalledTimes(2);
  for (const [index, [url, init]] of request.mock.calls.entries()) {
    expect(url).toBe(
      `https://api.github.com/users/ada/repos?type=owner&per_page=100&page=${index + 1}`,
    );
    expect(init?.redirect).toBe('error');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer fake');
  }
});

it('only includes public personal repositories, with opt-ins for forks and archives', async () => {
  const entries = [
    repo,
    { ...repo, name: 'archive', archived: true },
    { ...repo, name: 'fork', fork: true },
    { ...repo, name: 'org', owner: { login: 'Ada', type: 'Organization' } },
    { ...repo, owner: { login: 'Grace', type: 'User' } },
    { ...repo, name: 'secret', private: true },
    { ...repo, name: 'internal', visibility: 'internal' },
  ];
  request.mockImplementation(async () => Response.json(entries));
  const defaults = await discover('Ada');
  expect(defaults.excluded).toBe(6);
  expect(defaults.repositories.map((r) => r.name)).toEqual(['example']);
  expect(new Headers(request.mock.calls[0]?.[1]?.headers).has('authorization')).toBe(false);
  const optedIn = await discover('Ada', {
    includeForks: true,
    includeArchived: true,
    exclude: ['EXAMPLE', 'for'],
  });
  expect(optedIn.excluded).toBe(5);
  expect(optedIn.repositories.map((r) => r.name)).toEqual(['archive', 'fork']);
});

it('rejects a username containing a URL path before issuing a request', async () => {
  await expect(discover('../orgs/ada')).rejects.toThrow(/username/);
  expect(request).not.toHaveBeenCalled();
});

it('does not return page one when an API rate limit interrupts pagination', async () => {
  request.mockResolvedValueOnce(Response.json([repo], next)).mockResolvedValueOnce(
    new Response('', {
      status: 403,
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1700000000' },
    }),
  );
  await expect(discover('Ada')).rejects.toThrow(/rate limit.*2023-11-14T22:13:20/);
});

it('reports a secondary rate limit without retrying early', async () => {
  request.mockResolvedValueOnce(
    new Response('', { status: 429, headers: { 'retry-after': '90' } }),
  );
  await expect(discover('Ada')).rejects.toThrow(/rate limit.*90 seconds/);
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([401, 403, 404, 500, 206])(
  'handles HTTP %i without disclosing response text',
  async (status) => {
    request.mockResolvedValueOnce(new Response('secret', { status, statusText: 'secret' }));
    const result = discover('Ada', { token: 'secret' });
    await expect(result).rejects.toThrow(`HTTP ${status}`);
    await expect(result).rejects.not.toThrow(/secret/);
  },
);

it('redacts transport errors and respects external cancellation', async () => {
  request.mockImplementation(async (_url, options) => {
    options?.signal?.throwIfAborted();
    return Response.json([]);
  });
  const signal = AbortSignal.abort(new Error('secret'));
  await expect(discover('Ada', { signal })).rejects.toThrow(
    /^GitHub API request failed or cancelled\.$/,
  );
});

it('rejects malformed pages, unsafe names and missing metadata', async () => {
  for (const page of [
    null,
    {},
    [{ ...repo, name: '../path' }],
    [{ ...repo, default_branch: '--upload-pack' }],
    [{ ...repo, fork: undefined }],
    [{ ...repo, private: undefined }],
    [{ ...repo, size: -1 }],
  ]) {
    request.mockResolvedValueOnce(Response.json(page));
    await expect(discover('Ada')).rejects.toThrow(/Invalid/);
  }
});

it('rejects duplicated entries and disappearing pages', async () => {
  for (const last of [[repo], []]) {
    request
      .mockResolvedValueOnce(Response.json([repo], next))
      .mockResolvedValueOnce(Response.json(last));
    await expect(discover('Ada')).rejects.toThrow(/Repeated|incomplete/);
  }
});

it('fails closed when there are over 500 repositories even if all are excluded', async () => {
  for (let page = 0; page < 5; page++) {
    const rows = Array.from({ length: 100 }, (_, i) => ({
      ...repo,
      name: `r${page}-${i}`,
      fork: true,
    }));
    request.mockResolvedValueOnce(Response.json(rows, next));
  }
  await expect(discover('Ada')).rejects.toThrow(/limit exceeded.*500/);
  expect(request).toHaveBeenCalledTimes(5);
});
