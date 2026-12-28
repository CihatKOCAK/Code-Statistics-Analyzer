import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blameLines, checkHistory } from './blame.js';
import { collect } from './collect.js';
import { analyze, installScc } from './scc.js';
export function authorEmails(input) {
    const emails = input?.split(',').map((s) => s.trim().toLowerCase()) ?? [];
    if (!emails.length || emails.some((email) => !/^[^\s@<>]+@[^\s@<>]+$/.test(email)))
        throw new Error('Set CSA_AUTHOR_EMAILS to your comma-separated Git author emails.');
    return new Set(emails);
}
// scc reports per-file counts. When two authors share a file, the overlap
// between its code lines and the attributed lines can be a range.
export function codeBounds(lines, code, attributed) {
    return {
        minimum: Math.max(0, code - (lines - attributed)),
        maximum: Math.min(code, attributed),
    };
}
export async function contributions(paths, emails, signal = AbortSignal.timeout(20 * 60_000)) {
    if (!paths.length || !emails.size)
        throw new Error('Select a local repository and email.');
    const totals = {
        repositories: 0,
        files: 0,
        attributedLines: 0,
        nonblankLines: 0,
        code: { minimum: 0, maximum: 0 },
    };
    const roots = new Set();
    const temp = await mkdtemp(join(tmpdir(), 'csa-contributions-'));
    try {
        let scc;
        for (const path of paths) {
            signal.throwIfAborted();
            const root = await realpath(path);
            if (roots.has(root))
                throw new Error();
            roots.add(root);
            const work = await mkdtemp(join(temp, 'snapshot-'));
            try {
                await checkHistory(root, work, signal);
                const { revision, dir, cssSources } = await collect(root, work, signal);
                if (!revision)
                    throw new Error();
                scc ??= await installScc(temp, signal);
                const files = [];
                await analyze(scc, dir, signal, cssSources, files);
                const seen = new Set();
                for (const file of files) {
                    if (seen.has(file.path))
                        throw new Error();
                    seen.add(file.path);
                    if (!file.lines)
                        continue;
                    const { attributed, nonblank } = await blameLines(root, work, revision, file.path, file.lines, emails, signal);
                    if (!attributed)
                        continue;
                    totals.files++;
                    totals.attributedLines += attributed;
                    totals.nonblankLines += nonblank;
                    const bounds = codeBounds(file.lines, file.code, attributed);
                    totals.code.minimum += bounds.minimum;
                    totals.code.maximum += bounds.maximum;
                }
                totals.repositories++;
            }
            finally {
                await rm(work, { recursive: true, force: true, maxRetries: 3 });
            }
        }
        signal.throwIfAborted();
        return totals;
    }
    finally {
        await rm(temp, { recursive: true, force: true, maxRetries: 3 });
    }
}
export function contributionText(result) {
    const { minimum, maximum } = result.code;
    const code = minimum === maximum ? String(minimum) : `${minimum}–${maximum}`;
    return [
        `Repositories reviewed: ${result.repositories}`,
        `Files with attributed lines: ${result.files}`,
        `Lines last modified by the selected authors: ${result.attributedLines}`,
        `Nonblank attributed lines (including comments): ${result.nonblankLines}`,
        `Attributed code lines (bounds): ${code}`,
    ].join('\n');
}
