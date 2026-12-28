import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Report } from '../src/scan.ts';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const projects = Array.from({ length: 8 }, (_, i) => `project-${i}`);
const filesPerProject = 12;
const codePerFile = 100;
const { PATH, SystemRoot, TEMP, TMP, TMPDIR } = process.env;
const env = { PATH, SystemRoot, TEMP, TMP, TMPDIR };
const date = '2026-01-01T00:00:00Z';

function fixture(work: string, name: string) {
  const cwd = join(work, name);
  mkdirSync(cwd);
  function git(...args: string[]) {
    execFileSync('git', ['-c', 'core.autocrlf=false', ...args], {
      cwd,
      env: {
        ...env,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_ALLOW_PROTOCOL: '',
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
        GIT_AUTHOR_NAME: 'Fixture',
        GIT_COMMITTER_NAME: 'Fixture',
        GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
        GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
      },
    });
  }

  git('init', '-q', '--template=', '-b', 'main');
  let bytes = 0;
  for (let i = 0; i < filesPerProject; i++) {
    const ts = i % 2 === 0;
    const body = Array.from({ length: codePerFile }, (_, line) =>
      ts ? `export const value${line} = ${line};` : `value${line} = ${line}`,
    );
    const source = `${ts ? '//' : '#'} ${name} file ${i}\n\n${body.join('\n')}\n`;
    bytes += Buffer.byteLength(source);
    writeFileSync(join(cwd, `file-${i}.${ts ? 'ts' : 'py'}`), source);
  }
  git('add', '.');
  git('commit', '-qm', 'Synthetic fixture');
  return bytes;
}

// Keep any one-time release download outside the measured CLI processes.
async function archive(work: string) {
  if (process.env.CSA_SCC_ARCHIVE) return resolve(process.env.CSA_SCC_ARCHIVE);
  const { installScc }: typeof import('../src/scc.ts') = await import(
    new URL('../dist/scc.js', import.meta.url).href
  );
  await installScc(work, AbortSignal.timeout(60_000));
  const asset = readdirSync(work).find((name) => /\.(gz|zip)$/.test(name));
  assert(asset, 'Verified scc archive missing.');
  return join(work, asset);
}

function scan(cwd: string, path: string, expectedHits: number) {
  const args = ['--import', './peak.mjs', cli, 'scan', '--cache-dir', 'cache', ...projects];
  const start = performance.now();
  const result = spawnSync(process.execPath, args, {
    cwd,
    env: { ...env, CSA_SCC_ARCHIVE: path },
    encoding: 'utf8',
  });
  const elapsedMs = Math.round((performance.now() - start) * 10) / 10;
  assert.equal(result.status, 0, 'CLI scan failed. Check the build, Git and scc archive.');
  const hits = Number(/^Cache hits: (\d+)$/m.exec(result.stderr)?.[1]);
  const peakRssKiB = Number(/^maxRSS=(\d+)$/m.exec(result.stderr)?.[1]);
  assert.equal(hits, expectedHits);
  assert(peakRssKiB > 0, 'Missing peak RSS measurement.');

  const cache = join(cwd, 'cache');
  const entries = readdirSync(cache);
  assert.equal(entries.length, projects.length);
  const cacheBytes = entries.reduce((total, file) => total + statSync(join(cache, file)).size, 0);
  const reportBytes = Buffer.byteLength(result.stdout);
  return { json: result.stdout, metrics: { elapsedMs, peakRssKiB, hits, cacheBytes, reportBytes } };
}

const work = mkdtempSync(join(tmpdir(), 'csa-benchmark-'));
try {
  const asset = await archive(work);
  const sourceBytes = projects.reduce((sum, name) => sum + fixture(work, name), 0);
  // Report from the measured process itself, without changing its JSON output.
  writeFileSync(
    join(work, 'peak.mjs'),
    `import { writeSync } from 'node:fs';
     process.once('exit', () => writeSync(2, 'maxRSS=' + process.resourceUsage().maxRSS + '\\n'));`,
  );
  const cold = scan(work, asset, 0);
  const warm = scan(work, asset, projects.length);
  assert.equal(cold.json, warm.json, 'Cold and warm CLI reports differ.');
  assert.equal(cold.metrics.cacheBytes, warm.metrics.cacheBytes);
  const report: Report = JSON.parse(cold.json);
  const { engine, analyzed, files, code, comments, blanks } = report;
  assert(report.complete && report.failed === 0);
  assert.equal(analyzed, projects.length);
  assert.equal(files, projects.length * filesPerProject);
  assert.equal(code, files * codePerFile);
  assert.equal(comments, files);
  assert.equal(blanks, files);

  const summary = {
    node: process.version,
    platform: `${process.platform}-${process.arch}`,
    engine,
    fixture: { repositories: analyzed, sourceBytes, files, code, comments, blanks },
    timing: 'CLI launch to exit, excluding fixture setup and archive download',
    memory: 'Peak RSS in KiB of each fresh Node CLI process only, excluding Git, tar and scc',
    cold: cold.metrics,
    warm: warm.metrics,
    identicalReports: true,
  };
  console.log(JSON.stringify(summary, null, 2));
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
