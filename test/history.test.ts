import { expect, it } from 'vitest';
import { maxHistoryBytes, recordHistory } from '../src/history.js';

const scope = 'example-scope';
const sample = (date: string, code = 100) => ({ date, code });
const history = (...points: unknown[]) => JSON.stringify({ version: 1, scope, points });

it('records only measured points, replaces the same day and stays byte-stable on reruns', () => {
  const first = sample('2025-03-31');
  const initial = recordHistory(undefined, scope, first);
  expect(initial.growth).toEqual({ points: [first], weekly: null, monthly: null });
  expect(JSON.parse(initial.content)).toEqual({ version: 1, scope, points: [first] });
  expect(initial.content.endsWith('\n')).toBe(true);
  expect(recordHistory(initial.content, scope, first)).toEqual(initial);
  const updated = recordHistory(initial.content, scope, { code: 200, date: first.date });
  expect(updated).toEqual(recordHistory(undefined, scope, sample(first.date, 200)));
});

it('measures signed weekly and monthly changes from the latest eligible real dates', () => {
  const previous = history(
    sample('2025-02-23', 10),
    sample('2025-02-24', 120),
    sample('2025-03-01', 500),
    sample('2025-03-23', 70),
    sample('2025-03-24', 80),
    sample('2025-03-26', 20),
  );
  const { growth } = recordHistory(previous, scope, sample('2025-03-31'));
  expect(growth.weekly).toEqual({ date: '2025-03-24', lines: 20, percent: 25 });
  expect(growth.monthly).toEqual({ date: '2025-02-24', lines: -20, percent: -16.67 });
  expect(growth.points).toHaveLength(7);
});

it.each([
  ['2024-03-31', '2024-02-29'],
  ['2025-03-31', '2025-02-28'],
  ['2025-05-31', '2025-04-30'],
  ['2025-01-04', '2024-12-04'],
  ['2024-02-29', '2024-01-29'],
])('clamps calendar month boundaries in UTC for %s', (date, prior) => {
  const earlier = new Date(Date.parse(prior) - 86_400_000).toISOString().slice(0, 10);
  const later = new Date(Date.parse(prior) + 86_400_000).toISOString().slice(0, 10);
  const previous = history(sample(earlier, 300), sample(prior), sample(later, 80));
  const { growth } = recordHistory(previous, scope, sample(date));
  expect(growth.monthly).toEqual({ date: prior, lines: 0, percent: 0 });
  expect(growth.weekly).toBeNull();
});

it('allows six days of lag and rejects newer or older baselines', () => {
  const today = sample('2025-01-10');
  const atLimit = history(sample('2024-12-04'), sample('2024-12-28'));
  const { growth } = recordHistory(atLimit, scope, today);
  expect(growth.weekly?.date).toBe('2024-12-28');
  expect(growth.monthly?.date).toBe('2024-12-04');
  const outside = history(
    sample('2024-12-03'),
    sample('2024-12-11'),
    sample('2024-12-27'),
    sample('2025-01-04'),
  );
  expect(recordHistory(outside, scope, today).growth).toMatchObject({
    weekly: null,
    monthly: null,
  });
});

it.each([
  [0, 50, null],
  [0, 0, null],
  [8, 0, -100],
  [32, 33, 3.13],
  [32, 31, -3.13],
  [100_000, 99_999, 0],
])(
  'handles percent change from %i to %i without division by zero or negative zero',
  (before, after, percent) => {
    const previous = history(sample('2025-01-08', before));
    const { growth } = recordHistory(previous, scope, sample('2025-01-15', after));
    expect(growth.weekly?.lines).toBe(after - before);
    expect(growth.weekly?.percent).toBe(percent);
  },
);

it('keeps 366 UTC days including today and expires old sparse history', () => {
  const prior = Array.from({ length: 366 }, (_, n) =>
    sample(new Date(Date.UTC(2024, 0, n + 1)).toISOString().slice(0, 10), n),
  );
  const current = sample('2025-01-01');
  const { growth } = recordHistory(history(...prior), scope, current);
  expect(growth.points).toEqual([...prior.slice(1), current]);
  const sparse = history(sample('2024-01-01'), sample('2024-01-02'));
  expect(recordHistory(sparse, scope, current).growth.points).toEqual([
    sample('2024-01-02'),
    current,
  ]);
  expect(() => recordHistory(history(...prior, current), scope, current)).toThrow(/history/i);
});

it('refuses invalid dates and counts in current and previous measurements', () => {
  const current = sample('2025-04-01');
  for (const invalid of [
    ...['2025-02-29', '2025-02-30', '2025-00-00', '2025-1-1', '2025-01-01T00:00:00Z'].map((d) =>
      sample(d),
    ),
    ...[-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1].map((n) =>
      sample(current.date, n),
    ),
    { ...current, extra: true },
  ]) {
    expect(() => recordHistory(undefined, scope, invalid)).toThrow(/history/i);
    expect(() => recordHistory(history(invalid), scope, current)).toThrow(/history/i);
  }
});

it('rejects damaged, oversized, reordered or mismatched history without echoing input', () => {
  const current = sample('2025-01-10');
  for (const invalid of [
    'sensitive invalid JSON',
    '',
    'null',
    JSON.stringify({ version: 2, scope, points: [current] }),
    JSON.stringify({ version: 1, scope, points: [current], extra: 'sensitive' }),
    JSON.stringify({ version: 1, scope: 'sensitive', points: [current] }),
    JSON.stringify({ version: 1, scope, points: {} }),
    history({ ...current, code: '3' }),
    history(null),
    history(current, current),
    history(current, sample('2025-01-09')),
    history(sample('2025-01-11')),
    history(current) + ' '.repeat(maxHistoryBytes),
  ]) {
    const run = () => recordHistory(invalid, scope, current);
    expect(run).toThrow(/history/i);
    expect(run).not.toThrow('sensitive');
  }
  expect(() => recordHistory(undefined, ' ', current)).toThrow(/scope/);
});
