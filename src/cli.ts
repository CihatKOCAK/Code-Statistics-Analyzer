#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { renderJson, scan, scanGitHub } from './scan.js';

async function main() {
  const {
    values,
    positionals: [command, ...paths],
  } = parseArgs({
    allowPositionals: true,
    options: {
      username: { type: 'string' },
      format: { type: 'string', default: 'json' },
      'include-forks': { type: 'boolean' },
      'include-archived': { type: 'boolean' },
      exclude: { type: 'string', multiple: true },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(
      'csa scan <git-root>\ncsa github --username <login> [--format json] [--include-forks] [--include-archived] [--exclude <name>]',
    );
    return;
  }
  if (values.format !== 'json') throw new Error('Expected JSON output.');
  const report =
    command === 'scan' && paths.length === 1
      ? await scan(paths)
      : command === 'github' && !paths.length && values.username
        ? await scanGitHub(values.username, {
            token: process.env.GITHUB_TOKEN,
            includeForks: values['include-forks'],
            includeArchived: values['include-archived'],
            exclude: values.exclude,
          })
        : null;
  if (!report) throw new Error('Invalid arguments. See csa --help.');
  if (!report.complete) {
    process.exitCode = 1;
    process.stderr.write(renderJson(report));
  } else process.stdout.write(renderJson(report));
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
