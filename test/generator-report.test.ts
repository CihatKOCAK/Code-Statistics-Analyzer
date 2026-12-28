import { expect, it } from 'vitest';
import { maxReportBytes, parseReport } from '../generator/report.js';
import { recordHistory } from '../src/history.js';
import { renderCard } from '../src/render.js';
import { type Report, renderJson } from '../src/scan.js';

const counts = { files: 1, code: 12, comments: 2, blanks: 1 };
const stats = {
  ...counts,
  analyzed: 1,
  excluded: 2,
  failed: 0,
  languages: [{ name: 'TypeScript', ...counts }],
};
const report: Report = {
  ...stats,
  engine: 'scc',
  complete: true,
  repositories: [{ name: 'owner/project', revision: 'a'.repeat(40), code: counts.code }],
  failures: [],
};

it('imports both CLI JSON formats and keeps only statistics for the card', () => {
  for (const revisions of [true, false]) {
    const imported = parseReport(renderJson(report, revisions));
    expect(imported).toStrictEqual(stats);
    expect(renderCard(imported)).toEqual(renderCard(report));
  }
});

it('accepts a complete scan with no source lines', () => {
  const empty = {
    ...report,
    code: 0,
    files: 0,
    comments: 0,
    blanks: 0,
    languages: [],
    repositories: [{ name: 'local-1', revision: null, code: 0 }],
  };
  expect(renderCard(parseReport(renderJson(empty)))).toContain('No source lines detected');
});

it('rejects malformed, oversized, private and incomplete reports without quoting file data', () => {
  expect(() => parseReport('é'.repeat(maxReportBytes / 2 + 1))).toThrow(/2 MiB/);
  expect(() => parseReport('sensitive data')).toThrow(/^Invalid JSON\./);
  expect(() => parseReport('sensitive data')).not.toThrow('sensitive');
  expect(() => parseReport(renderJson({ ...report, includesPrivate: true }))).toThrow(/private/i);
  for (const invalid of [
    { complete: false },
    { failed: 1 },
    { failures: [{ name: 'sensitive', stage: 'collection' }] },
    { analyzed: 0, repositories: [] },
    { analyzed: 2 },
    { repositories: [{ code: 13 }] },
    { excluded: -1 },
    { files: 1.5 },
    { files: 50_001, languages: [{ name: 'JS', ...counts, files: 50_001 }] },
    { code: 2 ** 53 },
    { languages: null },
    { languages: Array.from({ length: 1025 }, () => stats.languages[0]) },
    { languages: [{ name: 'JS', ...counts, files: 0 }] },
    { languages: [{ name: 'JS', ...counts, comments: 0 }] },
    { languages: [{ name: 'bad\nname', ...counts }] },
    { languages: [...stats.languages, ...stats.languages] },
  ]) {
    expect(() => parseReport(JSON.stringify({ ...report, ...invalid }))).toThrow();
  }
});

it('escapes imported labels and drops unexpected fields before rendering', () => {
  const languages = [{ name: '<script>', ...counts, secret: 'sensitive' }];
  const imported = parseReport(JSON.stringify({ ...report, languages }));
  expect(JSON.stringify(imported)).not.toContain('sensitive');
  const svg = renderCard(imported);
  expect(svg).not.toContain('<script>');
  expect(svg).toContain('&lt;script&gt;');
});

it('validates recorded history and recomputes the comparison dates and amounts', () => {
  const first = recordHistory(undefined, 'test', { date: '2026-02-01', code: 0 });
  const prior = recordHistory(first.content, 'test', { date: '2026-02-22', code: 15 });
  const { growth } = recordHistory(prior.content, 'test', {
    date: '2026-03-01',
    code: counts.code,
  });
  expect(parseReport(renderJson({ ...report, growth }))).toEqual({ ...stats, growth });
  for (const invalid of [
    { points: [] },
    { points: growth.points.slice(0, -1) },
    { points: [...growth.points, growth.points.at(-1)] },
    { points: [{ date: '2026-02-31', code: counts.code }] },
    { points: [{ date: 20260301, code: counts.code }] },
    { weekly: { ...growth.weekly, lines: 10 } },
    { monthly: { ...growth.monthly, date: '<script>' } },
    { monthly: null },
  ]) {
    expect(() =>
      parseReport(JSON.stringify({ ...report, growth: { ...growth, ...invalid } })),
    ).toThrow();
  }
});
