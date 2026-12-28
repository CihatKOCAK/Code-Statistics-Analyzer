# Code Statistics Analyzer roadmap

The [GitHub Profile Card Generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/)
is live. The
[English](README.md) and [Turkish](README.tr.md) guides link to the generator.

**Next milestone** — Watch a first-time user set up a public card in a
test profile in under three minutes without installing tools or creating
a personal token. Record runner wait time separately.

## Remaining work at a glance

| Area | Open work |
| --- | --- |
| First installation | [Time setup](#3-simplify-setup) and [test the pinned Action](#5-verify-the-merge) in a disposable profile. |
| Security | [Verify repository protections and inspect release outputs for private data](#1-review-code-and-security). |
| Generator | [Activate the reviewed Pages workflow](#6-launch-github-pages), [verify live social previews and record the demo](#7-make-the-project-easy-to-discover). |
| Community contributions | [Verify an approved Action pin](#9-automate-community-contributions) on a disposable profile. |
| Distribution | [Resolve release source, licensing and listing eligibility](#8-prepare-the-stable-release-and-marketplace-listing). GitHub Release and Marketplace publication require separate approval. npm is optional. |
| Outreach | [Verify the bilingual drafts](#10-reach-developers) before sharing them with developer communities. |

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
- [x] Prepare weekly [Dependabot checks](.github/dependabot.yml) for npm
  and GitHub Actions. Review the pinned example workflows and scc separately.
- [ ] Inspect the final release candidate's logs, reports, generated YAML,
  SVG and site files for unintended data before distribution.
- [ ] Review protections for `main` and `gh-pages`. The branch API reported
  both unprotected and the repository ruleset list was empty on 2026-12-28.
  Confirm dependency alerts, secret scanning and push protection in Settings.
  The available API response omitted those settings. Review
  [CodeQL default setup](https://docs.github.com/en/code-security/code-scanning/enabling-code-scanning/configuring-default-setup-for-code-scanning)
  before enabling it.

### 2. Automate browser tests and measure coverage

The [Linux job at `e5bb0a0`](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/actions/runs/52356079516/job/161935760417)
recorded these results.

- [x] [Browser automation](e2e/generator.e2e.ts). Nine scenarios passed at
  both 1366 × 900 and 360 × 780 in Chromium, for 18 passing tests.
- [x] [Coverage](vitest.config.ts). All 258 Vitest tests passed with 75.74%
  line coverage and 81.82% branch coverage. These figures exclude work in
  the browser and CLI subprocesses.
- [x] [Cache comparison](scripts/benchmark-cache.ts). With Node 24.24.0 and
  scc 4.1.0, a cold scan of eight synthetic repositories took 466.8 ms.
  A warm scan took 106.1 ms with eight cache hits. The JSON reports were
  byte-identical. Timings are observations from one run.

Remaining coverage gaps include dangling remote HEAD handling, archive
download errors and private discovery timeouts.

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
- [ ] Install the [public workflow](examples/profile-workflow.yml) in a
  disposable GitHub profile and verify the rendered README. Both examples
  currently pin `626bf84`. Test that exact Action revision. Confirm that a
  repeat run with unchanged inputs makes no extra commit and a failed scan
  preserves the last successful card.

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
- [x] Prepare the [manual Pages workflow](.github/workflows/pages.yml)
  locally. Verify the current `main` SHA and successful push CI before
  building and again before deployment. Local workflow lint and 15 guard
  scenarios passed.
- [ ] After approval, [restrict the environment, switch the source and
  verify a deployment](docs/pages.md). The live site still uses `gh-pages`.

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
- [ ] After approval, upload the repository preview and deploy the Pages
  build. Verify the title, description and image when sharing each live URL.
- [ ] Record a short setup video or GIF with sample data and a text alternative.

### 8. Prepare the stable release and Marketplace listing

- [x] Prepare a [local Action candidate](docs/release.md#local-action-candidate)
  without `legacy/`, CLI or generator files. Verify all six scc archive
  digests against upstream metadata. Test the 25-file candidate and
  reviewed example pin separately from a clean local checkout.
- [ ] Decide on the release repository, resolve outstanding redistribution
  rights and confirm Marketplace terms, category and name availability.
- [ ] Confirm the proposed `v2.0.0` version, pass three-platform CI for
  the exact candidate and verify its full SHA in a test profile.
- [ ] With approval, publish the GitHub release and verify its tag and notes.
- [ ] With approval, publish the Action on Marketplace and test the documented install.
- [ ] Optional npm distribution. Decide whether to distribute the CLI separately
  and review the package contents before changing its private status.

Use the [release checklist](docs/release.md) and [changelog](CHANGELOG.md).

### 9. Automate community contributions

- [x] Add [opt-in attribution](docs/action.md#community-contributions) for
  1–10 named public projects. Verify that [unlisted projects stay out of
  scope and incomplete history fails safely](test/community.test.ts).
- [x] Display code bounds separately on cards and keep personal history
  independent. Mixed-author fixtures matched the local CLI's 1–2 code lines.
- [x] [Benchmark](scripts/benchmark-community.ts) 1,024 commits in 32 files.
  Two local Linux runs took 859.1 and 871.4 ms and both attributed exactly
  8,192 of 16,384 code lines. The JSON reports matched byte for byte.
- [ ] Verify a reviewed SHA with community support in an approved test
  profile before updating the example pins. No shared projects are selected by default.

### 10. Reach developers

- [ ] Verify the [English and Turkish drafts](docs/launch.md) against the
  released workflow, demo and setup guides. Replace the checkout-only
  invitation with the live generator link.
- [ ] After approval, adapt the demo for LinkedIn, Reddit, DEV Community and
  Hacker News where relevant. Track setup feedback and recurring support questions.
