import type { Change, Growth, HistoryPoint } from './types.js';

export const maxHistoryBytes = 64 * 1024;
const day = 86_400_000;
const retentionDays = 366;

function record(value: unknown, fields: number): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields
  );
}

function point(value: unknown): HistoryPoint {
  if (!record(value, 2)) throw new Error('Invalid history point.');
  const { date, code } = value;
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    typeof code !== 'number' ||
    !Number.isSafeInteger(code) ||
    code < 0
  )
    throw new Error('Invalid history date or line count.');
  return { date, code: code || 0 };
}

function load(previous: string, scope: string, today: string): HistoryPoint[] {
  if (new TextEncoder().encode(previous).byteLength > maxHistoryBytes)
    throw new Error('History file too large.');
  let history: unknown;
  try {
    history = JSON.parse(previous);
  } catch {
    // JSON parser diagnostics can quote sensitive input.
    throw new Error('Invalid history JSON.');
  }
  if (
    !record(history, 3) ||
    history.version !== 1 ||
    !Array.isArray(history.points) ||
    history.points.length > retentionDays
  )
    throw new Error('Invalid history format.');
  if (history.scope !== scope)
    throw new Error('History scope mismatch. Use a separate history file.');

  const points: HistoryPoint[] = [];
  const oldest = Date.parse(today) - (retentionDays - 1) * day;
  let last = '';
  for (const item of history.points) {
    const sample = point(item);
    if (sample.date <= last || sample.date > today)
      throw new Error('History dates must be unique, increasing and no later than today.');
    last = sample.date;
    // A new scan replaces the existing sample for the same UTC day.
    if (sample.date !== today && Date.parse(sample.date) >= oldest) points.push(sample);
  }
  return points;
}

function change(points: HistoryPoint[], code: number, target: number): Change | null {
  // A weekly schedule can miss the calendar-month target by up to six days.
  const base = points.findLast(({ date }) => Date.parse(date) <= target);
  if (!base || target - Date.parse(base.date) > 6 * day) return null;
  const lines = code - base.code;
  const percent =
    base.code === 0
      ? null
      : (Math.sign(lines) * Math.round((Math.abs(lines) * 10_000) / base.code)) / 100 || 0;
  return { date: base.date, lines, percent };
}

export function recordHistory(
  previous: string | undefined,
  scope: string,
  current: HistoryPoint,
): { content: string; growth: Growth } {
  if (typeof scope !== 'string' || !scope.trim() || scope.length > 512)
    throw new Error('Invalid history scope.');
  const sample = point(current);
  const points = previous === undefined ? [] : load(previous, scope, sample.date);
  points.push(sample);

  const previousMonth = new Date(sample.date);
  const dayOfMonth = previousMonth.getUTCDate();
  previousMonth.setUTCDate(0);
  previousMonth.setUTCDate(Math.min(dayOfMonth, previousMonth.getUTCDate()));
  return {
    content: `${JSON.stringify({ version: 1, scope, points }, null, 2)}\n`,
    growth: {
      points,
      weekly: change(points, sample.code, Date.parse(sample.date) - 7 * day),
      monthly: change(points, sample.code, previousMonth.getTime()),
    },
  };
}
