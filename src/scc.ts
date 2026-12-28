import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { run } from './process.js';
import type { Language } from './types.js';

export const sccVersion = '4.1.0';
// GitHub release asset digests. Verify the archive BEFORE passing it to tar.
const platforms: Record<string, [string, string]> = {
  'linux-x64': [
    'Linux_x86_64.tar.gz',
    'c7328436d3027f4357d3d7853f7dc3ac2bbcb4ca08f1adad91a27c593884079b',
  ],
  'linux-arm64': [
    'Linux_arm64.tar.gz',
    '6e0d2a1f8d3540ba7df185477dec40bb7340f1b214bfd303147de5cad2bd7b8b',
  ],
  'darwin-x64': [
    'Darwin_x86_64.tar.gz',
    '7f705031228add7e55edded409179a60de6b538d41f153ba2922dee95adda50d',
  ],
  'darwin-arm64': [
    'Darwin_arm64.tar.gz',
    '7201c7aa4aace058d43308462cba72adb18f6094c08c0741727455976d0a0747',
  ],
  'win32-x64': [
    'Windows_x86_64.zip',
    '4a433984f45ff29c94eeb3af6db5b511c58f5bf74063dccedafcbf473cb8ff31',
  ],
  'win32-arm64': [
    'Windows_arm64.zip',
    'fdc1188bec07ab46fd391686c404abcd0bed92fffb5f1bb03aa9050dd7bc7f15',
  ],
};

async function download(asset: string, signal: AbortSignal) {
  const response = await fetch(
    `https://github.com/boyter/scc/releases/download/v${sccVersion}/scc_${asset}`,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]) },
  );
  if (!response.ok || !response.body) throw new Error('Cannot fetch scc.');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 16 * 1024 * 1024) throw new Error('Oversized archive.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function installScc(dir: string, signal: AbortSignal) {
  const target = platforms[`${process.platform}-${process.arch}`];
  if (!target) throw new Error('Unsupported scc platform.');
  const [asset, digest] = target;
  const archive = await (process.env.CSA_SCC_ARCHIVE
    ? readFile(process.env.CSA_SCC_ARCHIVE)
    : download(asset, signal)
  ).catch(() => {
    throw new Error('Could not obtain the scc release archive.');
  });
  if (createHash('sha256').update(archive).digest('hex') !== digest) {
    throw new Error('scc archive checksum mismatch.');
  }
  const executable = process.platform === 'win32' ? 'scc.exe' : 'scc';
  const tar =
    process.platform === 'win32'
      ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar';
  await writeFile(join(dir, asset), archive, { flag: 'wx' });
  const binary = await run(tar, ['-xOf', asset, executable], dir, signal).catch(() => {
    throw new Error('Cannot extract scc. Check system tar.');
  });
  const path = join(dir, executable);
  await writeFile(path, binary, { mode: 0o700, flag: 'wx' });
  return path;
}

export function parseScc(output: string): Language[] {
  const rows: unknown = JSON.parse(output);
  if (!Array.isArray(rows)) throw new Error('Invalid scc report.');
  return rows
    .map(({ Name, Count, Code, Comment, Blank, Lines }) => {
      if (
        typeof Name !== 'string' ||
        !Name ||
        ![Count, Code, Comment, Blank, Lines].every((n) => Number.isSafeInteger(n) && n >= 0) ||
        Lines !== Code + Comment + Blank
      )
        throw new Error('Invalid scc counts.');
      return { name: Name, files: Count, code: Code, comments: Comment, blanks: Blank };
    })
    .filter((row) => !['License', 'Properties File', 'INI'].includes(row.name));
}

export async function analyze(executable: string, dir: string, signal: AbortSignal) {
  const output = await run(
    executable,
    [
      '--no-config',
      '--no-gitmodule',
      '--no-min-gen',
      '--no-complexity',
      '--no-cocomo',
      '--format',
      'json',
      '.',
    ],
    dir,
    signal,
  );
  return parseScc(output.toString());
}
