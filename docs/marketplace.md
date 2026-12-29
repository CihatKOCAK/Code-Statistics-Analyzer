# Code Statistics Analyzer

Turn your GitHub repositories into a profile card showing lines of code,
language shares and growth over time. Choose from six themes and three card
layouts, or export a badge, text summary or JSON report.

[![Sample Ocean dashboard with source lines, language shares and a growth chart](https://raw.githubusercontent.com/CihatKOCAK/Code-Statistics-Analyzer/v3.0.0/examples/dashboard-ocean.svg)](https://cihatkocak.github.io/Code-Statistics-Analyzer/)

**[Create your card](https://cihatkocak.github.io/Code-Statistics-Analyzer/)** ·
[Workflow example](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/v3.0.0/examples/profile-workflow.yml) ·
[Source and tests](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/tree/v3.0.0)

## Add a card to your profile

1. In the [card generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/),
   choose a layout and update schedule, then select **GitHub Actions**.
2. Paste the README snippet into your public profile repository. Save the
   generated workflow as `.github/workflows/code-statistics.yml`.
3. The generator references the source repository. To use this Marketplace
   distribution, change only the analyzer step's `uses:` line to
   `uses: CihatKOCAK/code-statistics-analyzer-action@v3.0.0`.
   Keep its `id`, inputs and the separate publishing job.
4. Run **Update Code Statistics** in the Actions tab. The public workflow
   uses the built-in GitHub token. Only the publishing job needs write access.

## Use the Action in an existing workflow

This example generates a local SVG and prints the code count in the job log.
The [full workflow](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/v3.0.0/examples/profile-workflow.yml)
also saves history and commits changed files after a complete scan.

```yaml
name: Preview code statistics
on: workflow_dispatch
permissions:
  contents: read
jobs:
  preview:
    runs-on: ubuntu-latest
    steps:
      - uses: CihatKOCAK/code-statistics-analyzer-action@v3.0.0
        id: statistics
        with:
          username: ${{ github.repository_owner }}
          token: ${{ github.token }}
          theme: ocean
          template: dashboard
          output: profile/code-stats.svg
      - run: echo "Lines of code = $LINES_OF_CODE"
        env:
          LINES_OF_CODE: ${{ steps.statistics.outputs.code }}
```

For production workflows, replace `v3.0.0` with the full commit SHA of the
reviewed [Action release](https://github.com/CihatKOCAK/code-statistics-analyzer-action/releases/tag/v3.0.0).

## Scope and privacy

By default the Action counts code from all contributors on the default
branches of your eligible public repositories. It filters dependencies
and generated files and counts comments and blank lines separately.
Private aggregation requires explicit consent. The optional
community report matches surviving lines in selected public projects
against Git author addresses and shows attributed code separately.
A range means comments and code cannot be assigned exactly to each author.

Review the [setup and permissions](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/v3.0.0/docs/action.md)
and [measurement rules](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/v3.0.0/docs/measurement.md).
Report security concerns through the [security policy](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/security/policy).

## Runtime and licenses

The Action uses Node.js 24, Git and tar. It downloads
[scc 4.1.0](https://github.com/boyter/scc/releases/tag/v4.1.0) separately
and checks the archive's SHA-256 before extraction. You can supply the
matching archive via `CSA_SCC_ARCHIVE`. The Action includes no scc binary.
See the [scc MIT license](https://github.com/boyter/scc/blob/v4.1.0/LICENSE)
and the [project license](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/v3.0.0/LICENSE).
