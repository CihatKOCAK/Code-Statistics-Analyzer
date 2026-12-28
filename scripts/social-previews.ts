import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { destination } from '../src/output.ts';
import { renderCard } from '../src/render.ts';
import { palette, themeNames } from '../src/styles.ts';
import { sample } from './sample.ts';

// Regenerate the two source PNGs on demand. The Pages build needs no browser.
const folder = 'assets/social';
function svgUrl(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const card = renderCard(sample, {
  template: 'dashboard',
  width: 520,
  theme: 'ocean',
  title: 'Code statistics · Sample data',
});
const themes = (['dusk', 'light'] as const).map((theme) => {
  const { background, accent } = palette({ theme });
  return `<div style="--bg:${background};--accent:${accent}"><svg><use href="#mark"/></svg>${theme}</div>`;
});
const swatches = themeNames.map((theme) => `<i style="--swatch:${palette({ theme }).accent}"></i>`);
const html = readFileSync(`${folder}/previews.html`, 'utf8')
  .replace('{{stack}}', svgUrl(readFileSync(`${folder}/stack.svg`, 'utf8')))
  .replace('{{themes}}', themes.join(''))
  .replace('{{card}}', svgUrl(card))
  .replace('{{swatches}}', swatches.join(''));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 1270 },
    deviceScaleFactor: 2,
  });
  await page.setContent(html);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
  for (const name of ['repository', 'generator']) {
    const output = await destination(process.cwd(), `${folder}/${name}.png`);
    const png = await page.locator(`#${name}`).screenshot({ scale: 'css' });
    writeFileSync(output.path, png);
    console.log(`Wrote ${output.path} (${png.length} bytes)`);
  }
} finally {
  await browser.close();
}
