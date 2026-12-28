import { measured } from '../scripts/sample.ts';
import { renderCard } from '../src/render.ts';
import { palette, parseTemplate, parseTheme, themeNames } from '../src/styles.ts';
import type { Statistics } from '../src/types.js';
import { designLink, readDesign } from './design.ts';
import { maxReportBytes, parseReport } from './report.ts';
import { embed, type Settings, workflowSettings } from './workflow.ts';

declare const __PROFILE_WORKFLOW__: string;

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing generator control: ${id}`);
  return node as T;
}

const form = element<HTMLFormElement>('editor');
const input = (id: string) => element<HTMLInputElement>(id);
const card = element<HTMLImageElement>('card');
const growth = input('growth');
const file = input('file');
const dataLabel = element('data-label');
const instructions = element<HTMLDialogElement>('instructions');
const username = input('username');
const profile = element<HTMLAnchorElement>('repo-link');
const command = element('scan-command');
const shareDesign = element('share-design');
let stats = measured;
let workflow = '';
let toastTimer: number;

function notify(text: string) {
  element('toast').textContent = text;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    element('toast').textContent = '';
  }, 2800);
}

function showError(message = '') {
  const error = element('error');
  error.textContent = message;
  error.hidden = !message;
}

for (const name of themeNames) {
  const { background, accent, colors } = palette({ theme: name });
  const choice = document.createElement('label');
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'theme';
  radio.value = name;
  radio.defaultChecked = name === 'ocean';
  const label = document.createElement('span');
  const blocks = document.createElement('b');
  blocks.className = 'swatches';
  for (const color of [background, accent, ...colors.slice(0, 2)]) {
    const swatch = document.createElement('i');
    swatch.style.backgroundColor = color;
    blocks.append(swatch);
  }
  label.append(blocks, name.charAt(0).toUpperCase() + name.slice(1));
  choice.append(radio, label);
  element('themes').append(choice);
}

function render() {
  const data = new FormData(form);
  const settings: Settings = {
    theme: parseTheme(String(data.get('theme'))),
    template: parseTemplate(String(data.get('template'))),
    title: input('title').value.trim() || 'Code statistics',
    width: input('width').valueAsNumber,
    metrics: data.getAll('metrics').map(String),
    attribution: input('credit').checked,
  };
  const snippets = embed(!!settings.attribution);
  element('snippet').textContent = snippets.markdown;
  element('markers').textContent = snippets.markers;
  const link = designLink(new URL(location.href), settings);
  shareDesign.hidden = !link;
  shareDesign.onclick = () => copy(link, undefined, 'Design link copied. Opens with sample data.');
  const svg = renderCard(stats, settings);
  const { width, title } = settings;
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const height = doc.documentElement.getAttribute('height');
  element('px').textContent = `${width} px`;
  input('width').style.setProperty('--progress', `${((width - 360) / 640) * 100}%`);
  element('dimensions').textContent = `${width} × ${height} px`;
  // An image keeps imported text out of the page's DOM. The download uses the very same bytes.
  if (card.src) URL.revokeObjectURL(card.src);
  card.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  card.alt = `${title} · ${dataLabel.textContent} · ${doc.querySelector('desc')?.textContent ?? ''}`;
  try {
    workflow = workflowSettings(__PROFILE_WORKFLOW__, settings);
    showError();
  } catch (error) {
    workflow = '';
    showError(error instanceof Error ? error.message : 'Invalid workflow settings.');
  }
  for (const id of ['copy-yaml', 'save-yaml']) element<HTMLButtonElement>(id).disabled = !workflow;
}

form.addEventListener('input', (event) => {
  if (
    event.target instanceof HTMLInputElement &&
    event.target.name === 'metrics' &&
    !form.querySelector('input[name=metrics]:checked:enabled')
  ) {
    event.target.checked = true;
    notify('Keep at least one metric visible.');
  }
  render();
});
form.addEventListener('submit', (event) => event.preventDefault());
element('reset-card').onclick = () => {
  form.reset();
  render();
};

function useData(report: Statistics) {
  stats = report;
  const sample = stats === measured;
  dataLabel.textContent = sample ? 'Sample data' : 'Imported data';
  element('sample').hidden = sample;
  element('use-stats').hidden = !sample;
  growth.disabled = !stats.growth;
  element('no-growth').hidden = !growth.disabled;
  if (!form.querySelector('input[name=metrics]:checked:enabled')) {
    input('lines').checked = true;
  }
  render();
}

element('import').onclick = () => file.click();
element('sample').onclick = () => useData(measured);
file.onchange = async () => {
  const selected = file.files?.[0];
  file.value = '';
  if (!selected) return;
  try {
    if (selected.size > maxReportBytes) throw new Error('Choose a JSON report up to 2 MiB.');
    useData(parseReport(await selected.text()));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Cannot open this report.';
    showError(`${message} The preview still uses ${dataLabel.textContent?.toLowerCase()}.`);
  }
};

function toggle(first: string, second: string, change: (secondSelected: boolean) => void) {
  for (const id of [first, second]) {
    element(id).onclick = () => {
      element(first).setAttribute('aria-pressed', String(id === first));
      element(second).setAttribute('aria-pressed', String(id === second));
      change(id === second);
    };
  }
}

toggle('day', 'night', (dark) => document.body.classList.toggle('dark', dark));
toggle('md', 'yaml', (actions) => {
  element('markdown').hidden = actions;
  element('actions').hidden = !actions;
});

// Personalize setup instructions locally. Neither the template nor the card needs a login.
function setupInstructions() {
  element('command-feedback').textContent = '';
  const raw = username.value.trim();
  const login = raw.replace(/^@/, '');
  const valid = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login);
  const invalid = !!raw && !valid;
  username.setAttribute('aria-invalid', String(invalid));
  element('login-error').hidden = !invalid;
  element('repo-label').hidden = valid;
  profile.hidden = !valid;
  profile.removeAttribute('href');
  profile.textContent = '';
  if (valid) {
    profile.textContent = `${login}/${login}`;
    profile.href = `https://github.com/${login}/${login}`;
  }
  element('replace-login').hidden = valid;
  command.textContent = `node dist/cli.js github --username ${valid ? login : 'YOUR_LOGIN'} --format json --history history.json --output report.json`;
  element<HTMLButtonElement>('copy-command').disabled = !valid;
}

username.oninput = setupInstructions;
setupInstructions();
element('guide').onclick = element('use-stats').onclick = () => instructions.showModal();
element('choose-report').onclick = () => {
  instructions.close();
  file.click();
};
element('show-actions').onclick = () => {
  instructions.close();
  const yaml = element('yaml');
  yaml.click();
  yaml.focus({ preventScroll: true });
  yaml.scrollIntoView({ block: 'center' });
};
element('expand-card').onclick = () => {
  const image = element<HTMLImageElement>('large-card');
  image.src = card.src;
  image.alt = card.alt;
  element<HTMLDialogElement>('large').showModal();
};

async function copy(text: string, feedback?: HTMLElement, message = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
    if (feedback) feedback.textContent = 'Command copied';
    else notify(message);
  } catch {
    const dialog = element<HTMLDialogElement>('manual');
    const field = element<HTMLTextAreaElement>('copy-text');
    field.value = text;
    dialog.showModal();
    field.select();
  }
}

element('copy-md').onclick = () => copy(element('snippet').textContent ?? '');
element('copy-markers').onclick = () => copy(element('markers').textContent ?? '');
element('copy-yaml').onclick = () => copy(workflow);
element('copy-command').onclick = () =>
  copy(command.textContent ?? '', element('command-feedback'));
function download(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
}

element('download-svg').onclick = () => {
  download(card.src, 'code-stats.svg');
  if (stats === measured) notify('This SVG uses sample data. Import a report for your own stats.');
};
element('save-yaml').onclick = () => {
  const url = URL.createObjectURL(new Blob([workflow], { type: 'text/yaml' }));
  download(url, 'code-statistics.yml');
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
};
function loadDesign() {
  const design = readDesign(location.hash);
  if (!design) return;
  for (const field of form.querySelectorAll<HTMLInputElement>('input[name]')) {
    if (field.name === 'theme' || field.name === 'template')
      field.checked = field.value === design[field.name];
    if (field.name === 'metrics') field.checked = design.metrics.includes(field.value);
  }
  input('title').value = input('title').defaultValue;
  input('width').value = String(design.width);
  input('credit').checked = design.attribution;
  useData(measured);
}
window.addEventListener('hashchange', loadDesign);
render();
loadDesign();
