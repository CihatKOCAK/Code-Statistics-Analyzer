import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect } from './collect.js';
import { discover } from './github.js';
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
    // A profile update changes its own HEAD. Publishing that SHA would force another commit.
    const data = includeRevisions
        ? report
        : {
            ...report,
            repositories: report.repositories.map(({ name, code }) => ({ name, code })),
        };
    return `${JSON.stringify(data, null, 2)}\n`;
}
export async function scan(sources, excluded = 0, signal = AbortSignal.timeout(20 * 60_000)) {
    if (!sources.length)
        throw new Error('No eligible repositories. No profile was generated.');
    const report = {
        complete: false,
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
    const root = await mkdtemp(join(tmpdir(), 'csa-'));
    try {
        const scc = await installScc(root, signal);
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
                const { dir, revision, cssSources } = await collect(source, work, deadline);
                stage = 'analysis';
                const result = await analyze(scc, dir, deadline, cssSources);
                deadline.throwIfAborted();
                let code = 0;
                for (const row of result) {
                    code += row.code;
                    add(report, row);
                    const total = languages.get(row.name);
                    if (total)
                        add(total, row);
                    else
                        languages.set(row.name, row);
                }
                report.repositories.push({ name, revision, code });
                report.analyzed++;
            }
            catch {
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
    report.languages = Array.from(languages.values()).sort((a, b) => b.code - a.code || compare(a.name, b.name));
    report.repositories.sort((a, b) => compare(a.name, b.name));
    report.failures.sort((a, b) => compare(a.name, b.name));
    report.complete = report.failed === 0;
    return report;
}
export async function scanGitHub(username, options = {}) {
    const signal = options.signal ?? AbortSignal.timeout(20 * 60_000);
    const { repositories, excluded } = await discover(username, { ...options, signal });
    return scan(repositories, excluded, signal);
}
