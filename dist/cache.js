import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { destination } from './output.js';
import { sccVersion } from './scc.js';
// Bump when file selection, artifact detection or scc options change.
export const measurementVersion = 1;
const maxBytes = 128 * 1024;
const fullRevision = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
function digest(value) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
// Detect corruption and stale results. Only restore caches from trusted writers.
function checksum(id, revision, rows) {
    return digest([
        measurementVersion,
        sccVersion,
        process.platform,
        process.arch,
        id,
        revision,
        rows,
    ]);
}
function validRows(rows) {
    if (!Array.isArray(rows) || rows.length > 1024)
        return false;
    const names = new Set();
    let files = 0;
    let lines = 0;
    for (const row of rows) {
        if (!row || typeof row !== 'object' || Object.keys(row).length !== 5)
            return false;
        const { name, files: count, code, comments, blanks } = row;
        if (typeof name !== 'string' ||
            !name.trim() ||
            name.length > 100 ||
            /\p{Cc}/u.test(name) ||
            names.has(name) ||
            ![count, code, comments, blanks].every((n) => Number.isSafeInteger(n) && n >= 0) ||
            count === 0)
            return false;
        names.add(name);
        files += count;
        lines += code + comments + blanks;
    }
    return files <= 50_000 && lines <= 256 * 1024 * 1024;
}
function entry(root, directory, id) {
    // Validate before any path normalization so traversal segments are visible.
    const dir = directory.replace(/[\\/]$/, '');
    if (!dir || dir === '.' || dir.length > 512)
        throw new Error('Invalid cache directory.');
    return destination(root, `${dir}/${digest(id)}.csa-cache.json`);
}
export function createCache(root, directory) {
    let hits = 0;
    return {
        get hits() {
            return hits;
        },
        async read(id, revision) {
            if (!fullRevision.test(revision))
                return;
            const { path, stat } = await entry(root, directory, id);
            if (!stat || stat.size > maxBytes)
                return;
            const data = await readFile(path, 'utf8');
            try {
                const cached = JSON.parse(data);
                if (validRows(cached?.rows) && cached.checksum === checksum(id, revision, cached.rows)) {
                    hits++;
                    return cached.rows;
                }
            }
            catch {
                // Truncated or malformed entries are misses.
            }
        },
        async write(id, revision, rows) {
            if (!fullRevision.test(revision) || !validRows(rows))
                return;
            const data = JSON.stringify({ checksum: checksum(id, revision, rows), rows });
            if (Buffer.byteLength(data) > maxBytes)
                return;
            const { path } = await entry(root, directory, id);
            const dir = dirname(path);
            await mkdir(dir, { recursive: true, mode: 0o700 });
            const temp = join(dir, `.csa-${randomUUID()}.tmp`);
            const file = await open(temp, 'wx', 0o600);
            try {
                try {
                    await file.writeFile(data);
                }
                finally {
                    await file.close();
                }
                await rename(temp, path);
            }
            catch (error) {
                await rm(temp, { force: true });
                throw error;
            }
        },
    };
}
// Reject a misconfigured workspace path before starting a potentially long scan.
export async function openCache(root, directory) {
    if (directory === undefined)
        return undefined;
    await entry(root, directory, '');
    return createCache(root, directory);
}
