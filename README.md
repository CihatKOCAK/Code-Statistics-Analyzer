# Code Statistics Analyzer for GitHub Profiles

[![Create Your Card](examples/create-your-card.svg)](https://cihatkocak.github.io/Code-Statistics-Analyzer/ "Open the GitHub Profile Card Generator")

[Türkçe kurulum rehberi](README.tr.md) · [Roadmap](ROADMAP.md)

[![Linux, Windows and macOS tests](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml/badge.svg)](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/ci.yml)
[![npm CLI version](https://img.shields.io/npm/v/code-statistics-analyzer?logo=npm&logoColor=white&color=cb3837)](https://www.npmjs.com/package/code-statistics-analyzer)
[![GitHub Marketplace Action version](https://img.shields.io/github/v/release/CihatKOCAK/code-statistics-analyzer-action?label=GitHub%20Marketplace&logo=github&color=2ea44f)](https://github.com/marketplace/actions/code-statistics-analyzer)

Show **lines of code**, top programming languages and code growth in your
GitHub profile README. Use GitHub Actions to update an SVG stats card or
badge every week, or run the CLI on local Git repositories.

[Preview a card](#github-profile-card-generator) · [Add it to your profile](#github-actions) · [Include private projects](#private-repositories) · [Browse themes](#themes-and-templates) · [Try the CLI](#cli) · [How lines are counted](#how-are-lines-of-code-counted)

![Sample GitHub profile stats card showing 128,640 lines of code across 32 repositories, a language breakdown and 12 weeks of growth](examples/dashboard-ocean.svg)

The Ocean dashboard above uses [sample data](scripts/examples.ts). The
first scan sets your baseline. Scan again on a later day to start the
chart. Weekly and monthly changes appear as you build up
[history](#growth-over-time).

⭐ Like the card? [Star Code Statistics Analyzer on GitHub](https://github.com/CihatKOCAK/Code-Statistics-Analyzer).

## GitHub Profile Card Generator

<details>
<summary>Watch the 21-second setup demo with sample data</summary>

![Choose Forest and Compact, hide the file count, share the design and set up weekly updates in GitHub Actions](assets/generator-demo.gif)

</details>

Try all six themes and three templates in a live preview. The generator
works as a static GitHub Pages site or a single file you can open offline.
Choose **EN** or **TR** for the interface and setup guide. Only the language
preference is saved in browser storage. Full scans use the CLI and Action
renderer, whose metric labels stay in English.

You can use the [live generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/)
without installing anything. To build it locally, install the dependencies
once from a checkout with Node.js 26.

```sh
npm ci --ignore-scripts
```

| Goal | Command | Result |
| --- | --- | --- |
| Preview the project site locally | `npm run pages:preview` | Open [the local site](http://127.0.0.1:4173/Code-Statistics-Analyzer/) while the command runs. |
| Build static files for GitHub Pages | `npm run pages` | `build/pages/` contains `index.html`, `social-preview.png` and an empty `.nojekyll` file. |
| Open the generator offline | `npm run generator` | Open `build/profile-card-generator.html` directly in your browser. |

The [Pages entry file](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
is at the root of `build/pages/`. Use only that directory as the site
artifact. None of the commands deploys files or changes GitHub settings.
The local server listens on the loopback address. Stop it with Ctrl+C.

### Preview your numbers

The card starts with **Sample data**. Enter a personal GitHub username to
prepare links and a CLI command locally. Typing never triggers a lookup.

- **Preview profile** sends the login to the GitHub API without credentials.
  It looks for a compatible card at `profile/code-stats.svg` in the public
  profile repository. **Published card** shows its last published totals,
  which may include private activity. If no code count is available,
  **GitHub profile** shows public repository, follower, following and gist
  counts. The editor never estimates lines from repository size.
- **Scan public code** is available only with `npm run pages:preview`.
  It downloads eligible public snapshots and measures them on your machine
  with Git and scc. Allow up to five minutes. Use **Cancel** to stop.
  The static Pages site cannot run this scan. The quick preview shows
  available totals while the workflow uses your chosen metrics.
- **Import JSON** also works offline. It opens a complete CLI report
  without a network request. Choose **Use my stats** to generate a
  command with separate report and history files for each account.

The download uses the visible card. For a fresh measurement on GitHub,
choose **Set up automatic updates** after a lookup or open **GitHub Actions**.

### Import a CLI report

The generator gives you a command for a source checkout. If you
[installed the CLI from npm](#cli), replace `node dist/cli.js` with `csa`.
In this example, replace all three occurrences of `octocat` with your
lowercase login.

```sh
csa github --username octocat --format json --history history-octocat.json --output report-octocat.json
```

Import `report-octocat.json`. Keep `history-octocat.json` for later scans.
To continue an older series, rename that account's `history.json` to the
new name before the first scan, without overwriting an existing series.
Reports stay in the browser until you close the page. The generator
accepts public and local reports up to 2 MiB and rejects incomplete reports
and reports marked as including private repositories. Check local totals
for sensitive information before sharing.

### Save a card or schedule updates

- **Markdown** embeds a static snapshot. Select **Download SVG**, save the
  card at `profile/code-stats.svg` in your repository and copy the Markdown
  snippet into your README.
- **GitHub Actions** generates a workflow for the profile repository owner.
  Choose **Every 12 hours** (03:23 and 15:23 UTC), **Daily** (03:23 UTC) or
  **Weekly** (Monday at 03:23 UTC, the default). The next time shown is
  the scheduled slot. The actual run may start later. The workflow omits
  the preview login and report data.
- The default public workflow uses README markers and commits public
  history even if the chart is hidden. **Include private repositories**
  opens a [secret setup guide](#private-repositories) and switches the
  snippet to a static image link. This workflow writes only the SVG.
  Store `CSA_PRIVATE_TOKEN` in GitHub Actions secrets. Never enter it in
  the generator. An absent secret keeps the scan public. An invalid
  token stops the update.

Copy the matching snippet into your README and save the reviewed YAML at
`.github/workflows/code-statistics.yml`. Run it once from **Actions**.
Use one workflow per card.

### Share a design

On the web version, **Share design** copies a link that opens the same theme,
layout, width, metrics and credit setting with sample data. The link omits
your title, username, data, schedule and private settings. A localhost link only works
where the preview server is running. The offline file hides this control.

**Include project credit** is off by default. Enable it to add a signature
to the SVG. The Markdown links the card to this project. With public
history, the project link sits below the README markers so updates preserve it.

## GitHub Actions

Choose **one** workflow for your profile. Both run on GitHub without a local
npm installation. For an existing workflow, see the [Marketplace step](#github-marketplace).

| Workflow | Repositories included | What it updates |
| --- | --- | --- |
| [Public with growth](examples/profile-workflow.yml) | All eligible public repositories | Weekly card, README markers and public history |
| [Optional private token](examples/accessible-profile-workflow.yml) | All eligible public repositories plus up to 100 private repositories ranked by source lines | Daily card only, with [one optional secret](#private-repositories) |

### Public card with growth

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
   `.github/workflows/code-statistics.yml` on the default branch. The
   default is a dark classic card. To match the preview, use the
   [Ocean dashboard settings](docs/action.md#choose-a-card-layout).
3. Open **Actions → Update Code Statistics → Run workflow** on the default
   branch. The workflow also runs every Monday at 03:23 UTC.

The scan has read access. A separate `publish` job commits the README,
SVG and public history when they change. **For a preview without commits**,
remove that job before installing the workflow and download the scan artifact.
See the [GitHub Action setup and permissions guide](docs/action.md).

### GitHub Marketplace

To generate a public card in an existing workflow, add this step under
`steps:` in a job with `contents: read`. It pins the
[Marketplace Action](https://github.com/marketplace/actions/code-statistics-analyzer)
to the exact commit for [v3.0.0](https://github.com/CihatKOCAK/code-statistics-analyzer-action/releases/tag/v3.0.0).

```yaml
- uses: CihatKOCAK/code-statistics-analyzer-action@69c838cb5fb84a7bf033b81cad3996b0f22d994b # v3.0.0
  id: statistics
  with:
    username: ${{ github.repository_owner }}
    token: ${{ github.token }}
    output: profile/code-stats.svg
```

This step writes the SVG to the runner's workspace. To save the card to
your profile repository, use a [complete workflow](#github-actions).

The generator and examples use the Action from the source repository.
To switch to the Marketplace version, find `id: statistics` and replace
only its `uses:` value with the reference above. Keep the existing inputs
and separate `publish` job.

## How are lines of code counted?

The analyzer counts lines of code (LOC) on each repository's default branch.
It starts with public repositories you own and includes all contributors'
code. You can opt in to forks, archived projects and
[private repositories](#private-repositories) separately.
Organization repositories are excluded.
For a separate breakdown of your contributions to a shared project,
see [Community contributions](#community-contributions).

Tests count. Comments and blank lines are reported separately in JSON.
The analyzer filters out common dependencies, generated files, build output,
lockfiles and submodules. Language percentages use each language's share of
the total source lines. See the [counting rules and limitations](docs/measurement.md).

## CLI

CLI v3 requires Node.js 26 or later, npm, Git and `tar` on Linux, macOS or
Windows (x64 or arm64). If you still use Node.js 24, pin the
[previous CLI](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/v2.0.0#cli)
until you upgrade Node.js. Try the [npm CLI](https://www.npmjs.com/package/code-statistics-analyzer)
from the root of a Git repository.

```sh
npx --yes code-statistics-analyzer@3.0.0 scan . --format text
```

For repeated use, install `csa` globally and run the same scan.

```sh
npm install --global code-statistics-analyzer
csa --help
csa scan . --format text
```

From a checkout of this project, you can also use `node dist/cli.js` in
place of `csa`. For GitHub scans, replace `octocat` with your login.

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
| `--include-private` | Enable private discovery with a separate `CSA_PRIVATE_TOKEN`. The default scope requires exact names. |
| `--private-scope selected\|accessible` | `selected` uses a name list. `accessible` follows the token's grants and uses public repositories alone when the token is absent. |
| `--allow-private-stats` | Allow private aggregates in files, history, README updates, CI or redirected output. |
| `--history FILE.json` | Save daily totals and compare them across weeks and months. Off by default. |
| `--format` | `text`, `badge`, `svg` (card) or `json` |
| `--theme` | Card or badge colors. Choose `light` (default), `dark`, `ocean`, `dusk`, `sand` or `forest`. |
| `--template` | SVG card layout. Choose `classic` (default), `compact` or `dashboard`. |
| `--accent`, `--background` | Quoted six-digit hex colors, e.g. `'#2463eb'`. Check contrast against the theme. |
| `--width`, `--title`, `--attribution` | Card width 360–1000 px (default 560), custom heading and optional credit |
| `--metrics` | Comma-separated subset of `code,repositories,files,languages,distribution,growth`. Cards show all available metrics by default. Growth requires history. |

## Community contributions

To check which lines in a shared project you last changed, select one or
more trusted **full local Git clones** and supply your Git author emails.
Include your GitHub noreply address if you used it for commits.

```sh
CSA_AUTHOR_EMAILS=dev@example.com,other@example.com \
  csa contributions ../community-project --format json
```

Omit `--format json` for a text summary. This measures lines still present
at each committed HEAD. A shared file may give a range for code lines
because the line counter separates comments and code only at file level.
The report stays separate from profile totals. No organization discovery,
GitHub token or profile write is involved. See [how attribution works](docs/measurement.md#community-contributions).

The [optional Action inputs](docs/action.md#community-contributions) automate
this check for up to ten explicitly selected public projects. Cards show
community code separately from personal repository totals and growth.
The generated workflow supports these inputs. Add them to the scan step
only if you want to publish the separate community summary.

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

### Daily card with one optional token

1. Add this image to your profile README once. If your README already
   points to this file, keep the existing link.

   ```md
   ![Code Statistics](./profile/code-stats.svg)
   ```

2. Review the [daily workflow](examples/accessible-profile-workflow.yml)
   and save it as `.github/workflows/code-statistics.yml` in your profile
   repository. It publishes only the SVG. **Without a token it counts all
   eligible public projects.**
3. To include private totals, create an expiring
   [fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
   for your personal account. Prefer **Only select repositories** and grant
   read-only **Contents** and **Metadata**. Save the token as a repository
   secret named `CSA_PRIVATE_TOKEN` under **Settings → Secrets and variables
   → Actions**. The workflow already uses GitHub's built-in token for public
   metadata.
4. Run **Actions → Update Code Statistics → Run workflow**. The daily
   schedule is 03:23 UTC. Remove the secret to return to public counts
   on the next successful run.

With `private-scope: accessible`, **all eligible public repositories stay
in the total**. The analyzer measures every active personal private project
the token can read and adds the **100 with the most source lines** after
filtering. For example, 50 public and 120 eligible private projects produce
a card for 150 repositories. Forks, archives, disabled private repositories
and organization projects are excluded from automatic private discovery.
Newly granted repositories are considered on the next scan. No name list
is needed. An expired token or a failed measurement keeps the last good card.
See the [ranking rules and scan limits](docs/measurement.md#private-access).

Only publish aggregates you are comfortable sharing. Totals and language
shares can reveal changes to private work, especially when compared with
earlier cards. The daily example leaves README text and history files alone.

### CLI and explicit selection

Use a secret manager to supply the private token. Preview in an interactive
terminal with one of these commands.

```sh
csa github --username YOUR_LOGIN --include-private --private-scope accessible
csa github --username YOUR_LOGIN --include-private --private-scope selected
```

The default `selected` scope requires both `CSA_PRIVATE_TOKEN` and
`CSA_PRIVATE_REPOSITORIES` (1–100 distinct, comma-separated names without
owners or `.git`). It checks each named repository individually. Leave
the list unset for `accessible`. Keep credentials and private names out of
Git, command arguments and logs. Add `--allow-private-stats` only to approve
writing or redirecting private aggregates. See the
[Action setup and privacy settings](docs/action.md#selected-private-repositories).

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

The [CI workflow](.github/workflows/ci.yml) uses Node.js 26 on Linux,
Windows and macOS 26 (Intel x64). Linux also checks the
[GitHub Action runtime](docs/action.md#building-and-reviewing-a-release-candidate).
Apple Silicon is outside the current CI matrix. To reproduce the core
checks, run these commands from a source checkout.

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run package
npm run check:pages
```

Tests create temporary Git repositories with synthetic source files. GitHub
API responses are simulated. No personal repository, profile data or token
is needed. Integration tests use the real scc binary. For an offline test run
after installation, set `CSA_SCC_ARCHIVE` to the verified platform archive.
See [additional Linux checks](CONTRIBUTING.md#browser-tests-coverage-and-cache-benchmark)
to reproduce the coverage report, browser tests and cache benchmark.

| Test suite | What it checks |
| --- | --- |
| [Discovery](test/github.test.ts) | Repository ownership, pagination, access errors and rate limits |
| [Cache](test/cache.test.ts) and [remote scans](test/remote-scan.test.ts) | Commit changes, corrupted entries, private isolation and revoked access |
| [Git subprocesses](test/process.test.ts) | Credential scoping, allowed URLs and redacted diagnostics |
| [Git and scc](test/scan.test.ts) | Exact counts across commits and repositories, Unicode paths, ignored files, symlinks and failure handling |
| [Community contributions](test/contributions.test.ts) | Author matching, surviving lines, code bounds and incomplete Git history |
| [Generated and vendor files](test/artifacts.test.ts) | Exact content matches, bounded source maps and preservation of original stylesheets |
| [Growth history](test/history.test.ts) | UTC dates, month boundaries, missing measurements, zero baselines and retention |
| [Rendering](test/render.test.ts) | Valid XML, escaping, palettes, template widths, language shares and growth layouts |
| [Generator](test/generator.test.ts) and [report import](test/generator-report.test.ts) | Preview data, generated workflow settings, invalid reports and history checks |
| [Profile lookup](test/public-preview.test.ts) and [local scans](test/preview-scan.test.ts) | Anonymous requests, published counts, cancellation and redaction |
| [Workflow schedules](test/schedule.test.ts) | Next UTC slot, public fallback and private workflow settings |
| [Pages build](scripts/check-pages.ts) | Offline and web network policies, script integrity, public file list and project URL routing |
| [Browser tests](e2e/generator.e2e.ts) | Chromium desktop and mobile layouts, account changes, imports, design sharing and downloads |
| [Cache benchmark](scripts/benchmark-cache.ts) | Identical results with empty and populated caches, elapsed time and CLI peak memory |
| [File updates](test/output.test.ts) and [profiles](test/profile.test.ts) | Marker validation, path safety and a clean Git status after repeat runs |
| [Action](test/action.test.ts) | Runner inputs, outputs and protection against partial updates |

The local package check loads both compiled entrypoints outside the checkout.
The public npm package ships only the CLI and its runtime, README and license.
The Pages check builds both HTML files and uses a temporary loopback server.
It does not publish an artifact.
CI also verifies that the committed runtime and example SVGs match a rebuild.

## Community

[Report a bug or suggest a feature](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/issues/new/choose)
using sample data. See the [accessibility guide](ACCESSIBILITY.md) for
text alternatives, known limitations and ways to report a barrier.
For vulnerabilities or private data exposure, follow the
[security policy](SECURITY.md) before sharing any details.

To contribute a change, read the [contributing guide](CONTRIBUTING.md)
and the [code of conduct](CODE_OF_CONDUCT.md). See the [changelog](CHANGELOG.md)
for migration notes and the [release guide](docs/release.md) for the
Marketplace checklist. The [demo and launch drafts](docs/launch.md) include
an example walkthrough in English and posts in English and Turkish.

## Legacy and licensing

The [original scripts and instructions](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/34486424ef765d9091947a659c7232485a1d8c81/legacy)
remain in Git and are excluded from release archives. Their nonblank line
counts are not comparable to current source counts.
[MIT](LICENSE) applies to the current implementation. The original tree had no
license file. Rights in `legacy/` have not been verified or relicensed here.
Confirm those rights before redistributing the historical material.
