import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorEmails, contributions } from './contributions.js';
import { run, runRemote } from './process.js';
const project = /^([a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38})\/[a-z\d._-]{1,100}$/i;
export function communitySelection(username, repositories, emails) {
    if (repositories === undefined && emails === undefined)
        return;
    const names = repositories?.split(',').map((name) => name.trim().toLowerCase()) ?? [];
    if (!names.length ||
        names.length > 10 ||
        new Set(names).size !== names.length ||
        names.some((name) => {
            const owner = project.exec(name)?.[1];
            return !owner || owner === username.toLowerCase() || /(?:\.git|\.)$/.test(name);
        }))
        throw new Error('Select 1–10 distinct public owner/repo projects owned by other accounts.');
    return { repositories: names, emails: authorEmails(emails) };
}
// Never use a URL from a response, follow a renamed repository, or send a token.
async function publicBranch(name, signal) {
    const response = await fetch(`https://api.github.com/repos/${name}`, {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    });
    if (response.status !== 200) {
        await response.body?.cancel();
        throw new Error();
    }
    const repo = await response.json();
    if (repo.full_name?.toLowerCase() !== name ||
        repo.private !== false ||
        repo.visibility !== 'public' ||
        repo.disabled !== false ||
        repo.archived !== false ||
        repo.fork !== false ||
        !Number.isSafeInteger(repo.size) ||
        repo.size < 0 ||
        repo.size > 256 * 1024 ||
        typeof repo.default_branch !== 'string' ||
        !repo.default_branch)
        throw new Error();
    return repo.default_branch;
}
export async function scanCommunity(selection, signal = AbortSignal.timeout(20 * 60_000)) {
    try {
        const root = await mkdtemp(join(tmpdir(), 'csa-community-'));
        try {
            const paths = [];
            for (const name of selection.repositories) {
                signal.throwIfAborted();
                const branch = await publicBranch(name, signal);
                const work = await mkdtemp(join(root, 'repo-'));
                await runRemote('community', work, signal, `https://github.com/${name}.git`);
                const path = join(work, 'history');
                const head = await run('git', ['symbolic-ref', 'HEAD'], path, signal);
                if (head.toString().trimEnd() !== `refs/heads/${branch}`)
                    throw new Error();
                paths.push(path);
            }
            // Use the same complete-history checks, source filters and bounds as the CLI.
            return await contributions(paths, selection.emails, signal);
        }
        finally {
            await rm(root, { recursive: true, force: true, maxRetries: 3 });
        }
    }
    catch {
        throw new Error('Incomplete community scan. No profile files written.');
    }
}
