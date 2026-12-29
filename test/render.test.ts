import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { recordHistory } from '../src/history.js';
import { renderBadge, renderCard, renderCardDetails, renderText } from '../src/render.js';
import { type Template, type Theme, templateNames, themeNames } from '../src/styles.js';
import type { Statistics } from '../src/types.js';

function report(...rows: [string, number][]): Statistics {
  return {
    files: rows.length,
    comments: 0,
    blanks: 0,
    code: rows.reduce((total, [, code]) => total + code, 0),
    analyzed: 2,
    excluded: 1,
    failed: 0,
    languages: rows.map(([name, code]) => ({ name, code, files: 1, blanks: 0, comments: 0 })),
  };
}

function parse(svg: string) {
  const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(svg, 'image/svg+xml');
  expect(doc.documentElement?.localName).toBe('svg');
  expect(doc.documentElement?.namespaceURI).toBe('http://www.w3.org/2000/svg');
  return doc;
}

const stats = report(['Go', 500], ['TypeScript', 1500]);
const many = report(['A', 21], ['B', 20], ['C', 20], ['D', 20], ['E', 9], ['F', 5], ['G', 5]);

describe('Profile output', () => {
  it('keeps preview text readable and escapes the SVG description exactly once', () => {
    const data = report(['A & B <demo>\u202e', 42]);
    const options = { template: 'dashboard' as const, metrics: ['distribution'] };
    const { svg, description, height } = renderCardDetails(data, options);
    expect(svg).toBe(renderCard(data, options));
    expect(description).toContain('A & B <demo>');
    expect(description).not.toContain('\u202e');
    expect(svg).toContain('A &amp; B &lt;demo&gt;');
    const doc = parse(svg);
    expect(doc.getElementsByTagName('desc')[0]?.textContent).toBe(description);
    expect(doc.documentElement?.getAttribute('height')).toBe(String(height));
  });

  it('describes repository content, with singular and plural forms', () => {
    expect(renderText(stats)).toBe(
      'My public repositories contain 2,000 lines of source code across 2 repositories.',
    );
    expect(renderText({ ...report(['Go', 1]), analyzed: 1 })).toContain(
      '1 line of source code across 1 repository.',
    );
  });

  it('defaults to the classic light card and renders distinct, deterministic badges', () => {
    expect(renderCard(stats)).toBe(renderCard(stats, { theme: 'light', template: 'classic' }));
    expect(renderBadge(stats)).toBe(renderBadge(stats, { theme: 'light' }));
    const badges = new Set<string>();
    for (const theme of themeNames) {
      const badge = renderBadge(stats, { theme });
      expect(badge).toBe(renderBadge(stats, { theme }));
      expect(parse(badge).documentElement?.textContent).toContain('2,000');
      badges.add(badge);
    }
    expect(badges.size).toBe(themeNames.length);
  });

  it.each(templateNames)(
    'renders self-contained %s cards at minimum, default and maximum widths',
    (template) => {
      for (const width of [360, 560, 1000]) {
        const cards = new Set<string>();
        for (const theme of themeNames) {
          const options = { template, theme, width };
          const svg = renderCard(stats, options);
          expect(svg).toBe(renderCard(stats, options));
          const root = parse(svg).documentElement;
          expect(root?.getAttribute('width')).toBe(String(width));
          if (template !== 'classic') expect(root?.getAttribute('data-template')).toBe(template);
          expect(root?.textContent).toContain('2,000');
          expect(svg).not.toMatch(
            /NaN|Infinity|undefined|<style|<script|<foreignObject|href="(?!#)/,
          );
          cards.add(svg);
        }
        expect(cards.size).toBe(themeNames.length);
      }
    },
  );

  it('uses less vertical space in the compact layout', () => {
    const height = (template: Template) =>
      Number(parse(renderCard(stats, { template })).documentElement?.getAttribute('height'));
    expect(height('compact')).toBeGreaterThan(0);
    expect(height('compact')).toBeLessThan(height('classic'));
  });

  it('uses source shares for dashboard arcs and hides unselected counts', () => {
    const card = parse(
      renderCard(stats, { template: 'dashboard', metrics: ['distribution'], width: 900 }),
    );
    const arcs = Array.from(card.getElementsByTagName('circle')).filter((node) =>
      node.hasAttribute('stroke-dasharray'),
    );
    expect(arcs).toHaveLength(2);
    for (const [i, arc] of arcs.entries()) {
      const circumference = 2 * Math.PI * Number(arc.getAttribute('r'));
      const length = Number.parseFloat(arc.getAttribute('stroke-dasharray') ?? '');
      expect(length / circumference).toBeCloseTo(i ? 0.25 : 0.75, 4);
      expect(Number(arc.getAttribute('stroke-dashoffset')) / circumference).toBeCloseTo(
        i ? -0.75 : 0,
        4,
      );
    }
    expect(card.getElementsByTagName('desc').item(0)?.textContent).toBe(
      'TypeScript 75.0%, Go 25.0%',
    );
    expect(card.documentElement?.textContent).not.toMatch(/2,000|1,500|500/);
  });

  it.each(['compact', 'dashboard'] as const)(
    'wraps large counts on a narrow %s card',
    (template) => {
      const counts = { ...stats, files: 25_000_000 };
      const card = parse(
        renderCard(counts, {
          width: 360,
          template,
          metrics: ['code', 'files', 'languages', 'repositories'],
        }),
      );
      const value = Array.from(card.getElementsByTagName('text')).find(
        (node) => node.textContent === '25,000,000',
      );
      expect(Number(value?.getAttribute('font-size'))).toBeGreaterThanOrEqual(14);
    },
  );

  it('rejects unrecognized and inherited style names at runtime', () => {
    for (const name of ['unknown', '__proto__', 'constructor', 'toString']) {
      expect(() => renderCard(stats, { theme: name as Theme })).toThrow(/theme/i);
      expect(() => renderBadge(stats, { theme: name as Theme })).toThrow(/theme/i);
      expect(() => renderCard(stats, { template: name as Template })).toThrow(/template/i);
    }
  });

  it.each(templateNames)(
    'escapes user text and strips XML-invalid characters in %s',
    (template) => {
      const title = `</title><script>"&'</script>`;
      const svg = renderCard(report(['<A&B>', 1]), {
        template,
        title: `${title}\u0000\ud800\u202e\uffff`,
      });
      const doc = parse(svg);
      expect(doc.getElementsByTagName('title').item(0)?.textContent).toBe(title);
      expect(doc.getElementsByTagName('script').length).toBe(0);
      expect(svg).toContain('&lt;A&amp;B&gt;');
      expect(svg).toContain('&quot;&amp;&apos;');
    },
  );

  it.each(templateNames)(
    'bounds long names, title and counts at minimum width in %s',
    (template) => {
      const long = '💻語'.repeat(50_000);
      const svg = renderCard(report([long, Number.MAX_SAFE_INTEGER]), {
        template,
        title: long,
        width: 360,
      });
      expect(parse(svg).documentElement?.getAttribute('width')).toBe('360');
      expect(svg).toContain('…');
      expect(svg).toContain('overflow="hidden"');
      expect(svg.length).toBeLessThan(template === 'classic' ? 5000 : 12000);
    },
  );

  it('uses source-line shares for the bar and legend in descending order', () => {
    const card = renderCard(stats);
    expect(card).toBe(renderCard(report(['TypeScript', 1500], ['Go', 500])));
    expect(card.indexOf('TypeScript')).toBeLessThan(card.indexOf('Go'));
    expect(card).toContain('75.0%');
    expect(card).toContain('25.0%');
    expect(card).toContain('viewBox="0 0 2000 10"');
    expect(card).toContain('x="1500" width="500"');
    const grouped = renderCard(many);
    expect(parse(grouped).getElementsByTagName('circle').length).toBe(6);
    expect(grouped).toContain('x="90" width="10"');
  });

  it.each(templateNames)('handles empty and grouped language data in %s', (template) => {
    const empty = renderCard(report(), { template, width: 360 });
    expect(empty).toContain('No source lines detected');
    expect(empty).not.toMatch(/NaN|Infinity/);
    parse(empty);
    const grouped = renderCard(many, { template, metrics: ['distribution'] });
    expect(grouped).toContain('Other');
    expect(grouped).not.toMatch(/>F<|>G</);
    expect(grouped).toContain('10.0%');
    expect(parse(grouped).getElementsByTagName('desc').item(0)?.textContent).toContain(
      'Other 10.0%',
    );
    const noLines = renderCard(report(), { template, metrics: ['distribution'] });
    expect(parse(noLines).getElementsByTagName('desc').item(0)?.textContent).toBe(
      'No source lines detected',
    );
  });

  it.each(templateNames)('respects color, title, metric and credit settings in %s', (template) => {
    const svg = renderCard(stats, {
      template,
      theme: 'ocean',
      title: 'Example',
      metrics: ['code'],
      width: 700,
      background: '#132436',
      accent: '#59FA98',
      attribution: true,
    });
    expect(svg).toContain('Example');
    expect(svg).toContain('Generated by Code Statistics Analyzer');
    expect(svg).toContain('#132436');
    expect(svg).toContain('#59FA98');
    expect(svg).toContain('width="700"');
    expect(svg).not.toMatch(/Source files|Repositories analyzed|Languages|TypeScript/);
    expect(renderCard(stats, { template, metrics: ['languages'] })).not.toMatch(
      /Lines of code|2,000/,
    );
  });

  it('rejects untrusted attribute values, out-of-range dimensions and invalid metrics', () => {
    expect(() => renderCard(stats, { accent: 'url(https://example.com)' })).toThrow(/color/);
    expect(() => renderBadge(stats, { background: '#ffffff" onload="evil()' })).toThrow(/color/);
    for (const width of [359, 1001, 450.5, Number.NaN]) {
      expect(() => renderCard(stats, { width })).toThrow(/width/);
    }
    for (const metrics of [[], ['bad'], ['code', 'code']]) {
      expect(() => renderCard(stats, { metrics })).toThrow(/metrics/);
    }
  });

  it('refuses incomplete or malformed statistics', () => {
    for (const render of [renderText, renderBadge, renderCard]) {
      expect(() => render({ ...stats, failed: 1 })).toThrow(/incomplete/);
      expect(() => render({ ...stats, code: Number.NaN })).toThrow(/counts/);
      expect(() => render({ ...stats, code: 1 })).toThrow(/match/);
    }
  });
});

describe('Growth', () => {
  const scope = 'test';
  function series(...observations: [string, number][]) {
    const points = observations.map(([date, code]) => ({ date, code }));
    const last = points.pop();
    if (!last) throw new Error('Expected a measurement');
    const previous = JSON.stringify({ version: 1, scope, points });
    return {
      ...report(['Go', last.code]),
      growth: recordHistory(previous, scope, last).growth,
    };
  }

  it('shows a first snapshot without inventing a line or previous total', () => {
    const start = series(['2026-01-01', 0]);
    const svg = renderCard(start);
    expect(svg).toContain('First snapshot');
    expect(svg).not.toContain('growth-fill');
    expect(svg.match(/No baseline/g)).toHaveLength(2);
    const single = renderCard(series(['2026-01-01', 1]), { metrics: ['growth'] });
    expect(single).toContain('First snapshot · 1 line</text>');
    expect(single).toContain('<desc>1 line of source code');
    expect(renderText(start)).toContain('Weekly change unavailable.');
    expect(() => renderCard(stats, { metrics: ['growth'] })).toThrow(/history/);
  });

  it.each(templateNames)('keeps signed changes and baseline dates accessible in %s', (template) => {
    const sample = series(['2026-01-02', 100], ['2026-01-26', 140], ['2026-02-02', 105]);
    const card = renderCard(sample, { template, theme: 'dusk', width: 360 });
    const description = parse(card).getElementsByTagName('desc').item(0)?.textContent;
    expect(description).toContain('-35 lines (-25%) since 2026-01-26');
    expect(description).toContain('+5 lines (+5%) since 2026-01-02');
    expect(renderCard(sample, { template, metrics: ['code'] })).not.toMatch(
      /Weekly|Monthly|Code growth/,
    );
    expect(renderCard(sample, { template, metrics: ['growth'] })).not.toContain(
      'Repositories analyzed',
    );
  });

  it('shows both dates on the classic chart in light and dark themes', () => {
    const sample = series(['2026-01-02', 100], ['2026-01-26', 140], ['2026-02-02', 105]);
    const text = renderText(sample);
    expect(text).toContain('Weekly change -35 lines (-25%) since 2026-01-26.');
    expect(text).toContain('Monthly change +5 lines (+5%) since 2026-01-02.');
    for (const theme of ['light', 'dark'] as const) {
      const svg = renderCard(sample, { theme, width: 360, accent: '#abcdef' });
      expect(svg).toBe(renderCard(sample, { theme, width: 360, accent: '#abcdef' }));
      expect(svg).toContain('stop-color="#abcdef"');
      const desc = parse(svg).getElementsByTagName('desc').item(0)?.textContent;
      expect(desc).toContain('since 2026-01-26');
      expect(desc).toContain('since 2026-01-02');
      expect(svg).toContain('Weekly · since Jan 26');
      expect(svg).toContain('Monthly · since Jan 2');
    }
    expect(renderBadge(sample)).toBe(renderBadge(report(['Go', 105])));
  });

  it('fits a dashboard timeline beside the distribution at 800 pixels', () => {
    const sample = series(['2026-01-26', 140], ['2026-02-02', 105]);
    const height = (width: number) => {
      const card = parse(renderCard(sample, { width, template: 'dashboard' }));
      expect(card.documentElement?.textContent).toContain('Weekly · since Jan 26');
      expect(card.documentElement?.textContent).toContain('Go 100.0%');
      return Number(card.documentElement?.getAttribute('height'));
    };
    expect(height(800)).toBeLessThan(height(799));
  });

  it('places points by elapsed days, including unchanged and zero baselines', () => {
    const sample = series(['2026-03-01', 0], ['2026-03-02', 0], ['2026-03-09', 100]);
    const svg = renderCard(sample, { metrics: ['growth'] });
    const circles = Array.from(parse(svg).getElementsByTagName('circle'));
    const xs = circles
      .filter((node) => node.hasChildNodes())
      .map((node) => Number(node.getAttribute('cx')));
    const [a, b, c] = xs as [number, number, number];
    expect((b - a) / (c - a)).toBeCloseTo(1 / 8, 4);
    expect(renderText(sample)).toContain('+100 lines since 2026-03-02.');
    for (const n of [0, 1, Number.MAX_SAFE_INTEGER]) {
      const flat = renderCard(series(['2025-12-31', n], ['2026-01-07', n]), { width: 360 });
      expect(flat).not.toMatch(/NaN|Infinity|undefined/);
      parse(flat);
    }
  });
});
