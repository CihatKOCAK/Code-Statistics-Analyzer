import {
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { checkHistoryPath, writeOutputs } from '../src/output.js';

const start = '<!-- CODE-STATS:START -->';
const end = '<!-- CODE-STATS:END -->';
const readme = 'README.md';
const image = { readme, output: './profile/code-stats.svg', image: true, content: '<svg/>\n' };
let workspace: string;
let root: string;

beforeEach(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'csa-output-'));
  root = join(workspace, 'profile repo');
  await mkdir(root);
});
afterEach(async () => {
  await rm(workspace, { recursive: true, force: true });
});

it('changes only marker content and keeps BOM, CRLF, whitespace and missing final newline', async () => {
  const prefix = `\uFEFFÖrnek  \r\n${start}`;
  const suffix = `${end}\r\nFooter  `;
  await writeFile(join(root, readme), `${prefix}\r\nold\r\n${suffix}`);
  expect(await writeOutputs(root, { readme, content: 'My stats\nline 2\n' })).toBe(true);
  expect(await readFile(join(root, readme), 'utf8')).toBe(
    `${prefix}\r\nMy stats\r\nline 2\r\n${suffix}`,
  );
});

it('writes a sibling image and skips both files on a repeat run', async () => {
  const file = join(root, readme);
  const svg = join(root, image.output);
  await writeFile(file, `${start}\n${end}\n`);
  expect(await writeOutputs(root, image)).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(
    `${start}\n![Code Statistics](./profile/code-stats.svg)\n${end}\n`,
  );
  expect(await readFile(svg, 'utf8')).toBe(image.content);
  const identity = async (path: string) => {
    const { ino, mtimeMs } = await stat(path);
    return { ino, mtimeMs };
  };
  const before = await Promise.all([identity(file), identity(svg)]);
  expect(await writeOutputs(root, image)).toBe(false);
  expect(await Promise.all([identity(file), identity(svg)])).toEqual(before);
  expect(await writeOutputs(root, { ...image, content: '<svg>new</svg>' })).toBe(true);
  expect(await readFile(svg, 'utf8')).toBe('<svg>new</svg>');
  expect(await identity(file)).toEqual(before[0]);
});

it('encodes Markdown delimiters and links relative to the README directory', async () => {
  await mkdir(join(root, 'docs'));
  await writeFile(join(root, 'docs', readme), start + end);
  await writeOutputs(root, { ...image, readme: 'docs/README.md', output: 'a b/İ(1)#.svg' });
  expect(await readFile(join(root, 'docs', readme), 'utf8')).toBe(
    `${start}\n![Code Statistics](../a%20b/%C4%B0%281%29%23.svg)\n${end}`,
  );
});

it.each([
  '',
  start,
  end,
  end + start,
  start + start + end,
  start + end + end,
  start + end + start + end,
  `${start}${end}<!-- CODE-STATS:END-->`,
])('protects the existing output when markers are invalid (%#)', async (original) => {
  await writeFile(join(root, readme), original);
  await writeFile(join(root, 'badge.svg'), 'previous');
  await expect(writeOutputs(root, { ...image, output: 'badge.svg' })).rejects.toThrow(
    /ordered pair/,
  );
  expect(await readFile(join(root, readme), 'utf8')).toBe(original);
  expect(await readFile(join(root, 'badge.svg'), 'utf8')).toBe('previous');
});

it('rejects missing inputs, invalid encodings, marker injection and aliasing before writing', async () => {
  await expect(writeOutputs(root, image)).rejects.toThrow(/does not exist/);
  await writeFile(join(root, readme), Buffer.from([0xff]));
  await expect(writeOutputs(root, image)).rejects.toThrow(/UTF-8/);
  await writeFile(join(root, readme), start + end);
  await expect(writeOutputs(root, { readme, image: true, content: '' })).rejects.toThrow(
    /output path/,
  );
  await expect(writeOutputs(root, { readme, content: end })).rejects.toThrow(/ordered pair/);
  await expect(writeOutputs(root, { ...image, output: './readme.md' })).rejects.toThrow(/distinct/);
  expect(await readdir(root)).toEqual([readme]);
  expect(await readFile(join(root, readme), 'utf8')).toBe(start + end);
});

it.each([
  '',
  '.',
  '/absolute',
  '../escape',
  'profile/../a',
  '..\\escape',
  'C:\\file',
  '\\\\host\\file',
  '.git/config',
  '.GIT/config',
  '.g\u200cit/config',
  'file/.',
  'git~1/config',
  'aux.svg',
  'file:stream',
  'a\0b',
])('rejects unsafe path %j', async (output) => {
  await expect(writeOutputs(root, { output, content: 'bad' })).rejects.toThrow(
    /workspace-relative/,
  );
  expect(await readdir(root)).toEqual([]);
});

it('does not follow directory symlinks or overwrite hardlinked files', async () => {
  const outside = join(workspace, readme);
  await writeFile(outside, start + end);
  await symlink(workspace, join(root, 'redirect'), 'junction');
  await link(outside, join(root, readme));
  await expect(writeOutputs(root, { output: 'redirect/out', content: 'bad' })).rejects.toThrow(
    /Symlinks/,
  );
  await expect(writeOutputs(root, { ...image, readme: 'redirect/README.md' })).rejects.toThrow(
    /Symlinks/,
  );
  await expect(writeOutputs(root, { output: readme, content: 'bad' })).rejects.toThrow(/hardlinks/);
  await expect(writeOutputs(root, image)).rejects.toThrow(/hardlinks/);
  expect(await readFile(outside, 'utf8')).toBe(start + end);
});

it.skipIf(process.platform === 'win32')(
  'rejects a symlink in the final path component',
  async () => {
    const outside = join(workspace, 'source');
    await writeFile(outside, 'original');
    await symlink(outside, join(root, 'out'));
    await expect(writeOutputs(root, { output: 'out', content: 'bad' })).rejects.toThrow(/Symlinks/);
    expect(await readFile(outside, 'utf8')).toBe('original');
  },
);

it('leaves no temporary files on an invalid destination', async () => {
  await writeFile(join(root, readme), start + end);
  await expect(writeOutputs(root, { ...image, output: 'x'.repeat(300) })).rejects.toThrow();
  expect(await readdir(root)).toEqual([readme]);
  expect(await readFile(join(root, readme), 'utf8')).toBe(start + end);
});

const history = { path: 'profile/history.json', content: '{"points":[]}\n' };

it('checks the UTF-8 byte limit on each path component before filesystem access', () => {
  const stem = 'é'.repeat(125);
  expect(() => checkHistoryPath(`profile/${stem}.json`)).not.toThrow();
  expect(() => checkHistoryPath(`profile/${stem}x.json`)).toThrow(/255 UTF-8 bytes/);
  expect(() => checkHistoryPath(`${'x'.repeat(256)}/history.json`)).toThrow(/255 UTF-8 bytes/);
});

it('tracks history-only changes and leaves identical files untouched', async () => {
  const file = join(root, history.path);
  const next = { ...history, content: '{"points":[{"date":"2026-01-01","code":7}]}\n' };
  const identity = async (path: string) => {
    const { ino, mtimeMs } = await stat(join(root, path));
    return { ino, mtimeMs };
  };
  await writeFile(join(root, readme), start + end);
  expect(await writeOutputs(root, { ...image, history })).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(history.content);
  if (process.platform !== 'win32') expect((await stat(file)).mode & 0o777).toBe(0o600);
  const before = await Promise.all([readme, image.output, history.path].map(identity));
  expect(await writeOutputs(root, { ...image, history })).toBe(false);
  expect(await Promise.all([readme, image.output, history.path].map(identity))).toEqual(before);
  expect(await writeOutputs(root, { ...image, history: next })).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(next.content);
  expect(await Promise.all([readme, image.output].map(identity))).toEqual(before.slice(0, 2));
  expect(await writeOutputs(root, { content: '', history })).toBe(true);
  expect(await readFile(file, 'utf8')).toBe(history.content);
});

it('preserves existing files when the README or the history destination is invalid', async () => {
  await writeFile(join(root, readme), 'no markers');
  await writeOutputs(root, { ...image, readme: undefined, history });
  const update = { ...image, content: 'next', history: { ...history, content: '{}\n' } };
  await expect(writeOutputs(root, update)).rejects.toThrow(/ordered pair/);
  expect(await readFile(join(root, history.path), 'utf8')).toBe(history.content);
  await writeFile(join(root, readme), start + end);
  const tooLong = { ...history, path: `${'x'.repeat(300)}.json` };
  await expect(writeOutputs(root, { ...update, history: tooLong })).rejects.toThrow(
    /255 UTF-8 bytes/,
  );
  expect(await readFile(join(root, readme), 'utf8')).toBe(start + end);
  expect(await readFile(join(root, image.output), 'utf8')).toBe(image.content);
  expect(await readFile(join(root, history.path), 'utf8')).toBe(history.content);
  expect(await readdir(root)).toHaveLength(2);
  expect(await readdir(join(root, 'profile'))).toHaveLength(2);
});

it('rejects non-JSON history, aliases and overlapping paths before creating files', async () => {
  for (const path of ['README.md', 'debug.log', '../out.json', '.git/secret.json']) {
    await expect(
      writeOutputs(root, { content: '', history: { ...history, path } }),
    ).rejects.toThrow();
  }
  for (const output of [
    './PROFILE\\history.JSON',
    'profile',
    'profile/history.json/report.svg',
    'profile/hi\u200bstory.json',
  ]) {
    await expect(writeOutputs(root, { content: '', history, output })).rejects.toThrow(/distinct/);
  }
  await expect(
    writeOutputs(root, { content: '', history, readme: 'Profile/History.json' }),
  ).rejects.toThrow(/distinct/);
  expect(await readdir(root)).toEqual([]);
});

it('blocks linked history paths without replacing a profile or external file', async () => {
  const outside = join(workspace, 'history.json');
  const output = join(root, 'stats.svg');
  await writeFile(outside, 'safe');
  await writeFile(output, 'previous');
  await symlink(workspace, join(root, 'profile'), 'junction');
  await link(outside, join(root, 'linked.json'));
  for (const path of [history.path, 'linked.json']) {
    await expect(
      writeOutputs(root, { content: 'next', output: 'stats.svg', history: { ...history, path } }),
    ).rejects.toThrow(/Symlinks|hardlinks/);
  }
  expect(await readFile(output, 'utf8')).toBe('previous');
  expect(await readFile(outside, 'utf8')).toBe('safe');
});
