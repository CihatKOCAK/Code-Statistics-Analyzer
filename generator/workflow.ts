import type { RenderOptions } from '../src/render.ts';
import { parseTemplate, parseTheme } from '../src/styles.ts';

export type Settings = Required<
  Pick<RenderOptions, 'theme' | 'template' | 'title' | 'width' | 'metrics'>
> &
  Pick<RenderOptions, 'attribution'>;

export const markdown = '![Code Statistics](./profile/code-stats.svg)';
export const markers = '<!-- CODE-STATS:START -->\n<!-- CODE-STATS:END -->';
const project =
  'https://github.com/CihatKOCAK/Code-Statistics-Analyzer#github-profile-card-generator';

// Validate before using an account in links, requests or the copyable shell command.
export function profileLogin(value: string) {
  const login = value.trim().replace(/^@/, '');
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login) ? login : '';
}

export function profileSetup(value: string) {
  const login = profileLogin(value);
  const valid = !!login;
  const repository = valid ? `${login}/${login}` : '';
  const account = valid ? login.toLowerCase() : 'YOUR_LOGIN';
  const history = `history-${account}.json`;
  const report = `report-${account}.json`;
  return {
    repository,
    url: valid ? `https://github.com/${repository}` : '',
    invalid: !!value.trim() && !valid,
    history,
    report,
    command: `node dist/cli.js github --username ${valid ? login : 'YOUR_LOGIN'} --format json --history ${history} --output ${report}`,
  };
}

export function embed(attribution: boolean) {
  return attribution
    ? {
        markdown: `[${markdown}](${project})`,
        markers: `${markers}\n\n[Create your own stats card](${project})`,
      }
    : { markdown, markers };
}

const schedules = {
  twice: "    - cron: '23 3,15 * * *' # Daily at 03:23 and 15:23 UTC",
  daily: "    - cron: '23 3 * * *' # Daily at 03:23 UTC",
  weekly: "    - cron: '23 3 * * 1' # Mondays at 03:23 UTC",
};
export type Frequency = keyof typeof schedules;

// Show the next nominal schedule slot. Runner availability can delay actual execution.
export function nextRun(frequency: Frequency, now: Date): Date {
  if (!Object.hasOwn(schedules, frequency) || !Number.isFinite(now.getTime()))
    throw new Error('Invalid update schedule.');
  const next = new Date(now);
  next.setUTCHours(3, 23, 0, 0);
  if (frequency === 'weekly') next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7));
  const interval = frequency === 'twice' ? 12 : frequency === 'daily' ? 24 : 168;
  while (next <= now) next.setUTCHours(next.getUTCHours() + interval);
  return next;
}

const publicDefaults = [
  'theme: dark',
  'format: svg',
  'template: classic # Also supports compact and dashboard',
];
const privateDefaults = [
  'format: svg',
  'theme: ocean',
  'template: dashboard',
  'width: 880',
  'title: "Code statistics"',
  'metrics: code,repositories,files,languages,distribution',
];
const indent = (lines: string[]) => lines.map((line) => `          ${line}`).join('\n');
const pinnedActions = [
  'actions/checkout',
  'CihatKOCAK/Code-Statistics-Analyzer',
  'actions/upload-artifact',
  'actions/checkout',
  'actions/download-artifact',
];
const permissions = [
  'permissions: {}',
  '    permissions:\n      contents: read',
  '    permissions:\n      contents: write',
].join('\n');

// Only accept the bundled examples. Abort on template drift instead of guessing
// where to insert settings, especially if the scope or secret handling changes.
function checkTemplate(source: string, privateMode: boolean) {
  const original = indent(privateMode ? privateDefaults : publicDefaults);
  const cron = privateMode ? schedules.daily : schedules.weekly;
  const scope = privateMode
    ? [
        'include-archived: false',
        'include-private: true',
        'private-scope: accessible',
        `private-token: \${{ secrets.CSA_PRIVATE_TOKEN }}`,
        'allow-private-stats: true',
        'output: profile/code-stats.svg',
        ...privateDefaults,
      ]
    : [
        'include-private: false',
        ...publicDefaults,
        'output: profile/code-stats.svg',
        '# The sample publishes this history. Keep it public-only.',
        'history: profile/code-history.json',
        'update-readme: true',
      ];
  const inputs = indent([
    `username: \${{ github.repository_owner }}`,
    `token: \${{ github.token }}`,
    'include-forks: false',
    ...scope,
  ]);
  const actions = source.match(/^ +(?:- )?uses: .+$/gm) ?? [];
  const grants = source.match(/^ *permissions:.*(?:\n {6}.+)*/gm);
  if (
    source.match(/^ +- cron:.*$/gm)?.join('\n') !== cron ||
    !source.includes(`  schedule:\n${cron}\n  workflow_dispatch:\n`) ||
    !source.includes(
      `        id: statistics\n        with:\n${inputs}\n      - uses: actions/upload-artifact@`,
    ) ||
    source.split(original).length !== 2 ||
    grants?.join('\n') !== permissions ||
    actions.length !== pinnedActions.length ||
    actions.some(
      (line, i) => /uses: ([^@]+)@[a-f0-9]{40}(?: #.*)?$/.exec(line)?.[1] !== pinnedActions[i],
    ) ||
    (source.match(/\bsecrets\s*[.[]/gi)?.length ?? 0) !== Number(privateMode) ||
    (privateMode &&
      !source.includes(
        '          path: profile/code-stats.svg\n          if-no-files-found: error',
      ))
  )
    throw new Error('Cannot verify the card settings in the profile workflow.');
  return { original, cron };
}

// Only change the schedule and display options. No report data enters the workflow.
export function workflowSettings(
  source: string,
  settings: Settings,
  frequency: Frequency = 'weekly',
  privateMode = false,
) {
  const { title, theme, template, width, metrics } = settings;
  // GitHub evaluates expressions even inside quoted YAML input values.
  if (/\$\{\{|[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029\uFFFE\uFFFF]/u.test(title))
    throw new Error('Remove control characters or GitHub expressions from the title.');
  if (
    !Object.hasOwn(schedules, frequency) ||
    !Number.isInteger(width) ||
    width < 360 ||
    width > 1000 ||
    !metrics.length ||
    new Set(metrics).size !== metrics.length ||
    !metrics.every((metric) =>
      ['code', 'repositories', 'files', 'languages', 'distribution', 'growth'].includes(metric),
    )
  )
    throw new Error('Invalid card or schedule settings.');
  const { original, cron } = checkTemplate(source, privateMode);
  // Private workflows never publish history. A growth-only card still needs a metric.
  const visible = privateMode ? metrics.filter((metric) => metric !== 'growth') : metrics;
  const lines = [
    'format: svg',
    `theme: ${parseTheme(theme)}`,
    `template: ${parseTemplate(template)}`,
    `width: ${width}`,
    `title: ${JSON.stringify(title)}`,
    `metrics: ${visible.join(',') || 'code'}`,
    ...(settings.attribution ? ['attribution: true'] : []),
  ];
  return source.replace(cron, schedules[frequency]).replace(original, () => indent(lines));
}
