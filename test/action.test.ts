import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runAction } from '../src/action.js';
import * as shared from '../src/community.js';
import { type Report, scanGitHub } from '../src/scan.js';

vi.mock('../src/scan.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/scan.js')>()),
  scanGitHub: vi.fn(),
}));
const report: Report = {
  complete: true,
  engine: 'scc',
  excluded: 3,
  analyzed: 1,
  failed: 0,
  files: 2,
  code: 35,
  blanks: 6,
  comments: 10,
  repositories: [{ name: 'Ada/widget', revision: 'a'.repeat(40), code: 35 }],
  failures: [],
  languages: [{ name: 'Rust', files: 2, code: 35, blanks: 6, comments: 10 }],
};
let root: string;
let outputs: string;
let env: NodeJS.ProcessEnv;
const readme = '# Hello\n\n<!-- CODE-STATS:START -->\nold\n<!-- CODE-STATS:END -->\n';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'action-'));
  outputs = join(root, 'outputs');
  env = {
    GITHUB_WORKSPACE: root,
    GITHUB_OUTPUT: outputs,
    INPUT_USERNAME: 'Ada',
    INPUT_TOKEN: 'example-only',
  };
  await writeFile(join(root, 'README.md'), readme);
  vi.mocked(scanGitHub).mockReset().mockResolvedValue(report);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  await rm(root, { recursive: true, force: true });
});

const communityInputs = {
  'INPUT_COMMUNITY-REPOSITORIES': 'team/widget',
  'INPUT_COMMUNITY-AUTHOR-EMAILS': 'selected@example.invalid',
};
const attributed = {
  repositories: 1,
  files: 1,
  attributedLines: 2,
  nonblankLines: 2,
  code: { minimum: 1, maximum: 2 },
};

it('keeps community bounds separate from owner counts and growth on repeat runs', async () => {
  const scan = vi.spyOn(shared, 'scanCommunity').mockResolvedValue(attributed);
  const args = { ...env, ...communityInputs, INPUT_HISTORY: 'history.json' };
  await runAction(args);
  expect(scan).toHaveBeenCalledWith({
    repositories: ['team/widget'],
    emails: new Set(['selected@example.invalid']),
  });
  const svg = await readFile(join(root, 'profile/code-stats.svg'), 'utf8');
  expect(svg).toContain('Community contributions');
  expect(svg).toContain('1–2');
  const history = await readFile(join(root, 'history.json'), 'utf8');
  expect(JSON.parse(history).points[0].code).toBe(35);
  expect(history).not.toContain('community');
  const result = await readFile(outputs, 'utf8');
  expect(result).toMatch(/^code=35$/m);
  expect(result).toContain('community-code-min=1');
  expect(result).toContain('community-code-max=2');
  expect(result).toContain('community-attributed-lines=2');
  expect(result).toContain('community-repositories=1');
  expect(svg + history + result).not.toMatch(/team\/widget|selected@|example-only/);
  await runAction(args);
  expect(await readFile(outputs, 'utf8')).toContain('changed=false');
  await runAction({ ...args, INPUT_FORMAT: 'json' });
  const json = await readFile(join(root, 'profile/code-stats.json'), 'utf8');
  expect(JSON.parse(json)).toMatchObject({ code: 35, community: attributed });
  expect(json).not.toMatch(/team\/widget|selected@/);
  await runAction({ ...args, INPUT_FORMAT: 'text' });
  expect(await readFile(join(root, 'profile/code-stats.txt'), 'utf8')).toContain(
    '1–2 attributed code lines',
  );
});

it('keeps all files and suppresses sensitive details after a community failure', async () => {
  vi.spyOn(shared, 'scanCommunity').mockRejectedValue(
    new Error('team/widget selected@example.invalid'),
  );
  await writeFile(join(root, 'previous.svg'), 'last good');
  await expect(
    runAction({
      ...env,
      ...communityInputs,
      INPUT_OUTPUT: 'previous.svg',
      INPUT_HISTORY: 'history.json',
      'INPUT_UPDATE-README': 'true',
    }),
  ).rejects.toThrow(/^Incomplete community scan\. No profile files written\.$/);
  expect(await readFile(join(root, 'previous.svg'), 'utf8')).toBe('last good');
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
  await expect(readFile(join(root, 'history.json'))).rejects.toMatchObject({ code: 'ENOENT' });
  expect(await readFile(outputs, 'utf8')).toBe('complete=false\nchanged=false\n');
});

it('rejects incomplete or incompatible community inputs before discovery', async () => {
  for (const override of [
    { 'INPUT_COMMUNITY-AUTHOR-EMAILS': '' },
    { 'INPUT_COMMUNITY-REPOSITORIES': '' },
    { INPUT_FORMAT: 'badge' },
    { RUNNER_DEBUG: '1' },
  ])
    await expect(runAction({ ...env, ...communityInputs, ...override })).rejects.toThrow();
  expect(scanGitHub).not.toHaveBeenCalled();
});

it('maps runner input keys, emits scalar outputs and detects repeat runs', async () => {
  const inputs = {
    ...env,
    'INPUT_INCLUDE-FORKS': 'true',
    'INPUT_INCLUDE-ARCHIVED': 'true',
    INPUT_EXCLUDE: 'one, two',
    'INPUT_UPDATE-README': 'true',
    INPUT_THEME: 'dark',
    INPUT_WIDTH: '610',
    INPUT_TITLE: 'A & B',
  };
  await runAction(inputs);
  expect(scanGitHub).toHaveBeenCalledWith('Ada', {
    token: 'example-only',
    includeForks: true,
    includeArchived: true,
    exclude: ['one', 'two'],
  });
  const values = await readFile(outputs, 'utf8');
  expect(values.trim().split('\n').sort()).toEqual([
    'analyzed=1',
    'blanks=6',
    'changed=true',
    'code=35',
    'comments=10',
    'complete=true',
    'excluded=3',
    'failed=0',
    'files=2',
    'languages=1',
  ]);
  expect(await readFile(join(root, 'README.md'), 'utf8')).toContain(
    '![Code Statistics](./profile/code-stats.svg)',
  );
  const card = await readFile(join(root, 'profile/code-stats.svg'), 'utf8');
  expect(card).toContain('A &amp; B');
  expect(card).toContain('width="610"');
  expect(card).not.toContain('example-only');
  await runAction(inputs);
  expect(await readFile(outputs, 'utf8')).toContain('changed=false');
});

it('supports inline text without requiring an output file', async () => {
  await runAction({ ...env, INPUT_FORMAT: 'text', 'INPUT_UPDATE-README': 'true' });
  expect(await readFile(join(root, 'README.md'), 'utf8')).toContain('35 lines of source code');
  await expect(readFile(join(root, 'profile/code-stats.txt'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

it('writes standalone JSON and leaves an unselected README unchanged', async () => {
  await runAction({ ...env, INPUT_FORMAT: 'json' });
  expect(JSON.parse(await readFile(join(root, 'profile/code-stats.json'), 'utf8'))).toEqual({
    ...report,
    repositories: [{ name: 'Ada/widget', code: 35 }],
  });
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
});

it('fails on a missed repository without publishing partial numbers or changing files', async () => {
  vi.mocked(scanGitHub).mockResolvedValue({
    ...report,
    failed: 1,
    complete: false,
    failures: [{ name: 'Ada/app', stage: 'analysis' }],
  });
  await writeFile(join(root, 'card.svg'), 'last good');
  await expect(
    runAction({ ...env, INPUT_OUTPUT: 'card.svg', 'INPUT_UPDATE-README': 'true' }),
  ).rejects.toThrow('Ada/app');
  expect(await readFile(join(root, 'card.svg'), 'utf8')).toBe('last good');
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
  const values = await readFile(outputs, 'utf8');
  expect(values).toContain('complete=false');
  expect(values).toContain('changed=false');
  expect(values).not.toContain('code=');
});

it('refuses missing private consent, ambiguous booleans and JSON marker updates before discovery', async () => {
  await expect(runAction({ ...env, 'INPUT_INCLUDE-PRIVATE': 'true' })).rejects.toThrow(
    'allow-private-stats',
  );
  await expect(runAction({ ...env, 'INPUT_INCLUDE-FORKS': 'maybe' })).rejects.toThrow(
    'true or false',
  );
  await expect(
    runAction({ ...env, INPUT_FORMAT: 'json', 'INPUT_UPDATE-README': 'true' }),
  ).rejects.toThrow('README');
  expect(scanGitHub).not.toHaveBeenCalled();
});

it('does not trigger another JSON update after a profile-only commit', async () => {
  const inputs = { ...env, INPUT_FORMAT: 'json' };
  await runAction(inputs);
  vi.mocked(scanGitHub).mockResolvedValue({
    ...report,
    repositories: [{ name: 'Ada/widget', revision: 'b'.repeat(40), code: 35 }],
  });
  await runAction(inputs);
  expect(await readFile(outputs, 'utf8')).toContain('changed=false');
});

const privateInputs = {
  'INPUT_INCLUDE-PRIVATE': 'true',
  'INPUT_ALLOW-PRIVATE-STATS': 'true',
  'INPUT_PRIVATE-REPOSITORIES': 'project-hidden, sandbox',
  'INPUT_PRIVATE-TOKEN': 'github_pat_demo',
};

const optionalToken = {
  'INPUT_INCLUDE-PRIVATE': 'true',
  'INPUT_ALLOW-PRIVATE-STATS': 'true',
  'INPUT_PRIVATE-SCOPE': 'accessible',
};

it.each([undefined, ''])('uses public discovery when the optional token is %s', async (value) => {
  await runAction({ ...env, ...optionalToken, 'INPUT_PRIVATE-TOKEN': value });
  expect(scanGitHub).toHaveBeenCalledExactlyOnceWith('Ada', {
    token: 'example-only',
    includeForks: false,
    includeArchived: false,
    exclude: undefined,
  });
  expect(await readFile(outputs, 'utf8')).toContain('complete=true');
});

it('uses the private token for accessible discovery without needing a name list', async () => {
  vi.mocked(scanGitHub).mockResolvedValue({ ...report, includesPrivate: true });
  await runAction({
    ...env,
    ...optionalToken,
    'INPUT_PRIVATE-TOKEN': 'github_pat_fixture',
    INPUT_FORMAT: 'json',
  });
  expect(scanGitHub).toHaveBeenCalledExactlyOnceWith(
    'Ada',
    expect.objectContaining({
      token: 'example-only',
      privateAccess: { accessible: true, token: 'github_pat_fixture' },
    }),
  );
  const file = await readFile(join(root, 'profile/code-stats.json'), 'utf8');
  expect(JSON.parse(file)).toMatchObject({ includesPrivate: true, repositories: [], code: 35 });
  expect(file + (await readFile(outputs, 'utf8'))).not.toMatch(/github_pat|widget|example-only/);
});

it('never widens a selection or falls back to public on invalid settings', async () => {
  const enabled = { ...env, ...optionalToken, 'INPUT_PRIVATE-TOKEN': 'github_pat_fixture' };
  for (const invalid of [
    { 'INPUT_INCLUDE-PRIVATE': 'false', 'INPUT_ALLOW-PRIVATE-STATS': 'false' },
    { 'INPUT_ALLOW-PRIVATE-STATS': 'false' },
    { 'INPUT_PRIVATE-SCOPE': 'all' },
    { 'INPUT_PRIVATE-REPOSITORIES': 'one' },
    { 'INPUT_PRIVATE-TOKEN': '  ' },
    { 'INPUT_PRIVATE-TOKEN': 'invalid' },
    { INPUT_TOKEN: enabled['INPUT_PRIVATE-TOKEN'] },
    { RUNNER_DEBUG: '1' },
  ]) {
    await expect(runAction({ ...enabled, ...invalid })).rejects.toThrow();
  }
  expect(scanGitHub).not.toHaveBeenCalled();
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
});

it('keeps the last card if the configured token fails instead of retrying publicly', async () => {
  const card = join(root, 'card.svg');
  await writeFile(card, 'last good');
  vi.mocked(scanGitHub).mockRejectedValueOnce(new Error('GitHub API access denied (HTTP 401).'));
  await expect(
    runAction({
      ...env,
      ...optionalToken,
      'INPUT_PRIVATE-TOKEN': 'github_pat_expired',
      INPUT_OUTPUT: 'card.svg',
    }),
  ).rejects.toThrow('401');
  expect(scanGitHub).toHaveBeenCalledTimes(1);
  expect(await readFile(card, 'utf8')).toBe('last good');
  await expect(readFile(outputs)).rejects.toMatchObject({ code: 'ENOENT' });
});

it('requires two independent opt-ins, a selection and a dedicated credential before access', async () => {
  for (const invalid of [
    { 'INPUT_INCLUDE-PRIVATE': 'false' },
    { 'INPUT_ALLOW-PRIVATE-STATS': 'false' },
    { 'INPUT_PRIVATE-REPOSITORIES': '' },
    { 'INPUT_PRIVATE-REPOSITORIES': 'owner/not-mine' },
    { 'INPUT_PRIVATE-TOKEN': '' },
    { INPUT_TOKEN: privateInputs['INPUT_PRIVATE-TOKEN'] },
  ]) {
    await expect(runAction({ ...env, ...privateInputs, ...invalid })).rejects.toThrow();
  }
  await expect(runAction({ ...env, 'INPUT_PRIVATE-TOKEN': 'unexpected' })).rejects.toThrow();
  expect(scanGitHub).not.toHaveBeenCalled();
  await expect(readFile(outputs)).rejects.toMatchObject({ code: 'ENOENT' });
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
});

it('rejects an unsafe cache location before discovery', async () => {
  await expect(runAction({ ...env, 'INPUT_CACHE-DIR': '../outside' })).rejects.toThrow(
    'workspace-relative',
  );
  expect(scanGitHub).not.toHaveBeenCalled();
});

it('rejects invalid history paths, cache overlap and missing history before discovery', async () => {
  for (const inputs of [
    { INPUT_HISTORY: '../outside.json' },
    { INPUT_HISTORY: 'README.md' },
    { INPUT_HISTORY: './Ca\u200bche\\history.json', 'INPUT_CACHE-DIR': 'cache/' },
    { INPUT_HISTORY: 'series.json', 'INPUT_CACHE-DIR': 'series.json/cache' },
    { INPUT_METRICS: 'code, growth' },
  ]) {
    await expect(runAction({ ...env, ...inputs })).rejects.toThrow();
  }
  expect(scanGitHub).not.toHaveBeenCalled();
});

it('rejects unknown styles and incompatible templates before discovery or profile changes', async () => {
  for (const inputs of [
    { INPUT_THEME: '__proto__' },
    { INPUT_TEMPLATE: 'unrecognized' },
    { INPUT_TEMPLATE: 'dashboard', INPUT_FORMAT: 'badge' },
  ]) {
    await expect(runAction({ ...env, ...inputs, 'INPUT_UPDATE-README': 'true' })).rejects.toThrow();
  }
  expect(scanGitHub).not.toHaveBeenCalled();
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
  await expect(readFile(outputs)).rejects.toMatchObject({ code: 'ENOENT' });
});

it('only emits aggregates from a private scan with consent and separates cache diagnostics', async () => {
  vi.mocked(scanGitHub).mockResolvedValue({ ...report, includesPrivate: true });
  await runAction({ ...env, ...privateInputs, INPUT_FORMAT: 'json', 'INPUT_CACHE-DIR': 'counts' });
  expect(scanGitHub).toHaveBeenCalledWith(
    'Ada',
    expect.objectContaining({
      token: 'example-only',
      privateAccess: { names: ['project-hidden', 'sandbox'], token: 'github_pat_demo' },
      cache: expect.objectContaining({ hits: 0 }),
    }),
  );
  const json = await readFile(join(root, 'profile/code-stats.json'), 'utf8');
  expect(JSON.parse(json)).toMatchObject({
    includesPrivate: true,
    code: 35,
    repositories: [],
    failures: [],
  });
  const values = await readFile(outputs, 'utf8');
  expect(values).toContain('cache-hits=0');
  expect(json).not.toContain('cache-hits');
  expect(json + values).not.toMatch(/project-hidden|sandbox|github_pat|Ada|widget|example-only/);
});

it('retains existing files and withholds all partial counts when a private scan fails', async () => {
  vi.mocked(scanGitHub).mockResolvedValue({
    ...report,
    includesPrivate: true,
    complete: false,
    failed: 1,
    failures: [{ name: 'project-hidden', stage: 'collection' }],
  });
  const card = join(root, 'card.svg');
  await writeFile(card, 'last good');
  await expect(
    runAction({
      ...env,
      ...privateInputs,
      INPUT_OUTPUT: 'card.svg',
      'INPUT_UPDATE-README': 'true',
    }),
  ).rejects.toThrow(/^Incomplete private scan\. No profile files written\.$/);
  expect(await readFile(outputs, 'utf8')).toBe('complete=false\nchanged=false\n');
  expect(await readFile(card, 'utf8')).toBe('last good');
  expect(await readFile(join(root, 'README.md'), 'utf8')).toBe(readme);
});

const historyPath = 'profile/code-history.json';
const historyFile = () => readFile(join(root, historyPath), 'utf8');

async function scanOn(instant: string, inputs: NodeJS.ProcessEnv = {}) {
  vi.setSystemTime(new Date(instant));
  await writeFile(outputs, '');
  await runAction({ ...env, INPUT_HISTORY: historyPath, ...inputs });
  return (await readFile(outputs, 'utf8')).trim().split('\n');
}

function count(code: number) {
  vi.mocked(scanGitHub).mockResolvedValue({
    ...report,
    code,
    languages: report.languages.map((row) => ({ ...row, code })),
    repositories: report.repositories.map((repo) => ({ ...repo, code })),
  });
}

it('updates card styles independently of the measured history and skips identical reruns', async () => {
  const date = '2026-01-12';
  const path = join(root, 'profile/code-stats.svg');
  const compact = { INPUT_THEME: 'ocean', INPUT_TEMPLATE: 'compact' };
  await scanOn('2026-01-05', compact);
  count(42);
  const result = await scanOn(date, compact);
  expect(result).toContain('weekly-change=7');
  const first = await readFile(path, 'utf8');
  expect(first).toContain('data-template="compact"');
  const history = await historyFile();
  const dusk = { ...compact, INPUT_THEME: 'dusk' };
  expect(await scanOn(date, dusk)).toContain('changed=true');
  expect(await readFile(path, 'utf8')).not.toBe(first);
  const dashboard = { ...dusk, INPUT_TEMPLATE: 'dashboard' };
  expect(await scanOn(date, dashboard)).toContain('changed=true');
  expect(await readFile(path, 'utf8')).toContain('data-template="dashboard"');
  expect(await scanOn(date, dashboard)).toContain('changed=false');
  expect(await historyFile()).toBe(history);
});

it('records only the latest observation per UTC day and detects history-only changes', async () => {
  const badge = { INPUT_FORMAT: 'badge' };
  const first = await scanOn('2024-12-31T23:59:00Z', badge);
  expect(first).toContain('changed=true');
  expect(first.join('\n')).not.toMatch(/weekly-|monthly-/);
  const replay = await scanOn('2025-01-01T01:59:00+02:00', badge);
  expect(replay).toContain('changed=false');
  const next = await scanOn('2025-01-01T00:00:00Z', badge);
  expect(next).toContain('changed=true');
  count(42);
  await scanOn('2025-01-01T10:00:00Z', badge);
  expect(JSON.parse(await historyFile())).toEqual({
    version: 1,
    scope: expect.any(String),
    points: [
      { date: '2024-12-31', code: 35 },
      { date: '2025-01-01', code: 42 },
    ],
  });
});

it('uses actual comparison dates and signed deltas in Action outputs, JSON and the card', async () => {
  count(50);
  await scanOn('2024-02-29');
  count(20);
  await scanOn('2024-03-22');
  count(35);
  const values = await scanOn('2024-03-31', { INPUT_FORMAT: 'json' });
  expect(values).toEqual(
    expect.arrayContaining([
      'weekly-baseline=2024-03-22',
      'weekly-change=15',
      'weekly-percent=75',
      'monthly-baseline=2024-02-29',
      'monthly-change=-15',
      'monthly-percent=-30',
    ]),
  );
  const json = JSON.parse(await readFile(join(root, 'profile/code-stats.json'), 'utf8'));
  expect(json.growth).toEqual({
    points: JSON.parse(await historyFile()).points,
    weekly: { date: '2024-03-22', lines: 15, percent: 75 },
    monthly: { date: '2024-02-29', lines: -15, percent: -30 },
  });
  await scanOn('2024-03-31');
  const svg = await readFile(join(root, 'profile/code-stats.svg'), 'utf8');
  for (const label of ['Code growth', 'Weekly', 'Monthly']) expect(svg).toContain(label);
});

it('keeps an absolute delta but omits an undefined percentage when the baseline is zero', async () => {
  count(0);
  await scanOn('2025-01-01');
  count(35);
  const values = await scanOn('2025-01-08');
  expect(values).toContain('weekly-change=35');
  expect(values.join('\n')).not.toMatch(/weekly-percent|monthly-/);
});

it('preserves the last successful measurement after invalid README markers or an incomplete scan', async () => {
  await scanOn('2025-01-01');
  const original = await historyFile();
  await writeFile(join(root, 'README.md'), 'no markers');
  await expect(scanOn('2025-01-08', { 'INPUT_UPDATE-README': 'true' })).rejects.toThrow();
  expect(await historyFile()).toBe(original);
  vi.mocked(scanGitHub).mockResolvedValue({ ...report, complete: false, failed: 1 });
  await expect(scanOn('2025-01-08')).rejects.toThrow('Incomplete');
  expect(await historyFile()).toBe(original);
  expect(await readFile(outputs, 'utf8')).not.toMatch(/weekly-|monthly-/);
});

it('isolates account, filter and private history scopes without storing project details', async () => {
  await scanOn('2025-01-01');
  const original = await historyFile();
  for (const inputs of [
    { INPUT_USERNAME: 'Bob' },
    { INPUT_EXCLUDE: 'other' },
    { 'INPUT_INCLUDE-FORKS': 'true' },
  ]) {
    await expect(scanOn('2025-01-08', inputs)).rejects.toThrow();
  }
  vi.mocked(scanGitHub).mockResolvedValue({ ...report, includesPrivate: true });
  await expect(scanOn('2025-01-08', privateInputs)).rejects.toThrow();
  expect(await historyFile()).toBe(original);
  const separate = { INPUT_HISTORY: 'profile/selected-history.json' };
  await scanOn('2025-01-08', { ...privateInputs, ...separate });
  const path = join(root, separate.INPUT_HISTORY);
  const privateHistory = await readFile(path, 'utf8');
  expect(JSON.parse(privateHistory).points).toEqual([{ date: '2025-01-08', code: 35 }]);
  expect(privateHistory).not.toMatch(/project-hidden|sandbox|github_pat|widget|example-only|a{40}/);
  vi.mocked(scanGitHub).mockResolvedValue(report);
  await expect(scanOn('2025-01-15', separate)).rejects.toThrow();
  expect(await readFile(path, 'utf8')).toBe(privateHistory);
});

it('preserves public history on fallback and isolates accessible history from both other scopes', async () => {
  await scanOn('2025-01-01');
  await scanOn('2025-01-02', optionalToken);
  const previous = await historyFile();
  const authorized = { ...optionalToken, 'INPUT_PRIVATE-TOKEN': 'github_pat_demo' };
  vi.mocked(scanGitHub).mockResolvedValue({ ...report, includesPrivate: true });
  await expect(scanOn('2025-01-03', authorized)).rejects.toThrow();
  expect(await historyFile()).toBe(previous);
  const separate = { INPUT_HISTORY: 'profile/automatic.json' };
  await scanOn('2025-01-03', { ...authorized, ...separate });
  await expect(scanOn('2025-01-04', { ...privateInputs, ...separate })).rejects.toThrow();
  vi.mocked(scanGitHub).mockResolvedValue(report);
  await expect(scanOn('2025-01-04', { ...optionalToken, ...separate })).rejects.toThrow();
});
