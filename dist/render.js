const themes = {
    light: {
        text: '#162235',
        muted: '#516175',
        border: '#d6deea',
        background: '#ffffff',
        accent: '#2557ce',
        colors: ['#009884', '#ef9724', '#9461dd', '#e35878', '#8c9aad'],
    },
    dark: {
        text: '#eff5ff',
        muted: '#aabbd1',
        border: '#2c3b54',
        background: '#101a2b',
        accent: '#80adff',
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
const font = 'system-ui, -apple-system, Segoe UI, Arial, sans-serif';
export function renderText(stats, local = false) {
    validate(stats);
    const lines = stats.code === 1 ? 'line' : 'lines';
    const repos = stats.analyzed === 1 ? 'repository' : 'repositories';
    if (local)
        return `Local scan found ${number(stats.code)} ${lines} of source code across ${number(stats.analyzed)} ${repos}.`;
    const scope = stats.includesPrivate ? 'selected' : 'public';
    return `My ${scope} repositories contain ${number(stats.code)} ${lines} of source code across ${number(stats.analyzed)} ${repos}.`;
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
  <title>${digits} lines of source code</title>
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
const allMetrics = ['code', 'repositories', 'files', 'languages', 'distribution'];
export function renderCard(stats, options = {}) {
    validate(stats);
    const { width = 560, title = 'Code statistics', metrics = allMetrics } = options;
    if (!Number.isInteger(width) || width < 360 || width > 1000)
        throw new Error('Expected width of 360–1000 px.');
    if (!metrics.length ||
        new Set(metrics).size !== metrics.length ||
        metrics.some((id) => !allMetrics.includes(id))) {
        throw new Error(`Choose distinct metrics from ${allMetrics.join(', ')}.`);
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
    if (options.attribution) {
        parts.push(`<path d="M0 ${y - 6}h${inner}" stroke="${border}"/>`, `<text y="${y + 18}" font-size="12" fill="${muted}">Generated by Code Statistics Analyzer</text>`);
        y += 38;
    }
    const height = pad + y;
    const description = [
        ...(hero ? [`${number(stats.code)} lines of source code`] : []),
        ...rows.map((row) => `${number(row.value)} ${row.label.toLowerCase()}`),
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
