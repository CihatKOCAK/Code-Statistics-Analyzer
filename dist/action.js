import { appendFile } from 'node:fs/promises';
import { openCache } from './cache.js';
import { communitySelection, scanCommunity } from './community.js';
import { resolvePrivateAccess } from './private-scope.js';
import { emitReport, profileOptions } from './profile.js';
import { scanGitHub } from './scan.js';
function changes(period, comparison) {
    return comparison
        ? {
            [`${period}-baseline`]: comparison.date,
            [`${period}-change`]: comparison.lines,
            ...(comparison.percent !== null && { [`${period}-percent`]: comparison.percent }),
        }
        : {};
}
// GitHub maps JavaScript Action inputs to uppercase INPUT_* keys, retaining hyphens.
export async function runAction(env) {
    const input = (name) => env[`INPUT_${name.toUpperCase()}`]?.trim() || undefined;
    function flag(name) {
        const value = input(name)?.toLowerCase() ?? 'false';
        if (!['true', 'false'].includes(value))
            throw new Error(`Expected true or false for ${name}`);
        return value === 'true';
    }
    const workspace = env.GITHUB_WORKSPACE;
    const outputs = env.GITHUB_OUTPUT;
    const username = input('username');
    if (!workspace || !outputs || !username)
        throw new Error('Missing username or GitHub runner environment.');
    const includePrivate = flag('include-private');
    const allowPrivateStats = flag('allow-private-stats');
    if (includePrivate !== allowPrivateStats)
        throw new Error('Private profile output requires both include-private and allow-private-stats.');
    const token = input('token');
    const scope = input('private-scope');
    const selected = input('private-repositories');
    const credential = env['INPUT_PRIVATE-TOKEN'];
    if (!includePrivate && (scope || selected || credential))
        throw new Error('Private inputs require include-private.');
    if (credential && env.RUNNER_DEBUG === '1')
        throw new Error('Disable runner debug logging before accessing private repositories.');
    const access = includePrivate
        ? resolvePrivateAccess(scope, selected, credential, token)
        : undefined;
    const cacheDir = input('cache-dir');
    const cache = await openCache(workspace, cacheDir);
    const history = input('history');
    const filters = {
        includeForks: flag('include-forks'),
        includeArchived: flag('include-archived'),
        exclude: input('exclude')
            ?.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    };
    const update = flag('update-readme');
    const format = input('format') ?? 'svg';
    const selection = communitySelection(username, input('community-repositories'), input('community-author-emails'));
    if (selection && format === 'badge')
        throw new Error('Community contributions require the svg, json or text format.');
    if (selection && env.RUNNER_DEBUG === '1')
        throw new Error('Disable runner debug logging before matching community authors.');
    const extension = format === 'json' ? 'json' : format === 'text' ? 'txt' : 'svg';
    const output = input('output') ??
        (update && format === 'text' ? undefined : `profile/code-stats.${extension}`);
    const options = profileOptions({
        format,
        history: history
            ? {
                path: history,
                cacheDir,
                source: {
                    username,
                    ...filters,
                    includePrivate: !!access,
                    accessible: scope === 'accessible',
                },
            }
            : undefined,
        allowPrivateStats,
        output,
        readme: update ? (input('readme') ?? 'README.md') : undefined,
        theme: input('theme'),
        template: input('template'),
        title: input('title'),
        width: input('width'),
        metrics: input('metrics'),
        accent: input('accent'),
        background: input('background'),
        attribution: flag('attribution'),
    });
    const report = await scanGitHub(username, {
        token,
        ...(access && { privateAccess: access }),
        ...(cache && { cache }),
        ...filters,
    });
    const { analyzed, failed, excluded, code, files, comments, blanks, languages } = report;
    const counts = { analyzed, failed, excluded };
    const send = (values) => appendFile(outputs, Object.entries(values)
        .map(([k, v]) => `${k}=${v}\n`)
        .join(''));
    if (!report.complete) {
        if (access || report.includesPrivate) {
            await send({ complete: false, changed: false });
            throw new Error('Incomplete private scan. No profile files written.');
        }
        await send({ ...counts, complete: false, changed: false });
        const failures = report.failures.map((f) => `${f.name} (${f.stage})`).join(', ');
        throw new Error(`Incomplete scan. No files written. Failed repositories: ${failures}`);
    }
    // Keep attribution independent of owned totals, rankings, cache and history.
    // Finish both scans before writing any profile file.
    const community = selection
        ? await scanCommunity(selection).catch(async () => {
            await send({ complete: false, changed: false });
            throw new Error('Incomplete community scan. No profile files written.');
        })
        : undefined;
    const { changed, growth } = await emitReport(workspace, community ? { ...report, community } : report, options);
    await send({
        ...counts,
        ...(community && {
            'community-repositories': community.repositories,
            'community-attributed-lines': community.attributedLines,
            'community-code-min': community.code.minimum,
            'community-code-max': community.code.maximum,
        }),
        ...changes('weekly', growth?.weekly),
        ...changes('monthly', growth?.monthly),
        ...(cache && { 'cache-hits': cache.hits }),
        complete: true,
        changed,
        code,
        files,
        comments,
        blanks,
        languages: languages.length,
    });
}
