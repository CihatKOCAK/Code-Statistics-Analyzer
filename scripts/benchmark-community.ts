import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const commits = 1024;
const files = 32;
const lines = 16;
const { PATH, SystemRoot, TEMP, TMP, TMPDIR } = process.env;
const env = {
  PATH,
  SystemRoot,
  TEMP,
  TMP,
  TMPDIR,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_ALLOW_PROTOCOL: '',
};

function fixture(cwd: string) {
  const git = (args: string[], input?: string) =>
    execFileSync('git', args, { cwd, input, env, encoding: 'utf8' });
  git(['init', '-q', '--template=', '-b', 'main']);
  const sources = Array<string>(files).fill('');
  const stream: string[] = [];
  for (let i = 0; i < commits; i++) {
    // Alternate authors after each pass so every file has both authors.
    const author = Math.floor(i / files) % 2 ? 'other' : 'selected';
    const index = i % files;
    for (let line = 0; line < lines; line++)
      sources[index] += `const value${i}_${line} = ${line};\n`;
    const body = sources[index] as string;
    stream.push(
      'commit refs/heads/main',
      `committer Fixture <${author}@example.invalid> ${1767225600 + i} +0000`,
      'data 7',
      'fixture',
      `M 100644 inline file-${index}.ts`,
      `data ${Buffer.byteLength(body)}`,
      body,
      '',
    );
  }
  git(['fast-import', '--quiet'], stream.join('\n'));
  assert.equal(Number(git(['rev-list', '--count', 'HEAD'])), commits);
}

async function archive(cwd: string) {
  if (process.env.CSA_SCC_ARCHIVE) return resolve(process.env.CSA_SCC_ARCHIVE);
  const { installScc }: typeof import('../src/scc.ts') = await import(
    new URL('../dist/scc.js', import.meta.url).href
  );
  await installScc(cwd, AbortSignal.timeout(60_000));
  const name = readdirSync(cwd).find((file) => /\.(gz|zip)$/.test(file));
  assert(name, 'Verified scc archive missing.');
  return join(cwd, name);
}

const cwd = mkdtempSync(join(tmpdir(), 'csa-community-benchmark-'));
try {
  fixture(cwd);
  const asset = await archive(cwd);
  const scan = () => {
    const start = performance.now();
    const json = execFileSync(process.execPath, [cli, 'contributions', '.', '--format', 'json'], {
      cwd,
      encoding: 'utf8',
      env: { ...env, CSA_AUTHOR_EMAILS: 'selected@example.invalid', CSA_SCC_ARCHIVE: asset },
    });
    return { json, elapsedMs: Math.round((performance.now() - start) * 10) / 10 };
  };
  const first = scan();
  const second = scan();
  assert.equal(first.json, second.json, 'Attribution changed between identical scans.');
  const code = commits * lines;
  const attributed = code / 2;
  assert.deepEqual(JSON.parse(first.json), {
    repositories: 1,
    files,
    attributedLines: attributed,
    nonblankLines: attributed,
    code: { minimum: attributed, maximum: attributed },
  });
  console.log(
    JSON.stringify(
      {
        node: process.version,
        platform: `${process.platform}-${process.arch}`,
        fixture: { commits, files, code, attributed },
        elapsedMs: [first.elapsedMs, second.elapsedMs],
        identicalReports: true,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
