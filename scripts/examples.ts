import { mkdirSync, writeFileSync } from 'node:fs';
import { type RenderOptions, renderBadge, renderCard } from '../src/render.ts';
import type { Statistics } from '../src/types.js';
import { measured, sample } from './sample.ts';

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

preview('growth-light', measured, { theme: 'light' });
preview('growth-dark', measured, { theme: 'dark' });
preview('compact-dusk', measured, { template: 'compact', theme: 'dusk', width: 420 });
preview('dashboard-ocean', measured, { template: 'dashboard', theme: 'ocean', width: 880 });
