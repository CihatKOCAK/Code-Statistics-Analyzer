import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { measurementVersion } from './cache.js';
import { privateRepositoryLimit } from './github.js';
import { maxHistoryBytes, recordHistory } from './history.js';
import { checkHistoryPath, destination } from './output.js';
import type { Report } from './scan.js';

type Source =
  | { paths: string[] }
  | {
      username: string;
      includeForks?: boolean;
      includeArchived?: boolean;
      exclude?: string[];
      includePrivate?: boolean;
      accessible?: boolean;
    };

export interface HistoryFile {
  path: string;
  source: Source;
  cacheDir?: string;
}

// Track a portfolio across changes in repository membership. Never hash tokens
// or a list of private repository names into a potentially public file.
function scope(source: Source, engine: string) {
  const local = 'paths' in source;
  const mode = local ? 'local' : source.includePrivate ? 'private' : 'public';
  const identity = local
    ? source.paths.map((path) => resolve(path)).sort()
    : [
        source.username.toLowerCase(),
        !!source.includeForks,
        !!source.includeArchived,
        [...new Set(source.exclude?.map((name) => name.toLowerCase()))].sort(),
        ...(source.includePrivate && source.accessible
          ? [`accessible-top-${privateRepositoryLimit}`]
          : []),
      ];
  const key = JSON.stringify([engine, measurementVersion, identity]);
  return `${mode}-${createHash('sha256').update(key).digest('hex')}`;
}

export async function prepareHistory(
  root: string,
  file: HistoryFile,
  report: Report,
  consent = false,
) {
  const { source, cacheDir } = file;
  const privateSeries = 'username' in source && source.includePrivate;
  if ((privateSeries && !consent) || (report.includesPrivate && !privateSeries))
    throw new Error('Private history requires a separate file and allow-private-stats.');
  checkHistoryPath(file.path, cacheDir);
  const { path, stat } = await destination(root, file.path);
  if (stat && stat.size > maxHistoryBytes) throw new Error('History file too large.');
  const data = stat && (await readFile(path));
  if (data && !isUtf8(data)) throw new Error('History must use UTF-8.');
  const date = new Date().toISOString().slice(0, 10);
  const { growth, content } = recordHistory(data?.toString(), scope(source, report.engine), {
    date,
    code: report.code,
  });
  return { growth, history: { path: file.path, content }, privateSeries };
}
