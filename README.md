# Code Statistics Analyzer

[![CI](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml/badge.svg)](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml)

Generate a profile card, badge or short sentence from source lines in your
public GitHub repositories. Run locally or on GitHub Actions. No server,
database or paid service is required by the analyzer.

Counts describe complete repository snapshots, including contributions by
others. They do not measure individual authorship.

## Preview with synthetic data

![Sample light card](examples/card-light.svg)
![Sample dark card](examples/card-dark.svg)

![Sample badge](examples/badge.svg)

> My public repositories contain 128,640 lines of source code across 32 repositories.

These examples use [invented data](scripts/examples.ts), independent of any account.

## GitHub Actions

Copy the [weekly and manual workflow](examples/profile-workflow.yml) into
your profile repository after adding the [README markers](#update-a-readme).
The example's `@v2` is **unreleased**. Replace it with a reviewed full commit
SHA available on GitHub. The Action generates files with read access. An
optional job commits only changed files with write access.
See the [setup, inputs, outputs and packaging guide](docs/action.md).

## CLI

Use Node.js 24 LTS, Git and system tar on Linux, macOS or Windows (x64 or arm64).
The compiled runtime is included. From this repository, use `node dist/cli.js` in place of `csa`, or run `npm link --ignore-scripts`
for a local command.

```sh
csa scan .
csa github --username octocat
csa github --username octocat --format json --output report.json
csa github --username octocat --format badge --output profile/lines.svg
csa github --username octocat --format svg --theme dark --output profile/code-stats.svg --readme README.md
```

Local scans measure committed HEAD in one or more Git roots and default to
JSON. GitHub mode defaults to text. Without file options, output goes to
stdout. Use `--output` to preserve an existing file on failure. The optional
`GITHUB_TOKEN` environment variable is only used for GitHub API discovery.
Do not put tokens in command arguments.

The first step of each analysis retrieves a pinned, checksum-verified
[scc release](https://github.com/boyter/scc/releases/tag/v4.1.0).
For offline local scans set `CSA_SCC_ARCHIVE` to the original release archive
for your OS and CPU. The same check applies.

| Option | Meaning |
| --- | --- |
| `--include-forks`, `--include-archived` | Opt in separately. Both default off. |
| `--exclude NAME` | Omit a repository by exact name. Repeat for more. |
| `--format` | `text`, `badge`, `svg` (card) or `json` |
| `--theme` | `light` (default) or `dark` |
| `--accent`, `--background` | Quoted six-digit hex colors, e.g. `'#2463eb'`. Check contrast against the theme. |
| `--width`, `--title`, `--attribution` | Card width 360–1000 px (default 560), custom heading and optional credit |
| `--metrics` | Comma-separated subset of `code,repositories,files,languages,distribution`. All by default. |

Only personal public repositories qualify. Tests count. Common dependencies,
generated files, build artifacts, lockfiles and submodules are excluded.
See [measurement and safety](docs/measurement.md) for file rules, limits,
failure behavior, JSON fields and assumptions.

## Update a README

Add exactly one pair of markers, with blank lines separating the block from
surrounding HTML. Pass `--readme README.md` for text, a badge or a card.

```md
<!-- CODE-STATS:START -->
<!-- CODE-STATS:END -->
```

Text replaces only the content between the markers. Images require an output
file and insert a relative link, such as
`![Code Statistics](./profile/code-stats.svg)`. Missing, duplicate or reversed
markers fail before writing. Both paths must be distinct and relative to the
current workspace. Symlinks, hardlinks, .git and parent traversal are rejected.
Use a trusted workspace without concurrent file writers. Each changed file is
replaced atomically. An OS failure between two renames can leave just the image
updated. Repeating a successful run leaves identical files untouched.

## Tests and verification

The [CI workflow](.github/workflows/ci.yml) runs the same checks on Linux,
Windows and macOS. The badge links to GitHub's recorded runs. To reproduce
the checks locally with Node.js 24, Git and tar, run the following commands
from a source checkout.

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run package
```

Tests create temporary Git repositories with synthetic source files. GitHub
API responses are simulated. No personal repository, profile data or token
is needed. Integration tests use the real scc binary. For an offline test run
after installation, set `CSA_SCC_ARCHIVE` to the verified platform archive.

| Test suite | What it checks |
| --- | --- |
| [Discovery](test/github.test.ts) | Repository ownership, pagination, access errors and rate limits |
| [Git and scc](test/scan.test.ts) | Exact counts across commits and repositories, Unicode paths, ignored files, symlinks and failure handling |
| [Generated and vendor files](test/artifacts.test.ts) | Exact content matches, bounded source maps and preservation of original stylesheets |
| [Rendering](test/render.test.ts) | Valid XML, escaping, stable output and layout limits |
| [File updates](test/output.test.ts) and [profiles](test/profile.test.ts) | Marker validation, path safety and a clean Git status after repeat runs |
| [Action](test/action.test.ts) | Runner inputs, outputs and protection against partial updates |

The package check loads both compiled entrypoints outside the checkout.
CI also verifies that the committed runtime and example SVGs match a rebuild.

## Legacy and licensing

The [original scripts and instructions](legacy/README.md) are preserved for
reference. Their nonblank line counts are not comparable to v2 source lines.
[MIT](LICENSE) applies to the new v2 implementation. The original tree had no
license file. Rights in `legacy/` have not been verified or relicensed here.
Confirm those rights before redistributing the historical material.
