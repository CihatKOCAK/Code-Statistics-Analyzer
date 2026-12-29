import type { Palette } from './styles.js';
import type { Statistics } from './types.js';

export function plainText(value: string) {
  return value.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\uFFFE\uFFFF]/gu, '');
}

export function xml(value: string) {
  return plainText(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

// Each label gets its own clipped viewport, even if a fallback font is wider than expected.
export function label(value: string, width: number, size: number, bold = false) {
  let units = 0;
  let fitted = '';
  for (const char of value) {
    units += /[iljft. ]/.test(char)
      ? 0.35
      : /[a-z0-9]/.test(char)
        ? 0.58
        : /[A-VX-Z]/.test(char)
          ? 0.74
          : 1;
    if ((units + 1) * size > width) {
      fitted += '…';
      break;
    }
    fitted += char;
  }
  return `<svg width="${width}" height="${size + 8}" overflow="hidden"><text y="${size}" font-size="${size}" font-weight="${bold ? 600 : 400}">${xml(fitted)}</text></svg>`;
}

export const number = new Intl.NumberFormat('en-US').format;

export const coordinate = (value: number) => Math.round(value * 100) / 100;

// Group by source lines once so all charts use identical ranks and colors.
export function languageShares(stats: Statistics, { accent, colors }: Palette) {
  const rows = stats.languages
    .filter((l) => l.code > 0)
    .sort((a, b) => b.code - a.code || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const languages =
    rows.length <= 6
      ? rows
      : [
          ...rows.slice(0, 5),
          {
            name: 'Other',
            code: rows.slice(5).reduce((sum, l) => sum + l.code, 0),
          },
        ];
  return languages.map(({ name, code }, i) => {
    const fraction = code / stats.code;
    return {
      name,
      code,
      fraction,
      share: fraction < 0.001 ? '&lt;0.1%' : `${(100 * fraction).toFixed(1)}%`,
      color: i === 0 ? accent : colors[i - 1],
    };
  });
}

type Shares = ReturnType<typeof languageShares>;

export function distribution(languages: Shares, code: number, width: number, theme: Palette) {
  const { muted, border } = theme;
  if (!languages.length) {
    return {
      height: 38,
      svg: `<rect width="${width}" height="10" rx="5" fill="${border}"/>
    <text y="34" font-size="13" fill="${muted}">No source lines detected</text>`,
    };
  }
  const columns = width >= 500 ? 3 : 2;
  const cell = Math.floor((width + 24) / columns);
  const segments = [];
  const legend = [];
  let start = 0;
  for (const [i, language] of languages.entries()) {
    const { color, share } = language;
    segments.push(`<rect x="${start}" width="${language.code}" height="10" fill="${color}"/>`);
    start += language.code;
    legend.push(`<g transform="translate(${(i % columns) * cell} ${21 + Math.floor(i / columns) * 26})">
      <circle cx="5" cy="8.5" r="4.5" fill="${color}"/>
      <g transform="translate(16 0)">${label(language.name, cell - 90, 13)}</g>
      <text x="${cell - 24}" y="13" font-size="12" text-anchor="end" fill="${muted}">${share}</text>
    </g>`);
  }
  return {
    height: 38 + Math.floor((languages.length - 1) / columns) * 26,
    svg: `<clipPath id="bar"><rect width="${width}" height="10" rx="5"/></clipPath>
    <g clip-path="url(#bar)">
      <svg width="${width}" height="10" viewBox="0 0 ${code} 10" preserveAspectRatio="none">
        ${segments.join('\n        ')}
      </svg>
    </g>
    ${legend.join('\n    ')}`,
  };
}

type Metric = { id: string; label: string; value: number };

// Keep complete counts visible even for very large portfolios.
function fitCount(digits: string, width: number, preferred: number) {
  return coordinate(Math.min(preferred, width / (0.72 * digits.length)));
}

export function metricStrip(
  rows: Metric[],
  width: number,
  theme: Palette,
  compact: boolean,
): { height: number; svg: string } {
  const { accent, border, muted, text } = theme;
  const gap = compact ? 0 : 10;
  const cell = Math.floor((width + gap) / rows.length) - gap;
  const height = compact ? 44 : 68;
  const size = Math.min(
    ...rows.map((row) => fitCount(number(row.value), cell - 12, compact ? 23 : 24)),
  );
  // Wrap very large counts instead of shrinking all values to unreadable text.
  if (size < 14 && rows.length > 1) {
    const mid = Math.floor(rows.length / 2);
    const first = metricStrip(rows.slice(0, mid), width, theme, compact);
    const last = metricStrip(rows.slice(mid), width, theme, compact);
    return {
      height: first.height + 10 + last.height,
      svg: `${first.svg}\n    <g transform="translate(0 ${first.height + 10})">${last.svg}</g>`,
    };
  }
  const parts = rows.map(({ id, label, value }, i) => {
    const digits = number(value);
    const caption = id === 'repositories' ? (cell < 100 ? 'Repos' : 'Repositories') : label;
    const panel = compact
      ? i
        ? `<path d="M0 3v37" stroke="${border}"/>`
        : ''
      : `<rect width="${cell}" height="${height}" rx="10" fill="${accent}" fill-opacity=".075"/>`;
    return `<g transform="translate(${i * (cell + gap)} 0)" text-anchor="middle">${panel}
      <text x="${cell / 2}" y="${compact ? 21 : 32}" font-size="${size}" font-weight="700" fill="${id === 'code' ? accent : text}">${digits}</text>
      <text x="${cell / 2}" y="${compact ? 41 : 53}" font-size="${cell < 108 ? 10.5 : 12}" fill="${muted}">${caption}</text>
    </g>`;
  });
  return { height, svg: parts.join('\n    ') };
}

export function languageRing(
  languages: Shares,
  total: number | undefined,
  width: number,
  theme: Palette,
) {
  const { accent, muted, border, background } = theme;
  const diameter = Math.min(180, 2 * Math.floor(width * 0.21));
  const stroke = Math.round(diameter / 10);
  const radius = (diameter - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const height = Math.max(diameter, languages.length * 24);
  const left = diameter + Math.round(width * 0.07);
  const legendWidth = width - left;
  const rowHeight = Math.min(30, height / Math.max(1, languages.length));
  const arcs = [];
  const dividers = [];
  const legend = [];
  let offset = 0;
  const counts = total !== undefined && legendWidth >= 260;
  const track = legendWidth >= 390 ? legendWidth - (counts ? 294 : 208) : 0;
  for (const [index, { name, code, fraction, share, color }] of languages.entries()) {
    // Dash lengths use the original fractions, independently of displayed rounding.
    arcs.push(
      `<circle r="${radius}" stroke="${color}" stroke-dasharray="${coordinate(fraction * length)} ${coordinate(length)}" stroke-dashoffset="${-coordinate(offset * length)}"/>`,
    );
    if (languages.length > 1)
      dividers.push(
        `<path d="M${radius - stroke / 2} 0h${stroke}" stroke="${background}" stroke-width="2" transform="rotate(${coordinate(offset * 360)})"/>`,
      );
    offset += fraction;
    const top = (height - languages.length * rowHeight) / 2 + index * rowHeight;
    const digits = number(code);
    const detail = [];
    if (track)
      detail.push(
        `<rect x="142" y="-3" width="${track}" height="6" rx="3" fill="${border}"/>`,
        `<rect x="142" y="-3" width="${coordinate(track * fraction)}" height="6" rx="3" fill="${color}"/>`,
      );
    if (counts)
      detail.push(
        `<text x="${legendWidth - 68}" y="5" font-size="${fitCount(digits, 72, 13)}" fill="${muted}" text-anchor="end">${digits}</text>`,
      );
    legend.push(`<g transform="translate(${left} ${top + rowHeight / 2})">
      <circle r="4.5" cx="5" fill="${color}"/>
      <g transform="translate(18 -8)">${label(name, track ? 112 : legendWidth - (counts ? 160 : 77), 13)}</g>
      ${detail.map((element) => `${element}\n      `).join('')}<text x="${legendWidth}" y="5" font-size="13" font-weight="600" text-anchor="end">${share}</text>
    </g>`);
  }
  if (!languages.length) {
    arcs.push(`<circle r="${radius}" stroke="${border}"/>`);
    legend.push(
      `<text x="${left}" y="${height / 2 + 4}" font-size="12" fill="${muted}">No source lines detected</text>`,
    );
  }
  const digits = number(total ?? 0);
  const center =
    total !== undefined
      ? `<text y="3" font-weight="700" font-size="${fitCount(digits, diameter - stroke * 2 - 14, 32)}">${digits}</text>
      <text y="24" font-size="${diameter < 150 ? 11 : 13}" fill="${muted}">Lines of code</text>`
      : `<path d="M-9-7l-7 7 7 7M9-7l7 7-7 7M3-12l-6 24" stroke="${accent}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" fill="none"/>`;
  return {
    height,
    svg: `<g transform="translate(${diameter / 2} ${height / 2})" text-anchor="middle">
      <g transform="rotate(-90)" stroke-width="${stroke}" fill="none">
        ${[...arcs, ...dividers].join('\n        ')}
      </g>
      ${center}
    </g>
    ${legend.join('\n    ')}`,
  };
}
