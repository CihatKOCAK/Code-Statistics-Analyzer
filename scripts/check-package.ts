import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'));
const archive = resolve(`${name}-${version}.tgz`);
const work = mkdtempSync(join(tmpdir(), 'csa-package-'));
try {
  execFileSync('tar', ['-xzf', archive], { cwd: work });
  const cwd = join(work, 'package');
  const metadata = readFileSync(join(cwd, 'action.yml'), 'utf8');
  assert.match(metadata, /using: node24/);
  assert.match(metadata, /main: dist\/main.js/);
  assert.match(metadata, /^ {2}history:$/m);
  assert.match(metadata, /^ {2}template:$/m);
  const workflow = readFileSync(join(cwd, 'examples', 'profile-workflow.yml'), 'utf8');
  assert.match(workflow, /uses: CihatKOCAK\/Code-Statistics-Analyzer@[a-f0-9]{40}$/m);
  assert.match(workflow, /username: \$\{\{ github\.repository_owner \}\}$/m);
  const help = execFileSync(process.execPath, ['dist/cli.js', '--help'], { cwd, encoding: 'utf8' });
  assert.match(help, /csa github/);
  assert.match(help, /--history/);
  assert.match(help, /--template/);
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
  // Load the complete Action outside the checkout, without node_modules or live GitHub access.
  const action = spawnSync(process.execPath, ['dist/main.js'], {
    cwd,
    encoding: 'utf8',
    env: {
      SystemRoot: process.env.SystemRoot,
      GITHUB_WORKSPACE: work,
      GITHUB_OUTPUT: join(work, 'out'),
      INPUT_USERNAME: 'fixture',
      'INPUT_INCLUDE-PRIVATE': 'true',
    },
  });
  assert.equal(action.status, 1);
  assert.match(action.stderr, /allow-private-stats/);
  const preview = spawnSync(
    process.execPath,
    ['dist/cli.js', 'github', '--username', 'fixture', '--include-private'],
    {
      cwd,
      encoding: 'utf8',
      env: { SystemRoot: process.env.SystemRoot },
    },
  );
  assert.equal(preview.status, 1);
  assert.equal(preview.stdout, '');
  assert.match(preview.stderr, /--allow-private-stats/);
  console.log('Packaged CLI and Action loaded successfully.');
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
