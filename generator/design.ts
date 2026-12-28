import { parseTemplate, parseTheme } from '../src/styles.ts';
import type { Settings } from './workflow.ts';

const metricNames = ['code', 'repositories', 'files', 'languages', 'distribution', 'growth'];
const keys = ['theme', 'template', 'width', 'metrics', 'credit'];

// Only share display options. Never serialize the report, title, login or current query.
export function designLink(url: URL, settings: Settings) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
  const fragment = new URLSearchParams({
    theme: settings.theme,
    template: settings.template,
    width: String(settings.width),
    metrics: settings.metrics.join(','),
    credit: settings.attribution ? '1' : '0',
  });
  return `${url.origin}${url.pathname}#${fragment}`;
}

export function readDesign(hash: string) {
  if (!hash.startsWith('#') || hash.length > 300) return;
  const values = new URLSearchParams(hash.slice(1));
  if ([...values].length !== keys.length || !keys.every((key) => values.has(key))) return;
  const widthText = values.get('width') ?? '';
  if (!/^[1-9]\d{2,3}$/.test(widthText)) return;
  const width = Number(widthText);
  const metrics = values.get('metrics')?.split(',') ?? [];
  const credit = values.get('credit');
  if (
    width < 360 ||
    width > 1000 ||
    !metrics.length ||
    new Set(metrics).size !== metrics.length ||
    !metrics.every((name) => metricNames.includes(name)) ||
    (credit !== '0' && credit !== '1')
  )
    return;
  try {
    return {
      theme: parseTheme(values.get('theme') ?? ''),
      template: parseTemplate(values.get('template') ?? ''),
      width,
      metrics,
      attribution: credit === '1',
    };
  } catch {
    return;
  }
}
