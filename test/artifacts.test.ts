import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { isVendoredScript, linksSiblingMap, mappedSource } from '../src/artifacts.js';
import { selectFiles } from '../src/collect.js';
import { parseScc } from '../src/scc.js';

it('only matches exact distribution bytes, even when a license header is shared', () => {
  const sample = Buffer.from('/* MIT */\nconst widget = 1;\n');
  const digests = new Set([createHash('sha256').update(sample).digest('hex')]);
  expect(isVendoredScript(sample, digests)).toBe(true);
  expect(isVendoredScript(Buffer.from('/* MIT */\nconst widget = 2;\n'), digests)).toBe(false);
  expect(isVendoredScript(sample)).toBe(false);
});

const css = 'nested/theme.css';
const map = { version: 3, file: 'theme.css', sources: ['theme.scss'], mappings: 'AAAA' };

it.each(['scss', 'sass', 'less'])(
  'accepts a single matching .%s source in the same directory',
  (ext) => {
    const metadata = Buffer.from(JSON.stringify({ ...map, sources: [`theme.${ext}`] }));
    expect(mappedSource(css, metadata)).toBe(`nested/theme.${ext}`);
  },
);

it('rejects ambiguous, malformed or external source maps', () => {
  for (const change of [
    { version: 2 },
    { file: 'other.css' },
    { file: '../theme.css' },
    { sources: [] },
    { sources: ['theme.scss', 'other.scss'] },
    { sources: ['theme.css'] },
    { sources: ['other.scss'] },
    { sources: ['../theme.scss'] },
    { sources: ['https://example.invalid/file.scss'] },
    { sourceRoot: '../' },
    { mappings: '' },
    { mappings: 123 },
  ]) {
    expect(mappedSource(css, Buffer.from(JSON.stringify({ ...map, ...change })))).toBeUndefined();
  }
  expect(mappedSource(css, Buffer.from('{'))).toBeUndefined();
});

it('only trusts a trailing reference to the exact sibling map', () => {
  const comment = '/*# sourceMappingURL=theme.css.map */';
  expect(linksSiblingMap(css, Buffer.from(`${comment}\r\n`))).toBe(true);
  for (const other of [
    '',
    `${comment}\nbody {}`,
    '/*# sourceMappingURL=../theme.css.map */',
    '/*# sourceMappingURL=https://example.invalid/theme.css.map */',
    '/*# sourceMappingURL=data:application/json,{} */',
  ])
    expect(linksSiblingMap(css, Buffer.from(other))).toBe(false);
});

it('bounds metadata reads and never selects orphan maps or linked maps', () => {
  const entry = (path: string, size: number, mode = '100644') =>
    `${mode} blob ${'a'.repeat(40)} ${size}\t${path}\0`;
  const rows = [
    entry('orphan.css.map', 1),
    entry('link.css', 15),
    entry('link.css.map', 10, '120000'),
    entry('huge.css', 15),
    entry('huge.css.map', 1024 * 1024 + 1),
  ];
  for (let i = 0; i < 9; i++) rows.push(entry(`${i}.css.map`, 1024 * 1024), entry(`${i}.css`, 20));
  const maps = selectFiles(Buffer.from(rows.join(''))).filter((f) => f.path.endsWith('.map'));
  expect(maps.map((m) => m.path)).toEqual(Array.from({ length: 8 }, (_, i) => `${i}.css.map`));
});

const file = { Location: 'nested\\theme.css', Lines: 3, Code: 1, Comment: 1, Blank: 1 };
const output = { Name: 'CSS', Count: 1, ...file, Files: [file] };
const input = { ...output, Name: 'Sass', Files: [{ ...file, Location: './nested/theme.scss' }] };
const links = new Map([[css, 'nested/theme.scss']]);

it('can drop an entire CSS category across Windows and POSIX path styles', () => {
  expect(parseScc(JSON.stringify([output, input]), links)).toEqual([
    { name: 'Sass', files: 1, code: 1, comments: 1, blanks: 1 },
  ]);
});

it('rejects incomplete or inconsistent by-file reports before changing the totals', () => {
  expect(() => parseScc(JSON.stringify([{ ...output, Files: [] }]), links)).toThrow('Incomplete');
  expect(() => parseScc(JSON.stringify([{ ...input, Code: 2, Lines: 4 }]), links)).toThrow(
    'Inconsistent',
  );
});
