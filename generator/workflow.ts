import type { RenderOptions } from '../src/render.ts';

export type Settings = Required<
  Pick<RenderOptions, 'theme' | 'template' | 'title' | 'width' | 'metrics'>
>;

export const markdown = '![Code Statistics](./profile/code-stats.svg)';
export const markers = '<!-- CODE-STATS:START -->\n<!-- CODE-STATS:END -->';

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
  ];
  return source.replace(original, () => lines.map((line) => `          ${line}`).join('\n'));
}
