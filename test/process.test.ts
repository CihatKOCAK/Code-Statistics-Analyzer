import { afterEach, expect, it, vi } from 'vitest';
import { run, runRemote } from '../src/process.js';

type Callback = (error: Error | null, stdout: Buffer, stderr: Buffer) => void;
const execFile = vi.hoisted(() =>
  vi.fn((_file: string, _args: string[], _options: { env: NodeJS.ProcessEnv }, done: Callback) => {
    done(null, Buffer.from('ok'), Buffer.alloc(0));
    return {};
  }),
);
vi.mock('node:child_process', () => ({ execFile }));

const signal = new AbortController().signal;
const url = 'https://github.com/Ada/selected-repo.git';
const token = 'github_pat_test_only';
const encoded = Buffer.from(`x-access-token:${token}`).toString('base64');

afterEach(() => {
  execFile.mockClear();
  vi.unstubAllEnvs();
});

it('limits remote commands to shallow clones and reference reads with scoped credentials', async () => {
  for (const op of ['clone', 'refs', 'head'] as const) {
    await runRemote(op, '.', signal, url, token);
  }
  expect(execFile).toHaveBeenCalledTimes(3);
  const gitOptions = ['-c', 'http.followRedirects=false', '-c', 'credential.helper='];
  expect(execFile.mock.calls.map(([, args]) => args)).toEqual([
    [
      ...gitOptions,
      'clone',
      '--bare',
      '--template=',
      '--depth=1',
      '--single-branch',
      '--no-tags',
      '--no-recurse-submodules',
      '--',
      url,
      'objects.git',
    ],
    [...gitOptions, 'ls-remote', '--refs', url],
    [...gitOptions, 'ls-remote', '--symref', url, 'HEAD'],
  ]);
  for (const [file, , { env }] of execFile.mock.calls) {
    expect(file).toBe('git');
    expect(env).toMatchObject({
      HOME: '.',
      USERPROFILE: '.',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_TERMINAL_PROMPT: '0',
      GIT_ALLOW_PROTOCOL: 'https',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `http.${url}.extraHeader`,
      GIT_CONFIG_VALUE_0: `Authorization: Basic ${encoded}`,
    });
    expect(JSON.stringify(env)).not.toContain(token);
  }
});

it('never constructs an authenticated subprocess while Node can log its environment', async () => {
  vi.stubEnv('NODE_DEBUG', 'child_process');
  await expect(runRemote('clone', '.', signal, url, token)).rejects.toThrow('Disable Node debug');
  expect(execFile).not.toHaveBeenCalled();
});

it('clones community history without a checkout, shallow refs or credentials', async () => {
  vi.stubEnv('INPUT_PRIVATE-TOKEN', token);
  vi.stubEnv('INPUT_COMMUNITY-EMAILS', 'identity@example.invalid');
  await expect(runRemote('community', '.', signal, url, token)).rejects.toThrow('public');
  await runRemote('community', '.', signal, url);
  expect(execFile).toHaveBeenCalledTimes(1);
  const call = execFile.mock.calls[0];
  expect(call?.[1]).toEqual([
    '-c',
    'http.followRedirects=false',
    '-c',
    'credential.helper=',
    'clone',
    '--no-checkout',
    '--template=',
    '--reject-shallow',
    '--single-branch',
    '--no-tags',
    '--no-recurse-submodules',
    '--',
    url,
    'history',
  ]);
  expect(call?.[2].env).toMatchObject({ HOME: '.', GIT_ALLOW_PROTOCOL: 'https' });
  expect(JSON.stringify(call?.[2].env)).not.toMatch(/GIT_CONFIG_COUNT|github_pat|identity@/);
});

it('keeps credentials and Git tracing out of public, local and analyzer processes', async () => {
  vi.stubEnv('CSA_PRIVATE_TOKEN', token);
  vi.stubEnv('INPUT_PRIVATE-TOKEN', token);
  vi.stubEnv('GIT_CONFIG_VALUE_0', encoded);
  vi.stubEnv('GIT_TRACE_CURL', '1');
  await runRemote('clone', '.', signal, url, token);
  await runRemote('head', '.', signal, 'https://github.com/Ada/public.git');
  await run('git', ['rev-parse', 'HEAD'], '.', signal);
  await run('scc', ['.'], '.', signal);
  expect(execFile.mock.calls).toHaveLength(4);
  for (const [index, [, , { env }]] of execFile.mock.calls.entries()) {
    expect(env.GIT_TRACE_CURL).toBeUndefined();
    expect(env.GIT_ALLOW_PROTOCOL).toBe(index < 2 ? 'https' : '');
    expect(JSON.stringify(env)).not.toContain(token);
    if (index > 0) {
      expect(env.GIT_CONFIG_COUNT).toBeUndefined();
      expect(JSON.stringify(env)).not.toContain(encoded);
    }
  }
});

it('rejects malformed or redirected remote targets and malformed credentials before spawning', async () => {
  for (const target of [
    'http://github.com/Ada/example.git',
    'https://github.com.invalid/Ada/example.git',
    'https://user@github.com/Ada/example.git',
    'https://github.com/Ada/../other.git',
    'https://github.com/Ada/%2fother.git',
    'https://github.com/Ada/...git',
    'https://github.com/Ada/example.git.git',
    `${url}?query`,
    `${url}\n`,
  ]) {
    await expect(runRemote('clone', '.', signal, target, token)).rejects.toThrow('Invalid GitHub');
  }
  for (const secret of ['', 'ghp_classic', `${token}\n`, `${token} extra`]) {
    await expect(runRemote('refs', '.', signal, url, secret)).rejects.toThrow('Invalid private');
  }
  expect(execFile).not.toHaveBeenCalled();
});

it('sanitizes subprocess errors and cancellation reasons', async () => {
  const error = new Error(`${url} ${token} ${encoded}`);
  execFile.mockImplementationOnce((_file, _args, _options, done) => {
    done(error, Buffer.alloc(0), Buffer.from(error.message));
    return {};
  });
  for (const abort of [signal, AbortSignal.abort(error)]) {
    await expect(runRemote('clone', '.', abort, url, token)).rejects.toThrow(
      /^GitHub repository read failed\.$/,
    );
  }
  expect(execFile).toHaveBeenCalledTimes(1);
});
