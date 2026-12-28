import { lstat, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { run } from './process.js';

function git(root: string, work: string, signal: AbortSignal, ...args: string[]) {
  return run(
    'git',
    [
      `--git-dir=${resolve(root, '.git')}`,
      `--work-tree=${resolve(work)}`,
      '--literal-pathspecs',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'core.hooksPath=/dev/null',
      ...args,
    ],
    work,
    signal,
  );
}

export async function checkHistory(root: string, work: string, signal: AbortSignal): Promise<void> {
  const dir = resolve(root, '.git');
  const invalid = new Error(
    'Full local Git history required. Shallow, grafted or partial clones are unsupported.',
  );
  try {
    if (!(await lstat(dir)).isDirectory()) throw invalid;
    const grafts = await lstat(join(dir, 'info', 'grafts')).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw invalid;
      },
    );
    const shallow = await git(root, work, signal, 'rev-parse', '--is-shallow-repository');
    const keys = await git(root, work, signal, 'config', '--null', '--name-only', '--list');
    if (
      grafts ||
      shallow.toString().trim() !== 'false' ||
      keys
        .toString()
        .split('\0')
        .some((key) =>
          /^(extensions\.partialclone|remote\..+\.(promisor|partialclonefilter))$/i.test(key),
        ) ||
      (await readdir(join(dir, 'objects', 'pack'))).some((name) => name.endsWith('.promisor'))
    )
      throw invalid;
  } catch {
    // Filesystem errors can include private paths.
    throw invalid;
  }
}

export async function blameLines(
  root: string,
  work: string,
  revision: string,
  file: string,
  lines: number,
  emails: ReadonlySet<string>,
  signal: AbortSignal,
): Promise<{ attributed: number; nonblank: number }> {
  const invalid = new Error('Cannot verify line attribution against the selected snapshot.');
  if (
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision) ||
    file.split('/').some((part) => /^\.{0,2}$|^\.git$|[\\:\p{Cc}]/iu.test(part)) ||
    !Number.isSafeInteger(lines) ||
    lines < 0
  )
    throw invalid;

  // The work tree is deliberately empty. Read the committed identity map
  // from this snapshot even if HEAD moves while the scan is in progress.
  const output = await git(
    root,
    work,
    signal,
    '-c',
    `mailmap.blob=${revision}:.mailmap`,
    '-c',
    'mailmap.file=/dev/null',
    'blame',
    '--line-porcelain',
    '--no-textconv',
    '--ignore-revs-file=',
    revision,
    '--',
    file,
  );
  const records = output.toString().split('\n');
  if (records.at(-1) === '') records.pop();
  let seen = 0;
  let attributed = 0;
  let nonblank = 0;
  let expectHeader = true;
  let mine: boolean | undefined;
  for (const record of records) {
    if (expectHeader) {
      const header = /^(?:[a-f0-9]{40}|[a-f0-9]{64}) [1-9]\d* ([1-9]\d*)(?: [1-9]\d*)?$/.exec(
        record,
      );
      if (!header || Number(header[1]) !== seen + 1) throw invalid;
      expectHeader = false;
    } else if (record.startsWith('author-mail ')) {
      // Git permits an empty author email. It identifies no selected author.
      const email = /^author-mail <([^<>\s]*)>$/.exec(record)?.[1];
      if (email === undefined || mine !== undefined) throw invalid;
      mine = email !== '' && emails.has(email.toLowerCase());
    } else if (record.startsWith('\t')) {
      if (mine === undefined) throw invalid;
      if (mine) {
        attributed++;
        if (record.trim()) nonblank++;
      }
      seen++;
      expectHeader = true;
      mine = undefined;
    } else if (!/^[a-z-]+(?: |$)/.test(record)) throw invalid;
  }
  if (!expectHeader || seen !== lines) throw invalid;
  return { attributed, nonblank };
}
