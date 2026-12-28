import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { markdown, markers, type Settings, workflowSettings } from '../generator/workflow.js';
import { measured } from '../scripts/sample.js';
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
