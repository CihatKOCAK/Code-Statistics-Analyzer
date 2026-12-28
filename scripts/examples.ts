import { mkdirSync, writeFileSync } from 'node:fs';
import { recordHistory } from '../src/history.ts';
import { type RenderOptions, renderBadge, renderCard } from '../src/render.ts';
import type { Statistics } from '../src/types.js';

// Invented data for the README previews, independent of any GitHub account.
const sample: Statistics = {
  analyzed: 32,
  excluded: 4,
  failed: 0,
  files: 1248,
  code: 128640,
  comments: 12000,
  blanks: 8400,
  languages: [
    { name: 'TypeScript', files: 538, code: 54112, comments: 5500, blanks: 3200 },
    { name: 'Python', files: 320, code: 30128, comments: 2300, blanks: 1800 },
    { name: 'JavaScript', files: 155, code: 18300, comments: 1800, blanks: 1200 },
    { name: 'Go', files: 120, code: 12240, comments: 900, blanks: 1000 },
    { name: 'CSS', files: 78, code: 9088, comments: 700, blanks: 800 },
    { name: 'HTML', files: 26, code: 4160, comments: 600, blanks: 350 },
    { name: 'Shell', files: 11, code: 612, comments: 200, blanks: 50 },
  ],
};

mkdirSync('examples', { recursive: true });
const title = 'Code statistics · Sample data';
function preview(file: string, stats: Statistics, options: RenderOptions) {
  writeFileSync(`examples/${file}.svg`, renderCard(stats, { title, ...options }));
}
preview('card-light', sample, { theme: 'light' });
preview('card-dark', sample, { theme: 'dark' });
preview('compact-sand', sample, { template: 'compact', theme: 'sand' });
preview('dashboard-forest', sample, { template: 'dashboard', theme: 'forest' });
writeFileSync('examples/badge.svg', renderBadge(sample));

// Synthetic Monday measurements include a decline and a flat week.
const totals = [
  102800,
  107100,
  106200,
  112400,
  115250,
  115250,
  119050,
  117840,
  122000,
  121200,
  125300,
  sample.code,
];
let series: string | undefined;
for (const [week, code] of totals.entries()) {
  const date = new Date(Date.UTC(2026, 0, 5 + week * 7)).toISOString().slice(0, 10);
  const { content, growth } = recordHistory(series, 'sample', { date, code });
  series = content;
  if (week === totals.length - 1) {
    const measured = { ...sample, growth };
    preview('growth-light', measured, { theme: 'light' });
    preview('growth-dark', measured, { theme: 'dark' });
    preview('compact-dusk', measured, { template: 'compact', theme: 'dusk', width: 420 });
    preview('dashboard-ocean', measured, { template: 'dashboard', theme: 'ocean', width: 880 });
  }
}
