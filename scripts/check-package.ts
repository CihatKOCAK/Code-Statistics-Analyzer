import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const { name, version, engines, devDependencies } = JSON.parse(
  readFileSync('package.json', 'utf8'),
);
const major = /^nodejs (\d+)$/m.exec(readFileSync('.tool-versions', 'utf8'))?.[1];
assert.ok(major, 'Missing Node.js major in .tool-versions');
assert.equal(engines.node, `>=${major}`);
assert.equal(devDependencies['@types/node'].split('.')[0], major);
assert.ok(
  Number(process.versions.node.split('.')[0]) >= Number(major),
  `Use Node.js ${major} or later`,
);
const archive = resolve(`${name}-${version}.tgz`);
const work = mkdtempSync(join(tmpdir(), 'csa-package-'));
try {
  execFileSync('tar', ['-xzf', archive], { cwd: work });
  const cwd = join(work, 'package');
  const packed = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  assert.equal(packed.engines.node, engines.node);
  const metadata = readFileSync(join(cwd, 'action.yml'), 'utf8');
  assert.match(metadata, /using: node24/);
  assert.match(metadata, /main: dist\/main.js/);
  assert.match(metadata, /^author: CihatKOCAK$/m);
  assert.match(metadata, /^branding:\n {2}icon: bar-chart-2\n {2}color: green$/m);
  assert.match(readFileSync(join(cwd, 'README.tr.md'), 'utf8'), /CSA_AUTHOR_EMAILS/);
  assert.match(metadata, /^ {2}history:$/m);
  assert.match(metadata, /^ {2}template:$/m);
  assert.match(metadata, /^ {2}private-scope:$/m);
  const workflow = readFileSync(join(cwd, 'examples', 'profile-workflow.yml'), 'utf8');
  assert.match(workflow, /uses: CihatKOCAK\/Code-Statistics-Analyzer@[a-f0-9]{40}$/m);
  assert.match(workflow, /username: \$\{\{ github\.repository_owner \}\}$/m);
  const daily = readFileSync(join(cwd, 'examples', 'accessible-profile-workflow.yml'), 'utf8');
  assert.match(daily, /uses: CihatKOCAK\/Code-Statistics-Analyzer@[a-f0-9]{40}$/m);
  assert.match(daily, /private-scope: accessible$/m);
  assert.match(daily, /private-token: \$\{\{ secrets\.CSA_PRIVATE_TOKEN \}\}$/m);
  assert.match(daily, /path: profile\/code-stats\.svg$/m);
  assert.doesNotMatch(daily, /private-repositories:|history:|code-history\.json/);
  assert.doesNotMatch(daily.slice(daily.indexOf('  publish:')), /secrets\./);
  const help = execFileSync(process.execPath, ['dist/cli.js', '--help'], { cwd, encoding: 'utf8' });
  assert.match(help, /csa github/);
  assert.match(help, /csa contributions/);
  for (const args of [[], ['--format', 'svg'], ['--include-private'], ['--output', 'out.svg']]) {
    const attempt = spawnSync(
      process.execPath,
      ['dist/cli.js', 'contributions', 'unlisted-fixture', ...args],
      { cwd, encoding: 'utf8', env: { SystemRoot: process.env.SystemRoot } },
    );
    assert.equal(attempt.status, 1);
    assert.equal(attempt.stdout, '');
    assert.match(attempt.stderr, args.length ? /csa contributions/ : /Set CSA_AUTHOR_EMAILS/);
    assert.doesNotMatch(attempt.stderr, /unlisted-fixture/);
  }
  assert.match(help, /--history/);
  assert.match(help, /--template/);
  assert.match(help, /--private-scope/);
  // An unborn local HEAD exercises history in the packaged CLI without a network download.
  execFileSync('git', ['init', '-q', '--template=', 'fixture'], { cwd: work });
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      ['dist/cli.js', 'scan', join(work, 'fixture'), '--history', 'series.json'],
      { cwd, encoding: 'utf8' },
    ),
  );
  const series = JSON.parse(readFileSync(join(cwd, 'series.json'), 'utf8'));
  assert.equal(series.points.length, 1);
  assert.equal(series.points[0].code, 0);
  assert.deepEqual(report.growth, { points: series.points, weekly: null, monthly: null });
  const card = execFileSync(
    process.execPath,
    [
      'dist/cli.js',
      'scan',
      join(work, 'fixture'),
      '--format',
      'svg',
      '--theme',
      'forest',
      '--template',
      'compact',
    ],
    { cwd, encoding: 'utf8' },
  );
  assert.match(card, /data-template="compact"/);

  // Empty public results and a private rate limit distinguish both paths before any clone.
  writeFileSync(
    join(work, 'discovery.mjs'),
    `globalThis.fetch = async (url, options) => {
      const { origin, pathname } = new URL(url);
      if (origin !== 'https://api.github.com') throw new Error();
      const auth = new Headers(options.headers).get('authorization');
      if (pathname === '/users/fixture/repos' && auth === 'Bearer public-test')
        return Response.json([]);
      if (auth !== 'Bearer github_pat_fixture') throw new Error();
      if (pathname === '/user') return Response.json({ type: 'User', login: 'fixture' });
      if (pathname === '/user/repos') return new Response(null, { status: 429 });
      throw new Error();
    };`,
  );
  function checkDiscovery(args: string[], env: NodeJS.ProcessEnv, expected: RegExp) {
    const result = spawnSync(process.execPath, ['--import', '../discovery.mjs', ...args], {
      cwd,
      encoding: 'utf8',
      env: { SystemRoot: process.env.SystemRoot, ...env },
    });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
    assert.doesNotMatch(result.stderr, /github_pat_fixture|public-test|invalid-token/);
  }
  const action = {
    GITHUB_WORKSPACE: work,
    GITHUB_OUTPUT: join(work, 'out'),
    INPUT_USERNAME: 'fixture',
    'INPUT_INCLUDE-PRIVATE': 'true',
  };
  const github = ['dist/cli.js', 'github', '--username', 'fixture', '--include-private'];
  checkDiscovery(['dist/main.js'], action, /allow-private-stats/);
  checkDiscovery(github, {}, /--allow-private-stats/);

  const accessible = [...github, '--private-scope', 'accessible'];
  const credential = { GITHUB_TOKEN: 'public-test', CSA_PRIVATE_TOKEN: 'github_pat_fixture' };
  checkDiscovery(accessible, credential, /--allow-private-stats/);
  for (const [token, expected] of [
    [undefined, /No eligible repositories/],
    ['', /No eligible repositories/],
    ['github_pat_fixture', /rate limit reached \(HTTP 429\)/],
    ['invalid-token', /Invalid private repository credential/],
    ['   ', /Invalid private repository credential/],
  ] as const) {
    const cli = token ? [...accessible, '--allow-private-stats'] : accessible;
    checkDiscovery(cli, { GITHUB_TOKEN: 'public-test', CSA_PRIVATE_TOKEN: token }, expected);
    checkDiscovery(
      ['dist/main.js'],
      {
        ...action,
        INPUT_TOKEN: 'public-test',
        'INPUT_ALLOW-PRIVATE-STATS': 'true',
        'INPUT_PRIVATE-SCOPE': 'accessible',
        'INPUT_PRIVATE-TOKEN': token,
      },
      expected,
    );
  }
  console.log('Packaged CLI and Action loaded successfully.');
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
