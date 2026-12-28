# Code Statistics Analyzer roadmap

The first goal is a public profile card that a new user can set up in under
three minutes without installing local tools or creating a personal token.

Checked items have local evidence unless they explicitly name a hosted run
or a live URL. For each new check, record the tested commit and a test result,
workflow run or public link in the pull request. Recheck affected items when
the candidate changes. Use synthetic data and keep credentials and private
project details out of screenshots and logs.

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

## Next steps in order

### 1. Review code and security

- [x] Review code and security changes from `2acac18` through `12d2294`.
  The clean Linux run passed 209 tests. Additional synthetic cases exposed
  the three issues below. The local review found no confirmed security
  regression. Hosted settings and dependency advisories remain unverified.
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
- [ ] Check the release candidate for unintended data in logs, reports, generated
  YAML, SVG and site files. Verify failed scans preserve the previous card.
- [ ] Verify dependency and secret scanning settings, review Dependabot
  coverage and decide whether to enable CodeQL. Record any remaining gaps.

### 2. Automate browser tests and measure coverage

- [x] [Browser automation](e2e/generator.e2e.ts) · `f1c8a96`. Four scenarios
  passed in Chromium at both 1366 × 900 and 360 × 780. They cover login
  validation, account changes, public import, private rejection, themes,
  design links, clipboard fallback, SVG download and workflow export.
- [x] [Coverage](vitest.config.ts) · `f1c8a96`. The clean Linux run passed
  216 Vitest tests with 82.52% line coverage and 87.15% branch coverage.
  Added checks for credential mismatches, private error redaction and
  inconsistent per-file counts. Remaining gaps include dangling remote
  HEAD handling, archive download errors and private discovery timeouts.
  These percentages exclude execution in the browser and CLI subprocesses.
- [x] [Cache comparison](scripts/benchmark-cache.ts) · `f1c8a96`. On Linux x64
  with Node 24.24.0 and scc 4.1.0, eight synthetic repositories contained
  96 files and 9,600 code lines. The cold scan took 321.6 ms with zero hits
  and 110,672 KiB peak CLI memory. The warm scan took 64.5 ms with eight
  hits and 64,476 KiB peak CLI memory. The JSON reports were byte-identical.
  These are observations from one run. Only correctness determines success.

[Reproduce these checks](CONTRIBUTING.md#browser-tests-coverage-and-cache-benchmark).
The CI workflow includes them on Linux. Hosted runs remain open in step 4.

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
- [x] [English and Turkish setup](e2e/generator.e2e.ts) · `ba73e51`.
  Eight Chromium scenarios passed at both desktop and mobile sizes,
  including language changes, cancellation, account switching, downloads
  and offline mode.
- [ ] Time a first-time user from opening the generator to saving the workflow
  and README in a test profile. Target under three minutes and measure
  runner wait time separately.

The clean Linux run for `ba73e51` passed 256 Vitest tests and 16 browser
tests. Vitest measured 75.83% line coverage and 81.80% branch coverage.
These figures exclude the browser runs. Lint, type checking, packaging,
Pages checks and the cache benchmark also passed. Built runtime files
and examples matched Git. The generated workflow has not been installed
in a live test profile.

### 4. Verify the feature branch in CI

After an approved push, link the [CI](.github/workflows/ci.yml) run for the
exact candidate SHA. Each job must finish successfully, including package
and Pages checks. A queued or skipped job stays open.

- [ ] Linux
- [ ] Windows
- [ ] macOS Intel

### 5. Verify the merge

- [ ] After approval, merge the reviewed candidate and check the full matrix
  on the resulting `main` commit. Confirm the rebuilt runtime and examples
  match the files in Git.
- [ ] Run the pinned public workflow in a disposable profile. Check that a
  repeat run with unchanged inputs causes no extra write and a failed scan
  preserves the last successful output.

### 6. Launch GitHub Pages

- [ ] Prepare a deployment workflow that publishes only `build/pages/` from
  an approved revision. Keep ordinary build checks read-only.
- [ ] After publication is approved, verify the live HTTPS URL and a shared
  design link in a fresh browser. Download a card and confirm it renders in a README.

### 7. Make the project easy to discover

- [ ] Link the live demo from both READMEs with a prominent **Create your card** link.
- [ ] Review repository About and topics. Check GitHub social preview and
  Open Graph images with the public URL.
- [ ] Record a short setup video or GIF with sample data and a text alternative.

### 8. Prepare the stable release and Marketplace listing

- [ ] Resolve redistribution rights for `legacy/` and review third-party
  notices, scc checksums, Marketplace eligibility and name availability.
- [ ] Select a stable version, verify the candidate from a clean checkout
  and test the exact Action commit referenced by the examples.
- [ ] With approval, publish the GitHub release and verify its tag and notes.
- [ ] With approval, publish the Action on Marketplace and test the documented install.
- [ ] Optional npm distribution. Decide whether to distribute the CLI separately
  and review the package contents before changing its private status.

Use the [release checklist](docs/release.md) and [changelog](CHANGELOG.md).

### 9. Automate community contributions

- [ ] Support an explicit list of shared repositories in Actions. Check that
  unlisted projects are never scanned and incomplete history fails safely.
- [ ] Display community contributions separately on the card. Compare totals
  and bounds with the local CLI on the same mixed-author fixture.
- [ ] Measure attribution on large histories and verify any speedup preserves results.

### 10. Reach developers

- [ ] Verify the [English and Turkish drafts](docs/launch.md) against the
  released workflow, demo and setup guides.
- [ ] After approval, adapt the demo for LinkedIn, Reddit, DEV Community and
  Hacker News where relevant. Track setup feedback and recurring support questions.
