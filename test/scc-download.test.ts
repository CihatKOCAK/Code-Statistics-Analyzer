import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { installScc } from '../src/scc.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stream(interrupted: boolean) {
  const chunk = new Uint8Array(1024 * 1024);
  let bytesRead = 0;
  return new Response(
    new ReadableStream({
      pull(controller) {
        if (interrupted && bytesRead > 0) throw new Error('sensitive stream details');
        controller.enqueue(chunk);
        bytesRead += chunk.length;
        if (bytesRead > 16 * 1024 * 1024) controller.close();
      },
    }),
  );
}

it.each([
  [
    'transport failure',
    async () => {
      throw new Error('sensitive network details');
    },
  ],
  ['HTTP error', async () => new Response('private details', { status: 503 })],
  ['missing body', async () => new Response(null)],
  ['interrupted stream', async () => stream(true)],
  ['oversized stream', async () => stream(false)],
])('leaves no scc archive or executable after a download failure (%s)', async (_, respond) => {
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(new AbortController().signal);
  vi.stubEnv('CSA_SCC_ARCHIVE', undefined);
  vi.stubGlobal('fetch', vi.fn(respond));
  const dir = await mkdtemp(join(tmpdir(), 'csa-download-'));
  try {
    await expect(installScc(dir, new AbortController().signal)).rejects.toThrow(
      /^Could not obtain the scc release archive\.$/,
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(await readdir(dir)).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
