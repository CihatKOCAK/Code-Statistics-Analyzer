import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { maxHistoryBytes } from '../src/history.js';
import { isolatedGitConfig } from '../src/process.js';
import { emitReport, profileOptions } from '../src/profile.js';
import type { Report } from '../src/scan.js';

const example: Report = {
  complete: true,
  engine: 'scc',
  analyzed: 1,
  failed: 0,
  excluded: 1,
  code: 27,
  files: 1,
  comments: 0,
  blanks: 1,
  languages: [{ name: 'Go', code: 27, files: 1, comments: 0, blanks: 1 }],
  repositories: [{ name: 'Demo/main', revision: '0'.repeat(40), code: 27 }],
  failures: [],
};
let dir: string;
const original = 'hello\n<!-- CODE-STATS:START -->\nold\n<!-- CODE-STATS:END -->\nbye\n';
const options = profileOptions({
  format: 'svg',
  readme: 'README.md',
  output: 'profile/code-stats.svg',
  theme: 'dark',
});
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'profile-'));
  await writeFile(join(dir, 'README.md'), original);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

it('generates a Git-clean profile on repeat runs', async () => {
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=test@example.invalid',
        '-c',
        'core.autocrlf=false',
        ...args,
      ],
      {
        cwd: dir,
        encoding: 'utf8',
        env: { ...process.env, ...isolatedGitConfig },
      },
    );
  git('init', '-q', '--template=');
  expect((await emitReport(dir, example, options)).changed).toBe(true);
  git('add', 'README.md', 'profile/code-stats.svg');
  git('commit', '-qm', 'first report');
  expect((await emitReport(dir, example, options)).changed).toBe(false);
  expect(git('status', '--porcelain')).toBe('');
  expect(git('rev-list', '--count', 'HEAD').trim()).toBe('1');
});

it('does not overwrite the previous image or README with a partial or empty report', async () => {
  const path = join(dir, 'report.svg');
  await writeFile(path, 'last good');
  for (const patch of [{ failed: 1, complete: false }, { analyzed: 0 }, { complete: false }]) {
    await expect(
      emitReport(dir, { ...example, ...patch }, { ...options, output: 'report.svg' }),
    ).rejects.toThrow('incomplete');
    expect(await readFile(path, 'utf8')).toBe('last good');
    expect(await readFile(join(dir, 'README.md'), 'utf8')).toBe(original);
  }
});

it('can embed text without an asset and labels local scans accurately', async () => {
  const result = await emitReport(dir, example, { format: 'text', readme: 'README.md' });
  expect(await readFile(join(dir, 'README.md'), 'utf8')).toBe(
    original.replace('old\n', result.content),
  );
  expect((await emitReport(dir, example, { format: 'text' }, true)).content).toMatch(/^Local scan/);
});

it('rejects incompatible presentation options', () => {
  expect(() => profileOptions({ format: 'svg', readme: 'README.md' })).toThrow('output');
  expect(() => profileOptions({ format: 'json', readme: 'README.md' })).toThrow('README');
  expect(() => profileOptions({ format: 'text', output: 'ReadMe.md' })).toThrow('README');
  expect(() => profileOptions({ format: 'html' })).toThrow('format');
  for (const format of ['badge', 'json', 'text']) {
    expect(() => profileOptions({ format, template: 'classic' })).toThrow(/templates require/);
  }
});

it('keeps classic light as the default and applies new themes to badges', async () => {
  const render = async (input: Parameters<typeof profileOptions>[0]) =>
    (await emitReport(dir, example, profileOptions(input))).content;
  expect(await render({ format: 'svg' })).toBe(
    await render({ format: 'svg', theme: 'light', template: 'classic' }),
  );
  expect(await render({ format: 'badge', theme: 'sand' })).not.toBe(
    await render({ format: 'badge' }),
  );
});

it('leaves every file intact when the existing history cannot be read safely', async () => {
  const history = { path: 'series.json', source: { username: 'Ada' } };
  const path = join(dir, history.path);
  const output = 'preview.svg';
  await writeFile(join(dir, output), 'previous');
  for (const [data, reason] of [
    [Buffer.from('invalid sensitive content'), 'Invalid history JSON'],
    [Buffer.from([0xff]), 'UTF-8'],
    [Buffer.alloc(maxHistoryBytes + 1), 'too large'],
  ] as const) {
    await writeFile(path, data);
    await expect(emitReport(dir, example, { ...options, output, history })).rejects.toThrow(reason);
    expect((await readFile(path)).equals(data)).toBe(true);
    expect(await readFile(join(dir, output), 'utf8')).toBe('previous');
    expect(await readFile(join(dir, 'README.md'), 'utf8')).toBe(original);
  }
});

it('keeps local paths out of history and rejects a different source or counting engine', async () => {
  const run = (paths: string[], engine = example.engine) =>
    emitReport(
      dir,
      { ...example, engine },
      {
        format: 'json',
        history: { path: 'series.json', source: { paths } },
      },
      true,
    );
  const a = join(dir, 'accounting');
  const b = join(dir, 'research');
  const { content } = await run([a, b]);
  const path = join(dir, 'series.json');
  const original = await readFile(path, 'utf8');
  expect(original).not.toMatch(/accounting|research/);
  expect(JSON.parse(content).growth.points).toEqual(JSON.parse(original).points);
  expect((await run([b, a])).changed).toBe(false);
  await expect(run([b])).rejects.toThrow('scope');
  await expect(run([a, b], 'new engine')).rejects.toThrow('scope');
  expect(await readFile(path, 'utf8')).toBe(original);
});

it('protects private series even when filters remove all private repositories today', async () => {
  const history = { path: 'private.json', source: { username: 'Ada', includePrivate: true } };
  const json = { format: 'json' as const, history };
  await expect(emitReport(dir, example, json)).rejects.toThrow('allow-private-stats');
  const { content } = await emitReport(dir, example, { ...json, allowPrivateStats: true });
  expect(JSON.parse(content)).toMatchObject({ includesPrivate: true, repositories: [] });
  const publicFile = { path: 'public.json', source: { username: 'Ada' } };
  await expect(
    emitReport(
      dir,
      { ...example, includesPrivate: true },
      {
        ...json,
        allowPrivateStats: true,
        history: publicFile,
      },
    ),
  ).rejects.toThrow('separate file');
  await expect(readFile(join(dir, publicFile.path))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('allows a private text preview and requires explicit permission for every profile destination', async () => {
  const mixed = { ...example, includesPrivate: true as const };
  const preview = await emitReport(dir, mixed, { format: 'text' });
  expect(preview.content).toMatch(/^My selected repositories/);
  for (const format of ['text', 'svg', 'json', 'badge'] as const) {
    await expect(emitReport(dir, mixed, { format, output: 'result' })).rejects.toThrow(
      'allow-private-stats',
    );
  }
  const text = { format: 'text' as const, readme: 'README.md' };
  await expect(emitReport(dir, mixed, text)).rejects.toThrow('allow-private-stats');
  expect(await readFile(join(dir, 'README.md'), 'utf8')).toBe(original);
  await emitReport(dir, mixed, { ...text, allowPrivateStats: true });
  expect(await readFile(join(dir, 'README.md'), 'utf8')).toContain(preview.content);
});
