# Code Statistics Analyzer for GitHub Profiles

[![Linux, Windows and macOS tests](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml/badge.svg)](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml)

Show **lines of code**, top programming languages and code growth in your
GitHub profile README. Use GitHub Actions to update an SVG stats card or
badge every week, or run the CLI on local Git repositories.

[Preview a card](#github-profile-card-generator) · [Add it to your profile](#github-actions) · [Browse themes](#themes-and-templates) · [Try the CLI](#cli) · [How lines are counted](#how-are-lines-of-code-counted)

![Sample GitHub profile stats card showing 128,640 lines of code across 32 repositories, a language breakdown and 12 weeks of growth](examples/dashboard-ocean.svg)

The Ocean dashboard above uses [sample data](scripts/examples.ts). The
first scan sets your baseline. Scan again on a later day to start the
chart. Weekly and monthly changes appear as you build up
[history](#growth-over-time).

## GitHub Profile Card Generator

Try all six themes and three templates in a live preview. From a checkout
of this project with Node.js 24, build the standalone page once.

```sh
npm ci --ignore-scripts
npm run generator
```

Open **`build/profile-card-generator.html`** in your browser. The page works
offline and uses the same SVG renderer as the CLI and Action. Adjust the
title, card width and visible metrics. The sun and moon buttons change
only the preview background.

The initial preview and download use sample data. To see your own numbers,
select **Import JSON** and choose a complete CLI report. For example, run
the following command with your GitHub login.

```sh
node dist/cli.js github --username YOUR_LOGIN --format json --history history.json --output report.json
```

Import `report.json`. Keep `history.json` for later scans. Reports stay in
the browser and are discarded when you close the page. The generator
accepts public and local reports up to 2 MiB and rejects incomplete reports
and reports marked as including private repositories. Check local totals
for sensitive information before sharing.

- **Markdown** embeds a static snapshot. Select **Download SVG**, save the
  card at `profile/code-stats.svg` in your repository and copy the Markdown
  snippet into your README.
- **GitHub Actions** gives you README markers and a weekly workflow with
  your display settings. It uses the profile owner's public repositories
  and starts its own history. Imported report data stays out of the YAML.
  Review the workflow before adding it to your repository. It commits
  public history even if you hide the growth chart.

## GitHub Actions

The [profile workflow](examples/profile-workflow.yml) detects your username
and saves the SVG in your profile repository. Public repositories need no
personal access token. There is no separate image server to host.

1. In your public profile repository (`YOUR_USERNAME/YOUR_USERNAME`), paste
   these two lines into `README.md` where you want the card. Use exactly one
   pair, outside any code block.

   ```md
   <!-- CODE-STATS:START -->
   <!-- CODE-STATS:END -->
   ```

2. Copy the [workflow file](examples/profile-workflow.yml) to
   `.github/workflows/code-statistics.yml` on the default branch. Keep the
   pinned Action reference. The default is a dark classic card. To match
   the preview, use the [Ocean dashboard settings](docs/action.md#choose-a-card-layout).
3. Open **Actions → Update Code Statistics → Run workflow** on the default
   branch. The workflow also runs every Monday at 03:23 UTC.

The scan has read access. A separate `publish` job commits the README,
SVG and public history when they change. **For a preview without commits**,
remove that job before installing the workflow and download the scan artifact.
See the [GitHub Action setup and permissions guide](docs/action.md).

## How are lines of code counted?

The analyzer counts lines of code (LOC) on each repository's default branch.
It starts with public repositories you own and includes all contributors'
code. You can opt in to forks, archived projects and
[selected private repositories](#private-repositories) separately.
Organization repositories are excluded.

Tests count. Comments and blank lines are reported separately in JSON.
The analyzer filters out common dependencies, generated files, build output,
lockfiles and submodules. Language percentages use each language's share of
the total source lines. See the [counting rules and limitations](docs/measurement.md).

## CLI

Use Node.js 24 LTS, Git and system tar on Linux, macOS or Windows (x64 or arm64).
To count lines of code in a local Git repository, run the compiled CLI
from a checkout of this project. Replace the path with your Git root.

```sh
node dist/cli.js scan /path/to/your/repository --format text
```

For the examples below, use `node dist/cli.js` in place of `csa`, or run
`npm link --ignore-scripts` from this checkout for a local command.

```sh
csa scan .
csa github --username octocat
csa github --username octocat --cache-dir .csa-cache
csa github --username octocat --format json --output report.json
csa github --username octocat --format badge --output profile/lines.svg
csa github --username octocat --format svg --theme dark --output profile/code-stats.svg --readme README.md
```

Local scans measure committed HEAD in one or more Git roots and default to
JSON. Specify each root once. Duplicate paths to the same directory are
rejected. GitHub mode defaults to text. Without file options, output goes to
stdout. Use `--output` to preserve an existing file on failure. The optional
`GITHUB_TOKEN` environment variable is only used for GitHub API discovery.
Do not put tokens in command arguments.

The first snapshot that needs counting retrieves a pinned, checksum-verified
[scc release](https://github.com/boyter/scc/releases/tag/v4.1.0).
For offline local scans set `CSA_SCC_ARCHIVE` to the original release archive
for your OS and CPU. The same check applies.

| Option | Meaning |
| --- | --- |
| `--include-forks`, `--include-archived` | Opt in separately. Both default off. |
| `--exclude NAME` | Omit a repository by exact name. Repeat for more. |
| `--cache-dir DIR` | Reuse counts for unchanged commits. Off by default. |
| `--include-private` | Add the exact private names in `CSA_PRIVATE_REPOSITORIES` using a separate `CSA_PRIVATE_TOKEN`. |
| `--allow-private-stats` | Allow private aggregates in files, history, README updates, CI or redirected output. |
| `--history FILE.json` | Save daily totals and compare them across weeks and months. Off by default. |
| `--format` | `text`, `badge`, `svg` (card) or `json` |
| `--theme` | Card or badge colors. Choose `light` (default), `dark`, `ocean`, `dusk`, `sand` or `forest`. |
| `--template` | SVG card layout. Choose `classic` (default), `compact` or `dashboard`. |
| `--accent`, `--background` | Quoted six-digit hex colors, e.g. `'#2463eb'`. Check contrast against the theme. |
| `--width`, `--title`, `--attribution` | Card width 360–1000 px (default 560), custom heading and optional credit |
| `--metrics` | Comma-separated subset of `code,repositories,files,languages,distribution,growth`. Cards show all available metrics by default. Growth requires history. |

## Themes and templates

Choose from **six themes and three card templates**. The light palettes are `light`,
`sand` and `forest`. For a dark background, try `dark`, `ocean` or `dusk`.
The same themes work with badges. Only `--format svg` accepts `--template`.

| Template | Layout | Sample cards |
| --- | --- | --- |
| `classic` | Large total, repository details and a language bar | [Light](examples/card-light.svg) · [Dark](examples/card-dark.svg) |
| `compact` | Counters in a row, language bar and a shorter history chart | [Sand](examples/compact-sand.svg) · [Dusk with history](examples/compact-dusk.svg) |
| `dashboard` | Language ring, ranked shares and separate counters | [Forest](examples/dashboard-forest.svg) · [Ocean with history](examples/dashboard-ocean.svg) |

### Preview with synthetic data

![Compact Sand card with 128,640 lines of code, 32 repositories and seven languages](examples/compact-sand.svg)

For a smaller README, choose a badge (`--format badge`) or a sentence
(`--format text`). Both examples use the same [sample data](scripts/examples.ts).

![Lines of code badge showing 128,640 source lines](examples/badge.svg)

> My public repositories contain 128,640 lines of source code across 32 repositories.

### Customize a card with the CLI

```sh
csa scan . --format svg --template compact --theme sand --output profile/summary.svg
csa github --username octocat --format svg --template dashboard --theme ocean --width 880 --history profile/code-history.json --output profile/code-stats.svg
csa github --username octocat --format badge --theme dusk --output profile/lines.svg
```

Choose a width when generating the SVG. At 800 px or wider, the dashboard
places the language distribution and growth chart side by side once there
are at least two measurements. Narrower cards stack them. Use `--metrics`
to choose what to show. For example, `--metrics code,distribution` keeps
just the total and language breakdown. Changing styles preserves the series.

## Growth over time

Run the same command on different days, keeping the history file between
runs. Both local and GitHub scans support history.

```sh
csa github --username octocat --history profile/code-history.json --format svg --theme dark --output profile/code-stats.svg
csa scan . --history local-history.json --format text
```

The first run shows a starting total. The chart connects measurements from
the second day onward. Weekly and monthly changes appear once a suitable
earlier measurement exists. The card shows the actual comparison dates.
Use `--metrics growth` for a chart alone or `--metrics code,growth` to include
the current total. Text includes both comparisons and JSON adds a `growth`
object. Badges keep their compact layout.

![Sample code growth chart showing a weekly increase of 3,340 lines and a monthly increase of 10,800 lines](examples/growth-dark.svg)

[Light version](examples/growth-light.svg) · [How comparisons work](docs/measurement.md#growth-history)

Choose a separate, workspace-relative JSON file for each series, outside the
cache. Keep local history out of Git if it contains sensitive totals. The
[sample workflow](docs/action.md#keep-history-between-runs) stores public
totals in the profile repository so the next run can use them.

## Commit cache

Use a dedicated, trusted directory relative to the workspace. Add it to
`.gitignore`. Each run checks the current commit before using counts. On a hit,
the analyzer skips cloning and counting that snapshot. Hits appear on stderr,
leaving the report unchanged. Private GitHub repositories always bypass the
cache. Local scans cannot tell whether a checkout is confidential. Keep their
caches local. See [cache safety](docs/measurement.md#commit-cache) and the
[optional Actions cache step](docs/action.md#reuse-public-counts).

## Private repositories

1. Create a [fine-grained GitHub token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
   for your personal account. Choose **Only select repositories** and grant
   read-only **Contents** and **Metadata**. Set an expiration. The analyzer
   cannot verify the actual permissions from the token string.
2. Supply the token as `CSA_PRIVATE_TOKEN` through a secret manager. Set
   `CSA_PRIVATE_REPOSITORIES` to 1–50 comma-separated repository names,
   without owners, wildcards or `.git`. Keep both values out of Git and
   command arguments. The public discovery token must be different.
3. Preview in an interactive terminal with
   `csa github --username YOUR_LOGIN --include-private`. The analyzer checks
   each name individually and never lists all repositories available to the token.
   Organizations and internal repositories are excluded.

Private scans return aggregates only. Counts and language shares can reveal
information about a project, especially when combined with a public report.
Add `--allow-private-stats` only if you intend to share those aggregates.
The [Action requires explicit consent](docs/action.md#selected-private-repositories)
before it requests access. The example workflow stays public-only.

## Update a README

Use the [same two markers as the profile workflow](#github-actions), with
blank lines separating the block from surrounding HTML. Pass
`--readme README.md` to the CLI for text, a badge or a card.

Text replaces only the content between the markers. Images require an output
file and insert a relative link, such as
`![Code Statistics](./profile/code-stats.svg)`. Missing, duplicate or reversed
markers fail before writing. All paths must be distinct and relative to the
current workspace. Each directory name and filename is limited to 255 UTF-8
bytes across platforms. Symlinks, hardlinks, .git and parent traversal are rejected.
Use a trusted workspace without concurrent file writers. The analyzer stages
all changes and replaces each file atomically, with history last. An OS
failure between renames can leave a partial update. Repeating a successful
run leaves identical files untouched.

## Tests and verification

The [CI workflow](.github/workflows/ci.yml) runs the same checks on Linux,
Windows and macOS 26 (Intel x64). Apple Silicon is outside the current CI
matrix. The badge links to GitHub's recorded runs. To reproduce
the checks locally with Node.js 24, Git and tar, run the following commands
from a source checkout.

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run package
npm run generator
```

Tests create temporary Git repositories with synthetic source files. GitHub
API responses are simulated. No personal repository, profile data or token
is needed. Integration tests use the real scc binary. For an offline test run
after installation, set `CSA_SCC_ARCHIVE` to the verified platform archive.

| Test suite | What it checks |
| --- | --- |
| [Discovery](test/github.test.ts) | Repository ownership, pagination, access errors and rate limits |
| [Cache](test/cache.test.ts) and [remote scans](test/remote-scan.test.ts) | Commit changes, corrupted entries, private isolation and revoked access |
| [Git subprocesses](test/process.test.ts) | Credential scoping, allowed URLs and redacted diagnostics |
| [Git and scc](test/scan.test.ts) | Exact counts across commits and repositories, Unicode paths, ignored files, symlinks and failure handling |
| [Generated and vendor files](test/artifacts.test.ts) | Exact content matches, bounded source maps and preservation of original stylesheets |
| [Growth history](test/history.test.ts) | UTC dates, month boundaries, missing measurements, zero baselines and retention |
| [Rendering](test/render.test.ts) | Valid XML, escaping, palettes, template widths, language shares and growth layouts |
| [Generator](test/generator.test.ts) and [report import](test/generator-report.test.ts) | Preview data, generated workflow settings, invalid reports and history checks |
| [File updates](test/output.test.ts) and [profiles](test/profile.test.ts) | Marker validation, path safety and a clean Git status after repeat runs |
| [Action](test/action.test.ts) | Runner inputs, outputs and protection against partial updates |

The package check loads both compiled entrypoints outside the checkout.
CI also verifies that the committed runtime and example SVGs match a rebuild.

## Community

[Report a bug or suggest a feature](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/issues/new/choose)
using sample data. See the [accessibility guide](ACCESSIBILITY.md) for
text alternatives, known limitations and ways to report a barrier.
For vulnerabilities or private data exposure, follow the
[security policy](SECURITY.md) before sharing any details.

To contribute a change, read the [contributing guide](CONTRIBUTING.md)
and the [code of conduct](CODE_OF_CONDUCT.md).

## Legacy and licensing

The [original scripts and instructions](legacy/README.md) are preserved for
reference. Their nonblank line counts are not comparable to v2 source lines.
[MIT](LICENSE) applies to the new v2 implementation. The original tree had no
license file. Rights in `legacy/` have not been verified or relicensed here.
Confirm those rights before redistributing the historical material.
