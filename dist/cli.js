#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { openCache } from './cache.js';
import { authorEmails, contributions, contributionText } from './contributions.js';
import { resolvePrivateAccess } from './private-scope.js';
import { emitReport, profileOptions } from './profile.js';
import { renderJson, scan, scanGitHub } from './scan.js';
import { templateNames, themeNames } from './styles.js';
const usage = [
    'csa contributions <git-root> [...] [--format text|json] uses CSA_AUTHOR_EMAILS',
    '  Local full clones only. Reports last-touch attribution separately from repository totals.',
    'csa scan <git-root> [...]                         (default json)',
    'csa github --username <login>                    (default text)',
    '  [--include-forks] [--include-archived] [--exclude <name>] (repeatable)',
    '  [--include-private] reads CSA_PRIVATE_TOKEN for personal private repositories',
    '  [--private-scope selected|accessible] selected requires CSA_PRIVATE_REPOSITORIES',
    '    accessible adds the top 100 private projects by code, or public only without a token',
    '  [--allow-private-stats] required for files, CI or redirected private results',
    'The scan and github commands accept:',
    '  --cache-dir <workspace-relative directory>  (never caches private GitHub scans)',
    '  --history <workspace-relative .json file>    (record daily totals and show changes)',
    '  --format json|text|badge|svg  --output <file>  --readme <file>',
    `  --theme ${themeNames.join('|')}  (card or badge, default light)`,
    `  --template ${templateNames.join('|')}  (SVG card only, default classic)`,
    '  --title <text>  --width 360..1000  --attribution',
    '  --accent <#RRGGBB>  --background <#RRGGBB>',
    '  --metrics code,repositories,files,languages,distribution,growth',
    'Set GITHUB_TOKEN for authenticated public API discovery. Use -- before paths beginning with -.',
].join('\n');
async function main() {
    const { values, positionals: [command, ...paths], } = parseArgs({
        allowPositionals: true,
        options: {
            username: { type: 'string' },
            'include-forks': { type: 'boolean' },
            'include-archived': { type: 'boolean' },
            'include-private': { type: 'boolean' },
            'private-scope': { type: 'string' },
            'allow-private-stats': { type: 'boolean' },
            'cache-dir': { type: 'string' },
            history: { type: 'string' },
            exclude: { type: 'string', multiple: true },
            help: { type: 'boolean', short: 'h' },
            format: { type: 'string' },
            output: { type: 'string' },
            readme: { type: 'string' },
            theme: { type: 'string' },
            template: { type: 'string' },
            title: { type: 'string' },
            width: { type: 'string' },
            attribution: { type: 'boolean' },
            accent: { type: 'string' },
            background: { type: 'string' },
            metrics: { type: 'string' },
        },
    });
    if (values.help) {
        console.log(usage);
        return;
    }
    if (command === 'contributions') {
        const format = values.format ?? 'text';
        if (!paths.length ||
            !['text', 'json'].includes(format) ||
            Object.keys(values).some((key) => key !== 'format'))
            throw new Error(usage);
        const emails = authorEmails(process.env.CSA_AUTHOR_EMAILS);
        const totals = await contributions(paths, emails).catch(() => {
            throw new Error('Incomplete attribution. Check full Git history, distinct local roots, scc and scan limits.');
        });
        console.log(format === 'json' ? JSON.stringify(totals, null, 2) : contributionText(totals));
        return;
    }
    const { username, 'include-forks': includeForks, 'include-archived': includeArchived, 'include-private': includePrivate, 'private-scope': scope, 'allow-private-stats': allowPrivateStats, 'cache-dir': cacheDir, history, exclude, format, ...display } = values;
    const local = command === 'scan';
    if ((scope !== undefined && !includePrivate) ||
        (local
            ? !paths.length ||
                username ||
                includeForks ||
                includeArchived ||
                exclude ||
                includePrivate ||
                allowPrivateStats
            : command !== 'github' || paths.length || !username || (allowPrivateStats && !includePrivate)))
        throw new Error(usage);
    const token = process.env.GITHUB_TOKEN;
    const credential = process.env.CSA_PRIVATE_TOKEN;
    const privateRequested = includePrivate && (scope !== 'accessible' || !!credential);
    const options = profileOptions({
        ...display,
        history: history === undefined
            ? undefined
            : {
                path: history,
                cacheDir,
                source: local
                    ? { paths }
                    : {
                        username: username,
                        includeForks,
                        includeArchived,
                        exclude,
                        includePrivate: privateRequested,
                        accessible: scope === 'accessible',
                    },
            },
        allowPrivateStats,
        format: format ?? (local ? 'json' : 'text'),
    });
    if (privateRequested &&
        !allowPrivateStats &&
        (options.output ||
            options.readme ||
            options.history ||
            !process.stdout.isTTY ||
            process.env.CI ||
            process.env.GITHUB_ACTIONS)) {
        throw new Error('Private statistics require --allow-private-stats outside an interactive preview.');
    }
    const access = includePrivate
        ? resolvePrivateAccess(scope, process.env.CSA_PRIVATE_REPOSITORIES, credential, token)
        : undefined;
    const cache = await openCache(process.cwd(), cacheDir);
    const report = local
        ? await scan(paths, 0, undefined, cache)
        : await scanGitHub(username, {
            token,
            cache,
            privateAccess: access,
            includeForks,
            includeArchived,
            exclude,
        });
    if (!report.complete) {
        process.exitCode = 1;
        process.stderr.write(access ? 'Incomplete private scan. No profile was generated.\n' : renderJson(report));
        return;
    }
    if (cache)
        console.error(`Cache hits: ${cache.hits}`);
    const { content } = await emitReport(process.cwd(), report, options, local);
    if (!options.output && !options.readme)
        process.stdout.write(content);
}
main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
