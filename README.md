# Code Statistics Analyzer

Generate GitHub profile statistics for code in public repositories with Git,
[Boyter's scc](https://github.com/boyter/scc) and Node.js 24. Counts describe a
repository snapshot, including contributions by others. They do not measure
individual authorship.

## Development

Use Node.js 24 LTS and Git. Run `npm ci --ignore-scripts`, `npm run lint`,
`npm run typecheck`, `npm run build` and `npm test`.

## Legacy

The [original scripts and instructions](legacy/README.md) are preserved for
reference. Their nonblank line counts are not comparable to v2 source lines.

## Licensing

[MIT](LICENSE) applies to the new v2 implementation. The original tree had no
license file. Rights in `legacy/` have not been verified or relicensed here.
Confirm those rights before redistributing the historical material.

## Scanning

After building, run `node dist/cli.js scan .` for the committed HEAD of a Git
root or `node dist/cli.js github --username octocat` for a public profile.
GitHub mode accepts `--include-forks`, `--include-archived` and repeatable
`--exclude <name>`. Output is JSON. A failed scan exits nonzero, with diagnostics
on stderr. See [measurement and safety](docs/measurement.md).
