import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'rolldown';
import { workflowSettings } from '../generator/workflow.ts';

const workflow = readFileSync('examples/profile-workflow.yml', 'utf8');
// Fail the build if the example no longer has the expected settings block.
workflowSettings(workflow, {
  theme: 'dark',
  template: 'classic',
  title: 'Code statistics',
  width: 560,
  metrics: ['code'],
});
const { output } = await build({
  input: 'generator/app.ts',
  platform: 'browser',
  transform: { define: { __PROFILE_WORKFLOW__: JSON.stringify(workflow) } },
  write: false,
  output: { format: 'iife', minify: true },
});
const [chunk] = output;
if (output.length !== 1 || chunk?.type !== 'chunk' || chunk.imports.length)
  throw new Error('Expected one self-contained browser script.');

// A single local file works under file:// without a web server or external assets.
const js = chunk.code.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n');
const digest = createHash('sha256').update(js).digest('base64');
const css = readFileSync('generator/style.css', 'utf8');
const html = readFileSync('generator/index.html', 'utf8')
  .replace('SCRIPT_HASH', digest)
  .replace('<!-- styles -->', () => `<style>${css}</style>`)
  .replace('<!-- app -->', () => `<script>${js}</script>`);
if (!html.includes(`<script>${js}</script>`) || !html.includes(css) || !html.includes(digest))
  throw new Error('Missing generator page assets.');
mkdirSync('build', { recursive: true });
const file = resolve('build/profile-card-generator.html');
writeFileSync(file, html);
console.log(`Open ${pathToFileURL(file).href} in your browser.`);
