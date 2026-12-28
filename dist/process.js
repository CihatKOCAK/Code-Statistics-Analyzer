import { execFile } from 'node:child_process';
// Git for Windows recognizes /dev/null but rejects Node's Windows device path.
export const isolatedGitConfig = {
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
};
// No shell, credentials, user Git aliases, global filters, or repository-controlled PATH.
export function run(file, args, cwd, signal, input) {
    signal.throwIfAborted();
    const { PATH, SystemRoot, TEMP, TMP, TMPDIR } = process.env;
    return new Promise((resolve, reject) => {
        const child = execFile(file, args, {
            cwd,
            env: {
                PATH,
                SystemRoot,
                TEMP,
                TMP,
                TMPDIR,
                LC_ALL: 'C',
                GIT_TERMINAL_PROMPT: '0',
                ...isolatedGitConfig,
                GIT_NO_REPLACE_OBJECTS: '1',
                GIT_ALLOW_PROTOCOL: args.includes('clone') || args.includes('ls-remote') ? 'https' : '',
                GIT_LFS_SKIP_SMUDGE: '1',
                GIT_NO_LAZY_FETCH: '1',
                GOMEMLIMIT: '512MiB',
            },
            signal,
            timeout: 90_000,
            windowsHide: true,
            encoding: 'buffer',
            maxBuffer: 32 * 1024 * 1024,
        }, (error, stdout, stderr) => {
            // Neither process diagnostics nor commands should expose untrusted data in Actions logs.
            if (error || (file !== 'git' && stderr.length)) {
                reject(new Error('Subprocess failed or exceeded a resource limit.'));
            }
            else
                resolve(stdout);
        });
        child.stdin?.on('error', reject);
        child.stdin?.end(input);
    });
}
