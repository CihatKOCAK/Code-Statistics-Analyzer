# Code Statistics Analyzer roadmap

**v3.0.0** · Updated 2026-12-29

[Card generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/) ·
[GitHub Marketplace](https://github.com/marketplace/actions/code-statistics-analyzer) ·
[GitHub Packages](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/pkgs/npm/code-statistics-analyzer) ·
[npm CLI](https://www.npmjs.com/package/code-statistics-analyzer/v/3.0.0) ·
[GitHub Release](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/releases/tag/v3.0.0)

The [English](README.md) and [Turkish](README.tr.md) guides cover the
published Action, scheduled profile updates and local CLI installation.
See the [v3 migration notes](CHANGELOG.md#v300) before updating the CLI.

**Next milestone** — [Observe a first-time user](docs/setup-test.md) saving
the public workflow and README in under three minutes. Then check the card
on GitHub. Record runner queue and execution times separately.

## Remaining work at a glance

| Area | Open work |
| --- | --- |
| Profile setup | [Observe a first-time user](#3-simplify-setup). The automated timing and separate GitHub profile checks are recorded in the [test notes](docs/setup-test.md). |
| Deployment | [Verify the served assets](docs/pages.md#run-a-deployment) against each approved build. |
| Discovery and outreach | [Check social previews](#7-make-the-project-easy-to-discover) and [review the drafts](#10-reach-developers) before sharing. |

Checked items name the evidence available for that revision. Recheck affected
items when the candidate changes. Use synthetic data in demonstrations and
keep credentials and private project details out of screenshots and logs.

## What works locally

### Counting and privacy

- [x] Measure committed source with Git and scc. Separate code, comments and
  blanks, and filter dependencies, generated files and build output.
- [x] Count eligible public repositories and support explicitly selected private projects.
- [x] In accessible mode, use public projects alone without a token. With a
  valid token, add up to 100 eligible personal private projects ranked by
  measured code lines. Exclude organizations, forks and archives from that ranking.
- [x] Isolate credentials and return private results as aggregates. Read Git
  objects without installing or running the scanned project's code.
- [x] Reuse public counts by commit SHA. Plot growth and weekly and monthly
  changes when enough history exists.
- [x] Report personal contributions separately for selected local clones.
  Match explicitly supplied Git author addresses on surviving lines and
  show code bounds when multiple authors share a file. See the
  [identity checks](#1-review-code-and-security) for alias handling.

Compare the [measurement rules](docs/measurement.md) with the
[Git and scc fixtures](test/scan.test.ts), [private ranking tests](test/remote-scan.test.ts)
and [mixed-author examples](test/contributions.test.ts).

### Profile cards and local checks

- [x] Preview six themes and three templates, adjust visible metrics and width,
  and use the editor on mobile and desktop.
- [x] Import complete local or public reports. Reject oversized, incomplete
  and private reports. Export SVG, Markdown and a scheduled workflow.
- [x] Share a design with sample data. Omit the custom title, login and report.
  Keep the project link and signature optional.
- [x] Build the offline generator and the static Pages directory. Verify the
  script hash, file list and project URL on a loopback server.
- [x] Run lint, type checking, unit and integration tests, and smoke-test the
  packaged CLI and Action from a clean Linux checkout.
- [x] Prepare English and Turkish guides, example SVGs, community files,
  generator metadata, Action branding, release notes and launch drafts.

Follow the [local checks](CONTRIBUTING.md#run-the-checks). Use
`npm run pages:preview` for the [interactive walkthrough](README.md#github-profile-card-generator).

## Milestones and remaining work

### 1. Review code and security

- [x] Review changes from `2acac18` through `12d2294`. The initial Linux
  run passed 209 tests. Additional synthetic cases exposed three issues.
- [x] [Committed mailmaps](test/contributions.test.ts) · `eec69f0`. Git and the
  CLI count the same line for the canonical address. Changing HEAD or the
  working copy does not change the mapping for an earlier snapshot.
- [x] [Empty author emails](test/contributions.test.ts) · `eec69f0`. Keep
  the known author's line and leave the other unattributed. Missing, malformed
  and duplicate author records still fail validation.
- [x] [Account switching](test/generator.test.ts) · `004dc4d`. Two users can
  scan in the same directory. A later scan with different login capitalization
  updates only the original account's files.
- [x] Run regression and general checks on Linux at `004dc4d`. All 213 tests
  passed, including four new regression cases. Lint, type checking, package
  verification and both generator builds passed.
- [x] Complete the code and security review through `778ae9c`. Both generator
  regressions identified in the final review now have tests. No confirmed
  security issue remained in the reviewed changes.
- [x] Check [private report redaction](test/remote-scan.test.ts), [workflow
  secret handling](test/schedule.test.ts) and [preservation of the last
  successful card](test/action.test.ts) on incomplete scans. These checks
  passed in [merge CI](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52356079516).
- [x] Run `npm audit` on the lockfile at `fae7639`. It reported zero known
  vulnerabilities at the time of the check.
- [x] Review local changes for sharing, attribution and packaging. On
  2026-12-28, `npm audit` reported zero known vulnerabilities. The synthetic
  profile checks verified that author and token markers stayed out of logs,
  output files and Action outputs.
- [x] Configure weekly [Dependabot checks](.github/dependabot.yml) for npm
  and GitHub Actions. Review the pinned example workflows and scc separately.
- [x] Close [Dependabot PR #1](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/pull/1) without merging.
  Its [CI](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52365794864)
  passed, but the proposed type definitions targeted a newer Node.js
  major than the project supported at the time.
- [x] Move the source CLI, CI and Pages build to [Node.js 26](.tool-versions)
  with matching 26.x types. [Dependabot](.github/dependabot.yml) continues to
  check for minor and patch updates. Exercise the pinned Action and the
  candidate on GitHub's separate `node24` runtime in Linux CI.
- [x] Review v2.0.0 privacy across tag CI logs for all three systems, both
  source archives, the npm and Action packages, offline and Pages builds,
  sample reports and cards, workflow exports and README examples. No
  credentials or unexpected personal details were found in the reviewed files.
- [x] Block force pushes and deletion on `main` and `gh-pages`, including
  for admins. Require up-to-date Linux, Windows and macOS Intel checks on
  `main`. Enable Dependabot alerts, secret scanning and push protection.
- [x] Enable [CodeQL for Actions and JavaScript/TypeScript](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52467651694).
  Address the preview warning in `b7a42d1` by passing height and plain
  text directly from the renderer. Check [metadata and escaping](test/render.test.ts)
  and [browser previews without SVG parsing](e2e/generator.e2e.ts).

### 2. Automate browser tests and measure coverage

The [Linux job at `e5bb0a0`](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52356079516/job/161935760417)
established the baseline for the first three checks.

- [x] [Browser automation](e2e/generator.e2e.ts). Nine scenarios passed at
  both 1366 × 900 and 360 × 780 in Chromium, for 18 passing tests.
- [x] [Coverage](vitest.config.ts). All 258 Vitest tests passed with 75.74%
  line coverage and 81.82% branch coverage. These figures exclude work in
  the browser and CLI subprocesses.
- [x] [Cache comparison](scripts/benchmark-cache.ts). With Node 24.24.0 and
  scc 4.1.0, a cold scan of eight synthetic repositories took 466.8 ms.
  A warm scan took 106.1 ms with eight cache hits. The JSON reports were
  byte-identical. Timings are observations from one run.
- [x] [v2.0.0 Linux CI](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52366031433/job/161969811715)
  passed 271 Vitest tests and 20 Chromium tests. Line coverage reached
  76.76% and branch coverage reached 82.78%.
- [x] Cover [empty and dangling remote HEADs](test/remote-scan.test.ts),
  [scc download failures](test/scc-download.test.ts) and [private discovery
  timeouts](test/github.test.ts) in `21ecd08`. Linux passed 280 Vitest tests
  with 77.47% line and 83.51% branch coverage, plus 20 Chromium tests.

[Reproduce these checks](CONTRIBUTING.md#browser-tests-coverage-and-cache-benchmark).

### 3. Simplify setup

- [x] [Public profile preview](test/public-preview.test.ts) · `ba73e51`.
  A read-only check from the local server retrieved a public profile and
  its published card. Missing cards fall back to profile fields. Sample
  data remains labeled. The [local scan](test/scan.test.ts) matched CLI
  counts at the same synthetic Git commit with real scc.
- [x] [Schedules](test/schedule.test.ts) · `ba73e51`. Check 12-hour, daily
  and weekly exports and the next UTC slot in both workflow modes.
- [x] [Private setup](test/schedule.test.ts) · `ba73e51`. Export only the
  secret reference. Check public fallback without a secret and exclude
  history and README writes from the private workflow.
- [x] [English and Turkish setup](e2e/generator.e2e.ts) · `ba73e51`. Verify
  language changes, cancellation, account switching, downloads and offline mode.
- [x] [Shared designs](e2e/generator.e2e.ts) · `8c28e48`. Opening a design
  in an existing tab produces the same public, weekly workflow as a fresh
  load, even after private mode was enabled.
- [x] [Profile fallback](test/public-preview.test.ts) · `778ae9c`. Keep
  validated profile data if the optional card times out. Respect explicit
  cancellation and fail when the required profile request times out.
- [x] Rehearse setup [locally](docs/setup-test.md) and distinguish static
  Markdown from scheduled updates in English and Turkish. A valid username
  opens the setup shortcut without a preview request.
- [ ] Time a first-time user from opening the generator to saving the workflow
  and README in a test profile. Target under three minutes and measure
  runner wait time separately.

### 4. Verify the feature branch in CI

[CI #21](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52355671138)
passed for `778ae9c`, including package verification and both generator builds.

- [x] Linux passed 258 Vitest tests and 18 browser tests.
- [x] Windows passed 257 tests. One [test for symlinks at the output path](test/output.test.ts)
  is explicitly skipped on Windows.
- [x] macOS Intel passed 258 tests.
- [x] [CI #25](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52362224689)
  checked social previews at `a6f7869`. Linux and macOS Intel passed 258
  tests each. Windows passed 257 with the existing symlink test skipped.
  All 18 Linux browser checks passed.
- [x] Verify the subsequent local changes in an isolated Linux checkout
  with Node 24.24.0. All 267 Vitest and 20 browser tests passed. Runtime
  files, examples, social artwork and the isolated Action build matched.
- [x] [CI #26](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52364623896)
  passed for `626bf84` on Linux, Windows and macOS Intel. The example
  workflows pin this revision of the Action.
- [x] [CI #27](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52365293030)
  passed on all three platforms for the final feature commit `e2e147c`.

### 5. Verify the merge

- [x] Merge `778ae9c` into `main` as `e5bb0a0`. The two commits have identical
  file trees. [CI #22](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52356079516)
  passed on Linux, Windows and macOS Intel. Rebuilt runtime files and
  examples matched Git.
- [x] Remove six merged topic branches after checking for unique commits,
  open pull requests and active worktrees. Keep `main` and `gh-pages`.
- [x] [Test the pinned Action](scripts/check-setup.ts) at `d867b52` against
  a disposable local profile. The generated README, SVG and history stayed
  unchanged on repeat and after an incomplete scan.
- [x] Merge `e2e147c` as `75dcb2f` with an identical file tree.
  [Main CI #28](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52365616039)
  and [tag CI #31](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52366031433)
  passed. On the tag, Linux and macOS Intel passed 271 tests each. Windows
  passed 270 with the existing symlink test skipped.
- [x] Run the [public workflow](examples/profile-workflow.yml) inputs locally
  against the reviewed `626bf84` pin and exercise the standalone
  [Marketplace release](#8-publish-the-stable-release) with synthetic data.
  Both kept the saved card, README and history intact on repeat and failure.
- [x] [CI #32](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52465640229)
  passed for the bilingual guides at `2d7698a` on all three platforms.
- [x] Verify the generated public workflow and the [Marketplace Action](README.md#github-marketplace)
  on a [separate GitHub profile](docs/setup-test.md#github-profile-checks).
  Each showed one card and skipped publication on a same-day repeat.
  Both preserved the README, SVG and history on an incomplete scan.

### 6. Launch GitHub Pages

- [x] Publish the verified `build/pages/` output from `e5bb0a0` to
  [`gh-pages` at `0681714`](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/068171467768d3f76f92a332081235b5847de4e9).
  The [Pages deployment](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52356793897)
  served only `index.html` and `.nojekyll`. [CI](.github/workflows/ci.yml)
  still has read-only permissions.
- [x] Verify the [live HTTPS site](https://cihatkocak.github.io/Code-Statistics-Analyzer/)
  matches the built HTML. Test English and Turkish at 11 viewport widths
  from 320 to 1920 px in Chromium, including mobile emulation.
- [x] Open a [shared design](https://cihatkocak.github.io/Code-Statistics-Analyzer/#theme=forest&template=compact&width=640&metrics=code%2Crepositories%2Clanguages&credit=0)
  in a fresh browser session. Verify public profile lookup, SVG and YAML
  downloads, and the README image path in a local preview.
- [x] Merge the [manual Pages workflow](.github/workflows/pages.yml).
  It checks the current `main` SHA and successful push CI before
  building and again before deployment. Local workflow lint and 15 guard
  scenarios passed.
- [x] [Deploy the v2.0.0 generator](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52365958557)
  from `gh-pages` at [`3681351`](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/3681351af5c91b50f20ac43581f6ce40e8de5190).
  The branch contains `index.html`, `social-preview.png` and `.nojekyll`.
  The live HTML and preview image matched the local build byte for byte.
- [x] Restrict the Pages environment to protected `main`. Use
  [GitHub Actions](docs/pages.md) with the reviewed SHA and successful
  push CI. Keep `gh-pages` for rollback. Check the [deployment runs](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/workflows/pages.yml)
  and verify the live HTML and image after each deployment.

### 7. Make the project easy to discover

- [x] Add **Create Your Card** to the [English](README.md) and [Turkish](README.tr.md)
  README headers in `fae7639`. Verify both buttons open the live generator.
  [CI #23](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52357774576)
  passed on all three platforms after a macOS retry.
- [x] Set the [repository](https://github.com/CihatKOCAK/Code-Statistics-Analyzer)
  Website to the live generator and verify the About description and topics.
- [x] Prepare the [repository](assets/social/repository.png) and
  [generator](assets/social/generator.png) previews locally. Verify the static
  Open Graph and X card metadata, image dimensions and Pages routes with
  `npm run check:pages`.
- [x] Upload the repository preview to the source and Action repositories.
  Verify the live Open Graph titles, descriptions and image files for both
  repositories and the generator against the project artwork.
- [x] Add linked npm and Marketplace version badges and installation examples
  to both READMEs. Both badges displayed `v2.0.0` on 2026-12-29.
  The two guides use identical install commands and the same Action step.
  Both example workflows passed `actionlint` with the Marketplace SHA.
- [ ] Check how the live links render in a social platform's preview before posting.
- [x] Add a [21-second sample walkthrough](assets/generator-demo.gif) with
  [text instructions](docs/launch.md#short-demo) to both READMEs. The
  animation stays collapsed until the reader opens it.

### 8. Publish the stable release

- [x] Prepare a [local Action candidate](docs/release.md#local-action-candidate)
  without `legacy/`, CLI or generator files. Verify all six scc archive
  digests against upstream metadata. Test the 25-file candidate and
  reviewed example pin separately from a clean local checkout.
- [x] Publish the [v2.0.0 GitHub Release](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/releases/tag/v2.0.0)
  at [`75dcb2f`](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/commit/75dcb2f3613daf5aaaff53f8572bb47a2de03a93)
  with release notes and the offline `profile-card-generator.html`.
  Keep historical scripts out of release archives and both distributions.
  [Legacy rights](README.md#legacy-and-licensing) remain unverified.
- [x] Publish [Code Statistics Analyzer on GitHub Marketplace](https://github.com/marketplace/actions/code-statistics-analyzer)
  under **Reporting** and **Community** after the owner accepted the agreement.
  The [standalone Action v2.0.0](https://github.com/CihatKOCAK/code-statistics-analyzer-action/releases/tag/v2.0.0)
  points to [`a425e41`](https://github.com/CihatKOCAK/code-statistics-analyzer-action/commit/a425e4145403b029c35490783d182749983eaf26).
  Its 21 JavaScript files and `action.yml` match the source release.
- [x] Publish [`code-statistics-analyzer@2.0.0`](https://www.npmjs.com/package/code-statistics-analyzer/v/2.0.0)
  as `latest`. Verify all 22 files and the SHA-512 digest of the downloaded
  archive. Both source repositories retain `private: true` in `package.json`.
- [x] Test [`npx` and global `csa`](README.md#cli) with fresh npm caches on
  Linux and Node.js 24. Both counted two committed lines in the same fixture.
  Automatic scc installation, JSON output and SVG generation passed.

See the [changelog](CHANGELOG.md) and the [Action packaging checks](docs/release.md#local-action-candidate).

### 9. Automate community contributions

- [x] Add [opt-in attribution](docs/action.md#community-contributions) for
  1–10 named public projects. Verify that [unlisted projects stay out of
  scope and incomplete history fails safely](test/community.test.ts).
- [x] Display code bounds separately on cards and keep personal history
  independent. Mixed-author fixtures matched the local CLI's 1–2 code lines.
- [x] [Benchmark](scripts/benchmark-community.ts) 1,024 commits in 32 files.
  Two local Linux runs took 859.1 and 871.4 ms and both attributed exactly
  8,192 of 16,384 code lines. The JSON reports matched byte for byte.
- [x] Test the released Action locally with a synthetic community repository.
  The matching author received exactly two code lines. An incomplete
  community scan preserved the previous files.
- [x] [Compare community attribution](docs/setup-test.md#github-profile-checks)
  across both Action pins and the CLI. The example author accounted for
  29 code lines out of 37 attributed lines. Personal totals stayed the
  same and the sample address stayed out of the checked logs and cards.

### 10. Reach developers

- [ ] Verify the [English and Turkish drafts](docs/launch.md) against the
  released workflow, demo and setup guides. Replace the checkout-only
  invitation with the live generator link.
- [ ] After approval, adapt the demo for LinkedIn, Reddit, DEV Community and
  Hacker News where relevant. Track setup feedback and recurring support questions.
