import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { markers } from '../generator/workflow.ts';

// Only execute a reviewed revision from local Git history, never a ref supplied by a workflow.
const pin = 'f090ab144a212cd8e28514388c5b3f50abfae3ea';
const args = process.argv.slice(2);
const candidate = args.length === 1 && args[0] === '--candidate';
if (candidate) args.pop();
assert.ok(args.length === 0 || args.length === 2, 'Usage: check-setup.ts [public.yml README.md]');
const workflow = readFileSync(args[0] ?? 'examples/profile-workflow.yml', 'utf8').replaceAll(
  '\r\n',
  '\n',
);
const readme = args[1] ? readFileSync(args[1], 'utf8') : `# Fixture\n\n${markers}\n`;
const step = `      - uses: CihatKOCAK/Code-Statistics-Analyzer@${pin}\n        id: statistics\n        with:\n`;
const parts = workflow.split(step);
const block = parts[1]?.split('\n      - uses: actions/upload-artifact@')[0];
assert.ok(block && parts.length === 2, 'Expected the reviewed Action pin.');

// Read only the generated public input format. Never evaluate YAML expressions or shell steps.
const options: NodeJS.ProcessEnv = {};
const expected = new Map([
  ['username', `\${{ github.repository_owner }}`],
  ['token', `\${{ github.token }}`],
  ['include-forks', 'false'],
  ['include-private', 'false'],
  ['format', 'svg'],
  ['output', 'profile/code-stats.svg'],
  ['history', 'profile/code-history.json'],
  ['update-readme', 'true'],
]);
const display = new Set(['template', 'theme', 'title', 'width', 'metrics', 'attribution']);
for (const line of block.split('\n')) {
  if (line.startsWith('          #')) continue;
  const [, key, raw] = /^ {10}([a-z-]+): (.+)$/.exec(line) ?? [];
  assert.ok(
    key && raw && (display.delete(key) || expected.get(key) === raw),
    'Unexpected workflow input.',
  );
  expected.delete(key);
  if (key === 'username' || key === 'token') continue;
  const value: unknown = key === 'title' ? JSON.parse(raw) : raw.split(' #')[0];
  assert.ok(typeof value === 'string' && !value.includes('${{'));
  options[`INPUT_${key.toUpperCase()}`] = value;
}
assert.equal(expected.size, 0, 'Missing required public workflow inputs.');
const { PATH, SystemRoot, TEMP, TMP, TMPDIR, CSA_SCC_ARCHIVE } = process.env;
assert.ok(CSA_SCC_ARCHIVE, 'Set CSA_SCC_ARCHIVE to the local scc 4.1.0 release archive.');
const scc = resolve(CSA_SCC_ARCHIVE);
const env = { PATH, SystemRoot, TEMP, TMP, TMPDIR };
const work = mkdtempSync(join(tmpdir(), 'csa-setup-'));
try {
  const git = (cwd: string, ...command: string[]) =>
    execFileSync('git', ['--no-replace-objects', ...command], {
      cwd,
      env: {
        ...env,
        GIT_ALLOW_PROTOCOL: '',
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
      },
    });
  if (candidate) {
    cpSync('build/action', work, { recursive: true });
  } else {
    const archive = git(process.cwd(), 'archive', pin, 'action.yml', 'dist', 'package.json');
    execFileSync('tar', ['-xf', '-'], { cwd: work, input: archive, env });
  }
  assert.match(
    readFileSync(join(work, 'action.yml'), 'utf8'),
    /using: node24\n {2}main: dist\/main\.js/,
  );
  const project = join(work, 'fixture');
  mkdirSync(project);
  git(project, 'init', '-q', '--template=', '-b', 'main');
  writeFileSync(join(project, 'sample.py'), 'value = 1\nprint(value)\n');
  git(project, 'add', 'sample.py');
  git(
    project,
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=sample@example.invalid',
    'commit',
    '-qm',
    'Fixture',
  );

  // Keep the runtime intact. Stub remote transports and hold the UTC date across runs.
  writeFileSync(
    join(work, 'offline.mjs'),
    `
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    globalThis.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : ['2026-01-01T12:00:00Z'])); }
    };
    const exec = cp.execFile;
    cp.execFile = (cmd, args, opts, done) => {
      if (cmd === 'git' && opts.env.GIT_ALLOW_PROTOCOL) {
        const url = args.at(-2);
        const shared = process.env.CANDIDATE && url === 'https://github.com/team/shared.git';
        if (!args.includes('clone') || (!shared && url !== 'https://github.com/fixture/sample.git') ||
            (shared && opts.env.GIT_CONFIG_COUNT))
          throw new Error('Unexpected remote');
        opts.env.GIT_ALLOW_PROTOCOL = 'file';
        args[args.length - 2] = new URL('./fixture', import.meta.url).href;
      }
      return exec(cmd, args, opts, done);
    };
    syncBuiltinESMExports();
    globalThis.fetch = async (url, options) => {
      if (process.env.CANDIDATE && url === 'https://api.github.com/repos/team/shared' &&
          !options.headers.Authorization) {
        return Response.json({ full_name:'team/shared', default_branch:'main', size:1,
          archived:false, fork:false, private:!!process.env.FAIL, disabled:false, visibility:'public' });
      }
      if (url !== 'https://api.github.com/users/fixture/repos?type=owner&per_page=100&page=1' ||
        options.headers.Authorization !== 'Bearer synthetic-test-token') throw new Error();
      return Response.json([{owner:{login:'fixture', type:'User'}, name:'sample',
        default_branch:'main', size:process.env.FAIL && !process.env.CANDIDATE ? 300000 : 1,
        archived:false, fork:false, private:false, visibility:'public'}]);
    };
  `,
  );
  const profile = join(work, 'profile-root');
  mkdirSync(profile);
  writeFileSync(join(profile, 'README.md'), readme);
  const outputs = join(work, 'outputs');
  const snapshot = () =>
    ['README.md', 'profile/code-stats.svg', 'profile/code-history.json'].map((path) =>
      readFileSync(join(profile, path), 'utf8'),
    );
  function check(changed: boolean, fail = false) {
    writeFileSync(outputs, '');
    const run = spawnSync(process.execPath, ['--import', './offline.mjs', 'dist/main.js'], {
      cwd: work,
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...env,
        ...options,
        CSA_SCC_ARCHIVE: scc,
        GITHUB_WORKSPACE: profile,
        GITHUB_OUTPUT: outputs,
        FAIL: fail ? '1' : '',
        INPUT_USERNAME: 'fixture',
        INPUT_TOKEN: 'synthetic-test-token',
        ...(candidate && {
          CANDIDATE: '1',
          'INPUT_COMMUNITY-REPOSITORIES': 'team/shared',
          'INPUT_COMMUNITY-AUTHOR-EMAILS': 'sample@example.invalid',
        }),
      },
    });
    const result = readFileSync(outputs, 'utf8');
    assert.ok(
      !/synthetic-test-token|sample@example.invalid/.test(run.stdout + run.stderr + result),
    );
    assert.equal(run.status, fail ? 1 : 0, 'Unexpected pinned Action status.');
    assert.equal(run.stdout, '');
    if (fail)
      assert.match(
        run.stderr,
        candidate ? /Incomplete community scan\./ : /Incomplete scan\. No files written\./,
      );
    else {
      assert.equal(run.stderr, '');
      assert.match(result, /^code=2$/m);
      if (candidate) {
        assert.match(result, /^community-code-min=2$/m);
        assert.match(result, /^community-code-max=2$/m);
      }
    }
    assert.match(result, new RegExp(`^complete=${!fail}$`, 'm'));
    assert.match(result, new RegExp(`^changed=${changed}$`, 'm'));
  }
  check(true);
  const saved = snapshot();
  assert.ok(saved[0]?.includes('![Code Statistics](./profile/code-stats.svg)'));
  assert.ok(saved[1]?.startsWith('<svg ') && saved[1].endsWith('</svg>\n'));
  if (candidate) assert.match(saved[1] ?? '', /Community contributions across 1 repo/);
  assert.ok(saved[2] && JSON.parse(saved[2]).points[0].code === 2);
  assert.ok(!/synthetic-test-token|sample@example.invalid|team\/shared/.test(saved.join('')));
  check(false);
  assert.ok(JSON.stringify(snapshot()) === JSON.stringify(saved));
  check(false, true);
  assert.ok(JSON.stringify(snapshot()) === JSON.stringify(saved));
  console.log(
    `Public profile verified locally at ${candidate ? 'build/action' : pin}: README, SVG, history, repeat and failed scan.`,
  );
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
