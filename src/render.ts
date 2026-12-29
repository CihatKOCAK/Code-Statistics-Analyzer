import {
  coordinate,
  distribution,
  label,
  languageRing,
  languageShares,
  metricStrip,
  number,
  plainText,
  xml,
} from './layout.ts';
import {
  type Palette,
  type PaletteOptions,
  palette,
  parseTemplate,
  type Template,
} from './styles.ts';
import type { Change, CommunityTotals, Growth, Statistics } from './types.js';

export interface RenderOptions extends PaletteOptions {
  template?: Template;
  width?: number;
  title?: string;
  metrics?: string[];
  attribution?: boolean;
}

function validate(stats: Statistics) {
  if (stats.failed !== 0) throw new Error('Cannot render an incomplete scan.');
  const counts = [stats.analyzed, stats.files, stats.code, ...stats.languages.map((l) => l.code)];
  if (counts.some((n) => !Number.isSafeInteger(n) || n < 0))
    throw new Error('Invalid scan counts.');
  if (stats.languages.reduce((total, l) => total + l.code, 0) !== stats.code) {
    throw new Error('Language counts do not match total lines of code.');
  }
  if (stats.growth && stats.growth.points.at(-1)?.code !== stats.code)
    throw new Error('History does not match the current total.');
  if (stats.community) validateCommunity(stats.community);
}

export function validateCommunity(totals: CommunityTotals) {
  const {
    repositories,
    files,
    attributedLines,
    nonblankLines,
    code: { minimum, maximum },
  } = totals;
  if (
    [repositories, files, attributedLines, nonblankLines, minimum, maximum].some(
      (n) => !Number.isSafeInteger(n) || n < 0,
    ) ||
    !repositories ||
    repositories > 10 ||
    files > repositories * 50_000 ||
    attributedLines > repositories * 256 * 1024 * 1024 ||
    files > attributedLines ||
    (!files && attributedLines > 0) ||
    nonblankLines > attributedLines ||
    minimum > maximum ||
    maximum > attributedLines
  )
    throw new Error('Invalid community totals.');
}

function communitySummary({ repositories, code }: CommunityTotals) {
  const range =
    code.minimum === code.maximum
      ? number(code.minimum)
      : `${number(code.minimum)}–${number(code.maximum)}`;
  const projects = `${repositories} ${repositories === 1 ? 'repo' : 'repos'}`;
  return {
    range,
    projects,
    text: `Community contributions across ${projects}: ${range} attributed code lines.`,
  };
}

const lineCount = (count: number) => `${number(count)} ${count === 1 ? 'line' : 'lines'}`;
const font = 'system-ui, -apple-system, Segoe UI, Arial, sans-serif';

const signed = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 2,
}).format;

function describeChange(name: string, change: Change | null) {
  if (!change) return `${name} change unavailable.`;
  const percent = change.percent === null ? '' : ` (${signed(change.percent)}%)`;
  const unit = Math.abs(change.lines) === 1 ? 'line' : 'lines';
  return `${name} change ${signed(change.lines)} ${unit}${percent} since ${change.date}.`;
}

function summary({ weekly, monthly }: Growth) {
  return `${describeChange('Weekly', weekly)} ${describeChange('Monthly', monthly)}`;
}

export function renderText(stats: Statistics, local = false): string {
  validate(stats);
  const repos = stats.analyzed === 1 ? 'repository' : 'repositories';
  const scope = stats.includesPrivate ? 'selected' : 'public';
  const subject = local ? 'Local scan found' : `My ${scope} repositories contain`;
  const sentence = `${subject} ${lineCount(stats.code)} of source code across ${number(stats.analyzed)} ${repos}.`;
  return [
    sentence,
    stats.growth && summary(stats.growth),
    stats.community && communitySummary(stats.community).text,
  ]
    .filter(Boolean)
    .join(' ');
}

export function renderBadge(stats: Statistics, options: RenderOptions = {}): string {
  validate(stats);
  const { text, accent, border, background } = palette(options);
  const digits = number(stats.code);
  const width = 110 + digits.length * 7;
  const rgb = Number.parseInt(accent.slice(1), 16);
  const [r, g, b] = [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
  const ink = (299 * r + 587 * g + 114 * b) / 1000 > 145 ? '#101a2b' : '#ffffff';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="22" viewBox="0 0 ${width} 22" role="img">
  <title>${lineCount(stats.code)} of source code</title>
  <rect x=".5" y=".5" width="${width - 1}" height="21" rx="5" fill="${background}" stroke="${border}"/>
  <path fill="${accent}" d="M92 0H${width - 5}q5 0 5 5v12q0 5 -5 5H92Z"/>
  <g font-family="${font}" text-anchor="middle" font-size="11" font-weight="600">
    <text x="46" y="15" fill="${text}">lines of code</text>
    <text x="${(width + 92) / 2}" y="15" fill="${ink}">${digits}</text>
  </g>
</svg>\n`;
}

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
}).format;
const fullDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
}).format;
function growthChart(
  { points, weekly, monthly }: Growth,
  width: number,
  theme: Palette,
  compact = false,
) {
  const { border, muted, background, accent } = theme;
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length > 366) throw new Error('Invalid history length.');
  const samples = points.map(({ date, code }) => ({ when: Date.parse(date), code }));
  if (
    samples.some(
      ({ code, when }, i) =>
        !Number.isSafeInteger(code) ||
        code < 0 ||
        !Number.isFinite(when) ||
        (i > 0 && when <= (samples[i - 1]?.when ?? -Infinity)),
    )
  )
    throw new Error('Invalid history point.');
  const start = Date.parse(first.date);
  const end = Date.parse(last.date);
  const a = new Date(start).getUTCFullYear(),
    b = new Date(end).getUTCFullYear();
  const years = a === b ? String(b) : `${a}–${b}`;
  const parts = [
    `<path stroke="${border}" d="M0 0H${width}"/>`,
    `<text y="29" font-size="15" font-weight="600">Code growth</text>`,
    `<text x="${width}" y="29" font-size="12" fill="${muted}" text-anchor="end">${points.length === 1 ? fullDate(end) : `${points.length} snapshots · ${years}`}</text>`,
  ];
  let footer = 0;
  if (points.length === 1) {
    parts.push(
      `<circle cx="5" cy="55" r="4" fill="${accent}"/>`,
      `<text x="17" y="59" font-size="12" fill="${muted}">First snapshot · ${lineCount(last.code)}</text>`,
    );
    footer = 81;
  } else {
    const codes = points.map((p) => p.code);
    let low = Math.min(...codes),
      high = Math.max(...codes);
    if (low === high) {
      const padding = Math.max(1, Math.round(low * 0.05));
      low = Math.max(0, low - padding);
      high = Math.min(Number.MAX_SAFE_INTEGER, high + padding);
    }
    const left = number(high).length * 7 + 9;
    const right = width - 7;
    const plotHeight = compact ? 40 : 98;
    const bottom = (compact ? 46 : 56) + plotHeight;
    const x = (date: number) =>
      coordinate(left + ((date - start) / (end - start)) * (right - left));
    const y = (value: number) => coordinate(bottom - ((value - low) / (high - low)) * plotHeight);
    const ticks = compact ? [high, low] : new Set([high, low + Math.round((high - low) / 2), low]);
    for (const tick of ticks) {
      parts.push(
        `<text x="${left - 10}" y="${y(tick) + 4}" font-size="11" fill="${muted}" text-anchor="end">${number(tick)}</text>`,
        `<path d="M${left} ${y(tick)}H${right}" stroke="${border}" stroke-dasharray="3 4"/>`,
      );
    }
    // Plot elapsed UTC days, preserving the spacing between irregular observations.
    const line = samples.map(({ code, when }) => `${x(when)} ${y(code)}`).join('L');
    parts.push(
      `<linearGradient id="growth-fill" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="${accent}" stop-opacity=".24"/>
      <stop offset="1" stop-color="${accent}" stop-opacity=".015"/>
    </linearGradient>`,
      `<path d="M${line}V${bottom + 5}H${left}Z" fill="url(#growth-fill)"/>`,
      `<path d="M${line}" stroke="${accent}" stroke-linejoin="round" stroke-width="2.5" fill="none"/>`,
    );
    let previousLabel = -Infinity;
    for (const { when, code } of samples) {
      const cx = x(when),
        cy = y(code);
      if (when === end) {
        parts.push(`<circle cx="${cx}" cy="${cy}" r="7" fill="${accent}" opacity=".18"/>`);
      }
      if (when === end || (!compact && points.length <= (right - left) / 14)) {
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${when === end ? 4.5 : 3}" fill="${when === end ? accent : background}" stroke="${when === end ? background : accent}" stroke-width="1.7"><title>${fullDate(when)} · ${lineCount(code)}</title></circle>`,
        );
      }
      if (when === start || when === end || (cx - previousLabel >= 72 && right - cx >= 80)) {
        const anchor = when === start ? 'start' : when === end ? 'end' : 'middle';
        parts.push(
          `<text x="${cx}" y="${bottom + (compact ? 19 : 24)}" text-anchor="${anchor}" font-size="11" fill="${muted}">${shortDate(when)}</text>`,
        );
        previousLabel = cx;
      }
    }
    footer = bottom + (compact ? 34 : 49);
  }
  const half = width / 2;
  parts.push(`<path d="M${half} ${footer}v44" stroke="${border}"/>`);
  for (const [i, name, change] of [
    [0, 'Weekly', weekly],
    [1, 'Monthly', monthly],
  ] as const) {
    const x = i * (half + (width < 400 ? 12 : 20));
    const date = change ? ` · since ${shortDate(Date.parse(change.date))}` : '';
    const delta = change ? signed(change.lines) : 'No baseline';
    const percent = change && change.percent !== null ? `(${signed(change.percent)}%)` : '';
    const color = !change?.lines ? muted : change.lines > 0 ? theme.positive : theme.negative;
    const size = Math.min(
      change ? 18 : 14,
      (width - x - (i === 0 ? half : 0) - 10) / (0.66 * (delta + percent).length),
    );
    parts.push(
      `<text x="${x}" y="${footer + 11}" font-size="12" fill="${muted}">${name}${date}</text>`,
      `<text x="${x}" y="${footer + 38}" fill="${color}" font-size="${coordinate(size)}" font-weight="600">${delta}<tspan dx="6" font-size="${coordinate(size * 0.8)}">${percent}</tspan></text>`,
    );
  }
  return { height: footer + 44, svg: parts.join('\n    ') };
}

const allMetrics = ['code', 'repositories', 'files', 'languages', 'distribution'];

export function renderCard(stats: Statistics, options: RenderOptions = {}): string {
  return renderCardDetails(stats, options).svg;
}

// Return preview metadata alongside the image so the browser never has to parse the SVG.
export function renderCardDetails(stats: Statistics, options: RenderOptions = {}) {
  validate(stats);
  const availableMetrics = stats.growth ? [...allMetrics, 'growth'] : allMetrics;
  const {
    width = 560,
    title = 'Code statistics',
    metrics = availableMetrics,
    template = 'classic',
  } = options;
  if (!stats.growth && metrics.includes('growth'))
    throw new Error('The growth metric requires a history file.');
  if (!Number.isInteger(width) || width < 360 || width > 1000)
    throw new Error('Expected width of 360–1000 px.');
  if (
    !metrics.length ||
    new Set(metrics).size !== metrics.length ||
    metrics.some((id) => !availableMetrics.includes(id))
  ) {
    throw new Error(`Choose distinct metrics from ${availableMetrics.join(', ')}.`);
  }
  parseTemplate(template);
  const theme = palette(options);
  const { text, muted, border, background, accent } = theme;
  const growth = metrics.includes('growth') ? stats.growth : undefined;
  const shares = metrics.includes('distribution') ? languageShares(stats, theme) : undefined;
  const compact = template === 'compact';
  const dashboard = template === 'dashboard';
  const pad = compact ? 14 : width < 460 ? 18 : 24;
  const inner = width - 2 * pad;
  const gap = compact ? 14 : 22;
  const rows = [
    { id: 'repositories', label: 'Repositories analyzed', value: stats.analyzed },
    { id: 'files', label: 'Source files', value: stats.files },
    { id: 'languages', label: 'Languages', value: stats.languages.length },
  ].filter((row) => metrics.includes(row.id));
  const hero = metrics.includes('code');
  const icon = `<path stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M6 5l-5 6 5 6M18 5l5 6-5 6M14 2l-4 18"/>`;
  const heading = dashboard
    ? `<rect width="32" height="32" rx="9" fill="${accent}" fill-opacity=".13"/>
  <path d="M9 22v-7m7 7V9m7 13V12" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
  <g transform="translate(43 4)">${label(title, inner - 43, width < 400 ? 16 : 18, true)}</g>`
    : compact
      ? `<g transform="scale(.8)">${icon}</g>
  <g transform="translate(27 0)">${label(title, inner - 27, 15, true)}</g>`
      : `${icon}
  <g transform="translate(34 0)">${label(title, inner - 34, 17, true)}</g>`;
  const parts = [heading];
  let y = dashboard ? 54 : compact ? 30 : 42;
  function place(block: { svg: string; height: number }) {
    parts.push(`<g transform="translate(0 ${y})">\n    ${block.svg}\n  </g>`);
    y += block.height + gap;
  }

  if (template === 'classic' && (hero || rows.length)) {
    const split = hero && rows.length > 0;
    const narrow = split && width < 500;

    const height = Math.max(hero ? 72 : 0, rows.length * 24);
    if (hero) {
      const digits = number(stats.code);
      const available = split ? inner / 2 - pad : inner;
      const size = Math.min(42, Math.floor(available / (0.65 * digits.length)));
      parts.push(
        `<text y="${y + 39}" font-size="${size}" font-weight="700" fill="${accent}">${digits}</text>`,
        `<text y="${y + 64}" font-size="14" fill="${muted}">Lines of code</text>`,
      );
    }
    if (split) parts.push(`<path d="M${inner / 2} ${y}v${height}" stroke="${border}"/>`);
    const x = split ? inner / 2 + pad : 0;
    for (const [i, row] of rows.entries()) {
      const baseline = y + (height - rows.length * 24) / 2 + 17 + i * 24;
      const name = narrow && row.id === 'repositories' ? 'Repositories' : row.label;
      const digits = number(row.value);
      const available = inner - x - (narrow ? 89 : 149);
      const size = Math.min(14, Math.floor(available / (0.65 * digits.length)));
      parts.push(
        `<text x="${x}" y="${baseline}" font-size="${narrow ? 12 : 13}" fill="${muted}">${name}</text>`,
        `<text x="${inner}" y="${baseline}" text-anchor="end" font-size="${size}" font-weight="600">${digits}</text>`,
      );
    }
    y += height + 22;
  }
  // At wide sizes the dashboard can place a full timeline beside its language panel.
  const sideBySide = dashboard && shares && growth && growth.points.length > 1 && width >= 800;
  const panelWidth = sideBySide ? Math.floor((inner - 48) / 2) : inner;
  const top = y;
  if (dashboard && shares)
    place(languageRing(shares, hero ? stats.code : undefined, panelWidth, theme));
  if (template !== 'classic') {
    const totals =
      hero && !(dashboard && shares)
        ? [{ id: 'code', label: 'Lines of code', value: stats.code }, ...rows]
        : rows;
    if (totals.length) place(metricStrip(totals, panelWidth, theme, compact));
  }
  if (!dashboard && shares) place(distribution(shares, stats.code, inner, theme));
  if (growth) {
    const chart = growthChart(growth, panelWidth, theme, compact);
    if (sideBySide) {
      parts.push(
        `<g transform="translate(${inner - panelWidth} ${top})">\n    ${chart.svg}\n  </g>`,
      );
      y = Math.max(y, top + chart.height + gap);
    } else place(chart);
  }

  const community = stats.community && communitySummary(stats.community);
  if (community) {
    const { range, projects } = community;
    const size = Math.min(23, Math.floor((inner - 24) / (0.7 * range.length)));
    place({
      height: 94,
      svg: `<rect width="${inner}" height="94" rx="10" fill="${accent}" fill-opacity=".075"/>
    <text x="12" y="23" font-size="14" font-weight="600">Community contributions</text>
    <text x="${inner - 12}" y="23" font-size="13" fill="${muted}" text-anchor="end">${projects}</text>
    <text x="12" y="55" font-size="${size}" font-weight="700" fill="${accent}">${range}</text>
    <text x="12" y="78" font-size="13" fill="${muted}">Attributed code lines</text>`,
    });
  }
  if (options.attribution) {
    parts.push(
      `<path d="M0 ${y - 6}h${inner}" stroke="${border}"/>`,
      `<text y="${y + 18}" font-size="12" fill="${muted}">Generated by Code Statistics Analyzer</text>`,
    );
    y += 38;
  }
  const height = pad + y;
  const description = [
    ...(hero || growth ? [`${lineCount(stats.code)} of source code`] : []),
    ...rows.map((row) => `${number(row.value)} ${row.label.toLowerCase()}`),
    ...(shares && (template !== 'classic' || metrics.length === 1)
      ? shares.length
        ? shares.map(({ name, share }) => `${plainText(name.slice(0, 100))} ${share}`)
        : ['No source lines detected']
      : []),
    ...(growth ? [summary(growth)] : []),
    ...(community ? [community.text] : []),
  ].join(', ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"${template === 'classic' ? '' : ` data-template="${template}"`} viewBox="0 0 ${width} ${height}" role="img">
  <title>${xml(title.slice(0, 200))}</title>
  <desc>${xml(description)}</desc>
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="16" fill="${background}" stroke="${border}"/>
  <g transform="translate(${pad} ${pad})" font-family="${font}" fill="${text}">
  ${parts.join('\n  ')}
  </g>
</svg>\n`;
  return { svg, height, description };
}
