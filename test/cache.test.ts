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
import { createCache } from '../src/cache.js';

const id = 'example-owner/sample-project';
const head = 'a'.repeat(40);
const row = { name: 'TypeScript', files: 1, code: 7, comments: 3, blanks: 1 };
let root: string;
let dir: string;
let cache: ReturnType<typeof createCache>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'csa-cache-'));
  dir = join(root, 'nested', 'cache');
  cache = createCache(root, './nested/cache/');
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 3 });
});

async function firstEntry() {
  await cache.write(id, head, [row]);
  const files = await readdir(dir);
  expect(files).toEqual([expect.stringMatching(/^[0-9a-f]{64}\.csa-cache\.json$/)]);
  return join(dir, files[0] as string);
}

it('keeps one entry per repository bound to the full revision without storing paths or SHAs', async () => {
  expect(await cache.read(id, head)).toBeUndefined();
  expect(cache.hits).toBe(0);
  const path = await firstEntry();
  const raw = await readFile(path, 'utf8');
  expect(raw).not.toContain(head);
  expect(raw).not.toContain(id);
  expect(JSON.parse(raw)).toEqual({
    checksum: expect.stringMatching(/^[a-f0-9]{64}$/),
    rows: [row],
  });
  if (process.platform !== 'win32') expect((await stat(path)).mode & 0o777).toBe(0o600);
  expect(await cache.read(id, head)).toEqual([row]);
  expect(await cache.read(id, head.slice(0, 7))).toBeUndefined();
  const next = 'a'.repeat(64);
  expect(await cache.read(id, next)).toBeUndefined();
  expect(cache.hits).toBe(1);
  await cache.write(id, next, []);
  expect(await cache.read(id, next)).toEqual([]);
  expect(await cache.read(id, head)).toBeUndefined();
  expect(cache.hits).toBe(2);
  expect(await readdir(dir)).toHaveLength(1);
});

it('misses on copied, corrupted, malformed and oversized entries', async () => {
  const path = await firstEntry();
  const raw = await readFile(path, 'utf8');
  await cache.write('different', head, [row]);
  const second = (await readdir(dir)).find((name) => join(dir, name) !== path);
  await writeFile(path, await readFile(join(dir, second as string)));
  expect(await cache.read(id, head)).toBeUndefined();
  for (const value of [
    '{',
    'null',
    raw.replace('"code":7', '"code":9'),
    raw + ' '.repeat(131072),
  ]) {
    await writeFile(path, value);
    expect(await cache.read(id, head)).toBeUndefined();
  }
  await cache.write(id, head, [row]);
  expect(await cache.read(id, head)).toEqual([row]);
});

it('does not cache partial IDs, extra fields, impossible counts or duplicate languages', async () => {
  await cache.write(id, head.slice(0, 7), [row]);
  for (const invalid of [
    { path: 'example.ts' },
    { files: 50_001 },
    { code: 0.5 },
    { comments: -1 },
    { blanks: Number.MAX_SAFE_INTEGER },
    { name: 'language\n' },
  ]) {
    await cache.write(id, head, [{ ...row, ...invalid }]);
  }
  await cache.write(id, head, [row, row]);
  expect(await readdir(root)).toEqual([]);
});

it('rejects traversal, absolute paths and reserved names without creating directories', async () => {
  for (const name of ['', '.', '/absolute', '../escape', 'a/../b', 'C:\\path', '.git', 'git~1']) {
    const unsafe = createCache(root, name);
    await expect(unsafe.read(id, head)).rejects.toThrow();
    await expect(unsafe.write(id, head, [row])).rejects.toThrow();
  }
  expect(await readdir(root)).toEqual([]);
});

it('refuses linked directories and hardlinked entries on both read and write', async () => {
  const outside = join(root, 'outside');
  await mkdir(outside);
  await symlink(outside, join(root, 'redirect'), 'junction');
  const unsafe = createCache(root, 'redirect');
  await expect(unsafe.read(id, head)).rejects.toThrow(/Symlinks/);
  await expect(unsafe.write(id, head, [row])).rejects.toThrow(/Symlinks/);
  expect(await readdir(outside)).toEqual([]);
  const path = await firstEntry();
  const before = await readFile(path, 'utf8');
  await link(path, join(outside, 'linked'));
  await expect(cache.read(id, head)).rejects.toThrow(/hardlinks/);
  await expect(cache.write(id, head, [])).rejects.toThrow(/hardlinks/);
  expect(await readFile(path, 'utf8')).toBe(before);
});
