import { isUtf8 } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
const start = '<!-- CODE-STATS:START -->';
const end = '<!-- CODE-STATS:END -->';
function updateReadme(original, content) {
    const first = original.indexOf(start);
    const last = original.indexOf(end);
    const marker = /<!--\s*CODE-STATS\s*:/gi;
    if (first < 0 || last < first || original.match(marker)?.length !== 2 || marker.test(content)) {
        throw new Error(`README requires exactly one ordered pair of ${start} and ${end}`);
    }
    const prefix = original.slice(0, first + start.length);
    const newline = original.match(/\r\n?|\n/)?.[0] ?? '\n';
    const body = content.replace(/[\r\n]+$/, '').replace(/\r\n?|\n/g, newline);
    return prefix + newline + body + newline + original.slice(last);
}
function imageLink(readme, output) {
    const path = relative(dirname(readme), output)
        .split(sep)
        .map((part) => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
        .join('/');
    return `![Code Statistics](${path.startsWith('../') ? '' : './'}${path})`;
}
// Apply the same path rules on all runners, including Windows device names and NTFS streams.
const reserved = /^(?:\.git|git~\d+)$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)|[. ]$|[\p{Cc}<>:"|?*]/iu;
export async function destination(root, name) {
    const parts = name.split(/[\\/]/);
    if (parts[0] === '.')
        parts.shift();
    if (!parts.length ||
        parts.some((part) => !part || reserved.test(part.normalize('NFKC').replace(/\p{Cf}/gu, '')))) {
        throw new Error('Expected a safe workspace-relative file path');
    }
    let path = root;
    let stat;
    for (const part of parts) {
        path = join(path, part);
        stat = await lstat(path).catch((error) => {
            if (error.code !== 'ENOENT')
                throw error;
            return undefined;
        });
        if (stat?.isSymbolicLink()) {
            throw new Error('Symlinks are not allowed in workspace paths');
        }
    }
    if (stat && (!stat.isFile() || stat.nlink !== 1)) {
        throw new Error('Expected a regular file without hardlinks');
    }
    return { path, stat };
}
export async function writeOutputs(root, options) {
    const output = options.output === undefined ? undefined : await destination(root, options.output);
    const readme = options.readme === undefined ? undefined : await destination(root, options.readme);
    const changes = new Map();
    if (readme) {
        if (!readme.stat)
            throw new Error('README does not exist');
        if (readme.stat.size > 16 * 1024 * 1024)
            throw new Error('README exceeds 16 MiB');
        if (output &&
            (output.path.normalize().toLowerCase() === readme.path.normalize().toLowerCase() ||
                (output.stat?.dev === readme.stat.dev && output.stat.ino === readme.stat.ino))) {
            throw new Error('Output and README paths must be distinct');
        }
        let body = options.content;
        if (options.image) {
            if (!output)
                throw new Error('Embedding an image requires an output path');
            body = imageLink(readme.path, output.path);
        }
        const bytes = await readFile(readme.path);
        if (!isUtf8(bytes))
            throw new Error('README must use UTF-8');
        const original = bytes.toString();
        const next = updateReadme(original, body);
        if (next !== original)
            changes.set(readme, next);
    }
    if (output &&
        (output.stat?.size !== Buffer.byteLength(options.content) ||
            !(await readFile(output.path)).equals(Buffer.from(options.content)))) {
        changes.set(output, options.content);
    }
    // Stage all changes before replacing either file. Publish the image before referencing it.
    const staged = new Map();
    try {
        for (const [target, content] of changes) {
            const dir = dirname(target.path);
            await mkdir(dir, { recursive: true });
            const temp = join(dir, `.csa-${randomUUID()}.tmp`);
            const file = await open(temp, 'wx', (target.stat?.mode ?? 0o666) & 0o777);
            staged.set(temp, target.path);
            try {
                await file.writeFile(content);
            }
            finally {
                await file.close();
            }
        }
        for (const [temp, path] of [...staged].reverse()) {
            await rename(temp, path);
            staged.delete(temp);
        }
    }
    finally {
        await Promise.all([...staged.keys()].map((path) => rm(path, { force: true })));
    }
    return changes.size > 0;
}
