import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runAction } from '../src/action.js';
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
  await rm(root, { recursive: true, force: true });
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
