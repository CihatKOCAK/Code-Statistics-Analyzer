import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accessibleAccess, discover, privateAccess } from '../src/github.js';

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
  vi.unstubAllEnvs();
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

const hidden = { ...repo, private: true, visibility: 'private', name: 'Hidden' };
const token = 'github_pat_fixture';
const access = privateAccess(['hidden'], token);

it.each(['NODE_DEBUG', 'NODE_DEBUG_NATIVE'])(
  'rejects %s before starting private discovery',
  async (key) => {
    vi.stubEnv(key, '*');
    await expect(discover('Ada', { privateAccess: access })).rejects.toThrow('Disable Node debug');
    expect(request).not.toHaveBeenCalled();
  },
);

it('looks up only selected private repositories with a separate token after public pagination', async () => {
  request
    .mockResolvedValueOnce(Response.json([repo], next))
    .mockResolvedValueOnce(Response.json([{ ...repo, name: 'archive', archived: true }]))
    .mockResolvedValueOnce(Response.json({ ...hidden, clone_url: 'https://other.invalid' }, next))
    .mockResolvedValueOnce(Response.json({ ...hidden, name: 'my.v2' }));
  const result = await discover('ada', {
    token: 'public',
    privateAccess: privateAccess(['hidden', 'my.v2'], token),
  });
  expect(result).toEqual({
    repositories: [
      { owner: 'Ada', name: 'example', branch: 'release/stable', sizeKiB: 12 },
      { owner: 'Ada', name: 'Hidden', branch: 'release/stable', sizeKiB: 12, private: true },
      { owner: 'Ada', name: 'my.v2', branch: 'release/stable', sizeKiB: 12, private: true },
    ],
    excluded: 1,
  });
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    'https://api.github.com/users/ada/repos?type=owner&per_page=100&page=1',
    'https://api.github.com/users/ada/repos?type=owner&per_page=100&page=2',
    'https://api.github.com/repos/ada/hidden',
    'https://api.github.com/repos/ada/my.v2',
  ]);
  for (const [i, [, init]] of request.mock.calls.entries()) {
    expect(init).toMatchObject({ method: 'GET', redirect: 'error' });
    expect(new Headers(init?.headers).get('authorization')).toBe(
      i < 2 ? 'Bearer public' : `Bearer ${token}`,
    );
  }
});

it('rejects missing, broad, duplicate and ambiguous private selections before any request', async () => {
  for (const names of [
    [],
    [''],
    ['hidden', 'HIDDEN'],
    ['Ada/hidden'],
    ['../repo'],
    ['.'],
    ['..'],
    ['a.'],
    ['*'],
    ['all?'],
    ['private#fragment'],
    ['x%2Fy'],
    ['foo.GIT'],
    [' a'],
    ['a b'],
    ['a'.repeat(101)],
    Array.from({ length: 101 }, (_, i) => `name-${i}`),
  ]) {
    await expect(discover('Ada', { privateAccess: { names, token } })).rejects.toThrow('distinct');
  }
  expect(() => privateAccess(['hidden'], undefined)).toThrow('fine-grained');
  for (const value of [
    '',
    'ghp_classic',
    'ghs_installation',
    'github_pat_',
    'github_pat_a\nother',
    token,
  ]) {
    await expect(
      discover('Ada', { token, privateAccess: { names: ['hidden'], token: value } }),
    ).rejects.toThrow('fine-grained');
  }
  expect(request).not.toHaveBeenCalled();
});

it('skips excluded private names before lookup and applies fork and archive opt-ins', async () => {
  for (const include of [false, true]) {
    request
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ ...hidden, fork: true }))
      .mockResolvedValueOnce(Response.json({ ...hidden, name: 'old', archived: true }));
    const result = await discover('Ada', {
      privateAccess: privateAccess(['hidden', 'skip', 'old'], token),
      exclude: ['SKIP'],
      includeForks: include,
      includeArchived: include,
    });
    expect(result.excluded).toBe(include ? 1 : 3);
    expect(result.repositories.map((entry) => entry.name)).toEqual(
      include ? ['Hidden', 'old'] : [],
    );
  }
  expect(request).toHaveBeenCalledTimes(6);
  expect(request.mock.calls.some(([url]) => String(url).endsWith('/skip'))).toBe(false);
  expect(new Headers(request.mock.calls[0]?.[1]?.headers).has('authorization')).toBe(false);
});

it('fails the full scan when the selected private owner, name or visibility differs', async () => {
  for (const change of [
    { owner: { login: 'Ada', type: 'Organization' } },
    { owner: { login: 'Grace', type: 'User' } },
    { name: 'renamed' },
    { visibility: 'internal' },
    { visibility: 'public' },
    { private: false },
    { private: false, visibility: 'public' },
    { size: -1 },
  ]) {
    request
      .mockResolvedValueOnce(Response.json([repo]))
      .mockResolvedValueOnce(Response.json({ ...hidden, ...change }));
    const result = discover('Ada', { privateAccess: access });
    await expect(result).rejects.toThrow(/metadata/);
    await expect(result).rejects.not.toThrow(/hidden|github_pat|Grace|renamed/i);
  }
});

it('rejects a private selection already present in public discovery before sending credentials', async () => {
  request.mockResolvedValueOnce(Response.json([{ ...repo, name: 'Hidden' }]));
  await expect(discover('Ada', { privateAccess: access })).rejects.toThrow('overlaps');
  expect(request).toHaveBeenCalledTimes(1);
});

it('does not expose a private name, token, redirect or API response when access fails', async () => {
  const sensitive = `https://other.invalid/hidden?token=${token}`;
  for (const status of [301, 401, 403, 404, 429, 500, 0]) {
    request.mockResolvedValueOnce(Response.json([repo]));
    if (status) {
      request.mockResolvedValueOnce(
        new Response(sensitive, { status, headers: { location: sensitive } }),
      );
    } else request.mockRejectedValueOnce(new Error(sensitive));
    const result = discover('Ada', { privateAccess: access });
    await expect(result).rejects.toThrow(status ? `HTTP ${status}` : 'request failed');
    await expect(result).rejects.not.toThrow(/hidden|github_pat|other\.invalid/i);
  }
  expect(request).toHaveBeenCalledTimes(14);
});

it('enforces the combined repository limit before private requests', async () => {
  for (let page = 0; page < 5; page++) {
    const rows = Array.from({ length: 100 }, (_, i) => ({ ...repo, name: `repo-${page}-${i}` }));
    request.mockResolvedValueOnce(Response.json(rows, page < 4 ? next : undefined));
  }
  await expect(discover('Ada', { privateAccess: access })).rejects.toThrow('limit exceeded (500)');
  expect(request).toHaveBeenCalledTimes(5);
});

it('accepts 100 distinct private names in selection mode', () => {
  const names = Array.from({ length: 100 }, (_, i) => `name-${i}`);
  expect(privateAccess(names, token)).toEqual({ names, token });
});

const active = { ...hidden, disabled: false };
const automatic = { token: 'public', privateAccess: accessibleAccess(token) };
const user = { login: 'Ada', type: 'User' };

it('checks the token owner and pages over active personal private repositories with isolated credentials', async () => {
  request
    .mockResolvedValueOnce(Response.json([repo]))
    .mockResolvedValueOnce(Response.json(user))
    .mockResolvedValueOnce(
      Response.json(
        [
          active,
          { ...active, name: 'fork', fork: true },
          { ...active, name: 'archive', archived: true },
          { ...active, name: 'disabled', disabled: true },
          { ...active, name: 'excluded' },
          { ...active, name: 'organization', owner: { login: 'Ada', type: 'Organization' } },
          { ...active, owner: { login: 'Grace', type: 'User' } },
          { ...active, name: 'internal', visibility: 'internal' },
          { ...active, name: 'visible', private: false, visibility: 'public' },
        ],
        next,
      ),
    )
    .mockResolvedValueOnce(Response.json([{ ...active, name: 'other' }]));
  expect(
    await discover('ada', {
      ...automatic,
      includeArchived: true,
      includeForks: true,
      exclude: ['EXCLUDED'],
    }),
  ).toEqual({
    repositories: [
      { owner: 'Ada', name: 'example', branch: 'release/stable', sizeKiB: 12 },
      { owner: 'Ada', name: 'Hidden', branch: 'release/stable', sizeKiB: 12, private: true },
      { owner: 'Ada', name: 'other', branch: 'release/stable', sizeKiB: 12, private: true },
    ],
    excluded: 8,
  });
  const endpoint =
    'https://api.github.com/user/repos?affiliation=owner&visibility=private&sort=full_name&direction=asc&per_page=100';
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    'https://api.github.com/users/ada/repos?type=owner&per_page=100&page=1',
    'https://api.github.com/user',
    `${endpoint}&page=1`,
    `${endpoint}&page=2`,
  ]);
  for (const [i, [, init]] of request.mock.calls.entries()) {
    expect(init).toMatchObject({ method: 'GET', redirect: 'error' });
    expect(new Headers(init?.headers).get('authorization')).toBe(
      i === 0 ? 'Bearer public' : `Bearer ${token}`,
    );
  }
});

it('rejects ambiguous modes and unsafe automatic credentials before any request', async () => {
  expect(() => accessibleAccess('ghp_classic')).toThrow('fine-grained');
  expect(() => accessibleAccess(token, ` ${token} `)).toThrow('separate');
  const both = { ...access, ...automatic.privateAccess };
  await expect(discover('Ada', { privateAccess: both })).rejects.toThrow('one private access mode');
  await expect(discover('Ada', { ...automatic, token })).rejects.toThrow('separate');
  vi.stubEnv('NODE_DEBUG', '*');
  await expect(discover('Ada', automatic)).rejects.toThrow('Disable Node debug');
  expect(request).not.toHaveBeenCalled();
});

it('requires a matching authenticated personal account before listing private repositories', async () => {
  for (const data of [null, {}, { ...user, type: 'Organization' }, { ...user, login: 'Grace' }]) {
    request.mockResolvedValueOnce(Response.json([repo])).mockResolvedValueOnce(Response.json(data));
    await expect(discover('Ada', automatic)).rejects.toThrow(
      /^Private token owner does not match the requested GitHub user\.$/,
    );
  }
  expect(request).toHaveBeenCalledTimes(8);
});

it('retains public results when no active private repositories are accessible', async () => {
  for (const rows of [[], [{ ...active, archived: true }]]) {
    request
      .mockResolvedValueOnce(Response.json([repo]))
      .mockResolvedValueOnce(Response.json(user))
      .mockResolvedValueOnce(Response.json(rows));
    const result = await discover('Ada', automatic);
    expect(result.repositories.map((r) => r.name)).toEqual(['example']);
    expect(result.excluded).toBe(rows.length);
  }
});

it('rejects incomplete, unsafe and repeated private metadata without disclosing it', async () => {
  for (const rows of [
    [],
    [{ ...active, name: 'HIDDEN' }],
    [{ ...active, name: 'example' }],
    [{ ...active, name: 'secret.git' }],
    [{ ...active, disabled: undefined }],
    [{ ...active, archived: 'false' }],
    [{ ...active, private: undefined }],
  ]) {
    request
      .mockResolvedValueOnce(Response.json([repo]))
      .mockResolvedValueOnce(Response.json(user))
      .mockResolvedValueOnce(Response.json([active], next))
      .mockResolvedValueOnce(Response.json(rows));
    const result = discover('Ada', automatic);
    await expect(result).rejects.toThrow(/Invalid|Repeated/);
    await expect(result).rejects.not.toThrow(/hidden|example|secret|github_pat|https:/i);
  }
});

it('discards earlier pages and redacts the cause when private discovery times out', async () => {
  const deadline = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
  try {
    request
      .mockResolvedValueOnce(Response.json([repo]))
      .mockResolvedValueOnce(Response.json(user))
      .mockResolvedValueOnce(Response.json([active], next))
      .mockImplementationOnce(async (_url, options) => {
        deadline.abort(new Error(`hidden ${token}`));
        options?.signal?.throwIfAborted();
        return Response.json([]);
      });
    await expect(discover('Ada', automatic)).rejects.toThrow(/^GitHub API request timed out\.$/);
    expect(request).toHaveBeenCalledTimes(4);
  } finally {
    timeout.mockRestore();
  }
});

it('never publishes partial discovery or reveals private failure details', async () => {
  const sensitive = `https://other.invalid/hidden?token=${token}`;
  for (const failed of ['account', 'page', 'transport']) {
    request.mockResolvedValueOnce(Response.json([repo]));
    if (failed !== 'account')
      request
        .mockResolvedValueOnce(Response.json(user))
        .mockResolvedValueOnce(Response.json([active], next));
    if (failed === 'transport') request.mockRejectedValueOnce(new Error(sensitive));
    else request.mockResolvedValueOnce(new Response(sensitive, { status: 403 }));
    const result = discover('Ada', automatic);
    await expect(result).rejects.toThrow(/HTTP 403|request failed/);
    await expect(result).rejects.not.toThrow(/hidden|github_pat|other\.invalid/i);
  }
});

it('discovers more than 100 private repositories and counts all metadata against the combined limit', async () => {
  for (const count of [100, 101]) {
    const skipped = Array.from({ length: count }, (_, i) => ({
      ...repo,
      name: `fork-${i}`,
      fork: true,
    }));
    if (count > 100) request.mockResolvedValueOnce(Response.json(skipped.splice(0, 100), next));
    request
      .mockResolvedValueOnce(Response.json(skipped))
      .mockResolvedValueOnce(Response.json(user));
    for (let page = 0; page < 4; page++) {
      const rows = Array.from({ length: 100 }, (_, i) => ({
        ...active,
        name: `private-${page}-${i}`,
      }));
      request.mockResolvedValueOnce(Response.json(rows, page < 3 ? next : undefined));
    }
    const result = discover('Ada', automatic);
    if (count > 100) {
      await expect(result).rejects.toThrow('limit exceeded (500)');
    } else {
      expect((await result).repositories).toHaveLength(400);
    }
  }
});
