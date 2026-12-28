import { number } from '../src/layout.ts';
import { profileLogin } from './workflow.ts';

export type PublicPreview =
  | { kind: 'profile'; repositories: number; followers: number; following: number; gists: number }
  | { kind: 'published'; code: number; repositories?: number; files?: number; languages?: number };

// The two endpoints are fixed. Never follow links supplied by an API response or a card.
async function readPublic(path: string, signal: AbortSignal, raw = false) {
  signal.throwIfAborted();
  const response = await fetch(`https://api.github.com${path}`, {
    method: 'GET',
    headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal,
  }).catch(() => {
    signal.throwIfAborted();
    throw new Error('unavailable');
  });
  // Check the decoded byte stream as well as any advertised length.
  const limit = raw ? 128 * 1024 : 32 * 1024;
  const { status, body } = response;
  if (
    status !== 200 ||
    response.redirected ||
    !body ||
    Number(response.headers.get('content-length')) > limit
  ) {
    await body?.cancel().catch(() => {});
    if (status === 404) throw new Error('missing');
    if (status === 403 || status === 429) throw new Error('rate');
    throw new Error('unavailable');
  }
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) throw new Error();
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    await reader.cancel().catch(() => {});
    signal.throwIfAborted();
    throw new Error('unavailable');
  }
}

function count(value: unknown, limit = 2_147_483_647) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > limit)
    throw new Error('unavailable');
  return value;
}

function overview(text: string, login: string): PublicPreview {
  const data = JSON.parse(text);
  if (
    data?.type !== 'User' ||
    typeof data.login !== 'string' ||
    data.login.toLowerCase() !== login.toLowerCase()
  )
    throw new Error('unavailable');
  return {
    kind: 'profile',
    repositories: count(data.public_repos),
    followers: count(data.followers),
    following: count(data.following),
    gists: count(data.public_gists),
  };
}

// Match the renderer's introductory text only. Never hand a remote SVG to a DOM,
// an image element or a download. Counts here are publisher claims, not a new scan.
function published(text: string): PublicPreview | undefined {
  const desc =
    /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="(\d{3,4})" height="(\d{1,5})"(?: data-template="(?:compact|dashboard)")? viewBox="0 0 \1 \2" role="img">\r?\n {2}<title>[^<]{0,1200}<\/title>\r?\n {2}<desc>([^<]{1,4096})<\/desc>/.exec(
      text,
    )?.[3];
  if (!desc || !text.trimEnd().endsWith('</svg>')) return;
  const fields = desc.split(', ');
  const head = /^([\d,]{1,21}) (lines?) of source code$/.exec(fields.shift() ?? '');
  if (!head?.[1]) return;
  const code = count(Number(head[1].replaceAll(',', '')), Number.MAX_SAFE_INTEGER);
  if (head[1] !== number(code) || head[2] !== (code === 1 ? 'line' : 'lines')) return;

  const result: PublicPreview = { kind: 'published', code };
  for (const [key, label] of [
    ['repositories', 'repositories analyzed'],
    ['files', 'source files'],
    ['languages', 'languages'],
  ] as const) {
    const field = fields[0];
    if (!field?.endsWith(` ${label}`)) continue;
    const value = count(Number(field.split(' ')[0]?.replaceAll(',', '')));
    if (field !== `${number(value)} ${label}`) return;
    result[key] = value;
    fields.shift();
  }
  // Community attribution is a separate trailing summary, never part of the owner's counts.
  const last = fields.at(-1);
  if (last?.startsWith('Community contributions ')) {
    const bounds =
      /^Community contributions across (?:1 repo|(?:[2-9]|10) repos): ([\d,]{1,13})(?:–([\d,]{1,13}))? attributed code lines\.$/.exec(
        last,
      );
    if (!bounds?.[1]) return;
    const minimum = Number(bounds[1].replaceAll(',', ''));
    if (number(minimum) !== bounds[1]) return;
    if (bounds[2]) {
      const maximum = Number(bounds[2].replaceAll(',', ''));
      if (maximum <= minimum || number(maximum) !== bounds[2]) return;
    }
    fields.pop();
  }
  // Distribution and growth labels can follow these counts. Ignore their text.
  if (
    fields.some(
      (field) =>
        field !== 'No source lines detected' &&
        !field.endsWith('%') &&
        !field.startsWith('Weekly change '),
    )
  )
    return;
  return result;
}

export async function publicPreview(login: string, signal: AbortSignal): Promise<PublicPreview> {
  const user = profileLogin(login);
  if (!user) throw new Error('unavailable');
  const text = await readPublic(`/users/${user}`, signal);
  let profile: PublicPreview;
  try {
    profile = overview(text, user);
  } catch {
    // JSON parser errors may contain response data.
    throw new Error('unavailable');
  }
  try {
    const path = `/repos/${user}/${user}/contents/profile/code-stats.svg`;
    const card = await readPublic(path, signal, true);
    return published(card) ?? profile;
  } catch {
    // The deadline can expire after we have a valid profile. Only the card
    // is optional. Explicit cancellation must still stop the entire lookup.
    if (signal.reason?.name !== 'TimeoutError') signal.throwIfAborted();
    return profile;
  }
}
