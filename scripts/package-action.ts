import assert from 'node:assert/strict';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { destination } from '../src/output.ts';

// Stage only the Action's runtime in a local directory. Don't copy a checkout or an npm package.
const folder = 'build/action';
const files = new Map<string, string>([
  ['package.json', '{"private":true,"type":"module","engines":{"node":">=24"}}\n'],
]);
async function include(name: string, source = name) {
  const file = await destination(process.cwd(), source);
  const content = readFileSync(file.path, 'utf8');
  assert.ok(content.trim(), `Empty release file: ${name}`);
  files.set(name, content);
}
await include('action.yml');
await include('LICENSE');
await include('README.md', 'docs/marketplace.md');
const metadata = files.get('action.yml') ?? '';
assert.match(metadata, /^name: Code Statistics Analyzer$/m);
assert.match(metadata, /^runs:\n {2}using: node24\n {2}main: dist\/main.js$/m);
assert.match(metadata, /^branding:\n {2}icon: bar-chart-2\n {2}color: green$/m);

// TypeScript emits static relative imports. Follow these from the single entry point.
const pending = new Set(['dist/main.js']);
for (const name of pending) {
  await include(name);
  for (const line of (files.get(name) ?? '').split('\n')) {
    if (!line.startsWith('import ')) continue;
    const specifier = /^import .+ from ['"](.+)['"];$/.exec(line)?.[1];
    assert.ok(specifier, `Review new import syntax in ${name}`);
    if (specifier.startsWith('node:')) continue;
    assert.match(specifier, /^\.\/[a-z-]+\.js$/);
    pending.add(`dist/${specifier.slice(2)}`);
  }
}
for (const dir of ['build', folder, `${folder}/dist`]) {
  mkdirSync(dir, { recursive: true });
  assert.ok(lstatSync(dir).isDirectory(), 'Expected a regular build directory.');
}
// Refuse to ship leftovers and preflight every target before updating the tree.
for (const prefix of ['', 'dist/']) {
  for (const entry of readdirSync(`${folder}/${prefix}`)) {
    const path = prefix + entry;
    assert.ok(path === 'dist' || files.has(path), 'Unexpected file in build/action.');
  }
}
for (const path of files.keys()) await destination(process.cwd(), `${folder}/${path}`);
for (const [name, content] of files) writeFileSync(`${folder}/${name}`, content);
console.log(`Prepared ${files.size} Action files in ${folder}. No release was created.`);
