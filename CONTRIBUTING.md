# Contributing to Code Statistics Analyzer

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For a bug report,
include a small example, the expected result and what happened instead.
For a feature request, describe the problem you want to solve.

Use synthetic examples. Keep tokens, private repository names, source code
from private projects and raw logs out of issues, pull requests and test
fixtures. Follow the [security policy](SECURITY.md) to report a vulnerability
privately.

## Run the checks

Create a branch from `main`. Install Node.js 26, npm, Git and system tar.
If you use mise, run `mise install` in the checkout. Local development,
CI and the Pages build share the Node.js version in [`.tool-versions`](.tool-versions).
Run these commands from the project root.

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

### Profile setup and Action packaging

With `CSA_SCC_ARCHIVE` set, `npm run check:setup` exercises the pinned
public Action from local Git history. Use a full checkout. To test a saved
public workflow and README pair, run
`npm run check:setup -- path/to/code-statistics.yml path/to/README.md`.
The test reads the inputs, runs the reviewed analyzer on a temporary Git
fixture and simulates GitHub responses. It never runs the publish job.
See the [first-time walkthrough](docs/setup-test.md) for the human test.

`npm run package:action` builds the local [Marketplace candidate](docs/release.md)
and exercises its entry point with community attribution enabled. Neither
command changes your GitHub profile.

### Browser tests, coverage and cache benchmark

Linux CI runs the Vitest suite with coverage, tests the built Pages site
in Chromium and compares cold and warm scans. Run the same checks locally
with these commands.

```sh
npm run test:coverage
npm run browser:install
npm run test:browser
npm run benchmark:cache
npm run benchmark:community
```

- **Coverage** includes runtime code under `src/` and `generator/`. Open
  `coverage/index.html` or read `coverage/coverage-summary.json`. The
  percentages cover Vitest execution only. Browser code and entry points
  exercised in separate processes can show zero coverage.
- **Browser tests** need a one-time Chromium install per Playwright version.
  On a Linux machine missing system libraries, Playwright also supports
  `npm run browser:install -- --with-deps`. The tests use an isolated
  loopback port, synthetic reports and desktop and mobile screen sizes.
  GitHub responses and the local scan endpoint are simulated in browser tests.
  Unexpected external requests fail the test. No GitHub account is needed.
  The scan integration test compares a local Git fixture with the CLI using
  real scc at the same commit.
- **Cache benchmark** creates eight temporary Git projects. It compares
  reports byte for byte, checks counts against known totals and requires
  all eight cache hits on the second run. It reports elapsed time and
  peak memory for each CLI process. Git, tar and scc memory is excluded.
  Timings vary across machines and do not decide whether the test passes.
- **Community benchmark** checks two CLI runs on 1,024 synthetic commits by
  two authors. Both reports must attribute exactly half the source lines.

## Update the social previews

Edit the [artwork](assets/social/previews.html) or the [chart](assets/social/stack.svg).
After installing Chromium, run `npm run social:render` to regenerate both PNGs
with the [sample data](scripts/sample.ts). Inspect the images before committing
them, as system fonts can vary. Run `npm run check:pages` to verify the images,
metadata and local preview routes.

- [repository.png](assets/social/repository.png) is the 1280 × 640 image for
  **Settings → General → Social preview** on GitHub. Upload it separately.
- [generator.png](assets/social/generator.png) is the 1200 × 630 image for
  Open Graph and X cards. The Pages build copies it to `social-preview.png`.
  If you host a fork, update the canonical and social URLs in
  [generator/index.html](generator/index.html) and [the checks](scripts/check-pages.ts).

Neither command uploads an image or deploys the site.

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
