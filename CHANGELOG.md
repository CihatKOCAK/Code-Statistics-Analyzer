# Changelog

## Unreleased

- The source CLI and build tools now require Node.js 26 or later.
  CI and Pages use Node.js 26. GitHub runs the Action on `node24`.
  The published v2.0.0 CLI still supports Node.js 24.

## v2.0.0

### Code Statistics Analyzer v2

- Count source lines, comments and blanks separately on committed snapshots
  with the CLI or GitHub Action. Reuse public counts by commit SHA.
- Generate SVG cards and badges, Markdown updates, text and JSON. Compare
  daily snapshots with weekly and monthly baselines.
- Choose six themes and three card layouts in the static or offline
  generator. Share a design with sample data or opt into project credit.
- Switch between English and Turkish, preview public profile data by username
  and measure public code with the local preview server. Generate a 12-hour,
  daily or weekly workflow with optional private repository setup.
- Use public repositories by default. Select personal private projects by
  name or by token access with a limit of 100 ranked by measured code.
- Keep private scans aggregate-only and leave the previous profile in
  place when a repository scan fails.
- Inspect your surviving contributions to shared projects in a separate
  local report, including lower and upper bounds for attributed code lines.
- Automate community attribution for selected public repositories in the
  Action and show code bounds separately from personal repository totals.
- Prepare social previews and static Open Graph metadata. Start scheduled
  setup by entering a username without requesting a public profile preview.

### Migration

The original scripts counted nonblank lines. Start a fresh history with
v2, which filters build artifacts and dependencies and identifies comments
separately. Keep the old series separate. See the [counting rules](docs/measurement.md)
and [profile setup](README.md#github-actions).
