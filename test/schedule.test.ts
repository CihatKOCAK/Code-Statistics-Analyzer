import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { type Frequency, nextRun, type Settings, workflowSettings } from '../generator/workflow.js';
import { resolvePrivateAccess } from '../src/private-scope.js';

const publicSource = readFileSync('examples/profile-workflow.yml', 'utf8');
const privateSource = readFileSync('examples/accessible-profile-workflow.yml', 'utf8');
const settings: Settings = {
  title: 'Sample "quoted" $&',
  theme: 'forest',
  template: 'compact',
  width: 560,
  metrics: ['code', 'growth', 'languages'],
  attribution: true,
};

it.each([
  ['twice', '2026-01-01T03:22:59.999Z', '2026-01-01T03:23:00.000Z'],
  ['twice', '2026-01-01T03:23:00Z', '2026-01-01T15:23:00.000Z'],
  ['twice', '2026-12-31T15:23:00Z', '2027-01-01T03:23:00.000Z'],
  ['daily', '2028-02-28T03:23:00Z', '2028-02-29T03:23:00.000Z'],
  ['daily', '2026-03-08T22:00:00-04:00', '2026-03-09T03:23:00.000Z'],
  ['weekly', '2026-01-05T03:22:59Z', '2026-01-05T03:23:00.000Z'],
  ['weekly', '2026-01-05T03:23:00Z', '2026-01-12T03:23:00.000Z'],
  ['weekly', '2026-01-06T00:00:00Z', '2026-01-12T03:23:00.000Z'],
  ['weekly', '2026-01-11T23:59:00Z', '2026-01-12T03:23:00.000Z'],
] as const)('finds the next %s UTC slot strictly after %s', (frequency, instant, expected) => {
  const now = new Date(instant);
  expect(nextRun(frequency, now).toISOString()).toBe(expected);
  expect(now.getTime()).toBe(Date.parse(instant));
});

it.each([
  ['twice', "'23 3,15 * * *' # Daily at 03:23 and 15:23 UTC"],
  ['daily', "'23 3 * * *' # Daily at 03:23 UTC"],
  ['weekly', "'23 3 * * 1' # Mondays at 03:23 UTC"],
] as const)(
  'changes only the %s schedule and card options in both templates',
  (frequency, cron) => {
    for (const privateMode of [false, true]) {
      const source = privateMode ? privateSource : publicSource;
      const yaml = workflowSettings(source, settings, frequency, privateMode);
      expect(yaml).toContain(`    - cron: ${cron}\n`);
      const metrics = privateMode ? 'code,languages' : 'code,growth,languages';
      const block = [
        'format: svg',
        'theme: forest',
        'template: compact',
        'width: 560',
        `title: ${JSON.stringify(settings.title)}`,
        `metrics: ${metrics}`,
        'attribution: true',
      ].join('\n          ');
      const original = privateMode
        ? 'format: svg\n          theme: ocean\n          template: dashboard\n          width: 880\n          title: "Code statistics"\n          metrics: code,repositories,files,languages,distribution'
        : 'theme: dark\n          format: svg\n          template: classic # Also supports compact and dashboard';
      expect(yaml.replace(block, original)).toBe(source.replace(/- cron: .+/, `- cron: ${cron}`));
    }
    expect(settings.metrics).toEqual(['code', 'growth', 'languages']);
  },
);

it('keeps the optional secret in the read job and falls back to public counts without it', () => {
  const growth = { ...settings, metrics: ['growth'] };
  const yaml = workflowSettings(privateSource, growth, 'daily', true);
  const [scan, publish] = yaml.split('\n  publish:');
  expect(scan).toContain('contents: read');
  expect(scan).toContain('include-private: true');
  expect(scan).toContain('allow-private-stats: true');
  expect(scan).toContain(`private-token: \${{ secrets.CSA_PRIVATE_TOKEN }}`);
  expect(scan).toContain('metrics: code\n');
  expect(scan).toContain('path: profile/code-stats.svg');
  expect(publish).toContain('contents: write');
  expect(publish).not.toContain('secrets.');
  expect(yaml).not.toMatch(/code-history|history:|update-readme:|private-repositories:|README\.md/);
  const scope = scan?.match(/private-scope: (\w+)/)?.[1];
  expect(scope).toBe('accessible');
  expect(resolvePrivateAccess(scope, undefined, '', 'public-fixture')).toBeUndefined();
  const publicYaml = workflowSettings(publicSource, growth);
  expect(publicYaml).toContain('metrics: growth\n');
  expect(publicYaml).toContain('history: profile/code-history.json');
  expect(publicYaml).not.toContain('secrets.');
});

it('rejects mismatched templates, changed access settings and ambiguous schedules', () => {
  expect(() => workflowSettings(privateSource, settings)).toThrow(/settings/);
  expect(() => workflowSettings(publicSource, settings, 'daily', true)).toThrow(/settings/);
  for (const changed of [
    privateSource.replace('private-scope: accessible', 'private-scope: selected'),
    privateSource.replace('secrets.CSA_PRIVATE_TOKEN', 'github.token'),
    privateSource.replace('contents: read', 'contents: write'),
    privateSource.replace('contents: read', 'contents: read\n      issues: write'),
    privateSource.replace('path: profile/code-stats.svg', 'path: .'),
    privateSource.replace(/Analyzer@[a-f0-9]{40}/, 'Analyzer@main'),
    privateSource.replace('width: 880', 'width: 880\n          history: profile/history.json'),
    privateSource.replace('  schedule:', "  schedule:\n    - cron: '0 0 * * *'"),
    privateSource.replace('  publish:', '  publish:\n    # secrets.EXTRA'),
  ]) {
    expect(() => workflowSettings(changed, settings, 'twice', true)).toThrow(/settings/);
  }
  const invalid = 'constructor' as Frequency;
  expect(() => workflowSettings(publicSource, settings, invalid)).toThrow(/settings/);
  expect(() => nextRun(invalid, new Date())).toThrow(/schedule/);
  expect(() => nextRun('daily', new Date('invalid'))).toThrow(/schedule/);
});

it('rejects unsafe card fields before producing private YAML', () => {
  for (const patch of [
    { title: `\${{ secrets.CSA_PRIVATE_TOKEN }}` },
    { metrics: ['code\n          history: injected.json'] },
    { metrics: ['code', 'code'] },
    { metrics: [] },
    { width: 1001 },
  ]) {
    expect(() =>
      workflowSettings(privateSource, { ...settings, ...patch }, 'daily', true),
    ).toThrow();
  }
});
