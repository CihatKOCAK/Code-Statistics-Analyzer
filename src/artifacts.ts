import { createHash } from 'node:crypto';
import { posix } from 'node:path';

// Published distribution bytes, independent of filenames and repository owners.
const vendorDigests = new Set([
  // vanilla-tilt@1.7.2, package/dist/vanilla-tilt.js
  '4f6aa5bea0c672ff2e641532ca2083b0d68a6a1a6f36e928396d0e3dcb9110cf',
]);

export function isVendoredScript(bytes: Buffer, digests: ReadonlySet<string> = vendorDigests) {
  return digests.has(createHash('sha256').update(bytes).digest('hex'));
}

export function linksSiblingMap(css: string, bytes: Buffer) {
  const tail = bytes.subarray(-2048).toString().trimEnd();
  const match = /\/\*#\s*sourceMappingURL=([^*\r\n]+)\*\/$/.exec(tail);
  return match?.[1]?.trim() === `${posix.basename(css)}.map`;
}

// Read metadata from Git only. Never resolve a filesystem path or URL supplied by a map.
export function mappedSource(css: string, bytes: Buffer): string | undefined {
  let map: unknown;
  try {
    map = JSON.parse(bytes.toString());
  } catch {
    return;
  }
  if (!map || typeof map !== 'object') return;
  const { version, file, sources, sourceRoot, mappings } = map as Record<string, unknown>;
  if (
    version !== 3 ||
    file !== posix.basename(css) ||
    (sourceRoot !== undefined && sourceRoot !== '') ||
    !Array.isArray(sources) ||
    sources.length !== 1 ||
    typeof mappings !== 'string' ||
    !mappings.trim()
  )
    return;
  for (const extension of ['.scss', '.sass', '.less']) {
    const candidate = css.slice(0, -4) + extension;
    if (sources[0] === posix.basename(candidate)) return candidate;
  }
}
