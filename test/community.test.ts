import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { communitySelection, scanCommunity } from '../src/community.js';
import { contributions } from '../src/contributions.js';
import * as processes from '../src/process.js';
import * as scc from '../src/scc.js';

const fixture = mkdtempSync(join(tmpdir(), 'csa-shared-'));
const email = 'ada@example.invalid';
const selection = communitySelection('Ada', 'Team/Widget', email);
if (!selection) throw new Error('Expected a community selection.');
const info = {
  full_name: 'Team/Widget',
  private: false,
  visibility: 'public',
  archived: false,
  disabled: false,
  fork: false,
  size: 2,
  default_branch: 'main',
  clone_url: 'https://unlisted.invalid/not-selected',
};

function git(cwd: string, ...args: string[]) {
  const { PATH, SystemRoot, TEMP, TMP, TMPDIR } = process.env;
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=other@example.invalid',
      '-c',
      'core.autocrlf=false',
      ...args,
    ],
    {
      cwd,
      env: {
        PATH,
        SystemRoot,
        TEMP,
        TMP,
        TMPDIR,
        ...processes.isolatedGitConfig,
        GIT_ALLOW_PROTOCOL: 'file',
      },
    },
  );
}

beforeAll(() => {
  git(fixture, 'init', '--template=', '-q', '-b', 'main');
  const source = join(fixture, 'shared.ts');
  writeFileSync(source, 'mine();\n// retained\nold();\n');
  git(fixture, 'add', 'shared.ts');
  git(fixture, 'commit', '-qm', 'first', '--author', `Ada <${email}>`);
  writeFileSync(source, 'mine();\n// retained\ntheirs();\n');
  git(fixture, 'commit', '-qam', 'second');
}, 20_000);
afterAll(() => rmSync(fixture, { recursive: true, force: true, maxRetries: 3 }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function isolate(shallow = false) {
  const request = vi.fn<typeof fetch>(async () => Response.json(info));
  vi.stubGlobal('fetch', request);
  const remote = vi
    .spyOn(processes, 'runRemote')
    .mockImplementation(async (_, cwd) =>
      git(
        cwd,
        'clone',
        '--quiet',
        '--template=',
        '--no-checkout',
        ...(shallow ? ['--depth=1'] : []),
        pathToFileURL(fixture).href,
        'history',
      ),
    );
  return { request, remote };
}

it('requires explicit identities and a bounded list of distinct third-party projects', () => {
  expect(communitySelection('Ada', undefined, undefined)).toBeUndefined();
  expect(communitySelection('Ada', ' Team/widget, OTHER/app ', email)?.repositories).toEqual([
    'team/widget',
    'other/app',
  ]);
  for (const names of [
    undefined,
    '',
    'Ada/own',
    'ADA/own',
    'one',
    'team/',
    'team/widget,',
    'team/..',
    'team/widget,TEAM/Widget',
    'team/project.git',
    'team/one/two',
    'https://github.com/team/repo',
    'team/a?b',
    'team/%2e',
    '-team/name',
    'team-/name',
    'team/name#ref',
    Array.from({ length: 11 }, (_, i) => `team/r${i}`).join(','),
  ]) {
    expect(() => communitySelection('Ada', names, email)).toThrow(/owner\/repo/);
  }
  for (const addresses of [undefined, '', 'invalid', `${email},`])
    expect(() => communitySelection('Ada', 'team/widget', addresses)).toThrow(/email/);
});

it('matches the CLI for mixed authors and reads only the explicit public repository', async () => {
  const binary = await scc.installScc(fixture, AbortSignal.timeout(60_000));
  vi.spyOn(scc, 'installScc').mockResolvedValue(binary);
  const { request, remote } = isolate();
  const local = await contributions([fixture], selection.emails);
  const result = await scanCommunity(selection);
  expect(result).toEqual(local);
  expect(result).toEqual({
    repositories: 1,
    files: 1,
    attributedLines: 2,
    nonblankLines: 2,
    code: { minimum: 1, maximum: 2 },
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(
    'https://api.github.com/repos/team/widget',
    expect.objectContaining({ redirect: 'error' }),
  );
  expect(JSON.stringify(request.mock.calls)).not.toMatch(/authorization|ada@/i);
  expect(remote).toHaveBeenCalledTimes(1);
  expect(remote).toHaveBeenCalledWith(
    'community',
    expect.any(String),
    expect.any(AbortSignal),
    'https://github.com/team/widget.git',
  );
  expect(existsSync(remote.mock.calls[0]?.[1] ?? '')).toBe(false);
}, 90_000);

it('fails closed on changed, unavailable, ineligible or oversized projects before cloning', async () => {
  const { request, remote } = isolate();
  for (const override of [
    { full_name: 'other/name' },
    { private: true },
    { visibility: 'internal' },
    { disabled: true },
    { archived: true },
    { fork: true },
    { size: 262145 },
    { size: -1 },
    { default_branch: '' },
  ]) {
    request.mockResolvedValueOnce(Response.json({ ...info, ...override }));
    await expect(scanCommunity(selection)).rejects.toThrow(/^Incomplete community scan\./);
  }
  request.mockResolvedValueOnce(new Response('secret project', { status: 404 }));
  await expect(scanCommunity(selection)).rejects.toThrow(/^Incomplete community scan\./);
  expect(remote).not.toHaveBeenCalled();
});

it('rejects a shallow history, a changed branch or a cancellation without exposing details', async () => {
  const { request, remote } = isolate(true);
  const message = /^Incomplete community scan\. No profile files written\.$/;
  await expect(scanCommunity(selection, AbortSignal.abort(Error(email)))).rejects.toThrow(message);
  expect(request).not.toHaveBeenCalled();
  await expect(scanCommunity(selection)).rejects.toThrow(message);
  request.mockResolvedValueOnce(Response.json({ ...info, default_branch: 'renamed' }));
  await expect(scanCommunity(selection)).rejects.toThrow(message);
  expect(remote).toHaveBeenCalledTimes(2);
  for (const [, work] of remote.mock.calls) expect(existsSync(work)).toBe(false);
}, 20_000);
