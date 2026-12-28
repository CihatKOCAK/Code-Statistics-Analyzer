import type { RenderOptions } from '../src/render.ts';

export type Settings = Required<
  Pick<RenderOptions, 'theme' | 'template' | 'title' | 'width' | 'metrics'>
> &
  Pick<RenderOptions, 'attribution'>;

export const markdown = '![Code Statistics](./profile/code-stats.svg)';
export const markers = '<!-- CODE-STATS:START -->\n<!-- CODE-STATS:END -->';
const project =
  'https://github.com/CihatKOCAK/Code-Statistics-Analyzer#github-profile-card-generator';

// The login is used in both a link and a copyable shell command.
export function profileSetup(value: string) {
  const raw = value.trim();
  const login = raw.replace(/^@/, '');
  const valid = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login);
  const repository = valid ? `${login}/${login}` : '';
  const account = valid ? login.toLowerCase() : 'YOUR_LOGIN';
  const history = `history-${account}.json`;
  const report = `report-${account}.json`;
  return {
    repository,
    url: valid ? `https://github.com/${repository}` : '',
    invalid: !!raw && !valid,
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

// Change only the analyzer's display options. No report data enters the workflow.
export function workflowSettings(source: string, settings: Settings) {
  const { title, theme, template, width, metrics } = settings;
  // GitHub evaluates expressions even inside quoted YAML input values.
  if (/\$\{\{|[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029\uFFFE\uFFFF]/u.test(title))
    throw new Error('Remove control characters or GitHub expressions from the title.');
  const original = /^ {10}theme: dark\n {10}format: svg\n {10}template: classic[^\n]*$/gm;
  if (source.match(original)?.length !== 1)
    throw new Error('Cannot locate the card settings in the profile workflow.');
  const lines = [
    'format: svg',
    `theme: ${theme}`,
    `template: ${template}`,
    `width: ${width}`,
    `title: ${JSON.stringify(title)}`,
    `metrics: ${metrics.join(',')}`,
    ...(settings.attribution ? ['attribution: true'] : []),
  ];
  return source.replace(original, () => lines.map((line) => `          ${line}`).join('\n'));
}
