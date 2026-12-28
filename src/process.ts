import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
import { checkPrivateToken } from './credentials.js';

// Git for Windows recognizes /dev/null but rejects Node's Windows device path.
export const isolatedGitConfig = {
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
};

// Local Git and analysis commands never inherit credentials or network access from Git.
export function run(
  file: string,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  input?: string,
): Promise<Buffer> {
  return execute(file, args, cwd, signal, input);
}

const githubRemote =
  /^https:\/\/github\.com\/[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?\/([a-zA-Z0-9._-]{1,100})\.git$/;

export async function runRemote(
  operation: 'clone' | 'refs' | 'head' | 'community',
  cwd: string,
  signal: AbortSignal,
  url: string,
  token?: string,
): Promise<Buffer> {
  const name = githubRemote.exec(url)?.[1];
  if (!name || name === '.' || name === '..' || /\.git$/i.test(name))
    throw new Error('Invalid GitHub remote.');
  if (operation === 'community' && token !== undefined)
    throw new Error('Community history must be public.');
  if (token !== undefined) checkPrivateToken(token);

  const args = ['-c', 'http.followRedirects=false', '-c', 'credential.helper='];
  if (operation === 'clone' || operation === 'community') {
    const history = operation === 'community';
    args.push(
      'clone',
      history ? '--no-checkout' : '--bare',
      '--template=',
      history ? '--reject-shallow' : '--depth=1',
      '--single-branch',
      '--no-tags',
      '--no-recurse-submodules',
      '--',
      url,
      history ? 'history' : 'objects.git',
    );
  } else if (operation === 'refs') args.push('ls-remote', '--refs', url);
  else args.push('ls-remote', '--symref', url, 'HEAD');

  // A URL-scoped header in transient Git configuration keeps credentials out of
  // command arguments, the cloned remote URL and subsequent local processes.
  const auth = token
    ? {
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `http.${url}.extraHeader`,
        GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
      }
    : {};
  try {
    // Use the isolated work directory for any implicit Git or libcurl credential lookup.
    return await execute('git', args, cwd, signal, undefined, {
      HOME: cwd,
      USERPROFILE: cwd,
      ...auth,
    });
  } catch {
    throw new Error('GitHub repository read failed.');
  }
}

function execute(
  file: string,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  input?: string,
  remoteConfig?: NodeJS.ProcessEnv,
): Promise<Buffer> {
  signal.throwIfAborted();
  const { PATH, SystemRoot, TEMP, TMP, TMPDIR } = process.env;
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      {
        cwd,
        env: {
          PATH,
          SystemRoot,
          TEMP,
          TMP,
          TMPDIR,
          LC_ALL: 'C',
          GIT_TERMINAL_PROMPT: '0',
          GIT_CEILING_DIRECTORIES: dirname(cwd),
          ...isolatedGitConfig,
          GIT_NO_REPLACE_OBJECTS: '1',
          GIT_ALLOW_PROTOCOL: remoteConfig ? 'https' : '',
          ...remoteConfig,
          GIT_LFS_SKIP_SMUDGE: '1',
          GIT_NO_LAZY_FETCH: '1',
          GOMEMLIMIT: '512MiB',
        },
        signal,
        timeout: 90_000,
        windowsHide: true,
        encoding: 'buffer',
        maxBuffer: 32 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        // Neither process diagnostics nor commands should expose untrusted data in Actions logs.
        if (error || (file !== 'git' && stderr.length)) {
          reject(new Error('Subprocess failed or exceeded a resource limit.'));
        } else resolve(stdout);
      },
    );
    child.stdin?.on('error', reject);
    child.stdin?.end(input);
  });
}
