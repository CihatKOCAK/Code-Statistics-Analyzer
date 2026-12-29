import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { localPreviewHtml, server } from '../scripts/preview-pages.ts';
import { renderCard } from '../src/render.ts';

// Each worker tests a fresh build served on its own loopback port. Do not
// depend on (or change) an existing developer preview at port 4173.
let site: string;
const unexpected: string[] = [];
const counts = { code: 127, comments: 2, blanks: 1, files: 1 };
const report = {
  ...counts,
  complete: true,
  analyzed: 1,
  excluded: 0,
  failed: 0,
  failures: [],
  repositories: [{ name: 'sample-owner/fixture-repo', code: counts.code }],
  languages: [{ name: 'TypeScript', ...counts }],
};

test.beforeAll(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing preview port.');
  site = `http://127.0.0.1:${address.port}/Code-Statistics-Analyzer/`;
});

test.afterAll(async () => {
  await server[Symbol.asyncDispose]();
});

test.beforeEach(async ({ context, page }) => {
  unexpected.length = 0;
  page.on('pageerror', (error) => unexpected.push(error.message));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'blob:' || url.protocol === 'data:' || url.origin === new URL(site).origin)
      return route.continue();
    unexpected.push(`External request to ${url.origin}`);
    return route.abort();
  });
  await page.goto(site);
  await expect(page.locator('#card')).toHaveAttribute('alt', /Sample data/);
  await expect(page.locator('#card')).toHaveJSProperty('complete', true);
  await expect(page.locator('#card')).toHaveJSProperty('naturalWidth', 880);
  await expectNoOverflow(page);
});

test.afterEach(() => {
  expect(unexpected).toEqual([]);
});

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

async function importReport(page: Page, data: object) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON' }).click();
  await (await chooser).setFiles({
    name: 'synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
}

async function download(page: Page, button: string, filename: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe(filename);
  return readFile(await file.path(), 'utf8');
}

test('offers a localized project link after either download without changing the card', async ({
  page,
}) => {
  const repo = 'https://github.com/CihatKOCAK/Code-Statistics-Analyzer';
  const header = page.getByRole('navigation').getByRole('link', { name: 'Star on GitHub' });
  await expect(header).toBeVisible();
  await expect(header).toHaveAttribute('href', repo);
  await expect(header).toHaveAttribute('rel', 'noopener noreferrer');
  const support = page.locator('#support');
  await expect(support).toBeHidden();
  const markdown = await page.locator('#snippet').textContent();
  const svg = await download(page, 'Download SVG', 'code-stats.svg');
  expect(svg).not.toContain(repo);
  await expect(page.locator('#toast')).toContainText('sample data');
  await expect(page.locator('#exports #support')).toBeVisible();
  await expect(support.getByRole('link', { name: 'Star on GitHub' })).toHaveAttribute('href', repo);
  await page.locator('#tr').click();
  await expect(page.locator('nav a')).toHaveAccessibleName('GitHub’da yıldız ver');
  await expect(support).toContainText('Kartınızı beğendiniz mi?');
  await expectNoOverflow(page);
  await page.locator('#yaml').click();
  await download(page, 'YAML indir', 'code-statistics.yml');
  await expect(page.locator('#actions #support')).toBeVisible();
  await expect(support.getByRole('link', { name: 'GitHub’da yıldız ver' })).toHaveAttribute(
    'href',
    repo,
  );
  await expect(support).toHaveCount(1);
  await expect(page.locator('#credit')).not.toBeChecked();
  expect(await page.locator('#snippet').textContent()).toBe(markdown);
  await expectNoOverflow(page);
});

test('sets up scheduled public updates without a preview request or a second image link', async ({
  page,
}) => {
  const account = page.locator('#account');
  await expect(page.locator('#markdown')).toContainText('For automatic updates');
  await account.fill('invalid--login');
  await expect(page.locator('#start-setup')).toBeHidden();
  await account.fill('sample-owner');
  await page.getByRole('button', { name: 'Set up automatic updates' }).click();
  await expect(page.locator('#markdown')).toBeHidden();
  await expect(page.locator('#setup-repo')).toHaveText('sample-owner/sample-owner');
  await expect(page.locator('#markers')).toHaveText(
    '<!-- CODE-STATS:START -->\n<!-- CODE-STATS:END -->',
  );
  await expect(page.locator('#steps-public')).toContainText('README.md');
  const workflow = await download(page, 'Download YAML', 'code-statistics.yml');
  await expect(page.locator('#actions #support')).toBeVisible();
  expect(workflow).toContain('update-readme: true');
  expect(workflow).not.toContain('secrets.');
  await page.getByRole('button', { name: 'Türkçe' }).click();
  await expect(page.locator('#steps-public')).toContainText('iki işareti');
  await expectNoOverflow(page);
});

test('validates logins and isolates the two accounts in the setup guide', async ({ page }) => {
  await page.getByRole('button', { name: 'Use my stats' }).click();
  const dialog = page.getByRole('dialog', { name: 'Use your own statistics' });
  await expect(dialog).toContainText('With Node.js 26 and Git');
  const login = dialog.getByRole('textbox', { name: /GitHub username/ });
  const copy = dialog.getByRole('button', { name: 'Copy', exact: true });
  await expect(copy).toBeDisabled();
  for (const value of ['@Sample-A', 'sample-b', 'SAMPLE-A']) {
    await login.fill(value);
    const name = value.replace(/^@/, '');
    const slug = name.toLowerCase();
    await expect(dialog.getByRole('link', { name: `${name}/${name}` })).toHaveAttribute(
      'href',
      `https://github.com/${name}/${name}`,
    );
    await expect(dialog.locator('#report-file')).toHaveText(`report-${slug}.json`);
    await expect(dialog.locator('#history-file')).toHaveText(`history-${slug}.json`);
    await expect(dialog.locator('#scan-command')).toContainText(
      `--username ${name} --format json --history history-${slug}.json --output report-${slug}.json`,
    );
    await expect(copy).toBeEnabled();
  }
  await login.fill('invalid--name');
  await expect(login).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.locator('#repo-label a')).toHaveCount(0);
  await expect(copy).toBeDisabled();
  await dialog.getByRole('button', { name: 'Show workflow setup' }).click();
  await expect(page.getByRole('button', { name: 'Download YAML' })).toBeEnabled();
});

test('keeps the previous preview after a private import and exports the visible SVG', async ({
  page,
}) => {
  // Generating preview metadata must not require parsing the SVG into a DOM.
  await page.evaluate(() => {
    DOMParser.prototype.parseFromString = () => {
      throw new Error('Unexpected document parsing during preview');
    };
  });
  await importReport(page, report);
  const card = page.locator('#card');
  await expect(card).toHaveAttribute('alt', /Imported data.*127 lines/);
  await expect(page.getByLabel('Code growth')).toBeDisabled();
  const previous = await card.getAttribute('src');
  await importReport(page, { ...report, includesPrivate: true, code: 999 });
  await expect(page.getByRole('alert')).toContainText('Private reports cannot be imported');
  expect(await card.getAttribute('src')).toBe(previous);
  await page.getByText('Compact', { exact: true }).click();
  await page.getByText('Forest', { exact: true }).click();
  await page.getByLabel('Card title').fill('Example & data');
  const svg = await download(page, 'Download SVG', 'code-stats.svg');
  expect(svg).toContain('data-template="compact"');
  const size = /<svg [^>]*width="(\d+)" height="(\d+)"/.exec(svg);
  expect(size).not.toBeNull();
  await expect(page.locator('#dimensions')).toHaveText(`${size?.[1]} × ${size?.[2]} px`);
  await expect(card).toHaveAttribute('alt', /^Example & data · Imported data/);
  expect(svg).toContain('<title>Example &amp; data</title>');
  expect(svg).toContain('127 lines');
  expect(svg).not.toContain('fixture-repo');
  await page.getByRole('button', { name: 'Use sample' }).click();
  await expect(card).toHaveAttribute('alt', /Sample data/);
  await expect(page.getByLabel('Code growth')).toBeEnabled();
});

test('copies a data-free design through the manual fallback and restores it on reload', async ({
  page,
}) => {
  // Deterministically model the environment where clipboard access was denied.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  );
  await page.goto(`${site}?account=sample-owner`);
  await importReport(page, report);
  await expect(page.locator('#data-label')).toHaveText('Imported data');
  await page.getByText('Forest', { exact: true }).click();
  await page.getByText('Compact', { exact: true }).click();
  await page.getByLabel('Card title').fill('Unshared custom title');
  await page.getByLabel('Source files').uncheck();
  await page.getByLabel('Include project credit').check();
  await page.getByRole('button', { name: 'Copy design link' }).click();
  const dialog = page.getByRole('dialog', { name: 'Copy manually' });
  const url = await dialog.getByRole('textbox').inputValue();
  expect(url).toBe(
    `${site}#theme=forest&template=compact&width=880&metrics=code%2Crepositories%2Clanguages%2Cdistribution&credit=1`,
  );
  await page.goto(url);
  await expect(page.getByLabel('Card title')).toHaveValue('Code statistics');
  await expect(page.getByRole('radio', { name: 'Forest' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Compact' })).toBeChecked();
  await expect(page.getByLabel('Source files')).not.toBeChecked();
  await expect(page.locator('#card')).toHaveAttribute('alt', /Sample data/);
  await expect(page.locator('#snippet')).toContainText(
    'github.com/CihatKOCAK/Code-Statistics-Analyzer',
  );
  await expectNoOverflow(page);
});

test('a shared design exports the same public workflow in an existing tab and on reload', async ({
  page,
}) => {
  await page.locator('#yaml').click();
  await page.locator('#frequency').selectOption('twice');
  await page.locator('#private-mode').check();
  await expect(page.locator('#growth')).toBeDisabled();

  // Unrelated fragments must not change the workflow the user is editing.
  await page.goto(`${site}#help`);
  await expect(page.locator('#private-mode')).toBeChecked();
  await expect(page.locator('#frequency')).toHaveValue('twice');

  await page.goto(`${site}#theme=dark&template=classic&width=480&metrics=growth&credit=0`);
  await expect(page.locator('#width')).toHaveValue('480');
  await expect(page.locator('#private-mode')).not.toBeChecked();
  await expect(page.locator('#private-guide')).toBeHidden();
  await expect(page.locator('#growth')).toBeEnabled();
  await expect(page.locator('#growth')).toBeChecked();
  await expect(page.locator('#lines')).not.toBeChecked();
  await expect(page.locator('#frequency')).toHaveValue('weekly');
  const yaml = await download(page, 'Download YAML', 'code-statistics.yml');
  expect(yaml).toContain('include-private: false');
  expect(yaml).toMatch(/^ +metrics: growth$/m);
  expect(yaml).toContain('history: profile/code-history.json');
  expect(yaml).not.toContain('CSA_PRIVATE_TOKEN');

  await page.reload();
  await page.locator('#yaml').click();
  expect(await download(page, 'Download YAML', 'code-statistics.yml')).toBe(yaml);
});

test('refuses workflow expressions and exports only public settings', async ({ page }) => {
  await importReport(page, report);
  await expect(page.locator('#data-label')).toHaveText('Imported data');
  await page.getByRole('button', { name: 'GitHub Actions' }).click();
  const title = page.getByLabel('Card title');
  await title.fill(`\${{ github.token }}`);
  await expect(page.getByRole('alert')).toContainText('GitHub expressions');
  await expect(page.getByRole('button', { name: 'Download YAML' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Copy workflow' })).toBeDisabled();
  await title.fill('Public example');
  await page.getByText('Forest', { exact: true }).click();
  await page.getByLabel('Include project credit').check();
  const workflow = await download(page, 'Download YAML', 'code-statistics.yml');
  expect(workflow).toMatch(/uses: CihatKOCAK\/Code-Statistics-Analyzer@[a-f0-9]{40}$/m);
  expect(workflow).toContain('include-private: false');
  expect(workflow).toContain('theme: forest');
  expect(workflow).toContain('title: "Public example"');
  expect(workflow).toContain('attribution: true');
  expect(workflow).not.toMatch(/fixture-repo|sample-owner|TypeScript|CSA_PRIVATE_TOKEN/);
  await expect(page.locator('#markers')).toContainText('[Create your own stats card]');
  await expectNoOverflow(page);
});

test('fetches only on request and separates published counts from profile facts', async ({
  page,
}) => {
  const paths: string[] = [];
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    paths.push(path);
    expect(request.method()).toBe('GET');
    expect(request.headers()).not.toHaveProperty('authorization');
    const headers = { 'access-control-allow-origin': '*' };
    if (path === '/users/missing') return route.fulfill({ status: 404, headers });
    if (path === '/users/busy') return route.fulfill({ status: 429, headers });
    if (path.startsWith('/users/'))
      return route.fulfill({
        headers,
        json: {
          login: path.split('/').at(-1),
          type: 'User',
          public_repos: 37,
          followers: 42,
          following: 0,
          public_gists: 1,
        },
      });
    if (path === '/repos/author/author/contents/profile/code-stats.svg') {
      expect(request.headers().accept).toBe('application/vnd.github.raw+json');
      return route.fulfill({ headers, body: renderCard(report, { title: 'Untrusted title' }) });
    }
    return route.fulfill({ status: 404, headers });
  });
  const login = page.locator('#account');
  const card = page.locator('#card');
  const preview = page.locator('#preview-profile');
  await login.fill('bad--name');
  await expect(preview).toBeDisabled();
  await login.fill('@starter');
  await expect(page.locator('#username')).toHaveValue('@starter');
  await expect(page.locator('#scan-public')).toBeHidden();
  expect(paths).toEqual([]);
  await preview.click();
  await expect(card).toHaveAttribute(
    'alt',
    /@starter.*Public repos 37, Followers 42, Following 0, Public gists 1/,
  );
  const profile = await download(page, 'Download SVG', 'code-stats.svg');
  expect(profile).not.toMatch(/lines of (source )?code|128,640/i);
  expect(paths).toEqual([
    '/users/starter',
    '/repos/starter/starter/contents/profile/code-stats.svg',
  ]);
  await login.fill('author');
  await expect(card).toHaveAttribute('alt', /Sample data/);
  await page.locator('#guide').click();
  await page.locator('#dialog-preview').click();
  await expect(card).toHaveAttribute('alt', /@author.*Lines of code 127/);
  await expect(page.locator('#lookup-status')).toContainText('may include private activity');
  await page.getByRole('button', { name: 'Set up automatic updates' }).click();
  await expect(page.locator('#setup-repo')).toHaveAttribute(
    'href',
    'https://github.com/author/author',
  );
  await expect(page.locator('#frequency')).toBeVisible();
  expect(await download(page, 'Download SVG', 'code-stats.svg')).not.toContain('Untrusted title');
  await page.locator('#tr').click();
  await expect(card).toHaveAttribute('alt', /@author.*Kod satırı 127/);
  await expect(page.locator('#account')).toHaveValue('author');
  expect(paths).toHaveLength(4);
  for (const [value, error] of [
    ['missing', 'bulunamadı'],
    ['busy', 'İstek sınırına'],
  ] as const) {
    await login.fill(value);
    await preview.click();
    await expect(page.locator('#lookup-status')).toContainText(error);
    await expect(card).toHaveAttribute('alt', /Örnek veriler/);
  }
  await expectNoOverflow(page);
});

test('keeps schedule, design and secret-only access across language changes', async ({ page }) => {
  await page.getByText('Forest', { exact: true }).click();
  await page.getByLabel('Card title').fill('My work');
  await page.locator('#account').fill('sample-owner');
  await page.getByRole('button', { name: 'Türkçe' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await expect(page.getByRole('heading', { name: 'GitHub Profil Kartı Oluşturucu' })).toBeVisible();
  await expect(page.locator('#instructions')).toContainText('Node.js 26 ve Git');
  await expect(page.getByLabel('Kart başlığı')).toHaveValue('My work');
  await expect(page.getByRole('radio', { name: 'Orman' })).toBeChecked();
  await page.locator('#yaml').click();
  const frequency = page.getByLabel('Güncelleme sıklığı');
  await expect(frequency).toHaveValue('weekly');
  await frequency.selectOption('twice');
  await expect(page.locator('#next-run')).toHaveAttribute('datetime', /T(03|15):23:00.000Z$/);
  await expect(page.locator('#next-run')).toContainText('UTC');
  await page.getByLabel('Özel depoları dahil et').check();
  const guide = page.locator('#private-guide');
  await expect(guide).toContainText('CSA_PRIVATE_TOKEN');
  await expect(page.locator('#setup-secrets')).toHaveAttribute(
    'href',
    'https://github.com/sample-owner/sample-owner/settings/secrets/actions',
  );
  await expect(guide).toContainText('Anahtar yoksa');
  await expect(guide.locator('input, textarea')).toHaveCount(0);
  await expect(page.getByLabel('Kod artışı')).toBeDisabled();
  await expect(page.locator('#markers')).toHaveText('![Code Statistics](./profile/code-stats.svg)');
  const yaml = await download(page, 'YAML indir', 'code-statistics.yml');
  expect(yaml).toContain("cron: '23 3,15 * * *'");
  expect(yaml).toContain(`private-token: \${{ secrets.CSA_PRIVATE_TOKEN }}`);
  expect(yaml).toContain('private-scope: accessible');
  expect(yaml).toContain('title: "My work"');
  expect(yaml).toContain('theme: forest');
  expect(yaml).not.toMatch(/update-readme|history:|sample-owner|profile\/code-history/);
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('#account')).toHaveValue('sample-owner');
  await expect(page.getByLabel('Update frequency')).toHaveValue('twice');
  await expect(guide).toContainText('Without the secret');
  await page.getByLabel('Include private repositories').uncheck();
  await expect(guide).toBeHidden();
  await expect(page.getByLabel('Code growth')).toBeEnabled();
  await page.getByLabel('Update frequency').selectOption('daily');
  const daily = await download(page, 'Download YAML', 'code-statistics.yml');
  expect(daily).toContain("cron: '23 3 * * *'");
  expect(daily).toContain('history: profile/code-history.json');
  expect(daily).not.toContain('CSA_PRIVATE_TOKEN');
  await page.locator('#tr').click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await expect(page.locator('#account')).toHaveValue('');
  await expect(page.locator('#private-mode')).not.toBeChecked();
  await expect(page.getByLabel('Kart başlığı')).toHaveValue('Kod istatistikleri');
});

test('offers a cancellable public scan only at the local preview address', async ({ page }) => {
  const local = 'http://127.0.0.1:4173/Code-Statistics-Analyzer/';
  const logins: string[] = [];
  let resume: () => void = () => {};
  const hold = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(local, (route) =>
    route.fulfill({ body: localPreviewHtml(), contentType: 'text/html' }),
  );
  await page.route(`${local}scan`, async (route) => {
    const req = route.request();
    expect(req.method()).toBe('POST');
    expect(req.postData()).toBeNull();
    const login = req.headers()['x-csa-login'] ?? '';
    logins.push(login);
    if (login === 'slow') await hold;
    await route.fulfill({ json: report });
  });
  await page.goto(local);
  await page.locator('#account').fill('slow');
  const scan = page.getByRole('button', { name: 'Scan public code' });
  await scan.click();
  await expect(page.locator('#lookup-status')).toContainText('Scanning public');
  await expect.poll(() => logins.length).toBe(1);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#card')).toHaveAttribute('alt', /Sample data/);
  await page.locator('#account').fill('@sample-owner');
  await scan.click();
  await expect(page.locator('#lookup-status')).toContainText('@sample-owner');
  resume();
  await expect(page.locator('#card')).toHaveAttribute('alt', /Public scan.*127 lines/);
  expect(logins).toEqual(['slow', 'sample-owner']);
  await expect(page.locator('#growth')).toBeDisabled();
  await expectNoOverflow(page);
});

test('offline HTML never offers network previews, even when served over HTTP', async ({ page }) => {
  const url = `${site}offline.html`;
  await page.route(url, (route) =>
    route.fulfill({ path: 'build/profile-card-generator.html', contentType: 'text/html' }),
  );
  await page.goto(url);
  await expect(page.locator('#lookup')).toBeHidden();
  await expect(page.locator('#share-design')).toBeHidden();
  await page.locator('#tr').click();
  await page.locator('#guide').click();
  await page.locator('#username').fill('sample-owner');
  await expect(page.locator('#dialog-preview')).toBeHidden();
  await expect(page.locator('#login-info')).toContainText('Çevrimdışı');
  await expect(page.locator('#scan-command')).toContainText('report-sample-owner.json');
  await page.locator('#show-actions').click();
  await expect(page.locator('#save-yaml')).toBeEnabled();
  await expectNoOverflow(page);
});
