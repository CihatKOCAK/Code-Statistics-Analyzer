import { DOMParser, onErrorStopParsing } from '@xmldom/xmldom';
import { afterEach, expect, it, vi } from 'vitest';
import { renderOverview } from '../generator/overview.js';
import { publicPreview } from '../generator/public-preview.js';
import { measured } from '../scripts/sample.js';
import { renderCard } from '../src/render.js';
import { templateNames } from '../src/styles.js';

const user = {
  login: 'Fixture-1',
  type: 'User',
  public_repos: 21,
  public_gists: 0,
  followers: 980,
  following: 12,
  repos_url: 'https://example.invalid/untrusted',
  total_private_repos: 27,
};
const profile = { kind: 'profile', repositories: 21, gists: 0, followers: 980, following: 12 };
const card = renderCard(measured, { template: 'dashboard', title: 'Example <&> 📚' });
const signal = new AbortController().signal;

function mock(first = Response.json(user), second = new Response(card)) {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  vi.stubGlobal('fetch', request);
  return request;
}

afterEach(() => vi.unstubAllGlobals());

it('uses only two fixed anonymous GitHub requests and returns only published counts', async () => {
  const request = mock();
  expect(await publicPreview(' @fixture-1 ', signal)).toEqual({
    kind: 'published',
    code: 128640,
    repositories: 32,
    files: 1248,
    languages: 7,
  });
  const options = {
    method: 'GET',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal,
  };
  expect(request.mock.calls).toEqual([
    [
      'https://api.github.com/users/fixture-1',
      { ...options, headers: { Accept: 'application/vnd.github+json' } },
    ],
    [
      'https://api.github.com/repos/fixture-1/fixture-1/contents/profile/code-stats.svg',
      {
        ...options,
        headers: { Accept: 'application/vnd.github.raw+json' },
      },
    ],
  ]);
});

it.each(templateNames)('keeps omitted counts absent for a %s card', async (template) => {
  const svg = renderCard(measured, { template, metrics: ['code', 'files'] });
  mock(Response.json(user), new Response(svg));
  expect(await publicPreview(user.login, signal)).toEqual({
    kind: 'published',
    code: 128640,
    files: 1248,
  });
});

it.each(templateNames)(
  'keeps personal counts separate from community bounds on %s cards',
  async (template) => {
    const community = { repositories: 1, files: 1, attributedLines: 2600, nonblankLines: 2400 };
    for (const [repositories, minimum, maximum] of [
      [1, 0, 0],
      [2, 1200, 1200],
      [10, 1240, 1500],
    ] as const) {
      const svg = renderCard(
        {
          ...measured,
          community: { ...community, repositories, code: { minimum, maximum } },
        },
        { template },
      );
      mock(Response.json(user), new Response(svg));
      expect(await publicPreview(user.login, signal)).toEqual({
        kind: 'published',
        code: 128640,
        repositories: 32,
        files: 1248,
        languages: 7,
      });
    }
  },
);

it('ignores only a final, correctly formatted community summary', async () => {
  const summary = 'Community contributions across 1 repo: 1–2 attributed code lines.';
  for (const suffix of [
    `${summary}, 900 languages`,
    summary.replace('1–2', '2–1'),
    summary.replace('1–2', '1,2'),
    `${summary} arbitrary text`,
  ]) {
    mock(Response.json(user), new Response(card.replace('</desc>', `, ${suffix}</desc>`)));
    expect(await publicPreview(user.login, signal)).toEqual(profile);
  }
});

it('recognizes the singular line count', async () => {
  const svg = renderCard(
    {
      ...measured,
      code: 1,
      growth: undefined,
      languages: [{ name: 'Go', code: 1, comments: 0, blanks: 0, files: 1 }],
    },
    { metrics: ['code'] },
  );
  mock(Response.json(user), new Response(svg));
  expect(await publicPreview(user.login, signal)).toEqual({ kind: 'published', code: 1 });
});

it('rejects invalid usernames before making any request', async () => {
  const request = mock();
  for (const login of [
    '',
    'user/name',
    'https://example.invalid',
    'a--b',
    'a?next=other',
    'a%2fb',
    'x'.repeat(40),
  ]) {
    await expect(publicPreview(login, signal)).rejects.toThrow(/^unavailable$/);
  }
  expect(request).not.toHaveBeenCalled();
});

it.each([
  [404, 'missing'],
  [403, 'rate'],
  [429, 'rate'],
  [500, 'unavailable'],
  [302, 'unavailable'],
] as const)(
  'maps profile status %i without disclosing response details',
  async (status, message) => {
    const request = mock(
      new Response('private response details', { status, headers: { Location: user.repos_url } }),
    );
    await expect(publicPreview(user.login, signal)).rejects.toThrow(new RegExp(`^${message}$`));
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it('validates the user identity, counters and response budget before fetching the card', async () => {
  for (const response of [
    Response.json({ ...user, login: 'someone-else' }),
    Response.json({ ...user, type: 'Organization' }),
    Response.json({ ...user, public_repos: -1 }),
    Response.json({ ...user, following: 1.5 }),
    Response.json({ ...user, followers: '42' }),
    Response.json({ ...user, public_gists: Number.MAX_SAFE_INTEGER }),
    Response.json({ ...user, extra: 'a'.repeat(32 * 1024) }),
    new Response('private error details'),
    new Response(new Uint8Array([255])),
  ]) {
    const request = mock(response);
    await expect(publicPreview(user.login, signal)).rejects.toThrow(/^unavailable$/);
    expect(request).toHaveBeenCalledTimes(1);
  }
});

it('falls back to the GitHub public overview when no usable renderer description exists', async () => {
  for (const response of [
    new Response(null, { status: 404 }),
    new Response(null, { status: 403 }),
    new Response(null, { status: 302, headers: { Location: user.repos_url } }),
    Response.json({ download_url: user.repos_url }),
    new Response(`<!-- ${card} -->`),
    new Response(card.replace('<desc>', '<desc><a href="https://example.invalid/">')),
    new Response(card.replace('128,640 lines', '1,28,640 lines')),
    new Response(card.replace('128,640 lines', '9,007,199,254,740,992 lines')),
    new Response(card.replace('1,248 source files', '-2 source files')),
    new Response(renderCard(measured, { metrics: ['languages'] })),
    new Response(card, { headers: { 'Content-Length': '9999999' } }),
    new Response(card + ' '.repeat(128 * 1024)),
  ]) {
    const request = mock(Response.json(user), response);
    expect(await publicPreview(user.login, signal)).toEqual(profile);
    expect(request).toHaveBeenCalledTimes(2);
  }
});

it('hides transport diagnostics and keeps a valid profile when only the card fails', async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new Error('transport details'))
    .mockResolvedValueOnce(Response.json(user))
    .mockRejectedValueOnce(new Error('transport details'));
  vi.stubGlobal('fetch', request);
  await expect(publicPreview(user.login, signal)).rejects.toThrow(/^unavailable$/);
  expect(await publicPreview(user.login, signal)).toEqual(profile);
});

it('rejects a timeout during the required profile lookup without requesting a card', async () => {
  const controller = new AbortController();
  const timeout = new DOMException('Timed out', 'TimeoutError');
  const request = vi.fn<typeof fetch>().mockImplementationOnce(async () => {
    controller.abort(timeout);
    throw timeout;
  });
  vi.stubGlobal('fetch', request);
  await expect(publicPreview(user.login, controller.signal)).rejects.toBe(timeout);
  expect(request).toHaveBeenCalledTimes(1);
});

it('keeps the validated profile when the optional card request times out', async () => {
  const controller = new AbortController();
  const timeout = new DOMException('Timed out', 'TimeoutError');
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(user))
    .mockImplementationOnce(async () => {
      controller.abort(timeout);
      throw timeout;
    });
  vi.stubGlobal('fetch', request);
  await expect(publicPreview(user.login, controller.signal)).resolves.toEqual(profile);
  expect(request).toHaveBeenCalledTimes(2);
});

it('respects cancellation before lookup and during the optional card request', async () => {
  const controller = new AbortController();
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(user))
    .mockImplementationOnce(async () => {
      controller.abort();
      return new Response(card);
    });
  vi.stubGlobal('fetch', request);
  await expect(publicPreview(user.login, AbortSignal.abort())).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(request).not.toHaveBeenCalled();
  await expect(publicPreview(user.login, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(request).toHaveBeenCalledTimes(2);
});

it.each(templateNames)('renders only available facts in a localized %s overview', (template) => {
  const title = 'A & B </title><script>example</script>';
  const settings = {
    title,
    template,
    width: 360,
    theme: 'ocean' as const,
    metrics: ['code'],
    attribution: true,
  };
  const parser = new DOMParser({ onError: onErrorStopParsing });
  for (const tr of [true, false]) {
    const overview = renderOverview(
      { ...profile, kind: 'profile', followers: 0 },
      user.login,
      settings,
      tr,
    );
    const xml = parser.parseFromString(overview.svg, 'image/svg+xml');
    expect(xml.documentElement?.getAttribute('height')).toBe(String(overview.height));
    expect(xml.getElementsByTagName('script')).toHaveLength(0);
    expect(xml.getElementsByTagName('title')[0]?.textContent).toBe(title);
    expect(xml.documentElement?.getAttribute('width')).toBe('360');
    const desc = xml.getElementsByTagName('desc')[0]?.textContent;
    expect(desc).toBe(overview.description);
    expect(desc).toContain(tr ? 'Takipçi 0' : 'Followers 0');
    expect(desc).not.toMatch(/Kod satırı|Lines of code/);
    const { svg, description, height } = renderOverview(
      { kind: 'published', code: 0, files: 12 },
      user.login,
      { ...settings, width: 880, attribution: false },
      tr,
    );
    const card = parser.parseFromString(svg, 'image/svg+xml');
    expect(card.documentElement?.getAttribute('height')).toBe(String(height));
    expect(card.getElementsByTagName('desc')[0]?.textContent).toBe(description);
    expect(card.getElementsByTagName('desc')[0]?.textContent).toBe(
      tr
        ? '@Fixture-1 · Yayımlanan kart, Kod satırı 0, Dosya 12'
        : '@Fixture-1 · Published card, Lines of code 0, Files 12',
    );
    expect(svg).not.toContain('Generated by');
  }
});
