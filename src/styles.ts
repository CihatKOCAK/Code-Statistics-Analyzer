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
  ocean: {
    text: '#edfaff',
    muted: '#9fbdcd',
    border: '#294656',
    background: '#071e2c',
    accent: '#5de5dd',
    positive: '#89e5a1',
    negative: '#ff9899',
    colors: ['#699aff', '#ffbd75', '#c59bff', '#fa829f', '#63879d'],
  },
  dusk: {
    text: '#faf4ff',
    muted: '#c3b3d8',
    border: '#443552',
    background: '#20182f',
    accent: '#ccb0ff',
    positive: '#72e7c0',
    negative: '#ff9bac',
    colors: ['#ff889e', '#ffcb83', '#66d5c2', '#85afff', '#897799'],
  },
  sand: {
    text: '#37271e',
    muted: '#735d4d',
    border: '#e4d6c4',
    background: '#fff9ef',
    accent: '#a94020',
    positive: '#13714e',
    negative: '#b82646',
    colors: ['#df9328', '#268780', '#5565b0', '#ce668b', '#ac9b89'],
  },
  forest: {
    text: '#123a30',
    muted: '#46685c',
    border: '#cbded4',
    background: '#f2faf5',
    accent: '#076952',
    positive: '#05723b',
    negative: '#af314e',
    colors: ['#65b391', '#d79c28', '#577bd5', '#cb6c71', '#879f9c'],
  },
};

export type Theme = keyof typeof themes;
export const themeNames = Object.keys(themes) as Theme[];
export const templateNames = ['classic', 'compact', 'dashboard'] as const;
export type Template = (typeof templateNames)[number];

export function parseTheme(value: string): Theme {
  if (!themeNames.includes(value as Theme))
    throw new Error(`Expected a theme from ${themeNames.join(', ')}.`);
  return value as Theme;
}

export function parseTemplate(value: string): Template {
  if (!templateNames.includes(value as Template))
    throw new Error(`Expected a template from ${templateNames.join(', ')}.`);
  return value as Template;
}

export interface PaletteOptions {
  theme?: Theme;
  accent?: string;
  background?: string;
}

export function palette({ theme = 'light', accent, background }: PaletteOptions) {
  for (const color of [accent, background]) {
    if (color !== undefined && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)))
      throw new Error('Expected a #RRGGBB color.');
  }
  const base = themes[parseTheme(theme)];
  return { ...base, accent: accent ?? base.accent, background: background ?? base.background };
}

export type Palette = ReturnType<typeof palette>;
