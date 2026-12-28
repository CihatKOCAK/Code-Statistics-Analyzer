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

interface SccCounts {
  Code: number;
  Comment: number;
  Blank: number;
  Lines: number;
}

function validate({ Code, Comment, Blank, Lines }: SccCounts) {
  if (
    ![Code, Comment, Blank, Lines].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    Lines !== Code + Comment + Blank
  )
    throw new Error('Invalid scc counts.');
}

type SccFile = SccCounts & { Location: string };
type SccRow = SccCounts & { Name: string; Count: number; Files: SccFile[] };
export interface SourceFile {
  path: string;
  lines: number;
  code: number;
}

function filePath(file: SccFile) {
  return file.Location.replaceAll('\\', '/').replace(/^\.\//, '');
}

export function parseScc(
  output: string,
  cssSources?: ReadonlyMap<string, string>,
  files?: SourceFile[],
): Language[] {
  const rows: SccRow[] = JSON.parse(output);
  if (!Array.isArray(rows)) throw new Error('Invalid scc report.');
  const counted = new Set<string>();
  for (const row of rows) {
    validate(row);
    if (
      typeof row.Name !== 'string' ||
      !row.Name ||
      !Number.isSafeInteger(row.Count) ||
      row.Count < 0
    )
      throw new Error('Invalid scc language.');
    if (!cssSources?.size && !files) continue;
    if (!Array.isArray(row.Files) || row.Files.length !== row.Count)
      throw new Error('Incomplete scc file list.');
    let code = 0,
      comments = 0,
      blanks = 0;
    for (const file of row.Files) {
      validate(file);
      code += file.Code;
      comments += file.Comment;
      blanks += file.Blank;
      if (file.Code > 0) counted.add(filePath(file));
    }
    if (code !== row.Code || comments !== row.Comment || blanks !== row.Blank)
      throw new Error('Inconsistent scc file totals.');
  }

  const result: Language[] = [];
  for (const row of rows) {
    if (['License', 'Properties File', 'INI'].includes(row.Name)) continue;
    // An ignored, empty or generated preprocessor input cannot replace the output.
    if (files || (row.Name === 'CSS' && cssSources?.size)) {
      for (const file of row.Files) {
        const path = filePath(file);
        const source = row.Name === 'CSS' ? cssSources?.get(path) : undefined;
        if (!source || !counted.has(source)) {
          files?.push({ path, lines: file.Lines, code: file.Code });
          continue;
        }
        row.Count--;
        row.Code -= file.Code;
        row.Comment -= file.Comment;
        row.Blank -= file.Blank;
        row.Lines -= file.Lines;
      }
      validate(row);
      if (!row.Count) continue;
    }
    result.push({
      name: row.Name,
      files: row.Count,
      code: row.Code,
      comments: row.Comment,
      blanks: row.Blank,
    });
  }
  return result;
}

export async function analyze(
  executable: string,
  dir: string,
  signal: AbortSignal,
  cssSources?: ReadonlyMap<string, string>,
  files?: SourceFile[],
) {
  const output = await run(
    executable,
    [
      '--no-config',
      '--no-gitmodule',
      '--no-min-gen',
      '--no-complexity',
      '--no-cocomo',
      ...(cssSources?.size || files ? ['--by-file'] : []),
      '--format',
      'json',
      '.',
    ],
    dir,
    signal,
  );
  return parseScc(output.toString(), cssSources, files);
}
