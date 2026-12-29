import { measured } from '../scripts/sample.ts';
import { renderCardDetails } from '../src/render.ts';
import { palette, parseTemplate, parseTheme, themeNames } from '../src/styles.ts';
import type { Statistics } from '../src/types.js';
import { designLink, readDesign } from './design.ts';
import { isTurkish, setLanguage, t } from './i18n.ts';
import { renderOverview } from './overview.ts';
import { type PublicPreview, publicPreview } from './public-preview.ts';
import { maxReportBytes, parseReport } from './report.ts';
import {
  embed,
  type Frequency,
  nextRun,
  profileLogin,
  profileSetup,
  type Settings,
  workflowSettings,
} from './workflow.ts';

declare const __PROFILE_WORKFLOW__: string;
declare const __PRIVATE_WORKFLOW__: string;

setLanguage('en');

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
const account = input('account');
const online =
  document.body.dataset.mode !== 'offline' && ['http:', 'https:'].includes(location.protocol);
const localScan =
  document.body.dataset.mode === 'local' &&
  location.origin === 'http://127.0.0.1:4173' &&
  /^\/Code-Statistics-Analyzer\/(?:index\.html)?$/.test(location.pathname);
const frequency = element<HTMLSelectElement>('frequency');
const privateMode = input('private-mode');
const profile = document.createElement('a');
profile.target = '_blank';
profile.rel = 'noopener noreferrer';
const command = element('scan-command');
const shareDesign = element('share-design');
type View =
  | { kind: 'sample' | 'import'; stats: Statistics }
  | { kind: 'scan'; stats: Statistics; login: string }
  | { kind: 'quick'; summary: PublicPreview; login: string };
const sample: View = { kind: 'sample', stats: measured };
let view: View = sample;
let request: AbortController | undefined;
let scanning = false;
let lookupError = '';
let importVersion = 0;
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
  label.append(blocks, document.createTextNode(''));
  choice.append(radio, label);
  element('themes').append(choice);
}

function updateSchedule() {
  const next = nextRun(frequency.value as Frequency, new Date());
  const time = element<HTMLTimeElement>('next-run');
  time.dateTime = next.toISOString();
  time.textContent = `${new Intl.DateTimeFormat(t('en-GB', 'tr-TR'), {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(next)} UTC`;
}

function syncControls() {
  const quick = view.kind === 'quick';
  const isSample = view.kind === 'sample';
  const optional = privateMode.checked;
  element('sample').hidden = isSample;
  element('use-stats').hidden = !isSample;
  element('metrics-note').hidden = !quick;
  element('steps-public').hidden = optional;
  element('steps-private').hidden = !optional;
  element('private-guide').hidden = !optional;
  growth.disabled = optional || (view.kind !== 'quick' && !view.stats.growth);
  const reason = element('no-growth');
  reason.hidden = !growth.disabled;
  reason.textContent = optional
    ? t(
        'Private mode publishes the SVG only. Growth history is off.',
        'Özel depo modunda yalnızca SVG yayımlanır. Büyüme geçmişi kapalıdır.',
      )
    : t(
        'Import a scan with history to show growth.',
        'Büyümeyi göstermek için geçmiş içeren bir rapor yükleyin.',
      );
  if (!form.querySelector('input[name=metrics]:checked:enabled')) input('lines').checked = true;
  if (view.kind === 'quick') {
    dataLabel.textContent =
      view.summary.kind === 'profile'
        ? t('GitHub profile', 'GitHub profili')
        : t('Published card', 'Yayımlanan kart');
  } else if (view.kind === 'scan') dataLabel.textContent = t('Public scan', 'Açık depo taraması');
  else
    dataLabel.textContent = isSample
      ? t('Sample data', 'Örnek veriler')
      : t('Imported data', 'İçe aktarılan veriler');
  updateSchedule();
}

function render() {
  syncControls();
  const data = new FormData(form);
  const settings: Settings = {
    theme: parseTheme(String(data.get('theme'))),
    template: parseTemplate(String(data.get('template'))),
    title: input('title').value.trim() || input('title').defaultValue,
    width: input('width').valueAsNumber,
    metrics: data.getAll('metrics').map(String),
    attribution: input('credit').checked,
  };
  const snippets = embed(!!settings.attribution);
  element('snippet').textContent = snippets.markdown;
  element('markers').textContent = privateMode.checked ? snippets.markdown : snippets.markers;
  const link = online ? designLink(new URL(location.href), settings) : '';
  shareDesign.hidden = !link;
  shareDesign.onclick = () =>
    copy(
      link,
      undefined,
      t(
        'Design link copied. Opens with sample data.',
        'Tasarım bağlantısı kopyalandı. Örnek verilerle açılır.',
      ),
    );
  const { svg, height, description } =
    view.kind === 'quick'
      ? renderOverview(view.summary, view.login, settings, isTurkish())
      : renderCardDetails(view.stats, settings);
  const { width, title } = settings;
  element('px').textContent = `${width} px`;
  input('width').style.setProperty('--progress', `${((width - 360) / 640) * 100}%`);
  element('dimensions').textContent = `${width} × ${height} px`;
  // An image keeps imported text out of the page's DOM. The download uses the very same bytes.
  if (card.src) URL.revokeObjectURL(card.src);
  card.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  card.alt = `${title} · ${dataLabel.textContent} · ${description}`;
  try {
    workflow = workflowSettings(
      privateMode.checked ? __PRIVATE_WORKFLOW__ : __PROFILE_WORKFLOW__,
      settings,
      frequency.value as Frequency,
      privateMode.checked,
    );
    showError();
  } catch (error) {
    workflow = '';
    showError(
      t(
        error instanceof Error ? error.message : 'Invalid workflow settings.',
        error instanceof Error && error.message.includes('expressions')
          ? 'Başlıktan kontrol karakterlerini veya GitHub ifadelerini kaldırın.'
          : 'İş akışı ayarlarını kontrol edin.',
      ),
    );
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
    notify(t('Keep at least one metric visible.', 'En az bir ölçüt görünür kalmalı.'));
  }
  render();
});
form.addEventListener('submit', (event) => event.preventDefault());
element('reset-card').onclick = () => {
  form.reset();
  render();
};

frequency.onchange = privateMode.onchange = () => render();
window.setInterval(updateSchedule, 60_000);

function useData(next: View) {
  importVersion++;
  cancelLookup();
  view = next;
  updateLookup();
  render();
}

element('import').onclick = () => file.click();
element('sample').onclick = () => useData(sample);
file.onchange = async () => {
  const selected = file.files?.[0];
  file.value = '';
  if (!selected) return;
  cancelLookup();
  updateLookup();
  const version = ++importVersion;
  try {
    if (selected.size > maxReportBytes) throw new Error('Choose a JSON report up to 2 MiB.');
    const text = await selected.text();
    if (version === importVersion) useData({ kind: 'import', stats: parseReport(text) });
  } catch (error) {
    if (version !== importVersion) return;
    const message = error instanceof Error ? error.message : 'Cannot open this report.';
    const trError = message.includes('Private')
      ? 'Özel depo içeren raporlar açılamaz.'
      : message.includes('2 MiB')
        ? 'Rapor en fazla 2 MiB olabilir.'
        : 'Eksiksiz bir JSON raporu seçin.';
    showError(
      t(
        `${message} The preview still uses ${dataLabel.textContent?.toLowerCase()}.`,
        `${trError} Önizleme değişmedi.`,
      ),
    );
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

// Only the two explicit preview actions initiate requests.
function cancelLookup() {
  request?.abort();
  request = undefined;
  lookupError = '';
}

function updateLookup() {
  const { invalid, url } = profileSetup(account.value);
  const busy = !!request;
  element('lookup').hidden = !online;
  element('scan-public').hidden = !localScan;
  element('dialog-preview').hidden = !online;
  element('cancel-lookup').hidden = !busy;
  element('start-setup').hidden = busy || !!lookupError || !url;
  for (const id of ['preview-profile', 'scan-public', 'dialog-preview']) {
    element<HTMLButtonElement>(id).disabled = !url || busy;
  }
  account.setAttribute('aria-invalid', String(invalid));
  const status = element('lookup-status');
  status.classList.toggle('problem', invalid || !!lookupError);
  let message = '';
  if (invalid) message = element('login-error').textContent ?? '';
  else if (busy)
    message = scanning
      ? t(
          'Scanning public repositories locally. This may take several minutes.',
          'Açık depolar yerelde taranıyor. Bu işlem birkaç dakika sürebilir.',
        )
      : t('Loading public profile…', 'Herkese açık profil yükleniyor…');
  else if (lookupError) {
    const reason =
      lookupError === 'missing'
        ? t('GitHub user not found.', 'GitHub kullanıcısı bulunamadı.')
        : lookupError === 'rate'
          ? t(
              'Too many requests or a scan is running. Try again later.',
              'İstek sınırına ulaşıldı veya tarama sürüyor. Daha sonra tekrar deneyin.',
            )
          : t(
              'Could not load complete results. Try again or import a JSON report.',
              'Sonuçlar alınamadı. Tekrar deneyin veya bir JSON raporu yükleyin.',
            );
    message =
      reason +
      ' ' +
      (view.kind === 'sample'
        ? t('Showing sample data.', 'Örnek veriler gösteriliyor.')
        : t('Preview unchanged.', 'Önizleme değişmedi.'));
  } else if (view.kind === 'quick') {
    message =
      `@${view.login} · ` +
      (view.summary.kind === 'published'
        ? t(
            'Totals from the public profile card. They may include private activity and are not a fresh scan.',
            'Herkese açık karttaki son toplamlar gösteriliyor. Özel katkılar dahil olabilir. Yeni tarama yapılmadı.',
          )
        : t(
            'Public GitHub profile. No usable published code count. Run a scan or set up GitHub Actions for source lines.',
            'Herkese açık GitHub profili. Yayımlanmış kod sayısı alınamadı. Satır sayısı için tarama yapın veya GitHub Actions kurun.',
          ));
  } else if (view.kind === 'scan')
    message =
      `@${view.login} · ` +
      t(
        'Measured locally from eligible public repositories with scc.',
        'Uygun açık depolar scc ile yerelde ölçüldü.',
      );
  else if (url)
    message = t(
      'You can set up a card without fetching a preview.',
      'Önizlemeyi beklemeden kartınızı kurabilirsiniz.',
    );
  status.textContent = message;
}

async function loadProfile(scan: boolean) {
  const login = profileLogin(account.value);
  if (!online || !login || request || (scan && !localScan)) return;
  importVersion++;
  scanning = scan;
  lookupError = '';
  const controller = new AbortController();
  request = controller;
  updateLookup();
  try {
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(scan ? 310_000 : 20_000),
    ]);
    let next: View;
    if (scan) {
      const response = await fetch('/Code-Statistics-Analyzer/scan', {
        method: 'POST',
        headers: { 'X-CSA-Login': login },
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal,
      });
      if (!response.ok)
        throw new Error(
          response.status === 404 ? 'missing' : response.status === 429 ? 'rate' : 'unavailable',
        );
      next = { kind: 'scan', login, stats: parseReport(await response.text()) };
    } else {
      next = { kind: 'quick', login, summary: await publicPreview(login, signal) };
    }
    if (request === controller) useData(next);
  } catch (error) {
    if (request !== controller) return;
    request = undefined;
    lookupError = error instanceof Error ? error.message : 'unavailable';
    updateLookup();
  }
}

element('lookup').onsubmit = (event) => {
  event.preventDefault();
  void loadProfile(false);
};
element('scan-public').onclick = () => void loadProfile(true);
element('dialog-preview').onclick = () => {
  instructions.close();
  element('lookup').scrollIntoView({ block: 'center' });
  void loadProfile(false);
};
element('cancel-lookup').onclick = () => {
  cancelLookup();
  updateLookup();
};

function setupInstructions() {
  element('command-feedback').textContent = '';
  const setup = profileSetup(username.value);
  const { invalid, repository, url } = setup;
  const valid = !!url;
  username.setAttribute('aria-invalid', String(invalid));
  element('login-error').hidden = !invalid;
  const repo = element<HTMLAnchorElement>('setup-repo');
  const secrets = element<HTMLAnchorElement>('setup-secrets');
  element('workflow-account').hidden = secrets.hidden = !valid;
  repo.textContent = repository;
  if (valid) {
    profile.textContent = repository;
    profile.href = repo.href = url;
    secrets.href = `${url}/settings/secrets/actions`;
  } else {
    repo.removeAttribute('href');
    secrets.removeAttribute('href');
  }
  element('repo-label').replaceChildren(
    valid ? profile : t('your profile repository', 'profil deponuz'),
  );
  element('replace-login').hidden = valid;
  command.textContent = setup.command;
  element('history-file').textContent = setup.history;
  element('report-file').textContent = setup.report;
  element<HTMLButtonElement>('copy-command').disabled = !valid;
}

for (const field of [account, username]) {
  field.oninput = () => {
    cancelLookup();
    const other = field === account ? username : account;
    other.value = field.value;
    if ('login' in view && profileLogin(field.value).toLowerCase() !== view.login.toLowerCase())
      useData(sample);
    setupInstructions();
    updateLookup();
  };
}
element('guide').onclick = element('use-stats').onclick = () => instructions.showModal();
element('choose-report').onclick = () => {
  instructions.close();
  file.click();
};
element('start-setup').onclick = element('show-actions').onclick = () => {
  if (instructions.open) instructions.close();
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

async function copy(
  text: string,
  feedback?: HTMLElement,
  message = t('Copied to clipboard', 'Panoya kopyalandı'),
) {
  try {
    await navigator.clipboard.writeText(text);
    if (feedback) feedback.textContent = t('Command copied', 'Komut kopyalandı');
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
function download(url: string, filename: string, section: 'exports' | 'actions') {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  const support = element('support');
  element(section).append(support);
  support.hidden = false;
}

element('download-svg').onclick = () => {
  download(card.src, 'code-stats.svg', 'exports');
  if (view.kind === 'sample')
    notify(
      t(
        'This SVG uses sample data. Import a report for your own stats.',
        'Bu SVG örnek veriler içeriyor. Kendi verileriniz için bir rapor yükleyin.',
      ),
    );
};
element('save-yaml').onclick = () => {
  const url = URL.createObjectURL(new Blob([workflow], { type: 'text/yaml' }));
  download(url, 'code-statistics.yml', 'actions');
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
};
function loadDesign() {
  const design = readDesign(location.hash);
  if (!design) return;
  // Same-tab links must use the same workflow defaults as a fresh page.
  // In particular, private mode would silently disable a shared growth metric.
  privateMode.checked = false;
  frequency.value = 'weekly';
  for (const field of form.querySelectorAll<HTMLInputElement>('input[name]')) {
    if (field.name === 'theme' || field.name === 'template')
      field.checked = field.value === design[field.name];
    if (field.name === 'metrics') field.checked = design.metrics.includes(field.value);
  }
  input('title').value = input('title').defaultValue;
  input('width').value = String(design.width);
  input('credit').checked = design.attribution;
  useData(sample);
}
window.addEventListener('hashchange', loadDesign);

function applyLanguage(language: 'en' | 'tr') {
  setLanguage(language);
  const title = input('title');
  const defaultTitle = title.value === title.defaultValue;
  title.defaultValue = title.placeholder = t('Code statistics', 'Kod istatistikleri');
  if (defaultTitle) title.value = title.defaultValue;
  const names = {
    light: 'Açık',
    dark: 'Koyu',
    ocean: 'Okyanus',
    dusk: 'Akşam',
    sand: 'Kum',
    forest: 'Orman',
  };
  for (const name of themeNames) {
    const text = form.querySelector(`input[value="${name}"] + span`)?.lastChild;
    if (text) text.textContent = t(name.charAt(0).toUpperCase() + name.slice(1), names[name]);
  }
  if (!online)
    element('login-info').textContent = t(
      'Offline mode personalizes the links and command locally.',
      'Çevrimdışı modda bağlantılar ve komut yerelde hazırlanır.',
    );
  element('lookup-info').textContent = localScan
    ? t(
        'Preview on GitHub or count public code locally. No token needed.',
        'Profili önizleyin veya herkese açık depoları yerelde tarayın. Token gerekmez.',
      )
    : t(
        'Preview public numbers from GitHub. No token needed.',
        'GitHub’daki herkese açık verileri görüntüleyin. Token gerekmez.',
      );
  setupInstructions();
  updateLookup();
  render();
}

for (const lang of ['en', 'tr'] as const) {
  element(lang).onclick = () => {
    applyLanguage(lang);
    try {
      localStorage.setItem('csa-language', lang);
    } catch {
      /* Optional preference. */
    }
  };
}
let initialLanguage: 'en' | 'tr' = 'en';
try {
  if (localStorage.getItem('csa-language') === 'tr') initialLanguage = 'tr';
} catch {
  /* Offline files may have no storage access. */
}
applyLanguage(initialLanguage);
loadDesign();
