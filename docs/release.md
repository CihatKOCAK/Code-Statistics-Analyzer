# Release checklist

Build from a clean checkout and keep the source manifest private.
The CLI, the [standalone Action](https://github.com/CihatKOCAK/code-statistics-analyzer-action)
and [Pages](pages.md) use different artifacts.

## CLI and release assets

1. Stage the CLI entry point, its relative runtime imports, the MIT license,
   the CLI README and a dedicated package manifest. Check the version, Node.js
   engine and executable bit on `dist/cli.js`. The tarball built by
   `npm run package` is for integration tests only.
2. Compare a dry run and clean install with the approved CLI archive. Verify
   `npx`, global `csa`, and committed source counts in a test repository.
   For GitHub Packages, change only the package name to
   `@cihatkocak/code-statistics-analyzer` and verify all other files match.
3. Attach the CLI archive and the offline `profile-card-generator.html` to
   the GitHub release. Check the downloaded assets and both source archives.

## Local Action candidate

The v3 public and optional-token workflows pin the reviewed source runtime
at `f090ab1`. The [listing copy](marketplace.md)
is the README of the isolated candidate.

With Node.js 26, a full Git checkout and `CSA_SCC_ARCHIVE` set to the matching
[scc 4.1.0 archive](https://github.com/boyter/scc/releases/tag/v4.1.0), run
`npm run check:setup`, then `npm run package:action`. The first command
exercises the public example's pinned Action. The second builds
`build/action/` with one root manifest, a private ES module descriptor,
the MIT license, listing copy and the runtime modules imported by
`dist/main.js`. It rejects leftover files and linked destinations. It
exercises the staged entry point against a temporary profile, including
a second run and an incomplete community scan.

On 2026-12-28, all six archive digests in [the installer](../src/scc.ts)
matched the [upstream asset metadata](https://api.github.com/repos/boyter/scc/releases/tags/v4.1.0).
The Linux x64 archive was also verified and executed locally. The candidate
ships no scc binaries, installer dependencies, generator, profile data or
legacy scripts. See [the upstream license](https://github.com/boyter/scc/blob/v4.1.0/LICENSE).

The [Marketplace requirements](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace)
apply to the repository behind the release tag. An isolated directory
does not change the contents of this repository. Compare the standalone
Action tree with the staged candidate before publishing. The project keeps
historical files in Git and excludes them from source archives via
[`export-ignore`](../.gitattributes). Verify both archive formats for each release.
Confirm the listing name in GitHub, review terms and select the source
repository before pinning its commit in the examples.

## Candidate review

1. Review [GitHub's Marketplace requirements](https://docs.github.com/en/actions/how-tos/create-and-publish-actions/publish-in-github-marketplace).
   Verify name availability and category in GitHub before release.
   The repository owner handles any terms of service.
2. Confirm that one root [action.yml](../action.yml) declares the Node 24
   entry point and supported branding. Inspect the full candidate tree,
   including the rights to historical material in `legacy/`. Keep unverified
   material out of redistribution. Keep the standalone Action
   repository limited to the verified candidate files.
3. Follow the [clean checkout instructions](action.md#building-and-reviewing-a-release-candidate).
   Verify Linux, Windows and macOS checks for the exact candidate and
   compare rebuilt `dist/` and sample cards to the committed files.
4. Exercise the pinned public example in a disposable profile with the
   write job removed. Check that a second run is unchanged and a failed
   scan keeps the last good output. Use synthetic fixtures for private data.
5. Review [release notes](../CHANGELOG.md), migration guidance, third-party
   licenses and the scc checksums. Prepare a version and corresponding
   commit pin. Do not point examples at an unpublished tag.

Publishing requires a separate decision. No local command in this guide
creates a release, accepts terms, pushes a tag or uploads an npm package.
