import { isUtf8 } from 'node:buffer';
import { lstat, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { isVendoredScript, linksSiblingMap, mappedSource } from './artifacts.js';
import { run, runRemote } from './process.js';
const MiB = 1024 * 1024;
const ignoredDirs = new Set([
    'node_modules',
    'bower_components',
    'vendor',
    'vendors',
    'third_party',
    'third-party',
    'external',
    'deps',
    'packages-cache',
    'pods',
    'carthage',
    '.venv',
    'venv',
    'site-packages',
    '.yarn',
    '.pnpm-store',
    '.gradle',
    '.terraform',
    '.dart_tool',
    '__pycache__',
    '.tox',
    '.cache',
    '.nuxt',
    '.next',
    '.svelte-kit',
    '.output',
    'dist',
    'out',
    'build',
    'coverage',
    'target',
    'obj',
    'bin',
    'generated',
    '__generated__',
    'gen',
    '.turbo',
    '.parcel-cache',
    '.angular',
    '.idea',
    '.vs',
    '.vscode',
    '.git',
    '.svn',
    '.hg',
]);
const artifacts = /(?:^|\.)(?:min|bundle|generated|designer|g|gen|pb)\.|\.lockb?$|^(?:go\.sum|pnpm-lock\.ya?ml|gradle\.lockfile|(?:gradlew|mvnw)(?:\.cmd|\.bat)?|licen[cs]e|copying|notice|\.sccconfig|\.gitmodules)$/i;
const nonSource = /\.(?:map|snap|md|mdx|markdown|txt|text|rst|rtf|csv|tsv|json[5cl]?|svg|png|jpe?g|bmp|webp|gif|ico|mp[34]|webm|mov|avi|mkv|wav|ogg|pdf|woff2?|[ot]tf|zip|tgz|tar|gz|rar|7z|jar|exe|dll|class|pyc|wasm)$/i;
const unsafe = /[\\:\p{Cc}]|^\.{0,2}$|^\.git$|^git~\d+$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)|[. ]$/iu;
export function selectFiles(tree) {
    if (!isUtf8(tree))
        throw new Error('Unsupported Git path encoding.');
    const records = tree.toString().split('\0');
    if (records.pop() !== '' || records.length > 50_000)
        throw new Error('Invalid or oversized tree.');
    const selected = [];
    const maps = [];
    let bytes = 0;
    for (const record of records) {
        // Never materialize symlinks or gitlinks, even if they resemble source files.
        if (/^(120000 blob|160000 commit) /.test(record))
            continue;
        const match = /^100(?:644|755) blob ([0-9a-f]{40,64}) +(\d+)\t(.+)$/su.exec(record);
        if (!match)
            throw new Error('Unexpected Git entry.');
        const path = match[3];
        const parts = path.split('/');
        if (parts.some((p) => unsafe.test(p.normalize('NFKC').replace(/\p{Cf}/gu, '')))) {
            throw new Error('Unsafe Git path.');
        }
        const name = parts.pop();
        if (parts.some((p) => ignoredDirs.has(p.toLowerCase())) || artifacts.test(name))
            continue;
        const size = Number(match[2]);
        const blob = { path, id: match[1], size };
        if (path.endsWith('.css.map') && size <= MiB)
            maps.push(blob);
        if (nonSource.test(name))
            continue;
        bytes += size;
        if (size > 16 * MiB || bytes > 256 * MiB)
            throw new Error('Source byte limit exceeded.');
        selected.push(blob);
    }
    // Only inspect companion maps for selected stylesheets, within a separate metadata budget.
    const styles = new Set(selected.filter((f) => f.path.endsWith('.css')).map((f) => f.path));
    let budget = 8 * MiB;
    for (const map of maps) {
        if (map.size <= budget && styles.has(map.path.slice(0, -4))) {
            selected.push(map);
            budget -= map.size;
        }
    }
    return selected;
}
function remote(repo) {
    // The API's clone_url, browser redirects, and user-supplied remotes are never used.
    return `https://github.com/${repo.owner}/${repo.name}.git`;
}
async function openGit(gitDir, work, signal) {
    if (!(await lstat(gitDir)).isDirectory())
        throw new Error('Expected a Git root.');
    return (args, input) => run('git', [`--git-dir=${gitDir}`, '-c', 'core.fsmonitor=false', ...args], work, signal, input);
}
function fullRevision(value) {
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value))
        throw new Error('Invalid Git revision.');
    return value;
}
// A cache hit still needs a fresh HEAD from the expected default branch.
export async function currentRevision(source, work, signal) {
    if (typeof source === 'string') {
        const git = await openGit(resolve(source, '.git'), work, signal);
        return fullRevision((await git(['rev-parse', '--verify', 'HEAD^{commit}'])).toString().trim());
    }
    if (source.private)
        throw new Error('Private repositories cannot use the cache.');
    const data = await runRemote('head', work, signal, remote(source));
    const [ref, head, extra] = data.toString().trimEnd().split(/\r?\n/);
    const [sha, target, suffix] = head?.split('\t') ?? [];
    if (ref !== `ref: refs/heads/${source.branch}\tHEAD` ||
        !sha ||
        target !== 'HEAD' ||
        extra !== undefined ||
        suffix !== undefined)
        throw new Error('Unexpected remote HEAD.');
    return fullRevision(sha);
}
// Only copy regular HEAD blobs into a fresh directory. No checkout, smudge filters,
// export-subst, executable bits, LFS downloads or submodule recursion.
export async function collect(source, work, signal, token) {
    if (typeof source !== 'string') {
        if (!!source.private !== !!token)
            throw new Error('Invalid repository credential selection.');
        await runRemote('clone', work, signal, remote(source), token);
    }
    const gitDir = typeof source === 'string' ? resolve(source, '.git') : join(work, 'objects.git');
    const git = await openGit(gitDir, work, signal);
    const dir = join(work, 'tree');
    await mkdir(dir);
    const head = await git(['rev-parse', '--verify', 'HEAD^{commit}']).catch(async () => {
        // A genuinely unborn branch has a symbolic HEAD and no refs.
        await git(['symbolic-ref', 'HEAD']);
        if ((await git(['for-each-ref', '--count=1'])).length)
            throw new Error('Missing HEAD.');
        // A server can also advertise a dangling HEAD. Verify that there are really no refs.
        if (typeof source !== 'string') {
            const refs = await runRemote('refs', work, signal, remote(source), token);
            if (refs.length)
                throw new Error('Remote has no usable default branch.');
        }
        return null;
    });
    const cssSources = new Map();
    if (!head)
        return { dir, revision: null, cssSources };
    if (typeof source !== 'string' &&
        (await git(['symbolic-ref', 'HEAD'])).toString().trimEnd() !== `refs/heads/${source.branch}`) {
        throw new Error('Default branch changed during discovery.');
    }
    const revision = fullRevision(head.toString().trim());
    const files = selectFiles(await git(['ls-tree', '-rzl', '--full-tree', revision]));
    const linked = new Set();
    let index = 0;
    while (index < files.length) {
        const start = index;
        let size = 0;
        while (index < files.length && size < 8 * MiB && index - start < 1000) {
            size += files[index++].size;
        }
        const batch = files.slice(start, index);
        const data = await git(['cat-file', '--batch'], batch.map((file) => `${file.id}\n`).join(''));
        let offset = 0;
        for (const file of batch) {
            signal.throwIfAborted();
            const header = `${file.id} blob ${file.size}\n`;
            if (data.toString('ascii', offset, offset + header.length) !== header)
                throw new Error('Unexpected Git blob.');
            offset += header.length;
            const bytes = data.subarray(offset, offset + file.size);
            offset += file.size;
            if (data[offset++] !== 10)
                throw new Error('Truncated Git blob.');
            if (bytes.subarray(0, 80).toString().startsWith('version https://git-lfs.github.com/spec/'))
                continue;
            if (file.path.endsWith('.css.map')) {
                // Maps always come after source files. They never enter the scc tree.
                const css = file.path.slice(0, -4);
                if (linked.has(css)) {
                    const source = mappedSource(css, bytes);
                    if (source)
                        cssSources.set(css, source);
                }
                continue;
            }
            if (file.path.endsWith('.css') && linksSiblingMap(file.path, bytes))
                linked.add(file.path);
            if (/\.[cm]?js$/i.test(file.path) && isVendoredScript(bytes))
                continue;
            const path = join(dir, file.path);
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
        }
        if (offset !== data.length)
            throw new Error('Unexpected Git batch data.');
    }
    return { dir, revision, cssSources };
}
