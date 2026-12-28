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
  show code bounds when multiple authors share a file. See the open
  [identity checks](#1-review-code-and-security) before relying on these counts.

Compare the [measurement rules](docs/measurement.md) with the
[Git and scc fixtures](test/scan.test.ts), [private ranking tests](test/remote-scan.test.ts)
and [mixed-author examples](test/contributions.test.ts).

### Profile cards and local checks

- [x] Preview six themes and three templates, adjust visible metrics and width,
  and use the editor on mobile and desktop.
- [x] Import complete local or public reports. Reject oversized, incomplete
  and private reports. Export SVG, Markdown and a weekly public workflow.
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
- [ ] **Medium** · [Committed mailmaps](src/blame.ts#L10). An isolated work
  tree misses the project's `.mailmap`. Match an old address to a current one
  at the selected commit and verify that the CLI and Git both count one line
  for the current address. The CLI currently counts zero.
- [ ] **Medium** · [Empty author emails](src/blame.ts#L101). A line with an
  empty author address currently aborts the whole report. In a two-author
  fixture, keep the known author's count and leave the other line unattributed.
  Continue rejecting malformed blame output.
- [ ] **Low** · [Account switching](generator/workflow.ts#L23). The generated
  commands share `history.json`, so the second account fails a scope check.
  Verify that two users can follow the setup in one directory and each can
  repeat a scan without overwriting the other's files or mixing histories.
- [ ] Resolve release blockers and add regression tests. Verify that malformed
  input and failed scans preserve the previous card. Check logs, reports,
  generated YAML, SVG and site files for unintended data.
- [ ] Verify dependency and secret scanning settings, review Dependabot
  coverage and decide whether to enable CodeQL. Record any remaining gaps.

### 2. Automate browser tests and measure coverage

- [ ] Exercise the built site at the project path on desktop and mobile.
  Test login validation, report import, theme changes, design links, SVG
  downloads, clipboard fallback and workflow export.
- [ ] Generate a coverage report and identify untested counting and privacy branches.
- [ ] Benchmark the same synthetic projects with cold and warm caches. Record
  repository count, elapsed time, memory use and whether totals agree.

### 3. Simplify setup

- [ ] Offer a real public preview by username. Label sample data clearly
  when a scan is unavailable. Verify counts against the CLI at the same revision.
- [ ] Offer 12-hour, daily and weekly schedules. Check the exported workflow
  and show its next expected run in UTC.
- [ ] Guide optional private setup with secret references only. Verify the
  public fallback without asking for a token in the browser.
- [ ] Provide English and Turkish controls and setup instructions.
- [ ] Time a first-time user from opening the generator to saving the workflow
  and README in a test profile. Target under three minutes and measure
  runner wait time separately.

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
