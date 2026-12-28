import { writeOutputs } from './output.js';
import { type RenderOptions, renderBadge, renderCard, renderText } from './render.js';
import { type Report, renderJson } from './scan.js';

export interface ProfileOptions extends RenderOptions {
  format: 'json' | 'text' | 'badge' | 'svg';
  output?: string;
  readme?: string;
  allowPrivateStats?: boolean;
}

export function profileOptions(input: {
  format: string;
  output?: string;
  readme?: string;
  allowPrivateStats?: boolean;
  theme?: string;
  title?: string;
  width?: string;
  accent?: string;
  background?: string;
  metrics?: string;
  attribution?: boolean;
}): ProfileOptions {
  const { format, theme, output, readme } = input;
  if (format !== 'json' && format !== 'svg' && format !== 'badge' && format !== 'text') {
    throw new Error('Expected format json, text, badge or svg.');
  }
  if (theme !== undefined && theme !== 'light' && theme !== 'dark') {
    throw new Error('Expected a light or dark theme.');
  }
  if (readme !== undefined && format === 'json')
    throw new Error('README updates require text, badge or svg.');
  if (readme !== undefined && format !== 'text' && !output)
    throw new Error('Embedding an image requires an output path.');
  if (output && /(?:^|[\\/])readme\.md$/i.test(output))
    throw new Error('Use the README option to update README.md.');
  return {
    ...input,
    format,
    theme,
    width: input.width === undefined ? undefined : Number(input.width),
    metrics: input.metrics?.split(',').map((value) => value.trim()),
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
  if (report.includesPrivate && (output || readme) && !options.allowPrivateStats) {
    throw new Error('Writing private statistics requires allow-private-stats.');
  }
  let content: string;
  switch (format) {
    case 'json':
      content = renderJson(report, output === undefined);
      break;
    case 'text':
      content = `${renderText(report, local)}\n`;
      break;
    case 'badge':
      content = renderBadge(report, options);
      break;
    case 'svg':
      content = renderCard(report, options);
      break;
  }
  const changed = await writeOutputs(root, {
    output,
    readme,
    content,
    image: format === 'svg' || format === 'badge',
  });
  return { content, changed };
}
