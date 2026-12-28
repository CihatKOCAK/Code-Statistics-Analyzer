#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { emitReport, profileOptions } from './profile.js';
import { renderJson, scan, scanGitHub } from './scan.js';
const usage = [
    'csa scan <git-root> [...]                         (default json)',
    'csa github --username <login>                    (default text)',
    '  [--include-forks] [--include-archived] [--exclude <name>] (repeatable)',
    'Both commands accept:',
    '  --format json|text|badge|svg  --output <file>  --readme <file>',
    '  --theme light|dark  --title <text>  --width 360..1000  --attribution',
    '  --accent <#RRGGBB>  --background <#RRGGBB>',
    '  --metrics code,repositories,files,languages,distribution',
    'Set GITHUB_TOKEN for authenticated public API discovery. Use -- before paths beginning with -.',
].join('\n');
async function main() {
    const { values, positionals: [command, ...paths], } = parseArgs({
        allowPositionals: true,
        options: {
            username: { type: 'string' },
            'include-forks': { type: 'boolean' },
            'include-archived': { type: 'boolean' },
            exclude: { type: 'string', multiple: true },
            help: { type: 'boolean', short: 'h' },
            format: { type: 'string' },
            output: { type: 'string' },
            readme: { type: 'string' },
            theme: { type: 'string' },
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
    const { username, 'include-forks': includeForks, 'include-archived': includeArchived, exclude, format, ...display } = values;
    const local = command === 'scan';
    if (local
        ? !paths.length || username || includeForks || includeArchived || exclude
        : command !== 'github' || paths.length || !username)
        throw new Error(usage);
    const options = profileOptions({ ...display, format: format ?? (local ? 'json' : 'text') });
    const report = local
        ? await scan(paths)
        : await scanGitHub(username, {
            token: process.env.GITHUB_TOKEN,
            includeForks,
            includeArchived,
            exclude,
        });
    if (!report.complete) {
        process.exitCode = 1;
        process.stderr.write(renderJson(report));
        return;
    }
    const { content } = await emitReport(process.cwd(), report, options, local);
    if (!options.output && !options.readme)
        process.stdout.write(content);
}
main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
