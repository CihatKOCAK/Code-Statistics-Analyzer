import { appendFile } from 'node:fs/promises';
import { emitReport, profileOptions } from './profile.js';
import { scanGitHub } from './scan.js';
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
    if (flag('include-private'))
        throw new Error('Only personal public repositories are supported.');
    const update = flag('update-readme');
    const format = input('format') ?? 'svg';
    const extension = format === 'json' ? 'json' : format === 'text' ? 'txt' : 'svg';
    const output = input('output') ??
        (update && format === 'text' ? undefined : `profile/code-stats.${extension}`);
    const options = profileOptions({
        format,
        output,
        readme: update ? (input('readme') ?? 'README.md') : undefined,
        theme: input('theme'),
        title: input('title'),
        width: input('width'),
        metrics: input('metrics'),
        accent: input('accent'),
        background: input('background'),
        attribution: flag('attribution'),
    });
    const report = await scanGitHub(username, {
        token: input('token'),
        includeForks: flag('include-forks'),
        includeArchived: flag('include-archived'),
        exclude: input('exclude')
            ?.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    });
    const { analyzed, failed, excluded, code, files, comments, blanks, languages } = report;
    const counts = { analyzed, failed, excluded };
    const send = (values) => appendFile(outputs, Object.entries(values)
        .map(([k, v]) => `${k}=${v}\n`)
        .join(''));
    if (!report.complete) {
        await send({ ...counts, complete: false, changed: false });
        const failures = report.failures.map((f) => `${f.name} (${f.stage})`).join(', ');
        throw new Error(`Incomplete scan. No files written. Failed repositories: ${failures}`);
    }
    const { changed } = await emitReport(workspace, report, options);
    await send({
        ...counts,
        complete: true,
        changed,
        code,
        files,
        comments,
        blanks,
        languages: languages.length,
    });
}
