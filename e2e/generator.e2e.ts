import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { server } from '../scripts/preview-pages.ts';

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

test('validates logins and isolates the two accounts in the setup guide', async ({ page }) => {
  await page.getByRole('button', { name: 'Use my stats' }).click();
  const dialog = page.getByRole('dialog', { name: 'Use your own statistics' });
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
