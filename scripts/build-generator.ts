import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'rolldown';
import { workflowSettings } from '../generator/workflow.ts';
import { destination } from '../src/output.ts';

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

const folder = pages ? 'build/pages' : 'build';
const entry = pages ? 'index.html' : 'profile-card-generator.html';
const files = new Map<string, string | Buffer>([[entry, html]]);
directory('build');
if (pages) {
  const image = await destination(process.cwd(), 'assets/social/generator.png');
  files.set('social-preview.png', readFileSync(image.path));
  files.set('.nojekyll', '');
  // A future deploy must never include reports, local previews or stray files.
  directory(folder);
  if (readdirSync(folder).some((name) => !files.has(name)))
    throw new Error('Move unrelated files out of build/pages before rebuilding.');
}
// Reject links and non-regular files before overwriting any part of the build.
for (const name of files.keys()) await destination(process.cwd(), `${folder}/${name}`);
for (const [name, contents] of files) writeFileSync(resolve(folder, name), contents);
console.log(`Open ${pathToFileURL(resolve(folder, entry)).href} in your browser.`);
