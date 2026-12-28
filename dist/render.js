const themes = {
    light: {
        text: '#162235',
        muted: '#516175',
        border: '#d6deea',
        background: '#ffffff',
        accent: '#2557ce',
        positive: '#007557',
        negative: '#b43647',
        colors: ['#009884', '#ef9724', '#9461dd', '#e35878', '#8c9aad'],
    },
    dark: {
        text: '#eff5ff',
        muted: '#aabbd1',
        border: '#2c3b54',
        background: '#101a2b',
        accent: '#80adff',
        positive: '#56dbb3',
        negative: '#ff98a2',
        colors: ['#37d8b7', '#ffc066', '#bc95ff', '#ff809c', '#7285a0'],
    },
};
function palette({ theme = 'light', accent, background }) {
    if (theme !== 'light' && theme !== 'dark')
        throw new Error('Expected a light or dark theme.');
    for (const color of [accent, background]) {
        if (color !== undefined && !/^#[0-9a-f]{6}$/i.test(color))
            throw new Error('Expected a #RRGGBB color.');
    }
    const base = themes[theme];
    return { ...base, accent: accent ?? base.accent, background: background ?? base.background };
}
function validate(stats) {
    if (stats.failed !== 0)
        throw new Error('Cannot render an incomplete scan.');
    const counts = [stats.analyzed, stats.files, stats.code, ...stats.languages.map((l) => l.code)];
    if (counts.some((n) => !Number.isSafeInteger(n) || n < 0))
        throw new Error('Invalid scan counts.');
    if (stats.languages.reduce((total, l) => total + l.code, 0) !== stats.code) {
        throw new Error('Language counts do not match total lines of code.');
    }
    if (stats.growth && stats.growth.points.at(-1)?.code !== stats.code)
        throw new Error('History does not match the current total.');
}
function xml(value) {
    return value
        .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\uFFFE\uFFFF]/gu, '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');
}
// Each label gets its own clipped viewport, even if a fallback font is wider than expected.
function label(value, width, size, bold = false) {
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
const number = new Intl.NumberFormat('en-US').format;
const lineCount = (count) => `${number(count)} ${count === 1 ? 'line' : 'lines'}`;
const font = 'system-ui, -apple-system, Segoe UI, Arial, sans-serif';
const signed = new Intl.NumberFormat('en-US', {
    signDisplay: 'exceptZero',
    maximumFractionDigits: 2,
}).format;
function describeChange(name, change) {
    if (!change)
        return `${name} change unavailable.`;
    const percent = change.percent === null ? '' : ` (${signed(change.percent)}%)`;
    const unit = Math.abs(change.lines) === 1 ? 'line' : 'lines';
    return `${name} change ${signed(change.lines)} ${unit}${percent} since ${change.date}.`;
}
function summary({ weekly, monthly }) {
    return `${describeChange('Weekly', weekly)} ${describeChange('Monthly', monthly)}`;
}
export function renderText(stats, local = false) {
    validate(stats);
    const repos = stats.analyzed === 1 ? 'repository' : 'repositories';
    const scope = stats.includesPrivate ? 'selected' : 'public';
    const subject = local ? 'Local scan found' : `My ${scope} repositories contain`;
    const sentence = `${subject} ${lineCount(stats.code)} of source code across ${number(stats.analyzed)} ${repos}.`;
    return stats.growth ? `${sentence} ${summary(stats.growth)}` : sentence;
}
export function renderBadge(stats, options = {}) {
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
function distribution(stats, width, { accent, colors, muted, border }) {
    const rows = stats.languages
        .filter((l) => l.code > 0)
        .sort((a, b) => b.code - a.code || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    if (!rows.length) {
        return {
            height: 38,
            svg: `<rect width="${width}" height="10" rx="5" fill="${border}"/>
    <text y="34" font-size="13" fill="${muted}">No source lines detected</text>`,
        };
    }
    const languages = rows.length <= 6
        ? rows
        : [
            ...rows.slice(0, 5),
            {
                name: 'Other',
                code: rows.slice(5).reduce((sum, l) => sum + l.code, 0),
            },
        ];
    const columns = width >= 500 ? 3 : 2;
    const cell = Math.floor((width + 24) / columns);
    const segments = [];
    const legend = [];
    let start = 0;
    for (const [i, language] of languages.entries()) {
        const fraction = language.code / stats.code;
        const share = fraction < 0.001 ? '&lt;0.1%' : `${(100 * fraction).toFixed(1)}%`;
        const color = i === 0 ? accent : colors[i - 1];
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
      <svg width="${width}" height="10" viewBox="0 0 ${stats.code} 10" preserveAspectRatio="none">
        ${segments.join('\n        ')}
      </svg>
    </g>
    ${legend.join('\n    ')}`,
    };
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
const coordinate = (value) => Math.round(value * 100) / 100;
function growthChart({ points, weekly, monthly }, width, theme) {
    const { border, muted, background, accent } = theme;
    const first = points[0];
    const last = points.at(-1);
    if (!first || !last || points.length > 366)
        throw new Error('Invalid history length.');
    const samples = points.map(({ date, code }) => ({ when: Date.parse(date), code }));
    if (samples.some(({ code, when }, i) => !Number.isSafeInteger(code) ||
        code < 0 ||
        !Number.isFinite(when) ||
        (i > 0 && when <= (samples[i - 1]?.when ?? -Infinity))))
        throw new Error('Invalid history point.');
    const start = Date.parse(first.date);
    const end = Date.parse(last.date);
    const a = new Date(start).getUTCFullYear(), b = new Date(end).getUTCFullYear();
    const years = a === b ? String(b) : `${a}–${b}`;
    const parts = [
        `<path stroke="${border}" d="M0 0H${width}"/>`,
        `<text y="29" font-size="15" font-weight="600">Code growth</text>`,
        `<text x="${width}" y="29" font-size="12" fill="${muted}" text-anchor="end">${points.length === 1 ? fullDate(end) : `${points.length} snapshots · ${years}`}</text>`,
    ];
    let footer = 0;
    if (points.length === 1) {
        parts.push(`<circle cx="5" cy="55" r="4" fill="${accent}"/>`, `<text x="17" y="59" font-size="12" fill="${muted}">First snapshot · ${lineCount(last.code)}</text>`);
        footer = 81;
    }
    else {
        const codes = points.map((p) => p.code);
        let low = Math.min(...codes), high = Math.max(...codes);
        if (low === high) {
            const padding = Math.max(1, Math.round(low * 0.05));
            low = Math.max(0, low - padding);
            high = Math.min(Number.MAX_SAFE_INTEGER, high + padding);
        }
        const left = number(high).length * 7 + 9;
        const right = width - 7;
        const bottom = 154;
        const x = (date) => coordinate(left + ((date - start) / (end - start)) * (right - left));
        const y = (value) => coordinate(bottom - ((value - low) / (high - low)) * 98);
        const ticks = new Set([high, low + Math.round((high - low) / 2), low]);
        for (const tick of ticks) {
            parts.push(`<text x="${left - 10}" y="${y(tick) + 4}" font-size="11" fill="${muted}" text-anchor="end">${number(tick)}</text>`, `<path d="M${left} ${y(tick)}H${right}" stroke="${border}" stroke-dasharray="3 4"/>`);
        }
        // Plot elapsed UTC days, preserving the spacing between irregular observations.
        const line = samples.map(({ code, when }) => `${x(when)} ${y(code)}`).join('L');
        parts.push(`<linearGradient id="growth-fill" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="${accent}" stop-opacity=".24"/>
      <stop offset="1" stop-color="${accent}" stop-opacity=".015"/>
    </linearGradient>`, `<path d="M${line}V${bottom + 5}H${left}Z" fill="url(#growth-fill)"/>`, `<path d="M${line}" stroke="${accent}" stroke-linejoin="round" stroke-width="2.5" fill="none"/>`);
        let previousLabel = -Infinity;
        for (const { when, code } of samples) {
            const cx = x(when), cy = y(code);
            if (when === end) {
                parts.push(`<circle cx="${cx}" cy="${cy}" r="7" fill="${accent}" opacity=".18"/>`);
            }
            if (when === end || points.length <= (right - left) / 14) {
                parts.push(`<circle cx="${cx}" cy="${cy}" r="${when === end ? 4.5 : 3}" fill="${when === end ? accent : background}" stroke="${when === end ? background : accent}" stroke-width="1.7"><title>${fullDate(when)} · ${lineCount(code)}</title></circle>`);
            }
            if (when === start || when === end || (cx - previousLabel >= 72 && right - cx >= 80)) {
                const anchor = when === start ? 'start' : when === end ? 'end' : 'middle';
                parts.push(`<text x="${cx}" y="178" text-anchor="${anchor}" font-size="11" fill="${muted}">${shortDate(when)}</text>`);
                previousLabel = cx;
            }
        }
        footer = 203;
    }
    const half = width / 2;
    parts.push(`<path d="M${half} ${footer}v44" stroke="${border}"/>`);
    for (const [i, name, change] of [
        [0, 'Weekly', weekly],
        [1, 'Monthly', monthly],
    ]) {
        const x = i * (half + (width < 400 ? 12 : 20));
        const date = change ? ` · since ${shortDate(Date.parse(change.date))}` : '';
        const delta = change ? signed(change.lines) : 'No baseline';
        const percent = change && change.percent !== null ? `(${signed(change.percent)}%)` : '';
        const color = !change?.lines ? muted : change.lines > 0 ? theme.positive : theme.negative;
        const size = Math.min(change ? 18 : 14, (width - x - (i === 0 ? half : 0) - 10) / (0.66 * (delta + percent).length));
        parts.push(`<text x="${x}" y="${footer + 11}" font-size="12" fill="${muted}">${name}${date}</text>`, `<text x="${x}" y="${footer + 38}" fill="${color}" font-size="${coordinate(size)}" font-weight="600">${delta}<tspan dx="6" font-size="${coordinate(size * 0.8)}">${percent}</tspan></text>`);
    }
    return { height: footer + 44, svg: parts.join('\n    ') };
}
const allMetrics = ['code', 'repositories', 'files', 'languages', 'distribution'];
export function renderCard(stats, options = {}) {
    validate(stats);
    const availableMetrics = stats.growth ? [...allMetrics, 'growth'] : allMetrics;
    const { width = 560, title = 'Code statistics', metrics = availableMetrics } = options;
    if (!stats.growth && metrics.includes('growth'))
        throw new Error('The growth metric requires a history file.');
    if (!Number.isInteger(width) || width < 360 || width > 1000)
        throw new Error('Expected width of 360–1000 px.');
    if (!metrics.length ||
        new Set(metrics).size !== metrics.length ||
        metrics.some((id) => !availableMetrics.includes(id))) {
        throw new Error(`Choose distinct metrics from ${availableMetrics.join(', ')}.`);
    }
    const theme = palette(options);
    const { text, muted, border, background, accent } = theme;
    const pad = width < 460 ? 18 : 24;
    const inner = width - 2 * pad;
    const rows = [
        { id: 'repositories', label: 'Repositories analyzed', value: stats.analyzed },
        { id: 'files', label: 'Source files', value: stats.files },
        { id: 'languages', label: 'Languages', value: stats.languages.length },
    ].filter((row) => metrics.includes(row.id));
    const hero = metrics.includes('code');
    const split = hero && rows.length > 0;
    const narrow = split && width < 500;
    const parts = [
        `<path stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" d="M6 5l-5 6 5 6M18 5l5 6-5 6M14 2l-4 18"/>`,
        `<g transform="translate(34 0)">${label(title, inner - 34, 17, true)}</g>`,
    ];
    let y = 42;
    if (hero || rows.length) {
        const height = Math.max(hero ? 72 : 0, rows.length * 24);
        if (hero) {
            const digits = number(stats.code);
            const available = split ? inner / 2 - pad : inner;
            const size = Math.min(42, Math.floor(available / (0.65 * digits.length)));
            parts.push(`<text y="${y + 39}" font-size="${size}" font-weight="700" fill="${accent}">${digits}</text>`, `<text y="${y + 64}" font-size="14" fill="${muted}">Lines of code</text>`);
        }
        if (split)
            parts.push(`<path d="M${inner / 2} ${y}v${height}" stroke="${border}"/>`);
        const x = split ? inner / 2 + pad : 0;
        for (const [i, row] of rows.entries()) {
            const baseline = y + (height - rows.length * 24) / 2 + 17 + i * 24;
            const name = narrow && row.id === 'repositories' ? 'Repositories' : row.label;
            const digits = number(row.value);
            const available = inner - x - (narrow ? 89 : 149);
            const size = Math.min(14, Math.floor(available / (0.65 * digits.length)));
            parts.push(`<text x="${x}" y="${baseline}" font-size="${narrow ? 12 : 13}" fill="${muted}">${name}</text>`, `<text x="${inner}" y="${baseline}" text-anchor="end" font-size="${size}" font-weight="600">${digits}</text>`);
        }
        y += height + 22;
    }
    if (metrics.includes('distribution')) {
        const bar = distribution(stats, inner, theme);
        parts.push(`<g transform="translate(0 ${y})">\n    ${bar.svg}\n  </g>`);
        y += bar.height + 22;
    }
    const growth = metrics.includes('growth') ? stats.growth : undefined;
    if (growth) {
        const chart = growthChart(growth, inner, theme);
        parts.push(`<g transform="translate(0 ${y})">\n    ${chart.svg}\n  </g>`);
        y += chart.height + 22;
    }
    if (options.attribution) {
        parts.push(`<path d="M0 ${y - 6}h${inner}" stroke="${border}"/>`, `<text y="${y + 18}" font-size="12" fill="${muted}">Generated by Code Statistics Analyzer</text>`);
        y += 38;
    }
    const height = pad + y;
    const description = [
        ...(hero || growth ? [`${lineCount(stats.code)} of source code`] : []),
        ...rows.map((row) => `${number(row.value)} ${row.label.toLowerCase()}`),
        ...(growth ? [xml(summary(growth))] : []),
    ].join(', ');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <title>${xml(title.slice(0, 200))}</title>
  <desc>${description}</desc>
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="16" fill="${background}" stroke="${border}"/>
  <g transform="translate(${pad} ${pad})" font-family="${font}" fill="${text}">
  ${parts.join('\n  ')}
  </g>
</svg>\n`;
}
