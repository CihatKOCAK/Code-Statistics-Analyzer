import { isUtf8 } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';

interface OutputOptions {
  output?: string;
  content: string;
  readme?: string;
  image?: boolean;
  history?: { path: string; content: string };
}

const start = '<!-- CODE-STATS:START -->';
const end = '<!-- CODE-STATS:END -->';

function updateReadme(original: string, content: string): string {
  const first = original.indexOf(start);
  const last = original.indexOf(end);
  const marker = /<!--\s*CODE-STATS\s*:/gi;
  if (first < 0 || last < first || original.match(marker)?.length !== 2 || marker.test(content)) {
    throw new Error(`README requires exactly one ordered pair of ${start} and ${end}`);
  }
  const prefix = original.slice(0, first + start.length);
  const newline = original.match(/\r\n?|\n/)?.[0] ?? '\n';
  const body = content.replace(/[\r\n]+$/, '').replace(/\r\n?|\n/g, newline);
  return prefix + newline + body + newline + original.slice(last);
}

function imageLink(readme: string, output: string): string {
  const path = relative(dirname(readme), output)
    .split(sep)
    .map((part) => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
    .join('/');
  return `![Code Statistics](${path.startsWith('../') ? '' : './'}${path})`;
}

// Apply the same path rules on all runners, including Windows device names and NTFS streams.
const reserved =
  /^(?:\.git|git~\d+)$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)|[. ]$|[\p{Cc}<>:"|?*]/iu;

function workspaceParts(name: string) {
  const parts = name.split(/[\\/]/);
  if (parts[0] === '.') parts.shift();
  // Windows can report an overlong name as missing until the final rename.
  if (parts.some((part) => Buffer.byteLength(part, 'utf8') > 255)) {
    throw new Error('Each workspace-relative path component must be at most 255 UTF-8 bytes.');
  }
  if (
    !parts.length ||
    parts.some((part) => !part || reserved.test(part.normalize('NFKC').replace(/\p{Cf}/gu, '')))
  ) {
    throw new Error('Expected a safe workspace-relative file path');
  }
  return parts;
}

export async function destination(root: string, name: string) {
  const parts = workspaceParts(name);
  let path = root;
  let stat: Stats | undefined;
  for (const part of parts) {
    path = join(path, part);
    stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      return undefined;
    });
    if (stat?.isSymbolicLink()) {
      throw new Error('Symlinks are not allowed in workspace paths');
    }
  }
  if (stat && (!stat.isFile() || stat.nlink !== 1)) {
    throw new Error('Expected a regular file without hardlinks');
  }
  return { path, stat };
}

type Destination = Awaited<ReturnType<typeof destination>>;

function pathKey(path: string) {
  return path
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .toLowerCase();
}

function overlaps(a: string, b: string) {
  return a === b || a.startsWith(b + sep) || b.startsWith(a + sep);
}

// Check before discovery, since a cache miss can write files during the scan.
export function checkHistoryPath(name: string, cacheDir?: string) {
  const path = join(...workspaceParts(name));
  if (!/\.json$/i.test(path)) throw new Error('History requires a .json file.');
  if (cacheDir) {
    const cache = join(...workspaceParts(cacheDir.replace(/[\\/]$/, '')));
    if (overlaps(pathKey(path), pathKey(cache)))
      throw new Error('Keep history outside the cache directory.');
  }
}

function ensureDistinct(targets: (Destination | undefined)[]) {
  const seen = new Map<string, Stats | undefined>();
  for (const target of targets) {
    if (!target) continue;
    const path = pathKey(target.path);
    for (const [other, stat] of seen) {
      if (
        overlaps(path, other) ||
        (stat && target.stat?.dev === stat.dev && target.stat.ino === stat.ino)
      ) {
        throw new Error('Output, README and history paths must be distinct and non-overlapping');
      }
    }
    seen.set(path, target.stat);
  }
}

export async function writeOutputs(root: string, options: OutputOptions): Promise<boolean> {
  const output = options.output === undefined ? undefined : await destination(root, options.output);
  const readme = options.readme === undefined ? undefined : await destination(root, options.readme);
  const history = options.history && (await destination(root, options.history.path));
  if (history && !/\.json$/i.test(history.path)) throw new Error('History requires a .json file');
  ensureDistinct([output, readme, history]);
  const changes = new Map<Destination, string>();
  async function addIfChanged(target: Destination, content: string) {
    if (
      target.stat?.size !== Buffer.byteLength(content) ||
      !(await readFile(target.path)).equals(Buffer.from(content))
    ) {
      changes.set(target, content);
    }
  }

  if (output) await addIfChanged(output, options.content);
  if (readme) {
    if (!readme.stat) throw new Error('README does not exist');
    if (readme.stat.size > 16 * 1024 * 1024) throw new Error('README exceeds 16 MiB');
    let body = options.content;
    if (options.image) {
      if (!output) throw new Error('Embedding an image requires an output path');
      body = imageLink(readme.path, output.path);
    }
    const bytes = await readFile(readme.path);
    if (!isUtf8(bytes)) throw new Error('README must use UTF-8');
    const original = bytes.toString();
    const next = updateReadme(original, body);
    if (next !== original) changes.set(readme, next);
  }
  if (history && options.history) await addIfChanged(history, options.history.content);

  // Stage everything first. Replace the image before referencing it and advance history last.
  const staged = new Map<string, string>();
  try {
    for (const [target, content] of changes) {
      const dir = dirname(target.path);
      await mkdir(dir, { recursive: true });
      const temp = join(dir, `.csa-${randomUUID()}.tmp`);
      const mode = target.stat?.mode ?? (target === history ? 0o600 : 0o666);
      const file = await open(temp, 'wx', mode & 0o777);
      staged.set(temp, target.path);
      try {
        await file.writeFile(content);
      } finally {
        await file.close();
      }
    }
    for (const [temp, path] of staged) {
      await rename(temp, path);
      staged.delete(temp);
    }
  } finally {
    await Promise.all([...staged.keys()].map((path) => rm(path, { force: true })));
  }
  return changes.size > 0;
}
