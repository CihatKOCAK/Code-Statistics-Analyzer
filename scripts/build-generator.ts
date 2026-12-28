import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'rolldown';
import { workflowSettings } from '../generator/workflow.ts';

const pages = process.argv.includes('--pages');
const workflow = readFileSync('examples/profile-workflow.yml', 'utf8');
const privateWorkflow = readFileSync('examples/accessible-profile-workflow.yml', 'utf8');
// Fail the build if the example no longer has the expected settings block.
for (const privateMode of [false, true]) {
  workflowSettings(
    privateMode ? privateWorkflow : workflow,
    {
      theme: 'dark',
      template: 'classic',
      title: 'Code statistics',
      width: 560,
      metrics: ['code'],
    },
    'weekly',
    privateMode,
  );
}
const { output } = await build({
  input: 'generator/app.ts',
  platform: 'browser',
  transform: {
    define: {
      __PROFILE_WORKFLOW__: JSON.stringify(workflow),
      __PRIVATE_WORKFLOW__: JSON.stringify(privateWorkflow),
    },
  },
  write: false,
  output: { format: 'iife', minify: true },
});
const [chunk] = output;
if (output.length !== 1 || chunk?.type !== 'chunk' || chunk.imports.length)
  throw new Error('Expected one self-contained browser script.');

// One self-contained file works under file:// and under any GitHub Pages project path.
const js = chunk.code.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n');
const digest = createHash('sha256').update(js).digest('base64');
const css = readFileSync('generator/style.css', 'utf8');
const html = readFileSync('generator/index.html', 'utf8')
  .replace('SCRIPT_HASH', digest)
  .replace('GENERATOR_MODE', pages ? 'web' : 'offline')
  .replace('CONNECT_POLICY', pages ? 'https://api.github.com' : "'none'")
  .replace('<!-- styles -->', () => `<style>${css}</style>`)
  .replace('<!-- app -->', () => `<script>${js}</script>`);
if (!html.includes(`<script>${js}</script>`) || !html.includes(css) || !html.includes(digest))
  throw new Error('Missing generator page assets.');

function directory(path: string) {
  mkdirSync(path, { recursive: true });
  if (!lstatSync(path).isDirectory()) throw new Error(`Expected a real directory at ${path}.`);
}

function write(file: string, contents: string) {
  const existing = lstatSync(file, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink !== 1))
    throw new Error(`Refusing to overwrite a linked or non-regular file at ${file}.`);
  writeFileSync(file, contents);
}

directory('build');
if (pages) {
  // A future deploy must never include reports, local previews or stray files.
  directory('build/pages');
  if (readdirSync('build/pages').some((name) => name !== 'index.html' && name !== '.nojekyll'))
    throw new Error('Move unrelated files out of build/pages before rebuilding.');
  write('build/pages/.nojekyll', '');
}
const file = resolve(pages ? 'build/pages/index.html' : 'build/profile-card-generator.html');
write(file, html);
console.log(`Open ${pathToFileURL(file).href} in your browser.`);
