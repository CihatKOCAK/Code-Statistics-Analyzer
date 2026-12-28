import { recordHistory } from '../src/history.ts';
import { validateCommunity } from '../src/render.ts';
import type { Change, Counts, Growth, Statistics } from '../src/types.js';

export const maxReportBytes = 2 * 1024 * 1024;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Choose a Code Statistics Analyzer JSON report.');
  return value as Record<string, unknown>;
}

function count(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid report counts.');
  return value;
}

function counts(row: Record<string, unknown>): Counts {
  return {
    code: count(row.code),
    files: count(row.files),
    comments: count(row.comments),
    blanks: count(row.blanks),
  };
}

function readCommunity(value: unknown) {
  const data = object(value);
  const code = object(data.code);
  const totals = {
    repositories: count(data.repositories),
    files: count(data.files),
    attributedLines: count(data.attributedLines),
    nonblankLines: count(data.nonblankLines),
    code: { minimum: count(code.minimum), maximum: count(code.maximum) },
  };
  validateCommunity(totals);
  return totals;
}

function matches(value: unknown, expected: Change | null) {
  if (!expected) return value === null;
  const { date, lines, percent } = object(value);
  return date === expected.date && lines === expected.lines && percent === expected.percent;
}

function readGrowth(value: unknown, total: number): Growth {
  const { points, weekly, monthly } = object(value);
  if (!Array.isArray(points) || !points.length || points.length > 366)
    throw new Error('Invalid report history.');
  const samples = points.map((point) => {
    const { date, code } = object(point);
    if (typeof date !== 'string') throw new Error('Invalid history date.');
    return { date, code: count(code) };
  });
  const last = samples.at(-1);
  if (last?.code !== total) throw new Error('History does not match the current total.');
  // Replaying the most recent day validates the dates and recomputes both comparisons.
  const history = JSON.stringify({ version: 1, scope: 'import', points: samples });
  const { growth } = recordHistory(history, 'import', last);
  if (
    growth.points.length !== samples.length ||
    !matches(weekly, growth.weekly) ||
    !matches(monthly, growth.monthly)
  )
    throw new Error('History and growth comparisons do not match.');
  return growth;
}

export function parseReport(text: string): Statistics {
  if (text.length > maxReportBytes || new TextEncoder().encode(text).length > maxReportBytes)
    throw new Error('Choose a JSON report up to 2 MiB.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Parser diagnostics can contain fragments of the imported file.
    throw new Error('Invalid JSON. Choose a report generated with --format json.');
  }
  const report = object(parsed);
  if (report.includesPrivate !== undefined && report.includesPrivate !== false)
    throw new Error('Private reports cannot be imported. Choose a public or local scan.');
  const { repositories, failures, languages } = report;
  if (
    report.complete !== true ||
    report.failed !== 0 ||
    !Array.isArray(failures) ||
    failures.length ||
    !Array.isArray(repositories) ||
    !repositories.length ||
    repositories.length !== report.analyzed
  )
    throw new Error('Choose a complete scan report with no failed repositories.');

  const totals = counts(report);
  // The collector limits each repository to 50,000 entries and 256 MiB of sources.
  if (
    totals.files > repositories.length * 50_000 ||
    totals.code + totals.comments + totals.blanks > repositories.length * 256 * 1024 * 1024
  )
    throw new Error('Report counts exceed scan limits.');
  if (repositories.reduce((sum, repo) => sum + count(object(repo).code), 0) !== totals.code)
    throw new Error('Repository counts do not match the report total.');
  if (!Array.isArray(languages) || languages.length > 1024)
    throw new Error('Invalid language breakdown.');
  const seen = new Set<string>();
  const rows = languages.map((item) => {
    const row = object(item);
    const { name } = row;
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 100 ||
      /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(name) ||
      seen.has(name)
    )
      throw new Error('Invalid or duplicate language name.');
    seen.add(name);
    const values = counts(row);
    if (!values.files) throw new Error('Each language must include at least one file.');
    return { name, ...values };
  });
  for (const key of ['files', 'code', 'comments', 'blanks'] as const) {
    if (rows.reduce((sum, row) => sum + row[key], 0) !== totals[key])
      throw new Error('Language counts do not match the report totals.');
  }
  return {
    ...totals,
    analyzed: repositories.length,
    excluded: count(report.excluded),
    failed: 0,
    languages: rows,
    ...(report.community !== undefined && { community: readCommunity(report.community) }),
    ...(report.growth !== undefined && { growth: readGrowth(report.growth, totals.code) }),
  };
}
