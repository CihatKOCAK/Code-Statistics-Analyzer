# Contributing to Code Statistics Analyzer

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For a bug report,
include a small example, the expected result and what happened instead.
For a feature request, describe the problem you want to solve.

Use synthetic examples. Keep tokens, private repository names, source code
from private projects and raw logs out of issues, pull requests and test
fixtures. Follow the [security policy](SECURITY.md) to report a vulnerability
privately.

## Run the checks

Create a branch from `main`. With Node.js 24, npm, Git and system tar
installed, run these commands from the project root.

```sh
npm ci --ignore-scripts
npm run lint
npm run typecheck
npm test
npm run package
npm run check:pages
```

[CI](.github/workflows/ci.yml) runs these checks on Linux, Windows and macOS.
The tests use temporary Git repositories and simulated GitHub responses.
You need no GitHub token. Integration tests download a verified scc archive.
For offline tests after installation, set `CSA_SCC_ARCHIVE` to the matching
release archive for your platform.

## Change how lines are counted

Start with the [measurement rules](docs/measurement.md). The analyzer counts
committed source from all contributors. It tracks comments and blank lines
separately. Never install dependencies or run code from a scanned project.

For changes to filters, artifact detection or counting settings, add a test
showing what counts and what gets excluded. Update the measurement guide and
bump `measurementVersion` in [src/cache.ts](src/cache.ts) so old counts
cannot be reused under the new rules.

## Open a pull request

- Explain the change, link any related issue and list the checks you ran.
- Include regression tests for fixes. For visual changes, preview
  `build/profile-card-generator.html` with sample data and try the project
  path with `npm run pages:preview`. The Pages check builds both versions.
- `npm run package` rebuilds `dist/`, regenerates the SVGs in `examples/`
  and smoke-tests the package. Review and commit any resulting runtime and
  SVG changes with the source. Keep the local HTML build and npm archive
  out of the commit.
