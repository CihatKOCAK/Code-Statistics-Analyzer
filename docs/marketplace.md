# Code Statistics Analyzer

Generate an SVG for your GitHub profile showing source lines, language shares
and changes over time. The Action measures committed files on the default
branch. Comments, blank lines, dependencies and generated files are excluded
from the code total.

## Add a card to your profile

1. Open the [card generator](https://cihatkocak.github.io/Code-Statistics-Analyzer/).
   Choose a layout and select **GitHub Actions**.
2. Paste the README snippet into your public profile repository. Save the
   generated YAML as `.github/workflows/code-statistics.yml`.
3. Run **Update Code Statistics** in the Actions tab. The public workflow
   needs no personal access token. The scan writes files locally. A separate
   job commits changes only after a complete scan.

The generator pins a reviewed revision. Check the revision's `action.yml`
before enabling newer inputs. To try a candidate locally, check out this
Action and use `uses: ./` from a workflow step in that checkout.

## Scope and privacy

By default the Action counts all contributors in your eligible public
projects. Private aggregation requires explicit consent. The optional
community report matches surviving lines in selected public projects
against Git author addresses and shows attributed code separately.
A range means comments and code cannot be assigned exactly to each author.

Review the [setup and permissions](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/main/docs/action.md)
and [measurement rules](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/main/docs/measurement.md).
Report security concerns through the [security policy](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/security/policy).

## Runtime and licenses

The Action uses Node.js 24, Git and tar. It downloads
[scc 4.1.0](https://github.com/boyter/scc/releases/tag/v4.1.0) separately
and checks the archive's SHA-256 before extraction. You can supply the
matching archive via `CSA_SCC_ARCHIVE`. The Action includes no scc binary.
See the [scc MIT license](https://github.com/boyter/scc/blob/v4.1.0/LICENSE)
and the [v2 implementation license](https://github.com/CihatKOCAK/Code-Statistics-Analyzer/blob/main/LICENSE).
