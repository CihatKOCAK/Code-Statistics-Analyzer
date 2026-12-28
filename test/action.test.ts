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

it('refuses private mode, ambiguous booleans and JSON marker updates before discovery', async () => {
  await expect(runAction({ ...env, 'INPUT_INCLUDE-PRIVATE': 'true' })).rejects.toThrow('public');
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
