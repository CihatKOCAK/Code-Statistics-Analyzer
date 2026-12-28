import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { expect, it, vi } from 'vitest';
import { designLink, readDesign } from '../generator/design.js';
import {
  embed,
  markdown,
  markers,
  profileSetup,
  type Settings,
  workflowSettings,
} from '../generator/workflow.js';
import { measured } from '../scripts/sample.js';
import { emitReport, profileOptions } from '../src/profile.js';
import { renderCard } from '../src/render.js';
import { templateNames, themeNames } from '../src/styles.js';

const workflow = readFileSync('examples/profile-workflow.yml', 'utf8');
const settings: Settings = {
  theme: 'ocean',
  template: 'dashboard',
  width: 880,
  title: 'Code statistics · Sample data',
  metrics: ['code', 'repositories', 'files', 'languages', 'distribution', 'growth'],
};

it('starts from the same twelve weekly snapshots as the README dashboard', () => {
  expect(measured.growth?.points).toHaveLength(12);
  expect(renderCard(measured, settings)).toBe(readFileSync('examples/dashboard-ocean.svg', 'utf8'));
  expect(markdown).toBe('![Code Statistics](./profile/code-stats.svg)');
  expect(markers).toBe('<!-- CODE-STATS:START -->\n<!-- CODE-STATS:END -->');
});

it.each(templateNames)(
  'exports every %s palette without changing the pinned workflow or permissions',
  (template) => {
    for (const theme of themeNames) {
      const options = { ...settings, template, theme };
      const result = workflowSettings(workflow, options);
      expect(renderCard(measured, options)).toContain('<svg ');
      const block = [
        'format: svg',
        `theme: ${theme}`,
        `template: ${template}`,
        'width: 880',
        'title: "Code statistics · Sample data"',
        'metrics: code,repositories,files,languages,distribution,growth',
      ].join('\n          ');
      expect(result).toContain(block);
      expect(
        result.replace(
          block,
          'theme: dark\n          format: svg\n          template: classic # Also supports compact and dashboard',
        ),
      ).toBe(workflow);
    }
  },
);

it('preserves punctuation in titles and exports just the chosen metrics', () => {
  const title = 'Éce "C#": \\ stats $& #1';
  const text = workflowSettings(workflow, {
    ...settings,
    title,
    metrics: ['distribution'],
    width: 360,
  });
  const value = text.match(/^ {10}title: (.+)$/m)?.[1] ?? '';
  expect(JSON.parse(value)).toBe(title);
  expect(text).toContain('          metrics: distribution\n');
  expect(text).toContain('          width: 360\n');
});

it('refuses expressions, control characters and unexpected workflow templates', () => {
  for (const title of [`\${{ github.token }}`, 'a\nb', 'x\u2028y', '\u202Ehidden', '\uFFFF']) {
    expect(() => workflowSettings(workflow, { ...settings, title })).toThrow(/title/);
  }
  expect(() => workflowSettings('', settings)).toThrow(/settings/);
  expect(() => workflowSettings(workflow + workflow, settings)).toThrow(/settings/);
});

it('personalizes the setup command and repository link only for a valid login', () => {
  expect(profileSetup(' @A-1 ')).toEqual({
    repository: 'A-1/A-1',
    url: 'https://github.com/A-1/A-1',
    invalid: false,
    history: 'history-a-1.json',
    report: 'report-a-1.json',
    command:
      'node dist/cli.js github --username A-1 --format json --history history-a-1.json --output report-a-1.json',
  });
  const empty = profileSetup('  ');
  expect(empty.invalid).toBe(false);
  expect(empty.history).toBe('history-YOUR_LOGIN.json');
  expect(empty.report).toBe('report-YOUR_LOGIN.json');
  expect(empty.command).toBe(
    'node dist/cli.js github --username YOUR_LOGIN --format json --history history-YOUR_LOGIN.json --output report-YOUR_LOGIN.json',
  );
  expect(profileSetup('a'.repeat(39)).url).not.toBe('');
  for (const value of [
    '@',
    'a'.repeat(40),
    '-a',
    'a-',
    'a--b',
    'foo/bar',
    'bad user',
    'a;cmd',
    'x\ny',
    'a\u202Eb',
    'Octo$HOME',
    'bad&b',
  ]) {
    expect(profileSetup(value)).toEqual({ ...empty, invalid: true });
  }
});

it('keeps reports and history separate when switching accounts in the same directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'csa-generator-'));
  async function preview(login: string, code: number) {
    const { values } = parseArgs({
      args: profileSetup(login).command.split(' ').slice(3),
      options: {
        username: { type: 'string' },
        format: { type: 'string' },
        history: { type: 'string' },
        output: { type: 'string' },
      },
    });
    const { username, format, history, output } = values;
    if (!username || !format || !history || !output) throw new Error('Missing preview options');
    const options = profileOptions({
      format,
      output,
      history: { path: history, source: { username } },
    });
    const counts = { files: 1, code, comments: 0, blanks: 0 };
    await emitReport(
      root,
      {
        ...counts,
        complete: true,
        engine: 'scc',
        analyzed: 1,
        excluded: 0,
        failed: 0,
        failures: [],
        repositories: [{ name: `${username}/fixture`, revision: '0'.repeat(40), code }],
        languages: [{ name: 'Go', ...counts }],
      },
      options,
    );
  }
  try {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    await preview('Fixture-A', 12);
    await preview('Fixture-B', 34);
    vi.setSystemTime(new Date('2026-01-08T12:00:00Z'));
    await preview('FIXTURE-a', 56);
    expect((await readdir(root)).sort()).toEqual([
      'history-fixture-a.json',
      'history-fixture-b.json',
      'report-fixture-a.json',
      'report-fixture-b.json',
    ]);
    for (const [login, counts] of [
      ['fixture-a', [12, 56]],
      ['fixture-b', [34]],
    ] as const) {
      const history = JSON.parse(await readFile(join(root, `history-${login}.json`), 'utf8'));
      const report = JSON.parse(await readFile(join(root, `report-${login}.json`), 'utf8'));
      expect(history.points.map((point: { code: number }) => point.code)).toEqual(counts);
      expect(report.code).toBe(counts.at(-1));
      expect(report.growth.points).toEqual(history.points);
    }
  } finally {
    vi.useRealTimers();
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
});

it('preserves only visual options and the Pages base path in design links', () => {
  const page = new URL('https://sample.github.io/project/?login=fixture#stats');
  for (const template of templateNames) {
    for (const theme of themeNames) {
      const design = {
        template,
        theme,
        width: 360,
        metrics: ['code', 'growth'],
        attribution: true,
      };
      const personalized = { ...design, title: 'Hidden title', login: 'fixture', report: measured };
      const link = designLink(page, personalized);
      expect(link).toBe(
        `https://sample.github.io/project/#theme=${theme}&template=${template}&width=360&metrics=code%2Cgrowth&credit=1`,
      );
      expect(readDesign(new URL(link).hash)).toEqual(design);
    }
  }
  expect(designLink(new URL('file:///private/report.html'), settings)).toBe('');
  expect(designLink(new URL('data:text/html,preview'), settings)).toBe('');
  const local = designLink(new URL('http://127.0.0.1:4173/project/'), { ...settings, width: 1000 });
  expect(readDesign(new URL(local).hash)).toMatchObject({ width: 1000, attribution: false });
});

it('rejects partial, ambiguous and invalid design parameters', () => {
  const hash = '#theme=ocean&template=dashboard&width=880&metrics=code&credit=0';
  const invalid = [
    '',
    hash.slice(1),
    hash.slice(0, -9),
    `${hash}&credit=1`,
    `${hash}&title=untrusted`,
    hash.replace('ocean', '__proto__'),
    hash.replace('dashboard', 'bad'),
    hash.replace('credit=0', 'credit=true'),
    hash.replace('code', 'code,code'),
    hash.replace('code', ''),
    hash.replace('code', 'foo'),
    hash.replace('code', 'a'.repeat(301)),
    ...['359', '1001', '0x200', '4e2', '880.5', ' 880', ''].map((value) =>
      hash.replace('880', value),
    ),
  ];
  for (const value of invalid) expect(readDesign(value)).toBeUndefined();
});

it('adds a project link and SVG credit only when the author opts in', () => {
  expect(embed(false)).toEqual({ markdown, markers });
  expect(workflowSettings(workflow, settings)).not.toContain('attribution:');
  expect(renderCard(measured, settings)).not.toContain('Generated by Code Statistics Analyzer');
  const withCredit = { ...settings, attribution: true };
  const url =
    'https://github.com/CihatKOCAK/Code-Statistics-Analyzer#github-profile-card-generator';
  expect(embed(true)).toEqual({
    markdown: `[${markdown}](${url})`,
    markers: `${markers}\n\n[Create your own stats card](${url})`,
  });
  expect(workflowSettings(workflow, withCredit).replace('          attribution: true\n', '')).toBe(
    workflowSettings(workflow, settings),
  );
  expect(workflowSettings(workflow, withCredit)).toContain('          attribution: true\n');
  expect(renderCard(measured, withCredit)).toContain('Generated by Code Statistics Analyzer');
});
