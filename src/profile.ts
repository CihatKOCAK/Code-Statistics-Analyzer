import { type HistoryFile, prepareHistory } from './history-file.js';
import { checkHistoryPath, writeOutputs } from './output.js';
import { type RenderOptions, renderBadge, renderCard, renderText } from './render.js';
import { type Report, renderJson } from './scan.js';
import { parseTemplate, parseTheme } from './styles.js';

export interface ProfileOptions extends RenderOptions {
  format: 'json' | 'text' | 'badge' | 'svg';
  history?: HistoryFile;
  output?: string;
  readme?: string;
  allowPrivateStats?: boolean;
}

export function profileOptions(input: {
  format: string;
  history?: HistoryFile;
  output?: string;
  readme?: string;
  allowPrivateStats?: boolean;
  theme?: string;
  template?: string;
  title?: string;
  width?: string;
  accent?: string;
  background?: string;
  metrics?: string;
  attribution?: boolean;
}): ProfileOptions {
  const { format, theme, template, output, readme } = input;
  if (format !== 'json' && format !== 'svg' && format !== 'badge' && format !== 'text') {
    throw new Error('Expected format json, text, badge or svg.');
  }
  if (template !== undefined && format !== 'svg')
    throw new Error('Card templates require the svg format.');
  if (readme !== undefined && format === 'json')
    throw new Error('README updates require text, badge or svg.');
  if (readme !== undefined && format !== 'text' && !output)
    throw new Error('Embedding an image requires an output path.');
  if (output && /(?:^|[\\/])readme\.md$/i.test(output))
    throw new Error('Use the README option to update README.md.');
  const metrics = input.metrics?.split(',').map((value) => value.trim());
  if (input.history) checkHistoryPath(input.history.path, input.history.cacheDir);
  else if (format === 'svg' && metrics?.includes('growth'))
    throw new Error('The growth metric requires a history file.');
  return {
    ...input,
    format,
    theme: theme === undefined ? undefined : parseTheme(theme),
    template: template === undefined ? undefined : parseTemplate(template),
    width: input.width === undefined ? undefined : Number(input.width),
    metrics,
  };
}

export async function emitReport(
  root: string,
  report: Report,
  options: ProfileOptions,
  local = false,
) {
  if (!report.complete || report.failed || !report.analyzed)
    throw new Error('Cannot publish an incomplete report.');
  const { format, output, readme } = options;
  if (
    report.includesPrivate &&
    (output || readme || options.history) &&
    !options.allowPrivateStats
  ) {
    throw new Error('Writing private statistics requires allow-private-stats.');
  }
  const series =
    options.history &&
    (await prepareHistory(root, options.history, report, options.allowPrivateStats));
  const stats: Report = series
    ? {
        ...report,
        ...(series.privateSeries && { includesPrivate: true }),
        growth: series.growth,
      }
    : report;
  let content: string;
  switch (format) {
    case 'json':
      content = renderJson(stats, output === undefined);
      break;
    case 'text':
      content = `${renderText(stats, local)}\n`;
      break;
    case 'badge':
      content = renderBadge(stats, options);
      break;
    case 'svg':
      content = renderCard(stats, options);
      break;
  }
  const changed = await writeOutputs(root, {
    output,
    readme,
    history: series?.history,
    content,
    image: format === 'svg' || format === 'badge',
  });
  return { content, changed, growth: series?.growth };
}
