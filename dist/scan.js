import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { collect, currentRevision } from './collect.js';
import { discover, privateRepositoryLimit } from './github.js';
import { analyze, installScc, sccVersion } from './scc.js';
function add(total, values) {
    total.files += values.files;
    total.code += values.code;
    total.comments += values.comments;
    total.blanks += values.blanks;
}
function compare(a, b) {
    return a === b ? 0 : a < b ? -1 : 1;
}
export function renderJson(report, includeRevisions = true) {
    if (report.includesPrivate) {
        return `${JSON.stringify({ ...report, repositories: [], failures: [] }, null, 2)}\n`;
    }
    // A profile update changes its own HEAD. Publishing that SHA would force another commit.
    const data = includeRevisions
        ? report
        : {
            ...report,
            repositories: report.repositories.map(({ name, code }) => ({ name, code })),
        };
    return `${JSON.stringify(data, null, 2)}\n`;
}
export async function scan(sources, excluded = 0, signal = AbortSignal.timeout(20 * 60_000), cache) {
    const roots = new Set();
    for (const source of sources) {
        if (typeof source !== 'string')
            continue;
        signal.throwIfAborted();
        // Leave missing or inaccessible roots to the per-repository failure handler.
        const root = await realpath(resolve(source)).catch(() => resolve(source));
        if (roots.has(root))
            throw new Error('Duplicate local repository. Specify each Git root only once.');
        roots.add(root);
    }
    return scanSources(sources, excluded, signal, cache);
}
async function scanSources(sources, excluded, signal, cache, privateToken) {
    if (!sources.length)
        throw new Error('No eligible repositories. No profile was generated.');
    const includesPrivate = sources.some((s) => typeof s !== 'string' && s.private);
    const aggregateOnly = privateToken !== undefined || includesPrivate;
    const report = {
        complete: false,
        ...(includesPrivate && { includesPrivate: true }),
        engine: `scc ${sccVersion}`,
        analyzed: 0,
        excluded,
        failed: 0,
        files: 0,
        code: 0,
        comments: 0,
        blanks: 0,
        languages: [],
        repositories: [],
        failures: [],
    };
    const languages = new Map();
    const privateResults = [];
    function include(rows) {
        report.analyzed++;
        for (const row of rows) {
            add(report, row);
            const total = languages.get(row.name);
            if (total)
                add(total, row);
            else
                languages.set(row.name, { ...row });
        }
    }
    const root = await mkdtemp(join(tmpdir(), 'csa-'));
    try {
        let scc;
        for (const [index, source] of sources.entries()) {
            signal.throwIfAborted();
            const name = typeof source === 'string' ? `local-${index + 1}` : `${source.owner}/${source.name}`;
            const work = await mkdtemp(join(root, 'repo-'));
            let stage = 'collection';
            try {
                if (typeof source !== 'string' && source.sizeKiB > 256 * 1024) {
                    stage = 'repository size limit';
                    throw new Error();
                }
                const deadline = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
                const isPrivate = typeof source !== 'string' && source.private;
                const store = isPrivate ? undefined : cache;
                const id = typeof source === 'string' ? `local:${resolve(source)}` : `github:${name.toLowerCase()}`;
                // Never use stale counts when HEAD cannot be confirmed. Try a fresh clone instead.
                let revision = store
                    ? await currentRevision(source, work, deadline).catch(() => null)
                    : null;
                let result = store && revision ? await store.read(id, revision).catch(() => undefined) : undefined;
                if (!result) {
                    deadline.throwIfAborted();
                    const snapshot = await collect(source, work, deadline, isPrivate ? privateToken : undefined);
                    // HEAD may have advanced between the remote probe and the clone.
                    revision = snapshot.revision;
                    if (revision === null) {
                        // Collection verified an unborn HEAD with no refs. There are no blobs to measure.
                        result = [];
                    }
                    else {
                        stage = 'engine setup';
                        scc ??= await installScc(root, signal);
                        stage = 'analysis';
                        result = await analyze(scc, snapshot.dir, deadline, snapshot.cssSources);
                        deadline.throwIfAborted();
                        if (store)
                            await store.write(id, revision, result).catch(() => { });
                    }
                }
                deadline.throwIfAborted();
                const code = result.reduce((sum, row) => sum + row.code, 0);
                if (isPrivate) {
                    privateResults.push({ name: name.toLowerCase(), code, rows: result });
                }
                else {
                    include(result);
                    if (!aggregateOnly)
                        report.repositories.push({ name, revision, code });
                }
            }
            catch (error) {
                if (stage === 'engine setup')
                    throw error;
                if (!aggregateOnly)
                    report.failures.push({ name, stage });
                report.failed++;
            }
            finally {
                await rm(work, { recursive: true, force: true, maxRetries: 3 });
            }
        }
    }
    finally {
        await rm(root, { recursive: true, force: true, maxRetries: 3 });
    }
    signal.throwIfAborted();
    // Only measured source lines determine the private ranking. Public projects never compete.
    privateResults.sort((a, b) => b.code - a.code || compare(a.name, b.name));
    for (const [index, result] of privateResults.entries()) {
        if (index < privateRepositoryLimit)
            include(result.rows);
        else
            report.excluded++;
    }
    report.languages = Array.from(languages.values()).sort((a, b) => b.code - a.code || compare(a.name, b.name));
    report.repositories.sort((a, b) => compare(a.name, b.name));
    report.failures.sort((a, b) => compare(a.name, b.name));
    report.complete = report.failed === 0;
    return report;
}
export async function scanGitHub(username, options = {}) {
    const signal = options.signal ?? AbortSignal.timeout(20 * 60_000);
    const { repositories, excluded } = await discover(username, { ...options, signal });
    try {
        return await scanSources(repositories, excluded, signal, options.cache, options.privateAccess?.token);
    }
    catch (error) {
        // Even a filesystem cleanup error can contain a private source path.
        if (options.privateAccess)
            throw new Error('Private scan could not finish. No profile was generated.');
        throw error;
    }
}
